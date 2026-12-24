# Pipe boards (prototype)

A deck becomes a 5 x 3 board instead of a stack. Not part of the live game yet.

- **Move tiles** are played and take the turn. The spark waits there and leaves through one pipe the next turn.
- **Gate tiles** ask one question and route the spark to their yes or no side at once, without using the turn.
- A move you cannot afford is passed through. A pipe to an empty cell or off the board leads back to START.
- Three tiles in round one, two in each later round: 13 at most, instead of 18 cards. Tiles never move or change.

`grid.py` holds the rules and fights on the normal engine. Rebuild the demo with `python3 demo/build.py`, then open `demo/pipe-boards.html`.
