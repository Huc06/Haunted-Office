import type { GhostAction } from "@/lib/ghost";
import type { KiroItem } from "@/lib/kiroItem";

export type DistrictId =
  | "gate"
  | "specs"
  | "plaza"
  | "skills"
  | "steering"
  | "hooks"
  | "mcp"
  | "agents"
  | "workflows"
  | "graveyard";

export type BuildingKind =
  | "spec_hall"
  | "skill_library"
  | "steering_court"
  | "hook_tower"
  | "mcp_pier"
  | "agent_house"
  | "workflow_car";

export type CrewId = "Chief" | "Scout" | "Builder" | "Keeper";

export interface DistrictMeta {
  id: DistrictId;
  name: string;
  /** Folder or concept the district stands for. */
  tag: string;
  subtitle: string;
  unitRule: string;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  accentHex: string;
  padColor: number;
}

/** A building drawn for one real .kiro/ item. Position is layout, never stored. */
export interface CityBuilding {
  id: string;
  item: KiroItem;
  district: DistrictId;
  kind: BuildingKind;
  worldX: number;
  worldZ: number;
  roofHeight: number;
  accentColor: number;
}

export interface CrewMember {
  id: CrewId;
  form: string;
  proposedRole: string;
  worldX: number;
  worldZ: number;
  facingY: number;
}

export interface Slot {
  worldX: number;
  worldZ: number;
}

/** One action taken in this tab. Kept in memory only, gone on reload. */
export interface PreviewLogEntry {
  id: string;
  at: string;
  ghostId: string;
  action: GhostAction;
  note: string;
}

export type CitySelection =
  | { type: "ghost"; id: string }
  | { type: "building"; id: string }
  | { type: "crew"; id: CrewId }
  | { type: "district"; id: DistrictId }
  | null;

export interface CameraFocusRequest {
  x: number;
  z: number;
  distance: number;
  nonce: number;
}
