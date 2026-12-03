import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { discoverCity } from "../src/lib/city-reader";

async function withFixture(run: (root: string) => Promise<void>) {
  const root = await mkdtemp(path.join(tmpdir(), "haunted-city-reader-"));
  try {
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function writeFixture(root: string, relativePath: string, content: string) {
  const target = path.join(root, relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");
}

function building(city: Awaited<ReturnType<typeof discoverCity>>, pathname: string) {
  const result = city.buildings.find((item) => item.path === pathname);
  assert.ok(result, `expected ${pathname} Building`);
  return result;
}

test("discoverCity returns every Crew member from the four profile files", async () => {
  const city = await discoverCity();

  assert.deepEqual(city.crew, [
    { id: "Builder", path: ".kiro/agents/builder.json" },
    { id: "Chief", path: ".kiro/agents/chief.json" },
    { id: "Keeper", path: ".kiro/agents/keeper.json" },
    { id: "Scout", path: ".kiro/agents/scout.json" },
  ]);
});

test("discoverCity returns both real Keeper's Library skill buildings", async () => {
  const city = await discoverCity();

  assert.deepEqual(
    city.buildings.filter((item) => item.district === "library").map((item) => item.path),
    [
      ".kiro/skills/explain-ghost/SKILL.md",
      ".kiro/skills/write-spec-task/SKILL.md",
    ],
  );
});

test("discoverCity derives Building content only from valid fixture-file lines", async () => {
  await withFixture(async (root) => {
    const taskLines = [
      "- [x] completed task",
      "- [ ]* optional task",
      "- [ ] ordinary task",
      ...Array.from({ length: 10 }, (_, index) => `- [ ] cap task ${index + 1}`),
      " - [x] indented task is not top-level",
      "- [X] uppercase marker is malformed",
      "- [ ]",
    ];
    await Promise.all([
      writeFixture(root, ".kiro/specs/alpha/tasks.md", taskLines.join("\n")),
      writeFixture(root, ".kiro/specs/empty/tasks.md", "- [X] malformed\n  - [ ] nested\n"),
      writeFixture(root, ".kiro/steering/decisions.md", "# decisions\nvalid | reason\nmalformed decision\nsecond | another reason\n| missing guard\n"),
      writeFixture(root, ".kiro/steering/notes.md", "\nA real line\n\nSecond real line\n"),
      writeFixture(root, ".kiro/agents/loaded.json", JSON.stringify({ resources: ["file://one", "skill://two", 3] })),
      writeFixture(root, ".kiro/agents/malformed.json", "{not JSON}"),
      writeFixture(root, ".kiro/skills/library/SKILL.md", "# Skill\n## Shelf one\n### Not a shelf\n##\n ## Indented\n## Shelf two\n"),
    ]);

    const city = await discoverCity({ root });
    const spec = building(city, ".kiro/specs/alpha");
    const emptySpec = building(city, ".kiro/specs/empty");
    const decisions = building(city, ".kiro/steering/decisions.md");
    const notes = building(city, ".kiro/steering/notes.md");
    const loadedAgent = building(city, ".kiro/agents/loaded.json");
    const malformedAgent = building(city, ".kiro/agents/malformed.json");
    const library = building(city, ".kiro/skills/library/SKILL.md");

    assert.deepEqual(spec.content, {
      type: "spec",
      tasksPath: ".kiro/specs/alpha/tasks.md",
      taskCount: 13,
      completedTaskCount: 1,
      floorCount: 12,
      floors: [
        { done: true, optional: false },
        { done: false, optional: true },
        { done: false, optional: false },
        ...Array.from({ length: 9 }, () => ({ done: false, optional: false })),
      ],
      overflowTaskCount: 1,
    });
    assert.deepEqual(emptySpec.content, {
      type: "spec",
      tasksPath: ".kiro/specs/empty/tasks.md",
      taskCount: 0,
      completedTaskCount: 0,
      floorCount: 1,
      floors: [],
      overflowTaskCount: 0,
    });
    assert.deepEqual(decisions.content, {
      type: "steering",
      nonEmptyLineCount: 5,
      height: 3.2,
      decisionCount: 2,
    });
    assert.deepEqual(notes.content, {
      type: "steering",
      nonEmptyLineCount: 2,
      height: 2.36,
      decisionCount: 0,
    });
    assert.deepEqual(loadedAgent.content, { type: "agent", resourceCount: 2 });
    assert.deepEqual(malformedAgent.content, { type: "agent", resourceCount: 0 });
    assert.deepEqual(library.content, { type: "skill", shelfCount: 2 });
  });
});
