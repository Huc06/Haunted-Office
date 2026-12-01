import { randomUUID } from "node:crypto";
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

export interface GhostStoreSnapshot {
  version: 1;
  ghosts: Ghost[];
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

function validateGhost(value: unknown): Ghost {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GhostStoreError("validation", "Each Ghost record must be an object.");
  }

  const ghost = value as Partial<Ghost>;
  if (!isString(ghost.id) || ghost.id.trim().length === 0) {
    throw new GhostStoreError("validation", "Ghost id must be a non-empty string.");
  }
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
  };
}

function validateSnapshot(value: unknown): GhostStoreSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GhostStoreError("storage", "Ghost store JSON must be an object.");
  }

  const snapshot = value as Partial<GhostStoreSnapshot>;
  if (snapshot.version !== 1 || !Array.isArray(snapshot.ghosts)) {
    throw new GhostStoreError("storage", "Ghost store JSON has an invalid shape.");
  }

  const ghosts = snapshot.ghosts.map(validateGhost);
  const ids = new Set<string>();
  for (const ghost of ghosts) {
    if (ids.has(ghost.id)) {
      throw new GhostStoreError("storage", `Ghost store has duplicate id: ${ghost.id}`);
    }
    ids.add(ghost.id);
  }

  return { version: 1, ghosts };
}

function cloneSnapshot(snapshot: GhostStoreSnapshot): GhostStoreSnapshot {
  return {
    version: 1,
    ghosts: snapshot.ghosts.map((ghost) => ({ ...ghost, actions: [...ghost.actions] })),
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
        return { version: 1, ghosts: [] };
      }
      if (error instanceof GhostStoreError) throw error;
      if (error instanceof SyntaxError) {
        throw new GhostStoreError("storage", "Ghost store contains invalid JSON.");
      }
      throw error;
    }
  }

  /** Replaces the complete JSON snapshot only after all input records validate. */
  async save(ghosts: readonly Ghost[]): Promise<void> {
    const snapshot = validateSnapshot({ version: 1, ghosts });
    await this.mutate(() => this.writeAtomically(snapshot));
  }

  async list(): Promise<Ghost[]> {
    return (await this.read()).ghosts;
  }

  async transition(id: string, action: GhostAction, reason?: string): Promise<Ghost> {
    if (!isString(id) || id.trim().length === 0) {
      throw new GhostStoreError("validation", "Ghost id must be a non-empty string.");
    }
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
      const updated = validateGhost({
        ...withoutPreviousReason,
        status: nextStatus,
        actions: actionsForGhost(current.type, nextStatus),
        ...(action === "bury" ? { reason } : {}),
      });
      snapshot.ghosts[index] = updated;
      await this.writeAtomically(snapshot);
      return { ...updated, actions: [...updated.actions] };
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
