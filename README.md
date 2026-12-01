# Haunted Office

Your repo's `.kiro/` is a haunted city. Each real item (steering, spec, agent, hook, skill, MCP server, workflow) is a building. When an agent on any Kiro surface breaks what the team decided, a hook stops it and a ghost appears on the building that holds that decision, citing `file:line`. Approve, exorcise, bury or revive it from the city, the IDE, the CLI or Kiro Crew.

Built for Kiroween 2026, Costume Contest category.

## Status
`web/` now draws one building per real `.kiro/` item with mock ghosts (spec tasks 1 and 5). Ghost actions are a labelled local preview until the MCP server exists; see [`web/README.md`](web/README.md) to run it.

## Prior work
Kiroween accepts new projects only. Earlier related work:
- An earlier Walrus Memory and Telegram briefing idea by the same team (see issue #2). Its planning documents were rewritten for the current scope. Authors have not yet confirmed that no files were copied from that project.
- The city's look (districts, toy-city meshes, panels, sounds) was first prototyped in Google AI Studio on 2026-11-26 as a Vite app with made-up data; that prototype is not in this repo; the `web/` city was then written with Kiro through the haunted-city spec, using the prototype only as visual reference.

## Docs
- [Kiro handbook](docs/kiro-handbook.md): how we use Kiro on this project.
- [Kiro usage log](docs/kiro-usage.md): which Kiro feature did which job.

## License
MIT. See [LICENSE](LICENSE).
