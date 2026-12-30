# Progress

Updated 2026-12-30. "Done" means built and covered by tests that passed.

| Phase | Scope                                                     | Status                                 |
| ----- | --------------------------------------------------------- | -------------------------------------- |
| 0     | Discovery and stack checks                                | Done                                   |
| 1     | Foundation: setup, sign-in, households, languages, layout | Built; real Google sign-in is untested |
| 2     | Inventory, spaces and search                              | Built                                  |
| 3     | Declutter                                                 | Built                                  |
| 4     | Simulated assistant                                       | Built; browser tests written, not run  |
| 5     | Family, approvals and reminders                           | Next                                   |
| 6     | Release testing and deployment                            | Not started                            |

## The 40 Must-have features

| ID    | Feature                         | Phase | Status                                                                          |
| ----- | ------------------------------- | ----- | ------------------------------------------------------------------------------- |
| FM-01 | Family Space creation           | 1     | Done                                                                            |
| FM-03 | Role & permission management    | 1     | Partly: rules and tests done; the role screen comes with invitations in Phase 5 |
| HM-01 | Household overview              | 2     | Done                                                                            |
| HM-02 | Inventory summary               | 2     | Done                                                                            |
| IV-01 | Manual item registration        | 2     | Done                                                                            |
| IV-05 | Duplicate detection             | 2     | Done                                                                            |
| IV-06 | Item detail & photo gallery     | 2     | Done                                                                            |
| IV-07 | Ownership management            | 2     | Done                                                                            |
| IV-08 | Quantity & condition tracking   | 2     | Done                                                                            |
| IV-09 | Item movement history           | 2     | Done                                                                            |
| SP-01 | Home & room management          | 2     | Done                                                                            |
| SP-03 | Storage & section hierarchy     | 2     | Done                                                                            |
| SP-04 | Assign item location            | 2     | Done                                                                            |
| FD-01 | Universal keyword search        | 2     | Done                                                                            |
| FD-03 | Filter by owner & location      | 2     | Done                                                                            |
| FD-04 | Last known location             | 2     | Done                                                                            |
| FM-04 | Shared & personal inventory     | 2     | Done                                                                            |
| HM-03 | Decluttering progress           | 3     | Done                                                                            |
| HM-05 | Pending actions                 | 3     | Done                                                                            |
| DC-01 | KonMari category roadmap        | 3     | Done                                                                            |
| DC-02 | Guided decluttering session     | 3     | Done                                                                            |
| DC-03 | Photo-based item capture        | 3     | Done                                                                            |
| DC-04 | Spark joy reflection            | 3     | Done                                                                            |
| DC-05 | Item decision framework         | 3     | Done                                                                            |
| DC-06 | Sell, donate & discard queue    | 3     | Done                                                                            |
| IV-10 | Archive & restore               | 3     | Done                                                                            |
| IV-02 | AI single-item capture          | 4     | Built; rules tested, browser test not run                                       |
| IV-04 | Smart category suggestion       | 4     | Built; rules tested, browser test not run                                       |
| FD-02 | Natural language search         | 4     | Built; rules tested, browser test not run                                       |
| AI-01 | Conversational assistant        | 4     | Built; rules tested, browser test not run                                       |
| AI-02 | Multimodal photo understanding  | 4     | Built; rules tested, browser test not run                                       |
| AI-03 | Contextual inventory Q&A        | 4     | Built; rules tested, browser test not run                                       |
| AI-04 | Guided decision support         | 4     | Built; rules tested, browser test not run                                       |
| AI-05 | Structured action preparation   | 4     | Built; rules tested, browser test not run                                       |
| DC-07 | Review Later reminder           | 5     | Partly: choosing a date and the due list are done; reminders come in Phase 5    |
| AI-07 | Proactive review suggestions    | 5     | Not started                                                                     |
| AI-09 | Notification preference control | 5     | Not started                                                                     |
| FM-02 | Member invitation               | 5     | Not started                                                                     |
| FM-06 | Shared decision approval        | 5     | Partly: requests are recorded and block release; approving comes in Phase 5     |
| RT-03 | Scheduled inventory review      | 5     | Not started                                                                     |

## Screens

- **Phase 1:** AU-01 Welcome, AU-02 Sign in, ON-01 Create family, ST-01 and FM-01 Settings.
- **Phase 2:** HM-01 Home, IV-01 Items, IV-02 and IV-04 Item details with history, IV-03 Edit, CP-01 to CP-03 Add item (manual entry), SP-01 to SP-04 Spaces, ON-02 Suggested first rooms, ON-03 First activity on Home.
- **Phase 3:** DC-01 Roadmap, DC-02 Session setup, DC-03 Item review, DC-04 Summary, DC-05 with HM-02 as the Activity screen, IV-05 Archive, HM-03 Progress on Home.
- **Phase 4:** AI-01 Assistant with drafts for moving and adding items, decision guidance, plain-language search on Items, photo and category suggestions when adding an item.

## Not verified yet

- The Phase 4 browser tests (`tests/e2e/assistant.spec.ts`) are written but have not run, because the build machine could not download a browser. The assistant's rules and privacy checks are covered by unit and database tests that passed.
- The assistant is rule-based. It understands common Indonesian and English phrasings, not free conversation.

- Approving another member's request. Phase 3 only records it, because nobody can join a household before Phase 5.
- Sharing between two real accounts in one Family Space. The rules are tested on the server; invitations arrive in Phase 5.
- Photos taken with real phones, including HEIC files.
- Google sign-in with a real OAuth client.
- Anything on Cloudflare itself. No Worker, database or bucket has been created.
- Installing the app on a phone, and the offline message (Phase 6).
- Backup and restore (Phase 6).
