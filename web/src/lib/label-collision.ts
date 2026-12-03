export interface LabelRectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabelOffset {
  x: number;
  y: number;
}

export interface ScreenLabel {
  id: string;
  rect: LabelRectangle;
  priority: number;
  /** A hovered, focused, or district-focus label may move farther rather than disappear. */
  mustShow?: boolean;
}

export interface LabelPlacement {
  id: string;
  visible: boolean;
  offset: LabelOffset;
}

const offsets: readonly LabelOffset[] = [
  { x: 0, y: 0 },
  { x: 12, y: 0 },
  { x: -12, y: 0 },
  { x: 0, y: -12 },
  { x: 0, y: 12 },
  { x: 12, y: -12 },
  { x: -12, y: -12 },
  { x: 12, y: 12 },
  { x: -12, y: 12 },
];

/** Returns whether two screen-space rectangles share any area. Touching edges is allowed. */
export function rectanglesIntersect(left: LabelRectangle, right: LabelRectangle) {
  return (
    left.x < right.x + right.width &&
    left.x + left.width > right.x &&
    left.y < right.y + right.height &&
    left.y + left.height > right.y
  );
}

export function offsetRectangle(rect: LabelRectangle, offset: LabelOffset): LabelRectangle {
  return { ...rect, x: rect.x + offset.x, y: rect.y + offset.y };
}

function revealOffsets() {
  const expanded = [...offsets];
  for (let distance = 24; distance <= 120; distance += 12) {
    for (let x = -distance; x <= distance; x += 12) {
      expanded.push({ x, y: -distance }, { x, y: distance });
    }
    for (let y = -distance + 12; y < distance; y += 12) {
      expanded.push({ x: -distance, y }, { x: distance, y });
    }
  }
  return expanded;
}

function placementOffset(label: ScreenLabel, accepted: readonly LabelRectangle[]) {
  const candidates = label.mustShow ? revealOffsets() : offsets;
  const offset = candidates.find((candidate) => {
    const candidateRect = offsetRectangle(label.rect, candidate);
    return accepted.every((retained) => !rectanglesIntersect(candidateRect, retained));
  });
  if (offset || !label.mustShow) return offset;

  const rightEdge = Math.max(...accepted.map((rect) => rect.x + rect.width));
  return { x: rightEdge - label.rect.x + 1, y: 0 };
}

/**
 * Keeps a deterministic non-overlapping subset of screen labels.
 * Higher-priority labels win; equal priorities use lexical IDs as a stable tie-breaker.
 */
export function placeScreenLabels(labels: readonly ScreenLabel[]): LabelPlacement[] {
  const accepted: LabelRectangle[] = [];
  const placements = new Map<string, LabelPlacement>();
  const candidates = [...labels].sort(
    (left, right) => right.priority - left.priority || left.id.localeCompare(right.id),
  );

  for (const label of candidates) {
    const offset = placementOffset(label, accepted);

    if (offset) {
      accepted.push(offsetRectangle(label.rect, offset));
      placements.set(label.id, { id: label.id, visible: true, offset });
    } else {
      placements.set(label.id, { id: label.id, visible: false, offset: offsets[0] });
    }
  }

  return [...placements.values()].sort((left, right) => left.id.localeCompare(right.id));
}
