# Progress

Updated 2027-01-01. "Done" means built and covered by tests that passed.

| Phase | Scope                                                     | Status                                     |
| ----- | --------------------------------------------------------- | ------------------------------------------ |
| 0     | Discovery and stack checks                                | Done                                       |
| 1     | Foundation: setup, sign-in, households, languages, layout | Built; real Google sign-in is untested     |
| 2     | Inventory, spaces and search                              | Built                                      |
| 3     | Declutter                                                 | Built                                      |
| 4     | Assistant, using real Claude calls (D-40)                 | Built; sample answers until a key is set   |
| 5     | Family, approvals and reminders                           | Built                                      |
| 6     | Release testing and deployment                            | Prepared; waiting on owner setup to deploy |

## The 40 Must-have features

| ID    | Feature                         | Phase | Status                                              |
| ----- | ------------------------------- | ----- | --------------------------------------------------- |
| FM-01 | Family Space creation           | 1     | Done                                                |
| FM-03 | Role & permission management    | 1     | Built: role screen for Admins                       |
| HM-01 | Household overview              | 2     | Done                                                |
| HM-02 | Inventory summary               | 2     | Done                                                |
| IV-01 | Manual item registration        | 2     | Done                                                |
| IV-05 | Duplicate detection             | 2     | Done                                                |
| IV-06 | Item detail & photo gallery     | 2     | Done                                                |
| IV-07 | Ownership management            | 2     | Done                                                |
| IV-08 | Quantity & condition tracking   | 2     | Done                                                |
| IV-09 | Item movement history           | 2     | Done                                                |
| SP-01 | Home & room management          | 2     | Done                                                |
| SP-03 | Storage & section hierarchy     | 2     | Done                                                |
| SP-04 | Assign item location            | 2     | Done                                                |
| FD-01 | Universal keyword search        | 2     | Done                                                |
| FD-03 | Filter by owner & location      | 2     | Done                                                |
| FD-04 | Last known location             | 2     | Done                                                |
| FM-04 | Shared & personal inventory     | 2     | Done                                                |
| HM-03 | Decluttering progress           | 3     | Done                                                |
| HM-05 | Pending actions                 | 3     | Done                                                |
| DC-01 | KonMari category roadmap        | 3     | Done                                                |
| DC-02 | Guided decluttering session     | 3     | Done                                                |
| DC-03 | Photo-based item capture        | 3     | Done                                                |
| DC-04 | Spark joy reflection            | 3     | Done                                                |
| DC-05 | Item decision framework         | 3     | Done                                                |
| DC-06 | Sell, donate & discard queue    | 3     | Done                                                |
| IV-10 | Archive & restore               | 3     | Done                                                |
| IV-02 | AI single-item capture          | 4     | Built; tested with a fake model                     |
| IV-04 | Smart category suggestion       | 4     | Built; tested with a fake model                     |
| FD-02 | Natural language search         | 4     | Built; tested with a fake model                     |
| AI-01 | Conversational assistant        | 4     | Built; tested with a fake model                     |
| AI-02 | Multimodal photo understanding  | 4     | Built; tested with a fake model                     |
| AI-03 | Contextual inventory Q&A        | 4     | Built; tested with a fake model                     |
| AI-04 | Guided decision support         | 4     | Built; tested with a fake model                     |
| AI-05 | Structured action preparation   | 4     | Built; tested with a fake model                     |
| DC-07 | Review Later reminder           | 5     | Built: due reminders on Activity, can be turned off |
| AI-07 | Proactive review suggestions    | 5     | Built: rule-based suggestions, labelled simulated   |
| AI-09 | Notification preference control | 5     | Built: per-member in-app settings                   |
| FM-02 | Member invitation               | 5     | Built: single-use links, 7 days                     |
| FM-06 | Shared decision approval        | 5     | Built: approve or refuse on Activity                |
| RT-03 | Scheduled inventory review      | 5     | Built: weekly, monthly or 3-monthly check-up        |

## Screens

- **Phase 1:** AU-01 Welcome, AU-02 Sign in, ON-01 Create family, ST-01 and FM-01 Settings.
- **Phase 2:** HM-01 Home, IV-01 Items, IV-02 and IV-04 Item details with history, IV-03 Edit, CP-01 to CP-03 Add item (manual entry), SP-01 to SP-04 Spaces, ON-02 Suggested first rooms, ON-03 First activity on Home.
- **Phase 3:** DC-01 Roadmap, DC-02 Session setup, DC-03 Item review, DC-04 Summary, DC-05 with HM-02 as the Activity screen, IV-05 Archive, HM-03 Progress on Home.
- **Phase 4:** AI-01 Assistant chat with steps to confirm, photo fill-in on CP-01 Add item, category suggestion on Add and Edit, question search on IV-01 Items, decision advice on DC-03 Item review.

## Moving to the owner's HTML prototype (D-49, D-50)

| Stage | Scope                                                                                                                                                    | Status |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1     | New look, Home, Items as a photo grid, Add item with adding to a quantity                                                                                | Built  |
| 2     | Spaces: cabinets, photo trays, drag and drop, and arranging the order                                                                                    | Built  |
| 3     | Decluttering screens, Activity with undo and 7-day snooze, assistant screen                                                                              | Done   |
| 4     | Home: one next step for new homes, named next items, finished state order. Item page: place first, one main button, room-then-spot move, "Checked today" | Built  |
| 5     | Phone menu with All, floating search pill, and Rapi on the assistant (D-61)                                                                              | Built  |

The prototype's side-by-side item list and details on wide screens is not built.

Stage 4 is not finished yet: the move sheet does not create new rooms or spots; sheets cannot be pulled down to close; the undo message does not wait while touched; removing a photo is still in the gallery, not in Edit; pending rows still open Activity rather than their own section; and a photo that fails to load does not shrink the next-items row. The phone menu, search pill and "Ask Rapi" (ADR-001-42, 43) are waiting for an owner decision (D-59).

## Not verified yet

- Browser tests (63 passed and 3 skipped, on phone and desktop sizes) pass locally as of 2027-01-01. They run against the local simulation, not a deployed Worker.
- Calls to the real Claude API. No key was used, so prompts and answer quality have not been tried. Without a key the assistant gives sample answers (D-46); the tests use those and a fake model.

- Approving and sharing between two real accounts in a browser. The rules are tested on the server, and `tests/e2e/family.spec.ts` covers joining with an invitation link.
- Photos taken with real phones, including HEIC files.
- Google sign-in with a real OAuth client.
- Staging and production on Cloudflare. Only the demo is deployed, and a two-visitor check passed on it on 2026-12-30; `docs/DEPLOY.md` lists what the owner sets up first.
- Installing the app on a real phone. The manifest, icons and service worker are in place, but no phone test has been done.
- Restoring from D1 Time Travel. The steps are in `docs/DEPLOY.md` but have not been rehearsed.
