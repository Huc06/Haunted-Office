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

## Prior work
Kiroween accepts new projects only. Earlier related work:
- An earlier Walrus Memory and Telegram briefing idea by the same team (see issue #2). Its planning documents were rewritten for the current scope. Authors have not yet confirmed that no files were copied from that project.
- The city's look (districts, toy-city meshes, panels, sounds) was first prototyped in Google AI Studio on 2026-11-26 as a Vite app with made-up data; that prototype is not in this repo; the `web/` city was then written with Kiro through the haunted-city spec, using the prototype only as visual reference.

## Docs
- [Kiro handbook](docs/kiro-handbook.md): how we use Kiro on this project.
- [Kiro usage log](docs/kiro-usage.md): which Kiro feature did which job.

## License
MIT. See [LICENSE](LICENSE).
