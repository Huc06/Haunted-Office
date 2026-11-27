import { createHauntedOfficeMcpClient, type ApprovalCheck } from "./mcp-client.js";

export interface DecisionGuardOptions {
  timeoutMs?: number;
  write?: (message: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0);
}

function payloadValue(payload: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    if (Object.hasOwn(payload, name)) return payload[name];
  }
  return undefined;
}

/** Supports the documented camelCase names and Kiro's common snake_case envelope. */
export function approvalCheckFromHookPayload(payload: unknown): ApprovalCheck {
  if (!isRecord(payload)) throw new Error("invalid payload");
  const tool = isRecord(payload.tool) ? payload.tool : {};
  const context = isRecord(payload.context) ? payload.context : {};
  const toolName = firstString(
    payloadValue(payload, ["toolName", "tool_name", "name"]),
    payloadValue(tool, ["name", "toolName", "tool_name"]),
  );
  if (toolName === undefined) throw new Error("missing tool name");

  const toolInput = payloadValue(payload, ["toolInput", "tool_input", "input", "arguments"])
    ?? payloadValue(tool, ["input", "toolInput", "tool_input", "arguments"])
    ?? null;
  const submittedSurface = firstString(
    payloadValue(payload, ["surface"]),
    payloadValue(context, ["surface"]),
  )?.toLowerCase();
  const surface = submittedSurface === "cli" || submittedSurface === "web" || submittedSurface === "crew"
    ? submittedSurface
    : "ide";
  const session = firstString(
    payloadValue(payload, ["session", "sessionId", "session_id"]),
    payloadValue(context, ["session", "sessionId", "session_id"]),
  ) ?? "unknown";

  return { toolName, toolInput, surface, session };
}

function redact(message: string, token: string | undefined): string {
  return token === undefined || token.length === 0 ? message : message.split(token).join("[redacted]");
}

function writeMessage(message: string, environment: NodeJS.ProcessEnv, write: (message: string) => void): void {
  write(redact(`${message}\n`, environment.HAUNTED_OFFICE_TOKEN));
}

/** Runs the PreToolUse guard and returns its intended process exit code. */
export async function runDecisionGuard(
  stdin: string,
  environment: NodeJS.ProcessEnv = process.env,
  options: DecisionGuardOptions = {},
): Promise<number> {
  const write = options.write ?? ((message) => process.stderr.write(message));
  let check: ApprovalCheck;
  try {
    check = approvalCheckFromHookPayload(JSON.parse(stdin) as unknown);
  } catch {
    writeMessage("Decision guard blocked: invalid tool payload.", environment, write);
    return 2;
  }

  try {
    const client = createHauntedOfficeMcpClient(environment, { timeoutMs: options.timeoutMs });
    const result = await client.checkApproval(check);
    if (!result.matched) return 0;

    writeMessage(`Decision guard blocked: ${result.reason ?? "A recorded decision applies."} Ghost ID: ${result.ghostId ?? "unavailable"}.`, environment, write);
    return 2;
  } catch {
    if (environment.HAUNTED_OFFICE_GUARD_FAIL_OPEN === "1") {
      writeMessage("Decision guard warning: guard server unreachable; allowing action because HAUNTED_OFFICE_GUARD_FAIL_OPEN=1.", environment, write);
      return 0;
    }
    writeMessage("Decision guard blocked: guard server unreachable.", environment, write);
    return 2;
  }
}

async function readStandardInput(): Promise<string> {
  let input = "";
  for await (const chunk of process.stdin) input += String(chunk);
  return input;
}

async function main(): Promise<void> {
  process.exitCode = await runDecisionGuard(await readStandardInput());
}

if (process.argv[1]?.endsWith("decision-guard.js") || process.argv[1]?.endsWith("decision-guard.ts")) {
  void main();
}
