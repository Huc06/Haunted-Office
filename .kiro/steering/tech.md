# Tech and structure

## Stack
- TypeScript on Node 22 for the server (Telegram bot, scheduler, memory adapter).
- Next.js and React for the web office. Three.js is optional; a 2D scene is acceptable for the MVP.
- Walrus Memory is the memory layer. Use only its official methods: remember, waitForRememberJob, recall, analyze, ask, restore, health. Do not invent other calls.
- Tatum is used to read Sui data for the receipt of each memory (optional for MVP, required for the "verified on Sui" label).

## Layout
- server/: bot, scheduler, memory adapter, API.
- web/: the haunted office.
- docs/: write-up on how Kiro was used (required by the hackathon).
- .kiro/: steering, specs, hooks. Must stay in the repo root and must not be gitignored.

## Kiro workflow
- Specs first: each feature has requirements, design and tasks under .kiro/specs/.
- Steering keeps the rules above in every session.
- Hooks: plan a hook that runs the test suite on save and another that checks every briefing line has a citation.
- Record which Kiro surface did which job (IDE, CLI, Crew) for the write-up.
