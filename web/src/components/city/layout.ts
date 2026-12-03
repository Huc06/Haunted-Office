import * as THREE from "three";
import { districtById, type CityBuilding, type DistrictId } from "@/lib/city";
import type { Ghost } from "@/lib/ghost";
import type { Position } from "./types";

export const CAMERA_FOV = 32;
export const CAMERA_HEIGHT_RATIO = 0.84;
export const CAMERA_DEPTH_RATIO = 1.08;

const wholeCityBounds = {
  minX: -43,
  maxX: 43,
  minZ: -31,
  maxZ: 31,
};

export function keeperWatchtowerPosition(): Position {
  return [-33, 0, 25];
}

const codeRoots = ["server/src/", "server/test/", "web/src/", "web/test/"];

export function buildingPosition(building: CityBuilding, index: number): Position {
  const district = districtById[building.district];
  if (building.district === "code") {
    const rootIndex = Math.max(0, codeRoots.findIndex((root) => building.path.startsWith(root)));
    const groupColumn = rootIndex % 2;
    const groupRow = Math.floor(rootIndex / 2);
    const localColumn = index % 2;
    const localRow = Math.floor(index / 2);
    return [
      district.x - 4 + groupColumn * 8 + (localColumn - 0.5) * 2.6,
      0.3,
      district.z - 6 + groupRow * 12 + localRow * 2.25,
    ];
  }
  if (building.district === "docs") {
    const column = index % 2;
    const row = Math.floor(index / 2);
    return [district.x - 3.4 + column * 4.1, 0.3, district.z - 7 + row * 2.65];
  }
  const column = index % 3;
  const row = Math.floor(index / 3);

  return [
    district.x + (column - 1) * 3.05,
    0.3,
    district.z + (row - 0.25) * 2.35,
  ];
}

export function buildPositions(buildings: CityBuilding[]) {
  const positions = new Map<string, Position>();

  for (const district of Object.values(districtById)) {
    buildings
      .filter((building) => building.district === district.id)
      .forEach((building, index, siblings) => {
        const localIndex = district.id === "code"
          ? siblings.filter((item) => codeRoots.find((root) => building.path.startsWith(root)) === codeRoots.find((root) => item.path.startsWith(root))).findIndex((item) => item.id === building.id)
          : index;
        positions.set(building.id, buildingPosition(building, localIndex));
      });
  }

  return positions;
}

export function positionForBuilding(
  building: CityBuilding,
  buildings: CityBuilding[],
): Position {
  const siblings = buildings.filter((item) => item.district === building.district);
  const index = siblings.findIndex((item) => item.id === building.id);
  const localSiblings = building.district === "code"
    ? siblings.filter((item) => codeRoots.find((root) => building.path.startsWith(root)) === codeRoots.find((root) => item.path.startsWith(root)))
    : siblings;
  const localIndex = localSiblings.findIndex((item) => item.id === building.id);

  return buildingPosition(building, Math.max(0, building.district === "code" ? localIndex : index));
}

export function hostForGhost(ghost: Ghost, buildings: CityBuilding[]) {
  return buildings.find(
    (building) =>
      ghost.building === building.path ||
      ghost.building.startsWith(`${building.path}/`),
  );
}

export function gravePlot(index: number): Position {
  return [11.25 + (index % 3) * 2.45, 0, 13.05 + Math.floor(index / 3) * 1.7];
}

export function graveGhostPosition(index: number): Position {
  const plot = gravePlot(index);
  return [plot[0], 1.75, plot[2] + 0.12];
}

export function ghostPosition(
  ghost: Ghost,
  buildings: CityBuilding[],
  positions: Map<string, Position>,
  allGhosts: Ghost[],
): Position {
  if (ghost.status === "buried") {
    const buried = allGhosts.filter((item) => item.status === "buried");
    const index = buried.findIndex((item) => item.id === ghost.id);
    return graveGhostPosition(Math.max(0, index));
  }

  const host = hostForGhost(ghost, buildings);
  const hostPosition = host ? positions.get(host.id) : undefined;

  if (host && hostPosition) {
    const siblings = allGhosts.filter(
      (item) => item.status === "open" && hostForGhost(item, buildings)?.id === host.id,
    );
    const index = Math.max(0, siblings.findIndex((item) => item.id === ghost.id));
    const radius = siblings.length > 1 ? 1.45 : 0;

    return [
      hostPosition[0] + Math.cos(index * 2.1) * radius,
      4.25,
      hostPosition[2] + Math.sin(index * 2.1) * radius,
    ];
  }

  const waiting = allGhosts.filter(
    (item) => item.status === "open" && !hostForGhost(item, buildings),
  );
  const index = Math.max(0, waiting.findIndex((item) => item.id === ghost.id));

  return [-2.6 + (index % 4) * 1.7, 1.35, -13.1 + Math.floor(index / 4) * 1.25];
}

export function expectedDistrict(buildingPath: string): DistrictId {
  if (buildingPath.startsWith(".kiro/specs/")) return "planning";
  if (buildingPath.startsWith(".kiro/skills/")) return "library";
  if (buildingPath.startsWith(".kiro/steering/")) return "courthouse";
  if (buildingPath.startsWith(".kiro/hooks/")) return "guards";
  if (buildingPath.startsWith(".kiro/settings/mcp.json")) return "harbor";
  if (buildingPath.startsWith(".kiro/agents/")) return "residential";
  if (buildingPath.startsWith(".kiro/workflows/")) return "rail-yard";
  return "gate";
}

export function wholeCityDistance(aspect: number) {
  const width = wholeCityBounds.maxX - wholeCityBounds.minX;
  const height = wholeCityBounds.maxZ - wholeCityBounds.minZ;
  const verticalTangent = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const horizontalTangent = verticalTangent * Math.max(aspect, 0.1);
  const slant = Math.hypot(CAMERA_HEIGHT_RATIO, CAMERA_DEPTH_RATIO);
  const depth = Math.max(width / (2 * horizontalTangent), height / (2 * verticalTangent));

  return Math.max(31, (depth * 0.92) / slant);
}

export function wholeCityPosition(): Position {
  return [
    (wholeCityBounds.minX + wholeCityBounds.maxX) / 2,
    0,
    (wholeCityBounds.minZ + wholeCityBounds.maxZ) / 2,
  ];
}
