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

/** The real text behind a ghost's source (file:line), read by the server. */
export interface SourceLine {
  /** null when the file or line does not exist yet. */
  text: string | null;
}

/** Actions a ghost offers in a given status. */
export function actionsFor(type: GhostType, status: GhostStatus): GhostAction[] {
  if (status !== "open") return ["revive"];
  return type === "decision" ? ["approve", "exorcise", "bury"] : ["exorcise", "bury"];
}
