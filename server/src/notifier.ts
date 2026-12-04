import { execFile as nativeExecFile } from "node:child_process";

import type { GhostSurface } from "../../web/src/lib/ghost.js";

const NOTIFICATION_TITLE = "Kiro needs your decision";
const DEFAULT_CITY_URL = "http://localhost:3000";
const WEBHOOK_TIMEOUT_MS = 5_000;
const APPLESCRIPT = [
  "on run argv",
  "display notification item 2 of argv with title item 1 of argv sound name \"Glass\"",
  "end run",
].join("\n");

export interface DecisionNotification {
  ghostId: string;
  label: string;
  reason: string;
  source: string;
  surface: GhostSurface;
}

export interface NotifierOptions {
  environment?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  execFile?: typeof nativeExecFile;
  fetchImpl?: typeof fetch;
  log?: (message: string) => void;
}

function cityUrl(environment: NodeJS.ProcessEnv): string {
  return environment.HAUNTED_OFFICE_CITY_URL?.trim() || DEFAULT_CITY_URL;
}

function bodyFor(notification: DecisionNotification, url: string): string {
  return `${notification.label}\n${notification.reason}\n${url}`;
}

function includesMacos(environment: NodeJS.ProcessEnv): boolean {
  return (environment.HAUNTED_OFFICE_NOTIFY ?? "")
    .split(",")
    .some((channel) => channel.trim().toLowerCase() === "macos");
}

function webhookUrl(value: string | undefined): URL | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return url;
    if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) return url;
  } catch {
    // An invalid value is treated exactly like a refused remote HTTP endpoint.
  }
  return undefined;
}

function webhookRequest(notification: DecisionNotification, url: string, format: string): { body: string; headers: Record<string, string> } {
  const text = `${NOTIFICATION_TITLE}\n${bodyFor(notification, url)}`;
  switch (format) {
    case "slack":
      return { body: JSON.stringify({ text }), headers: { "content-type": "application/json" } };
    case "discord":
      return { body: JSON.stringify({ content: text }), headers: { "content-type": "application/json" } };
    case "ntfy":
      return {
        body: text,
        headers: { Title: NOTIFICATION_TITLE, Click: url, "content-type": "text/plain; charset=utf-8" },
      };
    default:
      return {
        body: JSON.stringify({
          event: "decision_ghost_created",
          ghostId: notification.ghostId,
          label: notification.label,
          reason: notification.reason,
          source: notification.source,
          surface: notification.surface,
          cityUrl: url,
        }),
        headers: { "content-type": "application/json" },
      };
  }
}

function notifyMacos(notification: DecisionNotification, url: string, execFile: typeof nativeExecFile): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    execFile("osascript", ["-e", APPLESCRIPT, NOTIFICATION_TITLE, bodyFor(notification, url)], (error) => {
      if (error) reject(error);
      else resolvePromise();
    });
  });
}

async function notifyWebhook(
  notification: DecisionNotification,
  endpoint: URL,
  url: string,
  environment: NodeJS.ProcessEnv,
  fetchImpl: typeof fetch,
): Promise<void> {
  const format = (environment.HAUNTED_OFFICE_NOTIFY_FORMAT ?? "json").trim().toLowerCase();
  const request = webhookRequest(notification, url, format);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: request.headers,
      body: request.body,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("notification webhook failed");
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Schedules owner delivery after a new decision Ghost is committed. It never
 * exposes request content and intentionally cannot delay a guard decision.
 */
export function notifyNewDecisionGhost(notification: DecisionNotification, options: NotifierOptions = {}): void {
  const environment = options.environment ?? process.env;
  const platform = options.platform ?? process.platform;
  const execFile = options.execFile ?? nativeExecFile;
  const fetchImpl = options.fetchImpl ?? fetch;
  const log = options.log ?? ((message: string) => console.error(message));
  const url = cityUrl(environment);
  const endpoint = webhookUrl(environment.HAUNTED_OFFICE_NOTIFY_WEBHOOK);

  void (async () => {
    const deliveries: Promise<void>[] = [];
    if (platform === "darwin" && includesMacos(environment)) deliveries.push(notifyMacos(notification, url, execFile));
    if (endpoint !== undefined) deliveries.push(notifyWebhook(notification, endpoint, url, environment, fetchImpl));
    await Promise.all(deliveries);
  })().catch(() => log("Haunted Office notification delivery failed."));
}

export const notifierInternals = { APPLESCRIPT, DEFAULT_CITY_URL, WEBHOOK_TIMEOUT_MS, webhookRequest, webhookUrl };
