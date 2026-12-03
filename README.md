# Haunted Office

Your repo's `.kiro/` is a haunted city. Each real item (steering, spec, agent, hook, skill, MCP server, workflow) is a building. When an agent on any Kiro surface breaks what the team decided, a hook stops it and a ghost appears on the building that holds that decision, citing `file:line`. Approve, exorcise, bury or revive it from the city, the IDE, the CLI or Kiro Crew.

Built for Kiroween 2026, Costume Contest category.

## Status
Built so far (spec tasks 1 to 8 are ticked in `.kiro/specs/haunted-city/tasks.md`):
- `web/`: a city with one building per real `.kiro/` item, ghosts, an inspector and a Keeper's log. See [`web/README.md`](web/README.md) to run it.
- `server/`: a ghost store, an MCP server with bearer auth, a decision guard hook (`.kiro/hooks/decision-guard.json`) and a stale spec task scanner.
- City actions (approve, exorcise, bury, revive) go through the MCP server when `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN` are set, and fall back to a labelled local preview when they are not.
- Four crew agents in `.kiro/agents/`, each with its own steering.

Not done yet: the Kiro Crew App forwarder (task 9), the write-up and video (task 10), and the follow-ups in issues #15 to #18.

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
