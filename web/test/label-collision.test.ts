import assert from "node:assert/strict";
import test from "node:test";

import {
  offsetRectangle,
  placeScreenLabels,
  placeScreenMarkers,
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

test("markers stay below retained labels, hide with their own label, and cap per district", () => {
  const labels: ScreenLabel[] = [
    { id: "district:planning", priority: 1_000, rect: { x: 0, y: 0, width: 160, height: 50 } },
    { id: "building:visible", priority: 200, rect: { x: 220, y: 0, width: 88, height: 24 } },
    { id: "building:hidden", priority: 200, rect: { x: 0, y: 0, width: 160, height: 50 } },
  ];
  const placements = new Map(placeScreenMarkers(labels, [
    { id: "marker:00-visible", labelId: "building:visible", districtId: "planning", rect: { x: 220, y: 0, width: 12, height: 12 } },
    { id: "marker:01-over-label", labelId: "building:hidden", districtId: "planning", rect: { x: 16, y: 14, width: 12, height: 12 } },
    { id: "marker:10-one", labelId: "building:hidden", districtId: "planning", rect: { x: 180, y: 0, width: 12, height: 12 } },
    { id: "marker:20-two", labelId: "building:hidden", districtId: "planning", rect: { x: 198, y: 0, width: 12, height: 12 } },
    { id: "marker:30-three", labelId: "building:hidden", districtId: "planning", rect: { x: 216, y: 40, width: 12, height: 12 } },
    { id: "marker:40-four", labelId: "building:hidden", districtId: "planning", rect: { x: 234, y: 40, width: 12, height: 12 } },
  ]).map((placement) => [placement.id, placement] as const));

  assert.equal(placements.get("marker:00-visible")?.visible, false);
  assert.equal(placements.get("marker:01-over-label")?.visible, false);
  assert.equal(placements.get("marker:10-one")?.visible, true);
  assert.equal(placements.get("marker:20-two")?.visible, true);
  assert.equal(placements.get("marker:30-three")?.visible, true);
  assert.equal(placements.get("marker:40-four")?.visible, false);
});

test("hidden-label dots never overlap a visible Gate district label", () => {
  const placements = new Map(placeScreenMarkers([
    { id: "district:gate", priority: 1_000, rect: { x: 420, y: 180, width: 146, height: 46 } },
    { id: "building:waiting", priority: 200, rect: { x: 420, y: 180, width: 146, height: 46 } },
  ], [
    { id: "marker:gate-one", labelId: "building:waiting", districtId: "gate", rect: { x: 438, y: 194, width: 12, height: 12 } },
    { id: "marker:gate-two", labelId: "building:waiting", districtId: "gate", rect: { x: 520, y: 204, width: 12, height: 12 } },
  ]).map((placement) => [placement.id, placement] as const));

  assert.equal(placements.get("marker:gate-one")?.visible, false);
  assert.equal(placements.get("marker:gate-two")?.visible, false);
});

test("the Crew Html marker also yields to the projected Gate district label", () => {
  const placements = new Map(placeScreenMarkers([
    { id: "district:gate", priority: 1_000, rect: { x: 420, y: 180, width: 146, height: 46 } },
    { id: "crew:keeper", priority: 300, rect: { x: 420, y: 180, width: 64, height: 24 } },
  ], [
    // CityScene creates this exact ID for CrewMarker in Crew.tsx.
    { id: "marker:crew:keeper", labelId: "crew:keeper", districtId: "plaza", rect: { x: 500, y: 198, width: 12, height: 12 } },
  ]).map((placement) => [placement.id, placement] as const));

  assert.equal(placements.get("marker:crew:keeper")?.visible, false);
});
