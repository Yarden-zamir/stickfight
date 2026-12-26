# States and moves of a match

This is the full table behind `replay` in `src/game/protocol.js`. The fields of the moves are in [architecture.md](architecture.md).

The rows of the ledger are the only record. Their order and their `createdAt` come from the site, so every reader who has the same rows sees the same match. Nothing is ever changed or taken back: a move either counts at its place in the list or it never does.

## Transitions

"Did its part" means: sealed in `seal`, shown or passed in `show`. `since` is the time when the phase began. A move that is not in the row of its state, or fails its condition, changes nothing.

| State          | Move              | Condition                                                                                                          | Next state                                                                                                                   |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| nothing        | `open`            | well formed, signed with its own key for this site, stored within 5 min of its `at`                                | `waiting`. With `rules` before `OLDEST` or after those of the reader: `done`, `the rules changed during this match`          |
| `waiting`      | `join`            | signed with its own key, not the key of seat a, less than 5 min after `open`, with the `pass` if there is a `door` | `live`, round 1, `seal`                                                                                                      |
| `waiting`      | `close` or `quit` | by a                                                                                                               | `done`, `cancelled`                                                                                                          |
| `waiting`      | time              | 5 min after `open`                                                                                                 | `done`, `nobody came`                                                                                                        |
| `seal`         | `seal`            | this round, this seat has not sealed                                                                               | the seat is ready. If both are: `show`                                                                                       |
| `seal`         | `show`            | this round, this seat has not sealed, **the rival has**                                                            | counts as seal and show in one: `show`, this seat is ready, the rival owes a `show`                                          |
| `seal`         | `late`            | this round, `turn` after `since`, sender did its part, rival did not                                               | the rival passes: `show`. Second pass in a row: `done`, sender wins, `opponent missed two rounds in a row`                   |
| `show`         | `show`            | this round, opens the seal of this seat, not shown yet                                                             | the seat is ready. If both are: fight, then `seal` of the next round, or `done` after round 6                                |
| `show`         | `late`            | this round, 300 s after `since`, sender did its part, rival did not                                                | `done`, sender wins, `opponent did not show the sealed cards`                                                                |
| `seal`, `show` | `quit`            |                                                                                                                    | `done`, the other seat wins, `forfeit`                                                                                       |
| `seal`, `show` | time              | 15 min after the last move that counted                                                                            | `done`. If exactly one seat did its part, it wins: `opponent left the ring`. Otherwise nobody: `both fighters left the ring` |
| `done`         | anything          |                                                                                                                    | stays                                                                                                                        |

Time is checked before every row as well as at the end. So a move that arrives after the end of a match does not bring it back, and readers with different clocks agree about everything except the last minutes of a match that somebody left.

## Rules and time of a match

The `open` decides both for the whole match, whatever the clients of the two players are.

| `rules` of the `open` | Fought by          | `turn`                                                            | Who starts or joins it                                |
| --------------------- | ------------------ | ----------------------------------------------------------------- | ----------------------------------------------------- |
| before `OLDEST` (3)   | nobody: `done`     |                                                                   | nobody                                                |
| 3 to 5                | the moves of then  | always 300 s. The clients of that time did not look at the field  | who is in it goes on. A wait is taken back by `start` |
| 6 to `VERSION`        | their moves        | what the `open` says in whole seconds, 60 to 900, otherwise 300 s | only with exactly `VERSION`                           |
| after `VERSION`       | not by this reader |                                                                   | a client that is behind cannot tell how it stands     |

`start` refuses a `turn` outside of 60 to 900. It has no effect if somebody waits already, or if this player is still in a match.

With a `turn` of 900 s the end by time comes at almost the same moment as `late`. Whoever sealed right at the start of the round has only these few moments to post a `late`. After that the match is over and won, `opponent left the ring`, and not only the round.

## Who has to seal

A seal keeps cards secret from a rival who can still choose. Once the rival has sealed, there is nothing to keep secret from them, so the second player shows directly. In a usual round there are three moves: `seal` by the first, `show` by the second, `show` by the first. Only the player who locked first has to come back.

`lock` in `player.js` decides from a fresh, verified look at the ledger:

- **The seal of the rival for this round is there:** it posts `show`. The first seal counts, so whatever the rival posts after reading these cards changes nothing.
- **It is not there:** it posts `seal`. If both do this at the same moment, there are two seals, and both owe a `show`, as in any commitment.
- **It is there, but the deadline is less than 15 seconds away:** it posts `seal`, and the `show` right after it, once the seal counts. The deck builder locks by itself 6 seconds before the deadline, so this is its usual way. A `late` could overtake the move, and then a `show` would reveal cards that no longer count.

A `show` that comes before the seal of the rival changes nothing: the seat is not ready, `since` stays, and it can still seal. But its cards are public, and anybody can post the same signed move again after the rival has sealed, and then it counts. So a player must never send one early.

A `show` after a `late` changes nothing either: the seat has passed, the round goes on without its cards. This can only happen to a request that was on its way for more than 15 seconds, because none is sent later than that. The rival sees the cards but is bound by the own seal.

For a user interface:

|                   | `phase` | `ready`                 | `since`, `deadline`                                                                        |
| ----------------- | ------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| nobody has locked | `seal`  | neither                 | the start of the round, `turn` later                                                       |
| one has sealed    | `seal`  | that seat               | the same: the rival has until then to lock                                                 |
| both have locked  | `show`  | who has shown or passed | the move that locked the second, 300 s later: who is not ready has to be online until then |

## What a stranger can do

| Attempt                                                                             | Why it changes nothing                                                                                                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Junk, wrong types, missing fields                                                   | `ordered`, `isOpen`, `isJoin` and `turnOf` check the shape. Names, colors, taunts and cards are cleaned                                                                              |
| An `open` in a room or in the queue whose `match` is no id                          | `opens` checks the shape before it compares the `door`, so the search goes on                                                                                                        |
| Rubbish in the ledger, to hide older fights                                         | the queries weigh only ids that a match can have, and `lookOlder` reads on while a page holds no fight. An empty page means the end                                                  |
| Moves under the id of an old match, or rows from before an `open`                   | the pages go by the first row of a match. One that does not begin with its `open` is not listed                                                                                      |
| Data that is very deep or very big                                                  | `isSmall` drops the row before anything else looks inside: more than 16 levels, or more than the 8192 bytes that the site takes. It uses no recursion                                |
| A move for somebody else                                                            | `verify` checks it against the key of that seat                                                                                                                                      |
| A `join` or `open` signed with the key of a seat, to put another key into the match | a seat signs only `seal`, `show`, `late`, `quit` and `close`. `verify` keeps one `open` and one `join`                                                                               |
| Joining a private room by its public match id                                       | the `join` needs the `pass`. A short room name can be guessed offline, see architecture.md                                                                                           |
| A second `open` or `join`                                                           | the first valid one counts                                                                                                                                                           |
| A copy of a real move, now or in another match                                      | `match`, `seat` and `round` are signed. In its own place the first one counts, later the round is over                                                                               |
| Copying the seal of the rival                                                       | the seat is part of the hash, so the copier cannot open it and loses by `late`                                                                                                       |
| Waiting for the cards of the rival, then not showing                                | loses by `late`, or after 15 minutes                                                                                                                                                 |
| Sealing cards that break a rule                                                     | they count as no cards                                                                                                                                                               |
| Both seats with one key                                                             | the `join` is ignored. A key has only one valid spelling                                                                                                                             |
| New moves under the id of an archived match                                         | readers ask the archive first, and `tools/archive.mjs` never overwrites it                                                                                                           |
| Junk rows in a match, to cut its list short                                         | the lobby shows whole lists or nothing                                                                                                                                               |
| Many fake or taken `open` rows                                                      | forged ones, other rules and false doors take no place and cost no read. If the newest matches are over, older ones follow. One `start` reads at most 30 matches and joins at most 8 |
| A move from another copy of the site, or an `open` whose rows were deleted          | the signature names the site, and an `open` names its time                                                                                                                           |
| A name that looks like the house, or like nothing                                   | invisible characters are dropped, look-alike letters are compared as what they look like                                                                                             |

A stranger can still open matches and never play them, or fill the collection. Who steadily opens and closes matches in the public queue, more than 30 in five minutes, can keep two strangers from finding each other. A room is safe from that, because nobody without its name can make a `door`. Only the rate limit of the site stands against that.

## What an honest player survives

| Interruption                                                                | Recovery                                                                                                                                              |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| The answer to a move is lost                                                | the ledger client posts it again. The second copy changes nothing                                                                                     |
| All answers are lost, or the page closes, during `open` or `join`           | key, match id and room are stored before the post. `start` finds the match again                                                                      |
| The page closes around a `seal`                                             | cards and salt are stored before the post, under the hash of the seal. The next `sync` shows them                                                     |
| The page closes after a direct `show`                                       | nothing is owed any more. The round is fought when the rival opens the seal                                                                           |
| Two tabs seal different cards                                               | both hands are stored, each under its own hash. The seal that came first can be opened by either tab. The other tab is told that the cards are locked |
| Two tabs show, or claim `late`, together                                    | the first counts. A `late` carries its round, so it cannot hit the next one                                                                           |
| The same lock is repeated after its round was fought, or after the match    | with the same cards it is fine, with others it is refused                                                                                             |
| The site asks to wait for more than two minutes                             | the move fails at once and the caller is told, instead of a page that hangs                                                                           |
| A new release while a player waits                                          | `start` takes the old `open` back and opens one that others can join                                                                                  |
| The local clock is wrong                                                    | the time of the site is estimated from every answer. A `late` that was too early is ignored and sent again                                            |
| The rival seals just before a `late` arrives                                | the seal counts, the `late` does not                                                                                                                  |
| A move lands while a look is on its way, or the device sleeps in the middle | the look counts as old as its question, so it cannot say that time is over. `watch` looks twice before it reports such an end, every time             |
| Somebody joins just before a waiting player gives up                        | `close` is ignored, the match is on, and the player is told                                                                                           |
| The site asks to wait before a direct `show`                                | if that would take until 15 seconds before the deadline, the cards are sealed instead                                                                 |

Not covered: two tabs that start in two different rooms at the same moment can end up in two matches, because each tab has its own queue.

What is not survived: a player who sealed first and is away for more than 300 seconds after the rival has locked. The rival can then claim the match, because nobody can tell this apart from hiding the cards.

## Two players at the same moment

Both look for an open match, both find none, and both open one. Without more care they would wait for each other for ever.

1. After its own `open`, a player always looks again. Rows have a strict order, so at least the younger of the two sees the other one.
2. The older `open` stays. The younger player takes the own one back with `close` and joins the older one.
3. If somebody else has joined the younger match before its `close`, the `close` is ignored and that match is on. The player reads the match after the `close` and stays there.
4. If somebody else was faster at the older match, the player starts again and does not try that match a second time.

After 8 matches that others were faster to join, a player opens their own and stays there. So nobody ends up in two live matches, and of a handful of players who arrive together at most one keeps waiting.
