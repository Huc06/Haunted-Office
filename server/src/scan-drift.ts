import { resolve } from "node:path";

import { scanDecisionDrift } from "./drift-scanner.js";
import { GhostStore } from "./ghost-store.js";

function storePath(environment: NodeJS.ProcessEnv): string {
  return resolve(environment.HAUNTED_OFFICE_STORE ?? "data/ghosts.json");
}

export async function runDecisionDriftScan(
  repositoryRoot = resolve(process.cwd(), ".."),
  environment: NodeJS.ProcessEnv = process.env,
) {
  return scanDecisionDrift(repositoryRoot, new GhostStore(storePath(environment)));
}

async function main(): Promise<void> {
  const result = await runDecisionDriftScan();
  console.log(
    `Decision drift scan complete: ${result.driftMatches} matches, ${result.created} created, ${result.updated} updated, ${result.exorcised} exorcised, ${result.preservedBuried} buried ghosts retained.`,
  );
}

if (process.argv[1]?.endsWith("scan-drift.js") || process.argv[1]?.endsWith("scan-drift.ts")) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown decision drift scan error.";
    console.error(`Decision drift scan failed: ${message}`);
    process.exitCode = 1;
  });
}
