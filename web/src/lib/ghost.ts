// Ghost schema shared with the server. See .kiro/specs/haunted-city/design.md.
export type GhostType = "decision" | "stale-task";
export type GhostSurface = "ide" | "cli" | "web" | "crew";
export type GhostStatus = "open" | "approved" | "exorcised" | "buried";
export type GhostAction = "approve" | "exorcise" | "bury" | "revive";

export interface Ghost {
  id: string;
  type: GhostType;
  building: string;
  source: string; // file:line
  evidence: string;
  surface: GhostSurface;
  session: string;
  status: GhostStatus;
  actions: GhostAction[];
  reason?: string;
}

/**
 * Keeps the action policy in one place for both initial and preview state.
 * Stale-task ghosts do not represent a decision, so they cannot be approved.
 */
export function actionsForGhost(type: GhostType, status: GhostStatus): GhostAction[] {
  if (status !== "open") return ["revive"];
  return type === "decision"
    ? ["approve", "exorcise", "bury"]
    : ["exorcise", "bury"];
}
