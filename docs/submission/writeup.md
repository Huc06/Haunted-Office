# Devpost write-up

Checked against a clean clone on 4 Dec 2026. Paste sections into Devpost as they are; re-run the commands if the code changes.

## Category and short description (2-3 sentences for the form)

Costume Contest. Haunted Office turns a repo's `.kiro/` folder into a haunted city: each real steering file, spec, agent, hook and MCP server is a building. When an agent on any Kiro surface breaks what the team decided, a hook stops it and a ghost appears on the building that holds that decision, citing `file:line`, and a human can approve, exorcise, bury or revive it. Built spec-first with Kiro.

## The problem

Teams write decisions down (for example "no new database dependency") and then an agent in the IDE, the CLI or the cloud breaks them, because the decision lives in a file the agent may not respect. A rule that an agent can quietly bypass is a suggestion.

## What it does

- **A hook stops the agent.** A `PreToolUse` hook checks every write and shell call against the decisions in `.kiro/steering/decisions.md`. A match is blocked with exit code 2 and a ghost ID. If the guard server cannot be reached, the hook fails closed.
- **Every ghost proves where it came from.** A ghost without a `file:line` source is never created.
- **The owner is told, and an approval is used once.** A new ghost raises *Kiro needs your decision* in the city (toast, chime, tab count, a **Needs your decision** inbox) and, if configured, a macOS notification or a webhook. Approving it lets one matching retry through within 30 minutes; the next try is blocked again. PR #32 records this loop in a real Kiro CLI run.
- **Replay a decision against your history.** `npm run replay` runs past commits through the same match, offline. On this repo: 7 of 64 commits, and all seven are false alarms (files that only name the package), so a team can see how noisy a decision is before turning it on.
- **The agent cannot approve its own exception.** The MCP server has two tokens. The Agent Token can list and check. Only the Resolver Token, held by human surfaces, can resolve a ghost or record a decision. An agent that tries gets HTTP 403 and nothing changes.
- **One ledger, every surface.** One MCP server holds the ghosts, so a ghost resolved in the city shows the same status in the IDE and the CLI.
- **The city reads your real `.kiro/`.** One building per real item. Nothing is drawn for a file that does not exist.
- **Stale spec tasks haunt the Specs building.** `scan-stale` ages each unticked `tasks.md` line with `git blame`.
- **Four crew agents** (Chief, Scout, Builder, Keeper), each a Kiro CLI custom agent with its own steering and least-privilege tools.

## How we used Kiro

**Kiro surfaces.** Most of the code and every spec were written by Kiro CLI 3.3.0 (v3 engine), run headless from the repo root: `--mode spec` for requirements, design and tasks, then the default mode to implement. Running headless let us give Kiro one task at a time and check each result before the next. Kiro Web wrote tasks 12 to 14 (the two-token split, `npm run verify` and the saboteur demo) and tasks 35 to 37 (the workflow recipe, replay and the saboteur tag). Its sandbox blocks npm, so those tests were first run outside it; that run found one replay bug, fixed on merge. Our log records no Kiro IDE work.

**Custom agents.** Four Kiro CLI custom agents: Chief, Scout, Builder and Keeper (`.kiro/agents/`). Each has its own manual steering file, a narrow tool list, and the decision hook repeated in its profile. `kiro-cli agent validate` passes for all four. The Keeper may search project context but holds no resolver tool, so a crew member can explain a ghost but never close one.

**Agent hooks.** One hook does the product's main job: `.kiro/hooks/decision-guard.json` runs before every tool call, exits 2 on a guarded action and creates a ghost. It also guarded our own build. It blocked Kiro four times while Kiro was writing this project (tasks 4, 7, 18 and 21 in `docs/kiro-usage.md`). Two of those (tasks 18 and 21) were read-only commands caught by self-protection: false positives, and we kept it fail closed.

**Spec-driven development.** One spec, `.kiro/specs/haunted-city/`, written as EARS requirements (`THE … SHALL`, `WHEN … THE … SHALL`), a design with decisions, and tasks whose sub-tasks name the requirement numbers they cover. A traceability table maps each requirement to tasks, and the city's Code district draws those links. Spec commits come before the matching feature commits. A first city attempt written without the spec (PR #7) was closed and redone through it.

**Steering.** `product.md` and `tech.md` keep every session on the same rules. The biggest win was making `decisions.md` both steering and the guard list: the line Kiro reads as guidance is the same line the hook enforces, so a ghost's `file:line` points at the exact rule that stopped the agent.

**MCP.** Our own MCP server is the ghost ledger, wired through `.kiro/settings/mcp.json`. It has six tools behind two tokens: an agent can list, check and search; only a human surface can resolve a ghost or record a decision. Because one server holds the ledger, a ghost resolved in the city shows the same status in the IDE and the CLI. Without it, each surface would keep its own copy.

**Property-based testing.** Kiro wrote fast-check properties for the ghost store: validation, allowed state transitions, burial reasons, atomic writes, 30 concurrent transitions, and decision parsing. The drift scanner has properties too, run against temporary git repos. One property generated a comment line as an "invalid" decision and failed intermittently. That showed the parser and the test disagreed about comment lines, and we fixed the generator. These are fast-check tests run with `node --test`, not the IDE's built-in PBT runner.

**Powers.** Not used. Powers install globally (`~/.kiro/powers/`) and can't live in the repo, so judges couldn't see them. We put repeatable procedures in two repo skills instead (`.kiro/skills/explain-ghost`, `.kiro/skills/write-spec-task`).

**Kiro features at a glance**

| Kiro feature | What we used it for | Where to look |
|---|---|---|
| Specs | Every task has requirements, design and sub-tasks written before code. Spec commits come before feature commits in the git history. | `.kiro/specs/haunted-city/` |
| Steering | Product rules, tech rules, the guarded decisions, and one manual steering file per crew member. | `.kiro/steering/` |
| Hooks | The decision guard `PreToolUse` hook, also repeated inside every crew agent profile. | `.kiro/hooks/`, `.kiro/agents/` |
| MCP | One Streamable HTTP server with bearer auth and six tools, wired through `.kiro/settings/mcp.json`. | `server/src/mcp-server.ts` |
| Custom agents | Chief, Scout, Builder and Keeper, with narrow tool permissions. | `.kiro/agents/` |
| Property-based testing | `fast-check` properties for ghost validation, state transitions, burial reasons, atomic writes, concurrent transitions and decision parsing. | `server/test/` |
| Workflows | One recipe, `decision-review`: a read-only planner step and a reviewer step that check a change against the decisions and cite `file:line`. Written by Kiro Web; a test checks its shape; not yet run in a workflow session. | `.kiro/workflows/` |
| Kiro CLI v3 | Spec mode wrote the design and tasks; default mode wrote the code. | `docs/kiro-usage.md` |

The full log of which feature did which job, with results and what did not work, is in [`docs/kiro-usage.md`](../kiro-usage.md). The working rules we followed are in [`docs/kiro-handbook.md`](../kiro-handbook.md).

## Who did what (disclosure)

Source: PR descriptions. Edit this paragraph so it is accurate for your final submission.

Kiro CLI 3.3.0 (v3 engine), run headless from the repo root, wrote the spec and code changes for the tasks listed in `docs/kiro-usage.md`. Claude Code wrote the prompts, reviewed results, ran end-to-end checks and made the commits. The two `fix(kiro)` commits that narrowed the Builder agent's permissions were written directly by Claude Code. A first attempt at the city (PR #7) was closed because Claude Code had written its code instead of Kiro. This write-up and the Kiro Web agent's work on tasks 12 to 14 and 35 to 37 were done in Kiro Web sessions. Tasks 29 and 30 (the saboteur in the city, split guard words, CI, ghost links) and the replay fix were written by Claude Code, not Kiro, and are marked so in `docs/kiro-usage.md`.

## How to check our claims

```sh
git clone https://github.com/Huc06/Haunted-Office.git
cd Haunted-Office
npm --prefix server ci
npm run verify
npm run demo:haunt
npm run replay
```

`verify` prints one PASS or FAIL line per claim and exits 0 only if all pass. On a clean clone on 4 Dec 2026 it printed nine PASS lines and `All claims pass.`, and `demo:haunt` ended with `3 of 3 saboteur attempts were stopped.` CI runs `verify`, the server tests, the web tests and the web build on every pull request.

## Attacks we tried

See the table in the README. It includes two things that are **not** stopped: an agent that can read the Resolver Token from its environment, and the open question of whether Kiro passes an agent's exported variables to the hook process.

## Challenges

- Kiro's workspace protection blocked the agent from writing `.kiro/settings/mcp.json`, so that file was added by hand.
- With the guard hook in the repo and no server running, Kiro itself was blocked from writing. We kept fail closed as the default and added an opt-in fail open for local work.
- A property test generated a comment line as an "invalid" decision and failed intermittently. We fixed the generator.
- One token for all tools let an agent approve its own ghost. An issue raised by a teammate led to the two-token split.

## What is not finished

- Kiro Crew App forwarder (task 9).
- The workflow recipe has not been run in a Kiro workflow session.
- `check_approval` matches text. Splitting a guard word with quotes or a backslash is now caught (task 29); building the word while the command runs (`$(…)`, a variable) is not.
- Replay and the live guard match text, so a file that only names a forbidden package counts: all 7 replay hits on this repo are such mentions.
- The web API route is protected only by a same-origin check. Do not expose it publicly.

## Prior work

Same statement as the README. On 4 Dec 2026 we compared this repository with the earlier project's repository: 0 of 122 tracked files match, and the 11 shared code lines (out of 4,678 of 40 or more characters) are standard imports or one-line React state.

## Built with

TypeScript, Node 22, Next.js, React Three Fiber, three.js, the Model Context Protocol SDK, fast-check, Kiro (specs, steering, hooks, MCP, custom agents, Kiro CLI v3).
