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

## `web/` first task
One building with four ghosts from `web/src/data/ghosts.mock.json`. Click a ghost to see source, evidence, surface, session and status. No server call yet. Covers requirements 7 and 8. Actions (requirement 9) come when the MCP server exists.

## Demo loop
An agent in Kiro CLI tries the forbidden change, the hook blocks it, a ghost appears, someone resolves it from the city or the IDE, the agent retries and follows the decision.
