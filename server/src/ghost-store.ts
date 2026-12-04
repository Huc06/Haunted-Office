import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

import {
  actionsForGhost,
  type Ghost,
  type GhostAction,
  type GhostStatus,
  type GhostSurface,
  type GhostType,
} from "../../web/src/lib/ghost.js";

const GHOST_TYPES = new Set<GhostType>(["decision", "stale-task"]);
const GHOST_SURFACES = new Set<GhostSurface>(["ide", "cli", "web", "crew"]);
const GHOST_STATUSES = new Set<GhostStatus>([
  "open",
  "approved",
  "exorcised",
  "buried",
]);
const GHOST_ACTIONS = new Set<GhostAction>([
  "approve",
  "exorcise",
  "bury",
  "revive",
]);
const MAX_TOOL_INPUT_DEPTH = 32;
const MAX_TOOL_INPUT_VALUES = 10_000;
const MINIMUM_NORMALIZED_GUARD_LENGTH = 3;

export type GhostStoreErrorCode = "validation" | "transition" | "not-found" | "storage";

export class GhostStoreError extends Error {
  constructor(
    public readonly code: GhostStoreErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GhostStoreError";
  }
}

export interface RecordedDecision {
  id: string;
  guard: string;
  normalizedGuard?: string;
  reason: string;
  source: string;
  createdAt: string;
}

export interface GhostStoreSnapshot {
  version: 2;
  ghosts: StoredGhost[];
  decisions: RecordedDecision[];
}

/**
 * Decision action metadata is persisted beside a Ghost but never returned to
 * callers. It contains only the canonical action hash and its one-use marker.
 */
interface StoredGhost extends Ghost {
  actionFingerprint?: string;
  usedAt?: string;
}

/**
 * A source has one final colon before a positive decimal line number. Earlier
 * colons remain part of the file portion so paths such as C:\repo\file.md:4
 * remain valid.
 */
export function isValidGhostSource(source: unknown): source is string {
  if (typeof source !== "string") return false;

  const finalColon = source.lastIndexOf(":");
  if (finalColon <= 0 || finalColon === source.length - 1) return false;

  const file = source.slice(0, finalColon);
  const line = source.slice(finalColon + 1);
  return file.trim().length > 0 && /^[1-9]\d*$/.test(line);
}

/** Throws a validation error without attempting a store write. */
export function validateGhostSource(source: unknown): asserts source is string {
  if (!isValidGhostSource(source)) {
    throw new GhostStoreError(
      "validation",
      "Ghost source must be a non-empty file path followed by a positive line number (file:line).",
    );
  }
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function validateNonBlankString(value: unknown, field: string): asserts value is string {
  if (!isString(value) || value.trim().length === 0) {
    throw new GhostStoreError("validation", `${field} must be a non-empty string.`);
  }
}

function normalizeText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}

function normalizeGuard(guard: string): string {
  const normalizedGuard = normalizeText(guard);
  if (normalizedGuard.length < MINIMUM_NORMALIZED_GUARD_LENGTH) {
    throw new GhostStoreError(
      "validation",
      `RecordedDecision guard must contain at least ${MINIMUM_NORMALIZED_GUARD_LENGTH} characters after normalization.`,
    );
  }
  return normalizedGuard;
}

interface CollectedToolInput {
  candidates: string[];
  values: string[];
}

function collectToolInputValues(toolInput: unknown): CollectedToolInput {
  const candidates: string[] = [];
  const values: string[] = [];

  const addCandidate = (value: string): string => {
    if (candidates.length >= MAX_TOOL_INPUT_VALUES) {
      throw new GhostStoreError(
        "validation",
        `Tool input contains more than ${MAX_TOOL_INPUT_VALUES} matchable values.`,
      );
    }
    const normalizedValue = normalizeText(value);
    candidates.push(normalizedValue);
    return normalizedValue;
  };

  const visit = (value: unknown, depth: number): void => {
    if (depth > MAX_TOOL_INPUT_DEPTH) {
      throw new GhostStoreError(
        "validation",
        `Tool input exceeds the maximum nesting depth of ${MAX_TOOL_INPUT_DEPTH}.`,
      );
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      values.push(addCandidate(String(value)));
      return;
    }
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value === "object") {
      for (const [key, nestedValue] of Object.entries(value)) {
        addCandidate(key);
        visit(nestedValue, depth + 1);
      }
    }
  };

  visit(toolInput, 0);
  return { candidates, values };
}

/** Produces deterministic, normalized JSON-safe input for an action fingerprint. */
function normalizeToolInputForFingerprint(value: unknown, depth = 0): unknown {
  if (depth > MAX_TOOL_INPUT_DEPTH) {
    throw new GhostStoreError(
      "validation",
      `Tool input exceeds the maximum nesting depth of ${MAX_TOOL_INPUT_DEPTH}.`,
    );
  }
  if (typeof value === "string") return normalizeText(value);
  if (typeof value === "boolean" || value === null) return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new GhostStoreError("validation", "Tool input contains a non-JSON number.");
    return value;
  }
  if (Array.isArray(value)) return value.map((entry) => normalizeToolInputForFingerprint(entry, depth + 1));
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).map(([key, nestedValue]) => [normalizeText(key), nestedValue] as const);
    entries.sort(([left], [right]) => left.localeCompare(right));
    const normalized: Record<string, unknown> = {};
    for (const [key, nestedValue] of entries) {
      if (Object.hasOwn(normalized, key)) {
        throw new GhostStoreError("validation", "Tool input has duplicate keys after normalization.");
      }
      normalized[key] = normalizeToolInputForFingerprint(nestedValue, depth + 1);
    }
    return normalized;
  }
  throw new GhostStoreError("validation", "Tool input must contain JSON values only.");
}

function actionFingerprint(toolName: string, toolInput: unknown): string {
  const canonicalJson = JSON.stringify({
    toolName: normalizeText(toolName),
    toolInput: normalizeToolInputForFingerprint(toolInput),
  });
  return createHash("sha256").update(canonicalJson).digest("hex");
}

function validateStoredGhost(value: unknown): StoredGhost {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GhostStoreError("validation", "Each Ghost record must be an object.");
  }

  const ghost = value as Partial<StoredGhost>;
  validateNonBlankString(ghost.id, "Ghost id");
  if (!GHOST_TYPES.has(ghost.type as GhostType)) {
    throw new GhostStoreError("validation", "Ghost type is invalid.");
  }
  if (!isString(ghost.building)) {
    throw new GhostStoreError("validation", "Ghost building must be a string.");
  }
  validateGhostSource(ghost.source);
  if (!isString(ghost.evidence)) {
    throw new GhostStoreError("validation", "Ghost evidence must be a string.");
  }
  if (!GHOST_SURFACES.has(ghost.surface as GhostSurface)) {
    throw new GhostStoreError("validation", "Ghost surface is invalid.");
  }
  if (!isString(ghost.session)) {
    throw new GhostStoreError("validation", "Ghost session must be a string.");
  }
  if (!GHOST_STATUSES.has(ghost.status as GhostStatus)) {
    throw new GhostStoreError("validation", "Ghost status is invalid.");
  }
  if (!Array.isArray(ghost.actions) || !ghost.actions.every((action) => GHOST_ACTIONS.has(action))) {
    throw new GhostStoreError("validation", "Ghost actions are invalid.");
  }
  if (ghost.reason !== undefined && (!isString(ghost.reason) || ghost.reason.trim().length === 0)) {
    throw new GhostStoreError("validation", "Ghost reason must be a non-empty string when present.");
  }
  if (ghost.status === "buried" && ghost.reason === undefined) {
    throw new GhostStoreError("validation", "A buried Ghost requires a non-empty reason.");
  }
  if (ghost.actionFingerprint !== undefined) {
    if (ghost.type !== "decision" || !/^[a-f0-9]{64}$/u.test(ghost.actionFingerprint)) {
      throw new GhostStoreError("validation", "Ghost action fingerprint is invalid.");
    }
  }
  if (ghost.usedAt !== undefined) {
    if (ghost.actionFingerprint === undefined || ghost.status !== "approved" || !isString(ghost.usedAt) || ghost.usedAt.trim().length === 0) {
      throw new GhostStoreError("validation", "Ghost usedAt is invalid.");
    }
  }

  // Copy only schema fields so animation, camera, and other UI state cannot enter the store.
  return {
    id: ghost.id,
    type: ghost.type as GhostType,
    building: ghost.building,
    source: ghost.source,
    evidence: ghost.evidence,
    surface: ghost.surface as GhostSurface,
    session: ghost.session,
    status: ghost.status as GhostStatus,
    actions: [...ghost.actions],
    ...(ghost.reason === undefined ? {} : { reason: ghost.reason }),
    ...(ghost.actionFingerprint === undefined ? {} : { actionFingerprint: ghost.actionFingerprint }),
    ...(ghost.usedAt === undefined ? {} : { usedAt: ghost.usedAt }),
  };
}

function validateGhost(value: unknown): Ghost {
  const { actionFingerprint: _actionFingerprint, usedAt: _usedAt, ...ghost } = validateStoredGhost(value);
  return ghost;
}

function validateDecision(value: unknown): RecordedDecision {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GhostStoreError("validation", "Each RecordedDecision must be an object.");
  }

  const decision = value as Partial<RecordedDecision>;
  validateNonBlankString(decision.id, "RecordedDecision id");
  validateNonBlankString(decision.guard, "RecordedDecision guard");
  const normalizedGuard = normalizeGuard(decision.guard);
  if (decision.normalizedGuard !== undefined) {
    if (!isString(decision.normalizedGuard) || decision.normalizedGuard !== normalizedGuard) {
      throw new GhostStoreError("validation", "RecordedDecision normalized guard is invalid.");
    }
  }
  validateNonBlankString(decision.reason, "RecordedDecision reason");
  validateGhostSource(decision.source);
  validateNonBlankString(decision.createdAt, "RecordedDecision createdAt");

  return {
    id: decision.id,
    guard: decision.guard,
    normalizedGuard,
    reason: decision.reason,
    source: decision.source,
    createdAt: decision.createdAt,
  };
}

function validateSnapshot(value: unknown): GhostStoreSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GhostStoreError("storage", "Ghost store JSON must be an object.");
  }

  const snapshot = value as {
    version?: unknown;
    ghosts?: unknown;
    decisions?: unknown;
  };
  if (!Array.isArray(snapshot.ghosts)) {
    throw new GhostStoreError("storage", "Ghost store JSON has an invalid shape.");
  }
  if (snapshot.version !== 1 && snapshot.version !== 2) {
    throw new GhostStoreError("storage", "Ghost store JSON has an invalid version.");
  }
  if (snapshot.version === 2 && !Array.isArray(snapshot.decisions)) {
    throw new GhostStoreError("storage", "Ghost store JSON has an invalid decisions shape.");
  }

  const ghosts = snapshot.ghosts.map(validateStoredGhost);
  const rawDecisions: unknown[] = snapshot.version === 1 ? [] : snapshot.decisions as unknown[];
  const decisions = rawDecisions.map(validateDecision);
  const ids = new Set<string>();
  for (const ghost of ghosts) {
    if (ids.has(ghost.id)) {
      throw new GhostStoreError("storage", `Ghost store has duplicate id: ${ghost.id}`);
    }
    ids.add(ghost.id);
  }
  const decisionIds = new Set<string>();
  for (const decision of decisions) {
    if (decisionIds.has(decision.id)) {
      throw new GhostStoreError("storage", `Ghost store has duplicate RecordedDecision id: ${decision.id}`);
    }
    decisionIds.add(decision.id);
  }

  return { version: 2, ghosts, decisions };
}

function cloneStoredGhost(ghost: StoredGhost): StoredGhost {
  return { ...ghost, actions: [...ghost.actions] };
}

function cloneGhost(ghost: StoredGhost): Ghost {
  const { actionFingerprint: _actionFingerprint, usedAt: _usedAt, ...publicGhost } = cloneStoredGhost(ghost);
  return publicGhost;
}

function cloneDecision(decision: RecordedDecision): RecordedDecision {
  return { ...decision };
}

function cloneSnapshot(snapshot: GhostStoreSnapshot): GhostStoreSnapshot {
  return {
    version: 2,
    ghosts: snapshot.ghosts.map(cloneStoredGhost),
    decisions: snapshot.decisions.map(cloneDecision),
  };
}

function targetStatus(status: GhostStatus, action: GhostAction): GhostStatus | undefined {
  if (status === "open") {
    if (action === "approve") return "approved";
    if (action === "exorcise") return "exorcised";
    if (action === "bury") return "buried";
  }
  if (status === "buried" && action === "revive") return "open";
  return undefined;
}

function sourcePath(source: string): string {
  return source.slice(0, source.lastIndexOf(":"));
}

function summarizeToolCall(toolName: string, toolInput: unknown): string {
  const input = JSON.stringify(toolInput);
  const summary = `Tool ${toolName} requested with ${input === undefined ? "undefined" : input}.`;
  return summary.length <= 240 ? summary : `${summary.slice(0, 237)}...`;
}

export interface ApprovalCheckInput {
  toolName: string;
  toolInput: unknown;
  surface: GhostSurface;
  session: string;
}

export type ApprovalCheckResult =
  | { matched: false }
  | { matched: true; reason: string; source: string; ghostId: string };

export class GhostStore {
  private static readonly mutationChains = new Map<string, Promise<void>>();

  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = resolve(filePath);
  }

  async read(): Promise<GhostStoreSnapshot> {
    try {
      const source = await readFile(this.filePath, "utf8");
      return cloneSnapshot(validateSnapshot(JSON.parse(source)));
    } catch (error) {
      if (isErrnoException(error, "ENOENT")) {
        return { version: 2, ghosts: [], decisions: [] };
      }
      if (error instanceof GhostStoreError) throw error;
      if (error instanceof SyntaxError) {
        throw new GhostStoreError("storage", "Ghost store contains invalid JSON.");
      }
      throw error;
    }
  }

  /** Replaces Ghost records only after all inputs validate, retaining recorded decisions. */
  async save(ghosts: readonly Ghost[]): Promise<void> {
    const validatedGhosts = ghosts.map(validateGhost);
    const ids = new Set<string>();
    for (const ghost of validatedGhosts) {
      if (ids.has(ghost.id)) {
        throw new GhostStoreError("validation", `Ghost store has duplicate id: ${ghost.id}`);
      }
      ids.add(ghost.id);
    }

    await this.mutate(async () => {
      const current = await this.read();
      await this.writeAtomically({ version: 2, ghosts: validatedGhosts, decisions: current.decisions });
    });
  }

  async list(): Promise<Ghost[]> {
    return (await this.read()).ghosts.map(cloneGhost);
  }

  async listDecisions(): Promise<RecordedDecision[]> {
    return (await this.read()).decisions;
  }

  async recordDecision(decision: RecordedDecision): Promise<RecordedDecision> {
    const validated = validateDecision(decision);

    return this.mutate(async () => {
      const snapshot = await this.read();
      if (snapshot.decisions.some((current) => current.id === validated.id)) {
        throw new GhostStoreError("validation", `RecordedDecision already exists: ${validated.id}`);
      }
      snapshot.decisions.push(validated);
      await this.writeAtomically(snapshot);
      return cloneDecision(validated);
    });
  }

  async checkApproval(input: ApprovalCheckInput): Promise<ApprovalCheckResult> {
    validateNonBlankString(input.toolName, "Tool name");
    if (!GHOST_SURFACES.has(input.surface)) {
      throw new GhostStoreError("validation", "Ghost surface is invalid.");
    }
    if (!isString(input.session)) {
      throw new GhostStoreError("validation", "Session must be a string.");
    }

    const toolName = normalizeText(input.toolName);
    const collectedInput = collectToolInputValues(input.toolInput);
    const fingerprint = actionFingerprint(input.toolName, input.toolInput);
    const joinedInputValues = collectedInput.values.join(" ");
    const joinedCandidates = collectedInput.candidates.join(" ");

    return this.mutate(async () => {
      const snapshot = await this.read();
      const decision = snapshot.decisions.find((current) => {
        const guard = current.normalizedGuard ?? normalizeGuard(current.guard);
        return toolName.includes(guard)
          || collectedInput.candidates.some((value) => value.includes(guard))
          || joinedInputValues.includes(guard)
          || joinedCandidates.includes(guard);
      });
      if (decision === undefined) return { matched: false };

      const existingOpenGhost = snapshot.ghosts.find((ghost) => (
        ghost.type === "decision"
        && ghost.status === "open"
        && ghost.actionFingerprint === fingerprint
      ));
      if (existingOpenGhost !== undefined) {
        return {
          matched: true,
          reason: decision.reason,
          source: decision.source,
          ghostId: existingOpenGhost.id,
        };
      }

      const approvedGhost = [...snapshot.ghosts].reverse().find((ghost) => (
        ghost.type === "decision"
        && ghost.status === "approved"
        && ghost.actionFingerprint === fingerprint
        && ghost.usedAt === undefined
      ));
      if (approvedGhost !== undefined) {
        const index = snapshot.ghosts.findIndex((ghost) => ghost.id === approvedGhost.id);
        snapshot.ghosts[index] = validateStoredGhost({ ...approvedGhost, usedAt: new Date().toISOString() });
        await this.writeAtomically(snapshot);
        return { matched: false };
      }

      const ghost = validateStoredGhost({
        id: randomUUID(),
        type: "decision",
        building: sourcePath(decision.source),
        source: decision.source,
        evidence: summarizeToolCall(input.toolName, input.toolInput),
        surface: input.surface,
        session: input.session,
        status: "open",
        actions: actionsForGhost("decision", "open"),
        actionFingerprint: fingerprint,
      });
      snapshot.ghosts.push(ghost);
      await this.writeAtomically(snapshot);
      return {
        matched: true,
        reason: decision.reason,
        source: decision.source,
        ghostId: ghost.id,
      };
    });
  }

  async transition(id: string, action: GhostAction, reason?: string): Promise<Ghost> {
    validateNonBlankString(id, "Ghost id");
    if (!GHOST_ACTIONS.has(action)) {
      throw new GhostStoreError("validation", "Ghost action is invalid.");
    }
    if (reason !== undefined && (!isString(reason) || reason.trim().length === 0)) {
      throw new GhostStoreError("validation", "A burial reason must be non-empty.");
    }

    return this.mutate(async () => {
      const snapshot = await this.read();
      const index = snapshot.ghosts.findIndex((ghost) => ghost.id === id);
      if (index === -1) {
        throw new GhostStoreError("not-found", `Ghost not found: ${id}`);
      }

      const current = snapshot.ghosts[index];
      const nextStatus = targetStatus(current.status, action);
      if (nextStatus === undefined) {
        throw new GhostStoreError(
          "transition",
          `Cannot ${action} a Ghost with status ${current.status}.`,
        );
      }
      if (action === "bury" && (reason === undefined || reason.trim().length === 0)) {
        throw new GhostStoreError("validation", "Burying a Ghost requires a non-empty reason.");
      }

      const { reason: _previousReason, ...withoutPreviousReason } = current;
      const updated = validateStoredGhost({
        ...withoutPreviousReason,
        status: nextStatus,
        actions: actionsForGhost(current.type, nextStatus),
        ...(action === "bury" ? { reason } : {}),
      });
      snapshot.ghosts[index] = updated;
      await this.writeAtomically(snapshot);
      return cloneGhost(updated);
    });
  }

  /** Serializes mutations across all store instances using this resolved path. */
  private mutate<T>(operation: () => Promise<T>): Promise<T> {
    const previous = GhostStore.mutationChains.get(this.filePath) ?? Promise.resolve();
    const result = previous.then(operation);
    const completion = result.then(
      () => undefined,
      () => undefined,
    );

    GhostStore.mutationChains.set(this.filePath, completion);
    void completion.then(() => {
      if (GhostStore.mutationChains.get(this.filePath) === completion) {
        GhostStore.mutationChains.delete(this.filePath);
      }
    });

    return result;
  }

  private async writeAtomically(snapshot: GhostStoreSnapshot): Promise<void> {
    const directory = dirname(this.filePath);
    const temporaryPath = join(
      directory,
      `.${basename(this.filePath)}.${process.pid}.${randomUUID()}.tmp`,
    );
    const contents = `${JSON.stringify(snapshot)}\n`;

    await mkdir(directory, { recursive: true });
    try {
      await writeFile(temporaryPath, contents, { encoding: "utf8", flag: "wx" });
      await rename(temporaryPath, this.filePath);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}

function isErrnoException(error: unknown, code: string): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
