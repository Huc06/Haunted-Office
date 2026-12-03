# Kiro usage log

Evidence of which Kiro feature did which job. Add an entry at the time the feature is used. Process and template: [kiro-handbook.md](kiro-handbook.md).

## Entries

### Specs: haunted-briefing requirements and tasks
- Date: 2026-11-14
- Task or issue: initial planning
- What we asked Kiro to do: write requirements and tasks for the morning briefing.
- Result: `.kiro/specs/haunted-briefing/requirements.md` and `tasks.md`.
- What worked or did not: design.md is still missing.

### Steering: product and tech rules
- Date: 2026-11-14
- Task or issue: initial planning
- What we asked Kiro to do: record rules that must hold in every session (citations, read-only web office, no UI state in memory).
- Result: `.kiro/steering/product.md` and `tech.md`.
- What worked or did not: to be filled in once the rules have been applied in code.

### Specs: concise Ghost labels
- Date: 2026-12-03
- Task or issue: haunted-city task 15
- What we asked Kiro to do: add source-based Ghost labels and group crowded city labels without exposing internal IDs.
- Result: `.kiro/specs/haunted-city/` task 15 and `web/src/lib/ghost-label.ts` with city, Inspector, Keeper's log, and Node test updates.
- What worked or did not: the presentation change remained derived from the shared Ghost schema, so it did not change MCP or store records.
### Skills: Crew ghost and spec procedures
- Date: 2026-12-03
- Task or issue: haunted-city task 16
- What we asked Kiro to do: add real Keeper and Chief skills with tested exclusive profile loading.
- Result: `.kiro/skills/` contains `explain-ghost` and `write-spec-task`; Keeper's Library discovers both.
- What worked or did not: documented `skill://` resources validated for both profiles.

### Specs: decision drift ghosts
- Date: 2026-12-03
- Task or issue: haunted-city task 17
- What we asked Kiro to do: specify and implement a local scanner for committed guarded-decision drift.
- Result: continued EARS requirements, a design section, task 17, and tested server scanner files.
- What worked or did not: the scanner reuses the decision parser and Ghost Store without an npm-script change pending owner approval.

### Specs: city explanation and agent connection
- Date: 2026-12-03
- Task or issue: haunted-city task 18
- What we asked Kiro to do: explain the city in place and document the real Kiro connection files without exposing credentials.
- Result: task 18 adds the fold-safe city card, server-rendered connection page, and Node tests for fold rules and redaction.
- What worked or did not: the decision guard blocked an unrelated package-inspection command because it treated it as guard-file self-protection; no guarded files were changed.

### Specs: city relations and Find in the city
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city tasks 19 and 20
- What we asked Kiro to do: derive only real `.kiro/` building relations and a source-line search index on the server, then show them in the city.
- Result: continued EARS requirements, design notes, task sub-tasks, server-only city derivation, relation Inspector records, and accessible ranked search.
- What worked or did not: fixture tests verify contained references, source lines, length limits, and ranking; no browser filesystem access or generated summaries were added.

### Specs: Halloween night palette
- Date: 2026-12-03
- Task or issue: haunted-city task 21
- What we asked Kiro to do: re-theme the readable toy city for Halloween night with shared UI and scene colour tokens.
- Result: added typed scene palette, dark-plum UI tokens, night fog and lighting, and WCAG contrast coverage.
- What worked or did not: web tests and TypeScript validation pass; one combined read command was blocked by guard self-protection before any guarded file was changed.

### Specs: file-derived Building content
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 23
- What we asked Kiro to do: derive Building content only from real `.kiro/` files and show it in the city and Inspector.
- Result: server-derived Spec floors, task windows and cap plaques; Steering heights and decision lamps; Agent resource lights; Skill H2 shelves; and fixture-tree tests.
- What worked or did not: web and server Node tests plus TypeScript checks passed without new dependencies or edits to guarded server files.

### Specs: collision-safe city labels
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 22
- What we asked Kiro to do: add deterministic screen-space label collision handling for the Whole city view.
- Result: added district-priority collision placement, label markers with hover/focus reveal, focused-district label reveal, and Node tests.
- What worked or did not: `web` and `server` Node tests and TypeScript checks passed without changing dependencies or server guard files.

### Specs: fog of forgetting
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 24
- What we asked Kiro to do: derive Git-backed Building freshness and show age-based fog without obscuring sourced city facts.
- Result: cached server-side Last Touched records, palette-backed fog volumes, a default-on dock control, Inspector facts, and temporary-Git-fixture tests.
- What worked or did not: web and server tests plus TypeScript checks passed; Git calls use `execFile` argument arrays and source paths remain repository-contained.

### Specs: `.kiro/` time machine
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 25
- What we asked Kiro to do: derive bounded `.kiro/` history and place its deleted-item and commit facts in the city outskirts.
- Result: HEAD-cached timeline data, slider controls, Old town ruins, Timeline road milestones, extended city framing, and temporary Git-fixture tests.
- What worked or did not: history remains server-derived and only repository-contained `.kiro/` paths are parsed.

### Specs: traceability bridges and Code district
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 26
- What we asked Kiro to do: connect requirement and task sources to their ticking commits and reached source files.
- Result: a HEAD-cached trace reader, temporary-Git-fixture coverage, Code district buildings, Inspector Trace records, and Planning-office bridge lines.
- What worked or did not: Git access is restricted to `execFile` argument arrays and reached source paths are filtered before visual use.

### Specs: outskirts ring polish
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 28
- What we asked Kiro to do: resolve whole-city ring label, marker, dock, grid, framing, and Ghost-badge issues at the wide city viewport.
- Result: shared no-wrap label treatment, collision-aware base markers and Old town labels, compact ring grids, dock-owned Time machine controls, and pure collision/grid/framing tests.
- What worked or did not: web and server tests plus TypeScript checks pass; both local routes return HTTP 200 without a build error. Headless Chrome at 2880×1624 initialized the controls but did not paint the WebGL scene on this host, so the browser visual verification remains unticked.

### Specs: compact dock and free city canvas
- Date: 2026-12-03
- Task or issue: GitHub issue #26, haunted-city task 28.7–28.10
- What we asked Kiro to do: keep the dock compact at the laptop viewport, reserve its measured height for the explainer and Whole-city camera, and prevent fallback dots from entering district label cards.
- Result: the dock now has one scrollable District row with collapsed Time controls, the explainer folds below 760px and clears the measured dock, and Whole-city framing uses the remaining canvas.
- What worked or did not: `cd web && npm test` (52 passing), `npx tsc --noEmit -p .`, and `curl http://localhost:3000/` (200, no Build Error) pass. Pure tests cover both bottom-UI budgets, both framing sizes, and Gate-label marker rejection.
