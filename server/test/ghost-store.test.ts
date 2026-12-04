import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import fc from "fast-check";

import type { Ghost, GhostAction, GhostStatus } from "../../web/src/lib/ghost.js";
import {
  APPROVAL_WINDOW_MS,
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
        expectedActions: [],
      },
      {
        type: "decision",
        initialStatus: "open",
        action: "exorcise",
        expectedStatus: "exorcised",
        expectedActions: [],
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
        expectedActions: [],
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

test("approval matching normalizes raw values without JSON escaping", async () => {
  const cases = [
    {
      guard: "EDIT \"C:\\Users\\Ada\\ghost.md\"",
      toolInput: { command: "edit \"C:\\Users\\Ada\\ghost.md\"" },
    },
    {
      guard: "ＦｉＸ　Ｃａｆｅ\u0301",
      toolInput: { command: "fix café" },
    },
    {
      guard: "npm    install\tbetter-sqlite3",
      toolInput: { command: "npm install\n better-sqlite3" },
    },
  ];

  for (const [index, { guard, toolInput }] of cases.entries()) {
    await withStore(async (store) => {
      const source = `.kiro/steering/decisions.md:${index + 1}`;
      const decision = await store.recordDecision({
        id: `decision-${index}`,
        guard,
        reason: "This command needs review.",
        source,
        createdAt: "2026-11-27T00:00:00.000Z",
      });
      assert.ok(decision.normalizedGuard);

      const result = await store.checkApproval({
        toolName: "write_file",
        toolInput,
        surface: "cli",
        session: "session-approval",
      });

      assert.equal(result.matched, true);
      if (result.matched) assert.equal(result.source, source);
    });
  }
});

test("approval matching finds a guard split across input fields", async () => {
  await withStore(async (store) => {
    await store.recordDecision({
      id: "decision-split-fields",
      guard: "npm install better-sqlite3",
      reason: "Native dependencies need review.",
      source: ".kiro/steering/decisions.md:12",
      createdAt: "2026-11-27T00:00:00.000Z",
    });

    const result = await store.checkApproval({
      toolName: "execute_bash",
      toolInput: { command: "npm install", package: "better-sqlite3" },
      surface: "cli",
      session: "session-split-fields",
    });

    assert.equal(result.matched, true);
  });
});

test("approval matching sees through shell quotes and backslashes that split a guard word (attack: split the guard word)", async () => {
  const commands = [
    "npm install better-sq''lite3",
    "npm install better-sq\"\"lite3",
    "npm install better-sq\\lite3",
    "npm install 'better'-\"sqlite3\"",
    "npm install `echo`better-sqlite3",
  ];
  for (const command of commands) {
    await withStore(async (store) => {
      await store.recordDecision({
        id: "decision-quote-split",
        guard: "better-sqlite3",
        reason: "Local builds have no new database dependency.",
        source: ".kiro/steering/decisions.md:4",
        createdAt: "2026-12-04T00:00:00.000Z",
      });
      const result = await store.checkApproval({
        toolName: "execute_bash",
        toolInput: { command },
        surface: "cli",
        session: "session-quote-split",
      });
      assert.equal(result.matched, true, command);
    });
  }
});

test("approval matching with quotes removed does not match an unrelated package", async () => {
  await withStore(async (store) => {
    await store.recordDecision({
      id: "decision-quote-split-negative",
      guard: "better-sqlite3",
      reason: "Local builds have no new database dependency.",
      source: ".kiro/steering/decisions.md:4",
      createdAt: "2026-12-04T00:00:00.000Z",
    });
    const result = await store.checkApproval({
      toolName: "execute_bash",
      toolInput: { command: "npm install 'better-sql' sqlite3-tools" },
      surface: "cli",
      session: "session-quote-split-negative",
    });
    assert.equal(result.matched, false);
  });
});

test("approval matching checks tool names, object keys, numbers, and booleans", async () => {
  const cases = [
    { guard: "guarded_tool", toolName: "run_guarded_tool", toolInput: {} },
    { guard: "protected-key", toolName: "execute", toolInput: { "protected-key": false } },
    { guard: "command npm", toolName: "execute", toolInput: { command: "npm" } },
    { guard: "123", toolName: "execute", toolInput: { count: 123 } },
    { guard: "true", toolName: "execute", toolInput: { enabled: true } },
  ];

  for (const [index, { guard, toolName, toolInput }] of cases.entries()) {
    await withStore(async (store) => {
      await store.recordDecision({
        id: `decision-primitive-${index}`,
        guard,
        reason: "This action needs review.",
        source: `.kiro/steering/decisions.md:${index + 15}`,
        createdAt: "2026-11-27T00:00:00.000Z",
      });

      const result = await store.checkApproval({
        toolName,
        toolInput,
        surface: "cli",
        session: "session-primitives",
      });
      assert.equal(result.matched, true);
    });
  }
});

test("approval matching rejects too-deep and too-large inputs without returning not matched", async () => {
  await withStore(async (store, path) => {
    await store.recordDecision({
      id: "decision-limits",
      guard: "guarded action",
      reason: "This action needs review.",
      source: ".kiro/steering/decisions.md:13",
      createdAt: "2026-11-27T00:00:00.000Z",
    });
    const before = await readFile(path, "utf8");
    let deepInput: unknown = "guarded action";
    for (let level = 0; level < 33; level += 1) deepInput = [deepInput];

    await assert.rejects(
      store.checkApproval({
        toolName: "execute_bash",
        toolInput: deepInput,
        surface: "cli",
        session: "session-deep",
      }),
      expectStoreError("validation"),
    );
    assert.equal(await readFile(path, "utf8"), before);

    await assert.rejects(
      store.checkApproval({
        toolName: "execute_bash",
        toolInput: Array.from({ length: 10_001 }, () => "guarded action"),
        surface: "cli",
        session: "session-large",
      }),
      expectStoreError("validation"),
    );
    assert.equal(await readFile(path, "utf8"), before);
  });
});

test("record_decision rejects guards shorter than three normalized characters", async () => {
  await withStore(async (store) => {
    await assert.rejects(
      store.recordDecision({
        id: "decision-short",
        guard: "ＡＢ",
        reason: "This must not be recorded.",
        source: ".kiro/steering/decisions.md:14",
        createdAt: "2026-11-27T00:00:00.000Z",
      }),
      expectStoreError("validation"),
    );
    assert.deepEqual(await store.listDecisions(), []);
  });
});

test("property: a normalized guard embedded in a random string input is always matched", async () => {
  await withStore(async (store) => {
    const embeddableGuard = fc
      .string({ minLength: 3, maxLength: 40 })
      .filter((guard) => guard.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim().length >= 3);
    let decisionNumber = 0;

    await fc.assert(
      fc.asyncProperty(embeddableGuard, fc.string({ maxLength: 40 }), fc.string({ maxLength: 40 }), async (guard, prefix, suffix) => {
        const id = `decision-property-${decisionNumber}`;
        decisionNumber += 1;
        await store.recordDecision({
          id,
          guard,
          reason: "The generated decision must match.",
          source: `.kiro/steering/decisions.md:${decisionNumber + 20}`,
          createdAt: "2026-11-27T00:00:00.000Z",
        });

        const result = await store.checkApproval({
          toolName: "write_file",
          toolInput: { generated: `${prefix}${guard}${suffix}` },
          surface: "cli",
          session: "session-property",
        });
        assert.equal(result.matched, true);
      }),
      { numRuns: 75 },
    );
  });
});

test("decision Ghost evidence preserves the checked JSON input and truncates at 240 characters", async () => {
  await withStore(async (store) => {
    await store.recordDecision({
      id: "decision-evidence",
      guard: "fs_write",
      reason: "Writes need review.",
      source: ".kiro/steering/decisions.md:20",
      createdAt: "2026-11-27T00:00:00.000Z",
    });

    const hiddenDocumentationInput = {
      path: "docs/guard-note.md",
      content: "[markdown documentation text omitted]",
    };
    const first = await store.checkApproval({
      toolName: "fs_write",
      toolInput: hiddenDocumentationInput,
      surface: "cli",
      session: "evidence-session",
    });
    assert.equal(first.matched, true);
    const [firstGhost] = await store.list();
    assert.equal(
      firstGhost?.evidence,
      `Tool fs_write requested with ${JSON.stringify(hiddenDocumentationInput)}.`,
    );

    const longInput = { content: "x".repeat(300) };
    const second = await store.checkApproval({
      toolName: "fs_write",
      toolInput: longInput,
      surface: "cli",
      session: "evidence-session",
    });
    assert.equal(second.matched, true);
    const [, secondGhost] = await store.list();
    const fullSummary = `Tool fs_write requested with ${JSON.stringify(longInput)}.`;
    assert.equal(secondGhost?.evidence, `${fullSummary.slice(0, 237)}...`);
    assert.equal(secondGhost?.evidence.length, 240);
  });
});

test("deduplicates approval scopes and consumes an approval once", async () => {
  await withStore(async (store, path) => {
    await store.recordDecision({
      id: "decision-fingerprint",
      guard: "restricted dependency",
      reason: "Dependencies need owner review.",
      source: ".kiro/steering/decisions.md:4",
      createdAt: "2026-11-27T00:00:00.000Z",
    });

    const action = {
      toolName: "EXECUTE_BASH",
      toolInput: { package: "restricted dependency", command: "add restricted dependency" },
      surface: "cli" as const,
      session: "fingerprint-session",
    };
    const first = await store.checkApproval(action);
    const duplicate = await store.checkApproval({
      ...action,
      toolName: " execute_bash ",
      toolInput: { command: "ADD   restricted dependency", package: "RESTRICTED DEPENDENCY" },
    });

    assert.equal(first.matched, true);
    assert.equal(duplicate.matched, true);
    if (!first.matched || !duplicate.matched) throw new Error("Expected matching checks.");
    assert.equal(first.created, true);
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.ghostId, first.ghostId);
    assert.equal((await store.list()).length, 1);

    const rawBeforeApproval = await readFile(path, "utf8");
    assert.match(rawBeforeApproval, /"approvalScope":"[a-f0-9]{64}"/u);
    assert.doesNotMatch(rawBeforeApproval, /"command":"add restricted dependency"/u);

    await store.transition(first.ghostId, "approve");
    assert.deepEqual(await store.checkApproval(action), { matched: false });

    const rawAfterUse = await readFile(path, "utf8");
    assert.match(rawAfterUse, /"approvedAt":"[^"]+"/u);
    assert.match(rawAfterUse, /"usedAt":"[^"]+"/u);

    const third = await store.checkApproval(action);
    assert.equal(third.matched, true);
    if (!third.matched) throw new Error("Expected third check to match.");
    assert.notEqual(third.ghostId, first.ghostId);
    assert.equal((await store.list()).length, 2);
  });
});

test("approval scopes allow one changed edit on the same target, not a different target", async () => {
  await withStore(async (store) => {
    const dependency = ["better", "sqlite3"].join("-");
    await store.recordDecision({
      id: "decision-scope-write",
      guard: dependency,
      reason: "Dependencies need owner review.",
      source: ".kiro/steering/decisions.md:4",
      createdAt: "2026-12-04T00:00:00.000Z",
    });
    const first = await store.checkApproval({
      toolName: "str_replace",
      toolInput: { path: "web/package.json", oldStr: `old ${dependency}`, newStr: `new ${dependency}` },
      surface: "cli",
      session: "scope-write",
    });
    assert.equal(first.matched, true);
    if (!first.matched) throw new Error("Expected blocked first write.");
    await store.transition(first.ghostId, "approve");

    assert.deepEqual(await store.checkApproval({
      toolName: "str_replace",
      toolInput: { path: "web/package.json", oldStr: `another old ${dependency}`, newStr: `another new ${dependency}` },
      surface: "cli",
      session: "scope-write-retry",
    }), { matched: false });

    const differentTarget = await store.checkApproval({
      toolName: "str_replace",
      toolInput: { path: "server/package.json", oldStr: `old ${dependency}`, newStr: `new ${dependency}` },
      surface: "cli",
      session: "scope-write-other-target",
    });
    assert.equal(differentTarget.matched, true);
  });
});

test("approval scopes expire after thirty minutes and normalize npm i to npm install", async () => {
  const directory = await mkdtemp(join(tmpdir(), "haunted-office-approval-clock-"));
  let now = new Date("2026-12-04T00:00:00.000Z");
  const store = new GhostStore(join(directory, "ghosts.json"), { clock: () => now });
  try {
    const dependency = ["better", "sqlite3"].join("-");
    await store.recordDecision({
      id: "decision-scope-command",
      guard: dependency,
      reason: "Dependencies need owner review.",
      source: ".kiro/steering/decisions.md:4",
      createdAt: now.toISOString(),
    });
    const command = {
      toolName: "execute_bash",
      toolInput: { command: `npm install ${dependency}` },
      surface: "cli" as const,
      session: "scope-command",
    };
    const first = await store.checkApproval(command);
    assert.equal(first.matched, true);
    if (!first.matched) throw new Error("Expected blocked command.");
    await store.transition(first.ghostId, "approve");

    assert.deepEqual(await store.checkApproval({
      ...command,
      toolInput: { command: `npm i ${dependency}` },
    }), { matched: false });

    const second = await store.checkApproval(command);
    assert.equal(second.matched, true);
    if (!second.matched) throw new Error("Expected a new blocked command after one use.");
    await store.transition(second.ghostId, "approve");
    now = new Date(now.getTime() + APPROVAL_WINDOW_MS + 1);

    const expired = await store.checkApproval(command);
    assert.equal(expired.matched, true);
    if (expired.matched) assert.equal(expired.created, true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("exorcising or burying a decision Ghost does not allow a retry", async () => {
  await withStore(async (store) => {
    await store.recordDecision({
      id: "decision-no-allowance",
      guard: "restricted change",
      reason: "Changes need owner review.",
      source: ".kiro/steering/decisions.md:5",
      createdAt: "2026-11-27T00:00:00.000Z",
    });
    const action = {
      toolName: "write_file",
      toolInput: { content: "restricted change" },
      surface: "cli" as const,
      session: "no-allowance-session",
    };

    for (const [index, resolution] of (["exorcise", "bury"] as const).entries()) {
      const blocked = await store.checkApproval(action);
      assert.equal(blocked.matched, true);
      if (!blocked.matched) throw new Error("Expected matching check.");
      await store.transition(blocked.ghostId, resolution, resolution === "bury" ? "Not approved." : undefined);
      const retry = await store.checkApproval({ ...action, session: `retry-${index}` });
      assert.equal(retry.matched, true);
    }
  });
});
