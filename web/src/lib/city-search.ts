import type { CitySearchEntry } from "./city";

export interface CitySearchResult extends CitySearchEntry {
  hasGhost: boolean;
  label: string;
  resultKey: string;
}

interface RankedSearchEntry extends CitySearchEntry {
  rank: number;
}

function queryWords(query: string) {
  return query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
}

function categoryRank(entry: CitySearchEntry) {
  return ["heading", "decision", "requirement"].includes(entry.category) ? 1 : 2;
}

function sourceKey(entry: Pick<CitySearchEntry, "file" | "line">) {
  return `${entry.file}:${entry.line}`;
}

/** Gives every rendered result a stable key, even before matching entries are coalesced. */
export function searchResultKey(entry: Pick<CitySearchEntry, "category" | "file" | "line">) {
  return `${entry.category}\u0000${sourceKey(entry)}`;
}

function compareRankedEntries(a: RankedSearchEntry, b: RankedSearchEntry) {
  return a.rank - b.rank
    || a.file.localeCompare(b.file)
    || a.line - b.line
    || a.category.localeCompare(b.category)
    || a.text.localeCompare(b.text);
}

export function searchCity(entries: CitySearchEntry[], query: string): CitySearchResult[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const words = queryWords(query);
  if (!words.length) return [];

  const ghostSources = new Set(
    entries.filter((entry) => entry.category === "ghost").map(sourceKey),
  );
  const matched = entries.flatMap((entry) => {
    const text = entry.text.toLocaleLowerCase();
    if (!words.every((word) => text.includes(word))) return [];
    return [{
      ...entry,
      rank: text.includes(normalizedQuery) ? 0 : categoryRank(entry),
    }];
  });
  const matchesBySource = new Map<string, RankedSearchEntry[]>();
  for (const entry of matched) {
    const key = sourceKey(entry);
    matchesBySource.set(key, [...(matchesBySource.get(key) ?? []), entry]);
  }

  return [...matchesBySource.values()]
    .map((sourceMatches) => {
      const ranked = sourceMatches.sort(compareRankedEntries);
      const entry = ranked.find((match) => match.category !== "ghost") ?? ranked[0];
      return {
        ...entry,
        hasGhost: ghostSources.has(sourceKey(entry)),
        label: entry.file.split("/").at(-1) ?? entry.file,
        resultKey: searchResultKey(entry),
        rank: ranked[0].rank,
      };
    })
    .sort(compareRankedEntries)
    .slice(0, 20)
    .map(({ rank: _rank, ...result }) => result);
}
