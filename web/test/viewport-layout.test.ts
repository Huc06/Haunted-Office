import assert from "node:assert/strict";
import test from "node:test";

import type { CityBuilding } from "../src/lib/city";
import {
  bottomUiHeightBudget,
  cityFreeViewport,
  wholeCityFrameFitsFreeViewport,
} from "../src/components/city/viewport-layout";

const buildings: CityBuilding[] = [
  { id: "code", path: "web/src/city.ts", label: "city.ts", district: "code", kind: "code" },
  { id: "docs", path: "docs/kiro-handbook.md", label: "kiro-handbook.md", district: "docs", kind: "docs" },
];

test("bottom UI height budget stays compact at inspected laptop and large viewports", () => {
  assert.equal(bottomUiHeightBudget({ width: 1200, height: 668 }), 120);
  assert.equal(bottomUiHeightBudget({ width: 2880, height: 1624 }), 140);
  assert.ok(bottomUiHeightBudget({ width: 1920, height: 1080 }) <= 140);
});

test("Whole city ring fits between the open card, right edge, and dock-free canvas", () => {
  const laptop = { width: 1200, height: 668, dockHeight: 120, cardOpen: false };
  const large = { width: 2880, height: 1624, dockHeight: 140, cardOpen: true };

  assert.equal(wholeCityFrameFitsFreeViewport(buildings, laptop), true);
  assert.equal(wholeCityFrameFitsFreeViewport(buildings, large), true);
  assert.ok(cityFreeViewport(large).leftReserve > 0, "the open card reserves horizontal camera space");
  assert.ok(cityFreeViewport(laptop).contentHeight < laptop.height, "the dock is excluded from the camera canvas");
});
