import assert from "node:assert/strict";
import test from "node:test";

import type { CityBuilding } from "../src/lib/city";
import {
  compactGridDimensions,
  compactGridPosition,
  frameWholeCity,
  occupiedWholeCityBounds,
  ringBuildingPosition,
} from "../src/components/city/ring-layout";

const codeBuilding = (id: string): CityBuilding => ({
  id,
  path: `web/src/${id}.ts`,
  label: `${id}.ts`,
  district: "code",
  kind: "code",
});

const docsBuilding = (id: string): CityBuilding => ({
  id,
  path: `docs/${id}.md`,
  label: `${id}.md`,
  district: "docs",
  kind: "docs",
});

test("compact grids add columns before extending one long ring column", () => {
  const bounds = { minX: 0, maxX: 12, minZ: 0, maxZ: 8 };
  assert.deepEqual(compactGridDimensions(12, bounds), { columns: 5, rows: 3 });

  const positions = Array.from({ length: 12 }, (_, index) => compactGridPosition(index, 12, bounds));
  assert.ok(new Set(positions.map((position) => position[0])).size > 1);
  assert.ok(new Set(positions.map((position) => position[2])).size > 1);
  assert.ok(positions.every(([x, , z]) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ));
});

test("Code root blocks contain every file position without overlaps", () => {
  const codeBuildings = [
    { ...codeBuilding("server-src-a"), path: "server/src/a.ts" },
    { ...codeBuilding("server-test-a"), path: "server/test/a.test.ts" },
    { ...codeBuilding("web-src-a"), path: "web/src/a.ts" },
    { ...codeBuilding("web-test-a"), path: "web/test/a.test.ts" },
    { ...codeBuilding("server-src-b"), path: "server/src/b.ts" },
    { ...codeBuilding("server-test-b"), path: "server/test/b.test.ts" },
    { ...codeBuilding("web-src-b"), path: "web/src/b.ts" },
    { ...codeBuilding("web-test-b"), path: "web/test/b.test.ts" },
  ];
  const blockBounds = [
    { minX: 25.7, maxX: 32.3, minZ: -5.7, maxZ: 3.7 },
    { minX: 33.7, maxX: 40.3, minZ: -5.7, maxZ: 3.7 },
    { minX: 25.7, maxX: 32.3, minZ: 6.3, maxZ: 15.7 },
    { minX: 33.7, maxX: 40.3, minZ: 6.3, maxZ: 15.7 },
  ];
  const rootIndex = new Map([
    ["server/src/", 0],
    ["server/test/", 1],
    ["web/src/", 2],
    ["web/test/", 3],
  ]);
  const positions = codeBuildings.map((building, index) => ringBuildingPosition(building, index, codeBuildings));

  for (const [index, position] of positions.entries()) {
    const root = codeBuildings[index]!.path.match(/^(?:server|web)\/(?:src|test)\//)?.[0];
    const bounds = blockBounds[rootIndex.get(root!)!];
    assert.ok(
      position[0] >= bounds.minX && position[0] <= bounds.maxX && position[2] >= bounds.minZ && position[2] <= bounds.maxZ,
      `${codeBuildings[index]!.path} remains inside its source block`,
    );
  }

  assert.equal(new Set(positions.map(([x, , z]) => `${x},${z}`)).size, positions.length, "Code file positions do not overlap");
});

test("whole city framing includes occupied ring districts and moves them right of the left card reserve", () => {
  const buildings = [codeBuilding("one"), docsBuilding("handbook")];
  const bounds = occupiedWholeCityBounds(buildings);
  const fullFrame = frameWholeCity(buildings, 2880 / 1624);
  const reservedFrame = frameWholeCity(buildings, 2880 / 1624, 0.14);

  assert.ok(bounds.minX <= -41, "Docs quarter and watchtower are inside bounds");
  assert.ok(bounds.maxX >= 41, "Code district is inside bounds");
  assert.ok(reservedFrame.distance >= fullFrame.distance, "free-area framing never crops the city");
  assert.ok(reservedFrame.position[0] < fullFrame.position[0], "camera target shifts left so west ring content appears to the card's right");
});
