import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import fc from "fast-check";

import type { Ghost, GhostAction, GhostStatus } from "../../web/src/lib/ghost.js";
import {
  GhostStore,
  GhostStoreError,
  isValidGhostSource,
} from "../src/ghost-store.js";

async function withStore(run: (store: GhostStore, path: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "haunted-office-ghost-store-"));
  const path = join(directory, "ghosts.json");
  try {
    await run(new GhostStore(path), path);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function ghost(overrides: Partial<Ghost> = {}): Ghost {
  return {
    id: "ghost-1",
    type: "decision",
    building: ".kiro/steering/decisions.md",
    source: ".kiro/steering/decisions.md:7",
    evidence: "Attempted to change a guarded decision.",
    surface: "cli",
    session: "session-1",
    status: "open",
    actions: ["approve", "exorcise", "bury"],
    ...overrides,
  };
}

function expectStoreError(code: GhostStoreError["code"]) {
  return (error: unknown): boolean => {
    assert.ok(error instanceof GhostStoreError);
    assert.equal(error.code, code);
    return true;
  };
}

const nonBlankString = fc.string({ minLength: 1, maxLength: 40 }).filter((value) => value.trim().length > 0);
const invalidSource = fc.oneof(
  fc.constant(""),
  fc.constant("file"),
  fc.constant("file:0"),
  fc.constant("file:-1"),
  fc.constant("file:line"),
  fc.constant(":1"),
  fc.string({ maxLength: 50 }).filter((source) => !isValidGhostSource(source)),
);

const statusArbitrary = fc.constantFrom<GhostStatus>("open", "approved", "exorcised", "buried");
const validGhostArbitrary: fc.Arbitrary<Ghost> = fc
  .record({
    id: nonBlankString,
    type: fc.constantFrom<Ghost["type"]>("decision", "stale-task"),
    building: fc.string({ maxLength: 50 }),
    source: fc
      .tuple(fc.string({ minLength: 1, maxLength: 30 }), fc.integer({ min: 1, max: 100_000 }))
      .map(([file, line]) => `${file}:${line}`)
      .filter(isValidGhostSource),
    evidence: fc.string({ maxLength: 100 }),
    surface: fc.constantFrom<Ghost["surface"]>("ide", "cli", "web", "crew"),
    session: fc.string({ maxLength: 50 }),
    status: statusArbitrary,
    actions: fc.array(fc.constantFrom<GhostAction>("approve", "exorcise", "bury", "revive"), {
      maxLength: 4,
    }),
    reason: fc.option(nonBlankString, { nil: undefined }),
  })
  .map((value) => {
    if (value.status === "buried" && value.reason === undefined) {
      return { ...value, reason: "A recorded burial reason." };
    }
    if (value.reason === undefined) {
      const { reason: _reason, ...record } = value;
      return record;
    }
    return value;
  });

test("validates file:line sources, including file portions with earlier colons", () => {
  assert.equal(isValidGhostSource("C:\\repo\\decisions.md:4"), true);
  assert.equal(isValidGhostSource(".kiro/specs/tasks.md:1"), true);
  assert.equal(isValidGhostSource(".kiro/specs/tasks.md:0"), false);
});

test("property: invalid sources reject without replacing stored records", async () => {
  await withStore(async (store, path) => {
    await fc.assert(
      fc.asyncProperty(invalidSource, async (source) => {
        const original = ghost();
        await store.save([original]);
        const before = await readFile(path, "utf8");

        await assert.rejects(store.save([ghost({ source })]), expectStoreError("validation"));

        assert.equal(await readFile(path, "utf8"), before);
        assert.deepEqual(await store.list(), [original]);
      }),
      { numRuns: 75 },
    );
  });
});

test("property: allowed transitions reach their required status", async () => {
  await withStore(async (store) => {
    const supported = fc.oneof(
      fc.constant({ status: "open" as const, action: "approve" as const, expected: "approved" as const }),
      fc.constant({ status: "open" as const, action: "exorcise" as const, expected: "exorcised" as const }),
      fc.record({
        status: fc.constant("open" as const),
        action: fc.constant("bury" as const),
        expected: fc.constant("buried" as const),
        reason: nonBlankString,
      }),
      fc.constant({ status: "buried" as const, action: "revive" as const, expected: "open" as const }),
    );

    await fc.assert(
      fc.asyncProperty(supported, async ({ status, action, expected, ...details }) => {
        const original = ghost({
          status,
          ...(status === "buried" ? { reason: "Buried before this test." } : {}),
        });
        await store.save([original]);

        const result = await store.transition(original.id, action, details.reason);

        assert.equal(result.status, expected);
        assert.equal((await store.list())[0].status, expected);
        if (action === "bury") assert.equal(result.reason, details.reason);
      }),
      { numRuns: 75 },
    );
  });
});

test("transitioned ghosts use their policy actions for the resulting type and status", async () => {
  await withStore(async (store) => {
    const cases: Array<{
      type: Ghost["type"];
      initialStatus: GhostStatus;
      action: GhostAction;
      expectedStatus: GhostStatus;
      expectedActions: GhostAction[];
      reason?: string;
    }> = [
      {
        type: "decision",
        initialStatus: "open",
        action: "approve",
        expectedStatus: "approved",
        expectedActions: ["revive"],
      },
      {
        type: "decision",
        initialStatus: "open",
        action: "exorcise",
        expectedStatus: "exorcised",
        expectedActions: ["revive"],
      },
      {
        type: "decision",
        initialStatus: "open",
        action: "bury",
        expectedStatus: "buried",
        expectedActions: ["revive"],
        reason: "Needs a record.",
      },
      {
        type: "stale-task",
        initialStatus: "open",
        action: "exorcise",
        expectedStatus: "exorcised",
        expectedActions: ["revive"],
      },
      {
        type: "stale-task",
        initialStatus: "open",
        action: "bury",
        expectedStatus: "buried",
        expectedActions: ["revive"],
        reason: "Needs a record.",
      },
      {
        type: "decision",
        initialStatus: "buried",
        action: "revive",
        expectedStatus: "open",
        expectedActions: ["approve", "exorcise", "bury"],
      },
      {
        type: "stale-task",
        initialStatus: "buried",
        action: "revive",
        expectedStatus: "open",
        expectedActions: ["exorcise", "bury"],
      },
    ];

    for (const case_ of cases) {
      const original = ghost({
        type: case_.type,
        status: case_.initialStatus,
        actions: ["revive"],
        ...(case_.initialStatus === "buried" ? { reason: "Earlier burial." } : {}),
      });
      await store.save([original]);

      const result = await store.transition(original.id, case_.action, case_.reason);
      const [persisted] = await store.list();

      assert.equal(result.status, case_.expectedStatus);
      assert.deepEqual(result.actions, case_.expectedActions);
      assert.deepEqual(persisted.actions, case_.expectedActions);
    }
  });
});

test("reviving a buried ghost removes its burial reason", async () => {
  await withStore(async (store) => {
    await store.save([
      ghost({
        status: "buried",
        actions: ["revive"],
        reason: "The team chose to hide this ghost.",
      }),
    ]);

    const revived = await store.transition("ghost-1", "revive");
    const [persisted] = await store.list();

    assert.equal("reason" in revived, false);
    assert.equal("reason" in persisted, false);
  });
});

test("serializes concurrent transitions across store instances for one path", async () => {
  await withStore(async (store, path) => {
    const originals = Array.from({ length: 30 }, (_, index) =>
      ghost({
        id: `ghost-${index}`,
        type: index % 2 === 0 ? "decision" : "stale-task",
        actions: ["revive"],
      }),
    );
    await store.save(originals);

    const transitions = originals.map((record, index) => {
      const action: GhostAction = record.type === "decision"
        ? (["approve", "exorcise", "bury"] as const)[index % 3]
        : (["exorcise", "bury"] as const)[index % 2];
      return {
        id: record.id,
        action,
        ...(action === "bury" ? { reason: `Burial reason ${index}.` } : {}),
      };
    });

    const results = await Promise.all(
      transitions.map(({ id, action, reason }) => new GhostStore(path).transition(id, action, reason)),
    );
    const persisted = new Map((await store.list()).map((record) => [record.id, record]));

    assert.equal(persisted.size, originals.length);
    for (const result of results) {
      const stored = persisted.get(result.id);
      assert.ok(stored, `missing persisted transition for ${result.id}`);
      assert.equal(stored.status, result.status);
      assert.deepEqual(stored.actions, result.actions);
      assert.equal(stored.reason, result.reason);
    }
  });
});

test("property: unsupported transitions and empty burial reasons leave records unchanged", async () => {
  await withStore(async (store, path) => {
    const unsupported = fc.constantFrom(
      { status: "open" as const, action: "revive" as GhostAction },
      { status: "approved" as const, action: "approve" as GhostAction },
      { status: "approved" as const, action: "exorcise" as GhostAction },
      { status: "approved" as const, action: "bury" as GhostAction },
      { status: "approved" as const, action: "revive" as GhostAction },
      { status: "exorcised" as const, action: "approve" as GhostAction },
      { status: "exorcised" as const, action: "exorcise" as GhostAction },
      { status: "exorcised" as const, action: "bury" as GhostAction },
      { status: "exorcised" as const, action: "revive" as GhostAction },
      { status: "buried" as const, action: "approve" as GhostAction },
      { status: "buried" as const, action: "exorcise" as GhostAction },
      { status: "buried" as const, action: "bury" as GhostAction },
    );

    await fc.assert(
      fc.asyncProperty(unsupported, fc.oneof(fc.constant(""), fc.constant("   ")), async (case_, emptyReason) => {
        const original = ghost({
          status: case_.status,
          ...(case_.status === "buried" ? { reason: "Already buried." } : {}),
        });
        await store.save([original]);
        const before = await readFile(path, "utf8");

        await assert.rejects(store.transition(original.id, case_.action), expectStoreError("transition"));
        assert.equal(await readFile(path, "utf8"), before);

        await assert.rejects(store.transition(original.id, "bury", emptyReason), expectStoreError("validation"));
        assert.equal(await readFile(path, "utf8"), before);
        assert.deepEqual(await store.list(), [original]);
      }),
      { numRuns: 75 },
    );
  });
});

test("property: atomic JSON store round trips valid records and burial reasons", async () => {
  await withStore(async (store) => {
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(validGhostArbitrary, { selector: (record) => record.id, maxLength: 20 }), async (records) => {
        await store.save(records);
        const expected = JSON.parse(JSON.stringify(records)) as Ghost[];
        assert.deepEqual(await store.list(), expected);
      }),
      { numRuns: 75 },
    );
  });
});


test("reads version-1 snapshots with no recorded decisions and upgrades on decision write", async () => {
  await withStore(async (store, path) => {
    await writeFile(path, `${JSON.stringify({ version: 1, ghosts: [ghost()] })}\n`, "utf8");

    assert.deepEqual(await store.listDecisions(), []);
    const decision = await store.recordDecision({
      id: "decision-1",
      guard: "write_file",
      reason: "The team recorded this rule.",
      source: ".kiro/steering/decisions.md:8",
      createdAt: "2026-11-27T00:00:00.000Z",
    });

    assert.equal(decision.id, "decision-1");
    assert.deepEqual(await store.list(), [ghost()]);
    const persisted = JSON.parse(await readFile(path, "utf8")) as { version: number; decisions: unknown[] };
    assert.equal(persisted.version, 2);
    assert.equal(persisted.decisions.length, 1);
  });
});
