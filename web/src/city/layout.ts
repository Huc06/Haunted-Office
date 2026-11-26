// City layout: districts, crew spots, gate and grave slots, building placement.
// Everything here is computed on each render. Layout is UI state and is never stored.
import type { Ghost } from "@/lib/ghost";
import { itemHolds, type KiroItem, type KiroKind } from "@/lib/kiroItem";
import type {
  BuildingKind,
  CityBuilding,
  CrewMember,
  DistrictId,
  DistrictMeta,
  Slot,
} from "./types";

export const DISTRICTS: Record<DistrictId, DistrictMeta> = {
  gate: {
    id: "gate",
    name: "Gate",
    tag: "approvals",
    subtitle: "Ghosts whose building does not exist yet wait here.",
    unitRule: "One slot per waiting ghost",
    centerX: 0,
    centerZ: -19,
    width: 13,
    depth: 7.5,
    accentHex: "#d97706",
    padColor: 0xf6e6c8,
  },
  specs: {
    id: "specs",
    name: "Planning office",
    tag: ".kiro/specs/",
    subtitle: "Requirements, design and tasks for each feature.",
    unitRule: "One hall per spec folder",
    centerX: -18,
    centerZ: -7.5,
    width: 13,
    depth: 9,
    accentHex: "#0284c7",
    padColor: 0xdbeeff,
  },
  plaza: {
    id: "plaza",
    name: "Plaza",
    tag: "crew",
    subtitle: "Where the four crew members keep watch.",
    unitRule: "The crew stands here",
    centerX: 0,
    centerZ: -7.5,
    width: 11.5,
    depth: 9,
    accentHex: "#d97706",
    padColor: 0xf7e7cc,
  },
  skills: {
    id: "skills",
    name: "Keeper's library",
    tag: ".kiro/skills/",
    subtitle: "Procedures that repeat.",
    unitRule: "One library per skill folder",
    centerX: 18,
    centerZ: -7.5,
    width: 13,
    depth: 9,
    accentHex: "#059669",
    padColor: 0xd7f5e8,
  },
  steering: {
    id: "steering",
    name: "Courthouse",
    tag: ".kiro/steering/",
    subtitle: "Rules that must hold in every session.",
    unitRule: "One court per steering file",
    centerX: -18,
    centerZ: 4.5,
    width: 13,
    depth: 9,
    accentHex: "#e11d48",
    padColor: 0xfde2e7,
  },
  hooks: {
    id: "hooks",
    name: "Guard posts",
    tag: ".kiro/hooks/",
    subtitle: "Checks that run on an event.",
    unitRule: "One tower per hook file",
    centerX: 0,
    centerZ: 4.5,
    width: 11.5,
    depth: 9,
    accentHex: "#ea580c",
    padColor: 0xffead6,
  },
  mcp: {
    id: "mcp",
    name: "Harbor",
    tag: ".kiro/settings/mcp.json",
    subtitle: "MCP servers the crew can call.",
    unitRule: "One pier per server entry",
    centerX: 18,
    centerZ: 4.5,
    width: 13,
    depth: 9,
    accentHex: "#0891b2",
    padColor: 0xdaf3f7,
  },
  agents: {
    id: "agents",
    name: "Residential",
    tag: ".kiro/agents/",
    subtitle: "Custom agents and their limits.",
    unitRule: "One house per agent file",
    centerX: -18,
    centerZ: 16.5,
    width: 13,
    depth: 9,
    accentHex: "#7c3aed",
    padColor: 0xebe4ff,
  },
  workflows: {
    id: "workflows",
    name: "Rail yard",
    tag: ".kiro/workflows/",
    subtitle: "Multi-step recipes.",
    unitRule: "One car per workflow file",
    centerX: 0,
    centerZ: 16.5,
    width: 13,
    depth: 8.5,
    accentHex: "#ca8a04",
    padColor: 0xfef3c7,
  },
  graveyard: {
    id: "graveyard",
    name: "Graveyard",
    tag: "buried ghosts",
    subtitle: "Buried ghosts rest here with their reason. Any of them can be revived.",
    unitRule: "One grave per buried ghost",
    centerX: 18,
    centerZ: 16.5,
    width: 13,
    depth: 9,
    accentHex: "#475569",
    padColor: 0xd9e8dc,
  },
};

export const DISTRICT_ORDER: DistrictId[] = [
  "gate",
  "specs",
  "plaza",
  "skills",
  "steering",
  "hooks",
  "mcp",
  "agents",
  "workflows",
  "graveyard",
];

const KIND_TO_DISTRICT: Record<KiroKind, DistrictId> = {
  steering: "steering",
  spec: "specs",
  skill: "skills",
  hook: "hooks",
  mcp: "mcp",
  agent: "agents",
  workflow: "workflows",
};

const KIND_TO_MESH: Record<KiroKind, BuildingKind> = {
  steering: "steering_court",
  spec: "spec_hall",
  skill: "skill_library",
  hook: "hook_tower",
  mcp: "mcp_pier",
  agent: "agent_house",
  workflow: "workflow_car",
};

const KIND_STYLE: Record<KiroKind, { roof: number[]; colors: number[] }> = {
  steering: { roof: [3.7, 3.9, 3.3], colors: [0xfb7185, 0xf43f5e, 0xe11d48] },
  spec: { roof: [3.1, 3.4, 2.9], colors: [0x38bdf8, 0x0ea5e9, 0x60a5fa] },
  skill: { roof: [3.2, 3.5, 3.0], colors: [0x34d399, 0x10b981, 0x2dd4bf] },
  hook: { roof: [3.8, 4.1, 3.8], colors: [0xf97316, 0xfb923c, 0xea580c] },
  mcp: { roof: [2.7, 2.9, 2.6], colors: [0x22d3ee, 0x06b6d4, 0x0891b2] },
  agent: { roof: [2.8, 2.9, 2.7], colors: [0xa78bfa, 0x8b5cf6, 0x7c3aed] },
  workflow: { roof: [2.4, 2.4, 2.4], colors: [0xfacc15, 0xeab308, 0xca8a04] },
};

/** Offsets from the district centre. Up to three items use the staggered row. */
function slotOffsets(count: number, kind: KiroKind): [number, number][] {
  if (kind === "workflow") {
    // Cars sit on the rail line through the district centre.
    const step = Math.min(3.6, 13 / Math.max(count, 1));
    return Array.from({ length: count }, (_, i) => [(i - (count - 1) / 2) * step, 0]);
  }
  if (count <= 3) {
    const row: [number, number][] = [
      [-3.8, -0.5],
      [0, 1.0],
      [3.8, -0.5],
    ];
    if (count === 1) return [[0, 0]];
    if (count === 2) return [row[0], row[2]];
    return row;
  }
  const cols = 3;
  const rows = Math.ceil(count / cols);
  const dz = Math.min(3.6, 8 / rows);
  return Array.from({ length: count }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    return [(c - 1) * 3.8, (r - (rows - 1) / 2) * dz];
  });
}

/** One building per real item, and no other building (requirement 7). */
export function layoutBuildings(items: KiroItem[]): CityBuilding[] {
  const byKind = new Map<KiroKind, KiroItem[]>();
  items.forEach((it) => byKind.set(it.kind, [...(byKind.get(it.kind) ?? []), it]));

  const out: CityBuilding[] = [];
  byKind.forEach((group, kind) => {
    const d = DISTRICTS[KIND_TO_DISTRICT[kind]];
    const offsets = slotOffsets(group.length, kind);
    const style = KIND_STYLE[kind];
    group.forEach((item, i) => {
      out.push({
        id: item.id,
        item,
        district: d.id,
        kind: KIND_TO_MESH[kind],
        worldX: d.centerX + offsets[i][0],
        worldZ: d.centerZ + offsets[i][1],
        roofHeight: style.roof[i % style.roof.length],
        accentColor: style.colors[i % style.colors.length],
      });
    });
  });
  return out;
}

/** The building that holds a ghost's `building` path, if it exists. */
export function findHost(ghost: Ghost, buildings: CityBuilding[]): CityBuilding | undefined {
  return buildings.find((b) => itemHolds(b.item, ghost.building));
}

// Crew roles are not locked yet (see product.md vocabulary). These are proposals.
export const CREW_MEMBERS: CrewMember[] = [
  {
    id: "Chief",
    form: "Lantern-coat ghost with a ledger",
    proposedRole: "Sorts new ghosts and runs the Gate queue.",
    worldX: -2.5,
    worldZ: -9.0,
    facingY: 0.3,
  },
  {
    id: "Scout",
    form: "Winged wisp",
    proposedRole: "Scans .kiro/ for stale spec tasks.",
    worldX: 2.6,
    worldZ: -9.1,
    facingY: -0.35,
  },
  {
    id: "Builder",
    form: "Patchwork ghost with a visor",
    proposedRole: "Works on the repo. Its blocked actions become ghosts.",
    worldX: -2.4,
    worldZ: -5.8,
    facingY: 0.25,
  },
  {
    id: "Keeper",
    form: "Hooded ghost with a lantern",
    proposedRole: "Keeps the decision log and the Graveyard.",
    worldX: 2.5,
    worldZ: -5.8,
    facingY: -0.25,
  },
];

export const GATE_SLOTS: Slot[] = [
  { worldX: -2.8, worldZ: -16.8 },
  { worldX: 0, worldZ: -16.6 },
  { worldX: 2.8, worldZ: -16.8 },
  { worldX: -1.4, worldZ: -15.3 },
  { worldX: 1.4, worldZ: -15.3 },
];

export const GRAVE_PLOTS: Slot[] = [
  { worldX: 14.5, worldZ: 14.3 },
  { worldX: 18.0, worldZ: 14.3 },
  { worldX: 21.5, worldZ: 14.3 },
  { worldX: 14.5, worldZ: 17.8 },
  { worldX: 18.0, worldZ: 17.8 },
  { worldX: 21.5, worldZ: 17.8 },
];

export type GhostPlace = "building" | "gate" | "grave" | "gone";

export interface GhostAnchor {
  place: GhostPlace;
  x: number;
  y: number;
  z: number;
}

/**
 * Where a ghost floats: open ghosts perch on their building, or wait at the Gate
 * when the building does not exist yet. Buried ghosts lie in the Graveyard.
 * Approved and exorcised ghosts leave the city (they stay in the Keeper's log).
 */
export function ghostAnchors(ghosts: Ghost[], buildings: CityBuilding[]): Map<string, GhostAnchor> {
  const out = new Map<string, GhostAnchor>();
  const perBuilding = new Map<string, number>();
  let gate = 0;
  let grave = 0;
  ghosts.forEach((g) => {
    if (g.status === "buried") {
      const p = GRAVE_PLOTS[grave++ % GRAVE_PLOTS.length];
      out.set(g.id, { place: "grave", x: p.worldX, y: 0.35, z: p.worldZ + 0.15 });
      return;
    }
    const host = findHost(g, buildings);
    if (g.status !== "open") {
      const base = host ?? { worldX: 0, worldZ: -16.6, roofHeight: 0.2 };
      out.set(g.id, { place: "gone", x: base.worldX, y: base.roofHeight + 4, z: base.worldZ });
      return;
    }
    if (!host) {
      const s = GATE_SLOTS[gate++ % GATE_SLOTS.length];
      out.set(g.id, { place: "gate", x: s.worldX, y: 0.35, z: s.worldZ });
      return;
    }
    const idx = perBuilding.get(host.id) ?? 0;
    perBuilding.set(host.id, idx + 1);
    const angle = idx * 1.9;
    const r = idx === 0 ? 0 : 0.8;
    out.set(g.id, {
      place: "building",
      x: host.worldX + Math.cos(angle) * r,
      y: host.roofHeight + 0.12,
      z: host.worldZ + Math.sin(angle) * r,
    });
  });
  return out;
}
