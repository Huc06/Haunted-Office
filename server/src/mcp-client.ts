import type { RecordedDecision } from "./ghost-store.js";

export interface ApprovalCheck {
  toolName: string;
  toolInput: unknown;
  surface: "ide" | "cli" | "web" | "crew";
  session: string;
}

export interface ApprovalCheckResult {
  matched: boolean;
  reason?: string;
  source?: string;
  ghostId?: string;
}

export interface HauntedOfficeMcpClient {
  listDecisions(): Promise<RecordedDecision[]>;
  recordDecision(input: Pick<RecordedDecision, "guard" | "reason" | "source">): Promise<RecordedDecision>;
  checkApproval(input: ApprovalCheck): Promise<ApprovalCheckResult>;
}

export class McpClientError extends Error {
  constructor(
    public readonly kind: "configuration" | "unreachable" | "timeout" | "response",
  ) {
    super("The Haunted Office MCP request could not be completed.");
    this.name = "McpClientError";
  }
}

export interface McpClientOptions {
  timeoutMs?: number;
  /**
   * `agent` sends HAUNTED_OFFICE_TOKEN and can only call the read and check tools.
   * `human` sends HAUNTED_OFFICE_RESOLVER_TOKEN and can also record decisions.
   * Default is `agent`, so a caller must ask for the Resolver Token on purpose.
   */
  role?: "agent" | "human";
}

const DEFAULT_TIMEOUT_MS = 5_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resultContent(result: unknown): Record<string, unknown> {
  if (!isRecord(result) || result.isError === true) {
    throw new McpClientError("response");
  }
  if (isRecord(result.structuredContent)) return result.structuredContent;

  const content = result.content;
  if (Array.isArray(content) && isRecord(content[0]) && typeof content[0].text === "string") {
    try {
      const parsed: unknown = JSON.parse(content[0].text);
      if (isRecord(parsed)) return parsed;
    } catch {
      // The response is not a valid successful MCP tool result.
    }
  }
  throw new McpClientError("response");
}

function requireString(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new McpClientError("configuration");
  }
  return value;
}

export function createHauntedOfficeMcpClient(
  environment: NodeJS.ProcessEnv = process.env,
  options: McpClientOptions = {},
): HauntedOfficeMcpClient {
  const endpoint = requireString(environment.HAUNTED_OFFICE_MCP_URL);
  const role = options.role ?? "agent";
  const token = requireString(
    role === "human" ? environment.HAUNTED_OFFICE_RESOLVER_TOKEN : environment.HAUNTED_OFFICE_TOKEN,
  );
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new McpClientError("configuration");
  }

  const callTool = async (name: string, args: object): Promise<Record<string, unknown>> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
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
        signal: controller.signal,
      });
      if (!response.ok) throw new McpClientError("response");

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new McpClientError("response");
      }
      if (!isRecord(payload) || !isRecord(payload.result)) {
        throw new McpClientError("response");
      }
      return resultContent(payload.result);
    } catch (error) {
      if (error instanceof McpClientError) throw error;
      if (controller.signal.aborted) throw new McpClientError("timeout");
      throw new McpClientError("unreachable");
    } finally {
      clearTimeout(timeout);
    }
  };

  return {
    async listDecisions(): Promise<RecordedDecision[]> {
      const result = await callTool("list_decisions", {});
      if (!Array.isArray(result.decisions)) throw new McpClientError("response");
      return result.decisions as RecordedDecision[];
    },
    async recordDecision(input): Promise<RecordedDecision> {
      // The agent role has no right to record decisions. Fail here, before any request.
      if (role !== "human") throw new McpClientError("configuration");
      const result = await callTool("record_decision", input);
      if (!isRecord(result.decision)) throw new McpClientError("response");
      return result.decision as unknown as RecordedDecision;
    },
    async checkApproval(input): Promise<ApprovalCheckResult> {
      const result = await callTool("check_approval", input);
      if (typeof result.matched !== "boolean") throw new McpClientError("response");
      if (result.reason !== undefined && typeof result.reason !== "string") throw new McpClientError("response");
      if (result.source !== undefined && typeof result.source !== "string") throw new McpClientError("response");
      if (result.ghostId !== undefined && typeof result.ghostId !== "string") throw new McpClientError("response");
      return result as unknown as ApprovalCheckResult;
    },
  };
}
