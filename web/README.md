# Haunted Office web

The Next.js city for Haunted Office. It renders a procedural React Three Fiber toy city from real `.kiro/` files discovered on the Next.js server.

## Run locally

```sh
cd web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use `npm run build` for the production build, then `npm start` to serve it.

## What is real

- `src/lib/city-reader.ts` discovers the repository's `.kiro/` items on the server. It resolves the repository root and each candidate's real path before reading it, and ignores a symlink that escapes the repository.
- The city has a district for every unit defined in the City layout. A building only appears when its source item exists: immediate spec directories, skills with `SKILL.md`, steering files, declared hook entries, MCP entries, agent files, and workflow files.
- The browser receives derived building data only. It never reads the filesystem.
- Ghost citations in `src/data/ghosts.mock.json` point to current repository lines. A ghost whose building does not exist waits at the Gate. Buried ghosts appear in the Graveyard.

## What is mock or local-only

- Ghost records come from `src/data/ghosts.mock.json` until the MCP server is implemented.
- Approve, exorcise, bury, and revive are labelled **Local preview**. They change React state only, make no network request or persistent write, and reset on reload. Burial requires a reason.
- The Keeper's log records only those in-memory preview actions.
- Camera focus, selection, animations, and sound mute state remain in memory. Web Audio tones are generated after a user gesture; there are no audio assets.

## Deployment security

`POST /api/ghosts` accepts only same-origin JSON requests to limit cross-site requests. This is not user authentication. Do not expose the web app publicly unless real authentication and authorization protect it in front of the app; the server-side MCP Resolver Token (`HAUNTED_OFFICE_RESOLVER_TOKEN`) can change shared Ghost records. Without that variable the city falls back to local preview.

Crew figures appear in the Plaza only when matching real agent definitions exist under `.kiro/agents/`; task 8 adds those definitions.
