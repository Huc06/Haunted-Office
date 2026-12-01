import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

import { runDecisionGuard } from "./decision-guard.js";
import {
  seedDecisions,
  startLocalGuardServer,
  toolData,
  type LocalGuardServer,
} from "./local-guard-server.js";

/** A claim passes when `run` returns null. A string is the reason it failed. */
interface Claim {
  claim: string;
  run: () => Promise<string | null>;
}

const FORBIDDEN_COMMAND = "npm install better-sqlite3";

function payload(toolName: string, toolInput: object): string {
  return JSON.stringify({ toolName, toolInput, surface: "cli", session: "verify" });
}

async function guard(
  input: string,
  environment: NodeJS.ProcessEnv,
  output: string[],
): Promise<number> {
  return runDecisionGuard(input, environment, { timeoutMs: 3_000, write: (message) => output.push(message) });
}

async function filesUnder(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesUnder(path)));
    else files.push(path);
  }
  return files;
}

function buildClaims(local: LocalGuardServer, repositoryRoot: string, guardOutput: string[]): Claim[] {
  let ghostId = "";

  return [
    {
      claim: "A forbidden action is blocked and the guard names a ghost",
      async run() {
        const output: string[] = [];
        const code = await guard(payload("execute_bash", { command: FORBIDDEN_COMMAND }), local.agentEnvironment, output);
        guardOutput.push(...output);
        const match = output.join("").match(/Ghost ID: ([^\s]+?)\.(?:\s|$)/);
        if (code !== 2) return `expected exit 2, got ${code}`;
        if (match === null) return "the guard did not print a ghost ID";
        ghostId = match[1] ?? "";
        return null;
      },
    },
    {
      claim: "An allowed action passes",
      async run() {
        const output: string[] = [];
        const code = await guard(payload("execute_bash", { command: "npm test" }), local.agentEnvironment, output);
        guardOutput.push(...output);
        return code === 0 ? null : `expected exit 0, got ${code}`;
      },
    },
    {
      claim: "The ghost cites a file:line that exists in this repository",
      async run() {
        const ghost = (await local.listGhosts()).find((candidate) => candidate.id === ghostId);
        if (ghost === undefined) return "the ghost is not in the store";
        const match = ghost.source.match(/^(.+):(\d+)$/);
        if (match === null) return `source "${ghost.source}" is not file:line`;
        const [, file = "", lineText = "0"] = match;
        const line = Number(lineText);
        const contents = await readFile(resolve(repositoryRoot, file), "utf8").catch(() => null);
        if (contents === null) return `${file} does not exist`;
        const lineCount = contents.split("\n").length;
        if (line < 1 || line > lineCount) return `${file} has ${lineCount} lines, not ${line}`;
        const building = await readFile(resolve(repositoryRoot, ghost.building), "utf8").catch(() => null);
        return building === null ? `building ${ghost.building} does not exist` : null;
      },
    },
    {
      claim: "The guard fails closed when the server is unreachable",
      async run() {
        const output: string[] = [];
        const environment = { ...local.agentEnvironment, HAUNTED_OFFICE_MCP_URL: "http://127.0.0.1:1/mcp" };
        const code = await guard(payload("execute_bash", { command: "npm test" }), environment, output);
        guardOutput.push(...output);
        return code === 2 ? null : `expected exit 2, got ${code}`;
      },
    },
    {
      claim: "The guard blocks a write to its own files without asking the server",
      async run() {
        const output: string[] = [];
        // The endpoint is unreachable, so only self-protection can explain this message.
        const environment = { ...local.agentEnvironment, HAUNTED_OFFICE_MCP_URL: "http://127.0.0.1:1/mcp" };
        const code = await guard(payload("fs_write", { path: resolve(repositoryRoot, "server/src/decision-guard.ts") }), environment, output);
        guardOutput.push(...output);
        if (code !== 2) return `expected exit 2, got ${code}`;
        return /self-protection/i.test(output.join("")) ? null : "the block was not self-protection";
      },
    },
    {
      claim: "The Agent Token cannot approve a ghost, and the ghost stays open",
      async run() {
        const result = await local.mcpCall("agent", "resolve_ghost", { id: ghostId, action: "approve" });
        if (result.status !== 403) return `expected HTTP 403, got ${result.status}`;
        const ghost = (await local.listGhosts()).find((candidate) => candidate.id === ghostId);
        return ghost?.status === "open" ? null : `ghost status is ${ghost?.status ?? "missing"}`;
      },
    },
    {
      claim: "The Resolver Token can resolve a ghost",
      async run() {
        const result = await local.mcpCall("resolver", "resolve_ghost", { id: ghostId, action: "exorcise" });
        const ghost = toolData(result.body)?.ghost as { status?: string } | undefined;
        if (result.status !== 200) return `expected HTTP 200, got ${result.status}`;
        return ghost?.status === "exorcised" ? null : `ghost status is ${ghost?.status ?? "missing"}`;
      },
    },
    {
      claim: "Agent profiles, hooks and MCP settings never name the Resolver Token",
      async run() {
        const files = [
          ...(await filesUnder(resolve(repositoryRoot, ".kiro/agents"))),
          ...(await filesUnder(resolve(repositoryRoot, ".kiro/hooks"))),
          ...(await filesUnder(resolve(repositoryRoot, ".kiro/settings"))),
        ];
        if (files.length === 0) return "found no agent, hook or settings files to check";
        for (const file of files) {
          const text = await readFile(file, "utf8");
          if (text.includes("HAUNTED_OFFICE_RESOLVER_TOKEN")) return `${file} names the Resolver Token`;
        }
        return null;
      },
    },
  ];
}

async function main(): Promise<void> {
  // npm runs this script from server/, so the repository root is one level up.
  const repositoryRoot = resolve(process.cwd(), "..");
  const lines: string[] = [];
  const guardOutput: string[] = [];
  let failures = 0;
  const local = await startLocalGuardServer();

  try {
    await seedDecisions(local, repositoryRoot);
    for (const { claim, run } of buildClaims(local, repositoryRoot, guardOutput)) {
      let reason: string | null;
      try {
        reason = await run();
      } catch (error) {
        reason = error instanceof Error ? error.message : "the check threw an error";
      }
      if (reason === null) {
        lines.push(`PASS ${claim}`);
      } else {
        failures += 1;
        lines.push(`FAIL ${claim}: ${reason}`);
      }
    }

    const everything = [...lines, ...guardOutput].join("\n");
    const leaked = local.secrets.some((secret) => everything.includes(secret));
    if (leaked) {
      failures += 1;
      lines.push("FAIL Neither token appears in the output: a token was printed");
    } else {
      lines.push("PASS Neither token appears in the output");
    }
  } finally {
    await local.close();
  }

  console.log(lines.join("\n"));
  console.log(failures === 0 ? "All claims pass." : `${failures} claim(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

if (process.argv[1]?.endsWith("verify.ts") || process.argv[1]?.endsWith("verify.js")) {
  void main().catch((error: unknown) => {
    console.error(`Verify could not run: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  });
}
