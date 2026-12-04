import { NextResponse } from "next/server";
import { loadCityGhosts, resolveAndRefreshCityGhost, safeMcpErrorMessage } from "@/lib/city-ghosts";
import type { GhostAction } from "@/lib/ghost";

export const dynamic = "force-dynamic";

const actions = new Set<GhostAction>(["approve", "exorcise", "bury", "revive"]);

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function hasJsonContentType(request: Request): boolean {
  return request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() === "application/json";
}

/** The host the browser addressed: the first X-Forwarded-Host behind a proxy, otherwise Host. */
function addressedHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return forwarded !== undefined && forwarded.length > 0 ? forwarded : request.headers.get("host");
}

/**
 * Allows browser mutation requests only from the origin serving this route. Next.js can report `localhost`
 * in `request.url` for a city served on 127.0.0.1 or behind a proxy, so the browser's Origin is also compared
 * with the host the browser addressed. Another site cannot pass: its Origin names its own host, and a page
 * cannot send a JSON POST with custom headers to this route without a CORS preflight that this route never allows.
 */
export function isSameOriginRequest(request: Request): boolean {
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  if (source === null) return false;

  try {
    const sourceUrl = new URL(source);
    if (sourceUrl.origin === new URL(request.url).origin) return true;
    const host = addressedHost(request);
    return host !== null && sourceUrl.host === host;
  } catch {
    return false;
  }
}

export async function GET() {
  return noStore(await loadCityGhosts());
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return noStore({ error: "Ghost actions require a same-origin request." }, 403);
  }
  if (!hasJsonContentType(request)) {
    return noStore({ error: "Ghost action requests require application/json." }, 415);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStore({ error: "A Ghost action request must be JSON." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStore({ error: "The Ghost action request is invalid." }, 400);
  }
  const input = body as { id?: unknown; action?: unknown; reason?: unknown };
  if (
    typeof input.id !== "string" || !actions.has(input.action as GhostAction)
    || (input.reason !== undefined && typeof input.reason !== "string")
  ) {
    return noStore({ error: "The Ghost action request is invalid." }, 400);
  }

  if (input.action === "bury" && input.reason?.trim().length === 0) {
    return noStore({ error: "A burial reason is required." }, 400);
  }

  try {
    return noStore(await resolveAndRefreshCityGhost({
      id: input.id,
      action: input.action as GhostAction,
      reason: input.reason,
    }));
  } catch (error) {
    return noStore({ error: safeMcpErrorMessage(error) }, 502);
  }
}
