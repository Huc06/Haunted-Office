# Haunted Office server

The Node 22 server stores shared Ghosts and recorded decisions in one atomic JSON snapshot. It exposes the four shared-state tools through a bearer-authenticated Streamable HTTP MCP endpoint:

- `list_ghosts`
- `resolve_ghost`
- `record_decision`
- `check_approval`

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

## Kiro remote configuration

The intended `.kiro/settings/mcp.json` entry uses Kiro's `${VARIABLE_NAME}` syntax for both `HAUNTED_OFFICE_MCP_URL` and the Authorization header. Set `HAUNTED_OFFICE_MCP_URL` to the deployed HTTPS URL ending in `/mcp`, approve both environment variables in Kiro's MCP settings, and set `disabled` to `false`; the entry must contain no literal token or production URL.

## Checks

```sh
npm test
npm run build
```
