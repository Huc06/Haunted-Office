import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);

export const FOG_AGE_THRESHOLDS_DAYS = {
  light: 7,
  thick: 30,
} as const;

export type FogDensity = "none" | "light" | "thick";

export interface BuildingLastTouched {
  date: string;
  daysAgo: number;
  shortSha?: string;
  fog: FogDensity;
}

export interface RepositoryGitState {
  head: string;
  dirtyFiles: ReadonlySet<string>;
}
interface CachedGitFileFact {
  authorTimeSeconds: number;
  shortSha?: string;
}

const gitFactsByHead = new Map<string, Map<string, CachedGitFileFact | null>>();
const GIT_TIMEOUT_MS = 1_500;

export function fogDensityForAge(daysAgo: number): FogDensity {
  if (daysAgo < FOG_AGE_THRESHOLDS_DAYS.light) return "none";
  if (daysAgo <= FOG_AGE_THRESHOLDS_DAYS.thick) return "light";
  return "thick";
}

function elapsedDays(authorTimeMilliseconds: number, now: number) {
  return Math.max(0, Math.floor((now - authorTimeMilliseconds) / 86_400_000));
}

async function git(root: string, args: string[]) {
  return execFile("git", args, {
    cwd: root,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: 16 * 1024,
    windowsHide: true,
  });
}

export async function readRepositoryGitState(root: string): Promise<RepositoryGitState | undefined> {
  try {
    const [{ stdout: headOutput }, { stdout: statusOutput }] = await Promise.all([
      git(root, ["rev-parse", "HEAD"]),
      git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]),
    ]);
    const head = headOutput.trim();
    if (!head) return undefined;
    const dirtyFiles = new Set<string>();
    for (const record of statusOutput.split("\0")) {
      if (record.length >= 4) dirtyFiles.add(record.slice(3));
    }
    return { head, dirtyFiles };
  } catch {
    return undefined;
  }
}

async function committedFileFact(root: string, relativeFile: string, head: string) {
  let facts = gitFactsByHead.get(head);
  if (!facts) {
    facts = new Map();
    gitFactsByHead.set(head, facts);
  }
  if (facts.has(relativeFile)) return facts.get(relativeFile) ?? null;

  try {
    const { stdout } = await git(root, ["log", "-1", "--format=%at\t%h", "--", relativeFile]);
    const [timestamp, shortSha] = stdout.trim().split("\t");
    const authorTimeSeconds = Number(timestamp);
    const fact = Number.isFinite(authorTimeSeconds) && authorTimeSeconds > 0
      ? { authorTimeSeconds, shortSha: shortSha || undefined }
      : null;
    facts.set(relativeFile, fact);
    return fact;
  } catch {
    facts.set(relativeFile, null);
    return null;
  }
}

/** Reads Git facts for a repository-contained source file only. */
export async function readLastTouchedFact(
  root: string,
  relativeFile: string,
  now = Date.now(),
  state?: RepositoryGitState,
): Promise<{ lastTouched: BuildingLastTouched; timestamp: number } | undefined> {
  if (!relativeFile || relativeFile.startsWith("/") || relativeFile.split(/[\\/]/).includes("..")) return undefined;

  const gitState = state ?? await readRepositoryGitState(root);
  if (!gitState) return undefined;

  const committed = await committedFileFact(root, relativeFile, gitState.head);
  const dirty = gitState.dirtyFiles.has(relativeFile);
  if (!committed && !dirty) return undefined;

  const touchedAt = dirty ? now : committed!.authorTimeSeconds * 1_000;
  const daysAgo = elapsedDays(touchedAt, now);
  return {
    timestamp: touchedAt,
    lastTouched: {
      date: new Date(touchedAt).toISOString().slice(0, 10),
      daysAgo,
      shortSha: dirty ? undefined : committed?.shortSha,
      fog: fogDensityForAge(daysAgo),
    },
  };
}

export async function readLastTouched(
  root: string,
  relativeFile: string,
  now = Date.now(),
  state?: RepositoryGitState,
) {
  return (await readLastTouchedFact(root, relativeFile, now, state))?.lastTouched;
}

export function clearBuildingAgeCache() {
  gitFactsByHead.clear();
}
