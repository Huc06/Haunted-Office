# Requirements: Haunted city

## Glossary
- **Crew**: the four custom agents.
- **Ghost**: a live problem in the repo with a source.
- **Building**: one real item under `.kiro/`.
- **Decision**: a guarded rule written in a steering file, one guard per line.
- **Surface**: Kiro IDE, CLI, Web or Crew.

## Requirements

1. WHEN an agent action matches a guarded decision, THE hook SHALL block the action with exit code 2 and return the reason and the ghost ID.
2. WHEN a ghost is created, THE system SHALL attach a source (`file:line`) and the blocked `tool_input` as evidence.
3. IF a ghost has no source, THEN THE system SHALL NOT create it.
4. WHEN a spec task stays unticked past the stale threshold, THE system SHALL create a ghost on the Specs building that cites the `tasks.md` line.
5. THE MCP server SHALL expose `list_ghosts`, `resolve_ghost` (approve, exorcise, bury, revive), `check_approval` and `record_decision`.
6. WHEN a ghost is resolved from any surface, THE system SHALL show the same status on every other surface.
7. THE web city SHALL draw one building per real `.kiro/` item and no other building.
8. WHEN a user selects a ghost, THE web city SHALL show its source, evidence, surface, session and status.
9. THE web city SHALL let a user approve, exorcise, bury or revive a ghost by calling the MCP server tools.
10. WHEN a ghost is buried, THE system SHALL store the ghost and the reason in our own store.
11. THE system SHALL NOT store ephemeral UI state (positions, animations, camera).
12. WHERE the server is unreachable, THE hook SHALL report that clearly. Open decision: fail open or fail closed.
13. WHEN the web city reads a `.kiro/` item, THE server-side reader SHALL resolve its real path and exclude it if the path is outside the repository root.
14. WHERE the MCP server is not available, THE web city SHALL run each ghost action as a labelled, non-persistent local preview.
15. WHEN a user buries a ghost in local preview, THE web city SHALL require a non-empty reason before showing the result.
16. WHEN the web city renders an open ghost whose `building` names a discovered building, THE web city SHALL show the ghost above that building.
17. WHEN the web city renders an open ghost whose `building` does not name a discovered building, THE web city SHALL show the ghost at the Gate.
18. WHEN the web city renders a buried ghost, THE web city SHALL show the ghost in the Graveyard.
