import type { Ghost } from "./ghost";
import { ghostLabel } from "./ghost-label";

export const PLAIN_DOCUMENT_TITLE = "Haunted Office";
export const CHIME_RATE_LIMIT_MS = 5_000;

export interface DecisionNotificationPayload {
  title: "Kiro needs your decision";
  body: string;
  tag: string;
}

export function openDecisionGhosts(ghosts: readonly Ghost[]): Ghost[] {
  return ghosts.filter((ghost) => ghost.type === "decision" && ghost.status === "open");
}

/** Returns decision Ghosts that have become open since the previous poll. */
export function newDecisionGhosts(
  observedOpenIds: ReadonlySet<string>,
  ghosts: readonly Ghost[],
): Ghost[] {
  return openDecisionGhosts(ghosts).filter((ghost) => !observedOpenIds.has(ghost.id));
}

export function documentTitleForDecisionCount(count: number): string {
  return count > 0 ? `(${count}) ${PLAIN_DOCUMENT_TITLE}` : PLAIN_DOCUMENT_TITLE;
}

export function canPlayDecisionChime(lastChimeAt: number | null, now: number): boolean {
  return lastChimeAt === null || now - lastChimeAt >= CHIME_RATE_LIMIT_MS;
}

/**
 * Keeps notification content intentionally narrow: it never serializes evidence,
 * session data, source-file content, or any connection credentials.
 */
export function decisionNotificationPayload(ghost: Ghost): DecisionNotificationPayload {
  return {
    title: "Kiro needs your decision",
    body: `${ghostLabel(ghost)}\n${ghost.reason?.trim() || "No reason recorded."}`,
    tag: ghost.id,
  };
}
