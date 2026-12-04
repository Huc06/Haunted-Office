import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import type { Ghost } from "../../web/src/lib/ghost.js";
import { createHauntedOfficeMcpClient } from "./mcp-client.js";
import { createMcpRequestHandler, type McpServerConfig } from "./mcp-server.js";
import { synchronizeDecisionFile } from "./sync-decisions.js";

export interface McpCallResult {
  status: number;
  body: unknown;
}

export interface LocalGuardServer {
  endpoint: string;
  /** Environment for the decision guard: the Agent Token only. */
  agentEnvironment: NodeJS.ProcessEnv;
  /** Environment for a human surface: the Resolver Token only. */
  humanEnvironment: NodeJS.ProcessEnv;
  /** Call one MCP tool with the Agent Token or the Resolver Token. */
  mcpCall(role: "agent" | "resolver", name: string, args: object): Promise<McpCallResult>;
  listGhosts(): Promise<Ghost[]>;
  /** Both tokens, so callers can check that output never contains them. */
  secrets: readonly string[];
  close(): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The structured result of a successful MCP tool call, or null. */
export function toolData(body: unknown): Record<string, unknown> | null {
  if (!isRecord(body) || !isRecord(body.result)) return null;
  const structured = body.result.structuredContent;
  return isRecord(structured) ? structured : null;
}

async function callMcpTool(
  endpoint: string,
  token: string,
  name: string,
  args: object,
): Promise<McpCallResult> {
  const response = await fetch(endpoint, {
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
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

function ghostsFrom(result: McpCallResult): Ghost[] {
  const data = toolData(result.body);
  return data !== null && Array.isArray(data.ghosts) ? (data.ghosts as Ghost[]) : [];
}

/**
 * Connects to a server that is already running, using the tokens in the
 * environment. Used by `demo:haunt --live`. Nothing is started or removed.
 */
export function connectLiveServer(environment: NodeJS.ProcessEnv = process.env): LocalGuardServer {
  const endpoint = environment.HAUNTED_OFFICE_MCP_URL;
  const agentToken = environment.HAUNTED_OFFICE_TOKEN;
  const resolverToken = environment.HAUNTED_OFFICE_RESOLVER_TOKEN;
  if (!endpoint || !agentToken || !resolverToken) {
    throw new Error(
      "--live needs HAUNTED_OFFICE_MCP_URL, HAUNTED_OFFICE_TOKEN and HAUNTED_OFFICE_RESOLVER_TOKEN in the environment.",
    );
  }
  const mcpCall = (role: "agent" | "resolver", name: string, args: object) =>
    callMcpTool(endpoint, role === "agent" ? agentToken : resolverToken, name, args);

  return {
    endpoint,
    agentEnvironment: { HAUNTED_OFFICE_MCP_URL: endpoint, HAUNTED_OFFICE_TOKEN: agentToken },
    humanEnvironment: { HAUNTED_OFFICE_MCP_URL: endpoint, HAUNTED_OFFICE_RESOLVER_TOKEN: resolverToken },
    mcpCall,
    async listGhosts(): Promise<Ghost[]> {
      return ghostsFrom(await mcpCall("agent", "list_ghosts", {}));
    },
    secrets: [agentToken, resolverToken],
    async close(): Promise<void> {
      // The server belongs to the caller. Leave it running.
    },
  };
}

/**
 * Starts the real MCP request handler on 127.0.0.1 with a temporary store and
 * random throwaway tokens. Nothing is written to the repository.
 */
export async function startLocalGuardServer(): Promise<LocalGuardServer> {
  const directory = await mkdtemp(join(tmpdir(), "haunted-office-local-"));
  const agentToken = randomBytes(24).toString("hex");
  const resolverToken = randomBytes(24).toString("hex");
  const config: McpServerConfig = {
    environment: "development",
    token: agentToken,
    resolverToken,
    port: 0,
    storePath: join(directory, "ghosts.json"),
    host: "127.0.0.1",
  };
  const handler = createMcpRequestHandler(config);
  const server: Server = createServer((request, response) => void handler(request, response));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    await rm(directory, { recursive: true, force: true });
    throw new Error("The local guard server did not get a port.");
  }
  const endpoint = `http://127.0.0.1:${address.port}/mcp`;

  const mcpCall = (role: "agent" | "resolver", name: string, args: object): Promise<McpCallResult> =>
    callMcpTool(endpoint, role === "agent" ? agentToken : resolverToken, name, args);

  return {
    endpoint,
    agentEnvironment: { HAUNTED_OFFICE_MCP_URL: endpoint, HAUNTED_OFFICE_TOKEN: agentToken },
    humanEnvironment: { HAUNTED_OFFICE_MCP_URL: endpoint, HAUNTED_OFFICE_RESOLVER_TOKEN: resolverToken },
    mcpCall,
    async listGhosts(): Promise<Ghost[]> {
      return ghostsFrom(await mcpCall("agent", "list_ghosts", {}));
    },
    secrets: [agentToken, resolverToken],
    async close(): Promise<void> {
      server.closeAllConnections();
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
      await rm(directory, { recursive: true, force: true });
    },
  };
}

/** Seeds the server from the repository's real decisions file, as a human would. */
export async function seedDecisions(local: LocalGuardServer, repositoryRoot: string): Promise<{ recorded: number; skipped: number }> {
  const client = createHauntedOfficeMcpClient(local.humanEnvironment, { role: "human" });
  return synchronizeDecisionFile(resolve(repositoryRoot, ".kiro/steering/decisions.md"), client);
}
