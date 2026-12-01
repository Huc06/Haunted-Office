import type { Ghost, GhostAction } from "./ghost";

export type GhostConnection = "real" | "local-preview";

export interface CityGhostData {
  ghosts: Ghost[];
  connection: GhostConnection;
  notice?: string;
}

export interface GhostActionInput {
  id: string;
  action: GhostAction;
  reason?: string;
}

export interface GhostActionResponse extends CityGhostData {}

export function burialReasonError(reason: string): string | undefined {
  return reason.trim().length === 0 ? "A burial reason is required." : undefined;
}
