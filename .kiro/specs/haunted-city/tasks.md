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
- [x] 3. Prepare the MCP server.
  - [x] 3.1 Pin the official `@modelcontextprotocol/sdk` dependency and commit the updated server lockfile. (covers reqs 53, 55)
  - [x] 3.2 Create the Node 22 Streamable HTTP MCP endpoint with HTTPS production mode and localhost-only HTTP development mode. (covers reqs 53, 54)
  - [x] 3.3 Read the MCP listening port from an environment variable. (covers req 60)
  - [x] 3.4 Read the Ghost Store path from an environment variable and keep its store file uncommitted. (covers reqs 60, 61)
  - [x] 3.5 Compare each MCP request bearer token to the environment-supplied token in constant time. (covers req 56)
  - [x] 3.6 Return HTTP 401 before running a tool for a missing or invalid bearer token. (covers req 57)
  - [x] 3.7 Exclude bearer tokens and environment-supplied tokens from application logs. (covers req 58)
  - [x] 3.8 Exclude bearer tokens and environment-supplied tokens from repository-tracked files. (covers req 59)
  - [x] 3.9 Expose `list_ghosts` to return the shared Ghost Store records. (covers reqs 5, 55)
  - [x] 3.10 Expose `resolve_ghost` to map valid action input to `GhostStore.transition` and return the shared resulting status. (covers reqs 5, 6, 62)
  - [x] 3.11 Expose `record_decision` to record a decision only when its source is a valid `file:line` value. (covers reqs 55, 64, 65)
  - [x] 3.12 Expose `check_approval` to match a proposed tool action against recorded decisions. (covers reqs 55, 63)
  - [x] 3.13 Configure `.kiro/settings/mcp.json` for the remote endpoint with an environment-populated Authorization header and no literal token. (covers reqs 53, 59)
  - [x] 3.14 Add `node:test` endpoint tests and `fast-check` properties that every missing or invalid bearer token returns HTTP 401 before any tool runs. (covers req 57)
  - [x] 3.15 Add `node:test` endpoint tests and `fast-check` properties that invalid `resolve_ghost` input, including an empty burial reason, returns a validation error without changing the stored Ghost record. (covers req 49)
  - [x] 3.16 Add `node:test` endpoint tests and `fast-check` properties that invalid `record_decision` source input returns a validation error without changing stored Recorded Decisions. (covers req 65)
- [x] 4. Build the decision guard hook and decision file.
  - [x] 4.1 Add `.kiro/steering/decisions.md` and parse non-comment `guard | reason` lines, including the initial `better-sqlite3` decision. (covers reqs 70, 73)
  - [x] 4.2 Add required `node:test` and `fast-check` tests for valid and invalid decision lines. (covers req 70)
  - [x] 4.3 Add a decision synchronizer that records `.kiro/steering/decisions.md:<line>` sources and skips existing matching guard/source records. (covers reqs 71, 72)
  - [x] 4.4 Add required `node:test` and `fast-check` tests for idempotent decision-sync inputs. (covers reqs 71, 72)
  - [x] 4.5 Add an MCP client that calls `check_approval` using `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN`. (covers req 76)
  - [x] 4.6 Add the Kiro v1 `PreToolUse` command hook for every tool, with only the explicit documented read-only tool names bypassed locally. (covers reqs 74, 82)
  - [x] 4.7 Read the hook stdin JSON payload and exit 2 with the returned reason and ghost ID for a match; otherwise exit 0. (covers reqs 1, 2, 75, 77, 78)
  - [x] 4.8 Fail closed for an unreachable server, timeout, or error; allow fail-open only when `HAUNTED_OFFICE_GUARD_FAIL_OPEN=1`. (covers reqs 12, 79)
  - [x] 4.9 Keep the bearer token only in the MCP Authorization header and exclude it from output and filesystem writes. (covers req 80)
  - [x] 4.10 Add required `node:test` coverage for matching output and fail-closed, fail-open, timeout, error, and unreachable-server behavior. (covers reqs 1, 2, 12, 77, 78, 79)
  - [x] 4.11 Add required `node:test` coverage that hook output never discloses the bearer token. (covers req 80)
  - [x] 4.12 Restrict fail-open to connection failures and timeouts; fail closed for configuration, malformed/error, and `isError` MCP results. (covers reqs 12, 79, 81)
  - [x] 4.13 Match every PreToolUse tool, bypass only the explicit read-only list locally, and send all other tools to the guard server. (covers reqs 74, 82)
  - [x] 4.14 Add self-protection for guard files, decision sources, manifests, implementation files, and `.npmrc`, with normalized path, symlink, separator, and shell-command checks plus a hook-environment maintenance override. (covers reqs 83, 84)
  - [x] 4.15 Add required `node:test` coverage for narrowed fail-open, read-only bypass, unknown tools, normalized protected paths, shell commands, and maintenance mode. (covers reqs 81, 82, 83, 84)
  - [x] 4.16 Harden self-protection with darwin/win32 case-insensitive comparison, segment-by-segment symlink-aware path resolution including `..`, package infrastructure, and the guard import chain. Add tests for protected relative and absolute symlink traversals, normal parent traversal, shell tokens, and missing-configuration fail-open behavior. (covers reqs 79, 81, 83, 84)
  - [x] 4.17 Fail closed for dangling and overlong symlink chains, parent traversal after a missing prefix, and either of two independent path-resolution results. Add tests for those cases and new unprotected files. (covers req 83)
- [x] 5. Build the real-item city after task 1.
  - [x] 5.1 Add a server-only `.kiro/` reader that resolves each candidate path and excludes paths outside the real repository root. (covers req 13)
  - [x] 5.2 Derive each discovered item's district and building unit from the City layout map. (covers req 7)
  - [x] 5.3 Render exactly one building for every derived item and no other building. (covers req 7)
  - [x] 5.4 Render districts with no derived item as empty lots. (covers req 7)
  - [x] 5.5 Show each open ghost above its discovered building. (covers req 16)
  - [x] 5.6 Show each open ghost with no discovered building at the Gate. (covers req 17)
  - [x] 5.7 Show each buried ghost in the Graveyard. (covers req 18)
- [x] 6. Connect city ghost actions to the server-side MCP client.
  - [x] 6.1 Create a server-only web MCP client wrapper that reads `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN` only on the Next.js server, and ensure browser responses never expose either credential. (covers reqs 85, 86)
  - [x] 6.2 Load current Ghost records through server-side `list_ghosts`, render its results, and use fallback mock Ghost records when the server is not configured or cannot be reached before records are received. (covers reqs 87, 91)
  - [x] 6.3 Send approve, exorcise, bury, and revive as real `resolve_ghost` actions when server access is available, then refresh rendered Ghost records through `list_ghosts` after a successful resolution. (covers reqs 88, 89)
  - [x] 6.4 Reject empty or whitespace-only burial reasons before calling `resolve_ghost`, and show validation feedback in the Inspector. (covers req 90)
  - [x] 6.5 Label actions as real or local preview based on server availability, show safe configured/unreachable notices without credential details, and retain received Ghost records while showing later MCP errors in the Inspector. (covers reqs 92, 93, 94)
  - [x] 6.6 Make `Rescan .kiro` refresh Ghost records through the same server-side `list_ghosts` path without writing repository files. (covers req 95)
  - [x] 6.7 Keep selection, animation, action-progress, availability-notice, and Inspector-error state in browser memory only. (covers req 96)
  - [x] 6.8 Add required `node:test` tests, run with `tsx`, for the server-only MCP client wrapper: credentials remain server-only, `list_ghosts` requests, all `resolve_ghost` actions, and post-action refresh behavior. Do not add a browser test framework. (covers reqs 85, 86, 87, 88, 89)
  - [x] 6.9 Add required `node:test` tests, run with `tsx`, for configured, unreachable, and not-configured city data paths; fallback mocks, real/local-preview labels, safe notices, pre-call burial validation, retained Ghost records with Inspector errors, Rescan refresh, and ephemeral UI state. Do not add a browser test framework. (covers reqs 90, 91, 92, 93, 94, 95, 96)
  - [x] 6.10 Expose revive only for buried Ghosts; approved and exorcised Ghosts have no actions, so departed Ghosts cannot render a Revive control. (covers req 97)
  - [x] 6.11 Require same-origin `application/json` requests for Ghost mutations and test origin, Referer, content-type, and burial-validation rejection paths. (covers req 98)
- [x] 7. Implement stale spec task ghosts.
  - [x] 7.1 Create a repository-contained Spec Task File discovery module that resolves candidates and accepts only `.kiro/specs/*/tasks.md` real paths inside the repository root. (covers req 99)
  - [x] 7.2 Parse every indented Unticked Task Line matching `- [ ]` from discovered task files. (covers req 100)
  - [x] 7.3 Obtain each parsed line's author time with per-line `git blame --line-porcelain` and exclude uncommitted lines from stale-task evaluation. (covers reqs 101, 102)
  - [x] 7.4 Read `HAUNTED_OFFICE_STALE_DAYS`, use a default of three days when absent, reject non-positive or non-whole-day values, and classify a task as stale only when its elapsed age is strictly greater than the threshold. (covers reqs 103, 104, 105)
  - [x] 7.5 Derive each stale-task Ghost's stable identity from its Spec Task File path and unticked task text without its line number. (covers req 110)
  - [x] 7.6 Reconcile stale lines into exactly one open `stale-task` Ghost with the required Specs building, current `tasks.md:<line>` source, and evidence limited to the task line and complete unticked-day count. (covers reqs 4, 106, 107, 108, 109)
  - [x] 7.7 Make repeated unchanged scans idempotent and update the matching Ghost source when unchanged task text moves within the same Spec Task File. (covers reqs 111, 112)
  - [x] 7.8 Exorcise only matching open stale-task Ghosts when their task is ticked or removed, while leaving matching buried Ghosts unchanged. (covers reqs 113, 114)
  - [x] 7.9 Add the `scan-stale` npm script and scanner entry point that reads `HAUNTED_OFFICE_STORE`, writes through the GhostStore per-path lock, and makes no network requests. (covers reqs 115, 116, 117)
  - [x] 7.10 Write required Node `node:test` and `fast-check` coverage using temporary Git fixture repositories with backdated committed task lines set through `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE`; cover contained discovery, indented parsing, per-line blame, uncommitted-line exclusion, default and configured thresholds, and strict threshold comparison. (covers reqs 99, 100, 101, 102, 103, 104, 105, 118, 119, 120)
  - [x] 7.11 Write required Node `node:test` and `fast-check` reconciliation coverage using temporary Git fixture repositories with backdated commits; cover stable identities, complete Ghost fields, idempotence, moved-line source updates, open-Ghost exorcism, and buried-Ghost preservation. (covers reqs 4, 106, 107, 108, 109, 110, 111, 112, 113, 114, 118, 119, 121)
  - [x] 7.12 Write required Node `node:test` and `fast-check` entry-point coverage using a temporary Git fixture repository to verify `HAUNTED_OFFICE_STORE`, shared GhostStore locking, and the absence of network requests. (covers reqs 115, 116, 117, 118)
- [x] 8. Prepare the four Crew profiles and their steering.
  - [x] 8.1 Create current Kiro V3 JSON profiles at `.kiro/agents/chief.json`, `.kiro/agents/scout.json`, `.kiro/agents/builder.json`, and `.kiro/agents/keeper.json`, with matching lower-case profile names and current-schema fields. (covers req 122)
  - [x] 8.2 Create `.kiro/steering/crew-chief.md`, `.kiro/steering/crew-scout.md`, `.kiro/steering/crew-builder.md`, and `.kiro/steering/crew-keeper.md` with `inclusion: manual`, original bounded role prompts, and profile resources for those files plus the shared product, tech, and decisions steering files. (covers reqs 123, 124, 125, 126, 127, 128, 137)
  - [x] 8.3 Configure each profile's least-privilege `tools` and `permissions.rules` for its role, prohibit write tools for Chief and Scout, limit Keeper to read tools and `list_ghosts`, permit Builder's task-scoped write and shell tools, and omit legacy `allowedTools`. (covers reqs 124, 125, 126, 127, 128, 129, 130, 131, 138)
  - [x] 8.4 Add an inline all-tools `PreToolUse` decision guard to every profile that invokes `npm --prefix server run decision-guard`. (covers req 132)
  - [x] 8.5 Configure every profile with placeholder-only remote haunted-office MCP entries using `${HAUNTED_OFFICE_MCP_URL}` and a Bearer authorization value containing `${HAUNTED_OFFICE_TOKEN}`, without literal or secret-looking values. (covers reqs 133, 134)
  - [x] 8.6 Add mandatory server `node:test` validation, with `fast-check` where profile inputs vary, for profile JSON and current fields, filenames and names, inline guards, manual steering resources, role tool policy, MCP placeholders, and secret absence. (covers req 135)
  - [x] 8.7 Add mandatory web test coverage that `discoverCity()` returns every Crew member from the four profile files. (covers req 136)
- [ ] 9. Kiro Crew App forwarder. (not attempted: needs a running Crew gateway and its event payloads are undocumented)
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

- [x] 12. Split the MCP bearer token into an Agent Token and a Resolver Token (issue #15).
  - [x] 12.1 Read both tokens in `readMcpServerConfig`, require both, and reject equal values. (covers req 261)
  - [x] 12.2 Resolve the caller's role in constant time, answer 401 before reading the body for an unknown token, and answer 403 for restricted tool calls with the Agent Token, with no tool run and no store change. (covers reqs 262, 263, 264, 266)
  - [x] 12.3 Register only the three allowed tools for the Agent Token role. (covers req 265)
  - [x] 12.4 Give the server-side MCP client an `agent` or `human` role, use `agent` in the guard and `human` in the sync script. (covers reqs 267, 268)
  - [x] 12.5 Make the web city's MCP client use `HAUNTED_OFFICE_RESOLVER_TOKEN` and fall back to local preview when it is missing. (covers reqs 268, 269)
  - [x] 12.6 Update `.env.example` and `server/README.md` to list both tokens, and keep `.kiro/` files on `${HAUNTED_OFFICE_TOKEN}` only. (covers reqs 267, 270)
  - [x] 12.7 (passed in CI on 2026-12-04, PR #34) Add mandatory `node:test` and `fast-check` tests: Agent Token gets 403 on both write tools with the store unchanged, sees three tools, Resolver Token gets all five, unknown tokens get 401, equal or missing tokens stop startup, no token appears in output. (covers reqs 261 to 270)
  - [x] 12.8 Add the README "Attacks we tried" table, each row linked to a test name, with the shell attempt (`HAUNTED_OFFICE_GUARD_FAIL_OPEN`, `HAUNTED_OFFICE_GUARD_MAINTENANCE`) tested and written as it behaves. (covers req 271)

- [x] 13. `npm run verify`: re-check the README's claims with no keys (issue #18).
  - [x] 13.1 Add `server/src/local-guard-server.ts`: an in-process guard server with a temporary store, random tokens, an `mcpCall` helper, decision seeding and cleanup. (covers reqs 272, 274)
  - [x] 13.2 (run on 2026-12-04: 9 PASS, and in CI) Add `server/src/verify.ts` with the claims in requirement 275, PASS or FAIL lines, exit code, and no token in output. (covers reqs 272, 273, 275, 276)
  - [x] 13.3 Add the root `package.json` with `verify` and `demo:haunt` scripts and the matching `server/package.json` scripts. (covers reqs 272, 279)
  - [x] 13.4 Add `.github/workflows/verify.yml` to run `npm run verify` on every pull request. (covers req 278)
  - [x] 13.5 Add the README "Verify in 5 minutes" section. (covers req 277)
- [x] 14. `npm run demo:haunt`: a labelled saboteur tries three violations (issue #16).
  - [x] 14.1 (run on 2026-12-04: 3 of 3 stopped) Add `server/src/demo-haunt.ts` with the three ordered attempts, labelled output and an honest note for the no-ghost self-protection case. (covers reqs 279, 280, 281, 282, 284)
  - [x] 14.2 Resolve the attempt-1 ghost with the Resolver Token and print the final ghost list. (covers req 283)
  - [x] 14.3 Add a short README section for the demo. (covers req 279)
  - [x] 14.4 Show the saboteur and its ghosts in the web city: `npm run demo:haunt:live` (task 29.1), checked in the running city on 2026-12-04. (covers reqs 285, 286)

- [x] 15. Shorten and group city Ghost labels.
  - [x] 15.1 Add a pure Ghost-label helper that derives bounded human labels without raw IDs. (covers reqs 139, 140, 141, 142)
  - [x] 15.2 Group open Ghost labels by building or Gate, and render a count badge with selected-or-hovered individual labels for groups. (covers reqs 143, 144, 145)
  - [x] 15.3 Use derived Ghost labels in the Keeper's log and building Inspector; retain the raw ID only in Ghost Inspector details and preserve accessible names. (covers reqs 146, 147)
  - [x] 15.4 Add Node `node:test` coverage for label derivation, truncation, ID omission, and label-group visibility. (covers reqs 139, 140, 141, 142, 143, 144)

- [x] 16. Add real Kiro Crew skills and show their Library buildings.
  - [x] 16.1 Add `explain-ghost` and `write-spec-task` `SKILL.md` files with documented YAML front matter and bounded Crew instructions. (covers reqs 148, 149, 150, 151)
  - [x] 16.2 Load `write-spec-task` only in Chief and `explain-ghost` only in Keeper using `skill://` resources. (covers req 152)
  - [x] 16.3 Add server Node `node:test` and existing `fast-check` profile coverage for skill front matter and exclusive profile loading. (covers req 154)
  - [x] 16.4 Add web Node `node:test` coverage for both real Keeper's Library skill buildings. (covers reqs 153, 154)

- [x] 17. Detect decision drift ghosts in committed code.
  - [x] 17.1 Parse guarded decisions, list only tracked files with `git ls-files`, and filter the required contained manifest, lockfile, and non-test source scope. (covers reqs 155, 156, 157)
  - [x] 17.2 Reconcile stable guard-and-file decision ghosts with Courthouse sources, source-free evidence, idempotent updates, exorcism, and buried-Ghost preservation. (covers reqs 158, 159, 160, 161, 162, 163, 164)
  - [x] 17.3 Add the local `scan-drift.ts` entry point using `HAUNTED_OFFICE_STORE` and the Ghost Store lock without network access, and document the owner-pending npm script. (covers reqs 165, 168)
  - [x] 17.4 Add Node `node:test` and `fast-check` temporary-Git-fixture coverage for included and excluded paths, idempotence, disappearance, burial preservation, and source-free evidence. (covers reqs 166, 167)

- [x] 19. Show sourced links between city buildings.
  - [x] 19.1 Extend the server-only city reader with contained Agent resource, Hook decision-guard, MCP-agent, and Ghost-source relation derivation that ignores unresolved and escaped references. (covers reqs 181, 182)
  - [x] 19.2 Add pure Node `node:test` fixtures for resolved, unresolved, and escaped relations. (covers reqs 181, 182, 191)
  - [x] 19.3 Draw selected-item relation curves, dim unrelated items, respect reduced motion and Hide labels, and expose clickable Inspector relation records. (covers reqs 183, 184, 185)
  - [x] 19.4 Add a pure Node `node:test` check for the selected-item visible-relations rule. (covers reqs 183, 191)

- [x] 20. Find source facts in the city.
  - [x] 20.1 Build a contained server-side index from discovered `.kiro/` Buildings and current Ghost facts with bounded source lines. (covers reqs 186, 187)
  - [x] 20.2 Add Node `node:test` fixture coverage for source containment, exact line numbers, and the line-length cap. (covers reqs 186, 187, 191)
  - [x] 20.3 Add the accessible header combobox with ranked, highlighted results, keyboard controls, empty state, and overlay layering. (covers reqs 188, 190)
  - [x] 20.4 Focus the selected Building and show its exact search match in the Inspector, with direct reduced-motion focus. (covers req 189)
  - [x] 20.5 Add Node `node:test` coverage for case-insensitive matching and ranking. (covers reqs 188, 191)
  - [x] 20.6 Fix the city-search overlay stacking and viewport bounds so results render above the explainer card, Inspector, toast, and dock. (covers reqs 188, 190)
  - [x] 20.7 Frame a selected search result in the free area between open overlays at district-scale distance, with pure framing tests for card and Inspector states. (covers req 189)
  - [x] 20.8 Show the selected source as Found above building facts and relations, and keep relations before associated Ghost records. (covers reqs 184, 189)
  - [x] 20.9 Deduplicate Ghost-cited source-line search results, retain a Ghost tag, and use stable result keys. Add Node `node:test` coverage. (covers reqs 186, 188, 191)

- [x] 18. Explain the city and connect an agent.
  - [x] 18.1 Place the responsive, fold-safe How Haunted Office works aside on the left, keep it open with wide Inspector and dock states, fold only narrow conflicts, reserve header and dock space with internal scroll, and shift wide camera framing while respecting reduced motion. (covers reqs 169, 170, 171, 172, 173, 174, 178, 180)
  - [x] 18.2 Add the server-rendered Connect page that reads current server scripts, repository MCP and hook files, and MCP server source; derive displayed environment names from the MCP placeholders and server source; render safe copyable setup, and omit an unavailable public README link. (covers reqs 175, 176, 177, 178)
  - [x] 18.3 Add Node `node:test` coverage for wide and narrow defaults, wide Inspector persistence and narrow folds, hydration-safe initial card markup, source-derived connection environment names, and configuration token redaction. (covers reqs 179, 180)

- [x] 21. Re-theme the city for readable Halloween dusk.
  - [x] 21.1 Record the moonlit-dusk design note and continued EARS requirements, including the contrast adjustment needed to meet the requested measurable palette thresholds. (covers reqs 192, 193, 194, 195, 196, 197, 198, 199, 200)
  - [x] 21.2 Define named root UI tokens and apply the two dark surfaces with cream primary text, accessible secondary text and placeholder, pumpkin headings, and candle code/focus tokens across city, Inspector, dock, Keeper's log, search, explainer, and Connect styles. (covers reqs 197, 198)
  - [x] 21.3 Define one typed scene palette and use it from Scenery, Buildings, Crew, Ghosts, Relations, CityScene, and district data for the brighter dusk materials. (covers reqs 193, 194, 199)
  - [x] 21.4 Render the sky gradient, edge-only fog, readable moonlight and ambient lighting, candle windows and grave lamps, and default-visible Building, district, and Crew labels. (covers reqs 192, 194, 195, 196)
  - [x] 21.5 Add pure WCAG and scene-palette coverage that reads the CSS rule token pairs used by the named components, the search placeholder, status pairs, material contrast pairs, and dusk luminance. (covers reqs 197, 198, 200)
  - [x] 21.6 Manually inspect the Whole city view at 2880×1624 and confirm all districts, Buildings, paths, water, and labels remain readable. (covers reqs 192, 195, 196)

- [x] 22. Keep city labels from overlapping.
  - [x] 22.1 Add the label-collision design note and continued EARS requirements. (covers reqs 201, 202, 203, 204)
  - [x] 22.2 Add a pure screen-space collision helper with stable priorities, small offsets, and guaranteed focused-label placement. (covers reqs 201, 204)
  - [x] 22.3 Project district, Building, and Crew label anchors through the camera and apply collision visibility, offsets, hover/focus reveals, and marker fallbacks. (covers reqs 201, 202)
  - [x] 22.4 Reveal all focused-district labels at focused zoom while preserving the existing Hide labels control. (covers req 203)
  - [x] 22.5 Add required Node `node:test` coverage for collision-free output, priority ordering, and deterministic passes. (covers req 204)

- [x] 23. Show file-derived content on Buildings.
  - [x] 23.1 Add continued EARS requirements and this bounded Building-content design note. (covers reqs 205, 206, 207, 208, 209, 210, 211)
  - [x] 23.2 Derive contained Spec task floors, task completion, cap plaque counts, Steering heights and decision lamps, Agent resource lights, and Skill H2 shelves in the server city reader. (covers reqs 205, 206, 207, 208)
  - [x] 23.3 Render the derived Building floors, windows, plaque, lamps, chimney lights, and shelves through the shared palette without motion. (covers reqs 205, 206, 207, 209)
  - [x] 23.4 Show the Spec task summary and real `tasks.md` path in the Inspector. (covers req 210)
  - [x] 23.5 Add Node `node:test` fixture-tree coverage for all derived counts, task states, caps, optional tasks, and malformed lines. (covers req 211)

- [x] 24. Add the fog of forgetting.
  - [x] 24.1 Add continued EARS requirements and a bounded fog design note with the Git containment, caching, and reduced-motion rules. (covers reqs 212, 213, 214, 217)
  - [x] 24.2 Derive contained, cached Git Last Touched facts and fog classifications for every Building with one threshold constant. (covers reqs 212, 213)
  - [x] 24.3 Render palette-backed fog volumes below labels and Ghosts, respecting the static reduced-motion state. (covers reqs 214, 217)
  - [x] 24.4 Add an enabled-by-default Fog dock toggle and Inspector Last touched Git facts. (covers reqs 215, 216)
  - [x] 24.5 Add mandatory Node `node:test` temporary-Git-fixture coverage with backdated commits for age, threshold classes, and uncommitted freshness. (covers req 218)

- [x] 25. Add the `.kiro/` time machine and its northern and southern outskirts.
  - [x] 25.1 Add the bounded Git timeline reader, HEAD-keyed cache, path containment, commit snapshots, rename/deletion facts, and cap. (covers reqs 219, 220, 221)
  - [x] 25.2 Add temporary-repository Node `node:test` coverage for added, renamed, deleted `.kiro/` paths and the 300-commit cap. (covers req 229)
  - [x] 25.3 Add timeline data to city responses and keep historical Building selection, live Now ghost/search facts, and Inspector As-of context in memory. (covers reqs 221, 222, 223)
  - [x] 25.4 Render the accessible slider, markers, selected commit facts, and reduced-motion-aware Play control above the dock. (covers reqs 224, 225)
  - [x] 25.5 Render palette-backed Old town ruins, Timeline road milestones, dirt-road links, and selected-commit navigation. (covers reqs 226, 227)
  - [x] 25.6 Extend ring ground, camera, Whole city framing, shadow coverage, and district focus controls without changing the label collision policy. (covers req 228)
  - [x] 25.7 Add Node `node:test` coverage for time selection helpers and historical/current Building filtering. (covers reqs 221, 222, 224, 225)
  - [x] 25.8 Add a Node `node:test` import-boundary check that rejects `server-only`, `node:child_process`, and `node:fs` anywhere under a `"use client"` module graph. (covers req 239)

- [x] 26. Add traceability bridges and the Code district.
  - [x] 26.1 Parse contained requirement and `covers req` task links into source-cited trace records, then use bounded, HEAD-cached `execFile` Git history to locate ticking commits and their in-scope source files. (covers reqs 230, 231, 232, 236)
  - [x] 26.2 Add Node `node:test` temporary-Git-fixture coverage for link parsing, ticking-commit detection, code-file filtering, and an untraced task. (covers req 238)
  - [x] 26.3 Render grouped Code district source buildings, east river crossing, road link, ring bounds, Whole city framing, shadows, labels, and focus control using the typed palette. (covers reqs 233, 237)
  - [x] 26.4 Show clickable Inspector Trace records for requirements, Spec tasks, and Code buildings; draw selected trace bridge lines from Planning office to source buildings with a static reduced-motion state. (covers reqs 234, 235)

- [x] 27. Ask the Keeper and add the western Docs quarter.
  - [x] 27.1 Move browser-safe time-machine types and helpers to a module with no server-only or Node imports, keep Git reads server-only, and add the client-import boundary test. (covers req 239)
  - [x] 27.2 Build a contained shared context index and ranked `search_context` MCP tool with auth, scope, line cap, limit, and read-only registration. (covers reqs 240, 241, 242, 243)
  - [x] 27.3 Permit Keeper context search in its profile, skill, steering, and profile validation without granting resolution capability. (covers req 243)
  - [x] 27.4 Render Docs quarter, its real Markdown buildings, roads, watchtower, ring framing, and focus control using the typed palette. (covers req 242, 246)
  - [x] 27.5 Add the Ask the Keeper panel and a reduced-motion-safe watchtower-to-results tour that keeps cited lines in the Inspector. (covers reqs 244, 245)
  - [x] 27.6 Add Node `node:test` coverage for context-tool auth, scope, limit, ranking and browser tour order. (covers req 248)

- [x] 28. Polish the outskirts ring after Whole city inspection.
  - [x] 28.1 Add bounded no-wrap labels and collision-aware Old town ruin placement, including same-commit ruins. (covers req 249)
  - [x] 28.2 Make hidden-label base markers low-priority, bounded per district, and excluded by visible label rectangles. (covers req 250)
  - [x] 28.3 Put the Time machine in the dock as a wide second row and a narrow expandable Time control. (covers req 251)
  - [x] 28.4 Place every occupied ring area in compact grids, group Code roots into blocks, and frame the occupied ring in the free Whole-city viewport. (covers reqs 252, 254)
  - [x] 28.5 Preserve complete Ghost count badge text with the bounded label treatment. (covers req 253)
  - [x] 28.6 Add `node:test` coverage for label/marker collisions, compact grids, and free-area Whole-city framing; verify the 2880×1624 view and HTTP city and Connect responses. (covers req 255)
  - [x] 28.7 Keep the dock within the laptop and large-viewport height budgets, with one scrollable District row, trailing toggles, and Time collapsed by default. (covers reqs 256, 257)
  - [x] 28.8 Measure the dock to reserve the How it works card and city canvas, and fold the card at short heights. (covers req 258)
  - [x] 28.9 Reject hidden-label markers inside every visible label rectangle, including the Gate district label. (covers req 259)
  - [x] 28.10 Derive Whole-city free-area framing from the measured dock and left-card reserve, with pure laptop and large-viewport budget and framing tests. (covers req 260)

- [x] 29. Show the saboteur in the city, catch split guard words, and run every test in CI (issue #16).
  - [x] 29.1 Add `npm run demo:haunt:live`: connect to the running server, sync decisions, run the three attempts, and leave the ghost open. (covers reqs 285, 286)
  - [x] 29.2 Match guards against a copy of the tool input with shell quotes and backslashes removed, with tests for five split forms and one unrelated package. (covers req 287)
  - [x] 29.3 Start the MCP server under tsx as well as node, so `npm run dev` listens. (covers req 288)
  - [x] 29.4 Run the server tests, the web tests and the web build in CI. (covers req 289)

- [x] 30. Link a blocked action to its ghost in the city.
  - [x] 30.1 Print `Open it in the city: <url>?ghost=<id>` from the guard when `HAUNTED_OFFICE_CITY_URL` is http or https, with tests. (covers req 290)
  - [x] 30.2 Open the linked ghost's Inspector once it is loaded, with a pure `linkedGhostId` helper and tests. (covers req 291)
  - [x] 30.3 Fix: accept ghost actions from a city served on 127.0.0.1 or behind a proxy, where Next.js reports `localhost`; keep rejecting other sites, with tests. (covers req 292)

- [x] 32. Notify owners and consume one approved retry.
  - [x] 32.1 Record the short decision-notification and single-use approval design, then add continued EARS requirements. (covers reqs 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331)
  - [x] 32.2 Persist canonical action fingerprints and one-use approval timestamps; deduplicate open matching Ghosts, retain cited checked-input evidence, and restrict Guard Hook documentation and read-only exceptions to their safe scopes. (covers reqs 324, 325, 326, 327, 328)
  - [x] 32.3 Add the server Node `node:test` end-to-end Guard Hook fixture with Agent and Resolver roles, one-pass approval, third-attempt block, and read-only MCP assertion. (covers req 331)
  - [x] 32.4 Poll Ghosts, provide safe audio, toast, title, Notify me notification behavior, and the MCP-backed decision inbox through existing routes. (covers reqs 320, 321, 322, 323)
  - [x] 32.5 Make rendered Ghosts accessible buttons and use the district focus-target mapping; add web Node `node:test` coverage for polling, notification state, inbox actions, Ghost activation, and focus mapping. (covers reqs 329, 330, 331)

- [x] 33. Scope approvals and notify owners beyond the city tab.
  - [x] 33.1 Record the approval-scope, owner-notification, timestamp, and surface design and continued EARS requirements. (covers reqs 332, 333, 334, 335, 336, 337, 338, 339, 340, 341)
  - [x] 33.2 Replace full-input fingerprints with injected-clock, expiring one-use approval scopes and source-cited new Ghost timestamps. (covers reqs 332, 333, 334, 339)
  - [x] 33.3 Add the non-blocking MCP-server notifier with macOS argv delivery, narrow webhook formats, local-only HTTP validation, and safe failure logging. (covers reqs 335, 336, 337)
  - [x] 33.4 Retain real decision inbox fields and use the documented hook envelope with explicit surface fallback. (covers reqs 339, 340)
  - [x] 33.5 Document owner notification and surface configuration in server and Connect guides, then add server and web Node tests for scopes, expiry, notifier isolation, secrecy, mapping, and surface handling. (covers reqs 338, 341)

- [x] 34. Group header utilities in Settings.
  - [x] 34.1 Add continued EARS requirements and a bounded Settings-menu design. (covers reqs 342, 343, 344, 345, 346, 347)
  - [x] 34.2 Replace the three header utility buttons with an accessible inline-SVG Settings menu that preserves notification permission flow, Sound state, and read-only rescan behavior. (covers reqs 342, 343)
  - [x] 34.3 Implement mutual exclusion with Needs your decision, keyboard and outside-click dismissal, viewport-bounded palette styling, and last-rescan display. (covers reqs 344, 345, 346)
  - [x] 34.4 Add Node `node:test` coverage for Settings menu state transitions, decision-inbox exclusion, and permission labels. (covers req 347)

- [x] 35. Add a workflow recipe so the Rail yard has a real building.
  - [x] 35.1 Add `.kiro/workflows/decision-review.workflow.json`. (covers reqs 303, 304)
  - [x] 35.2 Add a `node:test` check of the recipe shape. (covers req 305)
- [x] 36. Mark the saboteur's ghosts in the city (issue #16). The live demo itself is task 29.1.
  - [x] 36.1 Show a "Demo, saboteur" tag in the inspector for session `demo-haunt`. Built and type-checked; not yet seen in a browser. (covers req 302)
- [x] 37. `npm run replay`: replay git history through the guard (issue #17).
  - [x] 37.1 Build payloads from a commit: file writes and added dependencies. (covers reqs 294, 296)
  - [x] 37.2 Run the payloads through `GhostStore.checkApproval` offline and count commits. (covers reqs 293, 295, 299)
  - [x] 37.3 Print the result and method, add `--include-docs` and `--json`, and add the root and server scripts. (covers reqs 297, 298, 300)
  - [x] 37.4 Add the three-commit fixture test. (covers req 301)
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
    { "id": 8, "tasks": ["3.1"] },
    { "id": 9, "tasks": ["3.2"] },
    { "id": 10, "tasks": ["3.3"] },
    { "id": 11, "tasks": ["3.4"] },
    { "id": 12, "tasks": ["3.5"] },
    { "id": 13, "tasks": ["3.6"] },
    { "id": 14, "tasks": ["3.7"] },
    { "id": 15, "tasks": ["3.8"] },
    { "id": 16, "tasks": ["3.9"] },
    { "id": 17, "tasks": ["3.10"] },
    { "id": 18, "tasks": ["3.11"] },
    { "id": 19, "tasks": ["3.12"] },
    { "id": 20, "tasks": ["3.13"] },
    { "id": 21, "tasks": ["3.14"] },
    { "id": 22, "tasks": ["3.15"] },
    { "id": 23, "tasks": ["3.16"] },
    { "id": 24, "tasks": ["4.1"] },
    { "id": 25, "tasks": ["4.2"] },
    { "id": 26, "tasks": ["4.3"] },
    { "id": 27, "tasks": ["4.4"] },
    { "id": 28, "tasks": ["4.5"] },
    { "id": 29, "tasks": ["4.6"] },
    { "id": 30, "tasks": ["4.7"] },
    { "id": 31, "tasks": ["4.8"] },
    { "id": 32, "tasks": ["4.9"] },
    { "id": 33, "tasks": ["4.10"] },
    { "id": 34, "tasks": ["4.11"] },
    { "id": 35, "tasks": ["6.1"] },
    { "id": 36, "tasks": ["6.2"] },
    { "id": 37, "tasks": ["6.3"] },
    { "id": 38, "tasks": ["6.4"] },
    { "id": 39, "tasks": ["6.5"] },
    { "id": 40, "tasks": ["6.6"] },
    { "id": 41, "tasks": ["6.7"] },
    { "id": 42, "tasks": ["6.8"] },
    { "id": 43, "tasks": ["6.9"] },
    { "id": 44, "tasks": ["7.1"] },
    { "id": 45, "tasks": ["8.1"] },
    { "id": 46, "tasks": ["8.2"] },
    { "id": 47, "tasks": ["8.3"] },
    { "id": 48, "tasks": ["8.4"] },
    { "id": 49, "tasks": ["8.5"] },
    { "id": 50, "tasks": ["8.6", "8.7"] },
    { "id": 51, "tasks": ["9"] },
    { "id": 52, "tasks": ["10"] },
    { "id": 53, "tasks": ["11.1"] },
    { "id": 54, "tasks": ["11.2"] },
    { "id": 55, "tasks": ["11.3"] },
    { "id": 56, "tasks": ["11.4"] },
    { "id": 57, "tasks": ["11.5"] },
    { "id": 58, "tasks": ["11.6"] },
    { "id": 59, "tasks": ["11.7"] },
    { "id": 60, "tasks": ["11.8"] },
    { "id": 61, "tasks": ["11.9"] },
    { "id": 62, "tasks": ["11.10"] },
    { "id": 63, "tasks": ["11.11"] },
    { "id": 64, "tasks": ["11.12"] },
    { "id": 65, "tasks": ["11.13"] },
    { "id": 66, "tasks": ["11.14"] },
    { "id": 67, "tasks": ["11.15"] },
    { "id": 68, "tasks": ["11.16"] },
    { "id": 69, "tasks": ["11.17"] },
    { "id": 70, "tasks": ["11.18"] },
    { "id": 71, "tasks": ["11.19"] },
    { "id": 72, "tasks": ["11.20"] },
    { "id": 73, "tasks": ["11.21"] },
    { "id": 74, "tasks": ["11.22"] },
    { "id": 75, "tasks": ["11.23"] },
    { "id": 76, "tasks": ["11.24"] },
    { "id": 77, "tasks": ["7.2"] },
    { "id": 78, "tasks": ["7.3"] },
    { "id": 79, "tasks": ["7.4"] },
    { "id": 80, "tasks": ["7.5"] },
    { "id": 81, "tasks": ["7.6"] },
    { "id": 82, "tasks": ["7.7"] },
    { "id": 83, "tasks": ["7.8"] },
    { "id": 84, "tasks": ["7.9"] },
    { "id": 85, "tasks": ["7.10"] },
    { "id": 86, "tasks": ["7.11"] },
    { "id": 87, "tasks": ["7.12"] },
    { "id": 88, "tasks": ["15"] },
    { "id": 89, "tasks": ["16"] },
    { "id": 90, "tasks": ["17"] },
    { "id": 91, "tasks": ["18"] },
    { "id": 92, "tasks": ["12.1"] },
    { "id": 93, "tasks": ["12.2", "12.3"] },
    { "id": 94, "tasks": ["12.4", "12.5", "12.6"] },
    { "id": 95, "tasks": ["12.7"] },
    { "id": 96, "tasks": ["12.8"] },
    { "id": 97, "tasks": ["13.1"] },
    { "id": 98, "tasks": ["13.2"] },
    { "id": 99, "tasks": ["13.3", "13.4", "13.5"] },
    { "id": 100, "tasks": ["14.1"] },
    { "id": 101, "tasks": ["14.2", "14.3"] },
    { "id": 102, "tasks": ["35.1"] },
    { "id": 103, "tasks": ["35.2"] },
    { "id": 104, "tasks": ["36.1"] },
    { "id": 105, "tasks": ["37.1"] },
    { "id": 106, "tasks": ["37.2"] },
    { "id": 107, "tasks": ["37.3"] },
    { "id": 108, "tasks": ["37.4"] }
  ]
}
```
