# Change log

## Unreleased

### Added

- Phase 6 release preparation: a service worker that keeps the app's own files and an offline page (never household data), an offline notice, a JSON export of what each member can see, CI with browser tests, and a staging and production deploy workflow. See `docs/DEPLOY.md`.
- Phase 5 family: Admins and Co-Admins create single-use invitation links that expire after 7 days and send them themselves. Only a hash of each link is stored. Admins change roles from Settings.
- Shared release approval: another Admin or Co-Admin approves or refuses on Activity. A refusal returns the item to normal and keeps its history; an approval still waits for someone to confirm the item has left.
- In-app reminders: items due for review, releases waiting for approval, a regular home check-up and suggestions on what to tidy next, each of which a member can turn off.
- Phase 4 simulated assistant, labelled as simulated everywhere it appears. It finds and counts items, lists what needs a look, gives KonMari-style guidance on one item, and drafts moves, new items and some decisions that run only after the person confirms.
- Plain-language search on Items: press Enter to turn a sentence such as "buku di kamar anak" into filters.
- Category suggestions from an item's name, and name, category and colour suggestions from a photo, when adding an item.
- Phase 3 decluttering: KonMari roadmap, guided sessions with pause and resume, reflection prompts and eight decisions.
- Release queue, archive and restore. An item is archived only after someone confirms it has left the home.
- Splitting a group, so part of it can be decided on separately.
- Activity screen, and pending actions and progress on Home.
- Phase 2 inventory: add and edit items, photos, shared and personal items, quantity, condition, notes and history.
- Rooms, storage and sections; moving items and confirming where they were found.
- Search by name, category or location, with owner and location filters, and a warning about possible duplicates.
- Home summary.

- Phase 1 foundation: project setup, design tokens, app layout for phone and desktop, Indonesian and English.
- Google sign-in, Family Space creation and renaming, member list, and role rules on the server.
- Household isolation, audit log, conflict detection and protection against duplicate submissions.
- Unit, database and browser tests.
