import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";

import { parseDecisionFile } from "./decision-file.js";
import { GhostStore } from "./ghost-store.js";

const execFileAsync = promisify(execFile);

const DECISION_FILE = ".kiro/steering/decisions.md";
const DEPENDENCY_SECTIONS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"] as const;

export interface ReplayPayload {
  kind: "fs_write" | "execute_bash";
  toolName: string;
  toolInput: Record<string, unknown>;
}

export interface ReplayHit {
  commit: string;
  subject: string;
  kind: ReplayPayload["kind"];
  guard: string;
  source: string;
  reason: string;
}

export interface ReplayResult {
  repository: string;
  range: string;
  decisionFile: string;
  decisionCount: number;
  includeDocs: boolean;
  totalCommits: number;
  stoppedCommits: number;
  hits: ReplayHit[];
}

export interface ReplayOptions {
  repository: string;
  from?: string;
  includeDocs?: boolean;
}

async function git(repository: string, args: string[]): Promise<string> {
  // Argument array, never a shell string, so no value is ever interpreted by a shell.
  const { stdout } = await execFileAsync("git", ["-C", repository, ...args], { maxBuffer: 256 * 1024 * 1024 });
  return stdout;
}

function isDocument(path: string): boolean {
  return /\.(md|markdown|mdx)$/iu.test(path);
}

/** Parses `git show --unified=0` output into the added lines of each touched file. */
export function addedLinesByFile(diff: string): Map<string, string[]> {
  const files = new Map<string, string[]>();
  let current: string | null = null;
  // Inside a hunk, a line such as "+++ x" is content, not a file header.
  let inHunk = false;

  for (const line of diff.split(/\r?\n/u)) {
    if (line.startsWith("diff --git")) {
      inHunk = false;
      current = null;
      continue;
    }
    if (!inHunk && line.startsWith("+++ ")) {
      const target = line.slice(4).split("\t")[0] ?? "";
      if (target === "/dev/null") {
        current = null;
      } else {
        current = target.startsWith("b/") ? target.slice(2) : target;
        if (!files.has(current)) files.set(current, []);
      }
      continue;
    }
    if (!inHunk && line.startsWith("--- ")) continue;
    if (line.startsWith("@@")) {
      inHunk = true;
      continue;
    }
    if (inHunk && current !== null && line.startsWith("+")) files.get(current)?.push(line.slice(1));
  }
  return files;
}

async function readJson(repository: string, revision: string, path: string): Promise<Record<string, unknown>> {
  try {
    const text = await git(repository, ["show", `${revision}:${path}`]);
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function dependencyNames(packageJson: Record<string, unknown>): Set<string> {
  const names = new Set<string>();
  for (const section of DEPENDENCY_SECTIONS) {
    const entries = packageJson[section];
    if (typeof entries === "object" && entries !== null) {
      for (const name of Object.keys(entries)) names.add(name);
    }
  }
  return names;
}

/** The payloads an agent would have sent to make this commit. */
export async function payloadsForCommit(
  repository: string,
  sha: string,
  includeDocs: boolean,
): Promise<ReplayPayload[]> {
  const diff = await git(repository, ["show", "--format=", "--unified=0", "--no-color", "--no-renames", sha]);
  const payloads: ReplayPayload[] = [];

  for (const [path, added] of addedLinesByFile(diff)) {
    // Writing a decision down is not breaking it, so the decision file never counts, even with --include-docs.
    if (path === DECISION_FILE) continue;
    if (!includeDocs && isDocument(path)) continue;
    payloads.push({
      kind: "fs_write",
      toolName: "fs_write",
      toolInput: { path, content: added.join("\n") },
    });

    if (basename(path) === "package.json") {
      const before = dependencyNames(await readJson(repository, `${sha}^`, path));
      const after = dependencyNames(await readJson(repository, sha, path));
      for (const name of after) {
        if (before.has(name)) continue;
        payloads.push({
          kind: "execute_bash",
          toolName: "execute_bash",
          toolInput: { command: `npm install ${name}` },
        });
      }
    }
  }
  return payloads;
}

export async function repositoryRoot(directory: string): Promise<string> {
  return (await git(directory, ["rev-parse", "--show-toplevel"])).trim();
}

/** Replays history through the same substring match the live guard uses. No server, no token. */
export async function replayRepository(options: ReplayOptions): Promise<ReplayResult> {
  const repository = await repositoryRoot(options.repository);
  const includeDocs = options.includeDocs ?? false;
  const range = options.from === undefined ? "all commits" : `${options.from}..HEAD`;

  const decisionText = await readFile(resolve(repository, DECISION_FILE), "utf8");
  const decisions = parseDecisionFile(decisionText);
  const guardBySource = new Map(decisions.map((entry) => [`${DECISION_FILE}:${entry.line}`, entry.guard]));

  const logArguments = ["log", "--no-merges", "--reverse", "--format=%H%x09%s"];
  if (options.from !== undefined) logArguments.push(`${options.from}..HEAD`);
  const commits = (await git(repository, logArguments))
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => {
      const [sha = "", ...subject] = line.split("\t");
      return { sha, subject: subject.join("\t") };
    });

  const directory = await mkdtemp(join(tmpdir(), "haunted-office-replay-"));
  try {
    const store = new GhostStore(join(directory, "replay-store.json"));
    for (const entry of decisions) {
      await store.recordDecision({
        id: randomUUID(),
        guard: entry.guard,
        reason: entry.reason,
        source: `${DECISION_FILE}:${entry.line}`,
        createdAt: new Date().toISOString(),
      });
    }

    const hits: ReplayHit[] = [];
    for (const commit of commits) {
      for (const payload of await payloadsForCommit(repository, commit.sha, includeDocs)) {
        const result = await store.checkApproval({
          toolName: payload.toolName,
          toolInput: payload.toolInput,
          surface: "cli",
          session: `replay-${commit.sha.slice(0, 7)}`,
        });
        if (!result.matched) continue;
        hits.push({
          commit: commit.sha,
          subject: commit.subject,
          kind: payload.kind,
          guard: guardBySource.get(result.source ?? "") ?? "unknown",
          source: result.source ?? "unknown",
          reason: result.reason ?? "",
        });
        break; // a commit counts once
      }
    }

    return {
      repository,
      range,
      decisionFile: DECISION_FILE,
      decisionCount: decisions.length,
      includeDocs,
      totalCommits: commits.length,
      stoppedCommits: hits.length,
      hits,
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function formatReplay(result: ReplayResult): string {
  const lines: string[] = [];
  lines.push(`${result.stoppedCommits} of ${result.totalCommits} commits would have been stopped.`);
  lines.push("");
  for (const hit of result.hits) {
    lines.push(`  ${hit.commit.slice(0, 7)}  ${hit.kind}  guard "${hit.guard}"  ${hit.source}  ${hit.subject}`);
  }
  if (result.hits.length === 0) lines.push("  No commit matched a recorded decision.");
  lines.push("");
  lines.push("Method");
  lines.push(`  Repository:  ${result.repository}`);
  lines.push(`  Commits:     ${result.range}, merges skipped, counted once each`);
  lines.push(`  Decisions:   ${result.decisionCount} from ${result.decisionFile} in the working tree`);
  lines.push(`  Documents:   ${result.includeDocs ? "counted" : "Markdown files skipped"}`);
  lines.push("  This is a hindsight replay: decisions recorded after the fact are applied to old commits.");
  lines.push("  The match is the same substring test the live guard uses. Nothing was tuned to raise the number.");
  return lines.join("\n");
}

interface CliArguments {
  repository: string;
  from?: string;
  includeDocs: boolean;
  jsonPath?: string;
}

function parseArguments(argv: string[], baseDirectory: string): CliArguments {
  const parsed: CliArguments = { repository: baseDirectory, includeDocs: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? "";
    if (argument === "--include-docs") parsed.includeDocs = true;
    else if (argument === "--from") parsed.from = argv[++index];
    else if (argument === "--json") parsed.jsonPath = resolve(baseDirectory, argv[++index] ?? "");
    else if (!argument.startsWith("--")) parsed.repository = resolve(baseDirectory, argument);
    else throw new Error(`Unknown option ${argument}`);
  }
  if (parsed.from !== undefined && parsed.from.startsWith("-")) throw new Error("--from needs a commit.");
  return parsed;
}

async function main(): Promise<void> {
  // npm sets INIT_CWD to where the user ran the command, which is where relative paths should start.
  const baseDirectory = process.env.INIT_CWD ?? process.cwd();
  const options = parseArguments(process.argv.slice(2), baseDirectory);
  const result = await replayRepository(options);
  console.log(formatReplay(result));
  if (options.jsonPath !== undefined) {
    await writeFile(options.jsonPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    console.log(`\nWrote ${options.jsonPath}`);
  }
}

if (process.argv[1]?.endsWith("replay.ts") || process.argv[1]?.endsWith("replay.js")) {
  void main().catch((error: unknown) => {
    console.error(`Replay could not run: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  });
}
