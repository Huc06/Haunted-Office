import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";

import fc from "fast-check";

import { GhostStore } from "../src/ghost-store.js";
import { runStaleTaskScan } from "../src/scan-stale.js";
import {
  discoverSpecTaskFiles,
  parseUntickedTaskLines,
  scanStaleTasks,
  staleTaskId,
  staleThresholdDays,
  type SpecTaskFile,
} from "../src/stale-task-scanner.js";

const execFile = promisify(execFileCallback);
const NOW = new Date("2026-12-01T00:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

interface Fixture {
  root: string;
  store: GhostStore;
  taskPath: string;
  writeTasks(contents: string): Promise<void>;
  commit(message: string, authorTime: Date): Promise<void>;
}

async function withFixture(run: (fixture: Fixture) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "haunted-office-stale-"));
  const taskPath = join(root, ".kiro", "specs", "sample", "tasks.md");
  await mkdir(join(root, ".kiro", "specs", "sample"), { recursive: true });
  await execFile("git", ["init"], { cwd: root });
  await execFile("git", ["config", "user.email", "tests@example.invalid"], { cwd: root });
  await execFile("git", ["config", "user.name", "Haunted Office tests"], { cwd: root });

  const fixture: Fixture = {
    root,
    store: new GhostStore(join(root, "ghosts.json")),
    taskPath,
    writeTasks: (contents) => writeFile(taskPath, contents, "utf8"),
    commit: async (message, authorTime) => {
      await execFile("git", ["add", ".kiro/specs"], { cwd: root });
      const date = authorTime.toISOString();
      await execFile("git", ["commit", "-m", message], {
        cwd: root,
        env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
      });
    },
  };

  try {
    await run(fixture);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function fixtureFile(): SpecTaskFile {
  return {
    absolutePath: "/tmp/unused/tasks.md",
    relativePath: ".kiro/specs/sample/tasks.md",
    specName: "sample",
  };
}

test("discovers contained task files and parses every indented unticked line", async () => {
  await withFixture(async ({ root, writeTasks, commit }) => {
    await writeTasks("# Tasks\n- [ ] Main task\n  - [ ] Indented task\n\t- [x] Done\n");
    await commit("add task file", new Date(NOW.getTime() - 10 * DAY));

    assert.deepEqual((await discoverSpecTaskFiles(root)).map((file) => file.relativePath), [".kiro/specs/sample/tasks.md"]);
    assert.deepEqual(
      parseUntickedTaskLines(fixtureFile(), "- [ ] Main\n  - [ ] Child\n- [x] Done\n").map((line) => [line.line, line.text]),
      [[1, "- [ ] Main"], [2, "  - [ ] Child"]],
    );

    const outside = await mkdtemp(join(tmpdir(), "haunted-office-outside-"));
    try {
      await mkdir(join(outside, "escape"), { recursive: true });
      await writeFile(join(outside, "escape", "tasks.md"), "- [ ] Escaped\n", "utf8");
      await symlink(join(outside, "escape"), join(root, ".kiro", "specs", "escaped"));
      assert.deepEqual((await discoverSpecTaskFiles(root)).map((file) => file.relativePath), [".kiro/specs/sample/tasks.md"]);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});

test("uses committed per-line blame times, excludes uncommitted lines, and honours strict thresholds", async () => {
  await withFixture(async ({ root, store, writeTasks, commit }) => {
    const authored = new Date(NOW.getTime() - 3 * DAY);
    await writeTasks("- [ ] Exactly threshold\n  - [ ] Old task\n");
    await commit("add committed tasks", authored);
    await writeTasks("- [ ] Exactly threshold\n  - [ ] Old task\n- [ ] Uncommitted task\n");

    const exact = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
    assert.equal(exact.staleLines, 0);
    const over = await scanStaleTasks(root, store, {
      now: new Date(NOW.getTime() + 1),
      environment: { HAUNTED_OFFICE_STALE_DAYS: "3" },
    });
    assert.equal(over.staleLines, 2);
    assert.equal((await store.list()).every((ghost) => !ghost.evidence.includes("Uncommitted")), true);

    await writeTasks("- [ ] Default threshold task\n");
    await commit("replace tasks", new Date(NOW.getTime() - 4 * DAY));
    const defaultResult = await scanStaleTasks(root, store, { now: NOW, environment: {} });
    assert.equal(defaultResult.staleLines, 1);
    const configuredResult = await scanStaleTasks(root, store, {
      now: NOW,
      environment: { HAUNTED_OFFICE_STALE_DAYS: "4" },
    });
    assert.equal(configuredResult.staleLines, 0);
    assert.equal(staleThresholdDays({}), 3);
    assert.equal(staleThresholdDays({ HAUNTED_OFFICE_STALE_DAYS: "1" }), 1);
    assert.equal(staleThresholdDays({ HAUNTED_OFFICE_STALE_DAYS: "14" }), 14);
    for (const value of ["", "0", "-1", "1.5"]) {
      assert.throws(
        () => staleThresholdDays({ HAUNTED_OFFICE_STALE_DAYS: value }),
        /HAUNTED_OFFICE_STALE_DAYS must be a positive whole number of days\./u,
      );
    }
  });
});

test("reconciles stable ghosts after moves, repeated scans, ticks, and burial", async () => {
  await withFixture(async ({ root, store, writeTasks, commit }) => {
    const old = new Date(NOW.getTime() - 7 * DAY);
    await writeTasks("- [ ] Keep this task\n- [ ] Bury this task\n");
    await commit("add stale tasks", old);

    const first = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
    assert.equal(first.created, 2);
    const [keep, bury] = await store.list();
    assert.equal(keep.id, staleTaskId(".kiro/specs/sample/tasks.md", "- [ ] Keep this task"));
    assert.deepEqual(
      { building: keep.building, source: keep.source, evidence: keep.evidence, status: keep.status, actions: keep.actions },
      {
        building: ".kiro/specs/sample",
        source: ".kiro/specs/sample/tasks.md:1",
        evidence: "- [ ] Keep this task (unticked for 7 days)",
        status: "open",
        actions: ["exorcise", "bury"],
      },
    );
    await store.transition(bury.id, "bury", "The team accepted this debt.");

    await writeTasks("# moved\n- [ ] Keep this task\n- [x] Bury this task\n");
    await commit("move and tick tasks", new Date(NOW.getTime() - 6 * DAY));
    const moved = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
    assert.equal(moved.updated, 1);
    assert.equal(moved.exorcised, 0);
    assert.equal(moved.preservedBuried, 1);
    const records = new Map((await store.list()).map((ghost) => [ghost.id, ghost]));
    assert.equal(records.get(keep.id)?.source, ".kiro/specs/sample/tasks.md:2");
    assert.equal(records.get(bury.id)?.status, "buried");

    const repeated = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
    assert.deepEqual({ created: repeated.created, updated: repeated.updated, exorcised: repeated.exorcised }, { created: 0, updated: 0, exorcised: 0 });

    await writeTasks("# everything resolved\n- [x] Keep this task\n");
    await commit("resolve open task", new Date(NOW.getTime() - 5 * DAY));
    const resolved = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
    assert.equal(resolved.exorcised, 1);
    assert.equal(records.get(keep.id)?.id, keep.id);
    assert.equal((await store.list()).find((ghost) => ghost.id === keep.id)?.status, "exorcised");
  });
});

test("entry point uses HAUNTED_OFFICE_STORE and makes no network request", async () => {
  await withFixture(async ({ root, writeTasks, commit }) => {
    await writeTasks("- [ ] Entry point task\n");
    await commit("add entry task", new Date(NOW.getTime() - 8 * DAY));
    const path = join(root, "nested", "custom-ghosts.json");
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error("The local stale task scanner must not make network requests.");
    }) as typeof fetch;
    try {
      const result = await runStaleTaskScan(root, {
        HAUNTED_OFFICE_STORE: path,
        HAUNTED_OFFICE_STALE_DAYS: "3",
      });
      assert.equal(result.created, 1);
      assert.equal((await new GhostStore(path).list()).length, 1);

      const concurrentPath = join(root, "nested", "concurrent-ghosts.json");
      await Promise.all(Array.from({ length: 4 }, () => runStaleTaskScan(root, {
        HAUNTED_OFFICE_STORE: concurrentPath,
        HAUNTED_OFFICE_STALE_DAYS: "3",
      })));
      assert.equal((await new GhostStore(concurrentPath).list()).length, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test("property: task identities ignore line position and parsing keeps valid indented tasks", async () => {
  const taskText = fc.stringMatching(/[A-Za-z0-9 ]{1,30}/).filter((value) => value.trim().length > 0);
  await fc.assert(
    fc.property(taskText, fc.nat({ max: 100 }), fc.nat({ max: 100 }), (text, first, second) => {
      const line = `  - [ ] ${text}`;
      assert.equal(staleTaskId(".kiro/specs/sample/tasks.md", line), staleTaskId(".kiro/specs/sample/tasks.md", line));
      assert.deepEqual(parseUntickedTaskLines(fixtureFile(), `${"\n".repeat(first)}${line}${"\n".repeat(second)}`)[0]?.text, line);
    }),
    { numRuns: 75 },
  );
});

test("property: unchanged scans are idempotent in temporary Git repositories", async () => {
  const taskText = fc.stringMatching(/[A-Za-z0-9]{1,12}/);
  await fc.assert(
    fc.asyncProperty(taskText, async (text) => {
      await withFixture(async ({ root, store, writeTasks, commit }) => {
        await writeTasks(`- [ ] ${text}\n`);
        await commit("add generated task", new Date(NOW.getTime() - 8 * DAY));
        const first = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
        const before = await readFile(join(root, "ghosts.json"), "utf8");
        const second = await scanStaleTasks(root, store, { now: NOW, environment: { HAUNTED_OFFICE_STALE_DAYS: "3" } });
        assert.equal(first.created, 1);
        assert.deepEqual({ created: second.created, updated: second.updated, exorcised: second.exorcised }, { created: 0, updated: 0, exorcised: 0 });
        assert.equal(await readFile(join(root, "ghosts.json"), "utf8"), before);
      });
    }),
    { numRuns: 20 },
  );
});
