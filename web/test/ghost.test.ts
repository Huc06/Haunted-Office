import assert from "node:assert/strict";
import test from "node:test";

import { actionsForGhost, visibleActionsForGhost, type Ghost, type GhostType } from "../src/lib/ghost";
import { ghostLabel, groupGhostLabels, shouldShowGhostLabel } from "../src/lib/ghost-label";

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

function testGhost(overrides: Partial<Ghost> = {}): Ghost {
  return {
    id: "ghost-1",
    type: "decision",
    building: ".kiro/steering/decisions.md",
    source: ".kiro/steering/decisions.md:12",
    evidence: "blocked decision",
    surface: "web",
    session: "test",
    status: "open",
    actions: ["approve", "exorcise", "bury"],
    ...overrides,
  };
}

test("ghostLabel uses a stale task number and its cited tasks.md source", () => {
  assert.equal(
    ghostLabel(testGhost({
      type: "stale-task",
      source: ".kiro/specs/haunted-city/tasks.md:134",
      evidence: "- [ ] 11.23 Add accessible rendering checks. (unticked for 6 days)",
    })),
    "Task 11.23 · tasks.md:134",
  );
});

test("ghostLabel names a stale task without a task number", () => {
  assert.equal(
    ghostLabel(testGhost({
      type: "stale-task",
      source: ".kiro/specs/haunted-city/tasks.md:134",
      evidence: "- [ ] Add accessible rendering checks. (unticked for 6 days)",
    })),
    "Stale task · tasks.md:134",
  );
});

test("ghostLabel uses a decision Ghost source basename", () => {
  assert.equal(ghostLabel(testGhost()), "decisions.md:12");
});

test("ghostLabel truncates long labels with an ellipsis", () => {
  const label = ghostLabel(testGhost({
    source: `.kiro/steering/${"very-long-decision-file-name-".repeat(3)}.md:123`,
  }));

  assert.ok(label.length <= 40);
  assert.ok(label.endsWith("…"));
});

test("ghostLabel never includes the Ghost's raw 64-hex ID", () => {
  const id = "0d5f02505016aeea2aa2d365349a576c9e1d9e3e2e880d1f9bf19bb539116d0f";
  const label = ghostLabel(testGhost({
    id,
    source: `.kiro/steering/${id}:12`,
  }));

  assert.equal(label.includes(id), false);
});

test("single-Ghost spots retain their labels", () => {
  const ghost = testGhost();
  const [group] = groupGhostLabels([ghost], () => "building:courthouse");

  assert.equal(shouldShowGhostLabel(ghost.id, group), true);
});

test("multi-Ghost spots show labels only for selected or hovered Ghosts", () => {
  const first = testGhost({ id: "first" });
  const second = testGhost({ id: "second" });
  const [group] = groupGhostLabels([first, second], () => "gate");

  assert.deepEqual(group.ghostIds, ["first", "second"]);
  assert.equal(shouldShowGhostLabel(first.id, group), false);
  assert.equal(shouldShowGhostLabel(first.id, group, first.id), true);
  assert.equal(shouldShowGhostLabel(second.id, group, undefined, second.id), true);
  assert.equal(shouldShowGhostLabel(first.id, group, undefined, second.id), false);
});
