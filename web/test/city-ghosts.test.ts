import assert from "node:assert/strict";
import test from "node:test";

import { burialReasonError } from "../src/lib/ghost-data";
import { loadCityGhosts, resolveAndRefreshCityGhost } from "../src/lib/city-ghosts";
import type { Ghost } from "../src/lib/ghost";

const ghost: Ghost = {
  id: "live-ghost", type: "decision", building: ".kiro/steering/tech.md", source: ".kiro/steering/tech.md:1",
  evidence: "test", surface: "web", session: "test", status: "open", actions: ["approve", "exorcise", "bury"],
};

function response(value: object) {
  return new Response(JSON.stringify({ result: { structuredContent: value, content: [] } }), { status: 200 });
}

const configuredEnvironment = { HAUNTED_OFFICE_MCP_URL: "https://mcp.example/mcp", HAUNTED_OFFICE_RESOLVER_TOKEN: "test-token" };

test("city data uses real records when configured, mock records when absent, and a safe unavailable notice", async () => {
  const configured = await loadCityGhosts({ environment: configuredEnvironment, fetchImpl: async () => response({ ghosts: [ghost] }) });
  assert.deepEqual(configured, { ghosts: [ghost], connection: "real" });

  const absent = await loadCityGhosts({ environment: {} });
  assert.equal(absent.connection, "local-preview");
  assert.match(absent.notice ?? "", /not configured/i);
  assert.ok(absent.ghosts.length > 0);
  assert.doesNotMatch(JSON.stringify(absent), /HAUNTED_OFFICE_|test-token|mcp\.example/);

  const unreachable = await loadCityGhosts({ environment: configuredEnvironment, fetchImpl: async () => { throw new TypeError("network down"); } });
  assert.equal(unreachable.connection, "local-preview");
  assert.match(unreachable.notice ?? "", /unreachable/i);
  assert.doesNotMatch(JSON.stringify(unreachable), /HAUNTED_OFFICE_|test-token|mcp\.example/);
});

test("resolving refreshes records after every server action", async () => {
  for (const action of ["approve", "exorcise", "bury", "revive"] as const) {
    const tools: string[] = [];
    const refreshed = { ...ghost, status: action === "bury" ? "buried" : "open" } as Ghost;
    const result = await resolveAndRefreshCityGhost(
      { id: ghost.id, action, ...(action === "bury" ? { reason: "documented" } : {}) },
      {
        environment: configuredEnvironment,
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body));
          tools.push(body.params.name);
          return response(body.params.name === "resolve_ghost" ? { ghost } : { ghosts: [refreshed] });
        },
      },
    );
    assert.deepEqual(tools, ["resolve_ghost", "list_ghosts"]);
    assert.deepEqual(result, { ghosts: [refreshed], connection: "real" });
  }
});

test("burial validation rejects whitespace before any MCP request", () => {
  assert.equal(burialReasonError(""), "A burial reason is required.");
  assert.equal(burialReasonError(" \n\t "), "A burial reason is required.");
  assert.equal(burialReasonError("documented"), undefined);
});
