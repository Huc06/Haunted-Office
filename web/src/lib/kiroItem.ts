// A real item under .kiro/. Each one becomes exactly one building (requirement 7).
export type KiroKind = "steering" | "spec" | "skill" | "hook" | "mcp" | "agent" | "workflow";

export interface KiroLine {
  line: number; // real 1-based line number
  text: string;
}

export interface KiroItem {
  id: string;
  kind: KiroKind;
  name: string;
  /** Repo-relative path. Folders end with "/". MCP servers share mcp.json. */
  path: string;
  /** Files inside a folder item (specs, skills). */
  files?: string[];
  /** File the excerpt lines come from. */
  excerptFile?: string;
  excerpt: KiroLine[];
}

/** Does this item hold the given .kiro/ path (a file, or a file inside a folder item)? */
export function itemHolds(item: KiroItem, target: string): boolean {
  if (item.kind === "mcp") return target === item.id;
  return item.path.endsWith("/") ? target.startsWith(item.path) : target === item.path;
}
