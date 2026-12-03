import * as THREE from "three";
import type { CityBuilding, DistrictDefinition } from "@/lib/city";
import { districtById } from "@/lib/city";
import type { Position } from "./types";

const CAMERA_FOV = 32;
const CAMERA_HEIGHT_RATIO = 0.84;
const CAMERA_DEPTH_RATIO = 1.08;

export interface GridBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GridDimensions {
  columns: number;
  rows: number;
}

export interface WholeCityFrame {
  position: Position;
  distance: number;
}

const CORE_BOUNDS: GridBounds = { minX: -20, maxX: 20, minZ: -17, maxZ: 19 };
const OLD_TOWN_BOUNDS: GridBounds = { minX: -15, maxX: 15, minZ: -30.5, maxZ: -23.5 };
const TIMELINE_BOUNDS: GridBounds = { minX: -17, maxX: 17, minZ: 25.5, maxZ: 30.5 };
const KEEPER_WATCHTOWER_BOUNDS: GridBounds = { minX: -35, maxX: -31, minZ: 23, maxZ: 27 };
const RING_DISTRICTS = new Set(["code", "docs"]);

export function compactGridDimensions(count: number, bounds: GridBounds): GridDimensions {
  if (count <= 0) return { columns: 0, rows: 0 };

  const width = Math.max(1, bounds.maxX - bounds.minX);
  const depth = Math.max(1, bounds.maxZ - bounds.minZ);
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * (width / depth))));

  return { columns, rows: Math.ceil(count / columns) };
}

export function compactGridPosition(index: number, count: number, bounds: GridBounds): Position {
  const { columns, rows } = compactGridDimensions(count, bounds);
  if (columns === 0 || rows === 0) return [0, 0.3, 0];

  const column = index % columns;
  const row = Math.floor(index / columns);
  const x = bounds.minX + ((column + 0.5) / columns) * (bounds.maxX - bounds.minX);
  const z = bounds.minZ + ((row + 0.5) / rows) * (bounds.maxZ - bounds.minZ);
  return [x, 0.3, z];
}

export function codeRoot(path: string) {
  return ["server/src/", "server/test/", "web/src/", "web/test/"].find((root) => path.startsWith(root)) ?? "other";
}

function codeBlockBounds(district: DistrictDefinition, rootIndex: number): GridBounds {
  const column = rootIndex % 2;
  const row = Math.floor(rootIndex / 2);
  const blockWidth = 6.6;
  const blockDepth = 9.4;
  const centerX = district.x - 4 + column * 8;
  const centerZ = district.z - 6 + row * 12;

  return {
    minX: centerX - blockWidth / 2,
    maxX: centerX + blockWidth / 2,
    minZ: centerZ - blockDepth / 2,
    maxZ: centerZ + blockDepth / 2,
  };
}

export function ringBuildingPosition(building: CityBuilding, index: number, siblings: CityBuilding[]): Position {
  const district = districtById[building.district];
  if (building.district === "code") {
    const root = codeRoot(building.path);
    const rootIndex = Math.max(0, ["server/src/", "server/test/", "web/src/", "web/test/", "other"].indexOf(root));
    const group = siblings.filter((item) => codeRoot(item.path) === root);
    const localIndex = Math.max(0, group.findIndex((item) => item.id === building.id));
    return compactGridPosition(localIndex, group.length, codeBlockBounds(district, rootIndex));
  }

  if (building.district === "docs") {
    return compactGridPosition(index, siblings.length, {
      minX: district.x - 6.1,
      maxX: district.x + 6.1,
      minZ: district.z - 9.4,
      maxZ: district.z + 9.4,
    });
  }

  return compactGridPosition(index, siblings.length, {
    minX: district.x - Math.min(3.4, district.width / 2 - 1.4),
    maxX: district.x + Math.min(3.4, district.width / 2 - 1.4),
    minZ: district.z - Math.min(2.6, district.depth / 2 - 1.25),
    maxZ: district.z + Math.min(2.6, district.depth / 2 - 1.25),
  });
}

function includeBounds(current: GridBounds, next: GridBounds): GridBounds {
  return {
    minX: Math.min(current.minX, next.minX),
    maxX: Math.max(current.maxX, next.maxX),
    minZ: Math.min(current.minZ, next.minZ),
    maxZ: Math.max(current.maxZ, next.maxZ),
  };
}

export function occupiedWholeCityBounds(buildings: readonly CityBuilding[]): GridBounds {
  let bounds = includeBounds(includeBounds(CORE_BOUNDS, OLD_TOWN_BOUNDS), TIMELINE_BOUNDS);
  bounds = includeBounds(bounds, KEEPER_WATCHTOWER_BOUNDS);

  for (const districtId of RING_DISTRICTS) {
    if (buildings.some((building) => building.district === districtId)) {
      const district = districtById[districtId as "code" | "docs"];
      bounds = includeBounds(bounds, {
        minX: district.x - district.width / 2,
        maxX: district.x + district.width / 2,
        minZ: district.z - district.depth / 2,
        maxZ: district.z + district.depth / 2,
      });
    }
  }

  return bounds;
}

export function frameWholeCity(
  buildings: readonly CityBuilding[],
  aspect: number,
  leftReserve = 0,
): WholeCityFrame {
  const bounds = occupiedWholeCityBounds(buildings);
  const safeAspect = Math.max(aspect, 0.1);
  const reserve = Math.min(0.36, Math.max(0, leftReserve));
  const padding = 0.04;
  const freeWidth = Math.max(0.2, 1 - reserve - padding * 2);
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxZ - bounds.minZ;
  const verticalTangent = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const horizontalTangent = verticalTangent * safeAspect;
  const horizontalDepth = width / (2 * horizontalTangent * freeWidth);
  const verticalDepth = height / (2 * verticalTangent * (1 - padding * 2));
  const slant = Math.hypot(CAMERA_HEIGHT_RATIO, CAMERA_DEPTH_RATIO);
  const depth = Math.max(horizontalDepth, verticalDepth);
  const leftEdge = reserve + padding;
  const horizontalHalfSpan = horizontalDepth * horizontalTangent;
  const positionX = bounds.minX + horizontalHalfSpan * (1 - 2 * leftEdge);

  return {
    position: [positionX, 0, (bounds.minZ + bounds.maxZ) / 2],
    distance: Math.max(31, (depth * 1.06) / slant),
  };
}
