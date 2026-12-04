import { existsSync, lstatSync, readlinkSync, realpathSync, type Stats } from "node:fs";
import { basename, dirname, isAbsolute, parse, relative, resolve, sep } from "node:path";

import {
  createHauntedOfficeMcpClient,
  McpClientError,
  type ApprovalCheck,
} from "./mcp-client.js";

export interface DecisionGuardOptions {
  timeoutMs?: number;
  write?: (message: string) => void;
  platform?: NodeJS.Platform;
}

/** Exact read-only tools emitted by the engine, plus Haunted Office read tools in its supported naming forms. */
const READ_ONLY_ENGINE_TOOLS = new Set([
  "read_file",
  "grep_search",
  "file_search",
  "list_directory",
]);
const READ_ONLY_HAUNTED_OFFICE_TOOLS = new Set([
  "list_ghosts",
  "list_decisions",
  "search_context",
]);

/** Only engine-owned file write/edit tools may omit Markdown document text. */
const FILE_WRITE_EDIT_TOOLS = new Set([
  "fs_write",
  "str_replace",
]);
const TARGET_PATH_FIELD_NAMES = new Set([
  "path",
  "paths",
  "file",
  "files",
  "filepath",
  "filepaths",
  "target",
  "targets",
  "targetpath",
  "targetfile",
  "destination",
  "destinations",
  "destinationpath",
  "destinationfile",
]);
const CONTENT_FIELD_NAMES = new Set([
  "content",
  "contents",
  "text",
  "newtext",
  "oldtext",
  "newcontent",
  "oldcontent",
  "newstr",
  "oldstr",
  "replacement",
  "replacewith",
  "patch",
  "diff",
  "data",
]);

function normalizedToolOrFieldName(name: string): string {
  return name.normalize("NFKC").toLowerCase().trim().replace(/[\s_-]/gu, "");
}

function isReadOnlyTool(toolName: string): boolean {
  const normalized = toolName.normalize("NFKC").toLowerCase().trim();
  if (READ_ONLY_ENGINE_TOOLS.has(normalized)) return true;
  return [...READ_ONLY_HAUNTED_OFFICE_TOOLS].some((name) => (
    normalized === `mcp_haunted_office_${name}`
    || normalized === `mcp__haunted_office__${name}`
    || normalized === `@haunted-office/${name}`
  ));
}

const PROTECTED_FILES = new Set([
  ".kiro/steering/decisions.md",
  "server/package.json",
  "server/package-lock.json",
  "server/tsconfig.json",
]);

/**
 * Source files in the guard's direct and transitive TypeScript import chain.
 * Keep this list synchronized with local imports and cover it in the guard tests.
 */
export const PROTECTED_GUARD_SOURCE_FILES = new Set([
  "server/src/decision-guard.ts",
  "server/src/mcp-client.ts",
  "server/src/ghost-store.ts",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0);
}

function payloadValue(payload: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    if (Object.hasOwn(payload, name)) return payload[name];
  }
  return undefined;
}

function detectedEnvironmentSurface(environment: NodeJS.ProcessEnv): "cli" | "ide" | undefined {
  const declared = environment.HAUNTED_OFFICE_SURFACE?.trim().toLowerCase();
  return declared === "cli" || declared === "ide" ? declared : undefined;
}

/** Supports the documented camelCase names and Kiro's common snake_case envelope. */
export function approvalCheckFromHookPayload(
  payload: unknown,
  environment: NodeJS.ProcessEnv = process.env,
): ApprovalCheck {
  if (!isRecord(payload)) throw new Error("invalid payload");
  const tool = isRecord(payload.tool) ? payload.tool : {};
  const context = isRecord(payload.context) ? payload.context : {};
  const toolName = firstString(
    payloadValue(payload, ["toolName", "tool_name", "name"]),
    payloadValue(tool, ["name", "toolName", "tool_name"]),
  );
  if (toolName === undefined) throw new Error("missing tool name");

  const toolInput = payloadValue(payload, ["toolInput", "tool_input", "input", "arguments"])
    ?? payloadValue(tool, ["input", "toolInput", "tool_input", "arguments"])
    ?? null;
  const submittedSurface = firstString(
    payloadValue(payload, ["surface"]),
    payloadValue(context, ["surface"]),
  )?.toLowerCase();
  const surface = submittedSurface === "cli" || submittedSurface === "web" || submittedSurface === "crew" || submittedSurface === "ide"
    ? submittedSurface
    : detectedEnvironmentSurface(environment) ?? "ide";
  const session = firstString(
    payloadValue(payload, ["session", "sessionId", "session_id"]),
    payloadValue(context, ["session", "sessionId", "session_id"]),
  ) ?? "unknown";

  return { toolName, toolInput, surface, session };
}

function redact(message: string, token: string | undefined): string {
  return token === undefined || token.length === 0 ? message : message.split(token).join("[redacted]");
}

function writeMessage(message: string, environment: NodeJS.ProcessEnv, write: (message: string) => void): void {
  write(redact(`${message}\n`, environment.HAUNTED_OFFICE_TOKEN));
}

function sentenceReason(reason: string): string {
  return reason.endsWith(".") ? reason : `${reason}.`;
}

function nativeRealPath(path: string): string {
  return realpathSync.native(path);
}

function repositoryRoot(): string {
  let directory = resolve(process.cwd());
  while (true) {
    if (existsSync(resolve(directory, ".git"))) {
      return nativeRealPath(directory);
    }
    const parent = resolve(directory, "..");
    if (parent === directory) return nativeRealPath(process.cwd());
    directory = parent;
  }
}

const MAX_SYMLINK_HOPS = 40;

type SegmentState =
  | { kind: "entry"; stats: Stats }
  | { kind: "missing" }
  | { kind: "unresolved" };

interface SegmentResolution {
  path: string;
  failsClosed: boolean;
}

function isMissingPathError(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && ((error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR");
}

function lstatSegment(path: string): SegmentState {
  try {
    return { kind: "entry", stats: lstatSync(path) };
  } catch (error) {
    return isMissingPathError(error) ? { kind: "missing" } : { kind: "unresolved" };
  }
}

function pathSegments(path: string): string[] {
  return path.split(sep).filter((segment) => segment.length > 0 && segment !== ".");
}

/**
 * Resolve every segment independently, expanding symlink targets in-place.
 * A missing prefix followed by `..`, an unreadable path, or more than 40
 * symlink hops is unsafe because it cannot be resolved with confidence.
 */
function resolvePathBySegment(path: string, root: string): SegmentResolution {
  const normalized = normaliseInputPath(path);
  const absolute = isAbsolute(normalized);
  const pathRoot = absolute ? parse(normalized).root : "";
  const pending = pathSegments(absolute ? normalized.slice(pathRoot.length) : normalized);
  let current = absolute ? pathRoot : root;
  let hasMissingPrefix = false;
  let symlinkHops = 0;

  while (pending.length > 0) {
    const segment = pending.shift();
    if (segment === undefined) break;

    if (hasMissingPrefix && segment === "..") {
      return { path: resolve(current, segment), failsClosed: true };
    }

    if (!hasMissingPrefix) {
      try {
        current = nativeRealPath(current);
      } catch {
        return { path: current, failsClosed: true };
      }
    }

    const candidate = resolve(current, segment);
    const state = lstatSegment(candidate);
    if (state.kind === "unresolved") return { path: candidate, failsClosed: true };
    if (state.kind === "missing") {
      hasMissingPrefix = true;
      current = candidate;
      continue;
    }

    if (!state.stats.isSymbolicLink()) {
      current = candidate;
      continue;
    }

    if (++symlinkHops > MAX_SYMLINK_HOPS) {
      return { path: candidate, failsClosed: true };
    }

    let target: string;
    try {
      target = readlinkSync(candidate);
    } catch {
      return { path: candidate, failsClosed: true };
    }

    const normalizedTarget = normaliseInputPath(target);
    if (isAbsolute(normalizedTarget)) {
      current = parse(normalizedTarget).root;
      hasMissingPrefix = false;
      pending.unshift(...pathSegments(normalizedTarget.slice(current.length)));
    } else {
      current = dirname(candidate);
      pending.unshift(...pathSegments(normalizedTarget));
    }
  }

  return { path: current, failsClosed: false };
}

/**
 * Preserve the previous text-first resolution as a second independent check.
 * It resolves the nearest existing ancestor before appending the missing tail.
 */
function resolvePathByExistingAncestor(path: string, root: string): string {
  const normalized = normaliseInputPath(path);
  const textualPath = isAbsolute(normalized) ? resolve(normalized) : resolve(root, normalized);
  let ancestor = textualPath;

  while (!existsSync(ancestor)) {
    const parent = dirname(ancestor);
    if (parent === ancestor) return textualPath;
    ancestor = parent;
  }

  const tail = relative(ancestor, textualPath);
  return tail.length === 0 ? nativeRealPath(ancestor) : resolve(nativeRealPath(ancestor), tail);
}

function normaliseInputPath(path: string): string {
  return path.replace(/\\/gu, sep);
}

function isPathField(name: string): boolean {
  return /(path|file|directory|dir|target|destination|source)/iu.test(name);
}

function pathFieldValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => pathFieldValues(entry));
  if (!isRecord(value)) return [];

  return Object.entries(value).flatMap(([name, entry]) => {
    const ownValue = isPathField(name) && typeof entry === "string" ? [entry] : [];
    return [...ownValue, ...pathFieldValues(entry)];
  });
}

function targetPathFieldValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => targetPathFieldValues(entry));
  if (!isRecord(value)) return [];

  return Object.entries(value).flatMap(([name, entry]) => {
    const ownValues = TARGET_PATH_FIELD_NAMES.has(normalizedToolOrFieldName(name))
      ? stringValues(entry)
      : [];
    return [...ownValues, ...targetPathFieldValues(entry)];
  });
}

function stringValues(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((entry) => stringValues(entry));
  return [];
}

function hasExecutionField(value: unknown): boolean {
  if (Array.isArray(value)) return value.some((entry) => hasExecutionField(entry));
  if (!isRecord(value)) return false;

  return Object.entries(value).some(([name, entry]) => {
    const normalizedName = normalizedToolOrFieldName(name);
    return normalizedName.includes("command")
      || normalizedName.includes("shell")
      || normalizedName.includes("script")
      || hasExecutionField(entry);
  });
}

function hideDocumentationWriteContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => hideDocumentationWriteContent(entry));
  if (!isRecord(value)) return value;

  return Object.fromEntries(
    Object.entries(value).map(([name, entry]) => [
      name,
      CONTENT_FIELD_NAMES.has(normalizedToolOrFieldName(name))
        ? "[markdown documentation text omitted]"
        : hideDocumentationWriteContent(entry),
    ]),
  );
}

function commandValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => commandValues(entry));
  if (!isRecord(value)) return [];

  return Object.entries(value).flatMap(([name, entry]) => {
    const ownValue = name.toLowerCase() === "command" && typeof entry === "string" ? [entry] : [];
    return [...ownValue, ...commandValues(entry)];
  });
}

function isCaseInsensitivePlatform(platform: NodeJS.Platform): boolean {
  return platform === "darwin" || platform === "win32";
}

function comparablePath(path: string, platform: NodeJS.Platform): string {
  return isCaseInsensitivePlatform(platform) ? path.toLowerCase() : path;
}

function isProtectedRelativePath(relativePath: string, platform: NodeJS.Platform): boolean {
  const candidate = comparablePath(relativePath, platform);
  const protectedFiles = [...PROTECTED_FILES, ...PROTECTED_GUARD_SOURCE_FILES]
    .map((path) => comparablePath(path, platform));
  const hooksPath = comparablePath(".kiro/hooks", platform);
  const nodeModulesPath = comparablePath("server/node_modules", platform);

  return candidate === hooksPath
    || candidate.startsWith(`${hooksPath}/`)
    || candidate === nodeModulesPath
    || candidate.startsWith(`${nodeModulesPath}/`)
    || protectedFiles.includes(candidate);
}

function isProtectedCanonicalPath(canonicalPath: string, root: string, platform: NodeJS.Platform): boolean {
  const relativePath = relative(root, canonicalPath).split(sep).join("/");
  const canonicalBasename = basename(canonicalPath);

  return comparablePath(canonicalBasename, platform) === ".npmrc"
    || isProtectedRelativePath(relativePath, platform);
}

function isProtectedResolvedPath(candidate: string, root: string, platform: NodeJS.Platform): boolean {
  try {
    const bySegment = resolvePathBySegment(candidate, root);
    const byExistingAncestor = resolvePathByExistingAncestor(candidate, root);

    return bySegment.failsClosed
      || isProtectedCanonicalPath(bySegment.path, root, platform)
      || isProtectedCanonicalPath(byExistingAncestor, root, platform);
  } catch {
    return true;
  }
}

function isMarkdownDocumentationPath(candidate: string, root: string, platform: NodeJS.Platform): boolean {
  try {
    const canonicalPath = resolvePathByExistingAncestor(candidate, root);
    const relativePath = comparablePath(relative(root, canonicalPath).split(sep).join("/"), platform);
    const specsPath = comparablePath(".kiro/specs/", platform);
    const docsPath = comparablePath("docs/", platform);
    const readmePath = comparablePath("README.md", platform);
    const markdown = relativePath.endsWith(".md");
    return relativePath === readmePath || (markdown && (relativePath.startsWith(specsPath) || relativePath.startsWith(docsPath)));
  } catch {
    return false;
  }
}

function commandTouchesProtectedPath(command: string, root: string, platform: NodeJS.Platform): boolean {
  const pathTokens = command.match(/[^\s'"`;|&()<>]+/gu) ?? [];
  return pathTokens.some((token) => isProtectedResolvedPath(token, root, platform));
}

function targetsProtectedFile(check: ApprovalCheck, platform: NodeJS.Platform): boolean {
  const root = repositoryRoot();
  return pathFieldValues(check.toolInput).some((path) => isProtectedResolvedPath(path, root, platform))
    || commandValues(check.toolInput).some((command) => commandTouchesProtectedPath(command, root, platform));
}

function hidesDocumentationWriteText(check: ApprovalCheck, platform: NodeJS.Platform): boolean {
  if (!FILE_WRITE_EDIT_TOOLS.has(check.toolName.normalize("NFKC").toLowerCase().trim())) return false;
  if (hasExecutionField(check.toolInput)) return false;

  const targetPaths = targetPathFieldValues(check.toolInput);
  if (targetPaths.length === 0) return false;

  const root = repositoryRoot();
  return targetPaths.every((path) => isMarkdownDocumentationPath(path, root, platform));
}

function isGuardNotConfigured(environment: NodeJS.ProcessEnv): boolean {
  return [environment.HAUNTED_OFFICE_MCP_URL, environment.HAUNTED_OFFICE_TOKEN]
    .some((value) => typeof value !== "string" || value.trim().length === 0);
}

function canFailOpen(error: unknown): boolean {
  return error instanceof McpClientError && (error.kind === "unreachable" || error.kind === "timeout");
}

/** A link that opens the ghost in the city, when HAUNTED_OFFICE_CITY_URL is an http(s) URL. */
export function ghostCityLink(cityUrl: string | undefined, ghostId: string | undefined): string | null {
  if (typeof cityUrl !== "string" || cityUrl.trim().length === 0 || typeof ghostId !== "string" || ghostId.length === 0) return null;
  try {
    const url = new URL(cityUrl.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.searchParams.set("ghost", ghostId);
    return url.toString();
  } catch {
    return null;
  }
}

/** Runs the PreToolUse guard and returns its intended process exit code. */
export async function runDecisionGuard(
  stdin: string,
  environment: NodeJS.ProcessEnv = process.env,
  options: DecisionGuardOptions = {},
): Promise<number> {
  const write = options.write ?? ((message) => process.stderr.write(message));
  let check: ApprovalCheck;
  try {
    check = approvalCheckFromHookPayload(JSON.parse(stdin) as unknown, environment);
  } catch {
    writeMessage("Decision guard blocked: invalid tool payload.", environment, write);
    return 2;
  }

  if (isReadOnlyTool(check.toolName)) return 0;

  const platform = options.platform ?? process.platform;

  if (targetsProtectedFile(check, platform)) {
    if (environment.HAUNTED_OFFICE_GUARD_MAINTENANCE === "1") {
      writeMessage("Decision guard warning: self-protection is disabled because HAUNTED_OFFICE_GUARD_MAINTENANCE=1.", environment, write);
      return 0;
    }
    writeMessage("Decision guard blocked: self-protection prevents changes to guard files.", environment, write);
    return 2;
  }

  if (environment.HAUNTED_OFFICE_GUARD_FAIL_OPEN === "1" && isGuardNotConfigured(environment)) {
    writeMessage("Decision guard warning: guard not configured; allowing action because HAUNTED_OFFICE_GUARD_FAIL_OPEN=1.", environment, write);
    return 0;
  }

  try {
    const client = createHauntedOfficeMcpClient(environment, { timeoutMs: options.timeoutMs });
    const result = await client.checkApproval(
      hidesDocumentationWriteText(check, platform)
        ? { ...check, toolInput: hideDocumentationWriteContent(check.toolInput) }
        : check,
    );
    if (!result.matched) return 0;

    const cityLink = ghostCityLink(environment.HAUNTED_OFFICE_CITY_URL, result.ghostId);
    writeMessage(`Decision guard blocked: ${sentenceReason(result.reason ?? "A recorded decision applies")} Ghost ID: ${result.ghostId ?? "unavailable"}. Ask the owner to decide in the Haunted Office city, then retry the same action.${cityLink === null ? "" : ` Open it in the city: ${cityLink}`}`, environment, write);
    return 2;
  } catch (error) {
    if (environment.HAUNTED_OFFICE_GUARD_FAIL_OPEN === "1" && canFailOpen(error)) {
      writeMessage("Decision guard warning: guard server is unreachable or timed out; allowing action because HAUNTED_OFFICE_GUARD_FAIL_OPEN=1.", environment, write);
      return 0;
    }
    if (error instanceof McpClientError && (error.kind === "configuration" || error.kind === "response")) {
      writeMessage("Decision guard blocked: guard configuration or response is invalid.", environment, write);
      return 2;
    }
    writeMessage("Decision guard blocked: guard server unreachable.", environment, write);
    return 2;
  }
}

async function readStandardInput(): Promise<string> {
  let input = "";
  for await (const chunk of process.stdin) input += String(chunk);
  return input;
}

async function main(): Promise<void> {
  process.exitCode = await runDecisionGuard(await readStandardInput());
}

if (process.argv[1]?.endsWith("decision-guard.js") || process.argv[1]?.endsWith("decision-guard.ts")) {
  void main();
}
