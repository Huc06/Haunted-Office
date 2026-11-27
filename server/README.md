# Haunted Office server

The Node 22 TypeScript server starts with the Ghost Store. It persists the shared `Ghost` schema from `../web/src/lib/ghost.ts` in one JSON file, validates `file:line` sources, and uses a same-directory temporary file plus rename for atomic writes.

```sh
npm install
npm test
npm run build
```

`GhostStore` currently exposes `read`, `list`, `save`, and `transition`. It stores only Ghost schema fields, never browser UI state. The MCP and hook endpoints will build on this package in later tasks.
