import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";

import fc from "fast-check";

import { decisionDriftId, isDriftCandidate, scanDecisionDrift } from "../src/drift-scanner.js";
import { GhostStore } from "../src/ghost-store.js";
import { runDecisionDriftScan } from "../src/scan-drift.js";

const execFile = promisify(execFileCallback);
const GUARD = "forbidden-package";
const REASON = "The local build must not use this package.";

interface Fixture {
  root: string;
  store: GhostStore;
  write(path: string, contents: string): Promise<void>;
  commit(message: string): Promise<void>;
}

async function withFixture(run: (fixture: Fixture) => Promise<void>, guard = GUARD): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "haunted-office-drift-"));
  await mkdir(join(root, ".kiro", "steering"), { recursive: true });
  await writeFile(
    join(root, ".kiro", "steering", "decisions.md"),
    `# Guarded decisions\n# Format: guard | reason\n\n${guard} | ${REASON}\n`,
    "utf8",
  );
  await execFile("git", ["init"], { cwd: root });
  await execFile("git", ["config", "user.email", "tests@example.invalid"], { cwd: root });
  await execFile("git", ["config", "user.name", "Haunted Office tests"], { cwd: root });

  const fixture: Fixture = {
    root,
    store: new GhostStore(join(root, "ghosts.json")),
    write: async (path, contents) => {
      const target = join(root, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, contents, "utf8");
    },
    commit: async (message) => {
      await execFile("git", ["add", "-A"], { cwd: root });
      await execFile("git", ["commit", "-m", message], { cwd: root });
    },
  };

  try {
    await run(fixture);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("finds manifest dependencies and source imports but ignores excluded and untracked mentions", async () => {
  await withFixture(async ({ root, store, write, commit }) => {
    await write("package.json", `{ "dependencies": { "${GUARD}": "secret-value" } }\n`);
    await write("src/runtime.ts", `import "${GUARD}"; // private source evidence\n`);
    await write("README.md", `${GUARD} in Markdown\n`);
    await write("docs/decision.js", `const ignored = "${GUARD}";\n`);
    await write("test/runtime.test.ts", `import "${GUARD}";\n`);
    await write("src/fixtures/sample.ts", `import "${GUARD}";\n`);
    await commit("add tracked examples");
    await write("src/untracked.ts", `import "${GUARD}";\n`);

    const result = await scanDecisionDrift(root, store);
    assert.deepEqual(
      { driftMatches: result.driftMatches, created: result.created, exorcised: result.exorcised },
      { driftMatches: 2, created: 2, exorcised: 0 },
    );
    const ghosts = await store.list();
    assert.deepEqual(ghosts.map((ghost) => ghost.id).sort(), [
      decisionDriftId(GUARD, "package.json"),
      decisionDriftId(GUARD, "src/runtime.ts"),
    ].sort());
    assert.deepEqual(ghosts.map((ghost) => ghost.evidence).sort(), [
      `package.json:1 uses ${GUARD} (${REASON})`,
      `src/runtime.ts:1 uses ${GUARD} (${REASON})`,
    ].sort());
    assert.equal(ghosts.every((ghost) => (
      ghost.source === ".kiro/steering/decisions.md:4"
      && ghost.building === ".kiro/steering/decisions.md"
      && !ghost.evidence.includes("secret-value")
      && !ghost.evidence.includes("private source evidence")
    )), true);
  });
});

test("is idempotent and updates evidence when a matching line moves", async () => {
  await withFixture(async ({ root, store, write, commit }) => {
    await write("src/runtime.ts", `import "${GUARD}";\n`);
    await commit("add source import");
    const first = await scanDecisionDrift(root, store);
    const snapshot = await readFile(join(root, "ghosts.json"), "utf8");
    const repeated = await scanDecisionDrift(root, store);
    assert.deepEqual({ created: first.created, updated: first.updated }, { created: 1, updated: 0 });
    assert.deepEqual({ created: repeated.created, updated: repeated.updated, exorcised: repeated.exorcised }, { created: 0, updated: 0, exorcised: 0 });
    assert.equal(await readFile(join(root, "ghosts.json"), "utf8"), snapshot);

    await write("src/runtime.ts", `// moved\nimport "${GUARD}";\n`);
    await commit("move import");
    const moved = await scanDecisionDrift(root, store);
    const ghost = (await store.list())[0];
    assert.deepEqual({ created: moved.created, updated: moved.updated, id: ghost.id, evidence: ghost.evidence }, {
      created: 0,
      updated: 1,
      id: decisionDriftId(GUARD, "src/runtime.ts"),
      evidence: `src/runtime.ts:2 uses ${GUARD} (${REASON})`,
    });
  });
});

test("exorcises disappeared open drift ghosts and retains buried drift ghosts", async () => {
  await withFixture(async ({ root, store, write, commit }) => {
    await write("package.json", `{ "dependencies": { "${GUARD}": "1.0.0" } }\n`);
    await commit("add dependency");
    await scanDecisionDrift(root, store);
    const [openGhost] = await store.list();

    await write("package.json", "{ \"dependencies\": {} }\n");
    await commit("remove dependency");
    const disappeared = await scanDecisionDrift(root, store);
    assert.equal(disappeared.exorcised, 1);
    assert.equal((await store.list())[0]?.status, "exorcised");

    await write("package.json", `{ "dependencies": { "${GUARD}": "1.0.0" } }\n`);
    await commit("restore dependency");
    await scanDecisionDrift(root, store);
    await store.transition(openGhost.id, "bury", "The owner accepted this drift.");
    await write("package.json", "{ \"dependencies\": {} }\n");
    await commit("remove buried dependency");
    const buried = await scanDecisionDrift(root, store);
    const retained = (await store.list())[0];
    assert.deepEqual({ preserved: buried.preservedBuried, status: retained?.status, reason: retained?.reason }, {
      preserved: 1,
      status: "buried",
      reason: "The owner accepted this drift.",
    });
  });
});

test("entry point uses HAUNTED_OFFICE_STORE without network access", async () => {
  await withFixture(async ({ root, write, commit }) => {
    await write("package.json", `{ "dependencies": { "${GUARD}": "1.0.0" } }\n`);
    await commit("add dependency");
    const storePath = join(root, "nested", "ghosts.json");
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error("The local decision drift scanner must not make network requests.");
    }) as typeof fetch;
    try {
      const result = await runDecisionDriftScan(root, { HAUNTED_OFFICE_STORE: storePath });
      assert.equal(result.created, 1);
      assert.equal((await new GhostStore(storePath).list()).length, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test("property: tracked temporary Git fixtures produce stable source-free drift ghosts", async () => {
  const guard = fc.stringMatching(/^[a-z]{3,12}$/u);
  await fc.assert(
    fc.asyncProperty(guard, async (generatedGuard) => {
      await withFixture(async ({ root, store, write, commit }) => {
        await write("src/entry.ts", `import "${generatedGuard}"; // source-only-text\n`);
        await commit("add generated import");
        const first = await scanDecisionDrift(root, store);
        const second = await scanDecisionDrift(root, store);
        const [ghost] = await store.list();
        assert.deepEqual({ created: first.created, repeatedCreated: second.created, repeatedUpdated: second.updated }, {
          created: 1,
          repeatedCreated: 0,
          repeatedUpdated: 0,
        });
        assert.equal(ghost?.id, decisionDriftId(generatedGuard, "src/entry.ts"));
        assert.equal(ghost?.evidence, `src/entry.ts:1 uses ${generatedGuard} (${REASON})`);
        assert.equal(ghost?.evidence.includes("source-only-text"), false);
      }, generatedGuard);
    }),
    { numRuns: 12 },
  );
});

test("candidate filtering excludes documentation, tests, fixtures, and build output", () => {
  assert.equal(isDriftCandidate("package.json"), true);
  assert.equal(isDriftCandidate("pnpm-lock.yaml"), true);
  assert.equal(isDriftCandidate("src/index.tsx"), true);
  for (const path of [
    ".kiro/steering/decisions.md",
    "docs/example.js",
    "test/example.ts",
    "src/example.test.ts",
    "src/fixtures/example.ts",
    "dist/example.js",
    "README.md",
  ]) {
    assert.equal(isDriftCandidate(path), false, path);
  }
});
