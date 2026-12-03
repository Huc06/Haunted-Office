---
name: explain-ghost
description: Explain one Haunted Office Ghost when its source, cause, and owner options need a factual review.
---

# Explain one Ghost

1. Use the haunted-office MCP `list_ghosts` tool to read the shared Ghost list. Locate the requested Ghost by its ID or the identifying detail the owner supplied. Do not use a cached or invented record.
2. For a source-context question, use the read-only haunted-office MCP `search_context` tool. Return only its cited `file:line` results and exact returned lines. Do not generate a summary or call a Ghost-resolution tool.
3. Check that the Ghost has a `file:line` source. Open that exact file and line. Quote only the cited source line, with no surrounding source lines.
4. State why the Ghost exists. Describe a `stale-task` Ghost as an unticked stale task. Describe a `decision` Ghost as an action that matched a guarded decision. For any other type, state only the type recorded by the shared Ghost list.
5. State the owner's available choices: approve, exorcise, or bury with a non-empty reason. Explain the facts and options, but never choose or perform an action.
6. Never call a Ghost-resolution tool, change files, invent a source, or claim to have opened a source that cannot be read. If the Ghost or valid cited source cannot be found, say so plainly.
