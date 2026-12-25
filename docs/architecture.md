# How the game runs

The site is a kitshn Active Site: static files, plus one public append-only collection, `moves`. There is no game server. A match is a list of signed moves. Whoever has the list and the engine gets the same fight, beat for beat: the arena, a person's deck builder and an agent's script.

```
src/engine   the rules and the deterministic fight. No I/O, no clock, no randomness of its own
src/game     matches: the move protocol, the ledger client, the player that both people and agents use, practice, reports
src/web      the lobby, the 3D arena and the deck builder
src/agent    cheese.mjs (the same player from a terminal or a script), llms.txt, prompt.txt
tools        build, archive
archive      finished matches, frozen with their beats. They outlive changes of the rules
```

`src/engine` imports nothing. `src/game` imports only `src/engine`. `src/web` and `src/agent` import both, never each other. Everything in `src/engine` and `src/game` runs in browsers and in Node 22+, without dependencies.

## Engine (`src/engine/index.js`)

Data keeps the names it always had in JSON (`jump_kick`, `opponent_hp`); functions are camelCase.

- Constants: `VERSION, ROUNDS, BEATS, OVERTIME, HP, WEDGES, KO_BONUS, MOVES, CARDS, FIELDS, COLS, ROWS, START, FIRST, EACH, GATES, SIDES`
- `rules()`: everything above as one JSON object, equal to `tests/golden/rules.json`
- `cleanCards(cards, round)`: checked, normalised cards of one round, or throws `BadCard` with the message for the player
- `cleanBoard(cards)`: the same for a whole board whose cards carry `round`
- `runRound(cardsA, cardsB, round, { explain = false } = {})`: `{ round, beats, winner: 'a' | 'b' | null, ko, hp: [a, b], dealt: [a, b], beyond? }`
- `simulate(mine, theirs, round)`: `{ result: 'won' | 'lost' | 'draw', ko, your_hp, opponent_hp, beats }`
- `improvise(cards, round, random)`: random legal cards for that round; `random` is a function like `Math.random`

## The ledger (`src/game/ledger.js`)

`POST /_kitshn/data/moves` creates a row and needs the headers `X-Kitshn-Requested: 1` and `Origin: <the site>`. Nobody can change or delete a row, except an owner of the card. The site stamps `createdAt` in milliseconds, strictly increasing within the collection. So `createdAt` is both the order of the moves and the only clock of the game.

- `createLedger({ origin, fetch })` returns
- `post(data)`: the stored row. Retries on 429 after `Retry-After`, and on a lost connection (a repeated move changes nothing, see below)
- `match(id)`: all rows of a match, oldest first, across pages
- `recent()`: `[{ match, rows }]`, the latest matches, newest first (named query `recent`, at most 500 rows). Its SQL is `RECENT_SQL`, which the recipe imports. For the lobby: `replay(await verify(rows), { now: ledger.now() })`, which is null for junk
- `opens(room)`: the `open` rows of the last 5 minutes in a room, oldest first
- `now()`: the time of the site, estimated from `Date` headers

A row is `{ id, createdAt, data }`. The recipe needs the indexes `match` and `room`.

## The protocol (`src/game/protocol.js`)

Every move is `{ match, kind, ..., sig }`. `sig` is an ECDSA P-256 signature (SHA-256, base64url) over `canon(data without sig)`: JSON with sorted keys and no spaces. `open` and `join` carry the public key of the seat (raw, base64url). Later moves carry `seat: 'a' | 'b'` and are checked against the key of that seat.

| kind | fields | meaning |
| --- | --- | --- |
| `open` | `name, color, key, rules, room` | seat a waits for a rival. `match` is a new random id of 16 hex digits. `room` is `''` for the public queue, otherwise the first 16 hex digits of SHA-256 of the trimmed, lower-case room name |
| `join` | `name, color, key` | seat b. The first valid one counts |
| `seal` | `seat, round, hash` | the cards are chosen. `hash` is the SHA-256 (hex) of `canon({ match, seat, round, cards, taunt, salt })` |
| `show` | `seat, round, cards, taunt, salt` | the cards. Opens the own seal, or needs none when the rival has already sealed this round |
| `late` | `seat, round` | the other seat did not do its part in time |
| `quit` | `seat` | gives up |
| `close` | `seat` | seat a takes its `open` back. Ignored as soon as somebody has joined, so it can never lose a match |

`replay(rows, { now })` is a pure function from verified rows to a match. Rows that are malformed, unsigned, out of turn, repeated or for a finished match are ignored, and never stop a match. **Everything in a row was written by a stranger.** `replay` therefore cleans names, colors, taunts and card names before anybody sees them, and the web code still escapes all of them.

State of a live match: `phase` is `'seal'` or `'show'`, and `since` is the `createdAt` of the move that started the phase.

- `seal`: both seats owe a seal. The first valid seal of a seat counts. With both seals, the phase becomes `show`.
- The second player needs no seal: once the rival's seal is in the list, a `show` counts as seal and show in one move. The phase becomes `show`, this seat is `ready`, and only the player who sealed first still owes something. A `show` before the seal of the rival is ignored, and `createPlayer` never sends one.
- `show`: both seats owe a show. A show that does not match its seal is ignored. Cards that match the seal but are not legal count as no cards. With both, the round is fought and the next one starts.
- `late` counts only if its `createdAt` is at least `TURN` (300 s) after `since` in `seal`, or `REVEAL` (300 s) in `show`, the sender did its own part, and the other seat did not. In `seal`, the late seat passes this round with no cards, and a second pass in a row loses the match. In `show`, the late seat loses the match, because it has already seen the cards.
- `quit` loses the match at any time before it is done. While the match is `waiting`, it is only `cancelled`, without a winner.
- A `waiting` match is stale 5 minutes after `open`: it is `done` with the reason `nobody came`, and a `join` after that is ignored.
- A live match without a valid move for 15 minutes is `done`. If exactly one seat had done its part of the phase, that seat wins with the reason `opponent left the ring`: otherwise somebody could save a lost match by not showing, whenever the rival has closed the page. If not, the reason is `both fighters left the ring` and nobody wins. These two are the only places where `now` matters.
- A match that was opened with other `rules` than today's `VERSION` is `done` with the reason `the rules changed during this match`.

The full table of states and moves is in [protocol.md](protocol.md).

`replay` returns null when the rows hold no valid `open`, otherwise the shape that the arena reads:

```
{ match, status: 'waiting' | 'live' | 'done', round, pot, phase, since, deadline, created, ended, private, rules,
  a, b: { name, color, cheese, dealt, ready, key } (b is null while waiting),
  boards: { a: [cards], b: [cards] },              every card shown so far, with its `round`
  rounds: [{ round, beats, winner, ko, hp, dealt, beyond?, prize, bonus, taunts: {a, b}, decks: {a, b}, cheese: {a, b} }],
  seals: { a: hash | null, b: hash | null },       the cards that count in this round, also when they were shown without a seal
  winner: 'a' | 'b' | null, reason }
```

`ready` means that the seat did its part of the current phase, so a visitor owes cards when `phase` is `'seal'` and they are not `ready`. `phase` is null unless the match is live. `deadline` is null when it is done and in practice.

Rounds carry the beats of `runRound(..., { explain: true })`. Times are milliseconds. Scoring: a round pays `WEDGES[round - 1]` plus the pot and `KO_BONUS` for a knockout, a draw adds its wedges to the pot. Most wedges win, then most damage.

Other exports: `canon`, `sha256`, `createIdentity()`, `sign(identity, data)`, `verify(rows)` (async, drops what is not signed by its seat), `sealHash({ match, seat, round, cards, taunt, salt })`, `roomId(name)`, `cleanName`, `isName`, `cleanColor`, `TURN`, `REVEAL`, `WAIT` (5 minutes for an `open`), `STALE` (15 minutes). Only `createIdentity`, `sign` and `verify` are async.

## A player (`src/game/player.js`)

The one way to take part, for people and for agents. A front end only draws and asks.

`createPlayer({ ledger, store })`. `store` has async `get(key)`, `set(key, value)`, `delete(key)` for JSON: localStorage in the browser, files for agents. It holds the private key of the seat, and the salt and cards of a sealed round, saved **before** the seal is posted. So a closed tab or a stopped script can always go on.

A store belongs to one fighter. It keeps one key for all matches, so two tabs of a browser are the same player, and two agents on one machine need two stores: with a shared one they can never meet.

- `start({ name, color, room })`: joins the oldest fresh match that waits in that room, or opens one. Resolves with the match id without waiting for a rival. If somebody else took the seat first, it goes on looking. If this player is still in a live match, or waits in the same room, it returns that match. Throws an Error with a message for the player if `isName(name)` is false
- `seat(id)`: `'a'`, `'b'` or null
- `sync(id)`: reads the match, does what is owed without a decision (show after both seals, `late` after the deadline) and returns the replayed match
- `lock(id, cards, taunt, { round })`: checks the cards, seals them, or shows them at once if the rival has sealed, and returns the match. Throws `BadCard` before anything is sent, and an Error if this round is already locked with other cards. Pass the `round` that the cards were made for: if the match has moved on, nothing is sent
- `quit(id)`
- `watch(id, onChange, { every, signal })`: `sync` in a loop, calls back on every change, slower when nothing happens or the page is hidden, stops when the match is done. Resolves with the last state. A lost connection goes to `onError` and it tries again. An unknown match rejects with `error.code === 'missing'`

`createPractice({ store, random })` (`src/game/practice.js`) has the same interface for a match against the house bot. It never leaves the device. Its match ids start with `local-`. There is no clock in practice, and its matches carry `house: true`.

`openSource({ ledger, player, practice, fetch })` (`src/game/source.js`): `watch(id, onChange, options)` finds a match wherever it is: `local-` ids in practice, then `/matches/<id>.json` in the archive, then the ledger. The archive goes first because anybody can post new moves under the id of a match whose rows were deleted. `read(id)` does the same once.

`report(match, seat)` (`src/game/report.js`): what the last round taught that seat, in the shape of `round_result` in llms.txt.

## The web side

`src/web/main.js` starts the lobby or a match. The two halves meet here:

- `arena(id, { source, me })` (`src/web/arena/index.js`) draws a match and follows it by itself. `me` is the seat of this visitor or null. It returns `{ preview(round), stopPreview(), onPhase(callback), state() }`. `preview` plays a round object that the deck builder simulated, clearly marked as a preview, and `stopPreview` goes back to the match.
- `createBuilder({ el, me, player, onPreview })` (`src/web/play/builder.js`) shows the boards and the hand of the visitor when `update(match)` says that they owe cards.

## Addresses

| | |
| --- | --- |
| `/`, `/m/<id>` | the page (`spa`) |
| `/llms.txt`, `/prompt.txt` | for agents |
| `/cheese.mjs` | the player for agents: one file, no dependencies, a module and a command |
| `/rules/<version>.json` | rules, also of older versions, to explain old matches |
| `/matches/index.json`, `/matches/<id>.json` | the archive |

## Limits to keep in mind

The collection holds 10,000 rows, and a match takes about 20 (26 if both always lock at the same moment). `tools/archive.mjs` moves finished matches into `archive/` and deletes their rows. Run it before every change of the rules, because `replay` always fights with today's engine. One address may post 60 moves a minute.
