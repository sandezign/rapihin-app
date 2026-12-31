# CLAUDE.md

@AGENTS.md

## Commands

- `bun run setup` once, then `bun run dev` (http://localhost:5173, with an email sign-in that exists only locally).
- `bun run lint`, `bun run fix`, `bun run typecheck`, `bun run test`, `bun run test:e2e`.
- One test file: `bunx vitest run tests/integration/inventory.test.ts`. One browser test: `bunx playwright test -g "part of its name" --project mobile`.
- After changing `src/db/schema.ts`: `bun run db:generate`, then `bun run db:migrate:local`.

## Where things are

- `src/routes/` holds screens, `src/server/<module>/service.ts` holds rules, and `functions.ts` beside it exposes them to the browser through `withMember`.
- `src/styles/app.css` holds the design tokens and all styles. `src/components/drawing.tsx` holds the category drawings, `marks.tsx` the highlighter and the pen circle, and `items/thumb.tsx` shows a photo or its category's drawing.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how access is enforced and how the assistant works.
