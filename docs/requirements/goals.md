# Goals

Why this app exists. Every requirement links back to a goal; every change respects G3 (simple) and G4 (free).

> **Template:** example-strategy-app is a starter. G1 is yours to fill in for each project; G2–G6 are the defaults this setup is built around.

## G1. Product goal (fill in)

What the app helps its users decide or do, in one or two sentences, and how you'll know it works.

## G2. AI-assisted delivery

- Specs, conventions and decisions live in the repo, so Claude (and people) can pick up any task from the docs, not from chat history.
- Small vertical slices, each a reviewed PR with tests; machines check first (CI), people review.
- A PM or other non-programmer can build a screen with mock data and see it running ([developer-pm.md](../development/developer-pm.md)).

## G3. Simplicity

- A small number of features that matter; start basic and add complexity only when the simple version has proven it falls short.
- The same for the internals: few concepts, no speculative abstractions.

## G4. Free and chill

- **No subscriptions.** Left alone for months, it costs $0/month.
- Free tiers, open data, local compute. One-off or usage-based costs measured in cents are open to discussion; recurring fees are not.

## G5. Built for one, ready for many

- Runs on a laptop first, but designed so it can become a hosted service without re-engineering.
- User separation and social login (Google) from day one for private features; public features need no login.
- Renameable by changing one setting (`APP_ID`), with separate dev and prod environments.

## G6. Decisions on record

- Technology choices are written down as `TC-NNN` entries with options and the why, so later sessions don't re-litigate them.
- Acceptance criteria are testable checkboxes; "where did I leave off?" is the unchecked list.
