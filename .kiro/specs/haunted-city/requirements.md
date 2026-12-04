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
- **MCP Server**: the server that exposes shared Ghost Store tools through MCP.
- **MCP Endpoint**: the Streamable HTTP URL exposed by the MCP Server.
- **Production Environment**: an environment that is not configured for development.
- **Development Environment**: an environment configured for local development.
- **Bearer Token**: the credential supplied in an HTTP `Authorization` header.
- **Constant-Time Comparison**: a credential comparison whose duration does not vary with matching credential prefixes.
- **Recorded Decision**: a decision stored by `record_decision` with a source.
- **Proposed Tool Action**: the tool name and input submitted to `check_approval`.
- **Decision File**: `.kiro/steering/decisions.md`, a line-based list of guarded decisions.
- **Decision Synchronizer**: the component that records Decision File lines through `record_decision`.
- **Guard Hook**: the Node PreToolUse hook that checks proposed tool actions.
- **Tool Payload**: the PreToolUse request JSON read from standard input.
- **Guard Server**: the MCP Endpoint contacted by the Guard Hook.
- **Guard Fail-open Setting**: the `HAUNTED_OFFICE_GUARD_FAIL_OPEN` environment variable.
- **Stale Task Scanner**: the server-side component that evaluates Spec Task Files for stale Unticked Task Lines.
- **Spec Task File**: a file whose repository-relative path matches `.kiro/specs/*/tasks.md`.
- **Unticked Task Line**: a line containing `- [ ]` after zero or more indentation characters.
- **Line Author Time**: the author timestamp returned for one committed line by `git blame --line-porcelain`.
- **Stale Threshold**: the duration represented by the positive whole-day value in `HAUNTED_OFFICE_STALE_DAYS`, or three days when that environment variable is absent.
- **Stale Task Ghost**: a Ghost whose type is `stale-task`.
- **Stale Task Identity**: the stable Ghost identifier derived from a Spec Task File path and Unticked Task Line text without the line number.
- **Unticked Day Count**: the number of complete 24-hour periods elapsed since a Line Author Time.
- **Scan-Stale Script**: the npm script named `scan-stale` that runs the Stale Task Scanner.
- **Stale Task Scanner Test Suite**: the automated tests for the Stale Task Scanner.
- **Git Fixture Repository**: a temporary Git repository used only by Stale Task Scanner tests.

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
12. WHEN the Guard Server is unreachable, exceeds a five-second response limit, or returns an error, THE Guard Hook SHALL block the action with exit code 2 and print that the guard server could not be reached.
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

53. WHERE the Production Environment is active, THE MCP Server SHALL expose one remote Streamable HTTP MCP Endpoint through HTTPS.
54. WHERE the Development Environment is active, THE MCP Server SHALL accept HTTP MCP Endpoint requests only from localhost.
55. THE MCP Server SHALL expose `list_ghosts`, `resolve_ghost`, `check_approval`, and `record_decision` through the MCP Endpoint.
56. WHEN an MCP Endpoint request includes a Bearer Token, THE MCP Server SHALL compare the Bearer Token with the environment-supplied token using a Constant-Time Comparison.
57. IF an MCP Endpoint request has a missing or invalid Bearer Token, THEN THE MCP Server SHALL return HTTP 401 before running a tool.
58. THE MCP Server SHALL exclude Bearer Tokens and environment-supplied tokens from application logs.
59. THE MCP Server SHALL exclude Bearer Tokens and environment-supplied tokens from repository-tracked files.
60. WHEN the MCP Server starts, THE MCP Server SHALL obtain the listening port and Ghost Store file path from environment variables.
61. THE Ghost Store SHALL persist Ghost records in an uncommitted file at the configured Ghost Store file path.
62. WHEN a Surface invokes `resolve_ghost`, THE MCP Server SHALL apply the Ghost status transition through the shared Ghost Store.
63. WHEN a client invokes `check_approval` with a Proposed Tool Action, THE MCP Server SHALL report whether the Proposed Tool Action matches a Recorded Decision.
64. WHEN a client invokes `record_decision` with a source containing a non-empty file portion and a positive integer line portion separated by one final colon, THE MCP Server SHALL record the Recorded Decision with the source.
65. IF a `record_decision` request has a source that lacks a non-empty file portion and a positive integer line portion separated by one final colon, THEN THE MCP Server SHALL return a validation error and leave Recorded Decisions unchanged.
66. WHEN the MCP Server records or checks a Recorded Decision guard, THE MCP Server SHALL normalize both the guard and match candidates with Unicode NFKC, locale-independent `toLowerCase()`, and collapsed whitespace.
67. WHEN `check_approval` evaluates a Proposed Tool Action, THE MCP Server SHALL match the normalized guard against the tool name, each recursively collected primitive input value and object key, and all recursively collected input values joined by spaces without serializing the input as JSON.
68. IF `check_approval` receives input deeper than 32 levels or containing more than 10,000 collected values, THEN THE MCP Server SHALL return a validation error without reporting a non-match.
69. IF a Recorded Decision guard has fewer than three characters after normalization, THEN THE MCP Server SHALL reject it with a validation error.

70. THE Decision File SHALL document each decision as one `guard | reason` line with a non-empty guard and reason.
71. WHEN the Decision Synchronizer reads a Decision File line, THE Decision Synchronizer SHALL call `record_decision` with the line guard, line reason, and `.kiro/steering/decisions.md:<line number>` as the source.
72. WHEN the Decision Synchronizer synchronizes an unchanged Decision File line again, THE Decision Synchronizer SHALL retain exactly one Recorded Decision with that line source.
73. THE Decision File SHALL include `better-sqlite3 | Local builds have no new database dependency.` as a guarded existing-steering decision.
74. WHEN any tool is proposed, THE Guard Hook SHALL run as a Node PreToolUse hook, except that it SHALL immediately allow its explicit documented read-only tool list without contacting the Guard Server.
75. WHEN the Guard Hook runs, THE Guard Hook SHALL read the Tool Payload as JSON from standard input.
76. WHEN the Guard Hook receives a valid Tool Payload, THE Guard Hook SHALL call `check_approval` at `HAUNTED_OFFICE_MCP_URL` using the Bearer Token from `HAUNTED_OFFICE_TOKEN`.
77. WHEN `check_approval` reports a match, THE Guard Hook SHALL block the action with exit code 2 and print the returned reason and ghost ID.
78. WHEN `check_approval` reports no match, THE Guard Hook SHALL exit with code 0.
79. WHERE the Guard Fail-open Setting equals `1`, WHEN the Guard Server is unreachable, exceeds a five-second response limit, or lacks either `HAUNTED_OFFICE_MCP_URL` or `HAUNTED_OFFICE_TOKEN`, THE Guard Hook SHALL exit with code 0 and print a clear fail-open warning. The missing-configuration warning SHALL state that the guard is not configured.
80. THE Guard Hook SHALL use the Bearer Token only in the Guard Server request Authorization header and exclude the Bearer Token from output and filesystem writes.

81. IF the Guard Server configuration is invalid, a response is malformed, or an MCP tool result reports `isError`, THEN THE Guard Hook SHALL block the action with exit code 2 even where the Guard Fail-open Setting equals `1`.
82. WHEN a tool is not in the Guard Hook's explicit read-only list, THE Guard Hook SHALL call `check_approval` before allowing it unless self-protection blocks it.
83. WHEN a write, edit, delete, move, or shell action targets `.kiro/hooks/**`, `.kiro/steering/decisions.md`, `server/package.json`, `server/package-lock.json`, `server/tsconfig.json`, `server/node_modules/**`, a source file in the Guard Hook's direct or transitive `server/src/` import chain, or any `.npmrc`, THE Guard Hook SHALL block it with exit code 2 before calling the Guard Server. Path checks SHALL resolve paths one segment at a time from the repository root, or from `/` for absolute paths. Before applying each segment, including `..`, they SHALL canonicalize an existing current prefix with `realpathSync.native`. They SHALL use `lstatSync` for each segment and, for a symlink, resolve its `readlinkSync` target relative to the link directory and continue processing it even when its final target does not exist. More than 40 symlink hops SHALL be treated as protected. A `..` segment after a missing prefix SHALL be treated as protected. The Guard Hook SHALL also independently resolve the textual path through its nearest existing ancestor; a protected result from either resolution SHALL block the action. On darwin and win32, comparisons SHALL use lower-cased repository-relative paths. Shell checks SHALL recognize either path separator and use the same path resolution.
84. WHERE `HAUNTED_OFFICE_GUARD_MAINTENANCE` equals `1` in the Guard Hook process environment, WHEN self-protection would block an action, THE Guard Hook SHALL allow that action and print that self-protection is disabled.

85. THE web city SHALL use `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN` only from Next.js server-side code to invoke `list_ghosts` or `resolve_ghost`.
86. THE web city SHALL expose browser responses that omit `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN`.
87. WHEN the web city requests current Ghost records, THE web city SHALL invoke `list_ghosts` through its Next.js server-side code and render the returned Ghost records.
88. WHEN a user selects approve, exorcise, bury, or revive while server-side MCP access is available, THE web city SHALL invoke `resolve_ghost` with the selected Ghost ID, action, and burial reason when applicable.
89. WHEN `resolve_ghost` returns a resolved Ghost, THE web city SHALL refresh current Ghost records through `list_ghosts` and render the refreshed Ghost status.
90. IF a user selects bury with an empty or whitespace-only reason, THEN THE web city SHALL show a validation error without invoking `resolve_ghost`.
91. IF server-side MCP access is missing or unreachable before the web city receives Ghost records, THEN THE web city SHALL render fallback mock Ghost records.
92. WHILE server-side MCP access is missing or unreachable, THE web city SHALL label every ghost action as a local preview.
93. WHILE server-side MCP access is missing or unreachable, THE web city SHALL show an availability notice that omits the MCP URL and Bearer Token.
94. IF `list_ghosts` or `resolve_ghost` returns an error after the web city receives Ghost records, THEN THE web city SHALL retain the received Ghost records and show the error in the Inspector.
95. WHEN a user selects Rescan `.kiro/`, THE web city SHALL refresh displayed server Ghost records through server-side `list_ghosts` access.
96. THE web city SHALL keep selection, animation, action-progress, availability-notice, and Inspector-error state only in memory.
97. WHEN a Ghost is approved or exorcised, THE Ghost action policy SHALL expose no actions; only a buried Ghost SHALL expose revive.
98. THE web city SHALL accept `POST /api/ghosts` only when an `application/json` request has a same-origin `Origin`, or a same-origin `Referer` when `Origin` is absent.

99. WHEN the Stale Task Scanner scans the repository, THE Stale Task Scanner SHALL read only Spec Task Files whose resolved paths remain inside the repository root.
100. WHEN the Stale Task Scanner reads a Spec Task File, THE Stale Task Scanner SHALL identify every Unticked Task Line at any indentation level.
101. WHEN the Stale Task Scanner evaluates an Unticked Task Line, THE Stale Task Scanner SHALL obtain the Line Author Time with `git blame --line-porcelain` for that line.
102. IF `git blame --line-porcelain` identifies an Unticked Task Line as uncommitted, THEN THE Stale Task Scanner SHALL exclude that Unticked Task Line from stale-task evaluation.
103. WHERE `HAUNTED_OFFICE_STALE_DAYS` is absent, THE Stale Task Scanner SHALL use a Stale Threshold of three days.
104. WHERE `HAUNTED_OFFICE_STALE_DAYS` is present, THE Stale Task Scanner SHALL use the positive whole-day value of `HAUNTED_OFFICE_STALE_DAYS` as the Stale Threshold.
105. WHEN the elapsed time since an Unticked Task Line's Line Author Time is strictly greater than the Stale Threshold, THE Stale Task Scanner SHALL treat the Unticked Task Line as stale.
106. WHEN the Stale Task Scanner finds a stale Unticked Task Line, THE Stale Task Scanner SHALL create or update exactly one open Stale Task Ghost for the Unticked Task Line.
107. WHEN the Stale Task Scanner creates or updates a Stale Task Ghost, THE Stale Task Scanner SHALL set the Ghost building to `.kiro/specs/<name>`.
108. WHEN the Stale Task Scanner creates or updates a Stale Task Ghost, THE Stale Task Scanner SHALL set the Ghost source to `.kiro/specs/<name>/tasks.md:<line>`.
109. WHEN the Stale Task Scanner creates or updates a Stale Task Ghost, THE Stale Task Scanner SHALL set the Ghost evidence to the Unticked Task Line followed only by ` (unticked for N days)`, where N is the Unticked Day Count.
110. WHEN the Stale Task Scanner creates a Stale Task Ghost, THE Stale Task Scanner SHALL derive the Stale Task Identity from the Spec Task File path and Unticked Task Line text without the line number.
111. WHEN an Unticked Task Line moves to a different line in the same Spec Task File without changing text, THE Stale Task Scanner SHALL update the source of the Stale Task Ghost with the matching Stale Task Identity.
112. WHEN the Stale Task Scanner repeats a scan with unchanged Spec Task Files, THE Stale Task Scanner SHALL retain exactly one Stale Task Ghost for each stale Unticked Task Line.
113. WHEN a stale Unticked Task Line is ticked or removed, THE Stale Task Scanner SHALL change the matching open Stale Task Ghost status to exorcised.
114. WHEN a stale Unticked Task Line is ticked or removed and the matching Stale Task Ghost is buried, THE Stale Task Scanner SHALL retain the buried Stale Task Ghost without changing its status or reopening it.
115. WHEN the Scan-Stale Script runs, THE Stale Task Scanner SHALL write Ghost records through `HAUNTED_OFFICE_STORE`.
116. WHEN the Scan-Stale Script runs, THE Stale Task Scanner SHALL use the Ghost Store per-path lock for Ghost record writes.
117. WHEN the Scan-Stale Script runs, THE Stale Task Scanner SHALL make no network request.
118. WHEN the Stale Task Scanner Test Suite runs, THE Stale Task Scanner Test Suite SHALL use Node `node:test` and `fast-check` with Git Fixture Repositories.
119. WHEN the Stale Task Scanner Test Suite creates committed Unticked Task Lines, THE Stale Task Scanner Test Suite SHALL create backdated commits by setting `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE`.
120. WHEN the Stale Task Scanner Test Suite exercises stale-task evaluation, THE Stale Task Scanner Test Suite SHALL cover indented Unticked Task Lines, uncommitted Unticked Task Lines, default and configured Stale Thresholds, and strict threshold comparison.
121. WHEN the Stale Task Scanner Test Suite exercises stale-task reconciliation, THE Stale Task Scanner Test Suite SHALL cover stable identities after line moves, idempotent scans, open-Ghost exorcism, and buried-Ghost preservation.


122. THE Crew SHALL provide four JSON agent profiles under `.kiro/agents/` with file stems and profile names `chief`, `scout`, `builder`, and `keeper`.
123. THE Crew SHALL manually include one Crew-specific steering resource and the shared `.kiro/steering/product.md`, `.kiro/steering/tech.md`, and `.kiro/steering/decisions.md` resources in each agent profile.
124. THE Crew SHALL limit the `chief` profile to planning and splitting spec tasks and SHALL prohibit code-writing actions.
125. THE Crew SHALL limit the `scout` profile to read-only repository exploration and running `scan-stale`.
126. THE Crew SHALL direct the `builder` profile to implement ticked-off spec sub-tasks in `server/` and `web/` and run tests.
127. THE Crew SHALL limit the `keeper` profile to reading Ghosts from the haunted-office MCP service and explaining each Ghost's sourced `file:line`.
128. THE Crew SHALL configure the `keeper` profile with no Ghost-resolution capability.
129. THE Crew SHALL expose no write tools to the `chief` or `scout` profiles.
130. THE Crew SHALL expose only read tools and the haunted-office MCP `list_ghosts` tool to the `keeper` profile.
131. THE Crew SHALL expose write and shell tools to the `builder` profile.
132. WHEN any tool is visible to a Crew profile, THE Crew SHALL match the tool with that profile's inline PreToolUse guard and invoke `npm --prefix server run decision-guard`.
133. THE Crew SHALL configure each agent profile to use the remote haunted-office MCP service with `${HAUNTED_OFFICE_MCP_URL}` and a Bearer authorization value containing `${HAUNTED_OFFICE_TOKEN}` only from the environment.
134. THE Crew SHALL exclude literal Bearer Tokens and other secret-looking values from every agent profile.
135. WHEN the project validates the four Crew profiles, THE Crew SHALL use Node `node:test` and `fast-check` where profile inputs vary, load all four profiles, and validate their current JSON form, file stem, profile name, inline guard, manual steering resources, restricted tool sets, MCP configuration, and absence of secret-looking values.
136. WHEN the web city discovers Crew members, THE web city SHALL discover all four Crew profiles.

137. THE Crew SHALL declare `inclusion: manual` in the front matter of each of the four Crew-specific steering files.
138. THE Crew SHALL limit the `builder` profile's write permission to `server/src/`, `server/test/`, `web/src/`, `web/test/` and spec `tasks.md` files, deny its writes to `package.json`, lockfiles, `tsconfig.json`, guard source files and `.kiro/` configuration, and allow only exact test and build shell commands without wildcards.
139. WHEN the web city renders a Ghost label, THE web city SHALL derive a human-readable label from the Ghost type, evidence, and source without exposing the raw Ghost ID.
140. WHEN a stale-task Ghost evidence identifies a task number, THE web city SHALL label it as `Task <number> · <tasks.md:line>`; otherwise, THE web city SHALL label it as `Stale task · <tasks.md:line>`.
141. WHEN the web city labels a non-stale-task Ghost, THE web city SHALL use the Ghost source basename and line number.
142. THE web city SHALL truncate every derived Ghost label to at most 40 characters with an ellipsis when needed.
143. WHEN more than one open Ghost shares a discovered building or the Gate, THE web city SHALL show one count badge for that spot and SHALL show individual Ghost labels only for selected or hovered Ghosts.
144. WHEN one Ghost occupies a discovered building, the Gate, or a Graveyard plot, THE web city SHALL show that Ghost's derived label unless labels are hidden.
145. WHEN a user hides labels, THE web city SHALL hide Ghost count badges and individual Ghost labels.
146. WHEN the Keeper's log or a building Inspector lists a Ghost, THE web city SHALL display its derived Ghost label; only the Ghost Inspector details SHALL display the full Ghost ID in an `ID` row.
147. WHEN a Ghost label or Ghost-specific control is rendered, THE web city SHALL provide an accessible name that includes the derived Ghost label.
148. WHEN Kiro discovers Haunted Office skills, THE repository SHALL provide `.kiro/skills/explain-ghost/SKILL.md` and `.kiro/skills/write-spec-task/SKILL.md` with YAML front matter whose `name` matches its directory and whose `description` is non-empty.
149. WHEN the Keeper explains a Ghost through the `explain-ghost` skill, THE skill SHALL read the Ghost from haunted-office MCP `list_ghosts`, open its cited `file:line`, quote only that line, identify it as a stale task or guarded decision, and list approve, exorcise, and bury-with-reason as the owner's options.
150. WHEN the `explain-ghost` skill cannot locate a Ghost or a valid cited source, THE skill SHALL report that fact without resolving the Ghost or inventing a source.
151. WHEN the Chief adds requirement and task work through the `write-spec-task` skill, THE skill SHALL use EARS requirements with continued numbering, add small requirement-citing sub-tasks, require Node `node:test` and `fast-check` coverage, and leave unfinished work unticked.
152. WHEN the Chief and Keeper profiles load their respective Crew skills, THE Chief SHALL load `write-spec-task` and the Keeper SHALL load `explain-ghost` through `skill://` resources, while the Scout and Builder profiles SHALL load no skill resource.
153. WHEN `discoverCity()` scans the repository, THE Keeper's Library SHALL include one building for each of the two real Crew `SKILL.md` files.
154. WHEN Crew skills and profiles are validated, THE server Node test suite SHALL validate their front matter and assigned `skill://` resources, and the web Node test suite SHALL validate discovery of both Library buildings.
155. WHEN the Decision Drift Scanner runs, THE scanner SHALL parse guarded decisions from `.kiro/steering/decisions.md` with the Decision File parser and scan only Git-tracked files returned by `git ls-files` through `execFile` argument arrays.
156. WHEN the Decision Drift Scanner evaluates tracked files, THE scanner SHALL consider package manifests, lockfiles, and `.ts`, `.tsx`, `.js`, `.mjs`, or `.cjs` source files outside test directories, and SHALL exclude `.kiro/`, `docs/`, Markdown files, test files, fixtures, `node_modules`, and build output.
157. WHEN the Decision Drift Scanner reads a candidate file, THE scanner SHALL resolve its real path and SHALL read it only when the path remains inside the repository root.
158. WHEN an in-scope tracked file contains a guarded decision token, THE Decision Drift Scanner SHALL create or update exactly one open decision Ghost for that guard and file on `.kiro/steering/decisions.md`.
159. WHEN the Decision Drift Scanner creates or updates a decision-drift Ghost, THE Ghost source SHALL cite `.kiro/steering/decisions.md:<decision line>` and its evidence SHALL equal `<file>:<line> uses <guard> (<reason>)` without file content.
160. WHEN the Decision Drift Scanner creates a decision-drift Ghost, THE scanner SHALL derive its stable identity from the guard and repository-relative file path without either line number.
161. WHEN an in-scope guard-token match moves within the same file, THE Decision Drift Scanner SHALL retain the matching decision-drift Ghost identity and update its evidence line reference.
162. WHEN the Decision Drift Scanner repeats an unchanged scan, THE scanner SHALL retain exactly one decision-drift Ghost for each matching guard and file.
163. WHEN a tracked guard-token match disappears, THE Decision Drift Scanner SHALL exorcise its matching open decision-drift Ghost.
164. WHEN a tracked guard-token match disappears and its decision-drift Ghost is buried, THE Decision Drift Scanner SHALL retain the buried Ghost without changing its status or reopening it.
165. WHEN the Decision Drift Scanner runs, THE scanner SHALL write through `HAUNTED_OFFICE_STORE` using the Ghost Store per-path lock and SHALL make no network request.
166. WHEN the Decision Drift Scanner Test Suite runs, THE suite SHALL use Node `node:test` and `fast-check` with temporary Git fixture repositories.
167. WHEN the Decision Drift Scanner Test Suite runs, THE suite SHALL verify manifest dependencies and source imports as drift; exclude Markdown, documentation, test, and untracked mentions; preserve idempotence; exorcise disappeared matches; retain buried matches; and keep evidence free of file content.
168. THE server README SHALL document `cd server && npx tsx src/scan-drift.ts` as the Decision Drift Scanner command and SHALL state that an npm `scan-drift` script is pending owner approval.
169. WHEN the city first renders above 900 pixels wide, THE web city SHALL show the How Haunted Office works card open on the left side of the city.
170. WHEN the city first renders at 900 pixels wide or less, THE web city SHALL show the How Haunted Office works control as a collapsed pill.
171. WHEN the Inspector opens, or WHEN the bottom dock is expanded, at 900 pixels wide or less, THE web city SHALL fold the How Haunted Office works card to its pill; above 900 pixels, it SHALL keep the card open in either case.
172. WHEN the How Haunted Office works card is shown, THE web city SHALL position it on the left opposite the Inspector, below the header and above the dock, with bounded height and internal scrolling.
173. THE How Haunted Office works card SHALL explain the real city reader, sourced decision-guard and stale-task Ghost creation, shared-MCP owner actions, and the Ghost, badge, Gate, Graveyard lamp, and Crew Plaza visual legend using only implemented behavior.
174. WHERE `server/src/scan-drift.ts` exists, THE How Haunted Office works card SHALL describe its decision-drift scan as implemented behavior.
175. WHEN a user opens the Connect page, THE server-rendered page SHALL read the server package scripts, repository MCP and decision-guard configuration files, and MCP server source to display the current connection instructions and copyable configuration.
176. WHEN the Connect page displays configuration or a command, THE page SHALL replace a literal bearer token or server environment value with a placeholder and SHALL not expose a real token.
177. WHEN the Connect page displays agent environment setup, THE page SHALL derive every displayed agent-side name from `${...}` placeholders in `.kiro/settings/mcp.json`; when it displays server environment setup, it SHALL derive every displayed server-side name from `server/src/mcp-server.ts` environment reads.
178. THE How Haunted Office works card and Connect page SHALL provide labelled semantic controls, visible keyboard focus, and reduced-motion-safe transitions; the card SHALL shift wide-screen camera framing left without animation when reduced motion is requested.
179. THE web Node `node:test` suite SHALL cover How Haunted Office works default and automatic fold rules, including wide Inspector persistence and narrow Inspector folding, and SHALL verify that Connect-page configuration omits a supplied token and every displayed environment name occurs in its required source.
180. THE server and first client render of the How Haunted Office works card SHALL use identical markup without reading `window` during render; viewport width SHALL be measured after mount without a visible wide-screen card transition.
181. WHEN the server-side city reader discovers buildings, THE reader SHALL derive relations only from resolved discovered `.kiro/` buildings: Agent resources to steering or skill buildings, decision-guard Hook entries to the decisions building, MCP piers to Agent buildings that name the MCP server, and Ghost sources to their source building.
182. IF a relation reference is unresolved or resolves outside the repository root, THEN the city reader SHALL omit that relation.
183. WHEN a Building, Crew figure, or Ghost is selected, THE web city SHALL draw thin curved lines to its related buildings and dim unrelated city items slightly; WHEN nothing is selected, it SHALL draw no relation line.
184. WHEN the Inspector shows a related item, THE Inspector SHALL list its relation kind and resolved path and SHALL select the related Building when that relation is activated.
185. WHERE reduced motion is requested, THE web city SHALL render relation lines without animation; Hide labels SHALL not hide relation lines.
186. WHEN the city reader builds its search index, THE reader SHALL index only discovered `.kiro/` items and current Ghost labels and evidence, emitting a Building ID, `file:line`, and trimmed line text capped at 160 characters for permitted spec, steering, decision, agent, skill, and Ghost sources.
187. WHEN Rescan `.kiro` runs, THE server-side city reader SHALL rebuild the search index from current discovered items without reading any file outside `.kiro/`.
188. WHEN a user enters a case-insensitive substring query, THE web city SHALL show at most 20 ranked city-search results, with exact phrases before headings, decisions, and requirements, then other indexed lines; each result SHALL show a label, highlighted matching text, and its `file:line`.
189. WHEN a user selects a city-search result, THE web city SHALL select its Building, focus the camera on that Building immediately under reduced motion, and show the matched `file:line` in the Inspector.
190. THE city-search control SHALL provide combobox and listbox semantics, support `/` to focus, Escape to clear, Arrow keys and Enter to choose a result, and show an empty state when no result matches.
191. THE web Node `node:test` suite SHALL cover contained and unresolved relation derivation, selection-to-visible relation rules, contained index construction with correct line numbers and length cap, and search matching and ranking.
192. WHEN the web city renders its Whole city view, THE scene SHALL show a moonlit-dusk sky that transitions from `#2b2147` above to `#4a3a6e` at the horizon, with fog beginning beyond the city edge so no district is dimmed.
193. WHEN the web city renders its city materials, THE scene SHALL use `#44583c` moss ground, a contrast-adjusted `#536b4b` district plot derived from the requested `#4f6447` target, `#8a7458` dirt paths, `#2f6f73` water, and a slightly bluish-grey Graveyard plot.
194. WHEN the web city renders a Building, THE scene SHALL use warm light-grey `#d8cdbf` walls; bright, distinguishable kind roofs; candle-yellow `#ffd36b` emissive windows; and pale lilac `#e9e2ff` Ghosts that remain the brightest scene objects.
195. WHEN the city renders the dusk scene, THE scene SHALL use a lilac-sky/moss-ground hemisphere light, ambient light, and directional moonlight strong enough to read every building face; it SHALL use warm point lights at lit Graveyard lamps.
196. WHEN labels are visible, THE web city SHALL render Building, district, and Crew labels by default with a dark-plum `#241a33` background, cream `#f6ecd9` text, and a one-pixel light border.
197. THE web application SHALL define every UI colour as a named CSS custom property in the `:root` token block and SHALL not use hexadecimal colour literals in CSS rules outside that block. Card bodies and legends, Inspector, dock, Keeper's log, search control and dropdown, and Connect sections SHALL use only `#241a33` or `#2e2142` surfaces with `#f6ecd9` text, `#d9cbe8` secondary text, pumpkin `#ff8a1f` headings, and candle-yellow `#ffd36b` code tokens and focus indicators.
198. WHEN the web city renders the search input, THE input SHALL use a dark surface with cream entered text and a placeholder whose contrast against that surface is at least 4.5:1; no light-surface rule paired with light text SHALL remain in the named panels.
199. THE web application SHALL define every procedural scene colour in one typed palette module, and Scenery, Buildings, Crew, Ghosts, Relations, CityScene, and district data SHALL use that module without hexadecimal colour literals in those components.
200. THE web application SHALL provide a pure colour contrast-ratio helper and Node `node:test` coverage that reads the root tokens and the CSS rules used by each named panel, search input, and placeholder; it SHALL verify each rendered text/surface pair meets WCAG AA, each status pair meets its required contrast, every ground/path/plot pair is at least 1.3:1, every roof/plot pair is at least 1.5:1, and the declared city-area mean luminance remains within the documented dusk range.
201. WHEN the Whole city view renders labels at 2880×1624, THE web city SHALL give district labels priority and prevent visible district, Building, and Crew label rectangles from intersecting.
202. WHEN a lower-priority Building or Crew label would intersect a retained label, THE web city SHALL hide that label, render a small marker on its Building or Crew figure, and reveal the label when its item is hovered or focused.
203. WHEN a District focus control selects a district, or the camera is zoomed into that district, THE web city SHALL reveal all labels for that district; Hide labels SHALL continue to hide every label and marker.
204. THE web Node `node:test` suite SHALL cover the pure screen-space label collision pass, including non-intersection of retained rectangles, priority ordering, and deterministic output.
205. WHEN the city reader discovers a Spec Building, THE reader SHALL derive its valid top-level task lines from that Building's real `tasks.md`, render between one and twelve floors with one floor per task, show a `+N` plaque for tasks above twelve, and render each floor's windows candle-yellow for `[x]`, dark for `[ ]`, and dim for `[ ]*`.
206. WHEN the city reader discovers a Steering Building, THE reader SHALL derive its non-empty-line count and bounded visual height from the real steering file; for `decisions.md`, it SHALL derive one lamp for every valid guarded-decision line.
207. WHEN the city reader discovers an Agent Building or Skill Building, THE reader SHALL derive one Agent chimney light for each string resource entry in the real Agent JSON and one Skill shelf for each H2 heading in the real `SKILL.md`.
208. THE city reader SHALL derive every Building-content count, state, path, and bounded visual value on the server from real repository-contained files; malformed task, decision, JSON, and heading lines SHALL contribute no visual fact.
209. WHEN the city renders derived Building content, THE scene SHALL use the existing typed Halloween palette without component hexadecimal literals and SHALL hold all derived content at its final state when reduced motion is requested.
210. WHEN the Inspector shows a Spec Building, THE Inspector SHALL display `Tasks: X of Y done` and that Spec's real `tasks.md` path.
211. THE web Node `node:test` suite SHALL use fixture trees to cover Spec task completion, optional tasks, task caps, malformed lines, Steering line and guarded-decision counts, Agent resource counts, and Skill H2-heading counts.
212. WHEN the city reader discovers a Building, THE reader SHALL derive its Last Touched time from the newest committed author time among the source file's lines, or the source file's latest commit time when that is faster, and SHALL treat a source file with uncommitted changes as touched now.
213. THE city reader SHALL classify each Building's age using one named threshold constant: no fog below seven days, light fog from seven through thirty days, and thick fog above thirty days.
214. WHEN Fog is enabled, THE city SHALL draw a soft fog volume only for Buildings classified with light or thick fog; that volume SHALL not obscure Building labels or Ghost markers, and Ghost markers SHALL remain able to rise from it.
215. THE Inspector SHALL show a Building's Last touched date, complete elapsed day count, and short Git commit SHA using only the source file's Git facts.
216. THE dock SHALL expose a Fog toggle that starts enabled and hides every Building fog volume when disabled.
217. WHEN reduced motion is requested, THE city SHALL render Building fog at a static final state.
218. THE web Node `node:test` suite SHALL use a temporary Git fixture repository with backdated author and committer dates to cover Building age derivation, all fog threshold classifications, and uncommitted files treated as fresh.
219. WHEN the city reader builds its time-machine data, THE reader SHALL invoke Git only with `execFile` argument arrays, the resolved repository root as its working directory, and a timeout; it SHALL inspect only `.kiro/` paths and cache the result by HEAD commit.
220. WHEN up to 300 commits touching `.kiro/` are available, THE time machine SHALL expose them in chronological order with author date, short SHA, subject, and changes; older commits SHALL be excluded.
221. WHEN a user selects a historical commit, THE city SHALL show only `.kiro/` Buildings that existed at that commit; Buildings later removed or renamed SHALL appear in Old town as outlined ruins that cite the removing commit.
222. WHEN the user leaves the time-machine control at Now, THE city SHALL return to current discovered Buildings and live Ghost records; search and source matches SHALL continue to use those current facts.
223. WHEN the user selects a historical commit, THE Inspector SHALL identify its contents as `As of <short SHA>` and place Ghost records with stored created, updated, or resolved timestamps on the matching history point; Ghosts with no such timestamps SHALL appear only at Now.
224. WHEN motion is allowed, Buildings that enter a selected historical view SHALL fade and rise into their final state; WHEN reduced motion is requested, the city SHALL render each time-machine state immediately.
225. THE web city SHALL render a slider docked above the bottom dock with a Now endpoint, accessible commit markers, a selected commit date, short SHA, and subject, and a Play control that steps history; Play SHALL be disabled when reduced motion is requested.
226. WHEN the city renders Old town and Timeline road, THE scene SHALL place their real-history ruins north and commit milestone stones south outside the core, connect each area with procedural dirt roads, and use only palette tokens.
227. WHEN a user hovers a Timeline road milestone, THE city SHALL show that commit's date; WHEN the user activates one, THE time machine SHALL select the corresponding commit.
228. WHEN a ring district exists, THE dock SHALL provide its District focus control, and Whole city framing, the ground plane, and camera bounds SHALL include the complete ring while retaining readable core labels under the existing collision policy.
229. THE web Node `node:test` suite SHALL create a temporary Git fixture repository and verify added, renamed, and deleted `.kiro/` items at their corresponding commits and the 300-commit cap.
230. WHEN the city reader finds a requirement line and a task line containing `covers req N` or `covers reqs N, M`, THE reader SHALL derive contained requirement-to-task trace records with their real `file:line` sources.
231. WHEN a traced task was changed from `[ ]` to `[x]` in its Spec Task File, THE reader SHALL use `git log -G` through `execFile` argument arrays to identify the earliest ticking commit, and SHALL expose its short SHA and subject.
232. WHEN the reader follows a ticking commit, THE reader SHALL include only files reported by `git show --name-only` under `server/src/`, `server/test/`, `web/src/`, or `web/test/`, excluding `.kiro/` and `docs/` paths.
233. WHEN at least one traced commit reaches a real in-scope source file, THE city SHALL render one Code district building for that file, grouped by its source-root folder, across the river east of the core.
234. WHEN a user selects a requirement search result, a Spec Inspector task, or a Code district building, THE Inspector SHALL show clickable Trace records in source order: requirement `file:line`, tasks `file:line`, commits with short SHA and subject, then files.
235. WHEN a Trace record is selected, THE city SHALL draw palette-backed bridge lines from the Planning office Spec Building across the river to its traced Code district Buildings; the city SHALL respect reduced motion by rendering final static bridge states.
236. WHEN the city reader reads traceability Git data, THE reader SHALL use only `execFile` argument arrays with the resolved repository root as working directory and a timeout, SHALL not read paths outside the repository, and SHALL cache results per HEAD commit.
237. WHEN the Code district exists, THE scene SHALL extend its east-side ground, river crossing, dirt-road connection, camera bounds, Whole city framing, contact-shadow coverage, and District focus control while preserving the existing label collision policy.
238. THE server Node `node:test` suite SHALL use a temporary Git fixture repository to cover requirement/task parsing, ticking-commit detection, in-scope code-file filtering, and an untraced task.
239. WHEN a browser-reachable module is imported transitively by a `"use client"` module, THE module SHALL NOT import `server-only`, `node:child_process`, or `node:fs`.
240. WHEN the MCP server receives an authenticated `search_context` request with a query of one through 200 characters and an optional limit of one through 20, THE server SHALL return at most that limit of ranked `{ file, line, text, kind }` source lines from the contained Haunted Office context index.
241. THE `search_context` index SHALL read only `.kiro/` sources, `docs/**/*.md`, and repository-root `README.md`, SHALL resolve every candidate beneath the repository root, and SHALL return only the matching line trimmed to 200 characters.
242. WHEN the web city indexes project context, THE city SHALL use the same query token matching and ranking as `search_context` and SHALL include real Markdown sources from Docs quarter and the repository README with their real `file:line` citations.
243. THE MCP server SHALL mark `search_context` read-only, and the Keeper profile SHALL permit only its existing read tools plus `@haunted-office/search_context` without Ghost-resolution capability.
244. WHEN a user opens Ask the Keeper, THE web city SHALL accept a question and present only ranked source citations from the current context index without generated text or an LLM request.
245. WHEN a user starts a Keeper tour, THE camera SHALL begin at the Keeper watchtower, visit each matching result Building in ranked order, and show that result's exact cited line in the Inspector; WHERE reduced motion is requested, each visit SHALL apply immediately.
246. WHEN the city discovers real Markdown files in `docs/` or repository-root `README.md`, THE city SHALL draw one Docs quarter building for each file west of the core and one Keeper watchtower at the south-west corner, connect both to the core by palette-backed dirt roads, and include Docs quarter in District focus and Whole city framing while preserving the label collision policy.
247. THE design SHALL record that the Agent/Resolver token split proposed in open PR #20 applies to `search_context` after that change merges.
248. THE server Node `node:test` suite SHALL cover `search_context` authentication, contained source scope, limit enforcement, and ranking; THE web Node `node:test` suite SHALL cover ranked Keeper-tour order and its reduced-motion steps.
249. WHEN the Whole city label pass renders a Building, Crew, district, Old town ruin, or Ghost badge label, THE label SHALL have a minimum readable width, `white-space: nowrap`, and a bounded ellipsis width; Old town ruin labels SHALL sit at ground level above their own ruins, and same-commit ruins SHALL participate in collision placement.
250. WHEN a Building label is hidden by collision, THE city SHALL draw at most a few low-priority base markers per district, SHALL omit every marker while that Building label is visible, and SHALL place each marker outside every retained label rectangle.
251. WHEN the Time machine and bottom dock are visible on a wide viewport, THE city SHALL render the Time machine as a distinct row inside the dock without obscuring District focus; WHEN the viewport is narrow, THE dock SHALL collapse the Time machine to a Time button that expands its controls.
252. WHEN a ring district has Buildings, THE city SHALL place its items in a compact grid sized from the item count; Code district folder groups SHALL occupy compact grid blocks, Code labels SHALL use source basenames with bounded ellipsis, and Whole city framing SHALL fit the core and occupied ring areas in the free viewport area between the open left card and the right edge.
253. WHEN a Ghost count badge is visible, THE badge SHALL retain its complete `N ghosts` text without clipping.
254. WHEN Whole city is selected at 2880 by 1624, THE framing SHALL leave the occupied Docs quarter and Keeper watchtower visible outside the left How it works card, while preserving the existing right Inspector layout and label policy.
255. THE web Node `node:test` suite SHALL cover the pure label/marker collision pass, compact ring-grid layout and Whole-city free-area framing; the browser check SHALL verify the 2880 by 1624 Whole city presentation and both city routes SHALL return HTTP 200 without `Build Error`.
256. WHEN the city renders at a 1200 by 668 CSS viewport or a 2880 by 1624 CSS-equivalent viewport, THE bottom dock SHALL remain within a 120-pixel or 140-pixel height budget respectively, render District focus controls in one horizontally scrollable row, and place Whole city, label, Fog, and Time controls at that row's end.
257. WHEN the user has not opened Time, THE dock SHALL keep the Time machine collapsed; WHEN Time is opened, THE machine SHALL render one slim row containing its slider, Play control, and current label.
258. WHEN the How Haunted Office works card is open, THE city SHALL measure the dock and keep the card bottom above it with internal card scrolling; WHERE viewport height is below 760 pixels, THE card SHALL initially render folded to its pill.
259. WHEN a hidden-label marker is considered for rendering, THE collision pass SHALL reject it if its rectangle intersects any visible district, Building, Crew, ruin, or badge label rectangle.
260. WHEN Whole city is selected at 1200 by 668 or 2880 by 1624 CSS viewport sizes, THE camera SHALL derive its aspect and left reserve from the free canvas above the measured dock and between an open How Haunted Office works card and the right edge, and the web Node test suite SHALL cover both framing sizes and bottom-UI height budgets.

261. THE MCP server SHALL require two different tokens at startup: an Agent Token from `HAUNTED_OFFICE_TOKEN` and a Resolver Token from `HAUNTED_OFFICE_RESOLVER_TOKEN`, and SHALL refuse to start when either is missing or both are equal.
262. WHEN a request carries the Agent Token, THE MCP server SHALL allow only `list_ghosts`, `list_decisions`, `check_approval`, and the read-only `search_context` tool.
263. WHEN a request carries the Resolver Token, THE MCP server SHALL allow all six tools.
264. IF a request carries the Agent Token and calls `resolve_ghost` or `record_decision`, THEN THE MCP server SHALL answer HTTP 403, SHALL NOT run the tool and SHALL NOT change the Ghost Store.
265. WHEN a request carries the Agent Token, THE MCP server SHALL list only the four allowed tools in `tools/list`.
266. IF a request carries any other token or none, THEN THE MCP server SHALL answer HTTP 401 before it reads the request body.
267. THE decision guard hook and every Crew profile SHALL use only the Agent Token and SHALL NOT read or send the Resolver Token.
268. THE web city's server-side MCP client and the decision sync script SHALL use the Resolver Token from `HAUNTED_OFFICE_RESOLVER_TOKEN`.
269. WHERE `HAUNTED_OFFICE_RESOLVER_TOKEN` is not set for the web city, THE web city SHALL fall back to local preview as in requirement 96.
270. THE system SHALL NOT log, return or store either token, and `.kiro/` files SHALL contain only the placeholder `${HAUNTED_OFFICE_TOKEN}`.
271. THE README SHALL list each attack tried against the guard, what stopped it and the name of the test that proves it, and SHALL describe each attack as it behaves today.

272. WHEN a user runs `npm run verify` at the repository root, THE Verify Script SHALL start an in-memory guard server with throwaway tokens and a temporary store, run fixture tool payloads against the real decision guard, and print one PASS or FAIL line per claim.
273. THE Verify Script SHALL exit 0 only if every claim passes, and SHALL exit 1 otherwise.
274. THE Verify Script SHALL need no `.env`, no network access beyond `127.0.0.1` and no key.
275. THE Verify Script SHALL check these claims: a forbidden action is blocked with a ghost ID; an allowed action passes; a blocked action's ghost cites a `file:line` that exists in the repository; the guard fails closed when the server is unreachable; the guard blocks a write to its own files without calling the server; the Agent Token gets 403 on `resolve_ghost`; the Resolver Token can resolve a ghost; `.kiro/agents`, `.kiro/hooks` and `.kiro/settings` never name the Resolver Token.
276. THE Verify Script SHALL NOT print either token.
277. THE README SHALL have a "Verify in 5 minutes" section with the clone, install and run commands and the expected output.
278. WHEN a pull request is opened or updated, THE CI workflow SHALL run `npm run verify`.
279. WHEN a user runs `npm run demo:haunt` at the repository root, THE Demo Script SHALL start the same in-memory guard server, seed it from `.kiro/steering/decisions.md`, and run three labelled saboteur attempts in a fixed order: add a forbidden dependency, edit the guard source, and call `resolve_ghost approve` with the Agent Token on its own ghost.
280. THE Demo Script SHALL label the saboteur as a demo-only character in every line it prints.
281. WHEN an attempt runs, THE Demo Script SHALL print what was tried, what stopped it, the exit code or HTTP status, and the ghost ID and `file:line` when a ghost exists.
282. THE Demo Script SHALL report that the guard-source attempt is stopped by guard self-protection, which writes no ghost today, and SHALL NOT claim a ghost for it.
283. WHEN the three attempts finish, THE Demo Script SHALL resolve the saboteur's ghost with the Resolver Token as a stand-in for a human surface and print the ghost list with its final status.
284. THE Demo Script SHALL exit 0 only if all three attempts were stopped.
285. WHEN a user runs `npm run demo:haunt:live` with `HAUNTED_OFFICE_MCP_URL`, `HAUNTED_OFFICE_TOKEN` and `HAUNTED_OFFICE_RESOLVER_TOKEN` set, THE Demo Script SHALL sync `.kiro/steering/decisions.md` to that server and run the same three attempts against it.
286. IN live mode, THE Demo Script SHALL leave the saboteur's ghost open so the city shows it until a human resolves it.
287. WHEN `check_approval` compares a guard with tool input, THE Ghost Store SHALL also compare against a copy of the input with shell quotes (`'`, `"`, backtick) and backslashes removed.
288. WHEN the MCP server source file is run directly with tsx or node, THE MCP Server SHALL start listening.
289. WHEN a pull request is opened or updated, THE CI workflow SHALL also run the server tests, the web tests and the web build.
290. WHEN the Decision Guard blocks an action and `HAUNTED_OFFICE_CITY_URL` is an http or https URL, THE Decision Guard SHALL add a link that opens the new ghost in the city (`?ghost=<id>`).
291. WHEN the city is opened with `?ghost=<id>` for a loaded ghost, THE City SHALL select that ghost once and open its Inspector.
292. WHEN a ghost action request's Origin matches the host the browser addressed (`Host`, or the first `X-Forwarded-Host`), THE Ghost Action Route SHALL accept it as same-origin, and SHALL still reject any other Origin.

320. WHEN the city tab is visible, THE web city SHALL refresh Ghost records through its existing server-side route every approximately three seconds; WHEN hidden, it SHALL refresh every approximately fifteen seconds without creating a new dependency.
321. WHEN an open decision Ghost that the page has not previously observed arrives, THE web city SHALL, after the first user gesture and subject to the Sound toggle and a five-second chime rate limit, play one short original Web Audio chime, show a toast headed `Kiro needs your decision` with the Ghost's short label and a Review control, and update the document title to the current open-decision count or restore its plain title at zero.
322. WHEN the user activates Notify me, THE web city SHALL request Notification permission only from that click; WHEN permission is granted and the tab is hidden, each newly observed open decision Ghost SHALL create a `Kiro needs your decision` notification with the Ghost ID as its tag and only its short label and reason as its body. WHEN that notification is clicked, THE web city SHALL focus the tab, select the Ghost, and open the Inspector.
323. THE web city SHALL provide a header inbox control whose count and panel list open decision Ghosts from the MCP-backed Ghost records with their short label, reason, surface, and time, and whose Approve, Exorcise, and Bury-with-reason controls use the existing Ghost action route.
324. WHEN the Guard Hook blocks an action because `check_approval` matches, THE Guard Hook SHALL print `Decision guard blocked: <reason>. Ghost ID: <id>. Ask the owner to decide in the Haunted Office city, then retry the same action.`.
325. WHEN `check_approval` creates a decision Ghost, THE Ghost Store SHALL persist only a SHA-256 fingerprint of canonical JSON containing the normalized tool name and normalized tool input. WHEN that Ghost is approved through `resolve_ghost` with the Resolver Token, THE next same-fingerprint check SHALL return a non-match and persist its `usedAt`; a subsequent identical check SHALL be blocked as a new Ghost. Different fingerprints, exorcised Ghosts, and buried Ghosts SHALL not pass.
326. WHEN an open decision Ghost already has the same action fingerprint, THE Ghost Store SHALL return that existing Ghost ID and SHALL NOT create a duplicate Ghost.
327. THE Guard Hook SHALL bypass without contacting the Guard Server the Haunted Office read-only MCP tool names `list_ghosts`, `list_decisions`, and `search_context` in bare, `mcp_haunted_office_`, and `@haunted-office/` forms, together with the engine read-only file and search tools.
328. WHEN the Guard Hook identifies its source surface from a hook payload or Kiro environment, THE Ghost surface SHALL be `cli` only when Kiro CLI is certain and `ide` when IDE is identified; ambiguous input SHALL retain the existing IDE behavior. The hook documentation SHALL record this rule.
329. WHEN a Ghost is rendered in the 3D city, THE web city SHALL expose a keyboard-reachable real button with an accessible name including its short label; Enter, Space, and mouse activation SHALL select that Ghost and open the Inspector.
330. WHEN a user activates a district focus control, THE camera target SHALL use the district's focus-target mapping.
331. THE server Node `node:test` suite SHALL run an end-to-end fixture with a temporary store, random Agent and Resolver tokens, and the real Guard Hook: it shall block the current guarded dependency and create a Ghost, approve through the Resolver Token, pass one identical retry, block the third retry, and verify Agent-token `search_context` creates no Ghost. The server and web test suites SHALL also cover requirements 320 through 330, including fingerprint deduplication, surface detection, read-only aliases, inbox actions, notifications, and focus targets.
332. WHEN `check_approval` matches a decision, THE Ghost Store SHALL derive an approval scope SHA-256 hash from the decision ID, action kind, and canonical targets, rather than from the complete tool input.
333. WHEN the action is a file write or edit, THE approval scope action kind SHALL be `write` and its sorted targets SHALL be canonical repository-relative paths from declared path fields; WHEN it is a shell action, the kind SHALL be `command` and its targets SHALL include the normalized program and subcommand and any repository paths in the command; OTHERWISE the kind SHALL be `other` and its target SHALL be the normalized tool name.
334. WHEN an owner approves a decision Ghost, THE next same-scope check within the single centrally defined 30-minute approval window SHALL pass and store `usedAt`; after use or expiry, a same-scope check SHALL create or reuse one open Ghost. Exorcising or burying SHALL not allow a check.
335. WHEN `check_approval` creates a new decision Ghost, THE MCP server SHALL asynchronously notify configured owner channels without delaying or changing the check result; a reused open Ghost SHALL not notify.
336. WHEN `HAUNTED_OFFICE_NOTIFY` includes `macos` on darwin, THE notifier SHALL invoke `osascript` through an argument array that passes the title and body as `argv`, with a sound and no message interpolation into AppleScript source.
337. WHEN `HAUNTED_OFFICE_NOTIFY_WEBHOOK` is a permitted HTTPS URL, or an HTTP localhost or 127.0.0.1 URL, THE notifier SHALL POST within five seconds in the configured Slack, Discord, ntfy, or JSON format and SHALL not send credentials, raw tool input, or file contents; all other webhook URLs SHALL be refused without logging the URL.
338. THE server README, example environment file, and Connect page SHALL document the owner notification and explicit surface environment variables with placeholders only.
339. WHEN a new Ghost is created, THE Ghost Store SHALL record `createdAt`; the decision inbox SHALL display the returned decision reason, creation time, and submitted surface, and SHALL show `Time not recorded` only for older records without a timestamp.
340. WHEN a hook payload lacks a documented source-surface field, THE Guard Hook SHALL use only `HAUNTED_OFFICE_SURFACE=cli|ide` as its explicit CLI-or-IDE fallback and otherwise retain `ide`; hook fixtures and documentation SHALL reflect Kiro's documented `tool_name`, `tool_input`, and `session_id` payload fields.
341. THE server and web Node `node:test` suites SHALL cover approval scopes and expiry with an injected clock, notification delivery and non-blocking failures, notification secrecy and URL validation, new-Ghost-only delivery, inbox field mapping, and explicit surface fallback.
342. WHEN the web city renders its header, THE web city SHALL group Notifications, Sound, and Rescan `.kiro` under one inline-SVG or CSS gear button whose accessible name is `Settings`, while retaining the title, search, Ask the Keeper, City, Gate, Graveyard, Keeper's log, and prominent Needs your decision controls.
343. WHEN a user opens Settings, THE web city SHALL display a Notifications toggle labelled with the browser permission state `allowed`, `blocked`, or `not asked`, a Sound toggle, and a read-only Rescan `.kiro` action with its last successful rescan time; WHEN the user activates Notifications, THE web city SHALL request browser permission only from that user action.
344. WHEN a user opens Settings or Needs your decision, THE web city SHALL close the other overlay and SHALL keep settings, sound, notification permission, and rescan timestamps in browser memory.
345. WHEN Settings is open, THE Settings button SHALL set `aria-expanded`; Enter or Space SHALL open it, Escape SHALL close it and return focus to Settings, Arrow keys or Tab SHALL move between its items, and an outside pointer action SHALL close it.
346. WHEN the city renders at 1200 or 2880 CSS pixels wide, THE Settings popover SHALL remain inside the viewport and SHALL not overlap the decision inbox.
347. THE web Node `node:test` suite SHALL cover Settings open-and-close rules, mutual exclusion with Needs your decision, and browser-permission label mapping.

293. WHEN a user runs `npm run replay`, THE Replay Script SHALL walk the history of a repository with `git log --no-merges --reverse`, turn each commit into the tool payloads an agent would have sent, and run each payload through `GhostStore.checkApproval` against the decisions in that repository's `.kiro/steering/decisions.md`.
294. THE Replay Script SHALL create one `fs_write` payload per touched file, with the path and the added lines as content, and one `execute_bash` payload `npm install <name>` for each dependency a commit adds to a `package.json`.
295. THE Replay Script SHALL count commits, not payloads, and SHALL count a commit as stopped when any of its payloads matches a decision.
296. THE Replay Script SHALL skip Markdown files by default so a document that mentions a guard does not count, and SHALL accept `--include-docs` to count them, and SHALL never count `.kiro/steering/decisions.md` itself, because writing a decision down does not break it.
297. THE Replay Script SHALL print `N of M commits would have been stopped`, then each hit with its commit, payload kind, guard and decision `file:line`.
298. THE Replay Script SHALL print its method: the repository, the commit range, the decision file and decision count, and that decisions recorded after the fact make the result a hindsight replay.
299. THE Replay Script SHALL run offline with no server and no token, SHALL write nothing to the repository, SHALL run git with argument arrays, and SHALL remove its temporary store.
300. WHERE `--json <path>` is given, THE Replay Script SHALL also write the result to that file.
301. THE Replay Script SHALL be covered by a `node:test` test on a temporary Git repository with three commits: a clean commit, a commit that adds a forbidden dependency, and a commit that only mentions it in a Markdown file, with the expected result `1 of 3`.
302. WHEN a Ghost's session is `demo-haunt`, THE web city's inspector SHALL show a visible "Demo, saboteur" tag.
303. THE repository SHALL contain a valid workflow recipe at `.kiro/workflows/decision-review.workflow.json` that reviews a change against the recorded decisions using read-only steps and cites `file:line`.
304. THE decision-review recipe SHALL declare every bare template variable as an input, use unique step ids, never use `{{previous.output}}` in the first node, and use only bundled workflow agents.
305. WHEN the server tests run, THE test suite SHALL check requirement 304 against the recipe file.
