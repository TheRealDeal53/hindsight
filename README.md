# Hindsight — blind team retrospectives on DeepSpace

Hindsight is a sprint-retro board built so the first opinion in the room doesn't become everyone's.

1. **Write blind.** Everyone writes cards at the same time. Each card stays on its author's socket only. You can see *who* is writing and *how many* cards they have, but not the text.
2. **Reveal, then vote.** The facilitator reveals every card at once. Each person gets a fixed vote budget. Votes are private: people see totals, not who voted for what.
3. **Discuss.** Cards are ranked by votes. Claude groups the revealed cards into themes and suggests action items, and a person has to accept each suggestion before it counts.
4. **Close the loop.** The facilitator can link the team's public GitHub repo, so the PRs merged this sprint sit on the board and Claude can tie themes to real work. At the end, one click emails the themes and action items to everyone on the board, so the commitments don't die in a browser tab.

**Live:** https://hindsight-retro.app.space · **Repo:** https://github.com/TheRealDeal53/hindsight

## Why it's built this way: the server enforces the privacy

A retro tool that hides cards with CSS isn't really blind, because anyone can read the WebSocket frames. In Hindsight, every privacy rule is a RecordRoom permission or a server-action check:

| Rule | How it's enforced |
| --- | --- |
| Hidden cards never leave the server | `cards` has `read: 'collaborator'` with `collaboratorsField: 'viewers'`. A card is created with `viewers: []`, so the Durable Object sends it only to its author. |
| Reveal happens all at once | The `advancePhase` action checks that the caller is the facilitator. It then copies the board's participants into every card's `viewers` and flips the phase, all in the same request. |
| Only the facilitator changes phase | `boards.create` and `boards.update` are `false` for members. Boards are created by `createBoard` (the caller becomes the only participant), and every later change goes through an action that checks `facilitatorId === userId`, where the user id comes from the verified JWT. |
| Vote budget and anonymity | `votes` has `create: false` and `read: 'own'`. Only `castVote` can write a vote, and it checks the phase, membership and budget. `uniqueOn: ['cardId','voterId']` stops double votes even if two requests race. Totals live in `tallies`, which only actions can write. Tallies are recounted from `votes` each time rather than incremented, so they can't drift. |
| Boards are private to people with the link | `boards.read` is `'collaborator'` over `participants`. Opening `/b/:id` calls `joinBoard`, so the link works as the invite. People who never opened the link don't get the board, not even in their list. |
| Emails never reach the browser | `emailRecap` reads each participant's address from `users` on the server and sends one email per person, so nobody sees anyone else's address. Test accounts are skipped. |
| AI never sees drafts | `synthesize` asks for `status: 'revealed'` cards only. Card text goes in as untrusted content (the system prompt tells Claude not to follow instructions inside cards). The output is parsed, clamped and mapped back to real card ids. |

## DeepSpace features used

- **RecordRoom collections + RBAC** (`src/schemas/retro-schema.ts`): `collaborator` read levels, `ownerField`, `userBound`, `immutable`, `uniqueOn`, and JSON columns.
- **Server actions** (`src/actions/index.ts`): ten actions: `createBoard`, `joinBoard`, `advancePhase`, `castVote`, `removeVote`, `addActionItem`, `synthesize`, `linkRepo`, `emailRecap`, `deleteBoard`. Each one loads the board and checks the caller before writing, because actions run with RBAC turned off.
- **Realtime sync** (`useQuery` / `useMutations`): phases, reveals, tallies and action items show up live for everyone on the board.
- **PresenceRoom** (`usePresenceRoom('board:<id>')`): avatars, a "writing…" dot, and per-person hidden-card counts. This data is ephemeral and kept in memory only, so it isn't stored as records.
- **Three integrations through the proxy**, all billed to the owner (`src/integrations.ts`), with no API keys in the repo. Each runs only inside a facilitator-only server action with a cooldown and a per-board cap. The slot is claimed *before* the slow call, so a double-click can't be billed twice.
  - **`anthropic/chat-completion`** (`claude-haiku-4-5`): theme grouping and suggested action items. 20 s cooldown, 8 runs per board.
  - **`github/get-repository-pulls`**: PRs merged in the last 14 days from a public repo. They're shown as "Shipped this sprint" and passed to Claude as background, so an action can cite "#1234". PR titles are treated as untrusted text, like cards. 10 s cooldown, 10 fetches per board.
  - **`email/send`**: the end-of-retro recap (themes or top cards, plus committed action items, never pending AI suggestions). It's sent only in the discuss phase. 60 s cooldown, 3 sends per board.
- **Auth**: DeepSpace sign-in. `/b/:id` sits under `(protected)`, and the landing page is static and prerendered.

### What I left out, and why

- **Yjs collaborative editing**: each card has one author, so there's nothing for a CRDT to merge. Plain records are simpler and work with RBAC.
- **Slack**: posting to a channel needs a per-team OAuth connection. Email reaches everyone with no setup, and "Copy summary" covers pasting into Slack or a wiki.
- **Private GitHub repos**: the proxy reads public repos only. Private repos would need a per-user GitHub connection (Composio), which is a lot of auth surface for an optional panel.
- **Cron**: nothing in a retro runs on a schedule.
- **Streaming AI chat**: the AI does one structured job (themes plus actions as JSON). A chat UI would add surface area without adding value.
- **Payments / files**: not part of the core flow.

## Main tradeoff

**Keeping everything in one app RecordRoom, isolated by row-level permissions, instead of one Durable Object per board.**
Server actions' `tools.*` talk to the app scope, and `collaborator` permissions give real per-board privacy there. That kept the privileged logic in one place. The cost: every board shares one DO, which is fine at team scale but would be the first thing to shard. Per-board `RecordScope` rooms would also mean writing a custom action-tools factory per room.

A smaller tradeoff: **the link is the invite.** Anyone signed in who has the URL can join. That matches how retro tools are normally shared. A stricter "facilitator approves joiners" mode would be a next step.

## Known limits and what I'd do next

- **Anonymity is UI-level for authors.** The card text isn't attributed in the UI, but the record envelope's `createdBy` is visible to viewers after the reveal. Truly anonymous authorship would mean having a server action create cards so `createdBy` is the app rather than the person.
- **Budget race:** `castVote` counts votes and then writes, so two votes from the same person landing within the same few milliseconds could exceed the budget by one. (`uniqueOn` still blocks double votes on one card.) The fix is to keep a per-user counter row and update it with a uniqueness check.
- No timer for the write phase, no card grouping by drag and drop, and no carrying unfinished action items over from the previous retro. Carry-over is the feature I'd build next.
- Presence rooms are keyed by board id, so someone who has the id but hasn't joined could see participant names (not cards).
- The sprint window is a fixed 14 days, taken from the 50 most recently closed PRs. A setting for sprint dates is the obvious next step.
- The recap is sent one email per person, up to 25 people, because that keeps addresses private. A very large retro would need a queue.

## Run it

```bash
npm install
npx deepspace dev start          # http://localhost:5173
npx deepspace test run all       # smoke, api, unit and the three multi-user retro specs
npx deepspace deploy             # → https://hindsight-retro.app.space
```

`tests/retro-details.spec.ts` covers the secondary flows: editing and deleting cards, unvoting, accepting and dismissing AI suggestions, the Markdown export, deleting a board while someone else is viewing it, no horizontal overflow at phone width, and no page errors. It also checks that a real AI response doesn't leak internal card aliases.

`tests/retro-integrations.spec.ts` links a real public repo (and checks that a bad repo name is refused), checks that only the facilitator can link a repo or send the recap and that the cooldown and phase checks hold, runs Claude with the PR context, and sends the recap. It sends no real mail, because test accounts are skipped, but it asserts that both participants' emails were looked up on the server.

`tests/retro.spec.ts` runs the full flow with three real accounts. It checks that hidden cards don't reach other participants, that forged `advancePhase` and over-budget `castVote` calls from a non-facilitator are refused by the server, that someone who hasn't joined can't see the board, that tallies sync live, and that the real Claude call produces themes. It needs three accounts: `npx deepspace test accounts create --email <name>@deepspace.test --password-stdin`.
