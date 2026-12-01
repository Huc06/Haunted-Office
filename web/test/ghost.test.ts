import assert from "node:assert/strict";
import test from "node:test";

import { actionsForGhost, visibleActionsForGhost, type GhostType } from "../src/lib/ghost";

for (const type of ["decision", "stale-task"] as const satisfies readonly GhostType[]) {
  test(`${type} ghosts expose actions only for open and buried statuses`, () => {
    const openActions = actionsForGhost(type, "open");
    assert.deepEqual(
      openActions,
      type === "decision" ? ["approve", "exorcise", "bury"] : ["exorcise", "bury"],
    );
    assert.deepEqual(actionsForGhost(type, "buried"), ["revive"]);
    assert.deepEqual(actionsForGhost(type, "approved"), []);
    assert.deepEqual(actionsForGhost(type, "exorcised"), []);
  });
}

test("departed ghosts have no actions for the city to render", () => {
  for (const status of ["approved", "exorcised"] as const) {
    assert.equal(actionsForGhost("decision", status).includes("revive"), false);
    assert.deepEqual(visibleActionsForGhost({
      id: "departed", type: "decision", building: ".kiro/steering/tech.md", source: ".kiro/steering/tech.md:1",
      evidence: "resolved", surface: "web", session: "test", status, actions: ["revive"],
    }), []);
  }
});
