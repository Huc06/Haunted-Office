---
name: write-spec-task
description: Add bounded Haunted Office requirements and implementation tasks to an existing Kiro specification.
---

# Write a specification task

1. Read the relevant `requirements.md`, `design.md`, and `tasks.md` before proposing a change. Keep the work within the requested feature.
2. Add requirements in EARS form, using continued requirement numbers. Use `WHEN`, `WHERE`, or `IF ... THEN` language and name observable behavior.
3. Add a short design note before task work when a decision or implementation approach needs recording.
4. Add small, checkable task sub-items. Each sub-item must name the requirement numbers it covers.
5. Require focused tests using Node `node:test` and `fast-check` when inputs vary. Do not add dependencies unless the specification explicitly permits them.
6. Never tick unfinished work. Tick a task only after its implementation and required verification finish successfully.
