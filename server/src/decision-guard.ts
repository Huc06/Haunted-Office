import { existsSync, realpathSync } from "node:fs";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";

import {
  createHauntedOfficeMcpClient,
  McpClientError,
  type ApprovalCheck,
} from "./mcp-client.js";

export interface DecisionGuardOptions {
  timeoutMs?: number;
  write?: (message: string) => void;
}

const READ_ONLY_TOOLS = new Set([
  "fs_read",
  "read_file",
  "grep",
  "grep_search",
  "glob",
  "file_search",
  "read",
  "ls",
  "list_directory",
]);

const PROTECTED_FILES = new Set([
  ".kiro/steering/decisions.md",
  "server/package.json",
  "server/package-lock.json",
  "server/src/decision-guard.ts",
  "server/src/mcp-client.ts",
  "server/src/decision-file.ts",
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

/** Supports the documented camelCase names and Kiro's common snake_case envelope. */
export function approvalCheckFromHookPayload(payload: unknown): ApprovalCheck {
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
  const surface = submittedSurface === "cli" || submittedSurface === "web" || submittedSurface === "crew"
    ? submittedSurface
    : "ide";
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

function repositoryRoot(): string {
  let directory = resolve(process.cwd());
  while (true) {
    if (existsSync(resolve(directory, ".git"))) {
      return realPathWhenPresent(directory);
    }
    const parent = resolve(directory, "..");
    if (parent === directory) return realPathWhenPresent(process.cwd());
    directory = parent;
  }
}

function realPathWhenPresent(path: string): string {
  return existsSync(path) ? realpathSync(path) : path;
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

function commandValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => commandValues(entry));
  if (!isRecord(value)) return [];

  return Object.entries(value).flatMap(([name, entry]) => {
    const ownValue = name.toLowerCase() === "command" && typeof entry === "string" ? [entry] : [];
    return [...ownValue, ...commandValues(entry)];
  });
}

function isProtectedResolvedPath(candidate: string, root: string): boolean {
  const normalized = normaliseInputPath(candidate);
  const resolved = isAbsolute(normalized) ? resolve(normalized) : resolve(root, normalized);
  const candidates = [resolved, realPathWhenPresent(resolved)];

  return candidates.some((path) => {
    if (basename(path) === ".npmrc") return true;
    const relativePath = relative(root, path).split(sep).join("/");
    return relativePath === ".kiro/hooks"
      || relativePath.startsWith(".kiro/hooks/")
      || PROTECTED_FILES.has(relativePath);
  });
}

function commandTouchesProtectedPath(command: string, root: string): boolean {
  if (/(?:^|[\\/])\.npmrc(?:$|[\s'"`;|&()<>])/u.test(command)) return true;
  const pathTokens = command.match(/[^\s'"`;|&()<>]+/gu) ?? [];
  return pathTokens.some((token) => isProtectedResolvedPath(token, root));
}

function targetsProtectedFile(check: ApprovalCheck): boolean {
  const root = repositoryRoot();
  return pathFieldValues(check.toolInput).some((path) => isProtectedResolvedPath(path, root))
    || commandValues(check.toolInput).some((command) => commandTouchesProtectedPath(command, root));
}

function canFailOpen(error: unknown): boolean {
  return error instanceof McpClientError && (error.kind === "unreachable" || error.kind === "timeout");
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
    check = approvalCheckFromHookPayload(JSON.parse(stdin) as unknown);
  } catch {
    writeMessage("Decision guard blocked: invalid tool payload.", environment, write);
    return 2;
  }

  if (READ_ONLY_TOOLS.has(check.toolName)) return 0;

  if (targetsProtectedFile(check)) {
    if (environment.HAUNTED_OFFICE_GUARD_MAINTENANCE === "1") {
      writeMessage("Decision guard warning: self-protection is disabled because HAUNTED_OFFICE_GUARD_MAINTENANCE=1.", environment, write);
      return 0;
    }
    writeMessage("Decision guard blocked: self-protection prevents changes to guard files.", environment, write);
    return 2;
  }

  try {
    const client = createHauntedOfficeMcpClient(environment, { timeoutMs: options.timeoutMs });
    const result = await client.checkApproval(check);
    if (!result.matched) return 0;

    writeMessage(`Decision guard blocked: ${result.reason ?? "A recorded decision applies."} Ghost ID: ${result.ghostId ?? "unavailable"}.`, environment, write);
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
