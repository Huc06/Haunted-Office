import type { BuildingLastTouched } from "./building-age";
import type { CityTimeline } from "./city-timeline-shared";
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
  "old-town",
  "timeline-road",
  "code",
  "docs",
] as const;

export type DistrictId = (typeof DISTRICT_IDS)[number];

export type BuildingKind =
  | "spec"
  | "skill"
  | "steering"
  | "hook"
  | "mcp"
  | "agent"
  | "workflow"
  | "code"
  | "docs";

export interface SpecTaskFloor {
  done: boolean;
  optional: boolean;
}

export type BuildingContent =
  | {
      type: "spec";
      tasksPath: string;
      taskCount: number;
      completedTaskCount: number;
      floorCount: number;
      floors: SpecTaskFloor[];
      overflowTaskCount: number;
    }
  | {
      type: "steering";
      nonEmptyLineCount: number;
      height: number;
      decisionCount: number;
    }
  | {
      type: "agent";
      resourceCount: number;
    }
  | {
      type: "skill";
      shelfCount: number;
    };

export interface CityBuilding {
  id: string;
  path: string;
  label: string;
  district: DistrictId;
  kind: BuildingKind;
  content?: BuildingContent;
  lastTouched?: BuildingLastTouched;
}

export interface CrewMember {
  id: "Chief" | "Scout" | "Builder" | "Keeper";
  path: string;
}

export function buildingVisualHeight(building: CityBuilding) {
  if (building.content?.type === "spec") {
    return 3.25 + Math.max(0, building.content.floorCount - 1) * 0.3;
  }
  if (building.content?.type === "steering") return building.content.height + 1;
  return building.kind === "hook" ? 4.15 : building.kind === "steering" ? 3.65 : 3.25;
}

export type CityRelationKind = "Loads" | "Guards" | "Uses MCP" | "Cited by";

export interface CityRelation {
  from: string;
  to: string;
  kind: CityRelationKind;
}

export type CitySearchCategory = "heading" | "decision" | "requirement" | "task" | "line" | "agent" | "skill" | "ghost" | "docs" | "readme";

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
  timeline: CityTimeline;
  trace: CityTraceData;
}

export interface CityTraceRequirement {
  number: number;
  file: string;
  line: number;
  text: string;
}

export interface CityTraceCommit {
  sha: string;
  shortSha: string;
  subject: string;
  files: string[];
}

export interface CityTraceTask {
  id: string;
  file: string;
  line: number;
  text: string;
  done: boolean;
  requirements: number[];
  commit?: CityTraceCommit;
}

export interface CityTraceData {
  requirements: CityTraceRequirement[];
  tasks: CityTraceTask[];
  codeFiles: string[];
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
    id: "old-town",
    name: "Old town",
    subtitle: "Removed .kiro items",
    color: districtPalette["old-town"],
    x: 0,
    z: -27,
    width: 30,
    depth: 7,
  },
  {
    id: "timeline-road",
    name: "Timeline road",
    subtitle: "Commits that touched .kiro",
    color: districtPalette["timeline-road"],
    x: 0,
    z: 28,
    width: 34,
    depth: 5,
  },
  {
    id: "code",
    name: "Code district",
    subtitle: "Traced source files",
    color: districtPalette.code,
    x: 33,
    z: 5,
    width: 16,
    depth: 24,
  },
  {
    id: "docs",
    name: "Docs quarter",
    subtitle: "Repository Markdown",
    color: districtPalette.docs,
    x: -33,
    z: 5,
    width: 16,
    depth: 24,
  },
];

export const districtById = Object.fromEntries(
  DISTRICTS.map((district) => [district.id, district]),
) as Record<DistrictId, DistrictDefinition>;
