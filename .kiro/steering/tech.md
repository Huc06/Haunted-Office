# Tech and structure

## Stack
- TypeScript on Node 22 for the server (MCP server, ghost engine, hook endpoint).
- `web/`: Next.js (App Router, TypeScript), React, three.js with React Three Fiber and drei. WebGLRenderer for the MVP. Effects (bloom, depth of field) come after the core works.
- Pin exact versions and commit the lockfile. Versions in `web/package.json` were taken from npm on 2026-11-17 and must be confirmed on first local install.
- One remote HTTPS MCP server with bearer-header auth. Kiro Web ignores `oauth`, cannot reach localhost, and stdio servers run once per client, so the shared state must live in a remote server.
- Our own store for ghosts and buried reasons. No external memory store in the MVP.

## Layout
- `server/`: MCP server, ghost engine, hook endpoint.
- `web/`: the city.
- `docs/`: handbook and Kiro usage log.
- `.kiro/`: steering, specs, hooks, agents, skills, workflows, `settings/mcp.json`. Stays in the repo root and is never gitignored.

## Kiro facts we rely on (checked in #3, partly untested)
- No API lists specs, hooks, skills or workflows. The city reads the repo's `.kiro/` files.
- Powers are global (`~/.kiro/powers/`), so they cannot be repo buildings.
- `PreToolUse` hooks block with exit code 2. Kiro Web has no interactive approvals, so our hook is its only gate.
- Crew Gateway is local (`localhost:5476`). A Crew App forwards events to our server.
- Untested: Crew `approval` payload, whether a hook's `curl` in Kiro Web follows the sandbox network setting, the `tasks.md` checkbox format.

## Kiro workflow
- Specs first: each feature has requirements, design and tasks under `.kiro/specs/`.
- Follow `docs/kiro-handbook.md`. Log evidence in `docs/kiro-usage.md`.
