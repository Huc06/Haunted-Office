import "server-only";

import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import {
  parseTimelineLog,
  timelineConstants as sharedTimelineConstants,
  type CityTimeline,
} from "./city-timeline-shared";

const execFile = promisify(execFileCallback);
const GIT_TIMEOUT_MS = 4_000;

export type {
  CityTimeline,
  TimelineChange,
  TimelineCommit,
  TimelineRuin,
} from "./city-timeline-shared";
export { buildingExistsAtCommit, parseTimelineLog } from "./city-timeline-shared";

let cached: { head: string; timeline: CityTimeline } | undefined;

function isKiroPath(value: string) {
  return value === ".kiro" || value.startsWith(".kiro/");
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
      `--format=\u001e%H\u001f%h\u001f%aI\u001f%s`,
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

export const timelineConstants = { ...sharedTimelineConstants, GIT_TIMEOUT_MS };
