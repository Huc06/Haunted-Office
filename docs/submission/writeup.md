# Devpost write-up (draft)

Items marked **TODO** need a real value or a real run before submitting. Do not paste a claim into Devpost unless it is true on the day.

## Category and short description (2-3 sentences for the form)

Costume Contest. Haunted Office turns a repo's `.kiro/` folder into a haunted city: each real steering file, spec, agent, hook and MCP server is a building. When an agent on any Kiro surface breaks what the team decided, a hook stops it and a ghost appears on the building that holds that decision, citing `file:line`, and a human can approve, exorcise, bury or revive it. Built spec-first with Kiro.

## The problem

Teams write decisions down (for example "no new database dependency") and then an agent in the IDE, the CLI or the cloud breaks them, because the decision lives in a file the agent may not respect. A rule that an agent can quietly bypass is a suggestion.

## What it does

- **A hook stops the agent.** A `PreToolUse` hook checks every write and shell call against the decisions in `.kiro/steering/decisions.md`. A match is blocked with exit code 2 and a ghost ID. If the guard server cannot be reached, the hook fails closed.
- **Every ghost proves where it came from.** A ghost without a `file:line` source is never created.
- **The agent cannot approve its own exception.** The MCP server has two tokens. The Agent Token can list and check. Only the Resolver Token, held by human surfaces, can resolve a ghost or record a decision. An agent that tries gets HTTP 403 and nothing changes.
- **One ledger, every surface.** A single remote MCP server holds the ghosts, so a ghost resolved in the city shows the same status in the IDE, the CLI and Kiro Crew.
- **The city reads your real `.kiro/`.** One building per real item. Nothing is drawn for a file that does not exist.
- **Stale spec tasks haunt the Specs building.** `scan-stale` ages each unticked `tasks.md` line with `git blame`.
- **Four crew agents** (Chief, Scout, Builder, Keeper), each a Kiro CLI custom agent with its own steering and least-privilege tools.

## How we used Kiro

| Kiro feature | What we used it for | Where to look |
|---|---|---|
| Specs | Every task has requirements, design and sub-tasks written before code. Spec commits come before feature commits in the git history. | `.kiro/specs/haunted-city/` |
| Steering | Product rules, tech rules, the guarded decisions, and one manual steering file per crew member. | `.kiro/steering/` |
| Hooks | The decision guard `PreToolUse` hook, also repeated inside every crew agent profile. | `.kiro/hooks/`, `.kiro/agents/` |
| MCP | One remote server with bearer auth and five tools, wired through `.kiro/settings/mcp.json`. | `server/src/mcp-server.ts` |
| Custom agents | Chief, Scout, Builder and Keeper, with narrow tool permissions. | `.kiro/agents/` |
| Property-based testing | `fast-check` properties for ghost validation, state transitions, burial reasons, atomic writes, concurrent transitions and decision parsing. | `server/test/` |
| Kiro CLI v3 | Spec mode wrote the design and tasks; default mode wrote the code. | `docs/kiro-usage.md` |

The full log of which feature did which job, with results and what did not work, is in [`docs/kiro-usage.md`](../kiro-usage.md). The working rules we followed are in [`docs/kiro-handbook.md`](../kiro-handbook.md).

## Who did what (disclosure)

Source: PR descriptions. Edit this paragraph so it is accurate for your final submission.

Kiro CLI 3.3.0 (v3 engine), run headless from the repo root, wrote the spec and code changes for the tasks listed in `docs/kiro-usage.md`. Claude Code wrote the prompts, reviewed results, ran end-to-end checks and made the commits. The two `fix(kiro)` commits that narrowed the Builder agent's permissions were written directly by Claude Code. A first attempt at the city (PR #7) was closed because Claude Code had written its code instead of Kiro. This write-up and the Kiro Web agent's work on tasks 12 to 14 were done in a Kiro Web session.

## How to check our claims

```sh
git clone https://github.com/Huc06/Haunted-Office.git
cd Haunted-Office
npm --prefix server ci
npm run verify
npm run demo:haunt
```

`verify` prints one PASS or FAIL line per claim and exits 0 only if all pass. **TODO: run both on a clean clone and paste the real output here. Until you do, do not say they pass.**

## Attacks we tried

See the table in the README. It includes two things that are **not** stopped: an agent that can read the Resolver Token from its environment, and the open question of whether Kiro passes an agent's exported variables to the hook process.

## Challenges

- Kiro's workspace protection blocked the agent from writing `.kiro/settings/mcp.json`, so that file was added by hand.
- With the guard hook in the repo and no server running, Kiro itself was blocked from writing. We kept fail closed as the default and added an opt-in fail open for local work.
- A property test generated a comment line as an "invalid" decision and failed intermittently. We fixed the generator.
- One token for all tools let an agent approve its own ghost. An issue raised by a teammate led to the two-token split.

## What is not finished

**TODO: update on 3/12.**

- Kiro Crew App forwarder (task 9).
- The saboteur does not appear in the web city yet.
- Skills and workflows: none exist, so those two districts are empty lots.
- Substring matching in `check_approval` can be bypassed by splitting a guard word (reported in PR #11, not re-tested).
- The web API route is protected only by a same-origin check. Do not expose it publicly.

## Prior work

Same statement as the README. **TODO: confirm with John that no files were copied from the earlier Walrus and Telegram project.**

## Built with

TypeScript, Node 22, Next.js, React Three Fiber, three.js, the Model Context Protocol SDK, fast-check, Kiro (specs, steering, hooks, MCP, custom agents, Kiro CLI v3).
