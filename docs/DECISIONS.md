# Decision log

Continues `product-baseline/00-foundation/ADR-001-decision-log.md`. Entries here replace the baseline where they differ.

| ID   | Decision                                                                                                                                              | Replaces                                           | Status                           |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------- |
| D-01 | Product name is Rapihin; repository `rapihin-app`                                                                                                     | RAPI                                               | Approved                         |
| D-02 | TanStack Start on Cloudflare Workers, D1 and R2                                                                                                       | Next.js, Supabase, PostgreSQL, Vercel (ADR-001-14) | Approved                         |
| D-03 | Isolation is enforced in server code plus database constraints and refused-access tests, because D1 has no row-level security                         | RLS in BR-09, SEC-001, ARC-001                     | Approved                         |
| D-04 | Satoshi typeface, self-hosted and downloaded at setup, because its license forbids sharing the files in a repository                                  | Inter                                              | Approved                         |
| D-05 | The prototype sets the look. Free affectUI components are used where they fit                                                                         | shadcn/ui, Tailwind                                | Approved                         |
| D-06 | Google sign-in only for the beta. Email and password exist only in local development                                                                  | Open                                               | Approved                         |
| D-07 | Shared-item release needs one Admin or Co-Admin other than the requester. If there is none, the requester confirms alone and that is recorded         | REQ-003 open question                              | Approved                         |
| D-08 | Only the owner approves release of a personal item. Personal items are visible to their owner only, with neither the item nor a count shown to Admins | SEC-001 open question                              | Approved                         |
| D-09 | Invitations are single-use and expire after 7 days                                                                                                    | Open                                               | Approved                         |
| D-10 | Reminders appear in the app only. No push or email in the MVP                                                                                         | Open                                               | Approved                         |
| D-11 | Archived items are kept. Deleting an account or household has a 30-day grace period, then data and photos are removed                                 | Open                                               | Approved                         |
| D-12 | Offline shows the app shell and an offline message. Edits need a connection; no local drafts                                                          | PWA-001 optional drafts                            | Approved                         |
| D-13 | `cf` CLI with `cloudflare.config.ts` instead of Wrangler                                                                                              |                                                    | Approved                         |
| D-14 | A person belongs to one Family Space during the beta. The schema allows more later                                                                    | DB-002 allows several                              | Engineering choice, needs review |
| D-15 | An Admin cannot change their own role, so a household always keeps an Admin. Only Admins change roles; Co-Admins may rename the household             | SEC-001 "Permitted"                                | Engineering choice, needs review |
| D-16 | Members may add and edit shared items and storage places. Limited members can only view shared items                                                  | SEC-001 "Explicit policy"                          | Proposed for Phase 2             |

## Differences between the prototype and the documents

The documents' rules win; the prototype's look stays.

- Finishing a session with skipped items must not mark the category as done (DC-02, HM-03).
- Items awaiting release count as owned until release is confirmed (BR-16). Totals are never padded with sample numbers.
- A refused release returns the item to active and keeps its history (REQ-003).
- "Review later" needs a real, configurable date (DC-07).
- Onboarding, editing items, several photos per item, and renaming or deleting storage places are in the documents but missing from the prototype.
