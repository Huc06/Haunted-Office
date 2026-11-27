import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";
import type { BuildingKind, CityBuilding, CityData, CrewMember, DistrictId } from "./city";

const KIRO_DIRECTORY = ".kiro";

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
): CityBuilding {
  return { id: relativePath, path: relativePath, label, district, kind };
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
  if (Array.isArray(hooks)) {
    return hooks.map((_, index) => String(index + 1));
  }
  if (hooks && typeof hooks === "object") {
    return Object.keys(hooks as Record<string, unknown>).sort();
  }
  return [];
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

/**
 * Discovers only real .kiro items. Every filesystem operation first resolves
 * its target and refuses symlinks that leave the repository's real root.
 */
export async function discoverCity(): Promise<CityData> {
  const configuredRoot = process.env.HAUNTED_OFFICE_REPO_ROOT ?? path.resolve(process.cwd(), "..");
  const root = await fs.realpath(configuredRoot);
  const kiroPath = path.join(root, KIRO_DIRECTORY);
  if (!(await safeRealPath(root, kiroPath))) return { buildings: [], crew: [] };

  const buildings: CityBuilding[] = [];

  const specsPath = path.join(kiroPath, "specs");
  for (const entry of await safeDirectoryEntries(root, specsPath)) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(specsPath, entry.name);
    if (!(await safeRealPath(root, candidate))) continue;
    buildings.push(fileBuilding(`${KIRO_DIRECTORY}/specs/${entry.name}`, entry.name, "planning", "spec"));
  }

  const skillsPath = path.join(kiroPath, "skills");
  for (const entry of await safeDirectoryEntries(root, skillsPath)) {
    if (!entry.isDirectory()) continue;
    const skillDirectory = path.join(skillsPath, entry.name);
    const skillFile = path.join(skillDirectory, "SKILL.md");
    if (!(await safeRealPath(root, skillDirectory)) || !(await safeRealPath(root, skillFile))) continue;
    buildings.push(fileBuilding(`${KIRO_DIRECTORY}/skills/${entry.name}/SKILL.md`, entry.name, "library", "skill"));
  }

  const steeringPath = path.join(kiroPath, "steering");
  for (const entry of await safeDirectoryEntries(root, steeringPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(steeringPath, entry.name);
    if (!(await safeRealPath(root, candidate))) continue;
    buildings.push(fileBuilding(`${KIRO_DIRECTORY}/steering/${entry.name}`, entry.name, "courthouse", "steering"));
  }

  const hooksPath = path.join(kiroPath, "hooks");
  for (const entry of await safeDirectoryEntries(root, hooksPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(hooksPath, entry.name);
    const hookConfig = safeJson(await safeFileText(root, candidate));
    if (!hookConfig) continue;
    for (const name of hookEntries(hookConfig)) {
      buildings.push(
        fileBuilding(
          `${KIRO_DIRECTORY}/hooks/${entry.name}#${name}`,
          `${entry.name} · ${name}`,
          "guards",
          "hook",
        ),
      );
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
    if (!(await safeRealPath(root, candidate))) continue;
    buildings.push(fileBuilding(`${KIRO_DIRECTORY}/agents/${entry.name}`, entry.name, "residential", "agent"));
  }

  const workflowsPath = path.join(kiroPath, "workflows");
  for (const entry of await safeDirectoryEntries(root, workflowsPath)) {
    if (!entry.isFile()) continue;
    const candidate = path.join(workflowsPath, entry.name);
    if (!(await safeRealPath(root, candidate))) continue;
    buildings.push(fileBuilding(`${KIRO_DIRECTORY}/workflows/${entry.name}`, entry.name, "rail-yard", "workflow"));
  }

  return {
    buildings: buildings.sort((a, b) => a.path.localeCompare(b.path)),
    crew: await discoverCrew(root, agentsPath),
  };
}
