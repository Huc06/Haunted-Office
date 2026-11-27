# Haunted Office server

With the hook in `.kiro/hooks/`, Kiro tools in this repository are checked against recorded decisions. The guard immediately allows only its explicit read-only tool list; all other tools require a running `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN` server unless fail-open applies to an unreachable or timed-out server.

The Node 22 server stores shared Ghosts and recorded decisions in one atomic JSON snapshot. It exposes the four shared-state tools through a bearer-authenticated Streamable HTTP MCP endpoint:

- `list_ghosts`
- `resolve_ghost`
- `record_decision`
- `check_approval`
- `list_decisions` (used by the decision synchronizer)

## Run locally

Use Node 22 and run these commands from `server/`:

```sh
npm install
cp .env.example .env
# Replace the placeholder token in .env, then load it for the current shell.
set -a; source .env; set +a
npm run dev
```

`npm run dev` watches the TypeScript entrypoint. `npm run build && npm start` runs the compiled server. The development server always binds plain HTTP to `127.0.0.1`, even when `HAUNTED_OFFICE_HOST` is set.

The required `HAUNTED_OFFICE_TOKEN` is never logged. `PORT` defaults to `8787`, and `HAUNTED_OFFICE_STORE` defaults to `server/data/ghosts.json` when the package runs from this directory. The store path is gitignored. In production, the server binds `HAUNTED_OFFICE_HOST` (default `0.0.0.0`) over HTTP for a hosting platform to terminate TLS. Set both `HAUNTED_OFFICE_TLS_CERT` and `HAUNTED_OFFICE_TLS_KEY` to PEM file paths only when this process should terminate HTTPS itself.

## Call the endpoint

After setting and exporting the token, initialize an MCP connection, then call a tool. The examples keep the token out of command output.

```sh
curl --fail-with-body \
  -H "Authorization: Bearer $HAUNTED_OFFICE_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' \
  http://127.0.0.1:8787/mcp
```

A missing or invalid bearer token returns HTTP `401` before the MCP server creates a tool or touches the store.

## Decision synchronization and guard hook

The guarded decisions live in `../.kiro/steering/decisions.md`, one non-comment `guard | reason` entry per line. With `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_TOKEN` exported, synchronize it from `server/`:

```sh
npm run sync-decisions
```

The synchronizer records each decision with its `.kiro/steering/decisions.md:<line>` source and skips an existing matching guard/source pair. It prints counts only and never prints the token.

Kiro runs the repository-root PreToolUse hook through this script:

```sh
npm run decision-guard
```

The script reads one hook JSON payload from standard input. It immediately allows its short explicit read-only list (`fs_read`, `read_file`, `grep`, `grep_search`, `glob`, `file_search`, `read`, `ls`, and `list_directory`) without calling the server. Every other tool is checked with `check_approval`, with the token only in the bearer Authorization header. A matched decision writes its reason and ghost ID, then exits 2. A non-match exits 0. A server failure, malformed response, MCP error result, or five-second timeout fails closed with exit 2. Set `HAUNTED_OFFICE_GUARD_FAIL_OPEN=1` only for local work or demos to allow an unreachable or timed-out server with a warning; it never allows configuration errors, malformed/error responses, or MCP `isError` results.

The guard also protects its own controls. Without an explicit maintenance override, it blocks any tool path or shell command that targets `.kiro/hooks/**`, `.kiro/steering/decisions.md`, `server/package.json`, `server/package-lock.json`, `server/src/decision-guard.ts`, `server/src/mcp-client.ts`, `server/src/decision-file.ts`, or any `.npmrc`. Path checks resolve relative segments and existing symlinks from the repository root; shell checks recognize the same paths with either separator. Set `HAUNTED_OFFICE_GUARD_MAINTENANCE=1` in the hook process environment only for deliberate guard maintenance. That override allows a protected action and prints that self-protection is disabled.

## Kiro remote configuration

The intended `.kiro/settings/mcp.json` entry uses Kiro's `${VARIABLE_NAME}` syntax for both `HAUNTED_OFFICE_MCP_URL` and the Authorization header. Set `HAUNTED_OFFICE_MCP_URL` to the deployed HTTPS URL ending in `/mcp`, approve both environment variables in Kiro's MCP settings, and set `disabled` to `false`; the entry must contain no literal token or production URL.

## Checks

```sh
npm test
npm run build
```
