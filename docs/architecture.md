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

`src/engine` imports nothing. `src/game` imports only `src/engine`. `src/web` and `src/agent` import both, never each other. Inside `src/web`, `arena` and `play` never import each other: `match.js` joins them. Everything in `src/engine` and `src/game` runs in browsers and in Node 22+, without dependencies. The tests need Node 22.13, for its SQLite.

## Engine (`src/engine/index.js`)

Data keeps the names it always had in JSON (`jump_kick`, `opponent_hp`); functions are camelCase.

- Constants: `VERSION, ROUNDS, BEATS, OVERTIME, HP, WEDGES, KO_BONUS, MOVES, CARDS, FIELDS, COLS, ROWS, START, FIRST, EACH, GATES, SIDES, START_TILES, NIBBLE, MAX_TEST_LENGTH, MAX_NAME_LENGTH`
- `rules()`: everything above as one JSON object, equal to `tests/golden/rules.json`
- `cleanCards(cards, round)`: checked, normalised cards of one round, or throws `BadCard` with the message for the player
- `cleanBoard(cards)`: the same for a whole board whose cards carry `round`
- `runRound(cardsA, cardsB, round, { explain = false } = {})`: `{ round, beats, winner: 'a' | 'b' | null, ko, hp: [a, b], dealt: [a, b], beyond? }`
- `simulate(mine, theirs, round)`: `{ result: 'won' | 'lost' | 'draw', ko, your_hp, opponent_hp, beats }`
- `improvise(cards, round, random)`: random legal cards for that round; `random` is a function like `Math.random`
- `devise(cards, round, random)`: a legal hand with a purpose, as the house bot lays it: a gate whose answers fit its question, and every card within reach of the spark. `node tests/engine/balance.mjs` measures the cards, `node tests/game/house.mjs 80` the bot, `node tests/engine/guesses.mjs` the guesses of "Try it"
- `carryOn(cards, loop, round, random)`: how somebody goes on whose spark runs round the same loop. The house expects that after it has lost twice to such a loop, and it remembers the hands of the last 10 matches on this device that the player won
- `parseCondition(text)`, `holds(condition, view)`: the only parser and evaluator of gate conditions. A condition is `{ either, fields }`, and holds if all tests of one part of `either` hold
- `isGate(card)`, `exits(card)`: its pipes as `[way, side]`, with the ways 0, 1, 2 and `'else'`, or `'out'` and `'miss'`. `neighbours(cell)`: `{ up, down, left, right }`, each a cell or null
- `withCells(beat, boardA, boardB)`: a beat that names cells instead of card numbers
- `otherSeat(seat)`, `isMelee(move)`, `isMeltdown(beat)` and `isOvertime(beat)`, which exclude each other. Beats count from 1

## The ledger (`src/game/ledger.js`)

`POST /_kitshn/data/moves` creates a row and needs the headers `X-Kitshn-Requested: 1` and `Origin: <the site>`. Nobody can change or delete a row, except an owner of the card. The site stamps `createdAt` in milliseconds, strictly increasing within the collection. So `createdAt` is both the order of the moves and the only clock of the game.

- `createLedger({ origin, fetch })` returns
- `post(data, { until })`: the stored row. Retries on 429 after `Retry-After`, and on a lost connection (a repeated move changes nothing, see below). After the site time `until` it sends nothing more and throws an error with the code `late`
- `match(id)`: all rows of a match, oldest first, across pages. It remembers them, and later looks ask only for new ones
- `recent()`: `[{ match, rows }]`, the matches that began last, newest first (named query `recent`, at most 500 rows). Every list is whole. A match with more than 60 rows is missing, because a part of its rows could show a wrong winner: so a stranger can push a match out of the lobby with junk, but not change its result. `older(before)`: the page after that, the matches whose first row came before `before`, a time of the site (named query `older`). An empty page means that there are no more. The recipe imports the SQL of both, `RECENT_SQL` and `OLDER_SQL`. A front end calls `source.recent()` and `source.older(before)` instead, which return replayed matches and read on while a page holds nothing but rubbish
- `opens(room, wanted)`: the signed `open` rows of the last 5 minutes in a room, each match once, newest first, at most 60. `wanted(data)` is asked before anything counts, so rows with other rules or a false `door` take no place
- `site`: what the moves are signed for
- `now()`: the time of the site, estimated from `Date` headers and `createdAt`. `earliest(then)`: the time that the site had passed for sure when `Date.now()` was `then`. Whoever replays rows takes `Date.now()` **before** reading them and passes `earliest(then)` as `now`. Otherwise a move that lands during the request is missing while the clock says that nobody moved. `look(ledger, id)` in `src/game/look.js` does it right

A row is `{ id, createdAt, data }`. The recipe needs the indexes `match` and `room`.

## The protocol (`src/game/protocol.js`)

Every move is `{ match, kind, ..., sig }`. `sig` is an ECDSA P-256 signature (SHA-256, base64url) over the site, a line break and `canon(data without sig)`: JSON with sorted keys and no spaces. `open` and `join` carry the public key of the seat (raw, base64url). Later moves carry `seat: 'a' | 'b'` and are checked against the key of that seat.

| kind    | fields                                          | meaning                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`  | `at, name, color, key, rules, room, door, turn` | seat a waits for a rival. `match` is a new random id of 16 hex digits. `room` is `''` for the public queue, otherwise the first 16 hex digits of SHA-256 of the trimmed, lower-case room name. `door` belongs to a room only: `roomDoor(match, name)`, see below. `turn` is the time for the cards of a round, in whole seconds from 60 to 900. It counts from rules version 6 on. Older matches, and an `open` without a valid one, have 300 |
| `join`  | `name, color, key, pass`                        | seat b. The first valid one counts. In a room it needs `pass`, which opens the `door`                                                                                                                                                                                                                                                                                                                                                         |
| `seal`  | `seat, round, hash`                             | the cards are chosen. `hash` is the SHA-256 (hex) of `canon({ match, seat, round, cards, taunt, salt })`                                                                                                                                                                                                                                                                                                                                      |
| `show`  | `seat, round, cards, taunt, salt`               | the cards. Opens the own seal, or needs none when the rival has already sealed this round                                                                                                                                                                                                                                                                                                                                                     |
| `late`  | `seat, round`                                   | the other seat did not do its part in time                                                                                                                                                                                                                                                                                                                                                                                                    |
| `quit`  | `seat`                                          | gives up                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `close` | `seat`                                          | seat a takes its `open` back. Ignored as soon as somebody has joined, so it can never lose a match                                                                                                                                                                                                                                                                                                                                            |

**One site, one time.** The site is the origin that the build was made for (`SITE`), and a move counts nowhere else. It is in the signature and not in the row. The page and `cheese.mjs` of one build agree about it, also when the page is opened as `localhost` or under a second address. Build every copy of the site with its own `SITE`. `/site.json` tells it to tools that read the list from outside, like `tools/archive.mjs`, which stops without it. In tests without a build, it is the origin of the ledger. An `open` also names its time in `at`, and counts only if the site stored it within 5 minutes of that: so nobody can bring back a match whose rows were deleted.

**Rooms.** The id of a match is public, so a room needs more than that. `pass` is the SHA-256 of the match id and the room name, and `door` is the SHA-256 of `pass`. Everybody can check a `join` against the `door`, only who knows the name can make the `pass`, and a `pass` is worthless for any other match. This is as strong as the name: `room` and `door` are public hashes, so somebody can try names on their own computer, as fast as it goes, and a short or common name falls within seconds. Random codes of 12 or more letters and digits hold. The matches of a room are as public as all others, for everybody who has the id.

`verify` lets a seat sign only `seal`, `show`, `late`, `quit` and `close`. Its result has one `open` and at most one `join`, so `replay` cannot see other seats than `verify` did.

`replay(rows, { now })` is a pure function from verified rows to a match. Rows that are malformed, unsigned, out of turn, repeated or for a finished match are ignored, and never stop a match. **Everything in a row was written by a stranger.** `replay` therefore cleans names, colors, taunts and card names before anybody sees them, and the web code still escapes all of them.

State of a live match: `phase` is `'seal'` or `'show'`, and `since` is the `createdAt` of the move that started the phase.

- `seal`: both seats owe a seal. The first valid seal of a seat counts. With both seals, the phase becomes `show`.
- The second player needs no seal: once the rival's seal is in the list, a `show` counts as seal and show in one move. The phase becomes `show`, this seat is `ready`, and only the player who sealed first still owes something. A `show` before the seal of the rival is ignored, and `createPlayer` never sends one.
- `show`: both seats owe a show. A show that does not match its seal is ignored. Cards that match the seal but are not legal count as no cards. With both, the round is fought and the next one starts.
- `late` counts only if its `createdAt` is at least the `turn` of the match after `since` in `seal` (see `open` above, normally 180 s), or `REVEAL` (300 s) in `show`, the sender did its own part, and the other seat did not. In `seal`, the late seat passes this round with no cards, and a second pass in a row loses the match. In `show`, the late seat loses the match, because it has already seen the cards.
- `quit` loses the match at any time before it is done. While the match is `waiting`, it is only `cancelled`, without a winner.
- A `waiting` match is stale 5 minutes after `open`: it is `done` with the reason `nobody came`, and a `join` after that is ignored.
- A live match without a valid move for 15 minutes is `done`. If exactly one seat had done its part of the phase, that seat wins with the reason `opponent left the ring`: otherwise somebody could save a lost match by not showing, whenever the rival has closed the page. If not, the reason is `both fighters left the ring` and nobody wins. These two are the only places where `now` matters.
- A match is fought by the moves of the `rules` it was opened with, from version `OLDEST` on (`movesOf`). When a move changes, its old numbers go into `BEFORE` in `constants.js`. Older matches are `done` with the reason `the rules changed during this match`. New matches only start with today's `VERSION`.

The full table of states and moves is in [protocol.md](protocol.md).

`replay` returns null when the rows hold no valid `open`, otherwise the shape that the arena reads:

```
{ match, status: 'waiting' | 'live' | 'done', round, pot, phase, since, deadline, created, ended, private, rules,
  a, b: { name, color, cheese, dealt, ready, missed, key } (b is null while waiting),
  boards: { a: [cards], b: [cards] },              every card shown so far, with its `round`
  rounds: [{ round, beats, winner, ko, hp, dealt, beyond?, prize, bonus, taunts: {a, b}, decks: {a, b}, cheese: {a, b} }],
  seals: { a: hash | null, b: hash | null },       the cards that count in this round, also when they were shown without a seal
  winner: 'a' | 'b' | null, reason }
```

`ready` means that the seat did its part of the current phase, so a visitor owes cards when `phase` is `'seal'` and they are not `ready`. `phase` is null unless the match is live. `deadline` is null when it is done and in practice.

Rounds carry the beats of `runRound(..., { explain: true })`. Times are milliseconds. Scoring: a round pays `WEDGES[round - 1]` plus the pot and `KO_BONUS` for a knockout, a draw adds its wedges to the pot. Most wedges win, then most damage.

Other exports: `canon`, `sha256`, `createIdentity()`, `sign(identity, data, site)`, `verify(rows, site)` (async, drops what is not signed by its seat), `sealHash({ match, seat, round, cards, taunt, salt })`, `roomId(name)`, `roomDoor(match, name)`, `roomPass(match, name)`, `endedByTime(match)`, `cleanName`, `isName`, `cleanColor`, `TURN`, `REVEAL`, `WAIT` (5 minutes for an `open`), `STALE` (15 minutes). Only `createIdentity`, `sign` and `verify` are async.

## A player (`src/game/player.js`)

The one way to take part, for people and for agents. A front end only draws and asks.

`createPlayer({ ledger, store })`. `store` has async `get(key)`, `set(key, value)`, `delete(key)` for JSON: localStorage in the browser, files for agents. It holds the private key of the seat, and the salt and cards of a sealed round, saved **before** the seal is posted. So a closed tab or a stopped script can always go on.

A store belongs to one fighter. It keeps one key for all matches, so two tabs of a browser are the same player, and two agents on one machine need two stores: with a shared one they can never meet.

- `start({ name, color, room, turn })`: joins the oldest fresh match that waits in that room, or opens one. Resolves with the match id without waiting for a rival. If somebody else took the seat first, it goes on looking, up to 8 times and 30 matches. If this player is still in a live match, or waits in the same room, it returns that match. `turn` is the seconds per round for a match that it opens, 180 if nothing is said: who joins takes the time of the other. Throws an Error with a message for the player if `isName(name)` is false or `turn` is not 60 to 900
- `seat(id)`: `'a'`, `'b'` or null
- `sync(id)`: reads the match, does what is owed without a decision (show after both seals, `late` after the deadline) and returns the replayed match
- `lock(id, cards, taunt, { round })`: checks the cards, seals them, or shows them at once if the rival has sealed, and returns the match. Throws `BadCard` before anything is sent, and an Error if this round is already locked with other cards. Pass the `round` that the cards were made for: if the match has moved on, nothing is sent
- `quit(id)`: gives up. While the match waits, it only takes it back
- `cancel(id)`: stops waiting, and never loses anything. If somebody has joined in the meantime, the returned match is `live`: tell the player that it has begun. A front end that shows a waiting match calls this one, because what it shows can be some seconds old
- `watch(id, onChange, { every, signal, onError })`: `sync` in a loop, calls back on every change, slower when nothing happens or the page is hidden, stops when the match is done. An end that only the clock decided is reported after a second look. Resolves with the last state. A lost connection goes to `onError` and it tries again. An unknown match rejects with `error.code === 'missing'`

`createPractice({ store, random })` (`src/game/practice.js`) has the same interface for a match against the house bot. It never leaves the device. Its match ids start with `local-`. There is no `deadline` in practice: `turn` is the time per round or null, and the builder counts it down while the page is looked at. And its matches carry `house: true`. With `rival: { name, color }` in `start`, two people share the device: the match carries `couch: true`, `turnOf(match)` says whose turn it is, and the first hand of a round waits on the device, sealed, until the second one is locked. The builder's "Try it" opens a test fight (`src/web/play/trial.js`, drawn by `bench.js`): against a puppet that stands still and does on each beat what the player chooses (`runRound(…, { puppet })`), the known cards of the rival, or five guesses of what they may add, made only from what the rival can see too.

`openSource({ ledger, player, practice, fetch })` (`src/game/source.js`): `watch(id, onChange, options)` finds a match wherever it is: `local-` ids in practice, then `/matches/<id>.json` in the archive, then the ledger. The archive goes first because anybody can post new moves under the id of a match whose rows were deleted. `read(id)` does the same once. `recent()` returns the latest matches of the ledger, replayed, and `older(before)` the page after that, so the lobby can reach every match. `practice.games()` lists the last 100 games of this device, which the lobby shows too.

`report(match, seat)` (`src/game/report.js`): what the last round taught that seat, in the shape of `round_result` in llms.txt.

## The web side

`src/web/arena` is the 3D fight, `play` the deck builder, `menu.js` the lists to choose from (there is no `<select>`), `rulebook` the names, icons, drawings and rule cards that both use, and `figure` the stickman. Archived matches from older rules keep their numbers in `old-rules`; `arena/old` is the only code that knows about them, and `adapt(match)` its one door. `node tests/web/arena/compare.mjs` plays two versions of the arena side by side and reports every difference in the picture, the page and the sound: use it before a cleanup.

`src/web/main.js` starts the lobby or a match. The two halves meet here:

- `arena(id, { source, me })` (`src/web/arena/index.js`) draws a match and follows it by itself. `me` is the seat of this visitor or null. A player who comes back to a live match has seen its rounds, so the arena stands by for the next one. It returns `{ preview(round), stopPreview(), skip(), onPhase(callback), state() }`.
  - `preview` plays only the fight, again and again until `holdPreview(true)`, or one beat with `once`. It takes a round object that the deck builder simulated, in the shape of `match.rounds` with `decks`, `prize`, `bonus`, `taunts` and `cheese`. It is clearly marked as a preview and leaves the match, its log and the lines of the crowd alone. `stopPreview` goes back to where the match was.
  - `skip` ends the round that is playing, picture and sound, and stands by for the next one. For a match that is done it goes to the finale. During a preview it does nothing.
  - `onPhase` calls back with every new phase of the match, never of a preview: `missing`, `wait` (every round so far was shown), `intro`, `route` (the sparks run), `beat` (the blow), `outro` (the result), `end` (the finale).
  - `state()` is `{ phase, round, beat, preview, paused }`, with `round` and `beat` counted from 1.
- `createBuilder({ el, me, player, onPreview, memory, now, onAgain })` (`src/web/play/builder.js`) shows the boards and the hand of the visitor, lays a gate from a sentence (`gate-plan.js`), tries the board (`trial.js`) and locks what lies there when the time is over (`clock.js`, `delivery.js`). A hidden tab locks up to 14 seconds earlier, because its timers may come late, and always sends the cards that were saved last, whichever tab they come from, when `update(match)` says that they owe cards. `me` is their seat. The score, the shared cheese and the bars of damage are pictures made from the match alone (`scoreboard.js`).
  - `player` needs `lock`, `quit` and `cancel`.
  - `memory` keeps drafts for a closed tab: `read(key)`, `write(key, value)` and `drop(key)`, none of them async.
  - `now()` is the clock of the match: `ledger.now`, or `Date.now` in practice.
  - `onPreview(round)` asks the arena to show a simulated round, or null when it is out of date. `onAgain()` starts the next fight.

## Addresses

|                                             |                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| `/`, `/m/<id>`                              | the page (`spa`)                                                         |
| `/llms.txt`, `/prompt.txt`                  | for agents                                                               |
| `/cheese.mjs`                               | the player for agents: one file, no dependencies, a module and a command |
| `/rules/<version>.json`                     | rules, also of older versions, to explain old matches                    |
| `/matches/index.json`, `/matches/<id>.json` | the archive                                                              |

Files under `/assets` have a hash in their name and are kept for a year. three.js is one of them on its own, so a release of the game does not load it again: `tools/build.mjs` collects what the arena uses of it. Everything else is asked for again and costs a 304 while it is the same. Frozen matches too, although they never change: `tools/archive.mjs` deletes rows because the site serves a file, so that answer must never be an old one.

A file that is missing is a 404. Only the address of a page, without an ending, answers with the page.

**The policy of the page** stands in `index.html` as a `<meta>`, which the build puts there. Of a `_headers` file the site passes on only `Cache-Control`, `Access-Control-Allow-Origin` and `Content-Disposition`. `kitshn try` passes on all of them, so a header that works there may be missing on the real site. The page loads scripts and data only from itself, apart from the visitor statistics that Cloudflare adds to every page on the live site. Styles in attributes are allowed, because the page draws with them. The clipboard, WebGL and sound need no permission. A worker, a font, a sound file, or a `blob:` would need a change of `policy` in `tools/build.mjs`. A script in `index.html` itself may run, because the build names its hash there. What a `<meta>` cannot say is `frame-ancestors`: another site can show the page in a frame.

## Champions and names

The champions are a friendly table and never proof of anything. Keys are free, so one person can hold two and win against themselves. `tools/archive.mjs` counts only matches with at least three fought rounds, which makes that slower, not impossible. It tells fighters apart by key, and by name only in matches from before the keys. Two people may use the same name.

`isName` and `cleanName` allow letters of every script, but no invisible characters, no double spaces and nothing that looks like House Rat, with or without a number. Look-alike letters are compared for the common alphabets. That list is not complete, and cannot be. If both fighters of a match have the same name, or names that look the same, `replay` shows the second one with ` II`, or ` III` if the first is already called that. Names that imitate players of other matches are possible.

## The archive

`tools/archive.mjs` reads the whole ledger, writes finished matches into `archive/` and never writes over a file. Once the rows of a match are deleted, anybody can post a new match under its id: readers ask the archive first, and the tool only deletes rows of a match that the site already serves, or that never was one: nobody came, or an hour went by without a valid move. `--served` leaves the second kind alone and asks for the file in this checkout as well.

To a checkout with older rules a running match looks over. So the tool stops when `/site.json` names newer rules than its own, and leaves matches with newer rules alone. [archive-schedule.md](archive-schedule.md) is the plan to run it by itself. It is not switched on.

## Limits to keep in mind

The collection holds 10,000 rows, which is about 400 to 500 matches of 20 to 26 rows (26 if both always lock at the same moment). `tools/archive.mjs` moves finished matches into `archive/` and deletes their rows. Run it before a change of the rules that `BEFORE` cannot express, because `replay` fights with today's engine. One address may post 60 moves a minute.
