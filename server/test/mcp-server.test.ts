import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import fc from "fast-check";

import { GhostStore } from "../src/ghost-store.js";
import {
  createMcpRequestHandler,
  type McpServerConfig,
} from "../src/mcp-server.js";

const TEST_TOKEN = "test-bearer-token";

interface TestServer {
  endpoint: string;
  store: GhostStore;
  storePath: string;
  toolCalls: string[];
}

async function withServer(run: (server: TestServer) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "haunted-office-mcp-"));
  const storePath = join(directory, "ghosts.json");
  const toolCalls: string[] = [];
  const config: McpServerConfig = {
    environment: "development",
    token: TEST_TOKEN,
    port: 8787,
    storePath,
    host: "127.0.0.1",
    repoRoot: directory,
  };
  const handler = createMcpRequestHandler(config, {
    onToolInvocation: (toolName) => toolCalls.push(toolName),
  });
  const server = createServer((request, response) => void handler(request, response));

  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    await run({
      endpoint: `http://127.0.0.1:${address.port}/mcp`,
      store: new GhostStore(storePath),
      storePath,
      toolCalls,
    });
  } finally {
    await closeServer(server);
    await rm(directory, { recursive: true, force: true });
  }
}

async function closeServer(server: Server): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolveClose, rejectClose) => {
    server.close((error) => (error === undefined ? resolveClose() : rejectClose(error)));
  });
}

async function callTool(
  endpoint: string,
  name: string,
  args: unknown,
  token: string | null = TEST_TOKEN,
): Promise<Response> {
  return fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
}

async function responseText(response: Response): Promise<string> {
  return JSON.stringify(await response.json());
}

const invalidSource = fc.oneof(
  fc.constant(""),
  fc.constant("file"),
  fc.constant("file:0"),
  fc.constant("file:-1"),
  fc.constant("file:line"),
  fc.constant(":1"),
);

test("authenticated tools/list reports the Haunted Office tools", async () => {
  await withServer(async ({ endpoint }) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${TEST_TOKEN}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });

    assert.equal(response.status, 200);
    const payload = await responseText(response);
    assert.match(payload, /list_ghosts/);
    assert.match(payload, /resolve_ghost/);
    assert.match(payload, /record_decision/);
    assert.match(payload, /check_approval/);
    assert.match(payload, /search_context/);
  });
});

test("property: missing or invalid bearer tokens return 401 before a tool runs", async () => {
  await withServer(async ({ endpoint, store, toolCalls }) => {
    const invalidToken = fc.string({ maxLength: 50 }).filter((value) => value !== TEST_TOKEN);
    await fc.assert(
      fc.asyncProperty(fc.option(invalidToken, { nil: null }), async (token) => {
        const response = await callTool(endpoint, "record_decision", {
          guard: "write",
          reason: "Keep the decision.",
          source: ".kiro/steering/decisions.md:4",
        }, token);

        assert.equal(response.status, 401);
        assert.deepEqual(await store.listDecisions(), []);
      }),
      { numRuns: 75 },
    );
    assert.deepEqual(toolCalls, []);
  });
});

test("property: invalid resolve_ghost input leaves the Ghost record unchanged", async () => {
  await withServer(async ({ endpoint, store, storePath }) => {
    const original = {
      id: "ghost-1",
      type: "decision" as const,
      building: ".kiro/steering/decisions.md",
      source: ".kiro/steering/decisions.md:4",
      evidence: "A protected decision was challenged.",
      surface: "cli" as const,
      session: "session-1",
      status: "open" as const,
      actions: ["approve", "exorcise", "bury"] as const,
    };
    const invalidInputs = fc.constantFrom<unknown>(
      { id: "", action: "approve" },
      { id: "ghost-1", action: "unknown" },
      { id: "ghost-1", action: "bury" },
      { id: "ghost-1", action: "bury", reason: "" },
      { id: "ghost-1", action: "bury", reason: "   " },
      { id: 42, action: "approve" },
    );

    await fc.assert(
      fc.asyncProperty(invalidInputs, async (input) => {
        await store.save([original]);
        const before = await readFile(storePath, "utf8");
        const response = await callTool(endpoint, "resolve_ghost", input);

        assert.equal(response.status, 200);
        assert.match(await responseText(response), /validation|Input validation error/i);
        assert.equal(await readFile(storePath, "utf8"), before);
        assert.deepEqual(await store.list(), [original]);
      }),
      { numRuns: 75 },
    );
  });
});

test("property: invalid record_decision source leaves Recorded Decisions unchanged", async () => {
  await withServer(async ({ endpoint, store }) => {
    await fc.assert(
      fc.asyncProperty(invalidSource, async (source) => {
        const response = await callTool(endpoint, "record_decision", {
          guard: "write",
          reason: "The team recorded this decision.",
          source,
        });

        assert.equal(response.status, 200);
        assert.match(await responseText(response), /VALIDATION|Input validation error/i);
        assert.deepEqual(await store.listDecisions(), []);
      }),
      { numRuns: 75 },
    );
  });
});

test("search_context requires bearer authentication and returns contained ranked lines", async () => {
  await withServer(async ({ endpoint, toolCalls, storePath }) => {
    const root = join(storePath, "..");
    await mkdir(join(root, "docs"), { recursive: true });
    await writeFile(join(root, "docs", "keeper.md"), "Lantern source line\n");
    const denied = await callTool(endpoint, "search_context", { query: "lantern" }, null);
    assert.equal(denied.status, 401);
    assert.deepEqual(toolCalls, []);

    const allowed = await callTool(endpoint, "search_context", { query: "lantern", limit: 1 });
    assert.equal(allowed.status, 200);
    assert.match(await responseText(allowed), /docs\/keeper\.md/);
    assert.deepEqual(toolCalls, ["search_context"]);
  });
});

test("record_decision persists and check_approval creates one source-cited decision Ghost", async () => {
  await withServer(async ({ endpoint, store }) => {
    const recorded = await callTool(endpoint, "record_decision", {
      guard: "protected-file",
      reason: "This file needs an explicit review.",
      source: ".kiro/steering/decisions.md:9",
    });
    assert.equal(recorded.status, 200);
    assert.match(await responseText(recorded), /"decision"/);
    assert.equal((await store.listDecisions()).length, 1);

    const approval = await callTool(endpoint, "check_approval", {
      toolName: "write_file",
      toolInput: { path: "protected-file.md" },
      surface: "ide",
      session: "session-2",
    });
    assert.equal(approval.status, 200);
    const approvalText = await responseText(approval);
    assert.match(approvalText, /"matched":true/);
    assert.match(approvalText, /This file needs an explicit review/);

    const [ghost] = await store.list();
    assert.equal(ghost.type, "decision");
    assert.equal(ghost.building, ".kiro/steering/decisions.md");
    assert.equal(ghost.source, ".kiro/steering/decisions.md:9");
    assert.equal(ghost.surface, "ide");
    assert.equal(ghost.session, "session-2");
    assert.match(ghost.evidence, /write_file/);
  });
});
