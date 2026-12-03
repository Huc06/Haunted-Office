import { Line } from "@react-three/drei";
import * as THREE from "three";
import type { CityData, CityRelation } from "@/lib/city";
import { relationOwnerId, visibleRelations } from "@/lib/city-relations";
import type { Ghost } from "@/lib/ghost";
import type { InspectorSelection } from "../GhostPanel";
import { ghostPosition, positionForBuilding } from "./layout";
import type { Position } from "./types";
import { scenePalette } from "@/lib/palette";

function crewPosition(id: string, city: CityData): Position | null {
  const index = city.crew.findIndex((member) => member.id === id);
  return index < 0 ? null : [-2.4 + (index % 2) * 4.8, 1.25, -5 + Math.floor(index / 2) * 2.1];
}

function endpoint(
  id: string,
  city: CityData,
  ghosts: Ghost[],
  positions: Map<string, Position>,
): Position | null {
  if (id.startsWith("ghost:")) {
    const ghost = ghosts.find((item) => `ghost:${item.id}` === id);
    return ghost ? ghostPosition(ghost, city.buildings, positions, ghosts) : null;
  }
  const building = city.buildings.find((item) => item.id === id);
  return building ? positionForBuilding(building, city.buildings) : null;
}

function curve(from: Position, to: Position) {
  const middle = new THREE.Vector3(
    (from[0] + to[0]) / 2,
    Math.max(from[1], to[1]) + 2.8,
    (from[2] + to[2]) / 2,
  );
  return new THREE.CatmullRomCurve3([new THREE.Vector3(...from), middle, new THREE.Vector3(...to)]).getPoints(22);
}

export function Relations({
  city,
  ghosts,
  positions,
  selection,
  relations,
}: {
  city: CityData;
  ghosts: Ghost[];
  positions: Map<string, Position>;
  selection: InspectorSelection | null;
  relations: CityRelation[];
}) {
  const ownerId = relationOwnerId(selection, city.crew);
  const visible = visibleRelations(selection, relations, city.crew);
  if (!ownerId || !visible.length) return null;

  const source = selection?.type === "crew" ? crewPosition(selection.id, city) : endpoint(ownerId, city, ghosts, positions);
  if (!source) return null;

  return <group>{visible.map((relation) => {
    const otherId = relation.from === ownerId ? relation.to : relation.from;
    const target = endpoint(otherId, city, ghosts, positions);
    return target ? <Line key={`${relation.from}-${relation.to}-${relation.kind}`} points={curve(source, target)} color={scenePalette.pumpkin} lineWidth={1.1} transparent opacity={0.86} /> : null;
  })}</group>;
}
