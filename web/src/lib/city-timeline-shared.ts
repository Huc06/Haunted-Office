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

const MAX_TIMELINE_COMMITS = 300;
const RECORD = "\u001e";
const FIELD = "\u001f";

function isKiroPath(value: string) {
  return value === ".kiro" || value.startsWith(".kiro/");
}

function normalizePath(value: string) {
  return value.replace(/\\/g, "/");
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

/** Parses Git output only; this module is safe for browser imports. */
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

export function buildingExistsAtCommit(buildingPath: string, commit: TimelineCommit | undefined) {
  if (!commit) return true;
  const pathWithoutEntry = buildingPath.split("#", 1)[0] ?? buildingPath;
  return commit.paths.some((item) => item === pathWithoutEntry || item.startsWith(`${pathWithoutEntry}/`));
}

export const timelineConstants = { MAX_TIMELINE_COMMITS };
