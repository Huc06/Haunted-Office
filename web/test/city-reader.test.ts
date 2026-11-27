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
