// Shared Ghost schema. This is the single TypeScript definition used by server and web.
export type GhostType = "decision" | "stale-task";
export type GhostSurface = "ide" | "cli" | "web" | "crew";
export type GhostStatus = "open" | "approved" | "exorcised" | "buried";
export type GhostAction = "approve" | "exorcise" | "bury" | "revive";

export interface Ghost {
  id: string;
  type: GhostType;
  building: string;
  source: string;
  evidence: string;
  surface: GhostSurface;
  session: string;
  status: GhostStatus;
  actions: GhostAction[];
  reason?: string;
  /** Present on records created after timestamp support was introduced. */
  createdAt?: string;
}

/**
 * Keeps the UI action policy in one place for both initial and preview state.
 * Stale-task ghosts do not represent a decision, so they cannot be approved.
 */
export function actionsForGhost(type: GhostType, status: GhostStatus): GhostAction[] {
  if (status === "buried") return ["revive"];
  if (status !== "open") return [];
  return type === "decision"
    ? ["approve", "exorcise", "bury"]
    : ["exorcise", "bury"];
}

/** Removes invalid or stale stored actions before rendering Ghost controls. */
export function visibleActionsForGhost(ghost: Ghost): GhostAction[] {
  const allowed = actionsForGhost(ghost.type, ghost.status);
  return ghost.actions.filter((action) => allowed.includes(action));
}
