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

## City layout (web/)
Districts follow the feature map in `docs/kiro-handbook.md`. Layout is computed on each render and never stored (req 11).

| District | Reads | One building per |
|---|---|---|
| Courthouse | `.kiro/steering/*` | file |
| Planning office | `.kiro/specs/*/` | spec folder |
| Keeper's library | `.kiro/skills/*/` | skill folder |
| Guard posts | `.kiro/hooks/*` | file |
| Harbor | `.kiro/settings/mcp.json` | server entry |
| Residential | `.kiro/agents/*` | file |
| Rail yard | `.kiro/workflows/*` | file |
| Plaza | none | the four crew stand here |
| Gate | none | open ghost whose building does not exist yet |
| Graveyard | none | buried ghost, with its reason |

- The page reads `.kiro/` on the server for each request. A district with no files is drawn as an empty lot, never with a placeholder building (req 7).
- The server also reads the text at each ghost's `source` line, so the drawer shows the real line or says the file does not exist yet.
- Open ghosts perch on their building. Approved and exorcised ghosts leave the city. Burying asks for a reason.
- Until task 6, actions are a local preview: they change state in the open tab only, are not sent anywhere, and reset on reload.

## Demo loop
An agent in Kiro CLI tries the forbidden change, the hook blocks it, a ghost appears, someone resolves it from the city or the IDE, the agent retries and follows the decision.
