import assert from "node:assert/strict";
import test from "node:test";

import { keeperTourDelays, keeperTourOrder } from "../src/lib/keeper-tour";

const results = [
  { buildingId: "docs/guide.md", file: "docs/guide.md", line: 2, text: "Second", category: "docs" as const, hasGhost: false, label: "guide.md", resultKey: "a" },
  { buildingId: "README.md", file: "README.md", line: 1, text: "First", category: "readme" as const, hasGhost: false, label: "README.md", resultKey: "b" },
  { buildingId: "docs/guide.md", file: "docs/guide.md", line: 2, text: "Repeated", category: "docs" as const, hasGhost: false, label: "guide.md", resultKey: "c" },
];

test("Keeper tour retains ranked result order after its watchtower start and removes duplicate citations", () => {
  assert.deepEqual(keeperTourOrder(results).map((result) => `${result.file}:${result.line}`), [
    "docs/guide.md:2",
    "README.md:1",
  ]);
});

test("Keeper tour uses direct zero-delay steps with reduced motion", () => {
  assert.deepEqual(keeperTourDelays(3, true), [0, 0, 0]);
  assert.deepEqual(keeperTourDelays(3, false), [850, 1700, 2550]);
});
