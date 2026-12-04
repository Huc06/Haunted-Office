import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { createHauntedOfficeWebMcpClient } from "../src/lib/mcp-client";
import type { Ghost } from "../src/lib/ghost";

const ghost: Ghost = {
  id: "ghost-1", type: "decision", building: ".kiro/steering/tech.md", source: ".kiro/steering/tech.md:1",
  evidence: "test", surface: "web", session: "test", status: "open", actions: ["approve", "exorcise", "bury"],
  reason: "The owner must decide.", createdAt: "2026-12-04T00:00:00.000Z",
};

function mcpResponse(value: object) {
  return new Response(JSON.stringify({ result: { structuredContent: value, content: [] } }), { status: 200 });
}

test("the MCP wrapper stays server-only and sends list_ghosts with bearer authentication", async () => {
  const source = await readFile(new URL("../src/lib/mcp-client.ts", import.meta.url), "utf8");
  assert.match(source, /import "server-only"/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const client = createHauntedOfficeWebMcpClient({
    environment: { HAUNTED_OFFICE_MCP_URL: "https://mcp.example/mcp", HAUNTED_OFFICE_RESOLVER_TOKEN: "private-test-token" },
    fetchImpl: async (url, init) => { calls.push({ url: String(url), init }); return mcpResponse({ ghosts: [ghost] }); },
  });

  assert.deepEqual(await client.listGhosts(), [ghost]);
  assert.equal(calls[0]?.url, "https://mcp.example/mcp");
  assert.equal(calls[0]?.init?.headers && (calls[0].init.headers as Record<string, string>).authorization, "Bearer private-test-token");
  const body = JSON.parse(String(calls[0]?.init?.body));
  assert.equal(body.params.name, "list_ghosts");
  assert.deepEqual(body.params.arguments, {});
});

test("the MCP wrapper sends every resolve_ghost action", async () => {
  for (const action of ["approve", "exorcise", "bury", "revive"] as const) {
    const calls: RequestInit[] = [];
    const client = createHauntedOfficeWebMcpClient({
      environment: { HAUNTED_OFFICE_MCP_URL: "https://mcp.example/mcp", HAUNTED_OFFICE_RESOLVER_TOKEN: "private-test-token" },
      fetchImpl: async (_url, init) => { calls.push(init ?? {}); return mcpResponse({ ghost }); },
    });
    await client.resolveGhost({ id: ghost.id, action, ...(action === "bury" ? { reason: "documented" } : {}) });
    const body = JSON.parse(String(calls[0]?.body));
    assert.equal(body.params.name, "resolve_ghost");
    assert.equal(body.params.arguments.action, action);
    assert.equal(body.params.arguments.id, ghost.id);
    assert.equal(body.params.arguments.reason, action === "bury" ? "documented" : undefined);
  }
});
