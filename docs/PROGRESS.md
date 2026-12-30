# Progress

Updated 2026-12-30. "Done" means built and covered by tests that passed.

| Phase | Scope                                                     | Status                                 |
| ----- | --------------------------------------------------------- | -------------------------------------- |
| 0     | Discovery and stack checks                                | Done                                   |
| 1     | Foundation: setup, sign-in, households, languages, layout | Built; real Google sign-in is untested |
| 2     | Inventory, spaces and search                              | Next                                   |
| 3     | Declutter                                                 | Not started                            |
| 4     | Simulated assistant                                       | Not started                            |
| 5     | Family, approvals and reminders                           | Not started                            |
| 6     | Release testing and deployment                            | Not started                            |

## The 40 Must-have features

| ID    | Feature                         | Phase | Status                                                                          |
| ----- | ------------------------------- | ----- | ------------------------------------------------------------------------------- |
| FM-01 | Family Space creation           | 1     | Done                                                                            |
| FM-03 | Role & permission management    | 1     | Partly: rules and tests done; the role screen comes with invitations in Phase 5 |
| HM-01 | Household overview              | 2     | Not started                                                                     |
| HM-02 | Inventory summary               | 2     | Not started                                                                     |
| IV-01 | Manual item registration        | 2     | Not started                                                                     |
| IV-05 | Duplicate detection             | 2     | Not started                                                                     |
| IV-06 | Item detail & photo gallery     | 2     | Not started                                                                     |
| IV-07 | Ownership management            | 2     | Not started                                                                     |
| IV-08 | Quantity & condition tracking   | 2     | Not started                                                                     |
| IV-09 | Item movement history           | 2     | Not started                                                                     |
| SP-01 | Home & room management          | 2     | Not started                                                                     |
| SP-03 | Storage & section hierarchy     | 2     | Not started                                                                     |
| SP-04 | Assign item location            | 2     | Not started                                                                     |
| FD-01 | Universal keyword search        | 2     | Not started                                                                     |
| FD-03 | Filter by owner & location      | 2     | Not started                                                                     |
| FD-04 | Last known location             | 2     | Not started                                                                     |
| FM-04 | Shared & personal inventory     | 2     | Not started                                                                     |
| HM-03 | Decluttering progress           | 3     | Not started                                                                     |
| HM-05 | Pending actions                 | 3     | Not started                                                                     |
| DC-01 | KonMari category roadmap        | 3     | Not started                                                                     |
| DC-02 | Guided decluttering session     | 3     | Not started                                                                     |
| DC-03 | Photo-based item capture        | 3     | Not started                                                                     |
| DC-04 | Spark joy reflection            | 3     | Not started                                                                     |
| DC-05 | Item decision framework         | 3     | Not started                                                                     |
| DC-06 | Sell, donate & discard queue    | 3     | Not started                                                                     |
| IV-10 | Archive & restore               | 3     | Not started                                                                     |
| IV-02 | AI single-item capture          | 4     | Not started                                                                     |
| IV-04 | Smart category suggestion       | 4     | Not started                                                                     |
| FD-02 | Natural language search         | 4     | Not started                                                                     |
| AI-01 | Conversational assistant        | 4     | Not started                                                                     |
| AI-02 | Multimodal photo understanding  | 4     | Not started                                                                     |
| AI-03 | Contextual inventory Q&A        | 4     | Not started                                                                     |
| AI-04 | Guided decision support         | 4     | Not started                                                                     |
| AI-05 | Structured action preparation   | 4     | Not started                                                                     |
| DC-07 | Review Later reminder           | 5     | Not started                                                                     |
| AI-07 | Proactive review suggestions    | 5     | Not started                                                                     |
| AI-09 | Notification preference control | 5     | Not started                                                                     |
| FM-02 | Member invitation               | 5     | Not started                                                                     |
| FM-06 | Shared decision approval        | 5     | Not started                                                                     |
| RT-03 | Scheduled inventory review      | 5     | Not started                                                                     |

## Phase 1 screens

AU-01 Welcome, AU-02 Sign in, ON-01 Create family, HM-01 Home (first-use state) and ST-01 / FM-01 Settings are built. Items, Spaces, Assistant and Activity show a "being built" message. ON-02 Home setup and ON-03 First activity come with Phase 2, because they need rooms and items.

## Not verified yet

- Google sign-in with a real OAuth client.
- Anything on Cloudflare itself. No Worker, database or bucket has been created.
- Installing the app on a phone, and the offline message (Phase 6).
- Backup and restore (Phase 6).
