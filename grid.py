"""Prototype: a deck is a board of tiles joined by pipes, instead of a stack of cards.

A spark runs through the pipes. A gate asks one question and sends the spark out of its yes or its no side, without
using a beat. A move is played, takes the beat, and the spark waits there. The next beat it leaves through `out`.
A pipe that leads to an empty cell or off the board brings the spark back to START.
"""
import engine as E

COLS, ROWS = 5, 3                    # columns A to E, rows 1 to 3
START = "A2"
FIRST, EACH = 3, 2                   # tiles in round one, tiles in every later round: 13 after six rounds
SIDES = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}


def cell(name):
    if not isinstance(name, str) or len(name) != 2 or name[0] not in "ABCDE" or name[1] not in "123":
        raise E.BadCard(f"bad cell {str(name)[:10]!r}: use A1 to E3")
    return "ABCDE".index(name[0]), int(name[1]) - 1


def clean_tiles(tiles, board=(), rnd=1):
    """Checks the new tiles against the board they go on. Old tiles never move or change."""
    limit, taken = FIRST if rnd == 1 else EACH, {t["at"] for t in board}
    if not isinstance(tiles, list) or len(tiles) > limit:
        raise E.BadCard(f"tiles must be a list of 0 to {limit} tiles this round")
    out = []
    for i, t in enumerate(tiles):
        if not isinstance(t, dict):
            raise E.BadCard(f"tile {i} must be an object")
        cell(t.get("at"))
        if t["at"] in taken:
            raise E.BadCard(f"tile {i}: {t['at']} is taken, tiles never move or change")
        taken.add(t["at"])
        keys, exits = ({"at", "if", "yes", "no"}, ("yes", "no")) if "if" in t else ({"at", "move", "out"}, ("out",))
        if set(t) != keys:
            raise E.BadCard(f"tile {i}: a gate has at, if, yes and no; a move has at, move and out")
        if "if" in t:
            E.parse_cond(t["if"])
        elif t["move"] not in E.CARDS:
            raise E.BadCard(f"tile {i}: unknown move, use one of {', '.join(E.CARDS)}")
        for x in exits:
            if t[x] not in SIDES:
                raise E.BadCard(f"tile {i}: {x} must be up, down, left or right")
        out.append(dict(t, round=rnd))
    return out


class Board(list):
    """A list of tiles that the engine can fight with."""

    def fighter(self, deck, x, face, rnd):
        return Runner(deck, x, face, rnd)


class Runner(E.Fighter):
    def __init__(self, board, x, face, rnd):
        super().__init__([], x, face, rnd)
        self.deck = self.board = board
        self.at, self.path = None, []   # at: the tile where the spark waits
        self.cells = {cell(t["at"]): i for i, t in enumerate(board)}

    def after(self, i, side):
        """The tile behind one side of a tile, or None when the pipe leads nowhere."""
        (x, y), (dx, dy) = cell(self.board[i]["at"]), SIDES[self.board[i][side]]
        return self.cells.get((x + dx, y + dy))

    def choose(self, opp, beat, rnd):
        self.skipped, self.path = [], []
        if self.stunned:
            return "stunned", None
        env, seen = self.view(opp, beat, rnd), set()
        i = None if self.at is None else self.after(self.at, "out")
        if i is None:
            i = self.cells.get(cell(START))
            self.path.append(dict(tile=None))     # the spark enters at START
        restarted = self.path != []
        while i is not None and i not in seen:
            seen.add(i)
            t = self.board[i]
            if "if" in t:
                way, why = "yes" if E.holds(E.parse_cond(t["if"]), env) else "no", None
            else:
                way, why = "out", self.cannot(t["move"], opp)
                if why is None:
                    self.at = i
                    self.path.append(dict(tile=i, exit=None))
                    return t["move"], i
            self.path.append(dict(tile=i, exit=way) | (dict(why=why) if why else {}))
            i = self.after(i, way)
            if i is None and not restarted:
                restarted, i = True, self.cells.get(cell(START))
                self.path.append(dict(tile=None))
        self.at = None
        return "instinct", None                   # nothing playable on the whole route
