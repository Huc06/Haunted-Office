# web

The haunted city. See `.kiro/specs/haunted-city/design.md` (section "City layout").

- Buildings come from the repo's real `.kiro/` folder, read on the server for each request (`src/lib/kiro.ts`). A district with no files is an empty lot.
- Ghosts come from `src/data/ghosts.mock.json` until the MCP server exists. The server reads the text at each ghost's `source` line.
- Approve, exorcise, bury and revive work as a local preview: state lives in the open tab only and resets on reload. Spec task 6 connects them to the MCP server.
- The scene uses React Three Fiber and drei. Meshes, textures and sounds are generated in code (`src/city/`).

## Run
```
npm install
npm run dev
```
Open http://localhost:3000. The app reads `../.kiro/` by default. Set `KIRO_REPO_ROOT` to point it at another repo.

Checked on 2026-11-27: the pinned versions in `package.json` install from npm, `npm run build` passes, and `package-lock.json` is committed.

Mock data: `.kiro/steering/decisions.md` does not exist yet (spec task 4 creates it), so ghost g-001 waits at the Gate. The other `source` values point at real lines in the repo.
