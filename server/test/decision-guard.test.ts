import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, rm, symlink } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { basename, resolve } from "node:path";
import test from "node:test";

import fc from "fast-check";

import {
  DecisionFileError,
  parseDecisionFile,
  type DecisionFileEntry,
} from "../src/decision-file.js";
import { approvalCheckFromHookPayload, ghostCityLink, PROTECTED_GUARD_SOURCE_FILES, runDecisionGuard } from "../src/decision-guard.js";
import {
  createHauntedOfficeMcpClient,
  McpClientError,
  type ApprovalCheck,
  type ApprovalCheckResult,
  type HauntedOfficeMcpClient,
} from "../src/mcp-client.js";
import { synchronizeDecisions } from "../src/sync-decisions.js";
import { seedDecisions, startLocalGuardServer } from "../src/local-guard-server.js";
import type { RecordedDecision } from "../src/ghost-store.js";

const TEST_TOKEN = "decision-guard-test-token";
const hookPayload = JSON.stringify({
  toolName: "execute_bash",
  toolInput: { command: "npm install better-sqlite3" },
  surface: "cli",
  session: "task-4-test",
});

class MemoryDecisionClient implements HauntedOfficeMcpClient {
  readonly decisions: RecordedDecision[] = [];
  readonly recorded: Array<Pick<RecordedDecision, "guard" | "reason" | "source">> = [];

  async listDecisions(): Promise<RecordedDecision[]> {
    return this.decisions.map((decision) => ({ ...decision }));
  }

  async recordDecision(input: Pick<RecordedDecision, "guard" | "reason" | "source">): Promise<RecordedDecision> {
    const decision: RecordedDecision = {
      id: `decision-${this.decisions.length + 1}`,
      ...input,
      createdAt: "2026-11-27T00:00:00.000Z",
    };
    this.decisions.push(decision);
    this.recorded.push(input);
    return decision;
  }

  async checkApproval(_input: ApprovalCheck): Promise<ApprovalCheckResult> {
    throw new Error("The synchronizer never checks approval.");
  }
}

function nonBlankText(minLength = 1): fc.Arbitrary<string> {
  return fc.string({ minLength, maxLength: 30 })
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && !/[\r\n|]/u.test(value));
}

function uniqueGuardSourceEntries(entries: readonly DecisionFileEntry[]): number {
  return new Set(entries.map((entry) => `${entry.guard}\u0000.kiro/steering/decisions.md:${entry.line}`)).size;
}

async function closeServer(server: Server): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error === undefined ? resolve() : reject(error)));
  });
}

interface StubRequest {
  authorization: string | undefined;
  body: string;
}

interface McpStub {
  endpoint: string;
  requests: StubRequest[];
}

async function withMcpStub(
  respond: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>,
  run: (stub: McpStub) => Promise<void>,
): Promise<void> {
  const requests: StubRequest[] = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += String(chunk);
    requests.push({ authorization: request.headers.authorization, body });
    await respond(request, response);
  });

  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    await run({ endpoint: `http://127.0.0.1:${address.port}/mcp`, requests });
  } finally {
    await closeServer(server);
  }
}

function sendToolResult(response: ServerResponse, value: Record<string, unknown>): void {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    result: { structuredContent: value },
  }));
}

async function unavailableEndpoint(): Promise<string> {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address !== "string");
  await closeServer(server);
  return `http://127.0.0.1:${address.port}/mcp`;
}

function environment(endpoint: string, overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    HAUNTED_OFFICE_MCP_URL: endpoint,
    HAUNTED_OFFICE_TOKEN: TEST_TOKEN,
    ...overrides,
  };
}

test("parses valid decision lines with physical source line numbers", () => {
  const decisions = parseDecisionFile("# Guarded decisions\n\n  better-sqlite3 | No new database dependency.  \ncache | Keep this | explanatory pipe.\n");

  assert.deepEqual(decisions, [
    { guard: "better-sqlite3", reason: "No new database dependency.", line: 3 },
    { guard: "cache", reason: "Keep this | explanatory pipe.", line: 4 },
  ]);
});

test("rejects invalid decision lines with their source line", () => {
  for (const [contents, line] of [
    ["missing delimiter", 1],
    [" | reason", 1],
    ["guard |   ", 1],
    ["# valid comment\n\nmissing delimiter", 3],
  ]) {
    assert.throws(
      () => parseDecisionFile(contents),
      (error: unknown) => error instanceof DecisionFileError && error.line === line,
    );
  }
});

test("property: parses generated valid decision lines", () => {
  const entry = fc.record({
    guard: nonBlankText().filter((value) => !value.startsWith("#")),
    reason: nonBlankText(),
  });
  fc.assert(
    fc.property(fc.array(entry, { minLength: 1, maxLength: 15 }), (entries) => {
      const contents = ["# decisions", "", ...entries.map(({ guard, reason }) => `  ${guard} | ${reason}  `)].join("\n");
      assert.deepEqual(
        parseDecisionFile(contents),
        entries.map(({ guard, reason }, index) => ({ guard, reason, line: index + 3 })),
      );
    }),
    { numRuns: 75 },
  );
});

test("property: rejects generated invalid decision lines", () => {
  const invalidLine = fc.oneof(
    fc.string({ maxLength: 30 }).filter((value) => value.trim().length > 0 && !value.includes("|") && !value.trim().startsWith("#")),
    nonBlankText().map((reason) => ` | ${reason}`),
    nonBlankText().filter((guard) => !guard.startsWith("#")).map((guard) => `${guard} | `),
  );
  fc.assert(
    fc.property(invalidLine, (line) => {
      assert.throws(() => parseDecisionFile(`# comment\n${line}`), DecisionFileError);
    }),
    { numRuns: 75 },
  );
});

test("synchronizes each source-cited decision and skips known pairs", async () => {
  const client = new MemoryDecisionClient();
  const decisions: DecisionFileEntry[] = [
    { guard: "better-sqlite3", reason: "No new database dependency.", line: 4 },
    { guard: "protected-file", reason: "Needs review.", line: 6 },
  ];

  assert.deepEqual(await synchronizeDecisions(decisions, client), { recorded: 2, skipped: 0 });
  assert.deepEqual(client.recorded, [
    { guard: "better-sqlite3", reason: "No new database dependency.", source: ".kiro/steering/decisions.md:4" },
    { guard: "protected-file", reason: "Needs review.", source: ".kiro/steering/decisions.md:6" },
  ]);
  assert.deepEqual(await synchronizeDecisions(decisions, client), { recorded: 0, skipped: 2 });
  assert.equal(client.decisions.length, 2);
});

test("skips duplicate input pairs but records a guard at a different source", async () => {
  const client = new MemoryDecisionClient();
  const decisions: DecisionFileEntry[] = [
    { guard: "protected-file", reason: "First reason.", line: 4 },
    { guard: "protected-file", reason: "Duplicate source.", line: 4 },
    { guard: "protected-file", reason: "A separate source.", line: 5 },
  ];

  assert.deepEqual(await synchronizeDecisions(decisions, client), { recorded: 2, skipped: 1 });
  assert.deepEqual(client.recorded.map((decision) => decision.source), [
    ".kiro/steering/decisions.md:4",
    ".kiro/steering/decisions.md:5",
  ]);
});

test("property: an unchanged second synchronization records no new guard/source pairs", async () => {
  const entry = fc.record({
    guard: nonBlankText(3),
    reason: nonBlankText(),
    line: fc.integer({ min: 1, max: 1_000 }),
  });
  await fc.assert(
    fc.asyncProperty(fc.array(entry, { maxLength: 25 }), async (decisions) => {
      const client = new MemoryDecisionClient();
      const first = await synchronizeDecisions(decisions, client);
      const second = await synchronizeDecisions(decisions, client);

      assert.equal(first.recorded, uniqueGuardSourceEntries(decisions));
      assert.equal(first.skipped, decisions.length - first.recorded);
      assert.deepEqual(second, { recorded: 0, skipped: decisions.length });
      assert.equal(client.decisions.length, uniqueGuardSourceEntries(decisions));
    }),
    { numRuns: 75 },
  );
});

test("reads documented camelCase and common snake_case hook payloads", () => {
  assert.deepEqual(approvalCheckFromHookPayload(JSON.parse(hookPayload)), {
    toolName: "execute_bash",
    toolInput: { command: "npm install better-sqlite3" },
    surface: "cli",
    session: "task-4-test",
  });
  assert.deepEqual(approvalCheckFromHookPayload({
    tool_name: "fs_write",
    tool_input: { path: "file.ts" },
    context: { surface: "web", session_id: "session-2" },
  }), {
    toolName: "fs_write",
    toolInput: { path: "file.ts" },
    surface: "web",
    session: "session-2",
  });
});

test("blocks a matched decision with its reason and ghost ID", async () => {
  await withMcpStub((_request, response) => {
    sendToolResult(response, {
      matched: true,
      reason: "Local builds have no new database dependency.",
      ghostId: "ghost-decision-1",
    });
  }, async ({ endpoint, requests }) => {
    const output: string[] = [];
    const code = await runDecisionGuard(hookPayload, environment(endpoint), { write: (message) => output.push(message) });

    assert.equal(code, 2);
    assert.match(output.join(""), /Local builds have no new database dependency\./);
    assert.match(output.join(""), /ghost-decision-1/);
    assert.deepEqual(requests, [{
      authorization: `Bearer ${TEST_TOKEN}`,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "check_approval",
          arguments: {
            toolName: "execute_bash",
            toolInput: { command: "npm install better-sqlite3" },
            surface: "cli",
            session: "task-4-test",
          },
        },
      }),
    }]);
  });
});

test("allows a non-matching decision check", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint }) => {
    const output: string[] = [];
    assert.equal(await runDecisionGuard(hookPayload, environment(endpoint), { write: (message) => output.push(message) }), 0);
    assert.deepEqual(output, []);
  });
});

test("fails closed for malformed payloads and guard failures", async () => {
  const unavailable = await unavailableEndpoint();
  const malformedOutput: string[] = [];
  assert.equal(await runDecisionGuard("not json", environment(unavailable), { write: (message) => malformedOutput.push(message) }), 2);
  assert.match(malformedOutput.join(""), /invalid tool payload/i);

  const unreachableOutput: string[] = [];
  assert.equal(await runDecisionGuard(hookPayload, environment(unavailable), { write: (message) => unreachableOutput.push(message) }), 2);
  assert.match(unreachableOutput.join(""), /guard server unreachable/i);

  await withMcpStub((_request, response) => {
    response.writeHead(500);
    response.end();
  }, async ({ endpoint }) => {
    const output: string[] = [];
    assert.equal(await runDecisionGuard(hookPayload, environment(endpoint), { write: (message) => output.push(message) }), 2);
    assert.match(output.join(""), /configuration or response/i);
  });

  await withMcpStub(() => undefined, async ({ endpoint }) => {
    const output: string[] = [];
    assert.equal(
      await runDecisionGuard(hookPayload, environment(endpoint), { timeoutMs: 20, write: (message) => output.push(message) }),
      2,
    );
    assert.match(output.join(""), /guard server unreachable/i);
  });
});

test("fail-open allows only unreachable and timeout failures", async () => {
  const unavailable = await unavailableEndpoint();
  const failOpen = { HAUNTED_OFFICE_GUARD_FAIL_OPEN: "1" };
  const unreachableOutput: string[] = [];
  assert.equal(await runDecisionGuard(hookPayload, environment(unavailable, failOpen), { write: (message) => unreachableOutput.push(message) }), 0);
  assert.match(unreachableOutput.join(""), /fail.open/i);

  await withMcpStub(() => undefined, async ({ endpoint }) => {
    const output: string[] = [];
    assert.equal(
      await runDecisionGuard(hookPayload, environment(endpoint, failOpen), { timeoutMs: 20, write: (message) => output.push(message) }),
      0,
    );
    assert.match(output.join(""), /fail.open/i);
  });
});

test("fail-open still blocks configuration, malformed, and error MCP responses", async () => {
  const failOpen = { HAUNTED_OFFICE_GUARD_FAIL_OPEN: "1" };
  const configurationOutput: string[] = [];
  assert.equal(
    await runDecisionGuard(hookPayload, environment("not-a-valid-endpoint", failOpen), { timeoutMs: 0, write: (message) => configurationOutput.push(message) }),
    2,
  );
  assert.match(configurationOutput.join(""), /configuration or response/i);

  await withMcpStub((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end("not JSON");
  }, async ({ endpoint }) => {
    const output: string[] = [];
    assert.equal(await runDecisionGuard(hookPayload, environment(endpoint, failOpen), { write: (message) => output.push(message) }), 2);
    assert.match(output.join(""), /configuration or response/i);
  });

  await withMcpStub((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      result: { isError: true, content: [{ type: "text", text: "tool failed" }] },
    }));
  }, async ({ endpoint }) => {
    const output: string[] = [];
    assert.equal(await runDecisionGuard(hookPayload, environment(endpoint, failOpen), { write: (message) => output.push(message) }), 2);
    assert.match(output.join(""), /configuration or response/i);
  });
});

test("skips the server for known read-only tools", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: true }), async ({ endpoint, requests }) => {
    const payload = JSON.stringify({
      toolName: "read_file",
      toolInput: { path: ".kiro/steering/decisions.md" },
    });
    assert.equal(await runDecisionGuard(payload, environment(endpoint)), 0);
    assert.deepEqual(requests, []);
  });
});

test("checks unknown tools by default", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    const payload = JSON.stringify({
      toolName: "mcp__other_server__write_note",
      toolInput: { note: "ordinary action" },
    });
    assert.equal(await runDecisionGuard(payload, environment(endpoint)), 0);
    assert.equal(requests.length, 1);
  });
});

test("blocks protected write paths after normalizing relative and alternate separators", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    const protectedInputs = [
      { toolName: "fs_write", toolInput: { path: ".kiro/hooks/decision-guard.json" } },
      { toolName: "delete_file", toolInput: { targetFile: "./.kiro/hooks/decision-guard.json" } },
      { toolName: "move_file", toolInput: { destination: "server/../.kiro/hooks/decision-guard.json" } },
      { toolName: "fs_write", toolInput: { path: ".kiro\\hooks\\decision-guard.json" } },
      { toolName: "fs_write", toolInput: { path: "server/../server/src/decision-guard.ts" } },
      { toolName: "fs_write", toolInput: { path: "server/.npmrc" } },
    ];

    for (const payload of protectedInputs) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(JSON.stringify(payload), environment(endpoint), { write: (message) => output.push(message) }),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
    }
    assert.deepEqual(requests, []);
  });
});

test("blocks shell commands that mention protected paths", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    for (const command of [
      "echo x >> .kiro/hooks/decision-guard.json",
      "echo x >> ./.kiro/hooks/decision-guard.json",
      "echo x >> server/../.kiro/hooks/decision-guard.json",
      "echo x >> .kiro\\hooks\\decision-guard.json",
      "npm config set userconfig server/.npmrc",
    ]) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(JSON.stringify({ toolName: "execute_bash", toolInput: { command } }), environment(endpoint), { write: (message) => output.push(message) }),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
    }
    assert.deepEqual(requests, []);
  });
});

test("maintenance mode bypasses self-protection with a clear warning", async () => {
  const unavailable = await unavailableEndpoint();
  const output: string[] = [];
  const payload = JSON.stringify({
    toolName: "fs_write",
    toolInput: { path: ".kiro/hooks/decision-guard.json" },
  });
  assert.equal(
    await runDecisionGuard(payload, environment(unavailable, { HAUNTED_OFFICE_GUARD_MAINTENANCE: "1" }), { write: (message) => output.push(message) }),
    0,
  );
  assert.match(output.join(""), /self-protection is disabled/i);
});

test("never writes the bearer token, including a server response that reflects it", async () => {
  const outputs: string[] = [];
  const unavailable = await unavailableEndpoint();
  assert.equal(await runDecisionGuard("not json", environment(unavailable), { write: (message) => outputs.push(message) }), 2);
  assert.equal(await runDecisionGuard(hookPayload, environment(unavailable), { write: (message) => outputs.push(message) }), 2);
  assert.equal(
    await runDecisionGuard(hookPayload, environment(unavailable, { HAUNTED_OFFICE_GUARD_FAIL_OPEN: "1" }), { write: (message) => outputs.push(message) }),
    0,
  );

  await withMcpStub((_request, response) => {
    sendToolResult(response, { matched: true, reason: `Reflected ${TEST_TOKEN}`, ghostId: "ghost-token-test" });
  }, async ({ endpoint }) => {
    assert.equal(await runDecisionGuard(hookPayload, environment(endpoint), { write: (message) => outputs.push(message) }), 2);
  });

  const output = outputs.join("");
  assert.doesNotMatch(output, new RegExp(TEST_TOKEN, "u"));
  assert.match(output, /\[redacted\]/);
});


test("fail-open allows a missing guard endpoint or token with a configuration warning", async () => {
  const missingEndpointOutput: string[] = [];
  assert.equal(
    await runDecisionGuard(hookPayload, environment("", { HAUNTED_OFFICE_GUARD_FAIL_OPEN: "1" }), { write: (message) => missingEndpointOutput.push(message) }),
    0,
  );
  assert.match(missingEndpointOutput.join(""), /guard not configured/i);

  const missingTokenOutput: string[] = [];
  assert.equal(
    await runDecisionGuard(hookPayload, environment("http://127.0.0.1:1/mcp", {
      HAUNTED_OFFICE_GUARD_FAIL_OPEN: "1",
      HAUNTED_OFFICE_TOKEN: "",
    }), { write: (message) => missingTokenOutput.push(message) }),
    0,
  );
  assert.match(missingTokenOutput.join(""), /guard not configured/i);

  const failClosedOutput: string[] = [];
  assert.equal(
    await runDecisionGuard(hookPayload, environment(""), { write: (message) => failClosedOutput.push(message) }),
    2,
  );
  assert.match(failClosedOutput.join(""), /configuration or response/i);
});

test("uses the engine's short explicit read-only tool list", async () => {
  for (const toolName of ["read_file", "grep_search", "file_search", "list_directory"]) {
    const output: string[] = [];
    assert.equal(
      await runDecisionGuard(JSON.stringify({ toolName, toolInput: { path: "README.md" } }), {}, { write: (message) => output.push(message) }),
      0,
    );
    assert.deepEqual(output, []);
  }
});

test("blocks protected paths with case-insensitive platform comparison", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    for (const path of [".KIRO/Hooks/new-hook.json", "Server/Package.json"]) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({ toolName: "fs_write", toolInput: { path } }),
          environment(endpoint),
          { platform: "darwin", write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
    }
    assert.deepEqual(requests, []);
  });
});

test("blocks new files below a symlinked protected parent", async () => {
  const symlinkPath = resolve(process.cwd(), `.decision-guard-hooks-${process.pid}-${Date.now()}`);
  await symlink(resolve(process.cwd(), "../.kiro/hooks"), symlinkPath);

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({
            toolName: "fs_write",
            toolInput: { path: `server/${basename(symlinkPath)}/new-guard.json` },
          }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
      assert.deepEqual(requests, []);
    });
  } finally {
    await rm(symlinkPath, { force: true });
  }
});

test("blocks a dangling symlink that targets a new hook file", async () => {
  const target = resolve(process.cwd(), "../.kiro/hooks", `.decision-guard-new-${process.pid}-${Date.now()}.json`);
  const symlinkPath = resolve(process.cwd(), `.decision-guard-dangling-${process.pid}-${Date.now()}`);
  await symlink(target, symlinkPath);

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({ toolName: "fs_write", toolInput: { path: `server/${basename(symlinkPath)}` } }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
      assert.deepEqual(requests, []);
    });
  } finally {
    await rm(symlinkPath, { force: true });
  }
});

test("blocks a symlink chain longer than forty hops", async () => {
  const prefix = `.decision-guard-chain-${process.pid}-${Date.now()}`;
  const symlinkPaths = Array.from({ length: 41 }, (_value, index) => resolve(process.cwd(), `${prefix}-${index}`));
  for (let index = 0; index < symlinkPaths.length; index += 1) {
    await symlink(index === symlinkPaths.length - 1 ? `${prefix}-new-file` : basename(symlinkPaths[index + 1]), symlinkPaths[index]);
  }

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({ toolName: "fs_write", toolInput: { path: `server/${basename(symlinkPaths[0])}` } }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
      assert.deepEqual(requests, []);
    });
  } finally {
    await Promise.all(symlinkPaths.map((path) => rm(path, { force: true })));
  }
});

test("a blocked action links to its ghost in the city when HAUNTED_OFFICE_CITY_URL is set", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, {
    matched: true,
    reason: "Local builds have no new database dependency.",
    source: ".kiro/steering/decisions.md:4",
    ghostId: "ghost-city-link",
  }), async ({ endpoint }) => {
    const payload = JSON.stringify({ toolName: "execute_bash", toolInput: { command: "npm install better-sqlite3" }, surface: "cli", session: "city-link-test" });
    const linked: string[] = [];
    assert.equal(await runDecisionGuard(payload, environment(endpoint, { HAUNTED_OFFICE_CITY_URL: "http://127.0.0.1:3000" }), { write: (message) => linked.push(message) }), 2);
    assert.match(linked.join(""), /Ghost ID: ghost-city-link\. Ask the owner to decide in the Haunted Office city, then retry the same action\. Open it in the city: http:\/\/127\.0\.0\.1:3000\/\?ghost=ghost-city-link\n$/);
    const plain: string[] = [];
    assert.equal(await runDecisionGuard(payload, environment(endpoint), { write: (message) => plain.push(message) }), 2);
    assert.doesNotMatch(plain.join(""), /Open it in the city/);
  });
});

test("the city link only accepts http and https city URLs", () => {
  assert.equal(ghostCityLink("https://city.example/office", "g-1"), "https://city.example/office?ghost=g-1");
  assert.equal(ghostCityLink("javascript:alert(1)", "g-1"), null);
  assert.equal(ghostCityLink("not a url", "g-1"), null);
  assert.equal(ghostCityLink(undefined, "g-1"), null);
  assert.equal(ghostCityLink("http://127.0.0.1:3000", undefined), null);
});

test("blocks parent traversal after a missing prefix", async () => {
  const missingPrefix = `.decision-guard-missing-${process.pid}-${Date.now()}`;
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    for (const path of [`${missingPrefix}/../.kiro/hooks/x`, `${missingPrefix}/../x`]) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({ toolName: "fs_write", toolInput: { path } }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
    }
    assert.deepEqual(requests, []);
  });
});

test("allows writes to new files in unprotected folders", async () => {
  const output: string[] = [];
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    assert.equal(
      await runDecisionGuard(
        JSON.stringify({
          toolName: "fs_write",
          toolInput: { path: `.decision-guard-unprotected-${process.pid}-${Date.now()}/new-file.txt` },
        }),
        environment(endpoint),
        { write: (message) => output.push(message) },
      ),
      0,
    );
    assert.deepEqual(output, []);
    assert.equal(requests.length, 1);
  });
});

test("blocks a symlink traversal whose parent resolves inside hooks", async () => {
  const targetDirectory = resolve(process.cwd(), "../.kiro/hooks", `.decision-guard-target-${process.pid}-${Date.now()}`);
  const symlinkPath = resolve(process.cwd(), `.decision-guard-hooks-parent-${process.pid}-${Date.now()}`);
  await mkdir(targetDirectory);
  await symlink(targetDirectory, symlinkPath);

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      for (const toolInput of [
        { path: `server/${basename(symlinkPath)}/../x` },
        { command: `echo x >> server/${basename(symlinkPath)}/../x` },
      ]) {
        const output: string[] = [];
        assert.equal(
          await runDecisionGuard(
            JSON.stringify({ toolName: toolInput.command === undefined ? "fs_write" : "execute_bash", toolInput }),
            environment(endpoint),
            { write: (message) => output.push(message) },
          ),
          2,
        );
        assert.match(output.join(""), /self-protection/i);
      }
      assert.deepEqual(requests, []);
    });
  } finally {
    await rm(symlinkPath, { force: true });
    await rm(targetDirectory, { force: true, recursive: true });
  }
});

test("blocks a symlink traversal whose parent resolves inside server source", async () => {
  const targetDirectory = resolve(process.cwd(), "src", `.decision-guard-target-${process.pid}-${Date.now()}`);
  const symlinkPath = resolve(process.cwd(), `.decision-guard-source-parent-${process.pid}-${Date.now()}`);
  await mkdir(targetDirectory);
  await symlink(targetDirectory, symlinkPath);

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({
            toolName: "fs_write",
            toolInput: { path: `server/${basename(symlinkPath)}/../decision-guard.ts` },
          }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
      assert.deepEqual(requests, []);
    });
  } finally {
    await rm(symlinkPath, { force: true });
    await rm(targetDirectory, { force: true, recursive: true });
  }
});

test("allows a normal parent traversal that ends outside protected paths", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    const output: string[] = [];
    assert.equal(
      await runDecisionGuard(
        JSON.stringify({ toolName: "fs_write", toolInput: { path: "server/src/../README.md" } }),
        environment(endpoint),
        { write: (message) => output.push(message) },
      ),
      0,
    );
    assert.deepEqual(output, []);
    assert.equal(requests.length, 1);
  });
});

test("blocks an absolute symlink traversal whose parent resolves inside hooks", async () => {
  const targetDirectory = resolve(process.cwd(), "../.kiro/hooks", `.decision-guard-target-${process.pid}-${Date.now()}`);
  const symlinkPath = resolve(process.cwd(), `.decision-guard-absolute-${process.pid}-${Date.now()}`);
  await mkdir(targetDirectory);
  await symlink(targetDirectory, symlinkPath);

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({ toolName: "fs_write", toolInput: { path: `${symlinkPath}/../x` } }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
      assert.deepEqual(requests, []);
    });
  } finally {
    await rm(symlinkPath, { force: true });
    await rm(targetDirectory, { force: true, recursive: true });
  }
});

test("blocks a terminal symlink to a protected decision source", async () => {
  const symlinkPath = resolve(process.cwd(), `.decision-guard-final-${process.pid}-${Date.now()}`);
  await symlink(resolve(process.cwd(), "../.kiro/steering/decisions.md"), symlinkPath);

  try {
    await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(
          JSON.stringify({ toolName: "fs_write", toolInput: { path: `server/${basename(symlinkPath)}` } }),
          environment(endpoint),
          { write: (message) => output.push(message) },
        ),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
      assert.deepEqual(requests, []);
    });
  } finally {
    await rm(symlinkPath, { force: true });
  }
});

test("keeps a complete tested guard import-chain source list", () => {
  assert.deepEqual([...PROTECTED_GUARD_SOURCE_FILES], [
    "server/src/decision-guard.ts",
    "server/src/mcp-client.ts",
    "server/src/ghost-store.ts",
  ]);
});

test("blocks package infrastructure and every guarded import-chain source", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    for (const path of [
      "server/tsconfig.json",
      "server/node_modules/example/index.js",
      "server/src/decision-guard.ts",
      "server/src/mcp-client.ts",
      "server/src/ghost-store.ts",
    ]) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(JSON.stringify({ toolName: "fs_write", toolInput: { path } }), environment(endpoint), {
          write: (message) => output.push(message),
        }),
        2,
      );
      assert.match(output.join(""), /self-protection/i);
    }
    assert.deepEqual(requests, []);
  });
});

test("a command that sets the escape variables for itself does not relax the guard (attack: set FAIL_OPEN or MAINTENANCE from the agent's own shell)", async () => {
  const unavailable = await unavailableEndpoint();
  for (const command of [
    "HAUNTED_OFFICE_GUARD_FAIL_OPEN=1 npm test",
    "export HAUNTED_OFFICE_GUARD_FAIL_OPEN=1 && npm test",
    "HAUNTED_OFFICE_GUARD_MAINTENANCE=1 echo x >> .kiro/hooks/decision-guard.json",
    "export HAUNTED_OFFICE_GUARD_MAINTENANCE=1 && echo x >> server/src/decision-guard.ts",
  ]) {
    const output: string[] = [];
    const payload = JSON.stringify({ toolName: "execute_bash", toolInput: { command } });
    assert.equal(await runDecisionGuard(payload, environment(unavailable), { write: (message) => output.push(message) }), 2, command);
  }
});

test("the agent client cannot record a decision and sends no request (attack: agent records its own exception)", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { decision: {} }), async ({ endpoint, requests }) => {
    const client = createHauntedOfficeMcpClient({
      HAUNTED_OFFICE_MCP_URL: endpoint,
      HAUNTED_OFFICE_TOKEN: TEST_TOKEN,
      HAUNTED_OFFICE_RESOLVER_TOKEN: "resolver-token-the-agent-must-not-use",
    });
    await assert.rejects(
      client.recordDecision({ guard: "anything", reason: "own exception", source: ".kiro/steering/decisions.md:4" }),
      (error: unknown) => error instanceof McpClientError && error.kind === "configuration",
    );
    assert.deepEqual(requests, []);
  });
});

test("the human client sends the Resolver Token and the agent client sends the Agent Token", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { decisions: [] }), async ({ endpoint, requests }) => {
    const environmentWithBoth = {
      HAUNTED_OFFICE_MCP_URL: endpoint,
      HAUNTED_OFFICE_TOKEN: TEST_TOKEN,
      HAUNTED_OFFICE_RESOLVER_TOKEN: "resolver-token-for-humans",
    };
    await createHauntedOfficeMcpClient(environmentWithBoth).listDecisions();
    await createHauntedOfficeMcpClient(environmentWithBoth, { role: "human" }).listDecisions();
    assert.equal(requests[0]?.authorization, `Bearer ${TEST_TOKEN}`);
    assert.equal(requests[1]?.authorization, "Bearer resolver-token-for-humans");
  });
});

test("uses documented hook fields and explicit surface fallback", () => {
  assert.deepEqual(approvalCheckFromHookPayload({
    tool_name: "fs_write",
    tool_input: { path: "file.ts" },
    session_id: "documented-session",
  }, { HAUNTED_OFFICE_SURFACE: "cli" }), {
    toolName: "fs_write",
    toolInput: { path: "file.ts" },
    surface: "cli",
    session: "documented-session",
  });
  assert.equal(
    approvalCheckFromHookPayload({ toolName: "read_file", context: { surface: "cli" } }, { HAUNTED_OFFICE_SURFACE: "ide" }).surface,
    "cli",
  );
  assert.equal(approvalCheckFromHookPayload({ toolName: "read_file" }, { KIRO_CLI: "1" }).surface, "ide");
  assert.equal(approvalCheckFromHookPayload({ toolName: "read_file" }, {}).surface, "ide");
});

test("bypasses only prefixed Haunted Office read-only aliases without contacting the server", async () => {
  await withMcpStub((_request, response) => sendToolResult(response, { matched: false }), async ({ endpoint, requests }) => {
    for (const toolName of [
      "mcp_haunted_office_search_context",
      "mcp__haunted_office__list_ghosts",
      "@haunted-office/list_decisions",
    ]) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(JSON.stringify({ toolName, toolInput: { query: "anything" } }), environment(endpoint), {
          write: (message) => output.push(message),
        }),
        0,
        toolName,
      );
      assert.deepEqual(output, []);
    }
    assert.deepEqual(requests, []);

    for (const toolName of ["list_ghosts", "list_decisions", "search_context"]) {
      assert.equal(
        await runDecisionGuard(JSON.stringify({ toolName, toolInput: { query: "anything" } }), environment(endpoint)),
        0,
        toolName,
      );
    }
    assert.equal(requests.length, 3);
  });
});

test("applies the Markdown exemption only to plain documentation writes", async () => {
  const guardedDependency = ["better", "sqlite3"].join("-");
  let calls = 0;
  await withMcpStub((_request, response) => {
    calls += 1;
    sendToolResult(response, calls === 1
      ? { matched: false }
      : { matched: true, reason: "Dependency review", ghostId: "ghost-docs" });
  }, async ({ endpoint, requests }) => {
    const plainDocsOutput: string[] = [];
    assert.equal(
      await runDecisionGuard(
        JSON.stringify({ toolName: "fs_write", toolInput: { path: "docs/guard-note.md", content: guardedDependency } }),
        environment(endpoint),
        { write: (message) => plainDocsOutput.push(message) },
      ),
      0,
    );
    assert.deepEqual(plainDocsOutput, []);
    assert.equal(requests.length, 1);
    assert.doesNotMatch(requests[0]?.body ?? "", new RegExp(guardedDependency));

    const bypasses = [
      {
        toolName: "fs_write",
        toolInput: { path: "docs/x.md", command: `npm install ${guardedDependency}` },
      },
      {
        toolName: "fs_write",
        toolInput: {
          paths: ["docs/x.md", "web/package.json"],
          writes: [
            { path: "docs/x.md", content: "ordinary docs" },
            { path: "web/package.json", newContent: `{\"dependencies\":{\"${guardedDependency}\":\"1.0.0\"}}` },
          ],
        },
      },
      {
        toolName: "execute_bash",
        toolInput: { path: "README.md", command: `npm install ${guardedDependency}` },
      },
      {
        toolName: "fs_write",
        toolInput: { path: "docs/x.md", metadata: { shell: `npm install ${guardedDependency}` } },
      },
    ];
    for (const payload of bypasses) {
      const output: string[] = [];
      assert.equal(
        await runDecisionGuard(JSON.stringify(payload), environment(endpoint), { write: (message) => output.push(message) }),
        2,
      );
      assert.match(output.join(""), /Dependency review/u);
    }
    assert.equal(requests.length, 5);
    for (const request of requests.slice(1)) assert.match(request.body, new RegExp(guardedDependency));
  });
});

test("end to end: an approved Guard Hook action passes once", async () => {
  const local = await startLocalGuardServer();
  const guardedDependency = ["better", "sqlite3"].join("-");
  const repositoryRoot = resolve(process.cwd(), "..");
  const payload = JSON.stringify({
    toolName: "execute_bash",
    toolInput: { command: `npm install ${guardedDependency}` },
    surface: "cli",
    session: "task-29-end-to-end",
  });

  try {
    await seedDecisions(local, repositoryRoot);

    const firstOutput: string[] = [];
    assert.equal(await runDecisionGuard(payload, local.agentEnvironment, { write: (message) => firstOutput.push(message) }), 2);
    assert.match(
      firstOutput.join("").trim(),
      /^Decision guard blocked: Local builds have no new database dependency\. Ghost ID: [^.]+\. Ask the owner to decide in the Haunted Office city, then retry the same action\.$/u,
    );
    const [firstGhost] = await local.listGhosts();
    assert.ok(firstGhost);

    const approved = await local.mcpCall("resolver", "resolve_ghost", { id: firstGhost.id, action: "approve" });
    assert.equal(approved.status, 200);
    assert.equal((await local.listGhosts())[0]?.status, "approved");

    assert.equal(await runDecisionGuard(payload, local.agentEnvironment), 0);

    const thirdOutput: string[] = [];
    assert.equal(await runDecisionGuard(payload, local.agentEnvironment, { write: (message) => thirdOutput.push(message) }), 2);
    const ghostsAfterThirdAttempt = await local.listGhosts();
    assert.equal(ghostsAfterThirdAttempt.length, 2);
    assert.notEqual(ghostsAfterThirdAttempt[1]?.id, firstGhost.id);

    const beforeSearch = await local.listGhosts();
    const search = await local.mcpCall("agent", "search_context", { query: "guard" });
    assert.equal(search.status, 200);
    assert.deepEqual(await local.listGhosts(), beforeSearch);

    const docsOutput: string[] = [];
    assert.equal(
      await runDecisionGuard(
        JSON.stringify({ toolName: "fs_write", toolInput: { path: "docs/task-29-proof.md", content: guardedDependency } }),
        local.agentEnvironment,
        { write: (message) => docsOutput.push(message) },
      ),
      0,
    );
    assert.deepEqual(docsOutput, []);
    assert.deepEqual(await local.listGhosts(), beforeSearch);
  } finally {
    await local.close();
  }
});
