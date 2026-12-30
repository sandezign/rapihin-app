# Deploying Rapihin

Only the demo is deployed (2026-12-30). Staging and production are not. This is the plan for the first deploy and the routine after it. Steps marked **owner** need a person with access to the Cloudflare, GitHub or Google account.

## Environments

| Mode       | Worker              | Address                                             | D1              | R2                     |
| ---------- | ------------------- | --------------------------------------------------- | --------------- | ---------------------- |
| demo       | rapihin-app-demo    | https://rapihin-app-demo.rapihin-app.workers.dev    | rapihin-demo    | none                   |
| staging    | rapihin-app-staging | https://rapihin-app-staging.rapihin-app.workers.dev | rapihin-staging | rapihin-photos-staging |
| production | rapihin-app         | https://rapihin-app.rapihin-app.workers.dev         | rapihin         | rapihin-photos         |

The account's workers.dev subdomain is `rapihin-app`. `cf deploy` creates a missing D1 database or R2 bucket by name, and `scripts/migrate-remote.mjs` creates the database first if needed, so no IDs live in the repository.

## Demo

The demo (D-48) needs no R2, Google client or Claude key. In a GitHub environment named `demo`, add `CLOUDFLARE_API_TOKEN` (Workers Scripts and D1), `CLOUDFLARE_ACCOUNT_ID` and a random `BETTER_AUTH_SECRET`, then run the Deploy workflow with `demo`. Visitors' data has no automatic clean-up, so delete the `rapihin-demo` database when the trial ends.

To deploy from a computer instead: `bunx cf auth login --scopes workers-scripts.write d1.write`, `bunx vite build --mode demo`, `node scripts/migrate-remote.mjs demo`, then `bunx cf deploy --prebuilt --secrets-file <file>` with a JSON file holding `BETTER_AUTH_SECRET`. Delete the file and run `bunx cf auth logout` afterwards. A new secret signs current visitors out.

To run it locally: `bunx vite build --mode demo`, then `bunx vite preview --mode demo`.

## Before the first deploy

1. **Owner:** turn on R2 in the Cloudflare dashboard (R2 Object Storage). It asks for a payment method; the free allowance is 10 GB.
2. **Owner:** create a Google OAuth client (Web application) with these redirect URIs:
   - `https://rapihin-app-staging.rapihin-app.workers.dev/api/auth/callback/google`
   - `https://rapihin-app.rapihin-app.workers.dev/api/auth/callback/google`
3. **Owner:** create a Cloudflare API token with Workers Scripts, D1 and R2 edit permissions for this account only.
4. **Owner:** in GitHub, under Settings → Environments, create `staging` and `production` (add required reviewers to `production`). In each, add these secrets:
   - `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
   - `BETTER_AUTH_SECRET`: a new random value per environment, for example from `openssl rand -base64 32`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `ANTHROPIC_API_KEY`: a Claude API key from the Claude Console, one per environment so each can be revoked alone. Without it the assistant gives labelled sample answers instead of calling Claude (D-46).

Never paste these into an issue, a chat or the repository.

5. **Owner:** run the Deploy workflow by hand once with `staging`. When it works, add the repository variable `DEPLOY_STAGING` with the value `true` (Settings → Secrets and variables → Actions → Variables) so later pushes to `main` deploy to staging on their own.

## Routine

- `cf build` and `cf deploy` cannot pass a mode to Vite, so the workflow runs `vite build --mode <mode>` and then `cf deploy --prebuilt`.
- Every push to `main` runs CI (lint, types, unit and database tests, build, browser tests), and deploys to staging once `DEPLOY_STAGING` is set.
- Production deploys only when someone runs the Deploy workflow by hand and picks `production`.
- Migrations run before the new Worker version goes live. Write them so the previous version still works during the switch: add columns and tables, don't rename or drop in the same release.

## Backups and restore (D-11)

- **Database:** D1 keeps a point-in-time history for 30 days. To restore, find the moment before the problem and run `cf d1 time-travel restore <database-id> --timestamp <ISO time>`. This replaces the whole database, so deploy nothing while doing it and tell the family afterwards.
- **Photos:** R2 objects are not versioned. Deleting a photo in the app removes it for good.
- **Members:** anyone can download a copy of what they can see from Settings → Your data. It is JSON with items, places and history, without photos.

## After a deploy

Open the address, sign in with Google, create a Family Space, add an item with a photo, then invite a second account and approve a shared release. This has not been done yet on a real deploy.
