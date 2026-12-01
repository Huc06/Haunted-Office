import { createHash } from "node:crypto";
import { readFile, readdir, realpath } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { promisify } from "node:util";
import { execFile as execFileCallback } from "node:child_process";

import { actionsForGhost, type Ghost } from "../../web/src/lib/ghost.js";
import { GhostStore } from "./ghost-store.js";

const execFile = promisify(execFileCallback);
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const DEFAULT_STALE_DAYS = 3;

export interface SpecTaskFile {
  absolutePath: string;
  relativePath: string;
  specName: string;
}

export interface UntickedTaskLine {
  file: SpecTaskFile;
  line: number;
  text: string;
}

export interface StaleTaskLine extends UntickedTaskLine {
  authorTime: Date;
  ageDays: number;
}

export interface StaleTaskScanResult {
  discoveredFiles: number;
  parsedLines: number;
  staleLines: number;
  created: number;
  updated: number;
  exorcised: number;
  preservedBuried: number;
}

function isInside(root: string, candidate: string): boolean {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot === "" || (!pathFromRoot.startsWith("..") && !pathFromRoot.includes("../"));
}

/** Discovers only real task files directly below repository-local .kiro/specs. */
export async function discoverSpecTaskFiles(repositoryRoot: string): Promise<SpecTaskFile[]> {
  const realRoot = await realpath(repositoryRoot);
  const specsDirectory = resolve(repositoryRoot, ".kiro", "specs");
  let entries;
  try {
    entries = await readdir(specsDirectory, { withFileTypes: true });
  } catch (error) {
    if (isErrnoException(error, "ENOENT")) return [];
    throw error;
  }

  const files: SpecTaskFile[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const relativePath = `.kiro/specs/${entry.name}/tasks.md`;
    const candidate = resolve(repositoryRoot, relativePath);
    try {
      const realCandidate = await realpath(candidate);
      if (!isInside(realRoot, realCandidate)) continue;
      files.push({ absolutePath: realCandidate, relativePath, specName: entry.name });
    } catch (error) {
      if (!isErrnoException(error, "ENOENT")) throw error;
    }
  }

  return files.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}

/** Returns every checkbox line with an unchecked task marker, including indented tasks. */
export function parseUntickedTaskLines(file: SpecTaskFile, contents: string): UntickedTaskLine[] {
  const lines: UntickedTaskLine[] = [];
  for (const [index, text] of contents.split(/\r?\n/u).entries()) {
    if (/^\s*- \[ \]/u.test(text)) {
      lines.push({ file, line: index + 1, text });
    }
  }
  return lines;
}

export function staleThresholdDays(environment: NodeJS.ProcessEnv = process.env): number {
  const value = environment.HAUNTED_OFFICE_STALE_DAYS;
  if (value === undefined) return DEFAULT_STALE_DAYS;
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) <= 0) {
    throw new Error("HAUNTED_OFFICE_STALE_DAYS must be a positive whole number of days.");
  }
  return Number(value);
}

/** The stable identity deliberately excludes the physical line number. */
export function staleTaskId(relativePath: string, taskText: string): string {
  const digest = createHash("sha256")
    .update(relativePath)
    .update("\u0000")
    .update(taskText)
    .digest("hex");
  return `stale-task-${digest}`;
}

async function lineAuthorTime(repositoryRoot: string, line: UntickedTaskLine): Promise<Date | undefined> {
  const { stdout } = await execFile(
    "git",
    ["blame", "--line-porcelain", "-L", `${line.line},${line.line}`, "--", line.file.relativePath],
    { cwd: repositoryRoot, encoding: "utf8" },
  );
  if (/^0{40}\s/mu.test(stdout)) return undefined;
  const match = stdout.match(/^author-time (\d+)$/mu);
  if (match === null) return undefined;
  const authorTime = new Date(Number(match[1]) * 1000);
  return Number.isNaN(authorTime.getTime()) ? undefined : authorTime;
}

async function staleLinesForFiles(
  repositoryRoot: string,
  files: readonly SpecTaskFile[],
  thresholdDays: number,
  now: Date,
): Promise<{ parsed: number; stale: StaleTaskLine[] }> {
  const stale: StaleTaskLine[] = [];
  let parsed = 0;

  for (const file of files) {
    const lines = parseUntickedTaskLines(file, await readFile(file.absolutePath, "utf8"));
    parsed += lines.length;
    for (const line of lines) {
      const authorTime = await lineAuthorTime(repositoryRoot, line);
      if (authorTime === undefined) continue;
      const elapsedMilliseconds = Math.max(0, now.getTime() - authorTime.getTime());
      const ageDays = Math.floor(elapsedMilliseconds / DAY_IN_MILLISECONDS);
      if (elapsedMilliseconds > thresholdDays * DAY_IN_MILLISECONDS) {
        stale.push({ ...line, authorTime, ageDays });
      }
    }
  }

  return { parsed, stale };
}

function ghostForStaleLine(line: StaleTaskLine): Ghost {
  return {
    id: staleTaskId(line.file.relativePath, line.text),
    type: "stale-task",
    building: `.kiro/specs/${line.file.specName}`,
    source: `${line.file.relativePath}:${line.line}`,
    evidence: `${line.text} (unticked for ${line.ageDays} days)`,
    surface: "cli",
    session: "scan-stale",
    status: "open",
    actions: actionsForGhost("stale-task", "open"),
  };
}

/** Scans local committed task lines and reconciles their shared stale-task Ghosts. */
export async function scanStaleTasks(
  repositoryRoot: string,
  store: GhostStore,
  options: { now?: Date; environment?: NodeJS.ProcessEnv } = {},
): Promise<StaleTaskScanResult> {
  const thresholdDays = staleThresholdDays(options.environment);
  const files = await discoverSpecTaskFiles(repositoryRoot);
  const { parsed, stale } = await staleLinesForFiles(repositoryRoot, files, thresholdDays, options.now ?? new Date());
  const desired = new Map(stale.map((line) => [staleTaskId(line.file.relativePath, line.text), ghostForStaleLine(line)]));
  let created = 0;
  let updated = 0;
  let exorcised = 0;
  let preservedBuried = 0;

  const current = await store.list();
  const reconciled = current.map((ghost) => ({ ...ghost, actions: [...ghost.actions] }));
  const existing = new Map(reconciled.map((ghost, index) => [ghost.id, index]));
  const stalePrefix = "stale-task-";
  preservedBuried = current.filter((ghost) => (
    ghost.type === "stale-task" && ghost.id.startsWith(stalePrefix) && ghost.status === "buried"
  )).length;

  for (const [id, next] of desired) {
    const index = existing.get(id);
    if (index === undefined) {
      reconciled.push(next);
      created += 1;
      continue;
    }
    const previous = reconciled[index];
    if (previous.type !== "stale-task") continue;
    if (previous.status === "buried") {
      continue;
    }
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

  for (let index = 0; index < reconciled.length; index += 1) {
    const previous = reconciled[index];
    if (previous.type !== "stale-task" || !previous.id.startsWith(stalePrefix) || previous.status !== "open") continue;
    if (desired.has(previous.id)) continue;
    reconciled[index] = {
      ...previous,
      status: "exorcised",
      actions: actionsForGhost("stale-task", "exorcised"),
    };
    exorcised += 1;
  }
  await store.save(reconciled);

  return {
    discoveredFiles: files.length,
    parsedLines: parsed,
    staleLines: desired.size,
    created,
    updated,
    exorcised,
    preservedBuried,
  };
}

function isErrnoException(error: unknown, code: string): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
