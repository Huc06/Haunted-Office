import assert from "node:assert/strict";
import test from "node:test";

import { discoverCity } from "../src/lib/city-reader";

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
    city.buildings.filter((building) => building.district === "library"),
    [
      {
        id: ".kiro/skills/explain-ghost/SKILL.md",
        path: ".kiro/skills/explain-ghost/SKILL.md",
        label: "explain-ghost",
        district: "library",
        kind: "skill",
      },
      {
        id: ".kiro/skills/write-spec-task/SKILL.md",
        path: ".kiro/skills/write-spec-task/SKILL.md",
        label: "write-spec-task",
        district: "library",
        kind: "skill",
      },
    ],
  );
});
