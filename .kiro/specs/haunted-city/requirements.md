# Requirements Document

## Introduction

Haunted City presents real `.kiro/` items as buildings and tracks source-cited ghosts across Kiro surfaces.

## Glossary
- **Crew**: the four custom agents.
- **Ghost**: a live problem in the repo with a source.
- **Building**: one real item under `.kiro/`.
- **Decision**: a guarded rule written in a steering file, one guard per line.
- **Surface**: Kiro IDE, CLI, Web or Crew.
- **Ghost Store**: the server component that validates, persists, and transitions Ghost records.
- **Shared Ghost Schema**: the TypeScript Ghost record definition used by the server and `web/`.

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
19. WHERE reduced motion is not requested, THE web city SHALL gently bob each open ghost.
20. WHEN a user approves or exorcises a ghost, THE web city SHALL fly the ghost off with a burst ring before removing the ghost.
21. WHEN a user buries a ghost, THE web city SHALL fly the ghost to the Graveyard before showing the ghost there.
22. WHEN a user selects a ghost, THE web city SHALL show a ground ring beneath the selected ghost.
23. WHEN the web city shows a Gate ghost, THE web city SHALL tether the Gate ghost to the district that would contain the ghost's building.
24. WHEN a user focuses a district or ghost, THE web city SHALL damp camera movement toward the selected district or ghost.
25. WHERE reduced motion is requested, THE web city SHALL render all camera, ghost, action, and scenery movement at final states.
26. THE web city SHALL draw a Plaza fountain, Harbor moving water and boats, centre-dashed roads, paved Plaza tiles, soft contact shadows, round and blossom trees, and Gate queue pads procedurally without asset files.
27. WHEN the web city shows buried ghosts, THE web city SHALL show one lit grave lamp for each buried ghost.
28. THE web city SHALL show City, Gate, Graveyard, and Keeper's log tabs, each with a live ghost count.
29. WHEN a user selects Rescan `.kiro/`, THE web city SHALL request a read-only server-side rescan that writes no repository files.
30. THE web city SHALL provide a collapsible bottom dock with District focus, Whole city, and Hide labels controls.
31. WHEN a user presses H, THE web city SHALL toggle the bottom dock and show visible keyboard focus.
32. WHEN a user opens the Keeper's log, THE web city SHALL list local preview actions and buried ghosts and offer a local-preview Revive action for each buried ghost.
33. WHEN a user clicks a building, Crew figure, district, or ghost, THE web city SHALL open the inspector for the selected item.
34. WHEN the inspector shows a building, THE inspector SHALL show the building path, kind, and ghosts.
35. WHEN the inspector shows a district, THE inspector SHALL show the district buildings and ghost count.
36. WHEN the inspector shows a Crew figure, THE inspector SHALL show the matching agent file path.
37. WHEN the inspector shows a ghost, THE inspector SHALL show the ghost source, evidence, surface, session, status, and per-ghost local preview history.
38. THE web city SHALL use eight distinct procedural building shapes for the building kinds.
39. THE web city SHALL use only original Crew figures and ghost characters.

40. WHEN the Ghost Store validates a Ghost source, THE Ghost Store SHALL accept a source with a non-empty file portion and a positive integer line portion separated by one final colon.
41. IF a Ghost source fails the source format, THEN THE Ghost Store SHALL return a validation error and leave the stored Ghost records unchanged.
42. WHEN the Ghost Store changes a Ghost record or burial reason, THE Ghost Store SHALL atomically replace one plain JSON file containing all stored Ghost records and burial reasons.
43. THE Ghost Store SHALL use the Shared Ghost Schema as the single TypeScript Ghost record definition for the server and `web/`.
44. WHEN an approve action targets an open Ghost, THE Ghost Store SHALL change the Ghost status to approved.
45. WHEN an exorcise action targets an open Ghost, THE Ghost Store SHALL change the Ghost status to exorcised.
46. WHEN a bury action targets an open Ghost with a non-empty reason, THE Ghost Store SHALL change the Ghost status to buried and persist the burial reason.
47. WHEN a revive action targets a buried Ghost, THE Ghost Store SHALL change the Ghost status to open.
48. IF a Ghost status transition is not open to approved, open to exorcised, open to buried, or buried to open, THEN THE Ghost Store SHALL return a transition error and leave the stored Ghost record unchanged.

49. IF a bury action targets an open Ghost with an empty reason, THEN THE Ghost Store SHALL return a validation error and leave the stored Ghost record unchanged.
50. WHEN the Ghost Store transitions a Ghost, THE stored Ghost actions SHALL equal the actions allowed by the Shared Ghost Schema for the Ghost type and resulting status.
51. WHEN a Ghost leaves the buried status, THE Ghost Store SHALL remove its burial reason from the stored Ghost.
52. THE Ghost Store SHALL serialize in-process mutations for each resolved store file path so concurrent transitions do not lose changes.
