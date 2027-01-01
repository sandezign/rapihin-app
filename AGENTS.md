# Working instructions

Read [README.md](README.md), [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/PROGRESS.md](docs/PROGRESS.md) first. `docs/product-baseline/` is the original specification: use its feature, screen and business-rule IDs, and never edit it.

## Product rules

- Build only the 40 Must-have features and those approved in D-50. Anything else needs the owner's approval and a decision-log entry.
- One authoritative record per item. Ownership, location, condition, availability, lifecycle and decision are separate fields.
- Choosing donate, sell, recycle or discard never archives an item. Only a confirmed physical release does.
- Personal items are visible to their owner only. An Admin role does not change that.
- Assistant output is a draft. Nothing is saved until the person confirms it and the server validates it. Label every assistant result as a suggestion from Claude (`AiLabel`, D-40). Sample answers (no key, D-46) and rule-based suggestions, such as the AI-07 reminders, are labelled as simulated.
- Claude sees only what the member can see, through `visibleTo`, and never reflection answers (D-42). Tests use a fake model; never call the real API from a test or commit an API key.

## Code rules

- D1 has no row-level security. Every protected server function goes through `withMember`, and every query is scoped by the household ID it returns. Never accept a household ID, member ID of the caller, or role from the client.
- Read items only through `visibleTo` in `src/server/items/visibility.ts`. Add a refused-access test for every new way to reach an item.
- Change `items.lifecycle` only in `src/server/declutter/decisions.ts`. Nothing else may release, archive or restore an item.
- Put rules in `src/server/<module>/service.ts`, which takes the database as an argument so it can be tested in the Workers runtime.
- Use `runAtomically` for writes that belong together, and record important changes in `audit_logs` in the same transaction.
- Updates check `version` and return `version_conflict` instead of overwriting. Creates take a client request ID so a retry is harmless.
- All interface text goes in both files in `src/i18n/locales/`. Code, comments, docs and commits are in English.
- Never commit secrets, `.env`, or real household photos.

## Before you finish

Run `bun run lint`, `bun run typecheck`, `bun run test` and `bun run test:e2e`. Add a test for every permission you introduce, including one that is refused. Report only results you have seen.

Use the `cf` CLI for Cloudflare. Configuration is in `cloudflare.config.ts`; there is no Wrangler file.

## Kokonut UI

This project installs components from Kokonut UI, a shadcn/ui registry.
The registry is set in components.json as "@kokonutui". See D-60.

- Before building an animated or interactive component from scratch, check
  Kokonut UI: https://kokonutui.com/llms.txt lists every component with a
  one-line description.
- Install with the shadcn CLI, never by pasting code:
  `bunx shadcn@latest add @kokonutui/<name>`
  It writes `src/components/kokonutui/<name>.tsx` and installs its dependencies.
- Installed components are project code. Edit them in place rather than
  wrapping them.
- Any docs page is available as Markdown, with the full source, by adding
  .md to its URL, e.g. https://kokonutui.com/docs/buttons/particle-button.md
- Tailwind runs without its reset and only scans `src/components/kokonutui`
  and `src/components/shadcn`. Do not add preflight. After an install, check
  that the CLI did not write color variables into `src/styles/tailwind.css`.
- Text in installed components must still go in both locale files.
