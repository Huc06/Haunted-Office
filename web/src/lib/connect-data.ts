import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

interface ServerPackage {
  scripts?: Record<string, string>;
}

type ConnectEnvironment = Readonly<Record<string, string | undefined>>;

export interface ConnectData {
  serverCommand: string;
  agentEnvironmentCommand: string;
  mcpConfig: string;
  guardConfig: string;
  agentEnvironmentNames: string[];
  serverEnvironmentNames: string[];
  publicDocsUrl?: string;
}

function replaceAllLiteral(value: string, search: string, replacement: string) {
  return search ? value.split(search).join(replacement) : value;
}

function placeholder(name: string) {
  return `\${${name}}`;
}

function uniqueSorted(values: Iterable<string>) {
  return [...new Set(values)].sort();
}

/** Reads only Kiro-style ${NAME} placeholders from the checked-in MCP configuration. */
export function mcpEnvironmentNames(mcpConfig: string) {
  return uniqueSorted(mcpConfig.matchAll(/\$\{([A-Z][A-Z0-9_]*)\}/g).map((match) => match[1]));
}

/** Finds the environment names the MCP server reads from its source rather than duplicating them here. */
export function serverEnvironmentNames(serverSource: string) {
  return uniqueSorted(
    serverSource.matchAll(/(?:environment|process\.env)\.(HAUNTED_OFFICE_[A-Z0-9_]+)/g)
      .map((match) => match[1]),
  );
}

function requiredEnvironmentName(names: string[], suffix: string, context: string) {
  const name = names.find((candidate) => candidate.endsWith(suffix));
  if (!name) throw new Error(`The ${context} must declare an environment variable ending in ${suffix}.`);
  return name;
}

function valuePlaceholder(name: string) {
  if (name.endsWith("_TOKEN")) return "<your-token>";
  if (name.endsWith("_URL")) return "<your-mcp-url>";
  if (name.endsWith("_STORE")) return "<path-to-ghost-store.json>";
  return "<value>";
}

/** Removes credentials and endpoint values while preserving configuration-derived placeholders. */
export function sanitizeConnectConfig(
  value: string,
  agentNames: string[],
  environment: ConnectEnvironment = process.env,
) {
  let safeValue = value;
  const tokenName = requiredEnvironmentName(agentNames, "_TOKEN", "MCP configuration");
  const urlName = requiredEnvironmentName(agentNames, "_URL", "MCP configuration");

  for (const [name, environmentValue] of Object.entries(environment)) {
    if (name.startsWith("HAUNTED_OFFICE_") && environmentValue) {
      const replacement = agentNames.includes(name)
        ? placeholder(name)
        : name.endsWith("_TOKEN")
          ? placeholder(tokenName)
          : name.endsWith("_URL")
            ? placeholder(urlName)
            : "<redacted>";
      safeValue = replaceAllLiteral(safeValue, environmentValue, replacement);
    }
  }

  return safeValue
    .replace(
      /("Authorization"\s*:\s*")Bearer\s+(?!\$\{[A-Z][A-Z0-9_]*\})[^"\r\n]*(")/gi,
      `$1Bearer ${placeholder(tokenName)}$2`,
    )
    .replace(
      /("url"\s*:\s*")(?!\$\{[A-Z][A-Z0-9_]*\})https?:\/\/[^"\r\n]+(")/gi,
      `$1${placeholder(urlName)}$2`,
    );
}

export function configuredPublicDocsUrl(environment: ConnectEnvironment = process.env) {
  const value = environment.HAUNTED_OFFICE_PUBLIC_DOCS_URL;
  if (!value) return undefined;

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function connectionCommand(scripts: Record<string, string>, serverNames: string[]) {
  if (!scripts.build || !scripts.start) {
    throw new Error("The server package must provide build and start scripts for the connection guide.");
  }

  const tokenNames = serverNames.filter((name) => name.endsWith("_TOKEN"));
  if (tokenNames.length === 0) {
    throw new Error("The MCP server source must declare an environment variable ending in _TOKEN.");
  }
  const storeName = requiredEnvironmentName(serverNames, "_STORE", "MCP server source");
  return [
    ...tokenNames.map((name) => `export ${name}=${valuePlaceholder(name)}`),
    `export ${storeName}=${valuePlaceholder(storeName)}`,
    "cd server && npm run build && npm start",
  ].join("\n");
}

function agentEnvironmentCommand(agentNames: string[]) {
  return agentNames
    .map((name) => `export ${name}=${valuePlaceholder(name)}`)
    .join("\n");
}

export async function loadConnectData(
  environment: ConnectEnvironment = process.env,
  configuredRoot = path.resolve(process.cwd(), ".."),
): Promise<ConnectData> {
  const root = await fs.realpath(configuredRoot);
  const [serverPackageText, mcpConfig, guardConfig, mcpServerSource] = await Promise.all([
    fs.readFile(path.join(root, "server", "package.json"), "utf8"),
    fs.readFile(path.join(root, ".kiro", "settings", "mcp.json"), "utf8"),
    fs.readFile(path.join(root, ".kiro", "hooks", "decision-guard.json"), "utf8"),
    fs.readFile(path.join(root, "server", "src", "mcp-server.ts"), "utf8"),
  ]);
  const serverPackage = JSON.parse(serverPackageText) as ServerPackage;
  const agentEnvironmentNames = mcpEnvironmentNames(mcpConfig);
  const discoveredServerEnvironmentNames = serverEnvironmentNames(mcpServerSource);

  return {
    serverCommand: connectionCommand(serverPackage.scripts ?? {}, discoveredServerEnvironmentNames),
    agentEnvironmentCommand: agentEnvironmentCommand(agentEnvironmentNames),
    mcpConfig: sanitizeConnectConfig(mcpConfig, agentEnvironmentNames, environment),
    guardConfig: sanitizeConnectConfig(guardConfig, agentEnvironmentNames, environment),
    agentEnvironmentNames,
    serverEnvironmentNames: discoveredServerEnvironmentNames,
    publicDocsUrl: configuredPublicDocsUrl(environment),
  };
}
