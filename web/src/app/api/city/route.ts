import { NextResponse } from "next/server";
import { discoverCity } from "@/lib/city-reader";
import { loadCityGhosts } from "@/lib/city-ghosts";

export const dynamic = "force-dynamic";

/** Read-only refresh endpoint for derived city items and current Ghost records. */
export async function GET() {
  const ghostData = await loadCityGhosts();
  const city = await discoverCity({ ghosts: ghostData.ghosts });
  return NextResponse.json({ city, ...ghostData }, {
    headers: { "Cache-Control": "no-store" },
  });
}
