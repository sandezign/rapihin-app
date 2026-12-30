# Rapihin

**Make space for what matters.** A mobile-first, bilingual (Indonesian and English) app that helps a family know what they own, keep what matters and give everything a home.

**Status:** in development. The foundation is built; nothing is deployed. See [docs/PROGRESS.md](docs/PROGRESS.md).

## Run it locally

You need [Bun](https://bun.sh) and Node.js 22.12 or newer (the Cloudflare CLI runs on Node).

```sh
bun install
bun run setup   # creates .env with a random secret, downloads the font and prepares the local database
bun run dev     # http://localhost:5173
```

Everything runs on your machine: the database and photo storage are local simulations. Local development also shows an email and password form, so you can sign in without Google. That form is never part of a production build.

To use Google sign-in locally, put an OAuth client ID and secret in `.env`. The redirect URI is `http://localhost:5173/api/auth/callback/google`.

The assistant calls the Claude API. To try it locally, put an API key from the [Claude Console](https://platform.claude.com) in `.env` as `ANTHROPIC_API_KEY`. Without one, the assistant gives sample answers labelled "Simulated AI", so you can try every screen.

To have something to try it with, open Settings and choose **Add sample items**. That adds 16 sample items in 8 places. **Remove sample items** takes them out again. Both buttons exist only in local development. Tests never need a key.

## Commands

| Command                        | What it does                                              |
| ------------------------------ | --------------------------------------------------------- |
| `bun run lint` / `bun run fix` | Check or fix code style (Ultracite with Biome)            |
| `bun run typecheck`            | TypeScript check                                          |
| `bun run test`                 | Unit tests, and database tests inside the Workers runtime |
| `bun run test:e2e`             | Browser tests on a phone and a desktop size               |
| `bun run build`                | Production build                                          |
| `bun run db:generate`          | Create a migration after changing `src/db/schema.ts`      |
| `bun run db:migrate:local`     | Apply migrations to the local database                    |

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Decision log](docs/DECISIONS.md)
- [Progress and feature plan](docs/PROGRESS.md)
- [Change log](CHANGELOG.md)

The original product documentation (`docs/product-baseline/`) and the UI prototype (`docs/prototype/`) are not in this repository yet. References to them in these documents point to the owner's copies.

## Font license

Satoshi comes from [Fontshare](https://www.fontshare.com/fonts/satoshi). Its license allows self-hosting on a website but not sharing the files in a repository, so `bun run setup` and `bun run build` download it. Do not commit `public/fonts/`.
