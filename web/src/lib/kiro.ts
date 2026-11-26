// Reads the repo's .kiro/ folder and returns one item per real file or folder.
// Kiro has no API that lists specs, hooks, skills or workflows (see tech.md),
// so the city reads the files directly. Server only: uses the filesystem.
import { promises as fs } from "fs";
import path from "path";
import type { KiroItem, KiroKind, KiroLine } from "./kiroItem";

const EXCERPT_LINES = 6;

/** Repo root: KIRO_REPO_ROOT if set, otherwise the parent of web/. */
export function repoRoot(): string {
  return process.env.KIRO_REPO_ROOT ?? path.resolve(process.cwd(), "..");
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function listDir(dir: string): Promise<{ name: string; isDir: boolean }[]> {
  if (!(await exists(dir))) return [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => !e.name.startsWith("."))
    .map((e) => ({ name: e.name, isDir: e.isDirectory() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Read a text file only if its real path (after following symlinks) is inside the repo.
 * A symlink in .kiro/ must not let the page show files from elsewhere on the machine.
 */
export async function readInsideRepo(file: string, root = repoRoot()): Promise<string | null> {
  try {
    const [realRoot, realFile] = await Promise.all([fs.realpath(root), fs.realpath(file)]);
    if (!realFile.startsWith(realRoot + path.sep)) return null;
    const stat = await fs.stat(realFile);
    if (!stat.isFile()) return null;
    return await fs.readFile(realFile, "utf8");
  } catch {
    return null;
  }
}

/** First non-empty lines of a file, with their real 1-based line numbers. */
async function excerpt(file: string): Promise<KiroLine[]> {
  const text = await readInsideRepo(file);
  if (text === null) return [];
  const out: KiroLine[] = [];
  text.split("\n").forEach((raw, i) => {
    const t = raw.trim();
    if (t && out.length < EXCERPT_LINES) out.push({ line: i + 1, text: t });
  });
  return out;
}

function rel(root: string, p: string): string {
  return path.relative(root, p).split(path.sep).join("/");
}

async function fileItems(root: string, sub: string, kind: KiroKind): Promise<KiroItem[]> {
  const dir = path.join(root, ".kiro", sub);
  const items: KiroItem[] = [];
  for (const e of await listDir(dir)) {
    if (e.isDir) continue;
    const full = path.join(dir, e.name);
    const p = rel(root, full);
    items.push({ id: p, kind, name: e.name, path: p, excerptFile: p, excerpt: await excerpt(full) });
  }
  return items;
}

/** Folder items (specs, skills): one building per folder, excerpt from its main file. */
async function folderItems(
  root: string,
  sub: string,
  kind: KiroKind,
  mainFiles: string[],
): Promise<KiroItem[]> {
  const dir = path.join(root, ".kiro", sub);
  const items: KiroItem[] = [];
  for (const e of await listDir(dir)) {
    if (!e.isDir) continue;
    const full = path.join(dir, e.name);
    const files = (await listDir(full)).filter((f) => !f.isDir).map((f) => f.name);
    const main = mainFiles.find((m) => files.includes(m)) ?? files[0];
    const p = `${rel(root, full)}/`;
    items.push({
      id: p,
      kind,
      name: e.name,
      path: p,
      files,
      excerptFile: main ? `${p}${main}` : undefined,
      excerpt: main ? await excerpt(path.join(full, main)) : [],
    });
  }
  return items;
}

/** One pier per server entry in .kiro/settings/mcp.json. */
async function mcpItems(root: string): Promise<KiroItem[]> {
  const file = path.join(root, ".kiro", "settings", "mcp.json");
  const text = await readInsideRepo(file, root);
  if (text === null) return [];
  let servers: Record<string, unknown> = {};
  try {
    servers = (JSON.parse(text) as { mcpServers?: Record<string, unknown> }).mcpServers ?? {};
  } catch {
    return [];
  }
  const lines = text.split("\n");
  const p = rel(root, file);
  return Object.keys(servers)
    .sort()
    .map((name) => {
      const idx = lines.findIndex((l) => l.includes(`"${name}"`));
      return {
        id: `${p}#${name}`,
        kind: "mcp" as const,
        name,
        path: p,
        excerptFile: p,
        excerpt: idx >= 0 ? [{ line: idx + 1, text: lines[idx].trim() }] : [],
      };
    });
}

export async function scanKiro(root = repoRoot()): Promise<KiroItem[]> {
  const groups = await Promise.all([
    fileItems(root, "steering", "steering"),
    folderItems(root, "specs", "spec", ["tasks.md", "requirements.md", "design.md"]),
    folderItems(root, "skills", "skill", ["SKILL.md"]),
    fileItems(root, "hooks", "hook"),
    mcpItems(root),
    fileItems(root, "agents", "agent"),
    fileItems(root, "workflows", "workflow"),
  ]);
  return groups.flat();
}
