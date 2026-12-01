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
- [ ] 12. Split the MCP bearer token into an Agent Token and a Resolver Token (issue #15).
  - [x] 12.1 Read both tokens in `readMcpServerConfig`, require both, and reject equal values. (covers req 139)
  - [x] 12.2 Resolve the caller's role in constant time, answer 401 before reading the body for an unknown token, and answer 403 for restricted tool calls with the Agent Token, with no tool run and no store change. (covers reqs 140, 141, 142, 144)
  - [x] 12.3 Register only the three allowed tools for the Agent Token role. (covers req 143)
  - [x] 12.4 Give the server-side MCP client an `agent` or `human` role, use `agent` in the guard and `human` in the sync script. (covers reqs 145, 146)
  - [x] 12.5 Make the web city's MCP client use `HAUNTED_OFFICE_RESOLVER_TOKEN` and fall back to local preview when it is missing. (covers reqs 146, 147)
  - [x] 12.6 Update `.env.example` and `server/README.md` to list both tokens, and keep `.kiro/` files on `${HAUNTED_OFFICE_TOKEN}` only. (covers reqs 145, 148)
  - [ ] 12.7 (written, not yet run: npm is blocked in the agent sandbox) Add mandatory `node:test` and `fast-check` tests: Agent Token gets 403 on both write tools with the store unchanged, sees three tools, Resolver Token gets all five, unknown tokens get 401, equal or missing tokens stop startup, no token appears in output. (covers reqs 139 to 148)
  - [x] 12.8 Add the README "Attacks we tried" table, each row linked to a test name, with the shell attempt (`HAUNTED_OFFICE_GUARD_FAIL_OPEN`, `HAUNTED_OFFICE_GUARD_MAINTENANCE`) tested and written as it behaves. (covers req 149)
- [ ] 13. `npm run verify`: re-check the README's claims with no keys (issue #18).
  - [x] 13.1 Add `server/src/local-guard-server.ts`: an in-process guard server with a temporary store, random tokens, an `mcpCall` helper, decision seeding and cleanup. (covers reqs 150, 152)
  - [ ] 13.2 (written, not yet run) Add `server/src/verify.ts` with the claims in requirement 153, PASS or FAIL lines, exit code, and no token in output. (covers reqs 150, 151, 153, 154)
  - [x] 13.3 Add the root `package.json` with `verify` and `demo:haunt` scripts and the matching `server/package.json` scripts. (covers reqs 150, 157)
  - [x] 13.4 Add `.github/workflows/verify.yml` to run `npm run verify` on every pull request. (covers req 156)
  - [x] 13.5 Add the README "Verify in 5 minutes" section. (covers req 155)
- [ ] 14. `npm run demo:haunt`: a labelled saboteur tries three violations (issue #16).
  - [ ] 14.1 (written, not yet run) Add `server/src/demo-haunt.ts` with the three ordered attempts, labelled output and an honest note for the no-ghost self-protection case. (covers reqs 157, 158, 159, 160, 162)
  - [x] 14.2 Resolve the attempt-1 ghost with the Resolver Token and print the final ghost list. (covers req 161)
  - [x] 14.3 Add a short README section for the demo. (covers req 157)
  - [ ]* 14.4 Show the saboteur and its ghosts in the web city. Needs a visual check, so it is not started. (not covered)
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
    { "id": 88, "tasks": ["12.1"] },
    { "id": 89, "tasks": ["12.2", "12.3"] },
    { "id": 90, "tasks": ["12.4", "12.5", "12.6"] },
    { "id": 91, "tasks": ["12.7"] },
    { "id": 92, "tasks": ["12.8"] },
    { "id": 93, "tasks": ["13.1"] },
    { "id": 94, "tasks": ["13.2"] },
    { "id": 95, "tasks": ["13.3","13.4","13.5"] },
    { "id": 96, "tasks": ["14.1"] },
    { "id": 97, "tasks": ["14.2","14.3"] }
  ]
}
```
