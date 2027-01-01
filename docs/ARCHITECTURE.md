# Architecture

One TanStack Start application on one Cloudflare Worker.

| Part      | Choice                                                                                 |
| --------- | -------------------------------------------------------------------------------------- |
| Interface | React, TanStack Router, plain CSS with design tokens, Gabarito and Geist, Lucide icons |
| Server    | TanStack Start server functions on Workers                                             |
| Data      | D1 (SQLite) through Drizzle, with SQL migrations in `migrations/`                      |
| Photos    | Private R2 bucket, served only through `/api/photos/:id`                               |
| Sign-in   | Better Auth with Google, sessions stored in D1                                         |
| Assistant | Claude API (`@anthropic-ai/sdk`), called only from the server                          |
| Checks    | Ultracite with Biome, Vitest in the Workers runtime, Playwright                        |

## Folders

```text
src/routes/       Screens and the auth endpoint
src/components/   Shared interface parts; ui/ holds primitives
src/server/       Sign-in, member context, and one folder per module
src/db/           Schema, client and atomic writes
src/i18n/         Languages
src/lib/          Roles and result types shared by browser and server
migrations/       Generated SQL. Never edit one that has been applied.
tests/            unit, integration, e2e
```

## How access is enforced

1. Better Auth reads the session cookie.
2. `withMember` looks up that user's active membership and builds a `MemberContext` with the household, member and role. None of it comes from the browser.
3. The module's service checks the role, and later the owner, then runs queries filtered by `householdId`.
4. Role changes are checked again inside the write, so a member who was just demoted cannot use an old context.

Screens also redirect visitors who are signed out or have no household. That is for convenience; step 2 is the protection.

Other safeguards: server functions reject requests from other sites, responses are never cached, pages cannot be framed, and sign-in is rate limited outside development.

## Data

`src/server/items/visibility.ts` holds the one rule for who can see an item. Every item, photo, count and search query must use it.

Tables: `user`, `session`, `account`, `verification`, `rate_limit`, `households`, `household_members`, `audit_logs`, `places`, `items`, `item_photos`, `item_events`, `declutter_sessions`, `declutter_session_items`, `approval_requests`, `invitations`, `member_preferences`, `assistant_requests`.

`src/server/declutter/decisions.ts` holds every change to an item's lifecycle: active, pending approval, pending release, archived. `confirmRelease` is the only way to archive. The baseline's `profiles` table is merged into `user`. Later tables follow `docs/product-baseline/06-product-design/DB-002-data-dictionary.md` and reference members through `(household_id, id)`, so the database itself rejects links between households.

## Assistant

`src/server/assistant/` holds the Phase 4 features. `model.ts` is the only interface to the language model; `claude.ts` implements it with the Claude API, and tests use a fake. `service.ts` builds each request from data read through `visibleTo`, asks for structured output, and validates the reply with Zod before anything reaches the browser. Item and place ids in a reply are kept only if the member could already see them.

Nothing the assistant returns is saved by the assistant. A prepared step goes through the ordinary server function when the person confirms it (D-44). `usage.ts` enforces the daily limit (D-43). Without `ANTHROPIC_API_KEY`, `sample.ts` gives made-up answers built from the same records, labelled as simulated, so the app can be tried before a key is set (D-46).

## Environments

`cloudflare.config.ts` defines development, demo, staging and production with separate Workers, databases, buckets and secrets. The demo has no bucket (D-48). Only development exists today, as a local simulation.
