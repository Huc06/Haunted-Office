import type { Ghost, GhostAction } from "@/lib/ghost";

export type Position = [number, number, number];

export interface CameraFocus {
  position: Position;
  distance: number;
  key: string;
}

export interface Flight {
  ghostId: string;
  action: GhostAction;
  from: Position;
  to: Position;
  startedAt: number;
  duration: number;
  reason?: string;
}

export type GhostWithState = Ghost;
