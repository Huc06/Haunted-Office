import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  defaultHowItWorksOpen,
  initialHowItWorksOpen,
  shouldFoldHowItWorks,
} from "../src/lib/how-it-works";
import { loadConnectData } from "../src/lib/connect-data";

function displayedEnvironmentNames(value: string) {
  return [...value.matchAll(/^export ([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]);
}

test("How Haunted Office works opens above 900px and starts as a pill at 900px or below", () => {
  assert.equal(defaultHowItWorksOpen(901), true);
  assert.equal(defaultHowItWorksOpen(900), false);
  assert.equal(defaultHowItWorksOpen(320), false);
});

test("How Haunted Office works starts from one viewport-independent state before mounting", () => {
  assert.equal(initialHowItWorksOpen(), true);
  assert.equal(initialHowItWorksOpen(), true);
});

test("How Haunted Office works keeps the card open with a wide Inspector, folds on narrow conflicts, and starts folded below 760px", () => {
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: true, dockCollapsed: false, viewportWidth: 1200 }), false);
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: true, dockCollapsed: false, viewportWidth: 1200, viewportHeight: 759 }), true);
  assert.equal(defaultHowItWorksOpen(1200, 759), false);
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: true, dockCollapsed: true, viewportWidth: 901 }), false);
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: true, dockCollapsed: true, viewportWidth: 900 }), true);
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: false, dockCollapsed: false, viewportWidth: 900 }), true);
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: false, dockCollapsed: false, viewportWidth: 901 }), false);
  assert.equal(shouldFoldHowItWorks({ inspectorOpen: false, dockCollapsed: true, viewportWidth: 900 }), false);
});

test("Connect page derives every displayed environment name from MCP and server sources", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "haunted-office-connect-"));
  const token = "real-agent-token-must-not-render";
  const resolverToken = "real-resolver-token-must-not-render";
  const mcpUrl = "https://private.example/mcp";
  const agentUrl = "HAUNTED_OFFICE_AGENT_ENDPOINT_URL";
  const agentToken = "HAUNTED_OFFICE_AGENT_AUTH_TOKEN";
  const serverToken = "HAUNTED_OFFICE_SERVER_TOKEN";
  const serverResolverToken = "HAUNTED_OFFICE_SERVER_RESOLVER_TOKEN";
  const serverStore = "HAUNTED_OFFICE_SERVER_STORE";
  const mcpSource = [
    `const token = environment.${serverToken};`,
    `const resolverToken = environment.${serverResolverToken};`,
    `const store = environment.${serverStore};`,
  ].join("\n");

  try {
    await Promise.all([
      mkdir(path.join(root, "server", "src"), { recursive: true }),
      mkdir(path.join(root, ".kiro", "settings"), { recursive: true }),
      mkdir(path.join(root, ".kiro", "hooks"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(path.join(root, "server", "package.json"), JSON.stringify({ scripts: { build: "tsc", start: "node dist/server.js" } })),
      writeFile(path.join(root, "server", "src", "mcp-server.ts"), mcpSource),
      writeFile(path.join(root, ".kiro", "settings", "mcp.json"), JSON.stringify({
        mcpServers: {
          office: {
            url: `\${${agentUrl}}`,
            headers: { Authorization: `Bearer \${${agentToken}}` },
          },
        },
      })),
      writeFile(path.join(root, ".kiro", "hooks", "decision-guard.json"), JSON.stringify({ token, endpoint: mcpUrl })),
    ]);

    const data = await loadConnectData({
      HAUNTED_OFFICE_TOKEN: token,
      HAUNTED_OFFICE_RESOLVER_TOKEN: resolverToken,
      HAUNTED_OFFICE_MCP_URL: mcpUrl,
    }, root);
    const displayed = JSON.stringify(data);

    assert.doesNotMatch(displayed, new RegExp(token));
    assert.doesNotMatch(displayed, new RegExp(resolverToken));
    assert.doesNotMatch(displayed, new RegExp(mcpUrl.replace(/[./]/g, "\\$&")));
    assert.match(data.mcpConfig, new RegExp(`Bearer \\$\\{${agentToken}\\}`));
    assert.match(data.mcpConfig, new RegExp(`\\$\\{${agentUrl}\\}`));
    assert.match(data.guardConfig, new RegExp(`\\$\\{${agentToken}\\}`));

    for (const name of displayedEnvironmentNames(data.agentEnvironmentCommand)) {
      assert.match(data.mcpConfig, new RegExp(`\\$\\{${name}\\}`));
    }
    for (const name of displayedEnvironmentNames(data.serverCommand)) {
      assert.match(mcpSource, new RegExp(`\\.${name}`));
    }
    assert.deepEqual(data.agentEnvironmentNames, [agentToken, agentUrl].sort());
    assert.match(data.serverCommand, new RegExp(`export ${serverToken}=<your-token>`));
    assert.match(data.serverCommand, new RegExp(`export ${serverResolverToken}=<your-token>`));
    assert.deepEqual(data.serverEnvironmentNames, [serverResolverToken, serverStore, serverToken].sort());
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
