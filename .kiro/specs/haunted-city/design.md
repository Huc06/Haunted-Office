# Design: Haunted city

## First slice (target Nov 22)
1. Courthouse: `.kiro/steering/decisions.md` with one guarded decision, one guard per line.
2. Guard post: `.kiro/hooks/decision-guard.json`, a `PreToolUse` hook on write and shell tools. It posts `tool_input` to our server and exits 2 on a match.
3. Gate: remote MCP server in `.kiro/settings/mcp.json` with `list_ghosts`, `resolve_ghost`, `check_approval`, `record_decision`.
4. City: reads the repo's `.kiro/` and draws one building per item. The ghost appears on the Courthouse. Buttons call the same server.

Not in the slice: Rail yard, library visuals, stale-task ghosts.

## Ghost schema (shared by server and `web/`)
```
id        string
type      "decision" | "stale-task"
building  string        path of the .kiro/ item it haunts
source    string        file:line
evidence  string        blocked tool_input or the stale line
surface   "ide" | "cli" | "web" | "crew"
session   string
status    "open" | "approved" | "exorcised" | "buried"
actions   array of "approve" | "exorcise" | "bury" | "revive"
reason    string?       required when buried
```

## City layout
The city is a toy-city of procedural meshes. It has ten districts in this order: Gate, Planning office, Plaza, Keeper's Library, Courthouse, Guard posts, Harbor, Residential, Rail yard and Graveyard.

- **Gate** has no `.kiro/` folder. It is the city entrance and holds ghosts whose `building` path does not name a discovered building. It has no invented building.
- **Planning office** maps to `.kiro/specs/`. Draw one building per immediate spec directory.
- **Plaza** has no building source. It holds the four Crew characters when their matching agent definitions exist. Crew characters are not buildings.
- **Keeper's Library** maps to `.kiro/skills/`. Draw one building per skill directory with a real `SKILL.md`.
- **Courthouse** maps to `.kiro/steering/`. Draw one building per steering file.
- **Guard posts** map to `.kiro/hooks/`. Draw one building per hook entry declared in a real hook file.
- **Harbor** maps to `.kiro/settings/mcp.json`. Draw one building per configured MCP server entry.
- **Residential** maps to `.kiro/agents/`. Draw one building per agent definition file.
- **Rail yard** maps to `.kiro/workflows/`. Draw one rail car per workflow file.
- **Graveyard** has no `.kiro/` building source. It holds buried ghosts and no invented buildings.

An empty district is an empty lot. A real item has one district and one building. The city does not draw placeholders for missing items.

The web application reads `.kiro/` on the Next.js server. It uses a server-only filesystem reader because Kiro has no API for these items. The browser receives derived city data, not filesystem access. The reader resolves the repository root and every candidate to real paths. It reads a candidate only when its real path remains inside the real repository root. It excludes a symlink that escapes the repository.

An open ghost floats above its discovered building. If its `building` path cannot be found, it waits at the Gate. A buried ghost appears in the Graveyard. The inspector drawer shows the ghost's `file:line`, evidence, surface, session and status. The decision log lists ghost actions and their sources. Web Audio effects are made in code after a user gesture.

Before the MCP server exists, ghost controls are a **local preview**. The UI labels them as local preview. They make no MCP call and write no persistent state. Preview state disappears on reload. Bury asks for a non-empty reason before it shows the preview. After the MCP server exists, every ghost action goes through that server.

## `web/` first task
One procedural building with four ghosts from `web/src/data/ghosts.mock.json`. Click a ghost to see source, evidence, surface, session and status. There is no server call. Ghost controls are labelled local preview. Their results are in memory only. Bury requires a reason. Covers requirements 8, 11, 14 and 15.

## Demo loop
An agent in Kiro CLI tries the forbidden change, the hook blocks it, a ghost appears, someone resolves it from the city or the IDE, the agent retries and follows the decision.
