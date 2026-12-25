"""The lab: today's game with some of its core rules swapped for others. Nothing here touches real matches.

laps    every card plays once per lap; a lap ends at START with a scrap, then all cards are fresh again
ring    from beat 5 the ring loses a tile on both sides every second beat; whoever is off the edge is out
tri     strike beats grab, grab beats guard, guard beats strike; two strikes trade
big     uppercut and fondue fill two cells and two beats: a wind-up anyone can break, then the blow. No stamina, no speed
bar     attacks cost health instead of stamina, and nothing gives it back
shared  both fighters lay cards on one board; a starts on the left, b on the right
"""
import random

import engine as E, grid as G

RULES = {
    "laps": dict(name="Laps", line="Every card plays once per lap. When nothing is left to play, the spark is back at START: you Scrap, and all cards are fresh again.",
                 drops=["damage drop for repeated moves", "no two guards in a row", "limited uses of Fon-Due-Haaa! and Magic Cheese"]),
    "ring": dict(name="Shrinking ring", line="From beat 5 the ring loses a tile on both sides every second beat. Pushed or caught over the edge, you are out.",
                 drops=["meltdown and overtime damage", "wall damage", "cheese from the crowd"]),
    "tri": dict(name="Triangle", line="Strike beats grab, grab beats guard, guard beats strike. Two strikes that both land trade.",
                drops=["speed", "armor", "Shield Push, Vanish, Dash and Ki Volley", "most exceptions between single moves"]),
    "big": dict(name="Big moves", line="Rising Uppercut and Fon-Due-Haaa! fill two cells and take two beats: a wind-up that any hit breaks, then the blow.",
                drops=["stamina", "speed", "Power Up and Magic Cheese"]),
    "bar": dict(name="One bar", line="Attacks cost health instead of stamina, and nothing gives it back.",
                drops=["stamina", "Power Up and Magic Cheese", "limit break", "meltdown and overtime damage"]),
    "shared": dict(name="Shared board", line="Both fighters lay cards on the same board, and both sparks run through all of them. One starts on the left, the other on the right.", drops=["a board of your own"])}
ORDER = list(RULES)
BIG = {"uppercut": 30, "fondue": 44}
STRIKES = {"strike", "throw", "ult"}
SHRINK, LAST = 5, E.BEATS + E.OVERTIME
SHOUT = {"windup": "Wind-up"}


def clean_rules(names):
    if not isinstance(names, list) or not all(isinstance(n, str) and n in RULES for n in names):
        raise E.BadCard(f"rules must be a list out of {', '.join(RULES)}")
    return [n for n in ORDER if n in names]


def moves(rules):
    """The moves that still exist under these rules."""
    out = set()
    if "tri" in rules:
        out |= {"block", "dodge", "dash", "cheese_throw"}
    if "big" in rules or "bar" in rules:
        out |= {"charge", "nibble"}
    return [m for m in E.CARDS if m not in out]


def card_numbers(rules):
    """What the cards must show under these rules, where it differs from the real game."""
    tri, big, bar = (r in rules for r in ("tri", "big", "bar"))
    out = {}
    for m, x in E.MOVES.items():
        n = {}
        if bar:
            n["cost"] = 2 * x["cost"]
        elif big:
            n["cost"] = 0
        if tri or big:
            n["speed"] = None
        if big and m in BIG:
            n["dmg"] = BIG[m]
        if "laps" in rules or bar:
            n["uses"] = None
        said = []
        if tri and x["kind"] in STRIKES:
            said.append("Strike: beats a grab, trades with a strike, loses to Counter.")
            said += ["Knocks down."] * bool(x.get("stun")) + ["Reaches one lane to the side."] * bool(x.get("wide")) + ["Leaps up to 3 forward and changes lane."] * bool(x.get("leap"))
            said += ["Reaches fliers."] * (m in ("uppercut", "jump_kick", "fondue"))
        elif tri and x["kind"] == "grab":
            said.append("Grab: beats Counter, loses to every strike. Pushes 3.")
        elif tri and m == "parry":
            said.append(f"Guard: beats every strike. The attacker takes {E.COUNTER} and is down next beat. Loses to a grab.")
        elif big and x["kind"] in E.ATTACK:
            said.append("No speed here: two attacks that both land trade.")
            said += ["Knocks down."] * bool(x.get("stun"))
        if big and m in BIG:
            said.append("Fills two cells. First beat: wind-up, broken by any hit. Second beat: the blow.")
        if m == "scrap" and said:
            said.insert(0, "Free. Rushes up to 2 forward into the rival's lane and swings.")
        if said:
            n["text"] = " ".join(said)
        if n:
            out[m] = n
    return dict(pay="hp" if bar else None if big else "stamina", moves=out)


def wide(card, rules):
    return "big" in rules and card.get("move") in BIG


def clean_cards(cards, rnd, rules):
    out, ok = G.clean_cards(cards, rnd), moves(rules)
    taken = set()
    for i, c in enumerate(out):
        if "move" in c and c["move"] not in ok:
            raise E.BadCard(f"card {i}: {c['move']} does not exist under these rules")
        spots = {c["at"]}
        if wide(c, rules):
            if c["at"][0] == chr(64 + G.COLS):
                raise E.BadCard(f"card {i}: {c['move']} fills two cells, so it cannot start in the last column")
            spots.add(right_of(c["at"]))
        if spots & taken:
            raise E.BadCard(f"card {i}: that cell is used twice this round")
        taken |= spots
    return out


def right_of(at):
    return chr(ord(at[0]) + 1) + at[1]


def merge(a, b):
    """One board out of both decks: round by round, and who comes on top takes turns."""
    out = []
    for n in range(1, E.ROUNDS + 1):
        for s, deck in (("b", b), ("a", a)) if n % 2 else (("a", a), ("b", b)):
            out += [dict(c, by=s) for c in deck if c.get("round", 1) == n]
    return out


class Runner(G.Runner):
    def __init__(self, board, x, face, rnd, rules):
        super().__init__(board, x, face, rnd)
        self.rules, self.spent, self.wind, self.lo, self.hi = set(rules), set(), None, 0, E.ARENA
        self.start = "D2" if "shared" in self.rules and face < 0 else G.START
        self.cells, spots = {}, {}
        for i, c in enumerate(board):    # a card that is covered anywhere is gone
            mine = [c["at"], right_of(c["at"])] if wide(c, self.rules) else [c["at"]]
            for at in mine:
                for old in spots.pop(self.cells.get(G.cell(at)), []):
                    self.cells.pop(G.cell(old), None)
            for at in mine:
                self.cells[G.cell(at)] = i
            spots[i] = mine

    def wall(self):
        return max(0, self.x - self.lo if self.face > 0 else self.hi - self.x)

    def behind(self, i, way):
        c = self.deck[i]
        go = c["if"][way]["go"] if isinstance(way, int) else c[way]
        at = right_of(c["at"]) if wide(c, self.rules) and go != "left" else c["at"]
        (x, y), (dx, dy) = G.cell(at), G.SIDES[go]
        return self.cells.get((x + dx, y + dy))

    def price(self, move):
        return 2 * E.MOVES[move]["cost"]

    def cannot(self, move, opp):
        m, r = E.MOVES[move], self.rules
        return ("guarded last beat" if "laps" not in r and m["kind"] == "guard" and E.MOVES.get(self.last, {}).get("kind") == "guard"
                else f"would cost its last {self.price(move)} health" if "bar" in r and self.price(move) >= self.hp
                else f"needs {m['cost']} stamina, had {self.st}" if not r & {"bar", "big"} and m["cost"] > self.st
                else "no uses left" if not r & {"laps", "bar"} and self.used.get(move, 0) >= m.get("uses", 99)
                else "no free lane" if move == "sidestep" and self.side(opp) is None
                else "already flying" if move == "fly" and self.air else None)

    def options(self, i, opp, seen=frozenset(), restarted=False):
        home = self.cells.get(G.cell(self.start))
        if i is None:
            return {None} if restarted or home is None else self.options(home, opp, seen, True)
        if i in seen:
            return {None}
        c, seen = self.deck[i], seen | {i}
        if "if" in c:
            return set().union(*(self.options(n, opp, seen, restarted) for n in {self.behind(i, w) for w in (*range(len(c["if"])), "else")}))
        return {i} if i not in self.spent and self.cannot(c["move"], opp) is None else self.options(self.behind(i, "miss" if "miss" in c else "out"), opp, seen, restarted)

    def choose(self, opp, beat, rnd):
        self.skipped, self.path, self.could = [], [], []
        if self.stunned:
            self.wind = None
            return "stunned", None
        if self.wind is not None:        # the second beat of a big move
            i, self.wind = self.wind, None
            self.path, self.could = [dict(card=i, exit=None)], [i]
            return self.deck[i]["move"], i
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
                restarted, i = True, self.cells.get(G.cell(self.start))
                self.path.append(dict(card=None))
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
                self.path.append(dict(card=i, exit=way, saw={f: env[f] for f in fields if f in env}))
            else:
                why = "played this lap" if i in self.spent else self.cannot(c["move"], opp)
                if why is None:
                    self.at = i
                    if "laps" in self.rules:
                        self.spent.add(i)
                    self.path.append(dict(card=i, exit=None))
                    if wide(c, self.rules):
                        self.wind = i
                        return "windup", i
                    return c["move"], i
                way = "miss" if "miss" in c else "out"
                self.path.append(dict(card=i, exit=way, why=why))
            i = self.behind(i, way)
        self.at = None
        self.spent = set()
        if self.path[-1]["card"] is not None:
            self.path.append(dict(card=None))
        return "scrap", None


def bounds(beat):
    n = 0 if beat < SHRINK else (beat - SHRINK) // 2 + 1
    return min(n, 6), max(E.ARENA - n, 6)


def land(att, df, move, dmove, tri):
    if not tri:
        return E.land(att, df, move, dmove)
    m, d = E.MOVES[move], E.MOVES.get(dmove, {})
    high = df.air or d.get("air")         # up there only an uppercut, a jump kick or the beam arrive
    if abs(att.x - df.x) > m["range"] or abs(att.z - df.z) > m.get("wide", 0) or high and not att.air and move not in ("uppercut", "jump_kick", "fondue"):
        return "whiff", 0
    if m["kind"] in STRIKES and d.get("kind") == "guard":
        return "parried", 0
    return "hit", 1


def fight(da, db, rnd=1, rules=(), explain=False):
    """One round under the given rules. Same shape as engine.run_round, which it equals when no rule is switched on."""
    rules = set(rules)
    if not rules:
        return E.run_round(G.Board(da), G.Board(db), rnd, explain)
    laps, ring, tri, big, bar = (n in rules for n in ("laps", "ring", "tri", "big", "bar"))
    if "shared" in rules:
        da = db = merge(da, db)
    f = [Runner(da, 4, 1, rnd, rules), Runner(db, 8, -1, rnd, rules)]
    for me in f:
        me.explain = explain
        if big or bar:
            me.st = E.MAX_ST
    beats = []
    for beat in range(1, LAST + 1):
        hot = 1 if ring or bar else E.heat(beat)
        lo, hi = bounds(beat) if ring else (0, E.ARENA)
        for me in f:
            me.lo, me.hi = lo, hi
        gone = [sorted(me.spent) for me in f]
        picks = [f[0].choose(f[1], beat, rnd), f[1].choose(f[0], beat, rnd)]
        mv = [p[0] for p in picks]
        ev = [dict(move=p[0], card=p[1], result=None, dmg=0, path=f[i].path) | (dict(could=f[i].could, skipped=[]) if explain else {}) | (dict(spent=gone[i]) if laps else {}) for i, p in enumerate(picks)]
        fee = [0, 0]
        for i in (0, 1):
            me, m = f[i], E.MOVES.get(mv[i])
            if mv[i] == "windup":
                ev[i]["next"] = me.deck[picks[i][1]]["move"]
            me.streak = me.streak + 1 if mv[i] == me.last else 0
            before, worn = me.wear.get(mv[i], (-9, 0))
            me.wear[mv[i]] = (beat, worn + 1 if beat - before <= 2 else 0)
            if m:
                me.used[mv[i]] = me.used.get(mv[i], 0) + 1
                if bar:
                    fee[i] = me.price(mv[i])
                elif not big:
                    me.st -= m["cost"]
        steps = [E.MOVES.get(x, {}).get("step", 0) for x in mv]
        gap = abs(f[0].x - f[1].x)

        def step(i, n):          # nobody walks out of the ring on their own
            was = f[i].x
            E.shift(f[i], f[1 - i], n)
            if ring and not lo <= f[i].x <= hi and abs(f[i].x - 6) > abs(was - 6):
                f[i].x = was
        for i in (0, 1):
            if steps[i] < 0:
                step(i, steps[i])
        for i in (0, 1):
            far = max(gap, abs(f[0].x - f[1].x)) if mv[i] in ("jab", "sweep") else gap
            if mv[i] in E.MELEE and not steps[i] and far > E.MOVES[mv[i]]["range"]:
                steps[i] = 1
        old = [me.z for me in f]
        side = [f[i].side(f[1 - i]) if mv[i] == "sidestep" else f[i].z for i in (0, 1)]
        for i in (0, 1):
            f[i].z = side[i]
            f[i].air = f[i].air or mv[i] == "fly"
        track = [x in E.TRACKS for x in mv]
        if all(track) and f[0].z != f[1].z:
            f[0].z = f[1].z = 0
        elif any(track):
            i = track.index(True)
            f[i].z = f[1 - i].z
        dive = [f[i].air and mv[i] in E.MELEE and not f[1 - i].air for i in (0, 1)]
        for i in (0, 1):
            if E.MOVES.get(mv[i], {}).get("leap") or dive[i]:
                steps[i] = E.MOVES[mv[i]].get("leap") or E.DIVE
        left = [max(0, s) for s in steps]
        while any(left):
            movers = [i for i in (0, 1) if left[i]]
            if abs(f[0].x - f[1].x) - 1 < len(movers):
                break
            for i in movers:
                E.shift(f[i], f[1 - i], 1)
                left[i] -= 1
        for i in (0, 1):
            f[i].air = f[i].air and not dive[i]
            if dive[i]:
                ev[i]["dive"] = True
        for i in (0, 1):
            ev[i]["at"] = f[i].x
        res = [land(f[i], f[1 - i], mv[i], mv[1 - i], tri) if E.MOVES.get(mv[i], {}).get("kind") in E.ATTACK else None for i in (0, 1)]
        if all(r and r[0] == "hit" for r in res):
            kind = [E.MOVES[x]["kind"] for x in mv]
            if tri:                                    # a strike beats a grab
                for i in (0, 1):
                    if kind[i] == "grab" and kind[1 - i] != "grab":
                        res[i] = ("stuffed", 0)
            elif not big:
                s = [E.MOVES[x]["speed"] for x in mv]
                if s[0] != s[1]:
                    slow = 0 if s[0] < s[1] else 1
                    if not E.MOVES[mv[slow]].get("armor"):
                        res[slow] = ("stuffed", 0)
        for i in (0, 1):
            if mv[i] == "sidestep" and res[1 - i] and res[1 - i][0] == "whiff":
                f[i].z, now = old[i], f[i].z
                if land(f[1 - i], f[i], mv[1 - i], mv[i], tri)[0] != "whiff":
                    ev[i]["result"] = "slipped"
                    f[i].st += 2
                f[i].z = now
        hurt, stun, push = [0, 0], [False, False], [0, 0]
        for i in (0, 1):
            if not res[i]:
                continue
            o, m = 1 - i, E.MOVES[mv[i]]
            ev[i]["result"] = res[i][0]
            if res[i][0] in ("hit", "blocked"):
                why = "guard" if res[i][0] == "blocked" else "antiair" if mv[i] == "uppercut" else "open"
                by = dict(power=1 + E.POWER_HIT * f[i].power, flank=E.FLANK if f[0].z != f[1].z else 1, dive=E.DIVE_HIT if dive[i] else 1,
                          wear=1 if laps else max(0.4, E.STALE ** f[i].wear[mv[i]][1]), heat=hot) | {why: res[i][1]}
                d = E.calc(ev[i], BIG.get(mv[i], m["dmg"]) if big else m["dmg"], by, E.MAX_HIT if hot == 1 else E.HP)
                hurt[o] += d
                ev[i]["dmg"] += d
                if res[i][0] == "hit":
                    if mv[i] == "scrap":
                        f[i].st += E.SCRAP_ST
                    if f[0].z != f[1].z:
                        ev[i]["flank"] = True
                    push[o] = m["push"]
                    stun[o] = stun[o] or bool(m.get("stun"))
                else:
                    f[o].st += 2
            elif res[i][0] == "parried":
                back = E.calc(ev[o], E.MOVES["cheese_throw"]["dmg"] if mv[i] == "cheese_throw" else E.COUNTER, dict(power=1 + E.POWER_HIT * f[o].power, heat=hot), E.HP)
                hurt[i] += back
                ev[o]["dmg"] += back
                ev[o]["result"] = "parry"
                stun[i] = stun[i] or mv[i] != "cheese_throw"
        out = [False, False]
        for i in (0, 1):
            if push[i]:
                lost = 0
                if ring:                       # over the edge is over the edge
                    f[i].x -= push[i] * f[i].face
                    out[i] = not lo <= f[i].x <= hi
                    f[i].x = max(-1, min(E.ARENA + 1, f[i].x))
                else:
                    lost = E.shift(f[i], f[1 - i], -push[i])
                if lost:
                    hurt[i] += E.WALL_SPLAT
                    ev[1 - i]["dmg"] += E.WALL_SPLAT
                    ev[1 - i]["calc"]["wall"] = E.WALL_SPLAT
                    ev[i]["splat"] = True
        for i in (0, 1):
            me = f[i]
            if not ring:
                if ev[i]["result"] in ("hit", "blocked", "parried", "dodged", "stuffed", "parry", "slipped"):
                    me.passive = 0
                elif mv[i] not in ("stunned", "windup"):
                    me.passive += 1
                    patience = E.PATIENCE if bar else E.patience(beat)
                    if me.passive > patience:
                        boo = min(round(E.BOO * hot), me.hp - hurt[i] - fee[i] - 1)
                        if boo > 0:
                            ev[i]["boo"] = boo
                            hurt[i] += boo
                if me.passive:
                    ev[i].update(stall=me.passive, patience=E.PATIENCE if bar else E.patience(beat + 1))
            if mv[i] == "windup" and hurt[i]:        # any hit breaks a wind-up
                me.wind, ev[i]["result"] = None, "stuffed"
            me.hp -= hurt[i] + fee[i]
            if fee[i]:
                ev[i]["fee"] = fee[i]
            me.total += ev[i]["dmg"]
            if mv[i] == "nibble":
                ev[i]["result"] = "interrupted" if hurt[i] else "healed"
                if not hurt[i]:
                    me.hp = min(E.HP, me.hp + E.NIBBLE)
            me.air = me.air and not hurt[i] and mv[i] != "stunned"
            if ring and not me.air and not lo <= me.x <= hi:
                out[i] = True
            me.raw, me.hp = me.hp, max(0, me.hp)
            if out[i]:
                me.raw, me.hp, ev[i]["out"] = me.raw - 1000, 0, True
            if big or bar:
                me.st = E.MAX_ST
            else:
                me.st = min(E.MAX_ST, max(0, me.st - me.air) + (E.WASTED_REGEN if mv[i] == "parry" and ev[i]["result"] != "parry" else E.REGEN) + (3 if mv[i] == "charge" else 0))
            me.power = min(E.MAX_POWER, me.power + (mv[i] == "charge"))
            if not bar and hurt[i] and 0 < me.hp <= E.LIMIT_HP and not me.limit:
                me.limit, ev[i]["limit"] = True, True
                me.power, me.st = min(E.MAX_POWER, me.power + E.LIMIT_POWER), min(E.MAX_ST, me.st + E.LIMIT_ST)
            me.last, me.result = mv[i] if mv[i] != "windup" else me.last, ev[i]["result"] or "none"
            works = ev[1 - i]["result"] == "blocked" if mv[i] == "block" else ev[i]["result"] in E.WORKED if ev[i]["result"] or mv[i] in ("parry", "sidestep") else not hurt[i]
            if mv[i] != "stunned":
                me.worked = ev[i]["worked"] = works
            was = me.stunned
            me.stunned = stun[i] and not was and me.immune == 0
            me.immune = 2 if was else max(0, me.immune - 1)
            ev[i].update(hp=me.hp, st=me.st, x=me.x, z=me.z, air=me.air, power=me.power, stunned=me.stunned)
        beats.append(dict(beat=beat, a=ev[0], b=ev[1]) | (dict(heat=hot) if hot > 1 else {}) | (dict(ring=[lo, hi], soon=list(bounds(beat + 1))) if ring else {}))
        if min(f[0].hp, f[1].hp) <= 0:
            break
    ko = min(f[0].hp, f[1].hp) <= 0
    a, b = (f[0].raw, f[1].raw) if ko else (f[0].hp, f[1].hp)
    w = None if a == b else ("a" if a > b else "b")
    return dict(round=rnd, beats=beats, winner=w, ko=ko and w is not None, hp=[f[0].hp, f[1].hp], dealt=[f[0].total, f[1].total])


def improvise(board, rnd, rules, rand=random):
    """Random new cards that are legal under the rules. Only the practice bot and the measurements use this."""
    ok = moves(rules)
    while True:
        cards = G.improvise([c for c in board], rnd, rand)
        for c in cards:
            if "move" in c and c["move"] not in ok:
                c["move"] = rand.choice(ok)
        try:
            return clean_cards(cards, rnd, rules)
        except E.BadCard:
            continue


def answer(mine, foe, rnd, rules, tries=24):
    """The practice bot: tries some ideas against the board it can see and keeps the best."""
    best, top = [], -1e9
    for _ in range(tries):
        new = improvise(mine, rnd, rules)
        r = fight(foe, mine + new, rnd, rules)
        score = r["hp"][1] - r["hp"][0] + 40 * ((r["winner"] == "b") - (r["winner"] == "a")) + random.random() * 30
        if score > top:
            best, top = new, score
    return best
