import assert from "node:assert/strict";
import test from "node:test";

import {
  canPlayDecisionChime,
  decisionNotificationPayload,
  documentTitleForDecisionCount,
  newDecisionGhosts,
} from "../src/lib/decision-notifications";
import { focusTargetForDistrict } from "../src/lib/district-focus";
import type { Ghost } from "../src/lib/ghost";

function decision(id: string, overrides: Partial<Ghost> = {}): Ghost {
  return {
    id,
    type: "decision",
    building: ".kiro/steering/decisions.md",
    source: ".kiro/steering/decisions.md:12",
    evidence: "The protected token is secret-token and this is file content that must not notify.",
    surface: "cli",
    session: "session-with-token",
    status: "open",
    actions: ["approve", "exorcise", "bury"],
    reason: "The owner must decide whether to use the guarded dependency.",
    ...overrides,
  };
}

test("new decision detection reports only open decision ghosts not observed in an earlier poll", () => {
  const earlier = new Set(["known"]);
  const arriving = newDecisionGhosts(earlier, [
    decision("known"),
    decision("new"),
    decision("closed", { status: "approved" }),
    decision("stale", { type: "stale-task" }),
  ]);

  assert.deepEqual(arriving.map((ghost) => ghost.id), ["new"]);
});

test("decision count titles retain the plain title when no decisions are open", () => {
  assert.equal(documentTitleForDecisionCount(0), "Haunted Office");
  assert.equal(documentTitleForDecisionCount(4), "(4) Haunted Office");
});

test("decision chime rate limit permits one chime every five seconds", () => {
  assert.equal(canPlayDecisionChime(null, 10_000), true);
  assert.equal(canPlayDecisionChime(10_000, 14_999), false);
  assert.equal(canPlayDecisionChime(10_000, 15_000), true);
});

test("notification payload contains a short cited label and reason, never credentials or evidence", () => {
  const ghost = decision("ghost-id");
  const payload = decisionNotificationPayload(ghost);
  const serialized = JSON.stringify(payload);

  assert.deepEqual(payload, {
    title: "Kiro needs your decision",
    body: "decisions.md:12\nThe owner must decide whether to use the guarded dependency.",
    tag: "ghost-id",
  });
  assert.doesNotMatch(serialized, /secret-token|session-with-token|file content/i);
  assert.doesNotMatch(serialized, /\.kiro\/steering\/decisions\.md/);
});

test("district focus mapping uses stable district IDs for courthouse and graveyard camera targets", () => {
  assert.deepEqual(focusTargetForDistrict("courthouse"), { position: [-14, 0, 5], distance: 18.5 });
  assert.deepEqual(focusTargetForDistrict("graveyard"), { position: [13.7, 0, 14], distance: 18.5 });
});
