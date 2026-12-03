# Social post and blog (drafts)

## Social post (Social Blitz Prize)

The post **must start with `#KiroweenHackathon26`**. Add the post link to the submission form.

```
#KiroweenHackathon26 Haunted Office: your repo's .kiro/ folder becomes a haunted city. When an agent breaks a decision your team wrote down, a Kiro hook blocks it and a ghost appears on the file that holds the rule, with the exact line. The agent can't approve its own ghost. Built spec-first with @kirodotdev. <repo link> <video link>
```

TODO: check the official Kiro handle and whether the Rules ask for specific tags before posting. Keep it under the platform's length limit.

## Blog post (Bonus Blog Post)

It must mention Kiroween 2026. Add the link to the submission form.

Working title: **An agent can't approve its own ghost**

Outline:

1. **The problem.** Decisions live in a file. Agents don't have to respect a file. Show the one-line decision: `better-sqlite3 | Local builds have no new database dependency.`
2. **The idea.** `.kiro/` is a city. A decision is a building. A violation is a ghost with a `file:line`.
3. **The hook.** A `PreToolUse` hook, exit code 2, fail closed. What happened when the hook blocked Kiro itself while it was building the hook, and what we changed.
4. **One ledger, every surface.** Why the MCP server had to be remote and use bearer headers: stdio servers run once per client, cloud sessions cannot reach localhost, and Kiro Web ignores `oauth`. (Source: the research in issue #3. Re-check before publishing.)
5. **The flaw we found in our own design.** One token let an agent approve its own ghost. The split into an Agent Token and a Resolver Token. The 403 test. What is still not stopped.
6. **Spec-first with Kiro.** Spec mode, then code. Property-based tests. Show one spec commit and the feature commit after it.
7. **What we would do next.** Crew App, the saboteur in the city, replaying real git history through the guard.

Rules for the post: only claim what `npm run verify` and the demo actually showed. Say who wrote what, as in `docs/submission/writeup.md`.
