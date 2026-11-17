# Kiro handbook

How we use Kiro on Haunted Office. This file is about process. The evidence log (which Kiro feature did which job) is [kiro-usage.md](kiro-usage.md).

Decisions behind this handbook are in issues #2, #3 and #4.

## Principles

1. **Plan the core up front, record the rest as we go.** Every feature has a spec (`requirements.md`, `design.md`, `tasks.md`) before code. Hooks, steering, skills and agents are added when a real need shows up, each tied to a problem we hit. Do not create files just to have them.
2. **Log evidence at the time.** When a Kiro feature helps, add one entry to `kiro-usage.md` right away.
3. **Do not write `.kiro/` at the end.** Commit history is visible. Keep `.kiro/` changes in small commits over time.
4. **`.kiro/` lives in the repo and is never in `.gitignore`.** Kiro Cloud Config only syncs to local sessions. Reviewers see the repo, so anything in cloud config must also be in `.kiro/`.
5. **Spec first, branch second.** Work on a feature branch, never commit to `main`, and link the issue.
6. **Few, meaningful skills and powers.** Count is not a score. Our own ghost agents and skills are the original part of the project.

## Routine for each task

1. Pick or open an issue.
2. Update the spec: requirement numbers, `design.md`, a checkable task in `tasks.md`.
3. Create a branch (`feat/...`, `docs/...`, `fix/...`).
4. Implement. Tick the task in `tasks.md` in the same commit that finishes it.
5. Add an entry to `kiro-usage.md` for each Kiro feature used.
6. Open a PR that links the issue and the requirement numbers it covers.

## Feature map

| Kiro feature | Use it when | Lives in | City district (#3) |
|---|---|---|---|
| Steering | A rule must hold in every session | `.kiro/steering/` | Courthouse |
| Specs | Starting any feature | `.kiro/specs/<feature>/` | Planning office |
| Agents | A ghost needs its own role and rules | `.kiro/agents/` | Residential |
| Hooks | A check should run on an event (save, task done) | `.kiro/hooks/` | Guard posts |
| MCP | A tool or shared service is needed (ghost ledger, approval queue) | `.kiro/settings/mcp.json` | Harbor |
| Powers | A bundle of tools and guidance is worth installing | `~/.kiro/powers/` only (global, no project path), so not a repo building | none |
| Skills | A procedure repeats | `.kiro/skills/` | Keeper's library |
| Workflows | A multi-step recipe repeats | `.kiro/workflows/` | Rail yard |
| Memory (our own store) | Buried ghosts and their reasons must persist | Our server store, not Walrus (out of MVP) | Graveyard |
| Tool approvals | A human must confirm an action | Our own queue (MCP tools plus a hook). Kiro permissions are not in the repo and Kiro Web has no interactive approvals | Gate |

Kiro has no API that lists specs, hooks, skills or workflows, so the city reads the repo's `.kiro/` files directly. Confirm folder names against the Kiro docs before creating a new kind of file.

## Writing steering

- `product.md`: what the product is, who it is for, rules that must always hold.
- `tech.md`: stack, layout, allowed calls, workflow.
- One steering file per ghost for its role and limits. Add it when the ghost agent is created, not before.
- Keep rules testable. "Every briefing line cites a memory ID" can be checked. "Be spooky" cannot, so keep it short.

## Writing spec tasks

- One task, one outcome a reviewer can check.
- Name the requirement numbers it covers, as in the current `tasks.md`.
- If a task needs a decision, write the decision into `design.md` first.

## Evidence template for `kiro-usage.md`

```
### <Kiro feature>: <short title>
- Date:
- Task or issue:
- What we asked Kiro to do:
- Result (file, commit or PR link):
- What worked or did not:
```

## Contest facts to keep in view

Checked by John against the official rules and Kiro docs. Re-read the Rules page before submitting.

- Kiroween 2026 accepts new projects built during the submission period, Oct 30 to Dec 4, 2026. Write fresh code through Kiro specs, copy no files from earlier projects, and disclose prior work in the README.
- A write-up of how Kiro was used is expected.
- Keep the last 2 days for the video and polish.
- Credits request deadline is Dec 1, 2026, 12:00 PM PT (issue #1).
- Milestones: working slice Nov 22, scope freeze Nov 27, code freeze Dec 2, video and submission Dec 3-4.

## Environment notes

- The Kiro Web agent sandbox blocks npm and external CDNs. Installs, builds and visual checks must be run locally.
- Package versions in `web/` and `server/` are not verified until installed locally.

## Vocabulary

- **Crew**: the four custom agents (Chief, Scout, Builder, Keeper).
- **Ghost**: a live problem in the repo (a stale spec task, an action that broke a steering decision). Every ghost cites `file:line`.

## Where decisions live

The "Decisions so far" comment in issue #2. Add new decisions there, and put a one-line link in the related issue.
