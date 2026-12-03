import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { discoverCity } from "../src/lib/city-reader";
import { visibleRelations } from "../src/lib/city-relations";
import { searchCity, searchResultKey } from "../src/lib/city-search";
import { frameSearchBuilding, SEARCH_BUILDING_DISTANCE } from "../src/lib/search-framing";
import { CAMERA_DEPTH_RATIO, CAMERA_FOV, CAMERA_HEIGHT_RATIO } from "../src/components/city/layout";
import type { CitySearchEntry } from "../src/lib/city";
import type { Ghost } from "../src/lib/ghost";

async function fixtureRoot() {
  const root = await mkdtemp(path.join(tmpdir(), "haunted-office-city-"));
  await Promise.all([
    mkdir(path.join(root, ".kiro", "agents"), { recursive: true }),
    mkdir(path.join(root, ".kiro", "hooks"), { recursive: true }),
    mkdir(path.join(root, ".kiro", "settings"), { recursive: true }),
    mkdir(path.join(root, ".kiro", "skills", "trusted"), { recursive: true }),
    mkdir(path.join(root, ".kiro", "specs", "alpha"), { recursive: true }),
    mkdir(path.join(root, ".kiro", "steering"), { recursive: true }),
  ]);
  await Promise.all([
    writeFile(path.join(root, ".kiro", "steering", "decisions.md"), "# Guarded decisions\ncache | Keep the cache local.\n"),
    writeFile(path.join(root, ".kiro", "steering", "product.md"), "# Product fact\nA real line.\n"),
    writeFile(path.join(root, ".kiro", "skills", "trusted", "SKILL.md"), "---\nname: trusted\ndescription: A real skill.\n---\n"),
    writeFile(path.join(root, ".kiro", "settings", "mcp.json"), JSON.stringify({ mcpServers: { office: {} } })),
    writeFile(path.join(root, ".kiro", "hooks", "guard.json"), JSON.stringify({ hooks: [{ action: { command: "npm --prefix server run decision-guard" } }] })),
    writeFile(path.join(root, ".kiro", "agents", "chief.json"), JSON.stringify({
      name: "chief",
      description: "Plans from real resources.",
      resources: [
        "file://.kiro/steering/product.md",
        "skill://.kiro/skills/trusted/SKILL.md",
        "file://.kiro/steering/missing.md",
        "file://../outside.md",
      ],
      mcpServers: { office: {} },
    }, null, 2)),
    writeFile(path.join(root, ".kiro", "specs", "alpha", "requirements.md"), `# Requirements\n181. WHEN a source is real, THE city SHALL index it.\n182. WHEN a long source exists, THE city SHALL ${"x".repeat(220)}.\n`),
    writeFile(path.join(root, ".kiro", "specs", "alpha", "tasks.md"), "# Tasks\n- [ ] 19.1 Index real facts.\n"),
    writeFile(path.join(root, ".kiro", "specs", "alpha", "design.md"), "# Real design heading\nA body line is not indexed.\n"),
  ]);
  return root;
}

const ghost: Ghost = {
  id: "ghost-1",
  type: "decision",
  building: ".kiro/steering/decisions.md",
  source: ".kiro/steering/decisions.md:2",
  evidence: "cache appeared in an action",
  surface: "cli",
  session: "fixture",
  status: "open",
  actions: ["approve", "exorcise", "bury"],
};

test("city relations resolve only discovered contained references", async () => {
  const root = await fixtureRoot();
  try {
    const city = await discoverCity({ root, ghosts: [ghost] });
    assert.deepEqual(city.relations, [
      { from: ".kiro/agents/chief.json", to: ".kiro/settings/mcp.json#office", kind: "Uses MCP" },
      { from: ".kiro/agents/chief.json", to: ".kiro/skills/trusted/SKILL.md", kind: "Loads" },
      { from: ".kiro/agents/chief.json", to: ".kiro/steering/product.md", kind: "Loads" },
      { from: ".kiro/hooks/guard.json#1", to: ".kiro/steering/decisions.md", kind: "Guards" },
      { from: "ghost:ghost-1", to: ".kiro/steering/decisions.md", kind: "Cited by" },
    ]);
    assert.equal(city.relations.some((relation) => relation.to.includes("missing") || relation.to.includes("outside")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("only the selected relation owner's edges are visible", () => {
  const relations = [
    { from: ".kiro/agents/chief.json", to: ".kiro/steering/product.md", kind: "Loads" as const },
    { from: ".kiro/hooks/guard.json#1", to: ".kiro/steering/decisions.md", kind: "Guards" as const },
  ];
  const crew = [{ id: "Chief" as const, path: ".kiro/agents/chief.json" }];
  assert.deepEqual(visibleRelations(null, relations, crew), []);
  assert.deepEqual(visibleRelations({ type: "crew", id: "Chief" }, relations, crew), [relations[0]]);
  assert.deepEqual(visibleRelations({ type: "building", id: ".kiro/steering/decisions.md" }, relations, crew), [relations[1]]);
});

test("the city index stays inside discovered files with real line numbers and bounded text", async () => {
  const root = await fixtureRoot();
  try {
    const city = await discoverCity({ root, ghosts: [ghost] });
    assert.ok(city.searchEntries.every((entry) => entry.file.startsWith(".kiro/")));
    assert.ok(city.searchEntries.every((entry) => entry.text.length <= 160));
    assert.deepEqual(city.searchEntries.find((entry) => entry.text.includes("source is real")), {
      buildingId: ".kiro/specs/alpha",
      file: ".kiro/specs/alpha/requirements.md",
      line: 2,
      text: "181. WHEN a source is real, THE city SHALL index it.",
      category: "requirement",
    });
    assert.equal(city.searchEntries.some((entry) => entry.text.includes("body line is not indexed")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("city search matches case-insensitively and ranks phrases before source categories", () => {
  const entries: CitySearchEntry[] = [
    { buildingId: "b", file: ".kiro/steering/product.md", line: 4, text: "A cache for one source", category: "line" },
    { buildingId: "a", file: ".kiro/specs/alpha/requirements.md", line: 2, text: "181. cache saved source requirement", category: "requirement" },
    { buildingId: "c", file: ".kiro/steering/decisions.md", line: 2, text: "cache source | Keep it local", category: "decision" },
    { buildingId: "d", file: ".kiro/specs/alpha/tasks.md", line: 2, text: "Task cache uses source", category: "task" },
  ];
  assert.deepEqual(searchCity(entries, "CACHE SOURCE").map((result) => result.buildingId), ["c", "a", "d", "b"]);
  assert.deepEqual(searchCity(entries, "cache").map((result) => result.buildingId), ["a", "d", "c", "b"]);
});

test("city search keeps one result for a ghost-cited source line", () => {
  const source = { buildingId: ".kiro/specs/haunted-city", file: ".kiro/specs/haunted-city/tasks.md", line: 135 };
  const results = searchCity([
    { ...source, text: "- [ ] Keeper accessibility checks.", category: "task" },
    { ...source, text: "Keeper's ghost cites this task.", category: "ghost" },
  ], "keeper");

  assert.equal(results.length, 1);
  assert.equal(results[0]?.category, "task");
  assert.equal(results[0]?.hasGhost, true);
  assert.equal(new Set(results.map((result) => result.resultKey)).size, results.length);
  assert.notEqual(
    searchResultKey({ ...source, category: "task" }),
    searchResultKey({ ...source, category: "ghost" }),
  );
});

test("search framing centers a building in the unoccluded area for every card and Inspector state", () => {
  const expected = [
    { cardOpen: false, inspectorOpen: false, freeArea: { left: 0, right: 2880 }, targetScreenX: 1440 },
    { cardOpen: true, inspectorOpen: false, freeArea: { left: 394, right: 2880 }, targetScreenX: 1637 },
    { cardOpen: false, inspectorOpen: true, freeArea: { left: 0, right: 2462 }, targetScreenX: 1231 },
    { cardOpen: true, inspectorOpen: true, freeArea: { left: 394, right: 2462 }, targetScreenX: 1428 },
  ];

  for (const state of expected) {
    const frame = frameSearchBuilding({
      target: [4, 0.3, -6],
      viewportWidth: 2880,
      aspect: 2880 / (1624 - 115),
      cardOpen: state.cardOpen,
      inspectorOpen: state.inspectorOpen,
      key: "search-test",
    });
    assert.deepEqual(frame.freeArea, state.freeArea);
    assert.equal(frame.targetScreenX, state.targetScreenX);
    assert.equal(frame.focus.distance, SEARCH_BUILDING_DISTANCE);
    assert.equal(frame.focus.adjustForLeftOverlay, false);

    const cameraDistance = frame.focus.distance * Math.hypot(CAMERA_HEIGHT_RATIO, CAMERA_DEPTH_RATIO);
    const halfViewWidth = cameraDistance
      * Math.tan((CAMERA_FOV * Math.PI) / 360)
      * (2880 / (1624 - 115));
    const projectedTargetScreenX = 1440
      + ((4 - frame.focus.position[0]) / halfViewWidth) * 1440;
    assert.ok(Math.abs(projectedTargetScreenX - state.targetScreenX) < 0.0001);
  }
});
