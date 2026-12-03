import type { Ghost } from "./ghost";

const MAX_GHOST_LABEL_LENGTH = 40;

export interface GhostLabelGroup {
  spot: string;
  ghostIds: string[];
}

/** Derives a short presentational label without exposing the Ghost's internal ID. */
export function ghostLabel(ghost: Ghost): string {
  const source = sourceBasename(ghost.source).replaceAll(ghost.id, "ghost");
  const task = taskNumber(ghost.evidence);
  const label = ghost.type === "stale-task"
    ? `${task ? `Task ${task}` : "Stale task"} · ${source}`
    : source;

  return truncateLabel(label);
}

/** Groups Ghosts by a caller-defined visual spot, preserving their input order. */
export function groupGhostLabels(
  ghosts: readonly Ghost[],
  spotForGhost: (ghost: Ghost) => string,
): GhostLabelGroup[] {
  const groups = new Map<string, GhostLabelGroup>();

  for (const ghost of ghosts) {
    const spot = spotForGhost(ghost);
    const group = groups.get(spot);
    if (group) {
      group.ghostIds.push(ghost.id);
    } else {
      groups.set(spot, { spot, ghostIds: [ghost.id] });
    }
  }

  return [...groups.values()];
}

/** Selects the concise label policy for one Ghost in its visual group. */
export function shouldShowGhostLabel(
  ghostId: string,
  group: GhostLabelGroup,
  selectedGhostId?: string,
  hoveredGhostId?: string,
): boolean {
  return group.ghostIds.length === 1 || ghostId === selectedGhostId || ghostId === hoveredGhostId;
}

function taskNumber(evidence: string): string | undefined {
  return evidence.match(/(?:-\s*\[\s*\]\s+|(?:^|\s)Task\s+)(\d+(?:\.\d+)*)\b/i)?.[1];
}

function sourceBasename(source: string): string {
  return source.split(/[\\/]/).at(-1) || source;
}

function truncateLabel(label: string): string {
  return label.length <= MAX_GHOST_LABEL_LENGTH
    ? label
    : `${label.slice(0, MAX_GHOST_LABEL_LENGTH - 1)}…`;
}
