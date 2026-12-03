import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";
import { readLastTouchedFact, readRepositoryGitState } from "./building-age";
import { readCityTimeline } from "./city-timeline";
import { readCityTrace } from "./city-traceability";
import type { Ghost } from "./ghost";
import { ghostLabel } from "./ghost-label";
import type {
  BuildingKind,
  CityBuilding,
  CityData,
  CityRelation,
  CitySearchCategory,
  CitySearchEntry,
  CrewMember,
  DistrictId,
} from "./city";

const KIRO_DIRECTORY = ".kiro";
const DECISIONS_PATH = ".kiro/steering/decisions.md";
const MAX_SPEC_TASK_FLOORS = 12;

function isInside(root: string, candidate: string) {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== "..");
}

async function safeRealPath(root: string, candidate: string): Promise<string | null> {
  try {
    const resolved = await fs.realpath(candidate);
    return isInside(root, resolved) ? resolved : null;
  } catch {
    return null;
  }
}

async function safeDirectoryEntries(root: string, candidate: string) {
  const realDirectory = await safeRealPath(root, candidate);
  if (!realDirectory) return [];
  return fs.readdir(/* turbopackIgnore: true */ realDirectory, { withFileTypes: true });
}

async function markdownFiles(root: string, directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await safeDirectoryEntries(root, directory)) {
    const candidate = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await markdownFiles(root, candidate));
    else if (entry.isFile() && entry.name.endsWith(".md") && await safeRealPath(root, candidate)) files.push(candidate);
  }
  return files;
}

async function safeFileText(root: string, candidate: string) {
  const realFile = await safeRealPath(root, candidate);
  if (!realFile) return null;
  return fs.readFile(/* turbopackIgnore: true */ realFile, "utf8");
}

function fileBuilding(
  relativePath: string,
  label: string,
  district: DistrictId,
  kind: BuildingKind,
  content?: CityBuilding["content"],
): CityBuilding {
  return { id: relativePath, path: relativePath, label, district, kind, ...(content ? { content } : {}) };
}

function safeJson(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function specContent(tasksPath: string, text: string | null): Extract<NonNullable<CityBuilding["content"]>, { type: "spec" }> {
  const tasks = (text ?? "").split(/\r?\n/).flatMap((line) => {
    const match = /^- \[([ x])\](\*)?\s+\S/.exec(line);
    if (!match || (match[2] && match[1] !== " ")) return [];
    return [{ done: match[1] === "x", optional: Boolean(match[2]) }];
  });

  return {
    type: "spec",
    tasksPath,
    taskCount: tasks.length,
    completedTaskCount: tasks.filter((task) => task.done).length,
    floorCount: Math.max(1, Math.min(MAX_SPEC_TASK_FLOORS, tasks.length)),
    floors: tasks.slice(0, MAX_SPEC_TASK_FLOORS),
    overflowTaskCount: Math.max(0, tasks.length - MAX_SPEC_TASK_FLOORS),
  };
}

function steeringContent(pathname: string, text: string): Extract<NonNullable<CityBuilding["content"]>, { type: "steering" }> {
  const nonEmptyLineCount = text.split(/\r?\n/).filter((line) => line.trim()).length;
  const decisionCount = pathname === DECISIONS_PATH
    ? text.split(/\r?\n/).filter((line) => /^\s*[^#\s|][^|]*\|\s*\S/.test(line)).length
    : 0;

  return {
    type: "steering",
    nonEmptyLineCount,
    height: Number(Math.min(5.4, Math.max(2.2, 1.8 + nonEmptyLineCount * 0.28)).toFixed(2)),
    decisionCount,
  };
}

function agentContent(definition: Record<string, unknown> | null): Extract<NonNullable<CityBuilding["content"]>, { type: "agent" }> {
  const resources = definition?.resources;
  return {
    type: "agent",
    resourceCount: Array.isArray(resources) ? resources.filter((resource) => typeof resource === "string").length : 0,
  };
}

function skillContent(text: string): Extract<NonNullable<CityBuilding["content"]>, { type: "skill" }> {
  return {
    type: "skill",
    shelfCount: text.split(/\r?\n/).filter((line) => /^##\s+\S/.test(line)).length,
  };
}

function configuredServers(config: Record<string, unknown>) {
  const possibleCollections = [config.mcpServers, config.servers];
  for (const collection of possibleCollections) {
    if (collection && typeof collection === "object" && !Array.isArray(collection)) {
      return Object.keys(collection as Record<string, unknown>).sort();
    }
  }
  return [];
}

function hookEntries(config: Record<string, unknown>) {
  const hooks = config.hooks;
  if (Array.isArray(hooks)) return hooks.map((entry, index) => ({ id: String(index + 1), entry }));
  if (hooks && typeof hooks === "object") {
    return Object.entries(hooks as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, entry]) => ({ id, entry }));
  }
  return [];
}

function commandRunsDecisionGuard(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const action = (value as Record<string, unknown>).action;
  if (!action || typeof action !== "object") return false;
  const command = (action as Record<string, unknown>).command;
  return typeof command === "string" && /(?:^|\s)decision-guard(?:\s|$)/.test(command);
}

async function discoverCrew(root: string, agentsPath: string): Promise<CrewMember[]> {
  const entries = await safeDirectoryEntries(root, agentsPath);
  const crewNames = new Set(["chief", "scout", "builder", "keeper"]);
  const crew: CrewMember[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const stem = path.parse(entry.name).name.toLowerCase();
    if (!crewNames.has(stem)) continue;
    const candidate = path.join(agentsPath, entry.name);
    if (!(await safeRealPath(root, candidate))) continue;
    const id = `${stem[0]?.toUpperCase()}${stem.slice(1)}` as CrewMember["id"];
    crew.push({ id, path: `${KIRO_DIRECTORY}/agents/${entry.name}` });
  }

  return crew.sort((a, b) => a.id.localeCompare(b.id));
}

function targetBuilding(buildings: CityBuilding[], referencedPath: string) {
  return buildings.find(
    (building) => referencedPath === building.path || referencedPath.startsWith(`${building.path}/`),
  );
}

async function resourceBuildingId(
  root: string,
  resource: string,
  buildings: CityBuilding[],
): Promise<string | null> {
  const match = /^(file|skill):\/\/(.+)$/.exec(resource);
  if (!match) return null;

  let referencedPath: string;
  try {
    referencedPath = decodeURIComponent(match[2]);
  } catch {
    return null;
  }
  if (path.isAbsolute(referencedPath)) return null;

  const resolved = await safeRealPath(root, path.resolve(root, referencedPath));
  if (!resolved) return null;
  const relative = path.relative(root, resolved).split(path.sep).join("/");
  const building = targetBuilding(buildings, relative);
  if (!building || !["steering", "skill"].includes(building.kind)) return null;
  return building.id;
}

async function deriveRelations({
  root,
  buildings,
  agentDefinitions,
  hookDefinitions,
  ghosts,
}: {
  root: string;
  buildings: CityBuilding[];
  agentDefinitions: Map<string, Record<string, unknown>>;
  hookDefinitions: Map<string, unknown>;
  ghosts: Ghost[];
}): Promise<CityRelation[]> {
  const relations: CityRelation[] = [];
  const known = new Set<string>();
  const add = (from: string, to: string, kind: CityRelation["kind"]) => {
    const key = `${from}\u0000${to}\u0000${kind}`;
    if (known.has(key)) return;
    known.add(key);
    relations.push({ from, to, kind });
  };

  for (const [agentId, definition] of agentDefinitions) {
    const resources = definition.resources;
    if (Array.isArray(resources)) {
      for (const resource of resources) {
        if (typeof resource !== "string") continue;
        const target = await resourceBuildingId(root, resource, buildings);
        if (target) add(agentId, target, "Loads");
      }
    }

    const mcpServers = definition.mcpServers;
    if (mcpServers && typeof mcpServers === "object" && !Array.isArray(mcpServers)) {
      for (const serverName of Object.keys(mcpServers as Record<string, unknown>)) {
        const pier = buildings.find(
          (building) => building.kind === "mcp" && building.id === `.kiro/settings/mcp.json#${serverName}`,
        );
        if (pier) add(agentId, pier.id, "Uses MCP");
      }
    }
  }

  const decisions = buildings.find((building) => building.path === DECISIONS_PATH);
  if (decisions) {
    for (const [hookId, definition] of hookDefinitions) {
      if (commandRunsDecisionGuard(definition)) add(hookId, decisions.id, "Guards");
    }
  }

  for (const ghost of ghosts) {
    const separator = ghost.source.lastIndexOf(":");
    const sourcePath = separator > 0 ? ghost.source.slice(0, separator) : "";
    if (!sourcePath.startsWith(`${KIRO_DIRECTORY}/`)) continue;
    const sourceBuilding = targetBuilding(buildings, sourcePath);
    if (sourceBuilding) add(`ghost:${ghost.id}`, sourceBuilding.id, "Cited by");
  }

  return relations.sort((a, b) => `${a.from}:${a.to}:${a.kind}`.localeCompare(`${b.from}:${b.to}:${b.kind}`));
}

function cappedText(text: string) {
  const trimmed = text.trim();
  return trimmed.length <= 160 ? trimmed : `${trimmed.slice(0, 159)}…`;
}

function indexedLines(
  buildingId: string,
  file: string,
  content: string,
  categoryForLine: (line: string) => CitySearchCategory | null,
): CitySearchEntry[] {
  return content.split(/\r?\n/).flatMap((line, index) => {
    const category = categoryForLine(line);
    const text = cappedText(line);
    return category && text && !text.includes("server-only") ? [{ buildingId, file, line: index + 1, text, category }] : [];
  });
}

function specEntries(building: CityBuilding, contents: Map<string, string>): CitySearchEntry[] {
  const base = building.path;
  const entries: CitySearchEntry[] = [];
  const requirements = contents.get(`${base}/requirements.md`);
  if (requirements) entries.push(...indexedLines(building.id, `${base}/requirements.md`, requirements, (line) => /^\s*\d+\.\s/.test(line) ? "requirement" : null));
  const tasks = contents.get(`${base}/tasks.md`);
  if (tasks) entries.push(...indexedLines(building.id, `${base}/tasks.md`, tasks, (line) => /^\s*- \[[ x]\]/.test(line) ? "task" : null));
  const design = contents.get(`${base}/design.md`);
  if (design) entries.push(...indexedLines(building.id, `${base}/design.md`, design, (line) => /^#{1,6}\s+/.test(line) ? "heading" : null));
  return entries;
}

function indexForBuilding(building: CityBuilding, contents: Map<string, string>): CitySearchEntry[] {
  if (building.kind === "spec") return specEntries(building, contents);
  const content = contents.get(building.path);
  if (!content) return [];

  if (building.kind === "steering") {
    return indexedLines(building.id, building.path, content, (line) => {
      if (/^#{1,6}\s+/.test(line)) return "heading";
      if (building.path === DECISIONS_PATH && /^\s*[^#\s][^|]*\|\s*\S+/.test(line)) return "decision";
      return line.trim() ? "line" : null;
    });
  }
  if (building.kind === "agent") {
    return indexedLines(building.id, building.path, content, (line) => /"(?:name|description)"\s*:/.test(line) ? "agent" : null);
  }
  if (building.kind === "skill") {
    let inFrontMatter = false;
    return content.split(/\r?\n/).flatMap((line, index) => {
      if (line.trim() === "---") {
        inFrontMatter = !inFrontMatter;
        return [];
      }
      const text = cappedText(line);
      return inFrontMatter && text ? [{ buildingId: building.id, file: building.path, line: index + 1, text, category: "skill" as const }] : [];
    });
  }
  if (building.kind === "docs") {
    const category: CitySearchCategory = building.path === "README.md" ? "readme" : "docs";
    return indexedLines(building.id, building.path, content, (line) => line.trim() ? category : null);
  }
  return [];
}

async function validGhostSources(root: string, buildings: CityBuilding[], ghosts: Ghost[]) {
  const valid: Ghost[] = [];
  for (const ghost of ghosts) {
    const separator = ghost.source.lastIndexOf(":");
    const file = separator > 0 ? ghost.source.slice(0, separator) : "";
    const line = Number(ghost.source.slice(separator + 1));
    if (!file.startsWith(`${KIRO_DIRECTORY}/`) || !targetBuilding(buildings, file) || !Number.isInteger(line) || line < 1) continue;
    const text = await safeFileText(root, path.resolve(root, file));
    if (text && line <= text.split(/\r?\n/).length) valid.push(ghost);
  }
  return valid;
}

function buildSearchIndex(buildings: CityBuilding[], contents: Map<string, string>, ghosts: Ghost[]): CitySearchEntry[] {
  const entries = buildings.flatMap((building) => indexForBuilding(building, contents));
  for (const ghost of ghosts) {
    const separator = ghost.source.lastIndexOf(":");
    const file = separator > 0 ? ghost.source.slice(0, separator) : "";
    const line = Number(ghost.source.slice(separator + 1));
    const building = file.startsWith(`${KIRO_DIRECTORY}/`) ? targetBuilding(buildings, file) : undefined;
    if (!building || !Number.isInteger(line) || line < 1) continue;
    for (const text of [ghostLabel(ghost), ghost.evidence]) {
      const capped = cappedText(text);
      if (capped) entries.push({ buildingId: building.id, file, line, text: capped, category: "ghost" });
    }
  }
  return entries.sort((a, b) => `${a.file}:${a.line}:${a.text}`.localeCompare(`${b.file}:${b.line}:${b.text}`));
}

function sourceFilesForBuilding(building: CityBuilding, contents: Map<string, string>) {
  if (building.kind === "spec") {
    return ["tasks.md", "requirements.md", "design.md"]
      .map((name) => `${building.path}/${name}`)
      .filter((candidate) => contents.has(candidate));
  }
  const sourceFile = building.path.split("#", 1)[0];
  return sourceFile ? [sourceFile] : [];
}

async function addBuildingLastTouched(
  root: string,
  buildings: CityBuilding[],
  contents: Map<string, string>,
) {
  const gitState = await readRepositoryGitState(root);
  return Promise.all(buildings.map(async (building) => {
    const facts = await Promise.all(sourceFilesForBuilding(building, contents).map(async (sourceFile) => {
      const resolved = await safeRealPath(root, path.resolve(root, sourceFile));
      if (!resolved) return undefined;
      const relativeFile = path.relative(root, resolved).split(path.sep).join("/");
      return readLastTouchedFact(root, relativeFile, Date.now(), gitState);
    }));
    const latest = facts.reduce<typeof facts[number]>((newest, fact) => (
      !fact || (newest && newest.timestamp >= fact.timestamp) ? newest : fact
    ), undefined);
    return latest ? { ...building, lastTouched: latest.lastTouched } : building;
  }));
}

/** Discovers only real .kiro items. Browser clients receive derived data only. */
export async function discoverCity({
  root: configuredRoot = process.env.HAUNTED_OFFICE_REPO_ROOT ?? path.resolve(process.cwd(), ".."),
  ghosts = [],
}: {
  root?: string;
  ghosts?: Ghost[];
} = {}): Promise<CityData> {
  const root = await fs.realpath(configuredRoot);
  const kiroPath = path.join(root, KIRO_DIRECTORY);
  if (!(await safeRealPath(root, kiroPath))) return { buildings: [], crew: [], relations: [], searchEntries: [], timeline: { commits: [], ruins: [] }, trace: { requirements: [], tasks: [], codeFiles: [] } };

  const buildings: CityBuilding[] = [];
  const contents = new Map<string, string>();
  const agentDefinitions = new Map<string, Record<string, unknown>>();
  const hookDefinitions = new Map<string, unknown>();

  const specsPath = path.join(kiroPath, "specs");
  for (const entry of await safeDirectoryEntries(root, specsPath)) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(specsPath, entry.name);
    if (!(await safeRealPath(root, candidate))) continue;
    const buildingPath = `${KIRO_DIRECTORY}/specs/${entry.name}`;
    const texts = new Map<string, string>();
    for (const name of ["requirements.md", "tasks.md", "design.md"]) {
      const text = await safeFileText(root, path.join(candidate, name));
      if (text !== null) texts.set(name, text);
    }
    const building = fileBuilding(
      buildingPath,
      entry.name,
      "planning",
      "spec",
      specContent(`${buildingPath}/tasks.md`, texts.get("tasks.md") ?? null),
    );
    buildings.push(building);
    for (const [name, text] of texts) contents.set(`${building.path}/${name}`, text);
  }

  const skillsPath = path.join(kiroPath, "skills");
  for (const entry of await safeDirectoryEntries(root, skillsPath)) {
    if (!entry.isDirectory()) continue;
    const skillDirectory = path.join(skillsPath, entry.name);
    const skillFile = path.join(skillDirectory, "SKILL.md");
    const text = await safeFileText(root, skillFile);
    if (!(await safeRealPath(root, skillDirectory)) || text === null) continue;
    const building = fileBuilding(
      `${KIRO_DIRECTORY}/skills/${entry.name}/SKILL.md`,
      entry.name,
      "library",
      "skill",
      skillContent(text),
    );
    buildings.push(building);
    contents.set(building.path, text);
  }

  const steeringPath = path.join(kiroPath, "steering");
  for (const entry of await safeDirectoryEntries(root, steeringPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(steeringPath, entry.name);
    const text = await safeFileText(root, candidate);
    if (text === null) continue;
    const buildingPath = `${KIRO_DIRECTORY}/steering/${entry.name}`;
    const building = fileBuilding(buildingPath, entry.name, "courthouse", "steering", steeringContent(buildingPath, text));
    buildings.push(building);
    contents.set(building.path, text);
  }

  const hooksPath = path.join(kiroPath, "hooks");
  for (const entry of await safeDirectoryEntries(root, hooksPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(hooksPath, entry.name);
    const hookConfig = safeJson(await safeFileText(root, candidate));
    if (!hookConfig) continue;
    for (const hook of hookEntries(hookConfig)) {
      const building = fileBuilding(`${KIRO_DIRECTORY}/hooks/${entry.name}#${hook.id}`, `${entry.name} · ${hook.id}`, "guards", "hook");
      buildings.push(building);
      hookDefinitions.set(building.id, hook.entry);
    }
  }

  const mcpPath = path.join(kiroPath, "settings", "mcp.json");
  const mcpConfig = safeJson(await safeFileText(root, mcpPath));
  if (mcpConfig) {
    for (const name of configuredServers(mcpConfig)) {
      buildings.push(fileBuilding(`${KIRO_DIRECTORY}/settings/mcp.json#${name}`, name, "harbor", "mcp"));
    }
  }

  const agentsPath = path.join(kiroPath, "agents");
  for (const entry of await safeDirectoryEntries(root, agentsPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(agentsPath, entry.name);
    const text = await safeFileText(root, candidate);
    if (text === null) continue;
    const definition = safeJson(text);
    const building = fileBuilding(`${KIRO_DIRECTORY}/agents/${entry.name}`, entry.name, "residential", "agent", agentContent(definition));
    buildings.push(building);
    contents.set(building.path, text);
    if (definition) agentDefinitions.set(building.id, definition);
  }

  const workflowsPath = path.join(kiroPath, "workflows");
  for (const entry of await safeDirectoryEntries(root, workflowsPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(workflowsPath, entry.name);
    if (!(await safeRealPath(root, candidate))) continue;
    buildings.push(fileBuilding(`${KIRO_DIRECTORY}/workflows/${entry.name}`, entry.name, "rail-yard", "workflow"));
  }

  const docsPath = path.join(root, "docs");
  for (const candidate of await markdownFiles(root, docsPath)) {
    const text = await safeFileText(root, candidate);
    if (text === null) continue;
    const relativePath = path.relative(root, candidate).split(path.sep).join("/");
    buildings.push(fileBuilding(relativePath, path.basename(relativePath), "docs", "docs"));
    contents.set(relativePath, text);
  }
  const readmePath = path.join(root, "README.md");
  const readme = await safeFileText(root, readmePath);
  if (readme !== null) {
    buildings.push(fileBuilding("README.md", "README.md", "docs", "docs"));
    contents.set("README.md", readme);
  }

  const sortedBuildings = buildings.sort((a, b) => a.path.localeCompare(b.path));
  const agedBuildings = await addBuildingLastTouched(root, sortedBuildings, contents);
  const trace = await readCityTrace(root);
  const codeBuildings = trace.codeFiles.map((file) => fileBuilding(file, path.basename(file), "code", "code"));
  const allBuildings = [...agedBuildings, ...codeBuildings];
  const sourceCitedGhosts = await validGhostSources(root, allBuildings, ghosts);
  const timeline = await readCityTimeline(root);
  return {
    buildings: allBuildings,
    crew: await discoverCrew(root, agentsPath),
    relations: await deriveRelations({ root, buildings: allBuildings, agentDefinitions, hookDefinitions, ghosts: sourceCitedGhosts }),
    searchEntries: buildSearchIndex(agedBuildings, contents, sourceCitedGhosts),
    timeline,
    trace,
  };
}

export { buildSearchIndex, deriveRelations };
