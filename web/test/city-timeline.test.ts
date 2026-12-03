import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { buildingExistsAtCommit, parseTimelineLog, readCityTimeline, timelineConstants } from "../src/lib/city-timeline";

const execFile = promisify(execFileCallback);

async function git(root: string, args: string[]) {
  await execFile("git", args, { cwd: root, timeout: 5_000 });
}

async function commit(root: string, subject: string) {
  await git(root, ["add", ".kiro"]);
  await git(root, ["commit", "-m", subject]);
}

test("timeline tracks added, renamed, and deleted .kiro items in a temporary repository", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "haunted-timeline-"));
  try {
    await git(root, ["init"]);
    await git(root, ["config", "user.email", "test@example.invalid"]);
    await git(root, ["config", "user.name", "Timeline Test"]);
    const steering = path.join(root, ".kiro", "steering");
    await mkdir(steering, { recursive: true });
    await writeFile(path.join(steering, "old.md"), "# old\n");
    await commit(root, "add old steering");
    await rename(path.join(steering, "old.md"), path.join(steering, "new.md"));
    await commit(root, "rename old steering");
    await rm(path.join(steering, "new.md"));
    await commit(root, "delete new steering");

    const timeline = await readCityTimeline(root);
    assert.equal(timeline.commits.length, 3);
    assert.ok(timeline.commits[0]?.paths.includes(".kiro/steering/old.md"));
    assert.ok(timeline.commits[1]?.paths.includes(".kiro/steering/new.md"));
    assert.ok(!timeline.commits[1]?.paths.includes(".kiro/steering/old.md"));
    assert.ok(!timeline.commits[2]?.paths.includes(".kiro/steering/new.md"));
    assert.deepEqual(timeline.ruins.map((ruin) => ruin.path), [".kiro/steering/new.md", ".kiro/steering/old.md"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("timeline parsing caps records at the latest 300 commits", () => {
  const log = Array.from({ length: 301 }, (_, index) => (
    `\u001e${String(index).padStart(40, "0")}\u001f${String(index).padStart(7, "0")}\u001f2026-01-01T00:00:00Z\u001fcommit ${index}\nA\t.kiro/steering/${index}.md\n`
  )).join("");
  const timeline = parseTimelineLog(log);
  assert.equal(timeline.commits.length, timelineConstants.MAX_TIMELINE_COMMITS);
  assert.equal(timeline.commits[0]?.subject, "commit 299");
  assert.equal(timeline.commits.at(-1)?.subject, "commit 0");
});

test("historical building filtering uses only paths that existed at that commit", () => {
  const timeline = parseTimelineLog("\u001es2\u001fh2\u001f2026-01-02T00:00:00Z\u001fdelete\nD\t.kiro/specs/old/tasks.md\n\u001es1\u001fh1\u001f2026-01-01T00:00:00Z\u001fadd\nA\t.kiro/specs/old/tasks.md\n");
  assert.equal(buildingExistsAtCommit(".kiro/specs/old", timeline.commits[0]), true);
  assert.equal(buildingExistsAtCommit(".kiro/specs/old", timeline.commits[1]), false);
});
