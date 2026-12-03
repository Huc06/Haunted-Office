import "server-only";

import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const execFile = promisify(execFileCallback);
const MAX_TIMELINE_COMMITS = 300;
const GIT_TIMEOUT_MS = 4_000;
const RECORD = "\u001e";
const FIELD = "\u001f";

export interface TimelineChange {
  status: "A" | "M" | "D" | "R";
  path: string;
  previousPath?: string;
}

export interface TimelineCommit {
  sha: string;
  shortSha: string;
  date: string;
  subject: string;
  changes: TimelineChange[];
  paths: string[];
}

export interface TimelineRuin {
  path: string;
  commitSha: string;
  shortSha: string;
  date: string;
  subject: string;
}

export interface CityTimeline {
  commits: TimelineCommit[];
  ruins: TimelineRuin[];
}

let cached: { head: string; timeline: CityTimeline } | undefined;

function isKiroPath(value: string) {
  return value === ".kiro" || value.startsWith(".kiro/");
}

function normalizePath(value: string) {
  return value.split(path.sep).join("/");
}

function parseChanges(block: string): TimelineChange[] {
  const changes: TimelineChange[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || !line.includes("\t")) continue;
    const [rawStatus, ...parts] = line.split("\t");
    const status = rawStatus?.[0] as TimelineChange["status"] | undefined;
    if (!status || !["A", "M", "D", "R"].includes(status)) continue;
    if (status === "R") {
      const [previousPath, nextPath] = parts.map(normalizePath);
      if (previousPath && nextPath && (isKiroPath(previousPath) || isKiroPath(nextPath))) {
        changes.push({ status, path: nextPath, previousPath });
      }
      continue;
    }
    const candidate = parts[0] ? normalizePath(parts[0]) : "";
    if (candidate && isKiroPath(candidate)) changes.push({ status, path: candidate });
  }
  return changes;
}

export function parseTimelineLog(output: string, baselinePaths: Iterable<string> = []): CityTimeline {
  const history = output.split(RECORD).flatMap((record) => {
    const lines = record.split(/\r?\n/);
    const metadata = lines.shift();
    if (!metadata) return [];
    const [sha, shortSha, date, subject] = metadata.split(FIELD);
    if (!sha || !shortSha || !date || subject === undefined) return [];
    const changes = parseChanges(lines.join("\n"));
    return changes.length ? [{ sha, shortSha, date, subject, changes }] : [];
  }).slice(0, MAX_TIMELINE_COMMITS).reverse();

  const paths = new Set([...baselinePaths].filter(isKiroPath));
  const commits: TimelineCommit[] = [];
  const ruins = new Map<string, TimelineRuin>();
  for (const item of history) {
    for (const change of item.changes) {
      if (change.status === "D") {
        paths.delete(change.path);
        ruins.set(change.path, { path: change.path, commitSha: item.sha, shortSha: item.shortSha, date: item.date, subject: item.subject });
      } else if (change.status === "R" && change.previousPath) {
        paths.delete(change.previousPath);
        paths.add(change.path);
        ruins.set(change.previousPath, { path: change.previousPath, commitSha: item.sha, shortSha: item.shortSha, date: item.date, subject: item.subject });
      } else {
        paths.add(change.path);
      }
    }
    commits.push({ ...item, paths: [...paths].sort() });
  }
  return { commits, ruins: [...ruins.values()].sort((a, b) => a.path.localeCompare(b.path)) };
}

async function git(root: string, args: string[]) {
  const result = await execFile("git", args, {
    cwd: root,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: 2 * 1024 * 1024,
    windowsHide: true,
  });
  return result.stdout;
}

/** Reads only repository-local .kiro history and caches it by HEAD. */
export async function readCityTimeline(root: string): Promise<CityTimeline> {
  try {
    const head = (await git(root, ["rev-parse", "HEAD"])).trim();
    if (cached?.head === head) return cached.timeline;
    const output = await git(root, [
      "log",
      "--name-status",
      "--find-renames",
      `--format=${RECORD}%H${FIELD}%h${FIELD}%aI${FIELD}%s`,
      "--",
      ".kiro",
    ]);
    const parsed = parseTimelineLog(output);
    const oldest = parsed.commits[0];
    const baseline = oldest
      ? (await git(root, ["ls-tree", "-r", "--name-only", oldest.sha, "--", ".kiro"])).split(/\r?\n/).filter(isKiroPath)
      : [];
    const timeline = parseTimelineLog(output, baseline);
    cached = { head, timeline };
    return timeline;
  } catch {
    return { commits: [], ruins: [] };
  }
}

export function buildingExistsAtCommit(buildingPath: string, commit: TimelineCommit | undefined) {
  if (!commit) return true;
  const pathWithoutEntry = buildingPath.split("#", 1)[0] ?? buildingPath;
  return commit.paths.some((item) => item === pathWithoutEntry || item.startsWith(`${pathWithoutEntry}/`));
}

export const timelineConstants = { MAX_TIMELINE_COMMITS, GIT_TIMEOUT_MS };
