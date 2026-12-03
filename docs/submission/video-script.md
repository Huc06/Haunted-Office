# Video script (draft, target 2:40, hard limit under 3:00)

Record in one take for the demo section. Keep your voice plain. Show real output only.

**Before recording (TODO)**
- [ ] `npm run verify` and `npm run demo:haunt` pass on your machine.
- [ ] The city runs locally with `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_RESOLVER_TOKEN` set, and shows at least one open ghost.
- [ ] Terminal font is large enough to read at 1080p. Hide tokens and your home folder path.
- [ ] Music is made in code or royalty-free. No film themes.

| Time | On screen | Say |
|---|---|---|
| 0:00-0:10 | Title card: Haunted Office. Your `.kiro/` is a haunted city. | "Teams write decisions down, then an agent quietly breaks them. Haunted Office makes an agent unable to do that without a ghost showing up." |
| 0:10-0:40 | Terminal: `npm run demo:haunt`. Attempt 1 is blocked, a ghost ID and `file:line` print. | "A saboteur, labelled demo-only, tries to add a dependency a recorded decision forbids. A Kiro hook blocks it with exit code 2 and creates a ghost that cites the exact line." |
| 0:40-1:00 | Same terminal: attempts 2 and 3. | "It tries to edit the guard itself. Self-protection stops it. Then it tries to approve its own ghost. The server returns 403. The agent has a different token from the human." |
| 1:00-1:30 | The city. Open ghost on the Courthouse. Click it: source, evidence, surface, session. | "Here is the same ghost in the city. Each building is a real file in `.kiro/`. The ghost shows where it came from." |
| 1:30-1:50 | Click Exorcise in the city. Show the status change. Optionally show `list_ghosts` from the IDE or CLI. | "A human resolves it here. The same ghost shows the new status from the IDE and the CLI, because one MCP server holds the ledger." |
| 1:50-2:20 | Split screen: `.kiro/specs/haunted-city/`, `.kiro/agents/`, `.kiro/hooks/`, a property test, `git log` with spec commits before feature commits. | "We built it spec-first. Every task has requirements and sub-tasks before code. Four custom agents, a decision hook, an MCP server, and property-based tests." |
| 2:20-2:40 | `npm run verify` output. README "Attacks we tried" table, including the rows marked not stopped. | "You can check every claim with one command, no keys. And the README lists what we tried against it, including what is not stopped." |
| 2:40-2:50 | End card: repo URL, `#KiroweenHackathon26`. | "Haunted Office. Your repo's unfinished business, with receipts." |

**Do not claim** anything you have not shown running: the Crew App, the saboteur in the city, or the replay number (issue #17) are not built.
