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
# Replace both placeholder tokens in .env with different long random values, then load them for the current shell.
set -a; source .env; set +a
npm run dev
```

`npm run dev` watches the TypeScript entrypoint. `npm run build && npm start` runs the compiled server. The development server always binds plain HTTP to `127.0.0.1`, even when `HAUNTED_OFFICE_HOST` is set.

Both `HAUNTED_OFFICE_TOKEN` (the Agent Token) and `HAUNTED_OFFICE_RESOLVER_TOKEN` (the Resolver Token) are required, must differ, and are never logged. The Agent Token allows `list_ghosts`, `list_decisions`, `check_approval`, and `search_context`. The Resolver Token allows all six tools, including `resolve_ghost` and `record_decision`. Give the Resolver Token only to human surfaces. `PORT` defaults to `8787`, and `HAUNTED_OFFICE_STORE` defaults to `server/data/ghosts.json` when the package runs from this directory. The store path is gitignored. In production, the server binds `HAUNTED_OFFICE_HOST` (default `0.0.0.0`) over HTTP for a hosting platform to terminate TLS. Set both `HAUNTED_OFFICE_TLS_CERT` and `HAUNTED_OFFICE_TLS_KEY` to PEM file paths only when this process should terminate HTTPS itself.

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

A missing or invalid bearer token returns HTTP `401` before the MCP server reads the body or touches the store. The Agent Token calling `resolve_ghost` or `record_decision` returns HTTP `403`, runs no tool and changes nothing. To call every tool with `curl`, use `$HAUNTED_OFFICE_RESOLVER_TOKEN` in the header.

## Decision synchronization and guard hook

The guarded decisions live in `../.kiro/steering/decisions.md`, one non-comment `guard | reason` entry per line. With `HAUNTED_OFFICE_MCP_URL` and `HAUNTED_OFFICE_RESOLVER_TOKEN` exported (recording a decision needs the Resolver Token), synchronize it from `server/`:

```sh
npm run sync-decisions
```

The synchronizer records each decision with its `.kiro/steering/decisions.md:<line>` source and skips an existing matching guard/source pair. It prints counts only and never prints the token.

Kiro runs the repository-root PreToolUse hook through this script:

```sh
npm run decision-guard
```

The script reads one hook JSON payload from standard input. It immediately allows the engine read-only tools (`read_file`, `grep_search`, `file_search`, and `list_directory`) and the Haunted Office read-only MCP tools (`list_ghosts`, `list_decisions`, and `search_context`) without calling the server. Haunted Office tool names are recognized bare, as `mcp_haunted_office_<tool>`, or as `@haunted-office/<tool>`. Every other tool is checked with `check_approval`, with the token only in the bearer Authorization header. A matching decision writes `Decision guard blocked: <reason>. Ghost ID: <id>. Ask the owner to decide in the Haunted Office city, then retry the same action.` and exits 2. A non-match exits 0. Kiro's documented hook payload carries `tool_name`, `tool_input`, and `session_id`, but no dependable CLI-or-IDE marker. The guard accepts an explicit payload `surface`; otherwise set `HAUNTED_OFFICE_SURFACE=cli` or `HAUNTED_OFFICE_SURFACE=ide` in the hook environment. The fallback remains `ide`. Documentation writes to `README.md` and Markdown files under `docs/` or `.kiro/specs/` omit their text from guard matching; code, manifests, and lockfiles remain fully checked. A server failure, malformed response, MCP error result, or five-second timeout fails closed with exit 2. Set `HAUNTED_OFFICE_GUARD_FAIL_OPEN=1` only for local work or demos to allow an unreachable or timed-out server with a warning. If either `HAUNTED_OFFICE_MCP_URL` or `HAUNTED_OFFICE_TOKEN` is missing, this setting also allows the action with a clear “guard not configured” warning. Without fail-open, missing configuration blocks. Fail-open never allows other configuration errors, malformed/error responses, or MCP `isError` results.

The guard also protects its own controls. Without an explicit maintenance override, it blocks any tool path or shell command that targets `.kiro/hooks/**`, `.kiro/steering/decisions.md`, `server/package.json`, `server/package-lock.json`, `server/tsconfig.json`, `server/node_modules/**`, the tested direct/transitive guard source-import list (`server/src/decision-guard.ts`, `server/src/mcp-client.ts`, and `server/src/ghost-store.ts`), or any `.npmrc`. It canonicalizes existing paths with `realpathSync.native`. For a new target, it canonicalizes the nearest existing parent before appending the remainder, preventing a symlinked parent from hiding a protected target. It compares lower-cased repository-relative paths on darwin and win32. Set `HAUNTED_OFFICE_GUARD_MAINTENANCE=1` in the hook process environment only for deliberate guard maintenance. That override allows a protected action and prints that self-protection is disabled.

Shell self-protection is a lexical check of command text and can be bypassed by indirection such as variables, globs, `cd`, or generated paths. Real protection needs OS-level read-only permissions on the guard files or a guard that runs outside the agent's writable workspace. This is future work.

## Owner notifications and surface

The browser inbox sees decision Ghosts while the city tab is open. To alert the owner outside that tab, set `HAUNTED_OFFICE_NOTIFY=macos` on macOS to schedule a system notification. Set `HAUNTED_OFFICE_CITY_URL` to the city page when it is not `http://localhost:3000`.

For a webhook, set `HAUNTED_OFFICE_NOTIFY_WEBHOOK` to an HTTPS endpoint. HTTP is accepted only for `localhost` or `127.0.0.1` development endpoints. `HAUNTED_OFFICE_NOTIFY_FORMAT` selects `slack`, `discord`, `ntfy`, or `json` (the default). The notifier sends only the decision Ghost ID, short label, reason, source, surface, and City URL. It never sends tokens, tool input, evidence, or file contents, and it never logs the webhook URL. A failed owner notification does not delay or change a guard result.

Kiro's documented hook payload does not reliably identify CLI versus IDE. Set `HAUNTED_OFFICE_SURFACE=cli` or `HAUNTED_OFFICE_SURFACE=ide` in the guard process environment when the payload does not supply `surface`; the guard otherwise records `ide`. An approved decision permits exactly one retry of the same effect for 30 minutes. File retries are scoped to canonical repository paths, while shell retries use the normalized program and subcommand plus repository paths; `npm i` and `npm install` are the same command scope.

## Scan stale spec tasks

`npm run scan-stale` scans this repository's committed `.kiro/specs/*/tasks.md` files locally. It finds unticked `- [ ]` lines older than the configured threshold, writes or updates their `stale-task` Ghosts in the shared Ghost Store, and exorcises matching open Ghosts when tasks are ticked or removed. The scanner makes no network requests.

Set `HAUNTED_OFFICE_STORE` to the JSON store shared with the MCP server. `HAUNTED_OFFICE_STALE_DAYS` is optional and defaults to `3` only when it is absent. When present, it must be a positive whole number of days. A task is stale only after its age is strictly greater than that number of days.

From `server/`, scan with a separate local store, for example:

```sh
HAUNTED_OFFICE_STORE=/tmp/haunted-office-ghosts.json \
HAUNTED_OFFICE_STALE_DAYS=3 \
npm run scan-stale
```

## Scan decision drift

The Decision Drift Scanner finds guarded decision tokens already present in committed package metadata and non-test source files. It creates or updates source-cited Courthouse Ghosts in `HAUNTED_OFFICE_STORE`, exorcises open Ghosts when their match disappears, retains buried Ghosts, and makes no network request.

Run it from the repository root:

```sh
cd server && npx tsx src/scan-drift.ts
```

Set `HAUNTED_OFFICE_STORE` first when a separate local store is needed.

An npm `scan-drift` script is pending owner approval, so do not add or rely on one yet.

## Kiro remote configuration

The intended `.kiro/settings/mcp.json` entry uses Kiro's `${VARIABLE_NAME}` syntax for both `HAUNTED_OFFICE_MCP_URL` and the Authorization header. Set `HAUNTED_OFFICE_MCP_URL` to the deployed HTTPS URL ending in `/mcp`, approve both environment variables in Kiro's MCP settings, and set `disabled` to `false`; the entry must contain no literal token or production URL.

## Checks

```sh
npm test
npm run build
```
