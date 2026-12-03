import type { CitySearchResult } from "./city-search";

/** Keeps the watchtower as the fixed first stop and removes repeated source citations. */
export function keeperTourOrder(results: readonly CitySearchResult[]) {
  const seen = new Set<string>();
  return results.filter((result) => {
    const key = `${result.buildingId}\u0000${result.file}:${result.line}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function keeperTourDelays(resultCount: number, reducedMotion: boolean) {
  return Array.from({ length: Math.max(0, resultCount) }, (_, index) => reducedMotion ? 0 : (index + 1) * 850);
}
