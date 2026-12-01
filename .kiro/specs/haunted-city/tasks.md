# Implementation Plan: Haunted city

## Overview

Incremental implementation plan for the Haunted city.

## Tasks

- [x] 1. Build the `web/` first slice.
  - [x] 1.1 Scaffold a Next.js, TypeScript and R3F application. (covers req 11)
  - [x] 1.2 Confirm exact pinned dependency versions on first local install and commit the lockfile. (covers req 11)
  - [x] 1.3 Draw one procedural toy building and four mock ghost markers. (covers req 8)
  - [x] 1.4 Show the selected ghost's source, evidence, surface, session and status in the inspector. (covers req 8)
  - [x] 1.5 Keep camera, selection and animation state in memory only. (covers req 11)
  - [x] 1.6 Label approve, exorcise, bury and revive as local preview actions that make no server call or persistent write. (covers req 14)
  - [x] 1.7 Require a non-empty reason before showing a local-preview burial result. (covers req 15)
- [x] 2. Prepare the Ghost Store in `server/`.
  - [x] 2.1 Create the Node 22 TypeScript server package, pin `fast-check`, use Node's built-in `node:test` runner without a test-runner dependency, and commit `server/package-lock.json`. (enables reqs 40-49)
  - [x] 2.2 Define the Shared Ghost Schema as the one TypeScript schema used by `server/` and `web/`. (covers req 43)
  - [x] 2.3 Validate that a Ghost source has a non-empty file portion and a positive integer line portion. (covers reqs 40, 41)
  - [x] 2.4 Persist all Ghost records and burial reasons by atomically replacing one plain JSON store file. (covers req 42)
  - [x] 2.5 Transition an open Ghost to approved when an approve action is requested. (covers req 44)
  - [x] 2.6 Transition an open Ghost to exorcised when an exorcise action is requested. (covers req 45)
  - [x] 2.7 Transition an open Ghost to buried when the bury action includes a non-empty reason. (covers req 46)
  - [x] 2.8 Reject a bury action with an empty reason without changing the stored Ghost record. (covers req 49)
  - [x] 2.9 Transition a buried Ghost to open when a revive action is requested. (covers req 47)
  - [x] 2.10 Reject each unsupported Ghost status transition without changing the stored Ghost record. (covers req 48)
  - [x] 2.11 Add `fast-check` properties for source validation and rejection without writes. (covers reqs 40, 41)
  - [x] 2.12 Add `fast-check` properties for allowed transitions, rejected transitions, burial reasons, and JSON-store round trips. (covers reqs 42, 44, 45, 46, 47, 48, 49)
  - [x] 2.13 Derive stored Ghost actions from the shared action policy after every transition. (covers req 50)
  - [x] 2.14 Remove a Ghost's burial reason when it revives. (covers req 51)
  - [x] 2.15 Serialize mutations by resolved store file path and test concurrent transitions. (covers req 52)
- [ ] 3. MCP server with `list_ghosts`, `resolve_ghost`, `check_approval`, `record_decision` (covers req 5, 6).
- [ ] 4. Decision guard hook and `decisions.md` (covers req 1, 2, 12).
- [x] 5. Build the real-item city after task 1.
  - [x] 5.1 Add a server-only `.kiro/` reader that resolves each candidate path and excludes paths outside the real repository root. (covers req 13)
  - [x] 5.2 Derive each discovered item's district and building unit from the City layout map. (covers req 7)
  - [x] 5.3 Render exactly one building for every derived item and no other building. (covers req 7)
  - [x] 5.4 Render districts with no derived item as empty lots. (covers req 7)
  - [x] 5.5 Show each open ghost above its discovered building. (covers req 16)
  - [x] 5.6 Show each open ghost with no discovered building at the Gate. (covers req 17)
  - [x] 5.7 Show each buried ghost in the Graveyard. (covers req 18)
- [ ] 6. City actions call the MCP server (covers req 9).
- [ ] 7. Stale spec task ghosts (covers req 4).
- [ ] 8. Four crew agents with their own steering.
- [ ] 9. Kiro Crew App forwarder.
- [ ] 10. Keep `docs/kiro-usage.md` current, then the write-up, video, blog and social post.
- [ ] 11. Build the second-pass web city.
  - [x] 11.1 Give each open ghost a gentle repeating vertical bob when motion is allowed. (covers req 19)
  - [x] 11.2 Fly approved and exorcised ghosts away, show one burst ring, then remove them. (covers req 20)
  - [x] 11.3 Fly buried ghosts to the Graveyard before placing them there. (covers req 21)
  - [x] 11.4 Draw a ground ring beneath the selected ghost. (covers req 22)
  - [x] 11.5 Draw a tether from each Gate ghost to its expected district. (covers req 23)
  - [x] 11.6 Move the camera to a focused district or ghost with damped interpolation. (covers req 24)
  - [x] 11.7 Render camera, ghost, action and scenery states at final positions when reduced motion is requested. (covers req 25)
  - [x] 11.8 Generate the required city scenery from geometry, materials and lights without asset files. (covers req 26)
  - [x] 11.9 Render one lit grave lamp for every buried ghost. (covers req 27)
  - [x] 11.10 Add City, Gate, Graveyard and Keeper's log tabs with live ghost counts. (covers req 28)
  - [x] 11.11 Make `Rescan .kiro` request read-only server discovery without repository writes. (covers req 29)
  - [x] 11.12 Add a collapsible bottom dock with its District focus, Whole city, and Hide labels controls. (covers req 30)
  - [x] 11.13 Make `H` toggle the dock collapsed state and give every keyboard control a visible focus state. (covers req 31)
  - [x] 11.14 List local preview actions and buried ghosts in Keeper's log, with local-preview revive controls. (covers req 32)
  - [x] 11.15 Open the Inspector when a building, Crew figure or district is clicked. (covers req 33)
  - [x] 11.16 Show a selected building's `.kiro/` path, kind and associated ghosts in the Inspector. (covers req 34)
  - [x] 11.17 Show a selected district's contents and building count in the Inspector. (covers req 35)
  - [x] 11.18 Render a Crew figure only when its matching real agent file exists. (covers req 36)
  - [x] 11.19 Show a selected ghost's local-preview action history in the Inspector. (covers req 37)
  - [x] 11.20 Use distinct procedural building shapes for spec, skill, steering, hook, MCP server, agent and workflow items. (covers req 38)
  - [x] 11.21 Render only original Crew figures and ghost characters. (covers req 39)
  - [ ]* 11.22 Add example tests for the required motion states, action flights and reduced-motion end states. (covers req 19, 20, 21, 22, 23, 24, 25)
  - [ ]* 11.23 Add example tests that validate tabs, read-only rescan, dock controls, the `H` dock-collapse shortcut, and keyboard focus. (covers req 28, 29, 30, 31)
  - [ ]* 11.24 Add accessible rendering checks for Keeper's log, Inspector views, Crew filtering, item shapes and original characters. (covers req 32, 33, 34, 35, 36, 37, 38, 39)
## Notes

- Tasks marked with `*` are optional example-based tests and accessibility checks.
- The second-pass city work does not use property-based testing for visual animation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1"] },
    { "id": 1, "tasks": ["2.2"] },
    { "id": 2, "tasks": ["2.3"] },
    { "id": 3, "tasks": ["2.4"] },
    { "id": 4, "tasks": ["2.5", "2.6", "2.7"] },
    { "id": 5, "tasks": ["2.8"] },
    { "id": 6, "tasks": ["2.9", "2.10"] },
    { "id": 7, "tasks": ["2.11", "2.12"] },
    { "id": 8, "tasks": ["3"] },
    { "id": 9, "tasks": ["4"] },
    { "id": 10, "tasks": ["6"] },
    { "id": 11, "tasks": ["7"] },
    { "id": 12, "tasks": ["8"] },
    { "id": 13, "tasks": ["9"] },
    { "id": 14, "tasks": ["10"] },
    { "id": 15, "tasks": ["11.1"] },
    { "id": 16, "tasks": ["11.2"] },
    { "id": 17, "tasks": ["11.3"] },
    { "id": 18, "tasks": ["11.4"] },
    { "id": 19, "tasks": ["11.5"] },
    { "id": 20, "tasks": ["11.6"] },
    { "id": 21, "tasks": ["11.7"] },
    { "id": 22, "tasks": ["11.8"] },
    { "id": 23, "tasks": ["11.9"] },
    { "id": 24, "tasks": ["11.10"] },
    { "id": 25, "tasks": ["11.11"] },
    { "id": 26, "tasks": ["11.12"] },
    { "id": 27, "tasks": ["11.13"] },
    { "id": 28, "tasks": ["11.14"] },
    { "id": 29, "tasks": ["11.15"] },
    { "id": 30, "tasks": ["11.16"] },
    { "id": 31, "tasks": ["11.17"] },
    { "id": 32, "tasks": ["11.18"] },
    { "id": 33, "tasks": ["11.19"] },
    { "id": 34, "tasks": ["11.20"] },
    { "id": 35, "tasks": ["11.21"] },
    { "id": 36, "tasks": ["11.22"] },
    { "id": 37, "tasks": ["11.23"] },
    { "id": 38, "tasks": ["11.24"] }
  ]
}
```
