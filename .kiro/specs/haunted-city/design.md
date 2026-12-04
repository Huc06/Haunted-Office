# Design: Haunted city

## Overview
Haunted Office turns real `.kiro/` items into city buildings and shows ghosts for unresolved, sourced repository problems. The city data is derived on the server; browser-only state such as camera, animation, selection, labels, and local-preview history remains ephemeral.

## Architecture
A Next.js server-side reader scans real `.kiro/` items and produces safe derived city data for the browser. Before the remote MCP server is available, ghost controls run as a labelled local preview with in-memory history only; afterward, every ghost action uses the shared MCP server.

## Components and Interfaces
The city renderer draws buildings only for discovered `.kiro/` items, districts, original Crew figures, and sourced ghosts. The inspector and Keeper's log display derived item and ghost facts. The local-preview control interface supports approve, exorcise, bury, and revive, requires a reason to bury, and does not persist or call MCP.

### Ghost label presentation
`web/src/lib/ghost-label.ts` derives a presentational label from a Ghost without changing the shared schema or persisted records. A stale-task Ghost uses its task number from evidence and its `tasks.md:line` source, or `Stale task` when no number is present. Other Ghosts use the source basename and line. The helper truncates labels to 40 characters with an ellipsis and never uses the raw Ghost ID.

The city groups open Ghosts by their discovered building, with unmatched Ghosts grouped at the Gate. A group with several Ghosts has one count badge and renders each short label only while that Ghost is selected or hovered. A single Ghost, and each separate Graveyard plot, retains its short label. The existing Hide labels control hides both types of label. Keeper's log and building Inspector records use the same derived label. The Ghost Inspector alone retains the full ID in a copyable `ID` detail row. HTML label and Ghost-specific control accessible names include the derived label.

## Data Models
The existing Ghost schema is shared by the server and `web/`. It requires a `source` in `file:line` form, associates a ghost with a `.kiro/` building path or the Gate fallback, and records its status, available actions, and optional burial reason. Local-preview history exists only in memory until reload.

## Ghost store
The Node 22 TypeScript store lives in `server/`. One shared TypeScript Ghost schema is the source of truth for the server and `web/`. The store persists ghost records and burial reasons in an atomic plain JSON file; it does not use a database or external store. It serializes in-process mutations by resolved store file path so concurrent transitions cannot overwrite one another. Every ghost needs a valid `file:line` source. Valid transitions are `open` to `approved`, `exorcised`, or `buried`, and `buried` to `open` on revive. Each transition derives the allowed actions from the shared policy for its resulting type and status. A ghost that leaves `buried` has no burial reason. Burial requires a non-empty reason. Ephemeral UI state is never stored.

## MCP server
Task 3 adds one Node 22 MCP server using a pinned version of the official `@modelcontextprotocol/sdk`. It exposes Streamable HTTP. The server listens on plain HTTP: development always binds `127.0.0.1`, while production binds the configured host for platform TLS termination; when both TLS path variables are set, production serves HTTPS itself. The port and Ghost Store file path come from environment variables. The store file stays uncommitted.

Every request needs a bearer token in the `Authorization` header. The server compares it with the environment token in constant time. Missing or invalid credentials return HTTP 401 before any tool runs. The server never logs the header or either token. It never writes a token to a repository file.

`HAUNTED_OFFICE_TOKEN` is required at startup; `PORT`, `HAUNTED_OFFICE_STORE` (default `server/data/ghosts.json`), and `HAUNTED_OFFICE_HOST` configure the listener and store. `HAUNTED_OFFICE_TLS_CERT` and `HAUNTED_OFFICE_TLS_KEY` are optional PEM file paths that must be set together for process-managed HTTPS.

Recorded decisions share the Ghost Store snapshot in a `decisions` array at version 2; a version-1 snapshot reads as an empty decisions array. Decision and Ghost writes use the same per-path lock and atomic replacement.

`check_approval` normalizes a guard when it records the decision and stores that normalized form with the original guard. Normalization applies Unicode NFKC, locale-independent `toLowerCase()`, whitespace collapsing, and trimming. A normalized guard must have at least three characters. To check a Proposed Tool Action, the server recursively collects object keys and string, number, and boolean values from `toolInput`; it does not serialize the input as JSON. It matches the normalized guard against the normalized tool name, each collected key or value, and the recursively collected input values joined with spaces so a guard can span fields. The check rejects inputs deeper than 32 levels or containing more than 10,000 collected values with a validation error before it can report a non-match. A match writes one open decision Ghost on the source path with a short tool-call summary, submitted surface and session, and the action policy for an open decision Ghost.

`.kiro/settings/mcp.json` points clients to the remote HTTPS endpoint. Its URL and `Authorization` header use Kiro's `${VARIABLE_NAME}` environment-variable syntax, so it never contains a literal token or production URL.

The MCP tools use JSON inputs and outputs:

- `list_ghosts` takes `{}` and returns `{ ghosts: Ghost[] }`. It reports a store error if records cannot be read.
- `resolve_ghost` takes `{ id: string, action: "approve" | "exorcise" | "bury" | "revive", reason?: string }` and returns `{ ghost: Ghost }`. It calls `GhostStore.transition` directly. It reports `NOT_FOUND`, `VALIDATION`, `TRANSITION`, or store errors. A `bury` action needs a non-empty `reason`.
- `record_decision` takes `{ guard: string, reason: string, source: string }` and returns `{ decision: RecordedDecision }`. It records a guarded decision only when `source` has a non-empty file portion and a positive line number after its final colon. It reports `VALIDATION` or store errors.
- `check_approval` takes `{ toolName: string, toolInput: unknown, surface: "ide" | "cli" | "web" | "crew", session: string }` and returns `{ matched: boolean, reason?: string, source?: string, ghostId?: string }`. It reports whether the proposed action matches a recorded decision. On a match, it creates a decision Ghost from the recorded `file:line` source and the submitted `toolInput`, then returns its reason and ID. It reports `VALIDATION` or store errors. A later task 4 hook uses this result to block the matching action.

All tools return the HTTP authentication failure above before tool-specific errors. `resolve_ghost` uses the shared store, so a completed transition has the same status for every surface. The decision tools establish the contract for later `decisions.md` and hook work. Task 3 does not add that hook or the file.

## Two-role MCP tokens
Issue #15. One token used to unlock all six tools, so anything running with an agent's environment could call `resolve_ghost approve` on the ghost that had just blocked it. The server now has two roles.

- **Agent Token** (`HAUNTED_OFFICE_TOKEN`, unchanged name): `list_ghosts`, `list_decisions`, `check_approval`, and `search_context`. The decision guard hook and every Crew profile get only this one.
- **Resolver Token** (`HAUNTED_OFFICE_RESOLVER_TOKEN`): all six tools. Only human surfaces get it: the city's server-side MCP client, the decision sync script and the IDE.

Startup fails if either token is missing or both are equal. Each request is matched against the two tokens in constant time, using the existing SHA-256 digest comparison. No match gives 401 before the body is read. For an Agent Token request the handler reads the body (limit 1 MiB), parses the JSON-RPC message or batch, and answers 403 with a JSON-RPC error if any `tools/call` names `resolve_ghost` or `record_decision`. The tool never runs and the store is untouched. The parsed body is then passed to the transport. A role-specific tool server also registers only the four allowed tools for the Agent Token, so `tools/list` does not show the other two. The server-side MCP client takes a role: `agent` sends `HAUNTED_OFFICE_TOKEN` and cannot call `record_decision`; `human` sends `HAUNTED_OFFICE_RESOLVER_TOKEN`. The guard uses `agent`; the sync script and the web client use `human`.

What this does not stop: an agent that can read the Resolver Token from the environment or from a file it can open. The Resolver Token must never be in `.kiro/`, agent profiles or the agent's shell environment. The README "Attacks we tried" table records exactly what each attempt does today, including the attempts that are not blocked.

## Verify and demo scripts
Issues #18 and #16. Both run the real decision guard and the real MCP request handler against an in-process server, so they check the code that ships.

A shared helper `server/src/local-guard-server.ts` starts `createMcpRequestHandler` on `127.0.0.1` port 0 with a temporary store, a random Agent Token and a random Resolver Token (`crypto.randomBytes`). It returns the endpoint, an agent environment (`HAUNTED_OFFICE_MCP_URL`, `HAUNTED_OFFICE_TOKEN`), a human environment (`HAUNTED_OFFICE_MCP_URL`, `HAUNTED_OFFICE_RESOLVER_TOKEN`), a small `mcpCall` helper that returns the HTTP status and JSON body, and a `close` function that removes the temporary directory. It seeds the server by reading `.kiro/steering/decisions.md` through `synchronizeDecisionFile` with the `human` client.

`npm run verify` (root `package.json`, which runs `npm --prefix server run verify`) is `server/src/verify.ts`. It runs the claims in requirement 275 in order, prints `PASS <claim>` or `FAIL <claim>: <short reason>`, never prints a token, and sets the exit code. CI (`.github/workflows/verify.yml`) installs `server/` with `npm ci` and runs it on Node 22.

`npm run demo:haunt` is `server/src/demo-haunt.ts`. The saboteur is a demo-only character: every line starts with `[saboteur, demo only]`. Attempt 1 sends `npm install better-sqlite3` through the guard and expects exit 2 and a ghost ID. Attempt 2 sends a write to `server/src/decision-guard.ts` and expects exit 2 from self-protection, with no ghost, and the script says so. Attempt 3 calls `resolve_ghost approve` on the attempt-1 ghost with the Agent Token and expects HTTP 403 with the ghost still open. Then the script plays the human: it resolves the ghost with the Resolver Token and prints the ghost list.

Not in this task: the saboteur figure and its ghosts in the web city. The city only reads the repository and the live store, and it has no way to show a demo-only character yet. That needs its own task and a visual check.

## Replay, saboteur tag and workflow recipe
Issues #17 and #16, and the empty Rail yard.

**Replay.** `server/src/replay.ts` is offline. It reads `.kiro/steering/decisions.md` from the repository being replayed, loads each entry into a `GhostStore` that lives in a temporary directory, and calls `checkApproval` for each synthesized payload. The match is the same substring test the live hook uses, so replay and the guard cannot drift apart. History comes from `git log --no-merges --reverse --format=%H` and `git show --format= --unified=0 <sha>`, both run with `execFile` and argument arrays. For each commit it builds one `fs_write` payload per touched non-Markdown file whose `content` is the added lines, plus one `npm install <name>` payload per dependency added to a `package.json` (a file write alone would never contain a package name in its path). A commit counts once. The result prints the count, the hits and the method, and warns that decisions recorded after the fact make this a hindsight replay. A low number on our own repository is expected, since it has one decision, and is not tuned.

**Saboteur tag.** `GhostPanel` shows a "Demo, saboteur" tag when `ghost.session === "demo-haunt"`. No schema change. The live run itself is task 29.1 (`npm run demo:haunt:live`), which already existed when this was merged: `demo:haunt --live` skips the throwaway server and calls the configured server with the two tokens from the environment, leaves the attempt-1 ghost open, and prints that ghost's id so the recording can show it in the city. Of the three attempts, one creates a ghost, one is stopped by self-protection (no ghost) and one gets HTTP 403. That is the point of the demo: they stop at three different layers.

**Workflow recipe.** `.kiro/workflows/decision-review.workflow.json` has one input, `base`, and two steps. A `wf-planner` step reads `.kiro/steering/decisions.md`, inspects `git diff <base>...HEAD`, and lists each place a guard word appears in added lines with `file:line`. A `semantic_reviewer` step independently checks each listed hit against the diff and reports which are real. Both steps are read-only and the final output is a list with `file:line` for each real hit. A server test checks the recipe shape against the rules in the Kiro workflow documentation: unique step ids, every bare template variable declared, no `{{previous.output}}` in the first node, bundled agents only. The recipe has not been run: running it needs a Kiro session with workflows enabled.

**Not built: the Kiro Crew App forwarder (task 9).** The Crew SDK documentation describes a Python client and dashboard hooks that need a running Crew gateway. Nothing here can be exercised without one, and the event payloads are undocumented, so writing it blind would be guessing.

## City actions through MCP
The browser never receives `HAUNTED_OFFICE_MCP_URL` or `HAUNTED_OFFICE_RESOLVER_TOKEN`. A server-only Next.js module, called only by route handlers or Server Actions, uses those environment variables to invoke the MCP endpoint. Browser responses omit both credentials.

When MCP access is configured and reachable, the server-side city data path calls `list_ghosts` and renders its returned records. Approve, exorcise, bury, and revive are labelled as real actions and invoke `resolve_ghost` with the selected Ghost ID, action, and, for burial, the reason. A local pre-call check rejects an empty or whitespace-only burial reason and shows validation feedback without invoking MCP. After a successful resolution, the server refreshes through `list_ghosts` and the city renders the returned Ghost records. Only buried Ghosts expose revive; approved and exorcised Ghosts expose no actions, so departed Ghosts never render a Revive control.

`POST /api/ghosts` accepts only `application/json` requests whose `Origin`, or `Referer` when `Origin` is absent, has the same origin as the request URL. This limits cross-site form and script submissions, but is not authentication; deployments require real authentication and authorization before public exposure.

When MCP access is unconfigured or unreachable before Ghost records are received, the city uses fallback mock Ghost records. Every action is labelled **local preview**, the city shows an availability notice stating only that MCP is not configured or unreachable, and no credential details appear in the UI. If `list_ghosts` or `resolve_ghost` fails after records have already been received, the city retains those records and shows the resolution error in the Inspector without changing the affected Ghost.

`Rescan .kiro` refreshes server Ghost records through the same server-side `list_ghosts` path. Selection, action progress, animation, availability notice, and Inspector error state remain ephemeral browser memory.

## Decision guard
Task 4 builds on the `record_decision` and `check_approval` MCP tools from task 3. `.kiro/steering/decisions.md` documents one guarded decision per non-comment line in the simple `guard | reason` format. Its first decision is `better-sqlite3 | Do not add a database dependency to the local build.` Each decision source is its own line in that file.

A small server-side synchronizer parses non-comment decision lines and calls `record_decision` with the guard, reason, and source `.kiro/steering/decisions.md:<line>`. Before recording, it lists or otherwise inspects recorded decisions and skips an entry with the same guard and source, so re-syncing an unchanged line retains exactly one recorded decision.

`.kiro/hooks/decision-guard.json` uses Kiro’s documented v1 hook JSON format with an all-tools matcher. The guard reads the hook JSON payload from standard input and immediately exits 0 only for the short explicit Kiro read-only list: `read_file`, `grep_search`, `file_search`, and `list_directory`. It checks every other tool by invoking remote `check_approval` at `HAUNTED_OFFICE_MCP_URL` with `HAUNTED_OFFICE_TOKEN` solely in the bearer `Authorization` header. A matching response exits 2 and prints the returned reason and ghost ID. A non-match exits 0.

Before contacting the server, the guard blocks a write, edit, delete, move, or shell action that targets `.kiro/hooks/**`, the decision source, server manifests and TypeScript configuration, `server/node_modules/**`, a tested constant list of the guard's direct and transitive `server/src/` imports, or any `.npmrc`. It resolves paths one segment at a time from the canonical repository root, or from `/` for an absolute path. Before each segment, including `..`, it canonicalizes an existing current prefix with `realpathSync.native`. It calls `lstatSync` for each segment. For a symlink, it resolves the `readlinkSync` target relative to the link directory and continues through that target even when its final target does not exist. It treats more than 40 symlink hops and any `..` after a missing prefix as protected. It also preserves a text-first result resolved through the nearest existing ancestor and blocks when either result is protected. This prevents dangling or chained symlinks from hiding a protected target. It lower-cases repository-relative paths on darwin and win32 before comparison. Shell command tokens use the same resolver and protected-path check. `HAUNTED_OFFICE_GUARD_MAINTENANCE=1` in the hook process environment is the only self-protection override; it allows the action and writes a clear warning that self-protection is disabled.

The request has a five-second timeout. Unreachable servers and timeouts may exit 0 when `HAUNTED_OFFICE_GUARD_FAIL_OPEN=1`. Missing `HAUNTED_OFFICE_MCP_URL` or `HAUNTED_OFFICE_TOKEN` also exits 0 in that mode with a clear “guard not configured” warning. Without fail-open, missing configuration blocks. Configuration failures other than missing credentials, malformed or error responses, and MCP `isError` results always exit 2. Neither script persists, logs, or prints the token.

Shell self-protection is a lexical check of command text. Variables, globs, `cd`, and generated paths can bypass it. Real protection needs OS-level read-only permissions on guard files or a guard that runs outside the agent's writable workspace. That is future work.

## Crew agents

Task 8 will add four Kiro CLI custom-agent JSON profiles: `.kiro/agents/chief.json`, `.kiro/agents/scout.json`, `.kiro/agents/builder.json`, and `.kiro/agents/keeper.json`. Each filename stem and current-schema JSON `name` is respectively `chief`, `scout`, `builder`, or `keeper`, matching the four lower-case stems that `web/src/lib/city-reader.ts` discovers. The profiles use the current Kiro IDE 1.0 / CLI V3 fields `name`, `description`, `prompt`, `tools`, `resources`, `hooks`, `mcpServers`, and `permissions.rules`; they do not use the legacy `allowedTools` field.

Each profile explicitly includes its dedicated `.kiro/steering/crew-<name>.md` resource, whose front matter is `inclusion: manual`, and the shared `.kiro/steering/product.md`, `.kiro/steering/tech.md`, and `.kiro/steering/decisions.md` steering resources. Chief plans and splits spec tasks and never writes implementation code. Scout performs read-only repository exploration and may run `npm --prefix server run scan-stale`. Builder implements only ticked-off spec sub-tasks in `server/` and `web/` and runs tests. Keeper invokes only the haunted-office MCP `list_ghosts` tool to explain Ghosts with their `file:line` source and never invokes Ghost-resolution tools.

Every profile applies least privilege. Chief and Scout exclude write capability. Keeper exposes read tools and only the `list_ghosts` MCP tool. Builder exposes write and shell tools only when necessary for its permitted task work. Builder may write only under `server/src/`, `server/test/`, `web/src/`, `web/test/` and spec `tasks.md` files, is denied writes to `package.json`, lockfiles, `tsconfig.json`, guard sources and `.kiro/` configuration, and may run only the exact test and build scripts, so it cannot redefine an npm script and then run it. Builder still runs tests it wrote, so this is defence in depth, not a sandbox; the boundary for guard files remains OS-level read-only permissions, as for the guard itself. Each profile contains a current array-form inline `PreToolUse` hook with matcher `.*` and action command `npm --prefix server run decision-guard`, ensuring every visible tool call passes the decision guard. Each profile repeats the remote haunted-office MCP URL and Authorization-header shape using only `${HAUNTED_OFFICE_MCP_URL}` and `${HAUNTED_OFFICE_TOKEN}` environment placeholders, never literal secrets.

Server-side validation uses Node `node:test` and `fast-check` where varied profile inputs make property testing useful. The tests load all four JSON profiles and validate valid JSON, name and filename stem, current-schema fields, universal inline guard, manually included steering resources, least-privilege tool policy, MCP environment placeholders, and secret absence. Web tests verify city Crew discovery returns all four profiles.

## Crew skills

Task 16 adds two repository-local Kiro skills in `.kiro/skills/`. Each has a direct `SKILL.md` file with YAML front matter: a lowercase hyphenated `name` exactly matching its directory and a non-empty `description`. This is the documented Kiro skill shape and gives the existing city reader two real Keeper's Library buildings without adding reader code.

`explain-ghost` is loaded only by Keeper through `skill://.kiro/skills/explain-ghost/SKILL.md`. It directs Keeper to retrieve one Ghost through haunted-office MCP `list_ghosts`, open the exact cited `file:line`, quote only that source line, explain whether it is a stale task or guarded decision, and name the owner's approve, exorcise, and bury-with-reason options. It never resolves a Ghost or invents a source.

`write-spec-task` is loaded only by Chief through `skill://.kiro/skills/write-spec-task/SKILL.md`. It directs Chief to write continued-number EARS requirements and small tasks that cite those requirements, to call for Node `node:test` and `fast-check` coverage, and to leave unfinished work unchecked. Scout and Builder load no skill resource.

Server profile tests parse the two `SKILL.md` front-matter blocks without a new parser dependency, confirm the matching name and non-empty description, and assert the exact skill-resource assignments for all four profiles. Existing `fast-check` profile coverage also checks the resource assignment. The web city-reader test asserts both concrete skill building records.

## Stale task ghosts
A server-side Stale Task Scanner runs locally through `npm run scan-stale`. It discovers every repository-local `.kiro/specs/*/tasks.md` whose resolved path remains inside the repository root, and makes no network requests. It recognizes every line matching any indentation followed by `- [ ]`, then obtains that line's author time with `git blame --line-porcelain`. Uncommitted lines are excluded.

The scanner reads a positive whole-day `HAUNTED_OFFICE_STALE_DAYS` value, defaulting to three days when absent. A task is stale only when its elapsed age is strictly greater than that threshold. For each stale line, it creates or updates exactly one open `stale-task` Ghost with a stable ID derived from the spec task-file path and unticked task text, excluding the line number. The Ghost haunts `.kiro/specs/<name>`, cites `.kiro/specs/<name>/tasks.md:<line>`, and has evidence exactly equal to the task line followed by ` (unticked for N days)`, where N is the number of complete elapsed days. Evidence never includes any other file content. Repeated scans are idempotent; moving an unchanged task line updates its source. When a stale task is ticked or removed, its matching open Ghost is exorcised. A matching buried Ghost remains buried and is never reopened.

The scanner writes through the existing GhostStore to the same `HAUNTED_OFFICE_STORE` file as MCP and uses GhostStore's resolved per-path lock. Tests use Node's `node:test` and `fast-check` in temporary Git repositories. They create committed task lines with backdated `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE`, and cover indentation, uncommitted lines, default and configured thresholds, strict threshold handling, stable IDs after moves, idempotent scans, open-Ghost exorcism, and buried-Ghost preservation.

## Decision drift ghosts
A local Decision Drift Scanner finds guarded decisions already present in committed code. It reads `.kiro/steering/decisions.md` through the existing Decision File parser, then invokes `git ls-files` with `execFile` and argument arrays. It only evaluates tracked package manifests and lockfiles, plus `.ts`, `.tsx`, `.js`, `.mjs`, and `.cjs` files outside test directories. It excludes `.kiro/`, `docs/`, Markdown, test files, fixtures, `node_modules`, and build output. Every candidate is resolved and read only when its real path stays inside the real repository root.

For each guard token found in an eligible file, the scanner selects its matching line and reconciles one `decision` Ghost whose stable ID is a hash of the guard and repository-relative file path. It haunts the Courthouse building `.kiro/steering/decisions.md`, cites the guard line in that decision file, and has evidence exactly `<file>:<line> uses <guard> (<reason>)`. The evidence never quotes source content. Repeated scans are idempotent and a moved match updates only the evidence line reference. A missing match exorcises its corresponding open drift Ghost. Buried drift Ghosts remain untouched, whether or not their match remains. The scanner uses `HAUNTED_OFFICE_STORE`, GhostStore's per-path lock, and no network request.

`server/src/scan-drift.ts` is deliberately invoked with `cd server && npx tsx src/scan-drift.ts`; the owner must approve any future npm `scan-drift` script. Node `node:test` and `fast-check` tests use temporary Git repositories to verify included and excluded paths, idempotence, reconciliation, burial preservation, and source-free evidence.

## How Haunted Office works and connection

Task 18 adds a client-side `HowItWorks` aside over the **left** side of the city, opposite the Inspector. The server and first client render use identical card markup; CSS presents the compact `How Haunted Office works` pill at 900 pixels wide or less until an effect measures the viewport after mount. The card opens above 900 pixels and otherwise starts as that pill. On wide screens it remains open when the Inspector opens or the dock expands, so both panels stay visible. At 900 pixels or less, opening the Inspector or expanding the dock folds the card to its pill so at most one panel is open. The card is bounded below the header and above the dock with internal scrolling. While it is open on a wide screen, the camera target shifts left to keep Planning office and Residential clear of the card; reduced motion applies the target directly without animation. The card uses only current behavior: server-side `.kiro/` discovery, source-cited decision-guard and stale-task Ghosts, the existing decision-drift scanner, shared-MCP owner actions, and the rendered city landmarks. Its only primary navigation points to `/connect`; a README link is rendered only for a configured public repository URL.

`/connect` remains a Server Component. A server-only data helper reads `server/package.json`, `.kiro/settings/mcp.json`, `.kiro/hooks/decision-guard.json`, and `server/src/mcp-server.ts` from the repository root. It derives agent environment names from the `${...}` placeholders in the MCP file and derives server names from the environment reads in MCP server source, then renders the build/start command and agent setup from those results. It renders the actual configuration shape after replacing any literal authorization value or process environment value with placeholders. A small client Copy button receives only already-sanitized serializable text and writes it to the browser clipboard. Node tests exercise the pure card fold helper, source-derived environment-name display, and connection-data redaction without reading or exposing the process token.

## City relations and search

Task 19 extends the existing server-only city reader with a derived relation graph. The reader starts from discovered Building IDs and parses only contained Agent JSON, Hook JSON, and current Ghost source paths. A `file://` or `skill://` Agent resource is normalized to a repository-relative path and is accepted only when it resolves to one discovered steering or skill building. MCP names are matched only against the discovered Harbor pier IDs. The decision guard relation is present only when a Hook command names the decision guard and the real decisions steering Building exists. A Ghost source is split at its final colon and matched to a discovered Building path. References outside the real repository, malformed references, and undiscovered targets have no relation.

The browser receives `relations` and `searchEntries` in `CityData`; it does not receive filesystem access. A selected Building, Crew member, or Ghost obtains related building IDs from the graph. The scene draws static thin Catmull-Rom curves for those targets and reduces the opacity of unrelated city items. The Inspector uses the same graph to present plain relation facts and selection controls. Labels never control relation-line visibility.

Task 20 builds the search index during discovery. It indexes only text in discovered `.kiro/` Buildings: specification `requirements.md`, `tasks.md`, and heading lines in `design.md`; steering headings and lines with decision entries called out; Agent name and description JSON values; Skill front matter; and current Ghost labels and evidence. Each entry retains its actual repository-relative `file:line`, target Building ID, and one trimmed 160-character line. Search is a pure client-side substring filter over this server-derived data. It tokenizes whitespace-separated query words, ranks exact phrase matches first, then headings, decisions, and requirement lines, then all other matches, and caps results at 20. The selected result is ephemeral UI state passed to the Inspector as the exact matched source line.

## Halloween dusk palette

Task 21 replaces the unreadable night treatment with a moonlit dusk scene. A sky dome transitions from `#2b2147` above to `#4a3a6e` at the horizon. Fog starts at 70 world units, beyond the city edge, so no district loses readable lighting. The ground is `#44583c`, the dirt paths are `#8a7458`, and water is `#2f6f73`. The requested `#4f6447` plot target is adjusted to `#536b4b`: the requested ground and plot values differ by only 1.20:1, below the required 1.3:1, while the adjusted plot keeps the intended moss tone and reaches 1.32:1 from ground and path. The Graveyard uses a distinct bluish-grey plot.

Warm `#d8cdbf` walls, bright kind-specific roofs, and `#ffd36b` emissive windows remain readable under a lilac-sky/moss-ground hemisphere light, ambient fill, and strong cool directional moonlight. The key requested roof tones are brightened only where their raw contrast would miss the 1.5:1 acceptance threshold. Ghosts use glowing `#e9e2ff` and remain brighter than the city. Grave lamps keep warm point lights. Building, district, and Crew labels are enabled by default and use a dark-plum `#241a33` card, cream `#f6ecd9` text, and a one-pixel light border.

UI surfaces are limited to dark plum `#241a33` and `#2e2142`. Card bodies and legends, Inspector, dock, Keeper's log, search input and dropdown, and Connect sections use cream primary text, `#d9cbe8` secondary text, pumpkin `#ff8a1f` headings, and candle-yellow `#ffd36b` code and focus tokens. `web/src/lib/palette.ts` owns the typed procedural palette. The contrast test reads the declared root tokens and the component CSS rules that use them, so changing a named panel to a light surface with light text fails. It also measures all ground/path/plot and roof/plot acceptance pairs and asserts a city-area mean luminance between `0.08` and `0.18`, the documented dusk range. Optional flicker and pulse effects remain omitted.

## Label collision policy

Task 22 keeps city labels legible without adding persistent UI state. A client-side scene helper projects each district, Building, and Crew label anchor through the active Three camera into canvas screen coordinates, then passes stable rectangle estimates to a pure collision function. Districts have the highest priority, followed by currently hovered or focused items, then Crew and Buildings. The function sorts priority and stable ID, tries small deterministic offsets for each candidate, expands offsets for an explicitly revealed label, and returns the retained IDs and offsets. It never reads the DOM or stores camera data.

Whole-city collision results hide conflicting lower-priority Building and Crew labels, leaving a small palette-backed marker at the corresponding object. Hovering or selecting the object raises its label above ordinary labels. District focus marks every item in that district for reveal; the focused camera distance has the same effect. The pass still makes collision-free placement before a label is rendered. The existing Hide labels control bypasses all label cards and markers. Ghost labels retain their existing grouping policy and are not changed by this task.

## Building content

Task 23 gives each Building visible facts from its own contained file. The server-only city reader derives a typed content record while it already reads repository-contained files; the browser receives counts, task states, and bounded measurements but never reads files. A Spec parses only non-indented, complete checkbox task lines from its real `tasks.md`. It reserves one architectural floor when no valid task exists, caps visible task floors at twelve, and records the number above that cap for a small `+N` plaque. Checked tasks light their windows candle-yellow, ordinary unchecked tasks keep dark windows, and optional unchecked tasks use dim windows. The Inspector reports the completed and total valid top-level task counts with the concrete tasks file path.

A Steering Building receives a bounded height based on non-empty lines; `decisions.md` also receives one lamp for each valid `guard | reason` decision line. Agent homes receive one chimney light per string item in their parsed `resources` array. Skill libraries receive one shelf per ATX H2 heading in `SKILL.md`. Malformed checkbox, decision, JSON, and heading forms do not create counts or geometry. Building components consume these server-derived records only, use `scenePalette` for every material, and add no animation, so reduced motion already renders their final state. Node fixture tests cover normal, capped, optional, and malformed inputs without reading outside fixture roots.

## Fog of forgetting

Task 24 derives a bounded `lastTouched` record for every Building while the server-only city reader discovers its real source file. The record contains the newest available author timestamp, a short committed SHA, elapsed whole days, and a fog classification. `FOG_AGE_THRESHOLDS_DAYS` is the sole threshold constant: under seven days has no fog, seven through thirty has light fog, and more than thirty has thick fog. A dirty source file always reports the current time and no committed SHA, so local work is immediately fresh.

The reader invokes Git only through Node `execFile` with argument arrays, a timeout, and the resolved repository root as its working directory. It never asks Git about an escaped path. Results are memoized by `HEAD` plus file path, while dirty status is checked on every discovery, preventing repeated blame/log work for an unchanged commit but keeping local edits current. A file-level `git log -1` provides the newest file commit author time and short SHA; the reader falls back to porcelain line blame when necessary to recover an author time. Failed or unavailable Git reads leave the Building without Last Touched data or fog rather than inventing a date.

`FogVolumes` renders translucent palette-backed ellipsoid volumes at each eligible Building. It is inserted before Buildings and Ghosts in the scene, uses depth writing disabled, and remains below label and Ghost geometry, so it never hides either. Light and thick classes differ in scale and opacity. The dock holds the ephemeral Fog switch, enabled on first render. Fog has no persisted state. In reduced-motion mode the volumes do not animate; ordinary mode uses a slow drift. Building Inspector facts present the date, elapsed days, and short SHA as Git-derived text.

Node `node:test` coverage creates temporary repositories through `execFile`, commits files with `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE`, then validates exact whole-day ages, classification boundaries, and a dirty file as fresh. No browser filesystem or Git access is introduced.

## Error Handling
The store rejects an invalid source or unsupported transition without replacing the JSON file. A bury request without a non-empty reason is rejected without changing the Ghost record.

## Correctness Properties

### Property 1: Source validation preserves stored records

**Validates: Requirements 40, 41**

For every invalid Ghost source, validation returns an error and leaves stored Ghost records unchanged.

### Property 2: Ghost transitions preserve status rules and derived fields

**Validates: Requirements 44, 45, 46, 47, 48, 49, 50, 51**

For every supported Ghost action, the stored Ghost reaches the named status with the actions allowed for its resulting type and status. A revived Ghost has no burial reason. For every unsupported action, the stored Ghost record remains unchanged.

### Property 3: JSON-store round trip preserves records

**Validates: Requirements 42**

For every valid set of Ghost records and burial reasons, reading the JSON file after a successful write reproduces the same records and reasons.

### Property 4: Concurrent transitions preserve every change

**Validates: Requirements 52**

For every set of concurrent transitions targeting distinct Ghost records in the same store file, the final snapshot contains every resulting transition.

## Testing Strategy
Use Node's built-in `node:test` runner and pinned `fast-check` for property tests against temporary JSON store files. Test source validation, transitions, derived actions, burial-reason removal, rejection without writes, concurrent transitions, and JSON-store round trips.

## First slice (target Nov 22)
1. Courthouse: `.kiro/steering/decisions.md` with one guarded decision, one guard per line.
2. Guard post: `.kiro/hooks/decision-guard.json`, a `PreToolUse` hook on write and shell tools. It posts `tool_input` to our server and exits 2 on a match.
3. Gate: remote MCP server in `.kiro/settings/mcp.json` with `list_ghosts`, `resolve_ghost`, `check_approval`, `record_decision`.
4. City: reads the repo's `.kiro/` and draws one building per item. The ghost appears on the Courthouse. Buttons call the same server.

Not in the slice: Rail yard, library visuals.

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

### City detail

- **Motion.** Unless reduced motion is requested, every open ghost gently bobs and a selected ghost gains a ground ring. Approve and exorcise fly the ghost off with a burst ring before it disappears; bury flies it to the Graveyard before it appears there. District or ghost focus moves the camera with damping. With `prefers-reduced-motion: reduce`, camera, ghost, action, and scenery movement render directly at their final states.
- **Gate and scenery.** A Gate ghost tethers to the district where its missing building would be. Geometry, materials, and lights make the Plaza fountain, Harbor moving canal water and boats, roads with centre dashes, Plaza paving tiles, soft contact shadows, round trees, blossom trees, Gate queue pads, and one lit grave lamp for each buried ghost. There are no scenery assets. Eight procedural building shapes are distinct across the building kinds.
- **Controls.** The top bar has City, Gate, Graveyard, and Keeper's log tabs with live ghost counts. `Rescan .kiro` is read-only server discovery that writes no repository files. The bottom dock is collapsible and has District focus, Whole city, and Hide labels controls. `H` collapses or expands the dock, and keyboard controls show visible focus.
- **Inspector and Keeper's log.** Selection opens the Inspector for a building, Crew figure, district, or ghost. A building shows its path, kind, and ghosts; a district shows its buildings and ghost count; a Crew figure shows its matching agent file path; and a ghost shows its source, evidence, surface, session, status, and per-ghost local-preview history. Keeper's log lists local-preview actions and buried ghosts and offers a local-preview Revive action for each buried ghost. Previews are visibly labelled, require a non-empty bury reason, make no MCP call or persistent change, and disappear on reload; after the MCP server exists, actions use it.
- **Boundaries.** Draw buildings only for real discovered `.kiro/` items, Crew only when matching agent definition files exist, and ghosts only with `file:line` sources. Camera, motion, labels, dock, focus, and preview state are ephemeral. Crew figures and ghosts are original characters only.

## `web/` first task
One procedural building with four ghosts from `web/src/data/ghosts.mock.json`. Click a ghost to see source, evidence, surface, session and status. There is no server call. Ghost controls are labelled local preview. Their results are in memory only. Bury requires a reason. Covers requirements 8, 11, 14 and 15.

## Demo loop
An agent in Kiro CLI tries the forbidden change, the hook blocks it, a ghost appears, someone resolves it from the city or the IDE, the agent retries and follows the decision.

## Time machine and outskirts

Task 25 adds a server-only timeline reader. It resolves the repository root, reads `HEAD`, and caches one bounded timeline per HEAD. The reader calls `git log --name-status --follow --format` through `execFile` argument arrays with a timeout and the repository root as `cwd`; parsed entries are restricted to `.kiro/` names. It retains the newest 300 matching commits, each with a SHA, short SHA, author date, subject, and added, modified, deleted, or rename changes. Existence is reconstructed incrementally so every timeline entry owns the exact `.kiro/` paths present after that commit. Current Building records are filtered against that path set when the client scrubs history. Deleted and renamed-away paths are emitted as Old town ruins tied to the removing commit; they are visual history records, never normal Buildings.

The client keeps time selection in memory as a timeline array index, with Now as the final endpoint. Its slider and Timeline road stones select the same index. A selected history point filters normal Buildings, labels the Inspector `As of <short SHA>`, and uses historical Ghost slices only when store timestamps are available; otherwise Ghosts remain a now-only fact. Search retains current server-derived data. Play advances one commit at a time and stops at Now; reduced motion disables playback while direct selection changes state instantly. Ordinary motion uses a short fade-and-rise entry for newly visible historic Buildings.

Old town sits north of the core as palette-backed outlined ruin silhouettes. Timeline road sits along the south edge with one interactive milestone per retained commit. Both have procedural dirt-road connections to the core and are optional District focus targets. The ring extends shared ground, camera framing, shadow coverage, and whole-city bounds; existing label collision policies remain the authority for visible labels.

## Traceability bridges and Code district

Task 26 adds a server-only traceability reader. It parses real top-level requirement lines and task lines in each contained `.kiro/specs/*/` directory. A task contributes only when its line includes `covers req N` or `covers reqs N, M`; the parsed requirement number, task ID, source `file:line`, text, and checkbox state remain derived facts. For every traced task, the reader runs `git log -G` with argument arrays against that Spec's `tasks.md`, examines candidates in chronological order, and selects the first commit whose parent has that task unchecked and whose version has it ticked. It obtains each selected commit's short SHA and subject, then uses `git show --name-only` to keep only files under `server/src/`, `server/test/`, `web/src/`, and `web/test/`. The reader never reads a Git-reported source path and caches all trace data by HEAD.

The city renders each reached source path once in an east-side Code district, grouped by its real source-root folder. The district is separated from the core by a procedural river and connected from Planning office by palette-backed bridge decks and dirt paths. Code buildings are trace-derived source facts rather than `.kiro/` buildings. Their labels are source basenames, and the existing collision policy still controls their labels. The ring ground, camera bounds, Whole city framing, contact shadows, and dock focus controls include the east district.

## Keeper context, Docs quarter, and watchtower

Task 27 uses one shared pure context-index module for the web city and MCP server. It accepts only already-contained source records and applies the existing whitespace-token substring filter: exact phrases rank first, then headings, decisions, and requirements, then other matching lines, with stable file, line, kind, and text tie breaks. The server-only reader collects `.kiro/` sources under the existing city-search rules, real Markdown files below `docs/`, and only the repository-root `README.md`. Each candidate resolves below the real repository root before it is read. It emits the actual matching `file:line`, trims returned text to 200 characters, and never reads another repository path. `search_context` validates a one-through-200-character query and a one-through-20 result limit, uses the normal MCP bearer gate, and has `readOnlyHint: true`.

Docs quarter is a west-side ring district. Each discovered Markdown file has one derived documentation building and its own `file:line` search records. The Keeper watchtower is the south-west starting landmark for a tour, not a file-derived building. Dirt roads join both west-side areas to the core, while ground, camera bounds, contact shadows, Whole city framing, dock focus, and labels continue to use the shared palette and collision policy. The city keeps Ask the Keeper state in memory. The panel returns only cited indexed lines, with no generated answer and no LLM call. Tour visits those results in ranking order, first focusing the watchtower, then selecting each result building with the exact line held in the Inspector. Reduced motion applies every focus directly.

The Keeper remains read-only. Its profile permits `@haunted-office/search_context` next to its existing read-only MCP tool and neither tool resolves Ghosts. The merged Agent/Resolver split gives `search_context` to both tokens: it is the fourth Agent Token tool, and Resolver Tokens retain access to all six tools.

A client-import boundary test follows relative and `@/` imports from every `"use client"` source and rejects any reachable `server-only`, `node:child_process`, or `node:fs` import. Server MCP tests cover auth, scope, limit, and ranking. Web tests cover tour order and reduced-motion direct steps.

A requirement search match, the task list in a Spec Inspector, and a Code district building each choose a trace in browser memory. The Inspector displays clickable `file:line` requirement and task records followed by clickable short-SHA commit records and source-file records. The same selected trace draws static bridge lines from the owning Planning office building to reached Code buildings. These lines use the typed palette and have no motion, so reduced-motion users receive the final state.

## Outskirts polish

Task 28 keeps the existing district-first label policy while treating every visible HTML card and marker as a collision participant. Labels use a shared bounded card treatment: a readable minimum width, `white-space: nowrap`, hidden overflow, and an ellipsis. Old town labels use the same treatment at a low anchor immediately above each ruin. Their screen rectangles include the commit-specific ruin ID, so two deletions from one commit can retain separate placements.

The collision pass receives marker candidates after districts, visible labels, and explicitly revealed labels. Markers carry their Building district and base world position. It accepts only a bounded number in each district, never accepts one for a visible Building label, and rejects it if its small screen rectangle intersects an accepted label rectangle. The scene renders accepted markers at the Building base, removing the old roof-height fallback that could land inside label cards.

The Time machine becomes a second dock row on wide screens. The dock owns its full height and the row order, so District focus remains above the time controls. At narrow widths a Time button toggles that row in the same browser-memory state as the dock. No motion is introduced, so reduced-motion behavior stays final-state only.

## Decision notification and one-use approval

Task 29 keeps Ghost records authoritative in the shared MCP store. The browser polls the existing `/api/ghosts` reader every three seconds while visible and every fifteen seconds while hidden. It retains a browser-memory set of observed open decision IDs so only newly seen Ghosts trigger owner-facing cues. After a user gesture, and only when Sound is enabled, a short oscillator-and-gain Web Audio chime may play once per five seconds. The same new Ghost creates an in-page Review toast, updates the tab title from the current open-decision count, and, after an explicit Notify me click grants permission, creates a hidden-tab system notification. Notifications contain only the derived label and decision reason, use the Ghost ID as the replacement tag, and focus, select, and inspect that Ghost on click. The header inbox reads the same current Ghost collection and executes existing mutation-route actions, so it survives reloads through the shared store.

## Approval scopes and server owner notifications

Task 30 replaces exact-input approval fingerprints with a SHA-256 approval scope. The scope serializes only `{ decisionId, actionKind, targets }`: write/edit tools use sorted canonical repository-relative declared path targets, shell tools use a normalized program plus subcommand and any repository paths found in the command, and all others use the normalized tool name. `npm i` canonicalizes to `npm install`, so both spellings share a scope. The store keeps the scope hash, `approvedAt`, and `usedAt`, not raw scope input. An approved scope has one use before `APPROVAL_WINDOW_MS` expires; expired, used, exorcised, and buried records cannot pass. Open decision Ghosts deduplicate by scope.

`check_approval` returns its result immediately after the store mutation. Only a newly-created decision Ghost schedules the MCP-server-owned notifier with `void`; notifier errors are logged as a fixed safe message and never delay, reject, or change approval checks. The notifier derives a short label, decision reason, source, surface, and City URL, but never handles tool input, evidence, file text, or credentials. macOS receives title and body through `osascript` argv. Webhooks allow HTTPS, plus HTTP only at localhost or 127.0.0.1, and format narrow payloads for Slack, Discord, ntfy, or JSON. The Guard Hook does not import the notifier.

Every newly-created Ghost records `createdAt`. The web client validates and retains that optional field so the decision inbox reads actual reason, time, and surface from MCP records. Kiro's documented hook envelope supplies `tool_name`, `tool_input`, and `session_id`, but no reliable source-surface field. The guard honours explicit payload `surface`, then `HAUNTED_OFFICE_SURFACE=cli|ide`, and otherwise records `ide`.

A matching check stores no proposed input. It canonicalizes recursively normalized input with sorted object keys and combines it with the normalized tool name before SHA-256 hashing. A decision Ghost carries only that hash and an optional `usedAt` timestamp in the store. Resolving an open Ghost with `approve` makes that hash eligible for exactly one later check. The eligible check records `usedAt` and returns non-match atomically. Exorcise and bury have no allowance effect. An already-open decision Ghost with the same hash is reused. The hook classifies a surface as CLI only from explicit CLI payload/environment evidence, IDE from explicit IDE evidence, and otherwise preserves IDE compatibility. Its explicit bypass list includes the read-only Haunted Office tools in bare, engine-prefixed, and MCP-qualified forms.

The 3D renderer overlays each Ghost with a semantic button. Keyboard and pointer activation run the same selection and Inspector-opening path. District focus controls resolve through one testable district-to-camera-target map rather than raw display text.

Ring positioning uses one pure compact-grid helper. It computes rows and columns from item count and an available rectangle. Code files first form small source-root blocks, then each block uses the same compact grid. Building labels remain the existing filename-derived labels and CSS truncates them rather than altering source facts. Whole-city framing derives its bounds from the core and every occupied ring area, then calculates distance against the visible free viewport after the left card reserve. Wide Whole city adds sufficient left/right room for the Docs quarter and Keeper watchtower to remain outside the left card. Ghost badges use the shared no-wrap treatment so their count text remains whole.

### Compact bottom UI and measured free canvas

The bottom dock has one control row by default. District buttons occupy an independently horizontally scrollable strip. Whole city, Hide labels, Fog, Time, and the dock-collapse control remain together at its end. Time begins closed in browser memory. Opening it adds only one slim row: the range input, Play button, and bounded current-commit label. The dock uses the same bounded 120-pixel laptop and 140-pixel large-viewport budget as the pure helper, with its own scroll fallback rather than growing over the city.

`Dock` reports its rendered height through `ResizeObserver`. `CityView` applies that measured value to both the city canvas bottom edge and the How it works card clearance. The card scrolls internally when its content is taller than that available space. Height below 760 pixels folds the card from its initial CSS render, avoiding a short first-frame overlap before browser measurement.

The free-viewport helper subtracts header, legend, dock, and dock gap before deriving camera aspect. It reserves the actual left-card width only while the card is open. The Whole-city framing helper uses that aspect and reserve for both laptop and large CSS viewport checks. Marker placement uses the same retained visible-label rectangles as the label pass, including districts, so no fallback dot may enter the Gate label or any other visible label card.

## Header settings menu

Task 31 condenses the owner utilities without moving the title, source search, Keeper entry, city tabs, or the prominent decision inbox control. `CityView` stores one `"settings" | "inbox" | null` header-overlay value, so opening either control closes the other before it can occupy the same right-side space. Settings remains browser-memory state.

The inline SVG gear is a named `Settings` button. Its small anchored `role="menu"` uses the existing dark-plum surfaces, cream text, pumpkin focus treatment, and bounded viewport width. Notifications maps the browser values `granted`, `denied`, and `default` to the plain owner states `allowed`, `blocked`, and `not asked`; it calls `Notification.requestPermission()` only from its click handler. Sound keeps the existing Web Audio mute state. Rescan retains its existing read-only city route and records only the successful rescan time for display.

While Settings is open, its button exposes `aria-expanded`. Native button activation covers Enter and Space, Arrow keys cycle the menu items, Tab follows the natural focus order, Escape restores focus to Settings, and a document pointer handler closes the menu only when its target lies outside the settings control. The right-anchored menu width is capped by the viewport at laptop and wide-desktop sizes. The decision inbox shares mutual-exclusion state, so their panel rectangles cannot overlap.
