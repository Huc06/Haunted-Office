# Kiro usage log

Evidence of which Kiro feature did which job. Add an entry at the time the feature is used. Process and template: [kiro-handbook.md](kiro-handbook.md).

## How the work is split

Source: PR descriptions #8 to #14 (written by the repo owner). Not independently re-run.

- **Kiro CLI 3.3.0 (v3 engine)**, run headless from the repo root, wrote the spec and code changes. Spec steps use `--mode spec`. Implementation and review rounds use the default mode.
- **Claude Code** wrote the prompts, reviewed results (including in a browser), ran end-to-end checks and made the commits. According to PR #8 it did not edit repo files, with one exception: the two `fix(kiro)` commits that narrow the Builder agent's permissions (PR #14) were written directly by Claude Code.
- PR #7 was closed because its code was written by Claude Code instead of Kiro. PR #8 replaced it.
- All commits are authored by the repo owner's git identity, so commit authorship does not show which tool wrote the change. Use the PR descriptions and `kiro-cli chat --list-sessions` (in the repo folder) as the record.

## Entries

### Specs: spec mode for every task
- Date: 2026-11-27 and 2026-11-28
- Task or issue: tasks 1, 5, 11, 2, 3, 4, 6, 7, 8 of `haunted-city`
- What we asked Kiro to do: `--mode spec` writes the design section, numbered requirements and sub-tasks before any code.
- Result: spec commits that precede each feature commit: `4a4cc8e` (city layout), `05efaa7` (second-pass detail, requirements 19-39), `444fcfc` (ghost store, 40-49), `e1ac241` (MCP server, 53-65), `15344fd` (decision guard, 70-80), `0af59cb` (city actions, 85-96), `60cdb32` (stale tasks), `c2505ff`/`5e18f0f` (crew agents).
- What worked or did not: each feature commit ticks its tasks in `tasks.md`. Some review rounds added requirements after the fact (50-52, 97-98).

### Specs and agents: first slice of the city (tasks 1, 5, 11)
- Date: 2026-11-27
- Task or issue: PR #8
- What we asked Kiro to do: build the `web/` city from real `.kiro/` items, then a second pass with motion, scenery, top bar, dock and inspector. Five review rounds followed.
- Result: `web/` city with a real-path `.kiro/` reader, districts, ghosts, inspector and a labelled local preview of actions. Reported checks: `npm run build` passes, headless Chrome at 1440x900 shows all ten districts, bury needs a reason.
- What worked or did not: optional tests 11.22-11.24 are not done.

### Property-based testing: ghost store (task 2)
- Date: 2026-11-27
- Task or issue: PR #9
- What we asked Kiro to do: an atomic JSON ghost store with one shared schema and fast-check property tests.
- Result: `server/src/ghost-store.ts`. Reported: 8 tests pass, including properties for validation, transitions, burial reasons, rejection without writes, JSON round trips and 30 concurrent transitions.
- What worked or did not: review round fixed actions after a transition, dropped the burial reason on revive and serialised writes per store file.

### MCP: ghost ledger server (task 3)
- Date: 2026-11-27
- Task or issue: PR #10
- What we asked Kiro to do: a Streamable HTTP MCP server with bearer auth and four tools (`list_ghosts`, `resolve_ghost`, `record_decision`, `check_approval`).
- Result: `server/src/mcp-server.ts`, `.kiro/settings/mcp.json` (added later in commit `ab6944f`). Reported: 14 tests pass, 401 without or with a wrong token, token appears in no log or store file.
- What worked or did not: Kiro's workspace protection blocked it from creating `.kiro/settings/mcp.json`, so the file was added by hand.

### Hooks and steering: decision guard (task 4)
- Date: 2026-11-27
- Task or issue: PR #11
- What we asked Kiro to do: a `PreToolUse` hook on `fs_write`, `str_replace`, `fs_append` and `execute_bash` that checks each action against `.kiro/steering/decisions.md` and blocks with exit code 2.
- Result: `.kiro/hooks/decision-guard.json`, `.kiro/steering/decisions.md`, `server/src/decision-guard.ts`. Requirement 12 was decided as fail closed with an opt-in fail open. Reported: 33 tests pass; `npm install better-sqlite3` exits 2, `npm test` exits 0, an unreachable server blocks.
- What worked or did not: with the hook in the repo and no server running, Kiro itself was blocked from writing, so the last steps ran with `HAUNTED_OFFICE_GUARD_FAIL_OPEN=1`. A flaky property test generated a comment line and was fixed. Known gap: substring matching can be bypassed (`'better-sql''ite3'`).

### MCP client in the web app: city actions (task 6)
- Date: 2026-11-27
- Task or issue: PR #12
- What we asked Kiro to do: send Approve, Exorcise, Bury and Revive through a server-only MCP client, with a safe fallback to local preview.
- Result: `web/src/lib/mcp-client.ts`, `GET`/`POST /api/ghosts`. Reported: web 12 and server 54 tests pass; the token appears in no API response or static bundle; cross-origin POST returns 403.
- What worked or did not: the guard server stopped partway, so the hook failed closed and Kiro stopped without trying to bypass it. The remaining checks were run by the reviewer. `POST /api/ghosts` is protected only by a same-origin check.

### Hooks plus git: stale spec task ghosts (task 7)
- Date: 2026-11-28
- Task or issue: PR #13
- What we asked Kiro to do: `scan-stale` reads each `tasks.md`, ages unticked lines with `git blame`, and creates one open `stale-task` ghost per stale line.
- Result: `server/` scanner. Reported: 60 tests pass; a first scan created 3 ghosts and a second created 0.
- What worked or did not: the guard blocked edits to `server/package.json`, so the script line was added in one owner-run session with `HAUNTED_OFFICE_GUARD_MAINTENANCE=1`.

### Agents and steering: four crew members (task 8)
- Date: 2026-11-28
- Task or issue: PR #14
- What we asked Kiro to do: four Kiro CLI agents (Chief, Scout, Builder, Keeper), each with its own `crew-<name>.md` steering and narrow tool permissions, all running the decision guard.
- Result: `.kiro/agents/*.json`, `.kiro/steering/crew-*.md`. Reported: `kiro-cli agent validate` passes for all four; server 65 and web 13 tests pass.
- What worked or did not: an automated security review led to narrower Builder permissions; those two fix commits were written by Claude Code, not Kiro.

### Steering: product and tech rules
- Date: 2026-11-17
- Task or issue: PR #6
- What we asked Kiro to do: rewrite `product.md` and `tech.md` for the locked scope (haunted `.kiro/` city).
- Result: `.kiro/steering/product.md` and `tech.md`.
- What worked or did not: the rules (no source, no ghost; no UI state stored; one MCP server for actions) are now enforced in code and tests.

### Specs: concise Ghost labels
- Date: 2026-12-03
- Task or issue: haunted-city task 15
- What we asked Kiro to do: add source-based Ghost labels and group crowded city labels without exposing internal IDs.
- Result: `.kiro/specs/haunted-city/` task 15 and `web/src/lib/ghost-label.ts` with city, Inspector, Keeper's log, and Node test updates.
- What worked or did not: the presentation change remained derived from the shared Ghost schema, so it did not change MCP or store records.

### Skills: Crew ghost and spec procedures
- Date: 2026-12-03
- Task or issue: haunted-city task 16
- What we asked Kiro to do: add real Keeper and Chief skills with tested exclusive profile loading.
- Result: `.kiro/skills/` contains `explain-ghost` and `write-spec-task`; Keeper's Library discovers both.
- What worked or did not: documented `skill://` resources validated for both profiles.

### Specs: decision drift ghosts
- Date: 2026-12-03
- Task or issue: haunted-city task 17
- What we asked Kiro to do: specify and implement a local scanner for committed guarded-decision drift.
- Result: continued EARS requirements, a design section, task 17, and tested server scanner files.
- What worked or did not: the scanner reuses the decision parser and Ghost Store without an npm-script change pending owner approval.

### Specs: city explanation and agent connection
- Date: 2026-12-03
- Task or issue: haunted-city task 18
- What we asked Kiro to do: explain the city in place and document the real Kiro connection files without exposing credentials.
- Result: task 18 adds the fold-safe city card, server-rendered connection page, and Node tests for fold rules and redaction.
- What worked or did not: the decision guard blocked an unrelated package-inspection command because it treated it as guard-file self-protection; no guarded files were changed.

### Specs: city relations and Find in the city
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city tasks 19 and 20
- What we asked Kiro to do: derive only real `.kiro/` building relations and a source-line search index on the server, then show them in the city.
- Result: continued EARS requirements, design notes, task sub-tasks, server-only city derivation, relation Inspector records, and accessible ranked search.
- What worked or did not: fixture tests verify contained references, source lines, length limits, and ranking; no browser filesystem access or generated summaries were added.

### Specs: Halloween night palette
- Date: 2026-12-03
- Task or issue: haunted-city task 21
- What we asked Kiro to do: re-theme the readable toy city for Halloween night with shared UI and scene colour tokens.
- Result: added typed scene palette, dark-plum UI tokens, night fog and lighting, and WCAG contrast coverage.
- What worked or did not: web tests and TypeScript validation pass; one combined read command was blocked by guard self-protection before any guarded file was changed.

## Not used yet
- Workflows (`.kiro/workflows/`): none exist, so the Rail yard district is an empty lot.
- Kiro Crew App forwarder (task 9).
