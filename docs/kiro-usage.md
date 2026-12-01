# Kiro usage log

Evidence of which Kiro feature did which job. Add an entry at the time the feature is used. Process and template: [kiro-handbook.md](kiro-handbook.md).

## Entries

### Specs: haunted-briefing requirements and tasks
- Date: 2026-11-14
- Task or issue: initial planning
- What we asked Kiro to do: write requirements and tasks for the morning briefing.
- Result: `.kiro/specs/haunted-briefing/requirements.md` and `tasks.md`.
- What worked or did not: design.md is still missing.

### Specs and scripts: verify and demo (tasks 13 and 14, issues #18 and #16)
- Date: 2026-12-01
- Task or issue: issues #18 and #16, branch `feat/verify-and-demo`
- What we asked Kiro to do: `npm run verify` re-checks the README's claims against the real guard and MCP handler with no keys, and `npm run demo:haunt` runs a labelled saboteur through three violations.
- Result: spec commit first (requirements 150-162, tasks 13-14), then `server/src/local-guard-server.ts`, `verify.ts`, `demo-haunt.ts`, a root `package.json` and `.github/workflows/verify.yml`. Written by the Kiro Web agent in this repository's session, not by Kiro CLI.
- What worked or did not: nothing was run, because the Kiro Web sandbox blocks npm. The scripts depend on PR #20 (two tokens) and have not been run even once. The README output block is the expected output, not a captured run.

### Specs and MCP: two-role tokens (task 12, issue #15)
- Date: 2026-11-28
- Task or issue: issue #15, PR for branch `feat/split-mcp-token`
- What we asked Kiro to do: split the MCP bearer token into an Agent Token and a Resolver Token, so an agent cannot call `resolve_ghost` or `record_decision`.
- Result: spec commit first (requirements 139-149, design section, task 12), then `server/src/mcp-server.ts`, `server/src/mcp-client.ts`, tests and docs. Written by the Kiro Web agent in this repository's session, not by Kiro CLI.
- What worked or did not: the Kiro Web sandbox blocks npm, so the new tests were written but not run there. Task 12.7 stays unticked until `npm --prefix server test` and `npm --prefix web test` pass locally.

### Steering: product and tech rules
- Date: 2026-11-14
- Task or issue: initial planning
- What we asked Kiro to do: record rules that must hold in every session (citations, read-only web office, no UI state in memory).
- Result: `.kiro/steering/product.md` and `tech.md`.
- What worked or did not: to be filled in once the rules have been applied in code.
