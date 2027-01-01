# Change log

## Unreleased

### Changed

- New look from the owner's HTML prototype: paper colours, Gabarito and Geist, drawings for each category, new navigation and logo. Home leads with the next category to tidy, and Items opens as a photo grid with a list view. Decluttering, Activity and the assistant follow the same look.
- In a decluttering session a decision starts with keep, follow up or let go, and the reflection questions come one at a time.

### Added

- On phones, a menu of Home, Assistant, up to two places you choose, and All; a floating search that finds items and hands questions to Rapi; and Rapi, the assistant, drawn as a storage box.
- Spaces shows each room as cabinets and shelves, or every room as trays of photos. Drag an item to another place or room, or tap it and then a place. A search lights up where an item is.
- Arrange storage and sections in the order they stand at home. The order is shared by the family.
- Undo after moving an item, arranging places, deciding about an item or finishing a follow-up.
- Snooze a review for 7 days from Activity.
- When a new item may already be recorded, its quantity can be added to the existing item.
- A badge on Activity for releases waiting for your approval.
- A demo build that anyone can try without an account: a private sample home, with photos, Google sign-in and Claude left out.
- Phase 6 release preparation: a service worker that keeps the app's own files and an offline page (never household data), an offline notice, a JSON export of what each member can see, CI with browser tests, and a staging and production deploy workflow. See `docs/DEPLOY.md`.
- Phase 5 family: Admins and Co-Admins create single-use invitation links that expire after 7 days and send them themselves. Only a hash of each link is stored. Admins change roles from Settings.
- Shared release approval: another Admin or Co-Admin approves or refuses on Activity. A refusal returns the item to normal and keeps its history; an approval still waits for someone to confirm the item has left.
- In-app reminders: items due for review, releases waiting for approval, a regular home check-up and suggestions on what to tidy next, each of which a member can turn off.
- Phase 4 assistant, using real Claude API calls. It replaces the simulated assistant. Every result is labelled as a suggestion from Claude and stays a draft until confirmed.
- Fill in the Add item form from a photo, and category suggestions while adding or editing an item.
- Ask a question in Items search, and Claude turns it into search filters.
- Assistant chat that answers questions about the items you can see, and can prepare a decision or a move for you to confirm.
- Decision advice during a decluttering session.
- A daily limit of 200 assistant requests per member.
- Sample answers, labelled "Simulated AI", whenever no Claude API key is set, so the assistant can be tried first.
- Sample items for local development: Settings can add 16 sample items in 8 places and remove them again.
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
