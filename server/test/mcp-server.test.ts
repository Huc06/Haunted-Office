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
  readMcpServerConfig,
  type McpServerConfig,
  type McpServerOptions,
} from "../src/mcp-server.js";

// TEST_TOKEN is the Resolver Token, so the existing tests keep calling every tool.
const TEST_TOKEN = "test-resolver-token";
const AGENT_TOKEN = "test-agent-token";

interface TestServer {
  endpoint: string;
  store: GhostStore;
  storePath: string;
  toolCalls: string[];
}

async function withServer(
  run: (server: TestServer) => Promise<void>,
  options: McpServerOptions = {},
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "haunted-office-mcp-"));
  const storePath = join(directory, "ghosts.json");
  const toolCalls: string[] = [];
  const config: McpServerConfig = {
    environment: "development",
    token: AGENT_TOKEN,
    resolverToken: TEST_TOKEN,
    port: 8787,
    storePath,
    host: "127.0.0.1",
    repoRoot: directory,
  };
  const handler = createMcpRequestHandler(config, {
    ...options,
    onToolInvocation: (toolName) => {
      toolCalls.push(toolName);
      options.onToolInvocation?.(toolName);
    },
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
    const invalidToken = fc.string({ maxLength: 50 }).filter((value) => value !== TEST_TOKEN && value !== AGENT_TOKEN);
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

test("search_context accepts both authorized roles and rejects any other token", async () => {
  await withServer(async ({ endpoint, toolCalls, storePath }) => {
    const root = join(storePath, "..");
    await mkdir(join(root, "docs"), { recursive: true });
    await writeFile(join(root, "docs", "keeper.md"), "Lantern source line\n");

    for (const token of [null, "not-an-office-token"]) {
      const denied = await callTool(endpoint, "search_context", { query: "lantern" }, token);
      assert.equal(denied.status, 401);
    }
    assert.deepEqual(toolCalls, []);

    for (const token of [AGENT_TOKEN, TEST_TOKEN]) {
      const allowed = await callTool(endpoint, "search_context", { query: "lantern", limit: 1 }, token);
      assert.equal(allowed.status, 200);
      assert.match(await responseText(allowed), /docs\/keeper\.md/);
    }
    assert.deepEqual(toolCalls, ["search_context", "search_context"]);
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

test("new decision Ghosts notify once and a failed notifier cannot change check_approval", async () => {
  const notifications: Array<{ ghostId: string; source: string }> = [];
  await withServer(async ({ endpoint }) => {
    const recorded = await callTool(endpoint, "record_decision", {
      guard: "notify-marker",
      reason: "An owner must review this action.",
      source: ".kiro/steering/decisions.md:10",
    });
    assert.equal(recorded.status, 200);

    const first = await callTool(endpoint, "check_approval", {
      toolName: "fs_write",
      toolInput: { path: "notify-marker.md" },
      surface: "cli",
      session: "notify-1",
    });
    assert.equal(first.status, 200);
    assert.match(await responseText(first), /"matched":true/);

    const reused = await callTool(endpoint, "check_approval", {
      toolName: "fs_write",
      toolInput: { path: "notify-marker.md", text: "changed context" },
      surface: "cli",
      session: "notify-2",
    });
    assert.equal(reused.status, 200);
    assert.equal(notifications.length, 1);
  }, {
    notifyNewDecisionGhost: (notification) => notifications.push(notification),
  });

  await withServer(async ({ endpoint }) => {
    await callTool(endpoint, "record_decision", {
      guard: "throwing-notifier",
      reason: "An owner must review this action.",
      source: ".kiro/steering/decisions.md:11",
    });
    const response = await callTool(endpoint, "check_approval", {
      toolName: "fs_write",
      toolInput: { path: "throwing-notifier.md" },
      surface: "cli",
      session: "notify-failure",
    });
    assert.equal(response.status, 200);
    assert.match(await responseText(response), /"matched":true/);
  }, {
    notifyNewDecisionGhost: () => { throw new Error("delivery fails"); },
    log: () => undefined,
  });
});

async function listTools(endpoint: string, token: string): Promise<Response> {
  return fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
}

test("Agent Token gets 403 on resolve_ghost and the Ghost Store is unchanged", async () => {
  await withServer(async ({ endpoint, store, storePath, toolCalls }) => {
    const ghost = {
      id: "ghost-agent-1",
      type: "decision" as const,
      building: ".kiro/steering/decisions.md",
      source: ".kiro/steering/decisions.md:4",
      evidence: "An agent action was blocked.",
      surface: "cli" as const,
      session: "session-agent",
      status: "open" as const,
      actions: ["approve", "exorcise", "bury"] as const,
    };
    await store.save([ghost]);
    const before = await readFile(storePath, "utf8");

    for (const action of ["approve", "exorcise", "bury", "revive"]) {
      const response = await callTool(endpoint, "resolve_ghost", { id: "ghost-agent-1", action, reason: "no" }, AGENT_TOKEN);
      assert.equal(response.status, 403, action);
    }

    assert.equal(await readFile(storePath, "utf8"), before);
    assert.deepEqual(await store.list(), [ghost]);
    assert.deepEqual(toolCalls, []);
  });
});

test("Agent Token gets 403 on record_decision and no decision is stored", async () => {
  await withServer(async ({ endpoint, store, toolCalls }) => {
    const response = await callTool(endpoint, "record_decision", {
      guard: "anything",
      reason: "An agent tried to record its own exception.",
      source: ".kiro/steering/decisions.md:4",
    }, AGENT_TOKEN);

    assert.equal(response.status, 403);
    assert.deepEqual(await store.listDecisions(), []);
    assert.deepEqual(toolCalls, []);
  });
});

test("Agent Token gets 403 when a restricted call hides in a JSON-RPC batch", async () => {
  await withServer(async ({ endpoint, store, toolCalls }) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${AGENT_TOKEN}`,
      },
      body: JSON.stringify([
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_ghosts", arguments: {} } },
        { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "resolve_ghost", arguments: { id: "x", action: "approve" } } },
      ]),
    });

    assert.equal(response.status, 403);
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(toolCalls, []);
  });
});

test("Agent Token can still call list_ghosts, list_decisions, check_approval, and search_context", async () => {
  await withServer(async ({ endpoint }) => {
    const listed = await callTool(endpoint, "list_ghosts", {}, AGENT_TOKEN);
    assert.equal(listed.status, 200);
    assert.match(await responseText(listed), /"ghosts"/);

    const decisions = await callTool(endpoint, "list_decisions", {}, AGENT_TOKEN);
    assert.equal(decisions.status, 200);
    assert.match(await responseText(decisions), /"decisions"/);

    const approval = await callTool(endpoint, "check_approval", {
      toolName: "write_file",
      toolInput: { path: "anything.md" },
      surface: "cli",
      session: "session-agent",
    }, AGENT_TOKEN);
    assert.equal(approval.status, 200);
    assert.match(await responseText(approval), /"matched":false/);

    const context = await callTool(endpoint, "search_context", { query: "missing" }, AGENT_TOKEN);
    assert.equal(context.status, 200);
    assert.match(await responseText(context), /"results"/);
  });
});

test("tools/list shows four tools to the Agent Token and six to the Resolver Token", async () => {
  await withServer(async ({ endpoint }) => {
    const agent = await responseText(await listTools(endpoint, AGENT_TOKEN));
    assert.match(agent, /list_ghosts/);
    assert.match(agent, /list_decisions/);
    assert.match(agent, /check_approval/);
    assert.match(agent, /search_context/);
    assert.doesNotMatch(agent, /resolve_ghost/);
    assert.doesNotMatch(agent, /record_decision/);

    const resolver = await responseText(await listTools(endpoint, TEST_TOKEN));
    for (const name of ["list_ghosts", "list_decisions", "check_approval", "search_context", "resolve_ghost", "record_decision"]) {
      assert.match(resolver, new RegExp(name));
    }
  });
});

test("Resolver Token can resolve a Ghost", async () => {
  await withServer(async ({ endpoint, store }) => {
    await store.save([{
      id: "ghost-resolver-1",
      type: "decision",
      building: ".kiro/steering/decisions.md",
      source: ".kiro/steering/decisions.md:4",
      evidence: "A protected decision was challenged.",
      surface: "cli",
      session: "session-resolver",
      status: "open",
      actions: ["approve", "exorcise", "bury"],
    }]);

    const response = await callTool(endpoint, "resolve_ghost", { id: "ghost-resolver-1", action: "exorcise" });
    assert.equal(response.status, 200);
    const [ghost] = await store.list();
    assert.equal(ghost.status, "exorcised");
  });
});

test("startup needs two different non-empty tokens", () => {
  assert.throws(() => readMcpServerConfig({ HAUNTED_OFFICE_TOKEN: "a-token" }), /HAUNTED_OFFICE_RESOLVER_TOKEN/);
  assert.throws(() => readMcpServerConfig({ HAUNTED_OFFICE_RESOLVER_TOKEN: "a-token" }), /HAUNTED_OFFICE_TOKEN must be set/);
  assert.throws(
    () => readMcpServerConfig({ HAUNTED_OFFICE_TOKEN: "same-token", HAUNTED_OFFICE_RESOLVER_TOKEN: "same-token" }),
    /must be different/,
  );
  const config = readMcpServerConfig({ HAUNTED_OFFICE_TOKEN: "agent-one", HAUNTED_OFFICE_RESOLVER_TOKEN: "resolver-one" });
  assert.equal(config.token, "agent-one");
  assert.equal(config.resolverToken, "resolver-one");
});

test("neither token appears in a 403 response", async () => {
  await withServer(async ({ endpoint }) => {
    const response = await callTool(endpoint, "resolve_ghost", { id: "x", action: "approve" }, AGENT_TOKEN);
    const text = await response.text();
    assert.equal(response.status, 403);
    assert.doesNotMatch(text, new RegExp(AGENT_TOKEN));
    assert.doesNotMatch(text, new RegExp(TEST_TOKEN));
  });
});
