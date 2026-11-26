import type { GhostAction, GhostStatus, GhostSurface, GhostType } from "@/lib/ghost";

export const ACTION_LABEL: Record<GhostAction, string> = {
  approve: "Approved",
  exorcise: "Exorcised",
  bury: "Buried",
  revive: "Revived",
};

export const STATUS_LABEL: Record<GhostStatus, string> = {
  open: "Open",
  approved: "Approved",
  exorcised: "Exorcised",
  buried: "Buried",
};

export const TYPE_LABEL: Record<GhostType, string> = {
  decision: "Broke a decision",
  "stale-task": "Stale spec task",
};

export const TYPE_COLOR: Record<GhostType, string> = {
  decision: "text-[#d9264e]",
  "stale-task": "text-[#b45309]",
};

export const SURFACE_LABEL: Record<GhostSurface, string> = {
  ide: "Kiro IDE",
  cli: "Kiro CLI",
  web: "Kiro Web",
  crew: "Kiro Crew",
};
