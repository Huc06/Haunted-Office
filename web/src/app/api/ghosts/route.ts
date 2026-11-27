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

/** Allows browser mutation requests only from the origin serving this route. */
export function isSameOriginRequest(request: Request): boolean {
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  if (source === null) return false;

  try {
    return new URL(source).origin === new URL(request.url).origin;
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
