import { NextResponse } from "next/server";
import { discoverCity } from "@/lib/city-reader";

export const dynamic = "force-dynamic";

/** Read-only refresh endpoint for the city. It discovers derived .kiro data only. */
export async function GET() {
  return NextResponse.json(await discoverCity(), {
    headers: { "Cache-Control": "no-store" },
  });
}
