import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

// Bundled workflow agents named in the Kiro workflow documentation.
const BUNDLED_AGENTS = new Set([
  "wf-planner",
  "wf-coder",
  "wf-design",
  "wf-design-reviewer",
  "wf-review-aggregator",
  "wf-pr-submitter",
  "wf-pr-responder",
  "wf-auto-researcher",
  "semantic_reviewer",
]);

interface Node {
  type: string;
  id: string;
  agent?: string;
  prompt?: string;
  steps?: Node[];
  branches?: Node[];
}

interface Recipe {
  name: string;
  inputs?: Record<string, string>;
  steps: Node[];
}

const recipeDirectory = resolve(process.cwd(), "../.kiro/workflows");

function walk(nodes: Node[]): Node[] {
  return nodes.flatMap((node) => [node, ...walk(node.steps ?? []), ...walk(node.branches ?? [])]);
}

test("every workflow recipe follows the Kiro authoring rules", async () => {
  const files = (await readdir(recipeDirectory)).filter((name) => name.endsWith(".workflow.json"));
  assert.ok(files.length > 0, "expected at least one recipe");

  for (const file of files) {
    const recipe = JSON.parse(await readFile(resolve(recipeDirectory, file), "utf8")) as Recipe;
    assert.ok(recipe.name && recipe.name.length > 0, `${file}: name`);
    assert.ok(Array.isArray(recipe.steps) && recipe.steps.length > 0, `${file}: steps`);

    const nodes = walk(recipe.steps);
    const ids = nodes.map((node) => node.id);
    assert.equal(new Set(ids).size, ids.length, `${file}: step ids are unique`);
    assert.ok(nodes.filter((node) => node.type === "step").length <= 50, `${file}: at most 50 steps`);

    const declared = new Set(Object.keys(recipe.inputs ?? {}));
    const earlier = new Set<string>();
    for (const [index, node] of recipe.steps.entries()) {
      if (node.type !== "step") continue;
      assert.ok(node.agent !== undefined && BUNDLED_AGENTS.has(node.agent), `${file}: ${node.id} uses a bundled agent`);
      const prompt = node.prompt ?? "";
      if (index === 0) assert.ok(!prompt.includes("{{previous.output}}"), `${file}: first node has no previous output`);

      for (const [, name] of prompt.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)) {
        if (name === "previous.output") continue;
        const stepOutput = name.match(/^(?:steps\.)?([^.]+)\.output$/)?.[1];
        if (stepOutput !== undefined) {
          assert.ok(earlier.has(stepOutput), `${file}: ${node.id} reads ${stepOutput} before it runs`);
          continue;
        }
        if (name.startsWith("artifacts.")) continue;
        assert.ok(declared.has(name), `${file}: ${name} is declared in inputs`);
      }
      earlier.add(node.id);
    }
  }
});

test("the decision-review recipe is read-only and asks for file:line", async () => {
  const recipe = JSON.parse(await readFile(resolve(recipeDirectory, "decision-review.workflow.json"), "utf8")) as Recipe;
  const text = JSON.stringify(recipe);
  assert.match(text, /Do not edit/);
  assert.match(text, /file:line/);
  assert.deepEqual(Object.keys(recipe.inputs ?? {}), ["base"]);
});
