import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { readContextIndex, searchContextEntries } from "../src/context-index.js";

test("context index reads only permitted .kiro, docs Markdown, and root README sources", async () => {
  const root = await mkdtemp(join(tmpdir(), "haunted-context-"));
  try {
    await mkdir(join(root, ".kiro", "specs", "city"), { recursive: true });
    await mkdir(join(root, "docs", "nested"), { recursive: true });
    await writeFile(join(root, ".kiro", "specs", "city", "requirements.md"), "1. WHEN the lantern is lit, THE city SHALL glow.\nprivate note\n");
    await writeFile(join(root, "docs", "nested", "guide.md"), "# Keeper guide\nThe lantern explains a source.\n");
    await writeFile(join(root, "README.md"), "# Haunted Office\nLantern facts.\n");
    await writeFile(join(root, "outside.md"), "lantern should never appear\n");

    const entries = await readContextIndex(root);
    assert.deepEqual(entries.map((entry) => entry.file), [
      ".kiro/specs/city/requirements.md",
      "docs/nested/guide.md",
      "docs/nested/guide.md",
      "README.md",
      "README.md",
    ]);
    assert.equal(entries.some((entry) => entry.text.includes("private note") || entry.text.includes("outside")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("context search ranks exact phrases before headings and limits matching citations", () => {
  const entries = [
    { file: "docs/a.md", line: 2, text: "Lantern source facts", kind: "docs" as const },
    { file: ".kiro/steering/product.md", line: 1, text: "# Lantern", kind: "heading" as const },
    { file: ".kiro/specs/city/requirements.md", line: 1, text: "1. WHEN lantern source facts match, THE city SHALL cite them.", kind: "requirement" as const },
  ];
  const results = searchContextEntries(entries, "lantern source", 2);
  assert.deepEqual(results.map((entry) => `${entry.file}:${entry.line}`), [
    ".kiro/specs/city/requirements.md:1",
    "docs/a.md:2",
  ]);
  assert.equal(searchContextEntries(entries, "lantern", 1).length, 1);
});
