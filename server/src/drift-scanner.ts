import { execFile as execFileCallback } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { basename, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";

import { actionsForGhost, type Ghost } from "../../web/src/lib/ghost.js";
import { parseDecisionFile, type DecisionFileEntry } from "./decision-file.js";
import { GhostStore } from "./ghost-store.js";

const execFile = promisify(execFileCallback);
const DECISION_FILE_PATH = ".kiro/steering/decisions.md";
const DRIFT_ID_PREFIX = "decision-drift-";
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs"]);
const LOCKFILE_NAMES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "bun.lockb",
]);
const EXCLUDED_DIRECTORY_NAMES = new Set([
  ".kiro",
  "docs",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  "coverage",
  ".turbo",
  "test",
  "tests",
  "__tests__",
  "fixture",
  "fixtures",
]);

export interface DriftFile {
  absolutePath: string;
  relativePath: string;
}

export interface DecisionDriftScanResult {
  trackedFiles: number;
  eligibleFiles: number;
  driftMatches: number;
  created: number;
  updated: number;
  exorcised: number;
  preservedBuried: number;
}

function isInside(root: string, candidate: string): boolean {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot === "" || (!isAbsolute(pathFromRoot) && pathFromRoot !== ".." && !pathFromRoot.startsWith(`..${sep}`));
}

/** Limits scanning to tracked package metadata and production source files. */
export function isDriftCandidate(relativePath: string): boolean {
  const normalized = relativePath.replaceAll("\\", "/");
  if (normalized.length === 0 || normalized.startsWith("/") || normalized.endsWith(".md")) return false;

  const segments = normalized.split("/");
  if (segments.some((segment) => EXCLUDED_DIRECTORY_NAMES.has(segment.toLowerCase()))) return false;

  const fileName = basename(normalized).toLowerCase();
  if (fileName === "package.json" || LOCKFILE_NAMES.has(fileName) || fileName.endsWith(".lock")) return true;
  if (fileName.includes(".test.") || fileName.includes(".spec.")) return false;
  return SOURCE_EXTENSIONS.has(extname(fileName));
}

/** Lists only repository-tracked, eligible files whose real paths remain inside the repository. */
export async function discoverTrackedDriftFiles(repositoryRoot: string): Promise<{ trackedFiles: number; files: DriftFile[] }> {
  const realRoot = await realpath(repositoryRoot);
  const { stdout } = await execFile("git", ["ls-files"], { cwd: realRoot, encoding: "utf8" });
  const tracked = stdout.split(/\r?\n/u).filter((path) => path.length > 0);
  const files: DriftFile[] = [];

  for (const relativePath of tracked) {
    if (!isDriftCandidate(relativePath)) continue;
    const candidate = resolve(realRoot, relativePath);
    try {
      const realCandidate = await realpath(candidate);
      if (!isInside(realRoot, realCandidate)) continue;
      files.push({ absolutePath: realCandidate, relativePath });
    } catch (error) {
      if (!isErrnoException(error, "ENOENT")) throw error;
    }
  }

  files.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  return { trackedFiles: tracked.length, files };
}

/** The stable identity deliberately excludes both the decision and match line numbers. */
export function decisionDriftId(guard: string, relativePath: string): string {
  const digest = createHash("sha256")
    .update(guard)
    .update("\u0000")
    .update(relativePath)
    .digest("hex");
  return `${DRIFT_ID_PREFIX}${digest}`;
}

function firstTokenLine(contents: string, guard: string): number | undefined {
  const index = contents.split(/\r?\n/u).findIndex((line) => line.includes(guard));
  return index === -1 ? undefined : index + 1;
}

function ghostForMatch(decision: DecisionFileEntry, file: DriftFile, line: number): Ghost {
  return {
    id: decisionDriftId(decision.guard, file.relativePath),
    type: "decision",
    building: DECISION_FILE_PATH,
    source: `${DECISION_FILE_PATH}:${decision.line}`,
    evidence: `${file.relativePath}:${line} uses ${decision.guard} (${decision.reason})`,
    surface: "cli",
    session: "scan-drift",
    status: "open",
    actions: actionsForGhost("decision", "open"),
  };
}

async function readDecisions(repositoryRoot: string): Promise<DecisionFileEntry[]> {
  const realRoot = await realpath(repositoryRoot);
  const candidate = resolve(realRoot, DECISION_FILE_PATH);
  const realCandidate = await realpath(candidate);
  if (!isInside(realRoot, realCandidate)) {
    throw new Error("Decision file is outside the repository root.");
  }
  return parseDecisionFile(await readFile(realCandidate, "utf8"));
}

/** Scans committed eligible files and reconciles deterministic decision-drift Ghosts. */
export async function scanDecisionDrift(
  repositoryRoot: string,
  store: GhostStore,
): Promise<DecisionDriftScanResult> {
  const decisions = await readDecisions(repositoryRoot);
  const { trackedFiles, files } = await discoverTrackedDriftFiles(repositoryRoot);
  const desired = new Map<string, Ghost>();

  for (const file of files) {
    const contents = await readFile(file.absolutePath, "utf8");
    for (const decision of decisions) {
      const line = firstTokenLine(contents, decision.guard);
      if (line === undefined) continue;
      const ghost = ghostForMatch(decision, file, line);
      if (!desired.has(ghost.id)) desired.set(ghost.id, ghost);
    }
  }

  let created = 0;
  let updated = 0;
  let exorcised = 0;
  const current = await store.list();
  const reconciled = current.map((ghost) => ({ ...ghost, actions: [...ghost.actions] }));
  const existing = new Map(reconciled.map((ghost, index) => [ghost.id, index]));
  const preservedBuried = current.filter((ghost) => (
    ghost.type === "decision" && ghost.id.startsWith(DRIFT_ID_PREFIX) && ghost.status === "buried"
  )).length;

  for (const [id, next] of desired) {
    const index = existing.get(id);
    if (index === undefined) {
      reconciled.push(next);
      continue;
    }
    const previous = reconciled[index];
    if (previous.type !== "decision" || previous.status === "buried") continue;
    if (
      previous.status !== next.status
      || previous.building !== next.building
      || previous.source !== next.source
      || previous.evidence !== next.evidence
      || previous.surface !== next.surface
      || previous.session !== next.session
    ) {
      updated += 1;
    }
    reconciled[index] = next;
  }

  for (const ghost of desired.values()) {
    if (!existing.has(ghost.id)) created += 1;
  }

  for (let index = 0; index < reconciled.length; index += 1) {
    const previous = reconciled[index];
    if (previous.type !== "decision" || !previous.id.startsWith(DRIFT_ID_PREFIX) || previous.status !== "open") continue;
    if (desired.has(previous.id)) continue;
    reconciled[index] = {
      ...previous,
      status: "exorcised",
      actions: actionsForGhost("decision", "exorcised"),
    };
    exorcised += 1;
  }

  await store.save(reconciled);
  return {
    trackedFiles,
    eligibleFiles: files.length,
    driftMatches: desired.size,
    created,
    updated,
    exorcised,
    preservedBuried,
  };
}

function isErrnoException(error: unknown, code: string): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
