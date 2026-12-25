# States and moves of a match

This is the full table behind `replay` in `src/game/protocol.js`. The fields of the moves are in [architecture.md](architecture.md).

The rows of the ledger are the only record. Their order and their `createdAt` come from the site, so every reader who has the same rows sees the same match. Nothing is ever changed or taken back: a move either counts at its place in the list or it never does.

## Transitions

"Did its part" means: sealed in `seal`, shown or passed in `show`. `since` is the time when the phase began. A move that is not in the row of its state, or fails its condition, changes nothing.

| State          | Move              | Condition                                                                    | Next state                                                                                                                   |
| -------------- | ----------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| nothing        | `open`            | well formed, signed with its own key                                         | `waiting`. With other `rules` than today: `done`, `the rules changed during this match`                                      |
| `waiting`      | `join`            | signed with its own key, not the key of seat a, less than 5 min after `open` | `live`, round 1, `seal`                                                                                                      |
| `waiting`      | `close` or `quit` | by a                                                                         | `done`, `cancelled`                                                                                                          |
| `waiting`      | time              | 5 min after `open`                                                           | `done`, `nobody came`                                                                                                        |
| `seal`         | `seal`            | this round, this seat has not sealed                                         | the seat is ready. If both are: `show`                                                                                       |
| `seal`         | `late`            | this round, 300 s after `since`, sender did its part, rival did not          | the rival passes: `show`. Second pass in a row: `done`, sender wins, `opponent missed two rounds in a row`                   |
| `show`         | `show`            | this round, opens the seal of this seat, not shown yet                       | the seat is ready. If both are: fight, then `seal` of the next round, or `done` after round 6                                |
| `show`         | `late`            | this round, 120 s after `since`, sender did its part, rival did not          | `done`, sender wins, `opponent did not show the sealed cards`                                                                |
| `seal`, `show` | `quit`            |                                                                              | `done`, the other seat wins, `forfeit`                                                                                       |
| `seal`, `show` | time              | 15 min after the last move that counted                                      | `done`. If exactly one seat did its part, it wins: `opponent left the ring`. Otherwise nobody: `both fighters left the ring` |
| `done`         | anything          |                                                                              | stays                                                                                                                        |

Time is checked before every row as well as at the end. So a move that arrives after the end of a match does not bring it back, and readers with different clocks agree about everything except the last minutes of a match that somebody left.

## What a stranger can do

| Attempt                                              | Why it changes nothing                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Junk, wrong types, missing or huge fields            | `ordered`, `isOpen`, `isJoin` and `turnOf` check the shape. `canon` refuses deep nesting. Names, colors, taunts and cards are cleaned |
| A move for somebody else                             | `verify` checks it against the key of that seat                                                                                       |
| A second `open` or `join`                            | the first valid one counts                                                                                                            |
| A copy of a real move, now or in another match       | `match`, `seat` and `round` are signed. In its own place the first one counts, later the round is over                                |
| Copying the seal of the rival                        | the seat is part of the hash, so the copier cannot open it and loses by `late`                                                        |
| Waiting for the cards of the rival, then not showing | loses by `late`, or after 15 minutes                                                                                                  |
| Sealing cards that break a rule                      | they count as no cards                                                                                                                |
| Both seats with one key                              | the `join` is ignored. A key has only one valid spelling                                                                              |
| New moves under the id of an archived match          | readers ask the archive first                                                                                                         |

A stranger can still open matches and never play them, or fill the collection. Only the rate limit of the site stands against that.

## What an honest player survives

| Interruption                                                      | Recovery                                                                                                                                              |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| The answer to a move is lost                                      | the ledger client posts it again. The second copy changes nothing                                                                                     |
| All answers are lost, or the page closes, during `open` or `join` | key, match id and room are stored before the post. `start` finds the match again                                                                      |
| The page closes around a `seal`                                   | cards and salt are stored before the post, under the hash of the seal. The next `sync` shows them                                                     |
| Two tabs seal different cards                                     | both hands are stored, each under its own hash. The seal that came first can be opened by either tab. The other tab is told that the cards are locked |
| Two tabs show, or claim `late`, together                          | the first counts. A `late` carries its round, so it cannot hit the next one                                                                           |
| The local clock is wrong                                          | the time of the site is estimated from every answer. A `late` that was too early is ignored and sent again                                            |
| The rival seals just before a `late` arrives                      | the seal counts, the `late` does not                                                                                                                  |

What is not survived: a player who has sealed and is away for more than 120 seconds after the rival's seal loses the match, because nobody can tell this apart from hiding the cards.

## Two players at the same moment

Both look for an open match, both find none, and both open one. Without more care they would wait for each other for ever.

1. After its own `open`, a player always looks again. Rows have a strict order, so at least the younger of the two sees the other one.
2. The older `open` stays. The younger player takes the own one back with `close` and joins the older one.
3. If somebody else has joined the younger match before its `close`, the `close` is ignored and that match is on. The player reads the match after the `close` and stays there.
4. If somebody else was faster at the older match, the player starts again and does not try that match a second time.

So nobody ends up in two live matches, and of any number of players who arrive together at most one keeps waiting.
