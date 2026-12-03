import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { dirname, extname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = join(webRoot, "src");
const forbidden = new Set(["server-only", "node:child_process", "node:fs"]);
const sourceExtensions = [".ts", ".tsx", ".js", ".jsx"];

async function sourceFiles(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(file));
    else if (sourceExtensions.includes(extname(entry.name))) files.push(file);
  }
  return files;
}

async function resolveLocalImport(from: string, specifier: string) {
  const base = specifier.startsWith("@/")
    ? join(sourceRoot, specifier.slice(2))
    : specifier.startsWith(".") ? resolve(dirname(from), specifier) : null;
  if (!base) return null;
  for (const candidate of [base, ...sourceExtensions.map((extension) => `${base}${extension}`), ...sourceExtensions.map((extension) => join(base, `index${extension}`))]) {
    try {
      await readFile(candidate, "utf8");
      return candidate;
    } catch {
      // Try the next extension.
    }
  }
  return null;
}

function imports(text: string) {
  return [...text.matchAll(/^\s*import\s+(type\s+)?(?:[^"']*?from\s+)?["']([^"']+)["'];?/gm)]
    .flatMap((match) => match[1] ? [] : [match[2] ?? ""]);
}

test("client module graphs do not reach server-only or Node filesystem and child-process modules", async () => {
  const files = await sourceFiles(sourceRoot);
  const clients = [] as string[];
  for (const file of files) {
    if ((await readFile(file, "utf8")).match(/^\s*["']use client["'];/m)) clients.push(file);
  }

  const visited = new Set<string>();
  const visit = async (file: string, chain: string[]): Promise<void> => {
    if (visited.has(file)) return;
    visited.add(file);
    const text = await readFile(file, "utf8");
    for (const specifier of imports(text)) {
      assert.equal(forbidden.has(specifier), false, `${relative(webRoot, file)} imports forbidden ${specifier} through ${chain.join(" -> ")}`);
      const local = await resolveLocalImport(file, specifier);
      if (local) await visit(local, [...chain, relative(webRoot, file)]);
    }
  };

  for (const client of clients) await visit(client, []);
});
