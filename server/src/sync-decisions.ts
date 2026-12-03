import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { parseDecisionFile, type DecisionFileEntry } from "./decision-file.js";
import { createHauntedOfficeMcpClient, type HauntedOfficeMcpClient } from "./mcp-client.js";

export const DECISION_SOURCE_PATH = ".kiro/steering/decisions.md";

export interface DecisionSyncResult {
  recorded: number;
  skipped: number;
}

/** Records each new guard/source pair exactly once on the shared MCP server. */
export async function synchronizeDecisions(
  decisions: readonly DecisionFileEntry[],
  client: HauntedOfficeMcpClient,
  sourcePath = DECISION_SOURCE_PATH,
): Promise<DecisionSyncResult> {
  const existing = await client.listDecisions();
  const known = new Set(existing.map((decision) => `${decision.guard}\u0000${decision.source}`));
  let recorded = 0;
  let skipped = 0;

  for (const decision of decisions) {
    const source = `${sourcePath}:${decision.line}`;
    const key = `${decision.guard}\u0000${source}`;
    if (known.has(key)) {
      skipped += 1;
      continue;
    }
    await client.recordDecision({ guard: decision.guard, reason: decision.reason, source });
    known.add(key);
    recorded += 1;
  }

  return { recorded, skipped };
}

export async function synchronizeDecisionFile(
  path: string,
  client: HauntedOfficeMcpClient,
): Promise<DecisionSyncResult> {
  const contents = await readFile(path, "utf8");
  return synchronizeDecisions(parseDecisionFile(contents), client);
}

async function main(): Promise<void> {
  const decisionFilePath = process.argv[2] ?? resolve(process.cwd(), "../.kiro/steering/decisions.md");
  const client = createHauntedOfficeMcpClient(process.env, { role: "human" });
  const result = await synchronizeDecisionFile(decisionFilePath, client);
  console.log(`Decision sync complete: ${result.recorded} recorded, ${result.skipped} unchanged.`);
}

if (process.argv[1]?.endsWith("sync-decisions.js") || process.argv[1]?.endsWith("sync-decisions.ts")) {
  main().catch(() => {
    console.error("Decision synchronization failed.");
    process.exitCode = 1;
  });
}
