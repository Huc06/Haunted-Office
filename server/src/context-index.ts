import { Dirent } from "node:fs";
import { readdir, readFile, realpath } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";

export type ContextKind = "heading" | "decision" | "requirement" | "task" | "line" | "agent" | "skill" | "docs" | "readme";

export interface ContextEntry {
  file: string;
  line: number;
  text: string;
  kind: ContextKind;
}

export interface ContextResult extends ContextEntry {}

function isInside(root: string, candidate: string) {
  const path = relative(root, candidate);
  return path === "" || (!path.startsWith(`..${sep}`) && path !== "..");
}

function cappedText(text: string, maximum = 200) {
  const trimmed = text.trim();
  return trimmed.length <= maximum ? trimmed : `${trimmed.slice(0, maximum - 1)}…`;
}

function categoryRank(entry: Pick<ContextEntry, "kind">) {
  return ["heading", "decision", "requirement"].includes(entry.kind) ? 1 : 2;
}

function queryWords(query: string) {
  return query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
}

function compareEntries(a: ContextEntry & { rank: number }, b: ContextEntry & { rank: number }) {
  return a.rank - b.rank || a.file.localeCompare(b.file) || a.line - b.line || a.kind.localeCompare(b.kind) || a.text.localeCompare(b.text);
}

/** Pure city-compatible ranking for source citations. */
export function searchContextEntries(entries: ContextEntry[], query: string, limit = 20): ContextResult[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const words = queryWords(query);
  if (!words.length) return [];

  return entries.flatMap((entry) => {
    const text = entry.text.toLocaleLowerCase();
    if (!words.every((word) => text.includes(word))) return [];
    return [{ ...entry, rank: text.includes(normalizedQuery) ? 0 : categoryRank(entry) }];
  }).sort(compareEntries).slice(0, limit).map(({ rank: _rank, ...entry }) => entry);
}

function kindForLine(file: string, line: string): ContextKind | null {
  if (file === "README.md") return line.trim() ? "readme" : null;
  if (file.startsWith("docs/") && file.endsWith(".md")) return line.trim() ? "docs" : null;
  if (/^\.kiro\/specs\/[^/]+\/requirements\.md$/.test(file)) return /^\s*\d+\.\s/.test(line) ? "requirement" : null;
  if (/^\.kiro\/specs\/[^/]+\/tasks\.md$/.test(file)) return /^\s*- \[[ x]\]/.test(line) ? "task" : null;
  if (/^\.kiro\/specs\/[^/]+\/design\.md$/.test(file)) return /^#{1,6}\s+/.test(line) ? "heading" : null;
  if (/^\.kiro\/steering\/[^/]+\.md$/.test(file)) {
    if (/^#{1,6}\s+/.test(line)) return "heading";
    if (file.endsWith("/decisions.md") && /^\s*[^#\s][^|]*\|\s*\S+/.test(line)) return "decision";
    return line.trim() ? "line" : null;
  }
  if (/^\.kiro\/agents\/[^/]+\.json$/.test(file)) return /"(?:name|description)"\s*:/.test(line) ? "agent" : null;
  if (/^\.kiro\/skills\/[^/]+\/SKILL\.md$/.test(file)) return line.trim() && !line.startsWith("#") ? "skill" : null;
  return null;
}

function permittedKiroSource(file: string) {
  return /^\.kiro\/specs\/[^/]+\/(?:requirements|tasks|design)\.md$/.test(file)
    || /^\.kiro\/steering\/[^/]+\.md$/.test(file)
    || /^\.kiro\/agents\/[^/]+\.json$/.test(file)
    || /^\.kiro\/skills\/[^/]+\/SKILL\.md$/.test(file);
}

async function containedText(root: string, candidate: string): Promise<string | null> {
  try {
    const target = await realpath(candidate);
    if (!isInside(root, target)) return null;
    return await readFile(target, "utf8");
  } catch {
    return null;
  }
}

async function containedEntries(root: string, directory: string): Promise<Dirent[]> {
  try {
    const target = await realpath(directory);
    return isInside(root, target) ? await readdir(target, { withFileTypes: true }) : [];
  } catch {
    return [];
  }
}

async function markdownFiles(root: string, directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await containedEntries(root, directory)) {
    const candidate = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await markdownFiles(root, candidate));
    else if (entry.isFile() && entry.name.endsWith(".md")) files.push(candidate);
  }
  return files;
}

/** Reads only explicit context source classes under the resolved repository root. */
export async function readContextIndex(configuredRoot: string): Promise<ContextEntry[]> {
  let root: string;
  try {
    root = await realpath(configuredRoot);
  } catch {
    return [];
  }

  const files = [
    ...await markdownFiles(root, resolve(root, ".kiro")),
    ...await markdownFiles(root, resolve(root, "docs")),
    resolve(root, "README.md"),
  ];
  const entries: ContextEntry[] = [];
  for (const candidate of files) {
    const text = await containedText(root, candidate);
    if (text === null) continue;
    const file = relative(root, candidate).split(sep).join("/");
    if (!(permittedKiroSource(file) || (file.startsWith("docs/") && file.endsWith(".md")) || file === "README.md")) continue;
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      const kind = kindForLine(file, line);
      const capped = cappedText(line);
      if (kind && capped) entries.push({ file, line: index + 1, text: capped, kind });
    }
  }
  return entries.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.kind.localeCompare(b.kind));
}
