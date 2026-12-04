# For judges: Haunted Office in 60 seconds

**What it is.** A `PreToolUse` hook stops a Kiro agent at the moment it breaks a decision the team wrote in `.kiro/steering/decisions.md`. A ghost then appears on that file's building in a 3D city made from the repo's real `.kiro/` folder, citing `file:line`. A human resolves it from the city, the IDE or the CLI. The agent holds a different token and cannot approve its own ghost. The owner is told (a toast, an inbox and a chime in the city, or a macOS notification or webhook), and an approval lets one matching retry through within 30 minutes.

**Category:** Costume Contest. The costume does a job: every building is a real `.kiro/` item, and every ghost is a blocked action with a source.

## Check it in 2 minutes (Node 22, git, no keys)

```sh
git clone https://github.com/Huc06/Haunted-Office.git && cd Haunted-Office
npm --prefix server ci
npm run verify        # 9 PASS lines, exit 0
npm run demo:haunt    # a labelled saboteur tries 3 violations; 3 of 3 stopped
npm run replay        # this repo's history through the guard: 7 of 64 commits at 151420a, all false alarms (see README)
```

To watch the ghost land in the city, follow [Live ghosts in the city](../README.md#live-ghosts-in-the-city).

## Each criterion, and where to look

| Criterion | Claim | Check it |
|---|---|---|
| Impact | Written decisions stop being suggestions: an agent on any Kiro surface is blocked when it breaks one, and the block leaves a sourced record a human must resolve | `npm run demo:haunt`; `npm run replay` to try a decision on your own history first; [Attacks we tried](../README.md#attacks-we-tried), including what is **not** stopped |
| Technological implementation (Kiro) | Spec-first build with EARS requirements traced to tasks, a `PreToolUse` hook, steering that is also the guard list, an MCP server wired through `.kiro/settings/mcp.json`, four custom agents and two skills | [`.kiro/`](../.kiro/), [`docs/kiro-usage.md`](kiro-usage.md), [write-up](submission/writeup.md) |
| Design | The city is drawn only from items that exist; labels never overlap; reduced-motion and contrast are tested | `npm --prefix web test` (label collision, viewport, colour contrast tests) |
| Innovation | The guard and the record are one thing: the hook's exit 2 creates the ghost, and the ghost's source is the steering line that stopped the agent | [`server/src/decision-guard.ts`](../server/src/decision-guard.ts), [`server/src/ghost-store.ts`](../server/src/ghost-store.ts) |
| Presentation | Every claim has a command or test, and the README says what is not built | [What's real, and what isn't yet](../README.md#whats-real-and-what-isnt-yet) |

## The guard guarded its own build

While Kiro built this project, the decision hook blocked Kiro itself. Each case is logged in [`docs/kiro-usage.md`](kiro-usage.md):
- task 4: with the hook in the repo and no server running, Kiro could not write until we used the opt-in fail-open switch;
- task 7: Kiro was blocked from editing `server/package.json` (guard infrastructure), so the owner added that one line;
- task 18: a package-inspection command was blocked by self-protection, a false positive we kept as fail closed;
- task 21: one combined read command was blocked before any guarded file changed.

## Not built

The Kiro Crew App forwarder (task 9). The workflow recipe (`.kiro/workflows/decision-review.workflow.json`) exists and its shape is tested, but it has not been run in a Kiro workflow session.

There is no hosted instance, on purpose: Haunted Office is a local developer tool. The guard has to run where the agent runs, and the city reads your own `.kiro/` folder. The demo video is on the Devpost page.
