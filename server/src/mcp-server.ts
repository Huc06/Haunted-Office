import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createHttpsServer, type Server as HttpsServer } from "node:https";
import { resolve } from "node:path";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as z from "zod/v4";

import {
  GhostStore,
  GhostStoreError,
  type RecordedDecision,
} from "./ghost-store.js";
import { notifyNewDecisionGhost, type DecisionNotification } from "./notifier.js";
import { readContextIndex, searchContextEntries } from "./context-index.js";

const DEFAULT_PORT = 8787;
const DEFAULT_STORE_PATH = "data/ghosts.json";

export type McpRole = "agent" | "resolver";

/** Tools only the Resolver Token may call. The Agent Token gets 403 on these. */
export const RESOLVER_ONLY_TOOLS: readonly string[] = ["resolve_ghost", "record_decision"];

const MAX_BODY_BYTES = 1_048_576;

export interface McpServerConfig {
  environment: "development" | "production";
  /** Agent Token: list_ghosts, list_decisions, check_approval and search_context only. */
  token: string;
  /** Resolver Token: all six tools. Given only to human surfaces. */
  resolverToken: string;
  port: number;
  storePath: string;
  host: string;
  repoRoot?: string;
  tlsCertPath?: string;
  tlsKeyPath?: string;
}

export interface McpServerOptions {
  onToolInvocation?: (toolName: string) => void;
  /** Test seam for owner notifications; production uses the server-owned notifier. */
  notifyNewDecisionGhost?: (notification: DecisionNotification) => void;
  log?: (message: string) => void;
}

export function readMcpServerConfig(environment: NodeJS.ProcessEnv = process.env): McpServerConfig {
  const token = environment.HAUNTED_OFFICE_TOKEN;
  if (token === undefined || token.trim().length === 0) {
    throw new Error("HAUNTED_OFFICE_TOKEN must be set before the server can start.");
  }
  const resolverToken = environment.HAUNTED_OFFICE_RESOLVER_TOKEN;
  if (resolverToken === undefined || resolverToken.trim().length === 0) {
    throw new Error("HAUNTED_OFFICE_RESOLVER_TOKEN must be set before the server can start.");
  }
  if (resolverToken === token) {
    throw new Error("HAUNTED_OFFICE_TOKEN and HAUNTED_OFFICE_RESOLVER_TOKEN must be different.");
  }

  const port = parsePort(environment.PORT);
  const isProduction = environment.NODE_ENV === "production";
  const tlsCertPath = environment.HAUNTED_OFFICE_TLS_CERT;
  const tlsKeyPath = environment.HAUNTED_OFFICE_TLS_KEY;
  if ((tlsCertPath === undefined) !== (tlsKeyPath === undefined)) {
    throw new Error("HAUNTED_OFFICE_TLS_CERT and HAUNTED_OFFICE_TLS_KEY must be set together.");
  }

  return {
    environment: isProduction ? "production" : "development",
    token,
    resolverToken,
    port,
    storePath: resolve(environment.HAUNTED_OFFICE_STORE ?? DEFAULT_STORE_PATH),
    host: isProduction ? (environment.HAUNTED_OFFICE_HOST ?? "0.0.0.0") : "127.0.0.1",
    repoRoot: environment.HAUNTED_OFFICE_REPO_ROOT
      ? resolve(environment.HAUNTED_OFFICE_REPO_ROOT)
      : resolve(process.cwd(), ".."),
    ...(tlsCertPath === undefined ? {} : { tlsCertPath: resolve(tlsCertPath) }),
    ...(tlsKeyPath === undefined ? {} : { tlsKeyPath: resolve(tlsKeyPath) }),
  };
}

function parsePort(rawPort: string | undefined): number {
  if (rawPort === undefined || rawPort.trim().length === 0) return DEFAULT_PORT;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("PORT must be an integer from 1 through 65535.");
  }
  return port;
}

function tokenMatches(authorization: string | undefined, expectedToken: string): boolean {
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  const suppliedToken = match?.[1] ?? "";
  const expectedDigest = createHash("sha256").update(expectedToken).digest();
  const suppliedDigest = createHash("sha256").update(suppliedToken).digest();
  // Compare both digests every time so the work does not depend on the result.
  const equal = timingSafeEqual(expectedDigest, suppliedDigest);
  return match !== null && match !== undefined && equal;
}

/** Returns the caller's role, or null for a missing or unknown token. */
export function roleForAuthorization(
  authorization: string | undefined,
  config: Pick<McpServerConfig, "token" | "resolverToken">,
): McpRole | null {
  const isResolver = tokenMatches(authorization, config.resolverToken);
  const isAgent = tokenMatches(authorization, config.token);
  if (isResolver) return "resolver";
  if (isAgent) return "agent";
  return null;
}

class BodyTooLargeError extends Error {}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new BodyTooLargeError();
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function calledToolNames(message: unknown): string[] {
  const messages = Array.isArray(message) ? message : [message];
  const names: string[] = [];
  for (const item of messages) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;
    if (record.method !== "tools/call") continue;
    const params = record.params;
    if (typeof params === "object" && params !== null) {
      const name = (params as Record<string, unknown>).name;
      if (typeof name === "string") names.push(name);
    }
  }
  return names;
}

function sendJson(response: ServerResponse, statusCode: number, body: unknown): void {
  response.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function errorResult(error: unknown) {
  if (error instanceof GhostStoreError) {
    return {
      content: [{ type: "text" as const, text: `${error.code.toUpperCase()}: ${error.message}` }],
      isError: true,
    };
  }
  return {
    content: [{ type: "text" as const, text: "STORE: The Ghost Store could not complete this request." }],
    isError: true,
  };
}

function successResult(value: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
    structuredContent: value,
  };
}

function decisionLabel(source: string): string {
  return source.split(/[\\/]/u).at(-1) ?? source;
}

function scheduleDecisionNotification(notification: DecisionNotification, options: McpServerOptions): void {
  try {
    (options.notifyNewDecisionGhost ?? notifyNewDecisionGhost)(notification);
  } catch {
    (options.log ?? ((message: string) => console.error(message)))("Haunted Office notification scheduling failed.");
  }
}

function createToolServer(store: GhostStore, root: string, options: McpServerOptions, role: McpRole): McpServer {
  const server = new McpServer(
    { name: "haunted-office", version: "0.1.0" },
    { maxToolInputElements: 10_000 },
  );
  const toolInvoked = (name: string) => options.onToolInvocation?.(name);

  server.registerTool(
    "list_ghosts",
    {
      description: "List every Ghost from the shared Haunted Office store.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      toolInvoked("list_ghosts");
      try {
        return successResult({ ghosts: await store.list() });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "list_decisions",
    {
      description: "List recorded decisions so the decision synchronizer can avoid duplicates.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      toolInvoked("list_decisions");
      try {
        return successResult({ decisions: await store.listDecisions() });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "search_context",
    {
      description: "Search source-cited Haunted Office context without changing shared state.",
      inputSchema: {
        query: z.string().trim().min(1).max(200),
        limit: z.number().int().min(1).max(20).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, limit }) => {
      toolInvoked("search_context");
      try {
        const results = searchContextEntries(await readContextIndex(root), query, limit ?? 20);
        return successResult({ results });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  if (role === "resolver") {
    server.registerTool(
      "resolve_ghost",
      {
        description: "Approve, exorcise, bury, or revive one shared Ghost.",
        inputSchema: {
          id: z.string().trim().min(1),
          action: z.enum(["approve", "exorcise", "bury", "revive"]),
          reason: z.string().trim().min(1).optional(),
        },
      },
      async ({ id, action, reason }) => {
        toolInvoked("resolve_ghost");
        try {
          if (action === "bury" && reason === undefined) {
            return errorResult(new GhostStoreError("validation", "Burying a Ghost requires a non-empty reason."));
          }
          return successResult({ ghost: await store.transition(id, action, reason) });
        } catch (error) {
          return errorResult(error);
        }
      },
    );

    server.registerTool(
      "record_decision",
      {
        description: "Record a source-cited decision that guards matching tool actions.",
        inputSchema: {
          guard: z.string().trim().min(1),
          reason: z.string().trim().min(1),
          source: z.string(),
        },
      },
      async ({ guard, reason, source }) => {
        toolInvoked("record_decision");
        try {
          const decision: RecordedDecision = {
            id: randomUUID(),
            guard,
            reason,
            source,
            createdAt: new Date().toISOString(),
          };
          return successResult({ decision: await store.recordDecision(decision) });
        } catch (error) {
          return errorResult(error);
        }
      },
    );
  }

  server.registerTool(
    "check_approval",
    {
      description: "Check whether a proposed tool action matches a recorded decision.",
      inputSchema: {
        toolName: z.string().trim().min(1),
        toolInput: z.unknown(),
        surface: z.enum(["ide", "cli", "web", "crew"]),
        session: z.string(),
      },
    },
    async ({ toolName, toolInput, surface, session }) => {
      toolInvoked("check_approval");
      try {
        const result = await store.checkApproval({ toolName, toolInput, surface, session });
        if (result.matched && result.created) {
          scheduleDecisionNotification({
            ghostId: result.ghostId,
            label: decisionLabel(result.source),
            reason: result.reason,
            source: result.source,
            surface,
          }, options);
        }
        return successResult(result);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  return server;
}

export function createMcpRequestHandler(
  config: McpServerConfig,
  options: McpServerOptions = {},
): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const store = new GhostStore(config.storePath, { repositoryRoot: config.repoRoot });

  return async (request, response) => {
    const requestUrl = new URL(request.url ?? "/", "http://localhost");
    if (requestUrl.pathname !== "/mcp") {
      sendJson(response, 404, { error: "Not found." });
      return;
    }

    const authorization = typeof request.headers.authorization === "string"
      ? request.headers.authorization
      : undefined;
    const role = roleForAuthorization(authorization, config);
    if (role === null) {
      response.writeHead(401, { "www-authenticate": "Bearer" });
      response.end();
      return;
    }

    let parsedBody: unknown;
    if (request.method === "POST") {
      try {
        parsedBody = await readJsonBody(request);
      } catch (error) {
        const tooLarge = error instanceof BodyTooLargeError;
        sendJson(response, tooLarge ? 413 : 400, {
          jsonrpc: "2.0",
          error: { code: -32700, message: tooLarge ? "Request too large" : "Parse error" },
          id: null,
        });
        return;
      }
      if (role === "agent" && calledToolNames(parsedBody).some((name) => RESOLVER_ONLY_TOOLS.includes(name))) {
        sendJson(response, 403, {
          jsonrpc: "2.0",
          error: { code: -32001, message: "Forbidden: this token cannot call that tool." },
          id: null,
        });
        return;
      }
    }

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    const server = createToolServer(store, config.repoRoot ?? resolve(process.cwd(), ".."), options, role);
    try {
      await server.connect(transport);
      await transport.handleRequest(request, response, parsedBody);
    } catch {
      if (!response.headersSent) {
        sendJson(response, 500, {
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    } finally {
      await transport.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  };
}

export function createMcpHttpServer(config: McpServerConfig, options: McpServerOptions = {}): Server {
  return createHttpServer((request, response) => {
    void createMcpRequestHandler(config, options)(request, response);
  });
}

export async function startMcpServer(config: McpServerConfig): Promise<Server | HttpsServer> {
  const requestHandler = createMcpRequestHandler(config);
  const server = config.environment === "production" && config.tlsCertPath !== undefined && config.tlsKeyPath !== undefined
    ? createHttpsServer(
      {
        cert: await readFile(config.tlsCertPath),
        key: await readFile(config.tlsKeyPath),
      },
      (request, response) => void requestHandler(request, response),
    )
    : createHttpServer((request, response) => void requestHandler(request, response));

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(config.port, config.host, () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });
  return server;
}

async function main(): Promise<void> {
  const config = readMcpServerConfig();
  await startMcpServer(config);
  const protocol = config.environment === "production" && config.tlsCertPath !== undefined ? "https" : "http";
  console.log(`Haunted Office MCP server listening on ${protocol}://${config.host}:${config.port}/mcp`);
}

// tsx runs the .ts file (npm run dev); node runs the built .js file (npm start).
if (process.argv[1]?.endsWith("mcp-server.js") || process.argv[1]?.endsWith("mcp-server.ts")) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown startup error.";
    console.error(`Haunted Office MCP server failed to start: ${message}`);
    process.exitCode = 1;
  });
}
