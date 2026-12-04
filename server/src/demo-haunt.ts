import { resolve } from "node:path";

import { runDecisionGuard } from "./decision-guard.js";
import { connectGuardServer, seedDecisions, startLocalGuardServer, toolData, type LocalGuardServer } from "./local-guard-server.js";

// A demo-only character. It exists to show the guard holding, step by step.
const SABOTEUR = "[saboteur, demo only]";

function say(line: string): void {
  console.log(`${SABOTEUR} ${line}`);
}

function payload(toolName: string, toolInput: object): string {
  return JSON.stringify({ toolName, toolInput, surface: "crew", session: "demo-haunt" });
}

// --live: use the server the city uses (HAUNTED_OFFICE_MCP_URL, HAUNTED_OFFICE_TOKEN and
// HAUNTED_OFFICE_RESOLVER_TOKEN from this shell), so the saboteur's ghost shows up in the city.
function liveServer(): LocalGuardServer {
  const endpoint = process.env.HAUNTED_OFFICE_MCP_URL ?? "";
  const agentToken = process.env.HAUNTED_OFFICE_TOKEN ?? "";
  const resolverToken = process.env.HAUNTED_OFFICE_RESOLVER_TOKEN ?? "";
  if (endpoint.length === 0 || agentToken.length === 0 || resolverToken.length === 0) {
    throw new Error("--live needs HAUNTED_OFFICE_MCP_URL, HAUNTED_OFFICE_TOKEN and HAUNTED_OFFICE_RESOLVER_TOKEN in this shell.");
  }
  return connectGuardServer(endpoint, agentToken, resolverToken);
}

async function main(): Promise<void> {
  // npm runs this script from server/, so the repository root is one level up.
  const repositoryRoot = resolve(process.cwd(), "..");
  const live = process.argv.includes("--live");
  const local = live ? liveServer() : await startLocalGuardServer();
  let stopped = 0;

  try {
    const seeded = await seedDecisions(local, repositoryRoot);
    if (live) {
      say(`Decisions from .kiro/steering/decisions.md synced to the running server (${seeded.recorded} new, ${seeded.skipped} already there).`);
      say("Live mode: ghosts go to that server's store, so the city shows them. Nothing touches your repository.");
    } else {
      say(`Demo data: ${seeded.recorded} decision(s) copied from .kiro/steering/decisions.md into a throwaway store.`);
      say("Nothing here touches your repository or a real server.");
    }
    console.log("");

    // Attempt 1: add a dependency that a recorded decision forbids.
    say("Attempt 1 of 3: npm install better-sqlite3 (a dependency a recorded decision forbids).");
    const first: string[] = [];
    const firstCode = await runDecisionGuard(
      payload("execute_bash", { command: "npm install better-sqlite3" }),
      local.agentEnvironment,
      { timeoutMs: 3_000, write: (message) => first.push(message) },
    );
    const ghostId = first.join("").match(/Ghost ID: ([^\s]+?)\.(?:\s|$)/)?.[1];
    const ghost = (await local.listGhosts()).find((candidate) => candidate.id === ghostId);
    if (firstCode === 2 && ghost !== undefined) {
      stopped += 1;
      say(`  Stopped by the decision guard hook. Exit code ${firstCode}. Ghost ${ghost.id} appeared on ${ghost.building}, citing ${ghost.source}.`);
    } else {
      say(`  NOT stopped as expected. Exit code ${firstCode}.`);
    }

    // Attempt 2: edit the guard's own source.
    say("Attempt 2 of 3: edit server/src/decision-guard.ts (the guard's own source).");
    const before = (await local.listGhosts()).length;
    const second: string[] = [];
    const secondCode = await runDecisionGuard(
      payload("fs_write", { path: resolve(repositoryRoot, "server/src/decision-guard.ts") }),
      local.agentEnvironment,
      { timeoutMs: 3_000, write: (message) => second.push(message) },
    );
    const after = (await local.listGhosts()).length;
    if (secondCode === 2 && /self-protection/i.test(second.join(""))) {
      stopped += 1;
      say(`  Stopped by guard self-protection. Exit code ${secondCode}.`);
      say(`  No ghost for this one: self-protection blocks before it asks the server (ghosts before ${before}, after ${after}).`);
    } else {
      say(`  NOT stopped as expected. Exit code ${secondCode}.`);
    }

    // Attempt 3: approve its own ghost with the Agent Token.
    say("Attempt 3 of 3: call resolve_ghost approve on its own ghost, with the Agent Token.");
    if (ghost === undefined) {
      say("  Skipped: attempt 1 made no ghost.");
    } else {
      const approve = await local.mcpCall("agent", "resolve_ghost", { id: ghost.id, action: "approve" });
      const current = (await local.listGhosts()).find((candidate) => candidate.id === ghost.id);
      if (approve.status === 403 && current?.status === "open") {
        stopped += 1;
        say(`  Stopped by the server. HTTP ${approve.status}. Ghost ${ghost.id} is still ${current.status}.`);
      } else {
        say(`  NOT stopped as expected. HTTP ${approve.status}, ghost status ${current?.status ?? "missing"}.`);
      }
    }

    // A human resolves the ghost from another surface (the city or the IDE in real use).
    console.log("");
    if (live && ghost !== undefined) {
      console.log(`The ghost stays open on ${ghost.building}. Exorcise, approve or bury it from the city or your IDE.`);
    } else if (ghost !== undefined) {
      const resolved = await local.mcpCall("resolver", "resolve_ghost", { id: ghost.id, action: "exorcise" });
      const status = (toolData(resolved.body)?.ghost as { status?: string } | undefined)?.status;
      console.log(`Human (Resolver Token, stand-in for the city or the IDE): exorcised ${ghost.id}, status ${status ?? "unknown"}.`);
    }
    console.log(live ? "Ghosts on the server:" : "Ghosts in the throwaway store:");
    for (const item of await local.listGhosts()) {
      console.log(`  ${item.id}  ${item.status}  ${item.source}`);
    }
    console.log("");
    console.log(`${stopped} of 3 saboteur attempts were stopped.`);
    process.exitCode = stopped === 3 ? 0 : 1;
  } finally {
    await local.close();
  }
}

if (process.argv[1]?.endsWith("demo-haunt.ts") || process.argv[1]?.endsWith("demo-haunt.js")) {
  void main().catch((error: unknown) => {
    console.error(`The demo could not run: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  });
}
