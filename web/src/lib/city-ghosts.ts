import "server-only";

import mockGhosts from "@/data/ghosts.mock.json";
import type { CityGhostData, GhostActionInput } from "./ghost-data";
import type { Ghost } from "./ghost";
import {
  createHauntedOfficeWebMcpClient,
  type McpEnvironment,
  WebMcpClientError,
} from "./mcp-client";

export interface CityGhostServiceOptions {
  environment?: McpEnvironment;
  fetchImpl?: typeof fetch;
}

function fallbackGhosts(): Ghost[] {
  return structuredClone(mockGhosts) as Ghost[];
}

function unavailableData(kind: WebMcpClientError["kind"]): CityGhostData {
  return {
    ghosts: fallbackGhosts(),
    connection: "local-preview",
    notice: kind === "configuration"
      ? "MCP is not configured. Actions are local preview only."
      : "MCP is unreachable. Actions are local preview only.",
  };
}

export function safeMcpErrorMessage(error: unknown): string {
  if (error instanceof WebMcpClientError && error.kind === "configuration") {
    return "MCP is not configured.";
  }
  return "MCP could not complete this request. Received ghost records were kept.";
}

/** Loads real Ghost records when possible, or fresh in-memory mock records before any are received. */
export async function loadCityGhosts(options: CityGhostServiceOptions = {}): Promise<CityGhostData> {
  try {
    const client = createHauntedOfficeWebMcpClient(options);
    return { ghosts: await client.listGhosts(), connection: "real" };
  } catch (error) {
    if (error instanceof WebMcpClientError) return unavailableData(error.kind);
    return unavailableData("unreachable");
  }
}

/** Resolves through MCP, then lists again so every rendered record is current. */
export async function resolveAndRefreshCityGhost(
  input: GhostActionInput,
  options: CityGhostServiceOptions = {},
): Promise<CityGhostData> {
  const client = createHauntedOfficeWebMcpClient(options);
  await client.resolveGhost(input);
  return { ghosts: await client.listGhosts(), connection: "real" };
}
