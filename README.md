# Haunted Office

**Your `.kiro/` is a haunted city. When an agent breaks what your team decided, a hook stops it and a ghost shows up, citing `file:line`.**

[![verify](https://github.com/Huc06/Haunted-Office/actions/workflows/verify.yml/badge.svg)](https://github.com/Huc06/Haunted-Office/actions/workflows/verify.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Kiroween 2026: Costume Contest](https://img.shields.io/badge/Kiroween%202026-Costume%20Contest-orange)

Teams write decisions down ("no new database dependency in the local build"), then an agent quietly breaks them. Haunted Office makes that visible and hard to do.

- Every real item under `.kiro/` (steering, spec, agent, hook, skill, MCP server, workflow) is a building in a 3D city.
- A `PreToolUse` hook checks each agent action against `.kiro/steering/decisions.md`. On a match it exits 2 and creates a ghost on the building that holds the decision.
- One MCP server holds the ghost ledger. A human approves, exorcises, buries or revives a ghost from the city, the IDE, the CLI or Kiro Crew.
- The agent cannot approve its own ghost: it holds a different token from the human.
- The city also finds project context (specs, steering, decisions, docs) and answers only with cited `file:line` lines. Nothing is generated.

## Try it

- **Check the claims, no keys:** `npm run verify` (see below).
- **Watch a saboteur get stopped:** `npm run demo:haunt`. To leave its ghost open on a running server for the city, set `HAUNTED_OFFICE_MCP_URL`, `HAUNTED_OFFICE_TOKEN` and `HAUNTED_OFFICE_RESOLVER_TOKEN`, then run `npm run demo:haunt -- --live`.
- **Replay history through the guard:** `npm run replay` (options: `--from <commit>`, `--include-docs`, `--json <file>`). See below.
- **Run the city:** `cd web && npm install && npm run dev`, then open http://localhost:3000. See [`web/README.md`](web/README.md).
- **Connect your own Kiro agent:** open `/connect` in the running city. It shows the `.kiro/settings/mcp.json` entry and the two tokens.

There is no hosted demo and no demo video yet.

## How it works

1. **Decisions live in a file.** `.kiro/steering/decisions.md` has one guard per line: `guard | reason`.
2. **A hook guards actions.** `.kiro/hooks/decision-guard.json` runs `server/src/decision-guard.ts` before each tool call. Read-only tools pass without contacting the server. Everything else goes to `check_approval`. If the server is unreachable the guard fails closed.
3. **A ghost is a record.** It has `id`, `type`, `building`, `source` (`file:line`), `evidence`, `surface`, `session`, `status` and `actions`. The store is a JSON file (`HAUNTED_OFFICE_STORE`).
4. **Two tokens.** The Agent Token (hooks, Crew profiles) can call `list_ghosts`, `list_decisions` and `check_approval`, plus the read-only `search_context`. The Resolver Token (web city, your IDE) can also resolve ghosts and record decisions.
5. **The city reads the repo.** The Next.js server discovers `.kiro/` items and sends the browser derived data only. Ghost actions go through the MCP server when `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_RESOLVER_TOKEN` are set, and fall back to a labelled local preview when they are not.

Beyond the guard, the city has: links between buildings, Find in the city, a fog of forgetting from git age, a time machine over `.kiro/` history, traceability from requirements to code, an outskirts ring (Old town, Timeline road, Code district, Docs quarter, Keeper's watchtower), and Ask the Keeper.

## What's real, and what isn't yet

| Part | State |
|---|---|
| Decision guard hook, ghost store, MCP server with split tokens | Built and tested (`npm --prefix server test`). |
| `npm run verify`, `npm run demo:haunt`, CI | Built. CI runs `verify` on every pull request. |
| City from real `.kiro/` items, ghost actions, stale-task and drift ghosts | Built. |
| Four crew agents with their own steering, two Keeper skills | Built (`.kiro/agents/`, `.kiro/skills/`). |
| `.kiro/workflows/` | One recipe, `decision-review.workflow.json` (a read-only review of a change against the decisions). Its shape is checked by a test. It has **not been run** in a Kiro session. |
| Saboteur shown in the city | Partly. Ghosts made by the demo carry a "Demo, saboteur" tag in the inspector, and `npm run demo:haunt -- --live` leaves the ghost open on a running server so the city can show it. Not yet seen in a browser. The saboteur has no figure of its own. |
| Replay of git history through the guard (issue #17) | `npm run replay` is written and has a three-commit test. **It has not been run yet, so there is no "N of M" number.** |
| Kiro Crew App forwarder (task 9) | Not built. It needs a running Crew gateway and its event payloads are undocumented, so it cannot be written or tested without one. |
| Hosted demo, demo video | None yet. |

Progress is tracked in `.kiro/specs/haunted-city/tasks.md`.

## Where things are

- `.kiro/`: the project's own steering, specs, agents, hook, skills and MCP settings. The city is drawn from these.
- `server/`: ghost store, MCP server, decision guard, scanners, `verify` and `demo:haunt`. Env variables are in `server/.env.example`.
- `web/`: the Next.js and React Three Fiber city.
- `docs/`: the Kiro handbook, the Kiro usage log and the submission drafts.

## Verify in 5 minutes

You need Node 22 and git. No keys, no `.env`, no network beyond `127.0.0.1`.

```sh
git clone https://github.com/Huc06/Haunted-Office.git
cd Haunted-Office
npm --prefix server ci
npm run verify
```

`npm run verify` starts the real MCP server in memory with throwaway tokens, runs the real decision guard on fixture tool calls, and prints one line per claim:

```
PASS A forbidden action is blocked and the guard names a ghost
PASS An allowed action passes
PASS The ghost cites a file:line that exists in this repository
PASS The guard fails closed when the server is unreachable
PASS The guard blocks a write to its own files without asking the server
PASS The Agent Token cannot approve a ghost, and the ghost stays open
PASS The Resolver Token can resolve a ghost
PASS Agent profiles, hooks and MCP settings never name the Resolver Token
PASS Neither token appears in the output
All claims pass.
```

It exits 0 only if every claim passes. CI runs it on every pull request (`.github/workflows/verify.yml`). The output above is what a passing run should look like; it was written before the script was first run, so treat a different result as a bug to report.

## Demo: a saboteur tries three violations

```sh
npm run demo:haunt
```

A labelled, demo-only saboteur tries three things against a throwaway server seeded from `.kiro/steering/decisions.md`: add a forbidden dependency, edit the guard's own source, and approve its own ghost with the Agent Token. Each attempt is stopped, and the script says what stopped it. The guard-source attempt is stopped by self-protection, which writes no ghost. The city does not show the saboteur yet.

## Replay: how many past commits would the guard have stopped?

```sh
npm run replay
```

It walks the git history of this repository (or the path you give), turns each commit into the tool calls an agent would have made (a file write for each touched file, and `npm install <name>` for each dependency a commit adds to `package.json`), and runs them through the same substring match the live guard uses, offline, with no server and no token. Merge commits are skipped, Markdown files are skipped unless you pass `--include-docs`, and each commit counts once.

Read the number with care. It is a **hindsight replay**: the decisions were recorded after most of this history, so it shows what the guard would have caught, not what it did catch. This repository has few decisions, so expect a low number. Nothing is tuned to raise it, and the output prints the method next to the result. **No run has been recorded yet.**

## Attacks we tried

The guard says an agent cannot unblock itself. Each row below is an attempt, what stops it, and the test that checks it. Run `npm --prefix server test` to re-check. The last rows are what is **not** stopped.

| Attempt | What happens | Test |
|---|---|---|
| An agent writes to `.kiro/steering/decisions.md` or the hook file | Guard self-protection blocks it (exit 2) | `blocks protected write paths after normalizing relative and alternate separators`, `blocks shell commands that mention protected paths` in `server/test/decision-guard.test.ts` |
| An agent edits the guard source (`server/src/decision-guard.ts`) or its import chain | Blocked | `blocks package infrastructure and every guarded import-chain source` in `server/test/decision-guard.test.ts` |
| An agent calls `resolve_ghost` with `approve` on its own ghost, using the Agent Token | HTTP 403, no tool runs, store unchanged | `Agent Token gets 403 on resolve_ghost and the Ghost Store is unchanged` in `server/test/mcp-server.test.ts` |
| An agent calls `record_decision` to record its own exception | HTTP 403 from the server; the agent client also refuses before sending | `Agent Token gets 403 on record_decision and no decision is stored` in `server/test/mcp-server.test.ts`, `the agent client cannot record a decision and sends no request` in `server/test/decision-guard.test.ts` |
| An agent hides `resolve_ghost` inside a JSON-RPC batch next to an allowed call | HTTP 403 for the whole batch | `Agent Token gets 403 when a restricted call hides in a JSON-RPC batch` in `server/test/mcp-server.test.ts` |
| An agent lists the tools to find the resolver tools | `tools/list` shows only four tools to the Agent Token | `tools/list shows four tools to the Agent Token and six to the Resolver Token` in `server/test/mcp-server.test.ts` |
| An agent puts `HAUNTED_OFFICE_GUARD_FAIL_OPEN=1` or `HAUNTED_OFFICE_GUARD_MAINTENANCE=1` inside its own shell command | The guard reads these only from its own process environment, so the command text changes nothing (exit 2) | `a command that sets the escape variables for itself does not relax the guard` in `server/test/decision-guard.test.ts` |
| Not stopped: an agent that can read the Resolver Token from its environment or a file | It could then call every tool. Keep the Resolver Token out of `.kiro/` and out of the agent's environment | no test, by design |
| Not tested: whether Kiro passes an agent's exported variables into the hook process | The test above only covers the command text. Check on a real Kiro session | no test yet |

## Prior work
Kiroween accepts new projects only. Earlier related work:
- An earlier Walrus Memory and Telegram briefing idea by the same team (see issue #2). Its planning documents were rewritten for the current scope. Authors have not yet confirmed that no files were copied from that project.
- The city's look (districts, toy-city meshes, panels, sounds) was first prototyped in Google AI Studio on 2026-11-26 as a Vite app with made-up data; that prototype is not in this repo; the `web/` city was then written with Kiro through the haunted-city spec, using the prototype only as visual reference.

## Docs
- [Kiro handbook](docs/kiro-handbook.md): how we use Kiro on this project.
- [Kiro usage log](docs/kiro-usage.md): which Kiro feature did which job.

## License
MIT. See [LICENSE](LICENSE).
