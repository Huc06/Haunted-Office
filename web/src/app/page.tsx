import { promises as fs } from "fs";
import path from "path";
import CityApp from "@/components/CityApp";
import ghostsData from "@/data/ghosts.mock.json";
import type { Ghost, SourceLine } from "@/lib/ghost";
import { repoRoot, scanKiro } from "@/lib/kiro";

// Read .kiro/ on every request so the city matches the files on disk.
export const dynamic = "force-dynamic";

/** Resolve each ghost's `source` (file:line) to the real line in the repo. */
async function resolveSources(ghosts: Ghost[], root: string): Promise<Record<string, SourceLine>> {
  const out: Record<string, SourceLine> = {};
  for (const g of ghosts) {
    const m = /^(.*):(\d+)$/.exec(g.source);
    let text: string | null = null;
    if (m) {
      const file = path.resolve(root, m[1]);
      // Only read inside the repo.
      if (file.startsWith(root + path.sep)) {
        try {
          const lines = (await fs.readFile(file, "utf8")).split("\n");
          text = lines[Number(m[2]) - 1]?.trim() ?? null;
        } catch {
          text = null;
        }
      }
    }
    out[g.id] = { text };
  }
  return out;
}

export default async function Page() {
  const root = repoRoot();
  const ghosts = ghostsData as Ghost[];
  const [items, sources] = await Promise.all([scanKiro(root), resolveSources(ghosts, root)]);
  return <CityApp items={items} initialGhosts={ghosts} sources={sources} />;
}
