import { districtPalette } from "./palette";

export const DISTRICT_IDS = [
  "gate",
  "planning",
  "plaza",
  "library",
  "courthouse",
  "guards",
  "harbor",
  "residential",
  "rail-yard",
  "graveyard",
] as const;

export type DistrictId = (typeof DISTRICT_IDS)[number];

export type BuildingKind =
  | "spec"
  | "skill"
  | "steering"
  | "hook"
  | "mcp"
  | "agent"
  | "workflow";

export interface CityBuilding {
  id: string;
  path: string;
  label: string;
  district: DistrictId;
  kind: BuildingKind;
}

export interface CrewMember {
  id: "Chief" | "Scout" | "Builder" | "Keeper";
  path: string;
}

export type CityRelationKind = "Loads" | "Guards" | "Uses MCP" | "Cited by";

export interface CityRelation {
  from: string;
  to: string;
  kind: CityRelationKind;
}

export type CitySearchCategory = "heading" | "decision" | "requirement" | "task" | "line" | "agent" | "skill" | "ghost";

export interface CitySearchEntry {
  buildingId: string;
  file: string;
  line: number;
  text: string;
  category: CitySearchCategory;
}

export interface CityData {
  buildings: CityBuilding[];
  crew: CrewMember[];
  relations: CityRelation[];
  searchEntries: CitySearchEntry[];
}

export interface DistrictDefinition {
  id: DistrictId;
  name: string;
  subtitle: string;
  color: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export const DISTRICTS: DistrictDefinition[] = [
  {
    id: "gate",
    name: "Gate",
    subtitle: "Unmatched ghosts wait here",
    color: districtPalette.gate,
    x: 0,
    z: -13,
    width: 12,
    depth: 5,
  },
  {
    id: "planning",
    name: "Planning office",
    subtitle: "One hall per spec",
    color: districtPalette.planning,
    x: -14,
    z: -5,
    width: 10,
    depth: 7,
  },
  {
    id: "plaza",
    name: "Plaza",
    subtitle: "The Crew gathers here",
    color: districtPalette.plaza,
    x: 0,
    z: -5,
    width: 10,
    depth: 7,
  },
  {
    id: "library",
    name: "Keeper's Library",
    subtitle: "One library per skill",
    color: districtPalette.library,
    x: 14,
    z: -5,
    width: 10,
    depth: 7,
  },
  {
    id: "courthouse",
    name: "Courthouse",
    subtitle: "One court per steering file",
    color: districtPalette.courthouse,
    x: -14,
    z: 5,
    width: 10,
    depth: 7,
  },
  {
    id: "guards",
    name: "Guard posts",
    subtitle: "One post per hook entry",
    color: districtPalette.guards,
    x: 0,
    z: 5,
    width: 10,
    depth: 7,
  },
  {
    id: "harbor",
    name: "Harbor",
    subtitle: "One pier per MCP server",
    color: districtPalette.harbor,
    x: 14,
    z: 5,
    width: 10,
    depth: 7,
  },
  {
    id: "residential",
    name: "Residential",
    subtitle: "One home per agent",
    color: districtPalette.residential,
    x: -14,
    z: 15,
    width: 10,
    depth: 7,
  },
  {
    id: "rail-yard",
    name: "Rail yard",
    subtitle: "One car per workflow",
    color: districtPalette["rail-yard"],
    x: 0,
    z: 15,
    width: 10,
    depth: 7,
  },
  {
    id: "graveyard",
    name: "Graveyard",
    subtitle: "Buried ghosts rest here",
    color: districtPalette.graveyard,
    x: 14,
    z: 15,
    width: 10,
    depth: 7,
  },
];

export const districtById = Object.fromEntries(
  DISTRICTS.map((district) => [district.id, district]),
) as Record<DistrictId, DistrictDefinition>;
