import { CAMERA_DEPTH_RATIO, CAMERA_FOV, CAMERA_HEIGHT_RATIO } from "@/components/city/layout";
import type { CameraFocus, Position } from "@/components/city/types";

const CARD_CLEARANCE = 394;
const INSPECTOR_CLEARANCE = 418;
export const SEARCH_BUILDING_DISTANCE = 20;

export interface SearchFrameInput {
  target: Position;
  viewportWidth: number;
  aspect: number;
  cardOpen: boolean;
  inspectorOpen: boolean;
  key: string;
}

export interface SearchFrame {
  freeArea: { left: number; right: number };
  targetScreenX: number;
  focus: CameraFocus;
}

/**
 * Frames a searched building inside the horizontal space left by the city overlays.
 * The focus point is raised to include both the building and its hovering Ghosts.
 */
export function frameSearchBuilding({
  target,
  viewportWidth,
  aspect,
  cardOpen,
  inspectorOpen,
  key,
}: SearchFrameInput): SearchFrame {
  const width = Math.max(1, viewportWidth);
  const left = cardOpen ? Math.min(CARD_CLEARANCE, width) : 0;
  const right = inspectorOpen
    ? Math.max(left, width - Math.min(INSPECTOR_CLEARANCE, width - left))
    : width;
  const targetScreenX = (left + right) / 2;
  const screenOffset = (targetScreenX - width / 2) / Math.max(1, width / 2);
  const cameraDistance = SEARCH_BUILDING_DISTANCE * Math.hypot(CAMERA_HEIGHT_RATIO, CAMERA_DEPTH_RATIO);
  const halfViewWidth = cameraDistance * Math.tan((CAMERA_FOV * Math.PI) / 360) * Math.max(0.1, aspect);
  const aimOffsetX = -screenOffset * halfViewWidth;

  return {
    freeArea: { left, right },
    targetScreenX,
    focus: {
      position: [target[0] + aimOffsetX, target[1] + 2.35, target[2]],
      distance: SEARCH_BUILDING_DISTANCE,
      key,
      adjustForLeftOverlay: false,
    },
  };
}
