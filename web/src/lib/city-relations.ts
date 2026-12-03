import type { CityBuilding, CityRelation, CrewMember } from "./city";

export type RelationSelection =
  | { type: "ghost"; id: string }
  | { type: "building"; id: string }
  | { type: "district"; id: string }
  | { type: "crew"; id: string }
  | { type: "task"; id: string; file: string }
  | null;

export function relationOwnerId(selection: RelationSelection, crew: CrewMember[]) {
  if (!selection) return null;
  if (selection.type === "ghost") return `ghost:${selection.id}`;
  if (selection.type === "building") return selection.id;
  if (selection.type === "crew") return crew.find((member) => member.id === selection.id)?.path ?? null;
  return null;
}

export function visibleRelations(
  selection: RelationSelection,
  relations: CityRelation[],
  crew: CrewMember[],
) {
  const ownerId = relationOwnerId(selection, crew);
  if (!ownerId) return [];
  return relations.filter((relation) => relation.from === ownerId || relation.to === ownerId);
}

export function relatedBuildingIds(
  selection: RelationSelection,
  relations: CityRelation[],
  crew: CrewMember[],
  buildings: CityBuilding[],
) {
  const buildingIds = new Set(buildings.map((building) => building.id));
  const ownerId = relationOwnerId(selection, crew);
  if (!ownerId) return new Set<string>();
  const related = new Set<string>();
  for (const relation of visibleRelations(selection, relations, crew)) {
    const otherId = relation.from === ownerId ? relation.to : relation.from;
    if (buildingIds.has(otherId)) related.add(otherId);
  }
  return related;
}

export function isUnrelatedBuilding(
  buildingId: string,
  selection: RelationSelection,
  relations: CityRelation[],
  crew: CrewMember[],
  buildings: CityBuilding[],
) {
  if (!selection) return false;
  const ownerId = relationOwnerId(selection, crew);
  if (ownerId === buildingId) return false;
  return !relatedBuildingIds(selection, relations, crew, buildings).has(buildingId);
}
