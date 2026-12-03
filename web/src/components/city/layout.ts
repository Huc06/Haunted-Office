import * as THREE from "three";
import { districtById, type CityBuilding, type DistrictId } from "@/lib/city";
import type { Ghost } from "@/lib/ghost";
import { frameWholeCity, ringBuildingPosition } from "./ring-layout";
import type { Position } from "./types";

export const CAMERA_FOV = 32;
export const CAMERA_HEIGHT_RATIO = 0.84;
export const CAMERA_DEPTH_RATIO = 1.08;

export function keeperWatchtowerPosition(): Position {
  return [-33, 0, 25];
}

export function buildingPosition(building: CityBuilding, index: number, siblings: CityBuilding[] = [building]): Position {
  return ringBuildingPosition(building, index, siblings);
}

export function buildPositions(buildings: CityBuilding[]) {
  const positions = new Map<string, Position>();

  for (const district of Object.values(districtById)) {
    const siblings = buildings.filter((building) => building.district === district.id);
    siblings.forEach((building, index) => positions.set(building.id, buildingPosition(building, index, siblings)));
  }

  return positions;
}

export function positionForBuilding(
  building: CityBuilding,
  buildings: CityBuilding[],
): Position {
  const siblings = buildings.filter((item) => item.district === building.district);
  const index = siblings.findIndex((item) => item.id === building.id);
  return buildingPosition(building, Math.max(0, index), siblings);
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

/** @deprecated Whole-city camera work should use frameWholeCity with discovered Buildings. */
export function wholeCityDistance(aspect: number) {
  const width = 86;
  const height = 61;
  const verticalTangent = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const horizontalTangent = verticalTangent * Math.max(aspect, 0.1);
  const slant = Math.hypot(CAMERA_HEIGHT_RATIO, CAMERA_DEPTH_RATIO);
  return Math.max(31, Math.max(width / (2 * horizontalTangent), height / (2 * verticalTangent)) / slant);
}

export function wholeCityPosition(): Position {
  return frameWholeCity([], 16 / 9).position;
}
