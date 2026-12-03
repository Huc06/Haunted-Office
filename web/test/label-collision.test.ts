import assert from "node:assert/strict";
import test from "node:test";

import {
  offsetRectangle,
  placeScreenLabels,
  rectanglesIntersect,
  type ScreenLabel,
} from "../src/lib/label-collision";

function retainedRectangles(labels: readonly ScreenLabel[]) {
  const byId = new Map(labels.map((label) => [label.id, label]));
  return placeScreenLabels(labels)
    .filter((placement) => placement.visible)
    .map((placement) => offsetRectangle(byId.get(placement.id)!.rect, placement.offset));
}

test("screen collision placements retain no intersecting rectangles", () => {
  const labels: ScreenLabel[] = [
    { id: "district:gate", priority: 3, rect: { x: 0, y: 0, width: 120, height: 42 } },
    { id: "crew:builder", priority: 2, rect: { x: 8, y: 8, width: 64, height: 22 } },
    { id: "building:chief", priority: 1, rect: { x: 20, y: 10, width: 88, height: 34 } },
    { id: "building:harbor", priority: 1, rect: { x: 260, y: 80, width: 88, height: 34 } },
  ];
  const retained = retainedRectangles(labels);

  for (let left = 0; left < retained.length; left += 1) {
    for (let right = left + 1; right < retained.length; right += 1) {
      assert.equal(rectanglesIntersect(retained[left], retained[right]), false);
    }
  }
});

test("higher-priority labels are retained before colliding lower-priority labels", () => {
  const placements = placeScreenLabels([
    { id: "building:crew-chief", priority: 1, rect: { x: 0, y: 0, width: 160, height: 80 } },
    { id: "district:gate", priority: 3, rect: { x: 0, y: 0, width: 160, height: 80 } },
  ]);

  assert.deepEqual(placements, [
    { id: "building:crew-chief", visible: false, offset: { x: 0, y: 0 } },
    { id: "district:gate", visible: true, offset: { x: 0, y: 0 } },
  ]);
});

test("screen collision placement is deterministic across input order", () => {
  const labels: ScreenLabel[] = [
    { id: "crew:scout", priority: 2, rect: { x: 10, y: 6, width: 64, height: 22 } },
    { id: "district:plaza", priority: 3, rect: { x: 0, y: 0, width: 146, height: 44 } },
    { id: "building:chief", priority: 1, rect: { x: 14, y: 8, width: 88, height: 34 } },
  ];

  assert.deepEqual(placeScreenLabels(labels), placeScreenLabels([...labels].reverse()));
});
