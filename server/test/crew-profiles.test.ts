import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import fc from "fast-check";

type Rule = {
  capability: string;
  match?: string[];
  effect: "allow" | "deny" | "ask";
};

type Profile = {
  name: string;
  description: string;
  prompt: string;
  tools: string[];
  resources: string[];
  hooks: Array<{
    name: string;
    trigger: string;
    matcher: string;
    action: { type: string; command: string };
  }>;
  mcpServers: Record<string, { url: string; headers: Record<string, string> }>;
  permissions: { rules: Rule[] };
  allowedTools?: unknown;
};

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const names = ["chief", "scout", "builder", "keeper"] as const;
const sharedResources = [
  "file://.kiro/steering/product.md",
  "file://.kiro/steering/tech.md",
  "file://.kiro/steering/decisions.md",
];
const guard = {
  name: "guard-decisions",
  trigger: "PreToolUse",
  matcher: ".*",
  action: { type: "command", command: "npm --prefix server run decision-guard" },
};
const skillNames = ["explain-ghost", "write-spec-task"] as const;
const expectedSkillResources: Record<typeof names[number], string[]> = {
  chief: ["skill://.kiro/skills/write-spec-task/SKILL.md"],
  scout: [],
  builder: [],
  keeper: ["skill://.kiro/skills/explain-ghost/SKILL.md"],
};

function skillResources(profile: Profile) {
  return profile.resources.filter((resource) => resource.startsWith("skill://"));
}

async function readProfile(name: typeof names[number]): Promise<Profile> {
  const path = join(root, ".kiro", "agents", `${name}.json`);
  return JSON.parse(await readFile(path, "utf8")) as Profile;
}

async function readSkill(name: typeof skillNames[number]) {
  return readFile(join(root, ".kiro", "skills", name, "SKILL.md"), "utf8");
}

function skillFrontMatter(text: string) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/u.exec(text);
  assert.ok(match, "skill must begin with YAML front matter");
  const fields = Object.fromEntries(match[1].split(/\r?\n/u).flatMap((line) => {
    const field = /^(name|description):\s*(.*?)\s*$/u.exec(line);
    return field ? [[field[1], field[2]]] : [];
  }));
  return fields as { name?: string; description?: string };
}

function allows(rules: Rule[], capability: string, match: string) {
  return rules.some((rule) => rule.capability === capability
    && rule.effect === "allow" && rule.match?.includes(match));
}

function deniesWrites(profile: Profile) {
  return !profile.tools.includes("write")
    && profile.permissions.rules.some((rule) => rule.capability === "fs_write" && rule.effect === "deny");
}

test("Crew profiles use current V3 fields, lower-case names, manual steering, and universal guards", async () => {
  for (const name of names) {
    const profile = await readProfile(name);
    assert.equal(profile.name, name);
    assert.equal(typeof profile.description, "string");
    assert.ok(profile.description.length > 0);
    assert.equal(typeof profile.prompt, "string");
    assert.ok(profile.prompt.length > 0);
    assert.ok(Array.isArray(profile.tools));
    assert.ok(Array.isArray(profile.resources));
    assert.ok(Array.isArray(profile.hooks));
    assert.ok(Array.isArray(profile.permissions.rules));
    assert.equal("allowedTools" in profile, false);
    assert.ok(profile.resources.includes(`file://.kiro/steering/crew-${name}.md`));
    for (const resource of sharedResources) assert.ok(profile.resources.includes(resource));
    assert.deepEqual(profile.hooks, [guard]);
  }
});

test("Crew steering files manually opt in", async () => {
  for (const name of names) {
    const text = await readFile(join(root, ".kiro", "steering", `crew-${name}.md`), "utf8");
    assert.match(text, /^---\ninclusion: manual\n---\n/u);
  }
});

test("Crew skills use valid front matter and load only in their assigned profiles", async () => {
  for (const name of skillNames) {
    const frontMatter = skillFrontMatter(await readSkill(name));
    assert.equal(frontMatter.name, name);
    assert.ok(frontMatter.description?.trim().length, "skill description must be non-empty");
  }

  for (const name of names) {
    assert.deepEqual(skillResources(await readProfile(name)), expectedSkillResources[name]);
  }
});

test("Crew profiles use only environment placeholders for the haunted-office MCP service", async () => {
  for (const name of names) {
    const profile = await readProfile(name);
    assert.deepEqual(profile.mcpServers, {
      "haunted-office": {
        url: "${HAUNTED_OFFICE_MCP_URL}",
        headers: { Authorization: "Bearer ${HAUNTED_OFFICE_TOKEN}" },
      },
    });

    const text = JSON.stringify(profile);
    assert.doesNotMatch(text, /Bearer\s+(?!\$\{HAUNTED_OFFICE_TOKEN\})[^\s"}]+/u);
    assert.doesNotMatch(text, /(?:api[_-]?key|password|secret)\s*[:=]\s*["']?(?!\$\{)[^\s"'}]+/iu);
  }
});

test("Crew profiles keep role-specific tools and permissions least-privileged", async () => {
  const profiles = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readProfile(name)]))) as Record<typeof names[number], Profile>;

  assert.deepEqual(profiles.chief.tools, ["read"]);
  assert.equal(deniesWrites(profiles.chief), true);

  assert.deepEqual(profiles.scout.tools, ["read", "shell"]);
  assert.equal(deniesWrites(profiles.scout), true);
  assert.equal(allows(profiles.scout.permissions.rules, "shell", "npm --prefix server run scan-stale"), true);

  assert.deepEqual(profiles.builder.tools, ["read", "write", "shell"]);
  const builderRules = profiles.builder.permissions.rules;
  for (const path of ["server/src/**", "server/test/**", "web/src/**", "web/test/**", ".kiro/specs/**/tasks.md"]) {
    assert.equal(allows(builderRules, "fs_write", path), true, path);
  }
  for (const command of ["npm --prefix server test", "npm --prefix server run build", "npm --prefix web test", "npm --prefix web run build"]) {
    assert.equal(allows(builderRules, "shell", command), true, command);
  }
  // Builder must not be able to rewrite npm scripts or guard sources, then run them.
  const writeAllows = builderRules.filter((rule) => rule.capability === "fs_write" && rule.effect === "allow").flatMap((rule) => rule.match ?? []);
  for (const broad of ["**", "server/**", "web/**"]) assert.equal(writeAllows.includes(broad), false, broad);
  const shellAllows = builderRules.filter((rule) => rule.capability === "shell" && rule.effect === "allow").flatMap((rule) => rule.match ?? []);
  assert.equal(shellAllows.some((command) => command.includes("*")), false);
  const writeDenies = builderRules.filter((rule) => rule.capability === "fs_write" && rule.effect === "deny").flatMap((rule) => rule.match ?? []);
  for (const path of ["server/src/decision-guard.*", "server/src/decision-guard/**", "server/src/mcp-client.*", "server/src/mcp-client/**", "server/src/ghost-store.*", "server/src/ghost-store/**", "**/package.json", "**/package-lock.json", ".kiro/hooks/**", ".kiro/agents/**"]) {
    assert.equal(writeDenies.includes(path), true, path);
  }

  assert.deepEqual(profiles.keeper.tools, ["read", "@haunted-office/list_ghosts", "@haunted-office/search_context"]);
  assert.equal(deniesWrites(profiles.keeper), true);
  for (const tool of ["haunted-office/list_ghosts", "haunted-office/search_context"]) assert.equal(allows(profiles.keeper.permissions.rules, "mcp", tool), true);
  assert.equal(profiles.keeper.permissions.rules.some((rule) => rule.capability === "mcp" && rule.match?.some((match) => !["haunted-office/list_ghosts", "haunted-office/search_context"].includes(match))), false);
});

test("property: every profile input retains its exact name, resources, guard, and secret-free MCP shape", async () => {
  const profiles = await Promise.all(names.map(readProfile));
  await fc.assert(
    fc.property(fc.constantFrom(...profiles), (profile) => {
      assert.ok(names.includes(profile.name as typeof names[number]));
      assert.ok(profile.resources.includes(`file://.kiro/steering/crew-${profile.name}.md`));
      assert.deepEqual(profile.hooks, [guard]);
      assert.equal(profile.mcpServers["haunted-office"]?.url, "${HAUNTED_OFFICE_MCP_URL}");
      assert.equal(profile.mcpServers["haunted-office"]?.headers.Authorization, "Bearer ${HAUNTED_OFFICE_TOKEN}");
      assert.deepEqual(skillResources(profile), expectedSkillResources[profile.name as typeof names[number]]);
      assert.equal("allowedTools" in profile, false);
    }),
    { numRuns: 40 },
  );
});
