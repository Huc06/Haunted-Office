import "server-only";

import type { Ghost, GhostAction } from "./ghost";

export class WebMcpClientError extends Error {
  constructor(
    public readonly kind: "configuration" | "unreachable" | "timeout" | "response",
  ) {
    super("The Haunted Office MCP request could not be completed.");
    this.name = "WebMcpClientError";
  }
}

export interface McpEnvironment {
  HAUNTED_OFFICE_MCP_URL?: string;
  HAUNTED_OFFICE_RESOLVER_TOKEN?: string;
}

export interface WebMcpClientOptions {
  environment?: McpEnvironment;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface HauntedOfficeWebMcpClient {
  listGhosts(): Promise<Ghost[]>;
  resolveGhost(input: { id: string; action: GhostAction; reason?: string }): Promise<Ghost>;
}

const DEFAULT_TIMEOUT_MS = 5_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireEnvironmentValue(value: string | undefined): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new WebMcpClientError("configuration");
  }
  return value;
}

function toolResult(result: unknown): Record<string, unknown> {
  if (!isRecord(result) || result.isError === true) throw new WebMcpClientError("response");
  if (isRecord(result.structuredContent)) return result.structuredContent;

  const content = result.content;
  if (Array.isArray(content) && isRecord(content[0]) && typeof content[0].text === "string") {
    try {
      const parsed: unknown = JSON.parse(content[0].text);
      if (isRecord(parsed)) return parsed;
    } catch {
      // A successful MCP result must contain a JSON object.
    }
  }
  throw new WebMcpClientError("response");
}

function isGhost(value: unknown): value is Ghost {
  if (!isRecord(value)) return false;
  return typeof value.id === "string"
    && (value.type === "decision" || value.type === "stale-task")
    && typeof value.building === "string"
    && typeof value.source === "string"
    && typeof value.evidence === "string"
    && (value.surface === "ide" || value.surface === "cli" || value.surface === "web" || value.surface === "crew")
    && typeof value.session === "string"
    && (value.status === "open" || value.status === "approved" || value.status === "exorcised" || value.status === "buried")
    && Array.isArray(value.actions)
    && (value.reason === undefined || typeof value.reason === "string")
    && (value.createdAt === undefined || typeof value.createdAt === "string");
}

/**
 * This module is server-only. It is imported by Server Components and route
 * handlers, never by a Client Component, so credentials remain in Node.
 */
export function createHauntedOfficeWebMcpClient(
  options: WebMcpClientOptions = {},
): HauntedOfficeWebMcpClient {
  const environment = options.environment ?? process.env;
  const endpoint = requireEnvironmentValue(environment.HAUNTED_OFFICE_MCP_URL);
  const token = requireEnvironmentValue(environment.HAUNTED_OFFICE_RESOLVER_TOKEN);
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new WebMcpClientError("configuration");
  }

  const callTool = async (name: string, args: object): Promise<Record<string, unknown>> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new WebMcpClientError("response");

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new WebMcpClientError("response");
      }
      if (!isRecord(payload) || !isRecord(payload.result)) throw new WebMcpClientError("response");
      return toolResult(payload.result);
    } catch (error) {
      if (error instanceof WebMcpClientError) throw error;
      if (controller.signal.aborted) throw new WebMcpClientError("timeout");
      throw new WebMcpClientError("unreachable");
    } finally {
      clearTimeout(timeout);
    }
  };

  return {
    async listGhosts(): Promise<Ghost[]> {
      const result = await callTool("list_ghosts", {});
      if (!Array.isArray(result.ghosts) || !result.ghosts.every(isGhost)) {
        throw new WebMcpClientError("response");
      }
      return result.ghosts;
    },
    async resolveGhost(input): Promise<Ghost> {
      const result = await callTool("resolve_ghost", input);
      if (!isGhost(result.ghost)) throw new WebMcpClientError("response");
      return result.ghost;
    },
  };
}
