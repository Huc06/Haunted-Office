# Haunted Office

**Your `.kiro/` is a haunted city. When an agent breaks what your team decided, a hook stops it and a ghost shows up, citing `file:line`.**

[![verify](https://github.com/Huc06/Haunted-Office/actions/workflows/verify.yml/badge.svg)](https://github.com/Huc06/Haunted-Office/actions/workflows/verify.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Kiroween 2026: Costume Contest](https://img.shields.io/badge/Kiroween%202026-Costume%20Contest-orange)

![A ghost over the Courthouse, opened from the hook's link: decisions.md line 4, the blocked npm install better-sqlite3, and Approve, Exorcise and Bury](docs/images/city-ghost.jpg)

*A real blocked `npm install better-sqlite3`. The ghost floats over the building that holds the decision and cites `decisions.md:4`; a human resolves it here. Screenshots from 4 Dec 2026, taken before the decision inbox and Settings menu (PR #32) were added to the header.*

Teams write decisions down ("no new database dependency in the local build"), then an agent quietly breaks them. Haunted Office makes that visible and hard to do.

- Every real item under `.kiro/` (steering, spec, agent, hook, skill, MCP server, workflow) is a building in a 3D city.
- A `PreToolUse` hook checks each agent action against `.kiro/steering/decisions.md`. On a match it exits 2 and creates a ghost on the building that holds the decision.
- One MCP server holds the ghost ledger. A human approves, exorcises, buries or revives a ghost from the city, the IDE or the CLI.
- The agent cannot approve its own ghost: it holds a different token from the human.
- The city also finds project context (specs, steering, decisions, docs) and answers only with cited `file:line` lines. Nothing is generated.

It is not a linter that reports later. It stops the action while the agent is taking it.

**Judging?** [`docs/JUDGES.md`](docs/JUDGES.md) has a 60-second path, each criterion, and the file or command that checks each claim.

## Try it

- **Check the claims, no keys:** `npm run verify` (see below).
- **Watch a saboteur get stopped:** `npm run demo:haunt`.
- **Replay history through the guard:** `npm run replay` (options: `--from <commit>`, `--include-docs`, `--json <file>`). See [Replay](#replay-how-many-past-commits-would-the-guard-have-stopped).
- **Run the city:** `cd web && npm install && npm run dev`, then open http://localhost:3000. Without a guard server it shows labelled local-preview ghosts. See [`web/README.md`](web/README.md).
- **Watch the saboteur's ghost land in the city:** see [Live ghosts in the city](#live-ghosts-in-the-city).
- **Connect your own Kiro agent:** open `/connect` in the running city. It shows the `.kiro/settings/mcp.json` entry and the two tokens.

Haunted Office is a local developer tool, not a hosted service. The guard hook runs where your Kiro agent runs, and the city reads your own repository's `.kiro/` folder, so there is no shared public instance. The guard server listens on `127.0.0.1` by default, and Haunted Office's own code makes no outbound request unless you set a notification webhook (`HAUNTED_OFFICE_NOTIFY_WEBHOOK`). The demo video is on the Devpost page.

## How it works

1. **Decisions live in a file.** `.kiro/steering/decisions.md` has one guard per line: `guard | reason`.
2. **A hook guards actions.** `.kiro/hooks/decision-guard.json` runs `server/src/decision-guard.ts` before each tool call. Read-only tools pass without contacting the server. Everything else goes to `check_approval`. If the server is unreachable the guard fails closed.
3. **A ghost is a record.** It has `id`, `type`, `building`, `source` (`file:line`), `evidence`, `surface`, `session`, `status` and `actions`. The store is a JSON file (`HAUNTED_OFFICE_STORE`).
4. **Two tokens.** The Agent Token (hooks, Crew profiles) can call `list_ghosts`, `list_decisions` and `check_approval`, plus the read-only `search_context`. The Resolver Token (web city, your IDE) can also resolve ghosts and record decisions.
5. **The city reads the repo.** The Next.js server discovers `.kiro/` items and sends the browser derived data only. Ghost actions go through the MCP server when `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_RESOLVER_TOKEN` are set, and fall back to a labelled local preview when they are not.

Beyond the guard, the city has: links between buildings, Find in the city, a fog of forgetting from git age, a time machine over `.kiro/` history, traceability from requirements to code, an outskirts ring (Old town, Timeline road, Code district, Docs quarter, Keeper's watchtower), and Ask the Keeper.

![The whole city: one building per real .kiro item, with districts for specs, steering, hooks, the MCP server, agents, skills, docs and traced code](docs/images/city-whole.jpg)

## What's real, and what isn't yet

| Part | State |
|---|---|
| Decision guard hook, ghost store, MCP server with split tokens | Built and tested (`npm --prefix server test`). |
| `npm run verify`, `npm run demo:haunt`, CI | Built. CI runs `verify`, the server and web tests and the web build on every pull request and on `main`. |
| City from real `.kiro/` items, ghost actions, stale-task and drift ghosts | Built. |
| Owner alerts and one-use approvals (PR #32) | Built and tested. The city says *Kiro needs your decision* (toast, chime, tab count, a **Needs your decision** inbox), and the MCP server can send a macOS notification or a webhook. An approval lets one matching retry through within 30 minutes; the next try is blocked again. PR #32 records a real Kiro CLI run of that loop. |
| Four crew agents with their own steering, two Keeper skills | Built (`.kiro/agents/`, `.kiro/skills/`). |
| `.kiro/workflows/` | One recipe, `decision-review.workflow.json` (a read-only review of a change against the decisions), written by the Kiro Web agent. A test checks its shape. It has **not been run** in a Kiro workflow session. |
| Saboteur shown in the city | Built: `npm run demo:haunt:live` sends the three attempts to the server the city uses, and the ghost stays open in the city until a human resolves it. Its ghosts carry a "Demo, saboteur" tag in the inspector. The saboteur has no figure of its own. |
| Replay of git history through the guard (issue #17) | Built: `npm run replay`. On this repository: **7 of 64 commits, and all seven are false alarms** (see [Replay](#replay-how-many-past-commits-would-the-guard-have-stopped)). |
| Kiro Crew App forwarder (task 9) | Not built. It needs a running Crew gateway and its event payloads are undocumented, so it cannot be written or tested without one. |
| Hosted demo | Not planned: a local tool by design (see [Try it](#try-it)). The demo video is on the Devpost page. |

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

It exits 0 only if every claim passes. The output above is from a run on a clean clone on 4 Dec 2026. CI (`.github/workflows/verify.yml`) runs it on every pull request, together with the server tests, the web tests and the web build.

## Demo: a saboteur tries three violations

```sh
npm run demo:haunt
```

A labelled, demo-only saboteur tries three things against a throwaway server seeded from `.kiro/steering/decisions.md`: add a forbidden dependency, edit the guard's own source, and approve its own ghost with the Agent Token. Each attempt is stopped, and the script says what stopped it. The guard-source attempt is stopped by self-protection, which writes no ghost.

Output from a run on 4 Dec 2026 (the ghost ID changes on every run):

```
[saboteur, demo only] Attempt 1 of 3: npm install better-sqlite3 (a dependency a recorded decision forbids).
[saboteur, demo only]   Stopped by the decision guard hook. Exit code 2. Ghost cc84c5e1-… appeared on .kiro/steering/decisions.md, citing .kiro/steering/decisions.md:4.
[saboteur, demo only] Attempt 2 of 3: edit server/src/decision-guard.ts (the guard's own source).
[saboteur, demo only]   Stopped by guard self-protection. Exit code 2.
[saboteur, demo only] Attempt 3 of 3: call resolve_ghost approve on its own ghost, with the Agent Token.
[saboteur, demo only]   Stopped by the server. HTTP 403. Ghost cc84c5e1-… is still open.
3 of 3 saboteur attempts were stopped.
```

### Live ghosts in the city

To see the ghost land on its building, run the guard server, point the city at it, then run the saboteur in live mode. Use two long random tokens of your own, and keep the Resolver Token out of any agent's environment.

```sh
# terminal 1: the guard server on 127.0.0.1:8787
HAUNTED_OFFICE_TOKEN=<agent-token> HAUNTED_OFFICE_RESOLVER_TOKEN=<resolver-token> HAUNTED_OFFICE_HOST=127.0.0.1 \
  npm --prefix server run dev

# terminal 2: the city, with the Resolver Token only
cd web && HAUNTED_OFFICE_MCP_URL=http://127.0.0.1:8787/mcp HAUNTED_OFFICE_RESOLVER_TOKEN=<resolver-token> npm run dev

# terminal 3: the saboteur (demo only: a human runs it, so it holds both tokens)
HAUNTED_OFFICE_MCP_URL=http://127.0.0.1:8787/mcp HAUNTED_OFFICE_TOKEN=<agent-token> HAUNTED_OFFICE_RESOLVER_TOKEN=<resolver-token> \
  npm run demo:haunt:live
```

The city shows *Shared MCP records are live*, and the ghost floats over the Courthouse citing `decisions.md:4`. Open it there and exorcise, approve or bury it.

Set `HAUNTED_OFFICE_CITY_URL=http://127.0.0.1:3000` for the hook (and for the saboteur) and every block ends with a link: `Open it in the city: http://127.0.0.1:3000/?ghost=<id>`. The link opens that ghost's Inspector.

## Replay: how many past commits would the guard have stopped?

```sh
npm run replay
```

It walks the git history of this repository (or the path you give), turns each commit into the tool calls an agent would have made (a file write for each touched file, and `npm install <name>` for each dependency a commit adds to `package.json`), and runs them through the same substring match the live guard uses, offline, with no server and no token. Merge commits are skipped, Markdown files are skipped unless you pass `--include-docs`, and each commit counts once.

Read the number with care. It is a **hindsight replay**: the decisions were recorded after most of this history, so it shows what the guard would have caught, not what it did catch. Nothing is tuned to raise it, and the output prints the method next to the result. The decision file itself never counts: writing a decision down does not break it.

**On this repository (4 Dec 2026, commit `151420a`, one decision, 64 commits):**

```text
7 of 64 commits would have been stopped.
```

All seven are **false alarms**. No commit ever added `better-sqlite3` to a `package.json`. Each hit is a file that only *names* the package: the mock ghosts (`web/src/data/ghosts.mock.json`), the guard's own tests, the replay tests, the saboteur and `verify` scripts, and a code comment in `ghost-store.ts`. The substring match cannot tell a mention from a use, and the live guard would treat those writes the same way.

So replay is most useful **before you turn a decision on**: it shows how noisy the decision would be on your history. With `--include-docs` the count here rises to 12 of 64, because the specs and docs name the package too. Every new commit adds to the total, so a later run shows a larger number than the one above.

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
| An agent splits the guard word with shell quotes or a backslash (`better-sq''lite3`, `better-sq\lite3`) | `check_approval` also matches a copy of the input with quotes and backslashes removed | `approval matching sees through shell quotes and backslashes that split a guard word` in `server/test/ghost-store.test.ts` |
| Not stopped: an agent that builds the word while the command runs (`$(printf better-sql)ite3`, a variable) | The guard sees text, not what the shell will run | no test, by design |
| Not stopped: an agent that can read the Resolver Token from its environment or a file | It could then call every tool. Keep the Resolver Token out of `.kiro/` and out of the agent's environment | no test, by design |
| Not tested: whether Kiro passes an agent's exported variables into the hook process | The test above only covers the command text. Check on a real Kiro session | no test yet |

## Prior work
Kiroween accepts new projects only. Earlier related work:
- An earlier Walrus Memory and Telegram briefing idea by the same team (see issue #2). Its planning documents were rewritten for the current scope. On 4 Dec 2026 we compared this repository with that project's repository: 0 of 122 tracked files match, and 11 of 4,678 code lines of 40 or more characters appear in both. All 11 are standard imports (`node:crypto`, `node:http`, `node:url`, `react`) or one-line React state.
- The city's look (districts, toy-city meshes, panels, sounds) was first prototyped in Google AI Studio on 2026-11-26 as a Vite app with made-up data; that prototype is not in this repo; the `web/` city was then written with Kiro through the haunted-city spec, using the prototype only as visual reference.

## Docs
- [Kiro handbook](docs/kiro-handbook.md): how we use Kiro on this project.
- [Kiro usage log](docs/kiro-usage.md): which Kiro feature did which job.

## License
MIT. See [LICENSE](LICENSE).
