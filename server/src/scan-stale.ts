import { resolve } from "node:path";

import { GhostStore } from "./ghost-store.js";
import { scanStaleTasks } from "./stale-task-scanner.js";

function storePath(environment: NodeJS.ProcessEnv): string {
  return resolve(environment.HAUNTED_OFFICE_STORE ?? "data/ghosts.json");
}

export async function runStaleTaskScan(
  repositoryRoot = resolve(process.cwd(), ".."),
  environment: NodeJS.ProcessEnv = process.env,
) {
  return scanStaleTasks(repositoryRoot, new GhostStore(storePath(environment)), { environment });
}

async function main(): Promise<void> {
  const result = await runStaleTaskScan();
  console.log(
    `Stale task scan complete: ${result.created} created, ${result.updated} updated, ${result.exorcised} exorcised, ${result.preservedBuried} buried ghosts retained.`,
  );
}

if (process.argv[1]?.endsWith("scan-stale.js") || process.argv[1]?.endsWith("scan-stale.ts")) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown stale-task scan error.";
    console.error(`Stale task scan failed: ${message}`);
    process.exitCode = 1;
  });
}
