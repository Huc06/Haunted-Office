import type { DistrictId } from "./city";
import type { Position } from "@/components/city/types";

export interface DistrictFocusTarget {
  position: Position;
  distance: number;
}

/**
 * Camera targets are keyed by stable district IDs rather than rendered button text.
 * Graveyard has a target even though it is a scenery lot rather than a file district.
 */
export const districtFocusTargets: Record<DistrictId, DistrictFocusTarget> = {
  gate: { position: [0, 0, -13], distance: 18.5 },
  planning: { position: [-14, 0, -5], distance: 18.5 },
  plaza: { position: [0, 0, -5], distance: 18.5 },
  library: { position: [14, 0, -5], distance: 18.5 },
  courthouse: { position: [-14, 0, 5], distance: 18.5 },
  guards: { position: [0, 0, 5], distance: 18.5 },
  harbor: { position: [14, 0, 5], distance: 18.5 },
  residential: { position: [-14, 0, 15], distance: 18.5 },
  "rail-yard": { position: [0, 0, 15], distance: 18.5 },
  graveyard: { position: [13.7, 0, 14], distance: 18.5 },
  "old-town": { position: [0, 0, -27], distance: 24 },
  "timeline-road": { position: [0, 0, 28], distance: 26 },
  code: { position: [33, 0, 5], distance: 24 },
  docs: { position: [-33, 0, 5], distance: 24 },
};

export function focusTargetForDistrict(id: DistrictId): DistrictFocusTarget {
  return districtFocusTargets[id];
}
