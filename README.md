# Haunted Office

Your repo's `.kiro/` is a haunted city. Each real item (steering, spec, agent, hook, skill, MCP server, workflow) is a building. When an agent on any Kiro surface breaks what the team decided, a hook stops it and a ghost appears on the building that holds that decision, citing `file:line`. Approve, exorcise, bury or revive it from the city, the IDE, the CLI or Kiro Crew.

Built for Kiroween 2026, Costume Contest category.

## Status
The city in `web/` draws one building per real `.kiro/` item and shows mock ghosts (spec tasks 1 and 5). Ghost actions are a local preview until the MCP server exists. Specs are in `.kiro/specs/haunted-city/`. Steering is in `.kiro/steering/`. To run the city, see [web/README.md](web/README.md).

## Prior work
TODO (Hulk, John): list earlier related projects here and state that no files were copied. Kiroween requires new projects only.

- The city's look (districts, building and crew meshes, sounds, panels) was first prototyped in Google AI Studio on 2026-11-26 as a Vite app with made-up data. It was ported into `web/` on 2026-11-27: rewritten for Next.js and React Three Fiber, connected to the real `.kiro/` folder and the ghost schema in `design.md`, and stripped of its sample data and unused Gemini code.

## License
MIT. See [LICENSE](LICENSE).
