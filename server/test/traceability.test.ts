import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";

import {
  clearCityTraceCache,
  isTraceableCodeFile,
  parseTraceLinks,
  readCityTrace,
} from "../src/traceability.js";

const execFile = promisify(execFileCallback);

async function git(root: string, args: string[]) {
  return execFile("git", args, { cwd: root, timeout: 5_000 });
}

async function write(root: string, relativePath: string, contents: string) {
  const target = path.join(root, relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents, "utf8");
}

async function commit(root: string, subject: string) {
  await git(root, ["add", "-A"]);
  await git(root, ["commit", "-m", subject]);
}

async function withFixture(run: (root: string) => Promise<void>) {
  const root = await mkdtemp(path.join(os.tmpdir(), "haunted-traceability-"));
  try {
    await git(root, ["init"]);
    await git(root, ["config", "user.email", "trace@example.invalid"]);
    await git(root, ["config", "user.name", "Trace fixture"]);
    await run(root);
  } finally {
    clearCityTraceCache();
    await rm(root, { recursive: true, force: true });
  }
}

test("parses singular and plural requirement coverage from source-cited task lines", () => {
  const parsed = parseTraceLinks({
    requirementsFile: ".kiro/specs/example/requirements.md",
    requirementsText: "1. First requirement\n2. Second requirement\n",
    tasksFile: ".kiro/specs/example/tasks.md",
    tasksText: "- [ ] 1.1 Link one. (covers req 1)\n  - [x] 1.2 Link two. (covers reqs 1, 2)\n- [ ] 2. No cover.\n",
  });
  assert.deepEqual(parsed.requirements.map(({ number, file, line }) => ({ number, file, line })), [
    { number: 1, file: ".kiro/specs/example/requirements.md", line: 1 },
    { number: 2, file: ".kiro/specs/example/requirements.md", line: 2 },
  ]);
  assert.deepEqual(parsed.tasks.map(({ id, line, requirements }) => ({ id, line, requirements })), [
    { id: "1.1", line: 1, requirements: [1] },
    { id: "1.2", line: 2, requirements: [1, 2] },
  ]);
});

test("finds the earliest tick commit and keeps only in-scope code files", async () => {
  await withFixture(async (root) => {
    const requirements = "1. Trace source files.\n";
    const unchecked = "- [ ] 1.1 Follow the commit. (covers req 1)\n- [ ] 1.2 Leave untraced.\n";
    await write(root, ".kiro/specs/example/requirements.md", requirements);
    await write(root, ".kiro/specs/example/tasks.md", unchecked);
    await write(root, "web/src/first.ts", "export const first = 1;\n");
    await write(root, "docs/ignored.md", "ignored\n");
    await commit(root, "add trace task");

    await write(root, ".kiro/specs/example/tasks.md", unchecked.replace("- [ ] 1.1", "- [x] 1.1"));
    await write(root, "web/src/first.ts", "export const first = 2;\n");
    await write(root, "server/test/trace.test.ts", "export {};\n");
    await write(root, ".kiro/steering/ignored.md", "ignored\n");
    await write(root, "docs/ignored.md", "still ignored\n");
    await commit(root, "tick traced task");

    clearCityTraceCache();
    const trace = await readCityTrace(root);
    const task = trace.tasks.find((item) => item.id === "1.1");
    assert.ok(task?.commit);
    assert.equal(task.commit?.subject, "tick traced task");
    assert.deepEqual(task.commit?.files, ["server/test/trace.test.ts", "web/src/first.ts"]);
    assert.deepEqual(trace.codeFiles, ["server/test/trace.test.ts", "web/src/first.ts"]);
    assert.equal(trace.tasks.find((item) => item.id === "1.2")?.commit, undefined);
  });
});

test("filters traced files to the four Code district source roots", () => {
  for (const file of ["server/src/a.ts", "server/test/a.test.ts", "web/src/a.tsx", "web/test/a.test.ts"]) {
    assert.equal(isTraceableCodeFile(file), true, file);
  }
  for (const file of [".kiro/specs/a/tasks.md", "docs/a.md", "server/dist/a.js", "README.md", "web/package.json"]) {
    assert.equal(isTraceableCodeFile(file), false, file);
  }
});
