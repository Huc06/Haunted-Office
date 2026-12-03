import { execFile as execFileCallback } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const GIT_TIMEOUT_MS = 4_000;
const TRACEABLE_ROOTS = ["server/src/", "server/test/", "web/src/", "web/test/"] as const;

export interface TraceRequirement {
  number: number;
  file: string;
  line: number;
  text: string;
}

export interface TraceTask {
  id: string;
  file: string;
  line: number;
  text: string;
  done: boolean;
  requirements: number[];
}

export interface TraceCommit {
  sha: string;
  shortSha: string;
  subject: string;
  files: string[];
}

export interface TaskTrace extends TraceTask {
  requirement?: TraceRequirement;
  commit?: TraceCommit;
}

export interface CityTrace {
  requirements: TraceRequirement[];
  tasks: TaskTrace[];
  codeFiles: string[];
}

let cached: { root: string; head: string; trace: CityTrace } | undefined;

function inside(root: string, candidate: string) {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== "..");
}

async function containedText(root: string, candidate: string) {
  try {
    const resolved = await fs.realpath(candidate);
    return inside(root, resolved) ? await fs.readFile(resolved, "utf8") : null;
  } catch {
    return null;
  }
}

function taskIdPattern(taskId: string) {
  return taskId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function git(root: string, args: string[]) {
  const { stdout } = await execFile("git", args, {
    cwd: root,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: 2 * 1024 * 1024,
    windowsHide: true,
  });
  return stdout;
}

export function parseTraceLinks({
  requirementsFile,
  requirementsText,
  tasksFile,
  tasksText,
}: {
  requirementsFile: string;
  requirementsText: string;
  tasksFile: string;
  tasksText: string;
}): { requirements: TraceRequirement[]; tasks: TraceTask[] } {
  const requirements = requirementsText.split(/\r?\n/).flatMap((text, index) => {
    const match = /^(\d+)\.\s+\S/.exec(text);
    return match ? [{ number: Number(match[1]), file: requirementsFile, line: index + 1, text }] : [];
  });
  const tasks = tasksText.split(/\r?\n/).flatMap((text, index) => {
    const match = /^\s*- \[([ x])\]\*?\s+(\d+(?:\.\d+)?)(?:\.\s|\s).+?\(covers reqs?\s+([\d,\s]+)\)/.exec(text);
    if (!match) return [];
    const requirements = match[3]
      .split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value > 0);
    return requirements.length ? [{
      id: match[2],
      file: tasksFile,
      line: index + 1,
      text,
      done: match[1] === "x",
      requirements,
    }] : [];
  });
  return { requirements, tasks };
}

function taskStatus(contents: string, taskId: string) {
  const expression = new RegExp(`^\\s*- \\[([ x])\\]\\*?\\s+${taskIdPattern(taskId)}(?:\\.\\s|\\s)`, "m");
  return expression.exec(contents)?.[1] ?? null;
}

async function taskTickingCommit(root: string, task: TraceTask): Promise<TraceCommit | undefined> {
  const log = await git(root, [
    "log",
    "--reverse",
    `-G${taskIdPattern(task.id)}`,
    "--format=%H%x1f%h%x1f%s",
    "--",
    task.file,
  ]);

  for (const record of log.split(/\r?\n/)) {
    const [sha, shortSha, subject] = record.split("\u001f");
    if (!sha || !shortSha || subject === undefined) continue;
    let parent: string;
    let before: string;
    let after: string;
    try {
      parent = (await git(root, ["rev-parse", `${sha}^`])).trim();
      [before, after] = await Promise.all([
        git(root, ["show", `${parent}:${task.file}`]),
        git(root, ["show", `${sha}:${task.file}`]),
      ]);
    } catch {
      continue;
    }
    if (taskStatus(before, task.id) !== " " || taskStatus(after, task.id) !== "x") continue;
    const changed = await git(root, ["show", "--format=", "--name-only", sha]);
    const files = changed.split(/\r?\n/).filter(isTraceableCodeFile).sort();
    return { sha, shortSha, subject, files };
  }
  return undefined;
}

export function isTraceableCodeFile(candidate: string) {
  const normalized = candidate.split("\\").join("/");
  return !normalized.startsWith(".kiro/")
    && !normalized.startsWith("docs/")
    && TRACEABLE_ROOTS.some((root) => normalized.startsWith(root));
}

/** Reads only contained spec files and Git metadata; results are memoized by HEAD. */
export async function readCityTrace(root: string): Promise<CityTrace> {
  try {
    const realRoot = await fs.realpath(root);
    const head = (await git(realRoot, ["rev-parse", "HEAD"])).trim();
    if (cached?.root === realRoot && cached.head === head) return cached.trace;

    const specsRoot = path.join(realRoot, ".kiro", "specs");
    const entries = await fs.readdir(specsRoot, { withFileTypes: true });
    const linked = { requirements: [] as TraceRequirement[], tasks: [] as TraceTask[] };
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const directory = path.join(specsRoot, entry.name);
      const [realDirectory, requirementsText, tasksText] = await Promise.all([
        fs.realpath(directory).catch(() => null),
        containedText(realRoot, path.join(directory, "requirements.md")),
        containedText(realRoot, path.join(directory, "tasks.md")),
      ]);
      if (!realDirectory || !inside(realRoot, realDirectory) || requirementsText === null || tasksText === null) continue;
      const specPath = `.kiro/specs/${entry.name}`;
      const parsed = parseTraceLinks({
        requirementsFile: `${specPath}/requirements.md`,
        requirementsText,
        tasksFile: `${specPath}/tasks.md`,
        tasksText,
      });
      linked.requirements.push(...parsed.requirements);
      linked.tasks.push(...parsed.tasks);
    }

    const requirementByNumberAndSpec = new Map(linked.requirements.map((requirement) => [
      `${path.dirname(requirement.file)}:${requirement.number}`,
      requirement,
    ]));
    const tasks = await Promise.all(linked.tasks.map(async (task) => {
      const requirement = task.requirements.length === 1
        ? requirementByNumberAndSpec.get(`${path.dirname(task.file)}:${task.requirements[0]}`)
        : undefined;
      const commit = task.done ? await taskTickingCommit(realRoot, task) : undefined;
      return { ...task, ...(requirement ? { requirement } : {}), ...(commit ? { commit } : {}) };
    }));
    const trace = {
      requirements: linked.requirements.sort((a, b) => `${a.file}:${a.line}`.localeCompare(`${b.file}:${b.line}`)),
      tasks: tasks.sort((a, b) => `${a.file}:${a.line}`.localeCompare(`${b.file}:${b.line}`)),
      codeFiles: [...new Set(tasks.flatMap((task) => task.commit?.files ?? []))].sort(),
    };
    cached = { root: realRoot, head, trace };
    return trace;
  } catch {
    return { requirements: [], tasks: [], codeFiles: [] };
  }
}

export function clearCityTraceCache() {
  cached = undefined;
}

export const traceabilityConstants = { GIT_TIMEOUT_MS, TRACEABLE_ROOTS };
