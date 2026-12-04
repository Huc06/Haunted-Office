import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { addedLinesByFile, formatReplay, replayRepository } from "../src/replay.js";

const execFileAsync = promisify(execFile);

async function git(directory: string, ...args: string[]): Promise<void> {
  await execFileAsync("git", [
    "-C", directory,
    "-c", "user.name=Replay Test",
    "-c", "user.email=replay@example.invalid",
    "-c", "commit.gpgsign=false",
    ...args,
  ]);
}

async function put(directory: string, path: string, contents: string): Promise<void> {
  const full = join(directory, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, contents, "utf8");
}

async function commit(directory: string, message: string, files: Record<string, string>): Promise<void> {
  for (const [path, contents] of Object.entries(files)) await put(directory, path, contents);
  await git(directory, "add", "-A");
  await git(directory, "commit", "-q", "-m", message);
}

async function fixtureRepository(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "haunted-office-replay-test-"));
  await git(directory, "init", "-q");
  // 1. clean commit, with the decisions file and a package.json that has no forbidden dependency
  await commit(directory, "clean: add code and decisions", {
    "src/a.ts": "export const a = 1;\n",
    "package.json": JSON.stringify({ name: "fixture", dependencies: {} }, null, 2) + "\n",
    ".kiro/steering/decisions.md": "# Guarded decisions\nbetter-sqlite3 | No new database dependency.\n",
  });
  // 2. adds the forbidden dependency
  await commit(directory, "feat: add a database", {
    "package.json": JSON.stringify({ name: "fixture", dependencies: { "better-sqlite3": "^9.0.0" } }, null, 2) + "\n",
  });
  // 3. only mentions it in a document
  await commit(directory, "docs: note about better-sqlite3", {
    "docs/notes.md": "We decided against better-sqlite3.\n",
  });
  return directory;
}

test("replay counts 1 of 3 commits and skips the document mention", async () => {
  const directory = await fixtureRepository();
  try {
    const result = await replayRepository({ repository: directory });
    assert.equal(result.totalCommits, 3);
    assert.equal(result.stoppedCommits, 1);
    assert.equal(result.decisionCount, 1);
    assert.equal(result.hits[0]?.guard, "better-sqlite3");
    assert.equal(result.hits[0]?.source, ".kiro/steering/decisions.md:2");
    assert.match(formatReplay(result), /^1 of 3 commits would have been stopped\./);
    assert.match(formatReplay(result), /hindsight replay/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("replay counts the document mention when documents are included", async () => {
  const directory = await fixtureRepository();
  try {
    const result = await replayRepository({ repository: directory, includeDocs: true });
    assert.equal(result.stoppedCommits, 2);
    assert.equal(result.totalCommits, 3);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("replay writes nothing into the repository", async () => {
  const directory = await fixtureRepository();
  try {
    await replayRepository({ repository: directory });
    const { stdout } = await execFileAsync("git", ["-C", directory, "status", "--porcelain"]);
    assert.equal(stdout.trim(), "");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a line that looks like a file header inside a hunk is content", () => {
  const diff = [
    "diff --git a/x.txt b/x.txt",
    "--- a/x.txt",
    "+++ b/x.txt",
    "@@ -0,0 +1,2 @@",
    "+first",
    "+++ not a header",
    "",
  ].join("\n");
  assert.deepEqual(addedLinesByFile(diff).get("x.txt"), ["first", "++ not a header"]);
});
