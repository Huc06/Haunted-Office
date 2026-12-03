# Product: Haunted Office

Category: Kiroween 2026, Costume Contest (spooky, polished UI built spec-first with Kiro).

## What it is
Your repo's `.kiro/` is a city. Each real item (steering file, spec, agent, hook, skill, MCP server, workflow) is a building. When an agent on any Kiro surface breaks what the team decided, a hook stops it and a ghost appears on the building that holds that decision. Each ghost cites `file:line`. You can approve, exorcise, bury or revive a ghost from the city, the IDE, the CLI or Kiro Crew.

Pitch: your repo's unfinished business comes back as ghosts that can prove where they came from.

## Who it is for
A small team using Kiro on one repo that forgets what it decided.

## Vocabulary
- **Crew**: the four custom agents (Chief, Scout, Builder, Keeper).
- **Ghost**: a live problem in the repo, such as a stale spec task or an agent action that broke a steering decision.
- **Building**: one real item under `.kiro/`.
- **Code district**: shows real source files reached by traced commits.

## Rules for every change
- Every ghost cites a source (`file:line`). No source, no ghost.
- Buildings come from real `.kiro/` files. Never draw a building for something that does not exist.
- A ghost action (approve, exorcise, bury, revive) goes through one MCP server, so every Kiro surface sees the same state.
- Buried ghosts and their reasons persist in our own store.
- Ephemeral UI state (positions, animations, camera) is never stored.
- Characters are original. No hotel setting, neck bolts, flat head, green skin, film names or silhouettes. Music is made in code.
- Keep the theme consistent: spooky copy, plain facts.

## Out of scope for the hackathon
Telegram briefings, Walrus/Sui/Tatum, omnichannel, payments, mobile apps, multiplayer.

## Prior work
This project must be new work. Write fresh code through Kiro specs and copy no files from earlier projects. Earlier related work is disclosed in the README.
