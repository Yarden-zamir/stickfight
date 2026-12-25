"""Decks are boards: cards on a grid, joined by pipes.

A spark runs through the pipes. A gate card is a junction: it tests up to three things in order and sends the spark on
at once, without using a beat. A move card is played, takes the beat, and the spark waits there. The next beat it
leaves through `out`, or through `miss` when the move did not work. A pipe to an empty cell or off the board leads
back to START. A new card may cover an old one: the top card of a cell counts, and nothing ever leaves.
"""
import re

import engine as E

COLS, ROWS, START = 4, 3, "A2"
FIRST, EACH, GATES = 4, 3, 1          # cards in round one, cards in every later round, gates among them
MAX_BRANCHES = 3
SIDES = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}


def budget(rnd):
    """How many cards a player may lay this round. At most GATES of them can be gates."""
    return FIRST if rnd == 1 else EACH


def cell(name):
    last = chr(64 + COLS)
    if not isinstance(name, str) or not re.fullmatch(rf"[A-{last}][1-{ROWS}]", name):
        raise E.BadCard(f"bad cell {str(name)[:10]!r}: use A1 to {last}{ROWS}")
    return ord(name[0]) - 65, int(name[1]) - 1


def side(value, what):
    if not isinstance(value, str) or value not in SIDES:
        raise E.BadCard(f"{what} must be up, down, left or right")
    return value


def clean_cards(cards, rnd=1):
    """Checks the new cards of one round. They go on empty cells or cover older cards, which never move or change."""
    limit = budget(rnd)
    if not isinstance(cards, list) or len(cards) > limit:
        raise E.BadCard(f"cards must be a list of up to {limit} cards this round, at most {GATES} of them a gate")
    out, taken = [], set()
    for i, c in enumerate(cards):
        try:
            if not isinstance(c, dict):
                raise E.BadCard("must be an object")
            cell(c.get("at"))
            if c["at"] in taken:
                raise E.BadCard(f"{c['at']} is used twice this round")
            keys = {"at", "name", "if", "else"} if "if" in c else {"at", "name", "move", "out", "miss"}
            if set(c) - keys:
                raise E.BadCard(f"unknown keys {sorted(map(str, set(c) - keys))[:5]}; a gate has at, if and else, a move has at, move, out and miss")
            if "if" in c:
                tests = c["if"]
                if not isinstance(tests, list) or not 1 <= len(tests) <= MAX_BRANCHES:
                    raise E.BadCard(f"if must be a list of 1 to {MAX_BRANCHES} branches like {{\"test\": \"distance <= 2\", \"go\": \"up\"}}")
                branches = []
                for t in tests:
                    if not isinstance(t, dict) or set(t) != {"test", "go"}:
                        raise E.BadCard("a branch has test and go")
                    E.parse_cond(t["test"])
                    branches.append(dict(test=t["test"], go=side(t["go"], "go")))
                card = {"at": c["at"], "if": branches, "else": side(c.get("else"), "else")}
            else:
                if not isinstance(c.get("move"), str) or c["move"] not in E.CARDS:
                    raise E.BadCard(f"needs a move, one of {', '.join(E.CARDS)}, or an if")
                card = dict(at=c["at"], move=c["move"], out=side(c.get("out"), "out"))
                if c.get("miss"):
                    card["miss"] = side(c["miss"], "miss")
            name = re.sub(r"[^\w '!?.-]", "", str(c.get("name") or ""))[:24].strip()
            if name:
                card["name"] = name
            taken.add(c["at"])
            out.append(dict(card, round=rnd))
        except E.BadCard as e:
            raise E.BadCard(f"card {i}: {e}")
    if sum("if" in c for c in out) > GATES:
        raise E.BadCard(f"at most {GATES} gate per round")
    return out


def clean_board(board):
    """Checks a whole board, for the simulator: oldest cards first, later ones cover earlier ones."""
    limit = FIRST + EACH * (E.ROUNDS - 1)
    if not isinstance(board, list) or len(board) > limit:
        raise E.BadCard(f"a board is a list of up to {limit} cards")
    out = []
    for i, c in enumerate(board):
        try:
            out += clean_cards([{k: v for k, v in c.items() if k != "round"} if isinstance(c, dict) else c])
        except E.BadCard as e:
            raise E.BadCard(str(e).replace("card 0", f"card {i}"))
    return Board(out)


class Board(list):
    """A list of cards that the engine can fight with."""

    def fighter(self, deck, x, face, rnd):
        return Runner(deck, x, face, rnd)


class Runner(E.Fighter):
    def __init__(self, board, x, face, rnd):
        super().__init__([], x, face, rnd)
        self.deck = board
        self.explain, self.could = False, []    # could: every card that this beat might have played, None for the scrap on START
        self.at, self.worked, self.path, self.visits = None, True, [], {}   # at: the card where the spark waits
        self.cells = {cell(c["at"]): i for i, c in enumerate(board)}   # the last card on a cell is the top one

    def behind(self, i, way):
        """The card behind one exit, or None when that pipe leads nowhere."""
        c = self.deck[i]
        go = c["if"][way]["go"] if isinstance(way, int) else c[way]
        (x, y), (dx, dy) = cell(c["at"]), SIDES[go]
        return self.cells.get((x + dx, y + dy))

    def options(self, i, opp, seen=frozenset(), restarted=False):
        """Every outcome of this beat, whatever the gates decide. Moves that are impossible right now are passed through."""
        if i is None:
            return {None} if restarted or cell(START) not in self.cells else self.options(self.cells[cell(START)], opp, seen, True)
        if i in seen:
            return {None}
        c, seen = self.deck[i], seen | {i}
        if "if" in c:
            return set().union(*(self.options(n, opp, seen, restarted) for n in {self.behind(i, w) for w in (*range(len(c["if"])), "else")}))
        return {i} if self.cannot(c["move"], opp) is None else self.options(self.behind(i, "miss" if "miss" in c else "out"), opp, seen, restarted)

    def choose(self, opp, beat, rnd):
        """Follows the pipes to the next move. self.path tells the way: every card passed and the exit taken."""
        self.skipped, self.path, self.could = [], [], []
        if self.stunned:
            return "stunned", None
        env, seen, i, restarted = self.view(opp, beat, rnd), set(), None, False
        if self.at is not None:
            way = "out" if self.worked or "miss" not in self.deck[self.at] else "miss"
            self.path.append(dict(card=self.at, exit=way))
            i = self.behind(self.at, way)
        if self.explain:
            self.could = sorted(self.options(i, opp), key=lambda n: (n is None, n))
        while True:
            if i is None:
                if restarted:
                    break
                restarted, i = True, self.cells.get(cell(START))
                self.path.append(dict(card=None))    # the spark enters at START
                if i is None:
                    break
            if i in seen:
                break
            seen.add(i)
            c = self.deck[i]
            if "if" in c:
                env["visits"] = self.visits.get(i, 0)
                self.visits[i] = env["visits"] + 1
                way = next((n for n, t in enumerate(c["if"]) if E.holds(E.parse_cond(t["test"]), env)), "else")
                looked = c["if"][:way + 1] if way != "else" else c["if"]
                fields = [x for t in looked for part in E.parse_cond(t["test"]) for f, op, v in part for x in (f, v) if isinstance(x, str)]
                self.path.append(dict(card=i, exit=way, saw={f: env[f] for f in fields}))
            else:
                why = self.cannot(c["move"], opp)
                if why is None:
                    self.at = i
                    self.path.append(dict(card=i, exit=None))
                    return c["move"], i
                way = "miss" if "miss" in c else "out"
                self.path.append(dict(card=i, exit=way, why=why))
            i = self.behind(i, way)
        self.at = None
        if self.path[-1]["card"] is not None:
            self.path.append(dict(card=None))        # back to START, whose card is the scrap
        return "scrap", None                      # no playable move on the whole route


# ---------- the house bot ----------
TESTS = ["distance <= 2", "distance > 3", "my_hp < opp_hp", "my_stamina >= 6", "opp_air == true", "lane_gap > 0", "opp_stunned == true",
         "opp_last in block,parry", "opp_last in jab,kick,jump_kick", "opp_last == charge", "opp_repeats >= 2", "visits == 0", "opp_power > my_power"]


def improvise(board, rnd, rand):
    """A random but sensible set of new cards: they go where pipes already point, or cover an old card."""
    new, taken, gates = [], set(), rand.choice([0, GATES])
    moves = budget(rnd) - gates
    names = [chr(65 + x) + str(y + 1) for x in range(COLS) for y in range(ROWS)]

    def aim(at):
        x, y = cell(at)
        return rand.choice([s for s, (dx, dy) in SIDES.items() if 0 <= x + dx < COLS and 0 <= y + dy < ROWS])
    for kind in rand.sample(["move"] * moves + ["gate"] * gates, moves + gates):
        top = {c["at"]: c for c in board + new}
        hooks = set()
        for c in top.values():
            x, y = cell(c["at"])
            for go in [t["go"] for t in c["if"]] + [c["else"]] if "if" in c else [c["out"], c.get("miss", c["out"])]:
                hooks.add(chr(65 + x + SIDES[go][0]) + str(y + SIDES[go][1] + 1))
        spots = [n for n in names if n not in taken and (n in hooks or rand.random() < .15)] or [n for n in names if n not in taken]
        at = START if START not in top else rand.choice(spots)
        taken.add(at)
        if kind == "move":
            out, miss = aim(at), aim(at)
            new.append(dict(at=at, move=rand.choice(E.CARDS), out=out) | (dict(miss=miss) if miss != out else {}))
        else:
            x, y = cell(at)
            ways = [s for s, (dx, dy) in SIDES.items() if 0 <= x + dx < COLS and 0 <= y + dy < ROWS]
            rand.shuffle(ways)   # at least two, so every branch leads somewhere else
            new.append({"at": at, "if": [dict(test=t, go=go) for t, go in zip(rand.sample(TESTS, rand.choice([1, 2])), ways[1:])], "else": ways[0]})
    return new
