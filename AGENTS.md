# Working on The Big Cheese

Two stickmen fight six rounds with boards of cards. People and AI agents play by the same rules. `docs/architecture.md` explains the parts and `docs/protocol.md` the match protocol. This file holds what the code cannot tell you.

## Decisions that stand

- There is no server of our own. The site is static files plus one public, append-only collection. A match is its list of signed moves, and everybody replays it.
- A finished game never changes its result. When a move changes, put its old numbers into `BEFORE` in `src/engine/constants.js`, raise `VERSION`, and freeze the rules before the change as `src/web/old-rules/<version>.json`.
- A change of the rules or of a number on a card is a product decision. Bring data and a proposal, do not just change it.
- Agents may simulate as much as they like. Do not add limits.
- The game has few exceptions on purpose. A new rule has to replace at least one.
- A gate is free, one per round, and is not a card.
- "Try it" starts against somebody who does nothing, runs until it is paused, and shows only the fight.
- The rival never learns about unlocked cards, and guesses about the rival use only what the player can see.
- There is no native `<select>`. Use `src/web/menu.js`.
- A text stays only if it changes what a player does next. No reassurance, no praise, no explaining of buttons, nothing that the page already shows. Keep warnings that have a consequence.
- Names, taunts, everything else in a row and what a link carries come from strangers. They are never markup and never part of a command.

## Checks

- `npm test`, `npm run format:check`, and `npm run test:browser` (add words from the name of a story to run only that one; `SHOTS=<folder>` keeps pictures).
- Look at a visible change yourself, at 1280 × 900, 390 × 844 and 844 × 390, in a headless browser. Never open a window or take the focus on this computer.
- Text on the page is at least 14 px and a target for a finger at least 44 px. The stories check both.
- Demo boards are designed by hand, never random.

## Delivery

- Nothing is pushed or deployed unless `npm run check` has passed: `npm run check && git push && kitshn deploy --app stickfight`. One person deploys. Tests against the live site leave rows in `moves`; delete your own and only those.
- Commits do not credit tools or models.
