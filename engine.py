"""The Big Cheese fight engine. Deterministic: same decks, same round, same fight."""
import functools, operator, re

ROUNDS, BEATS, HP, MAX_ST, START_ST, REGEN = 6, 16, 100, 10, 4, 2
HEAT = [1.5, 2, 2.5, 3]  # meltdown: every blow, counter and boo of the last beats is multiplied
OVERTIME, OVERHEAT = 4, 4  # nobody down after the last beat: up to this many more, at this multiplier
HOT_PATIENCE = 1       # the crowd wants a finish: during the meltdown it forgives one passive beat, in overtime none
CARDS_PER_ROUND, MAX_CONDS, ARENA = 3, 3, 12
WEDGES = [1, 1, 2, 2, 3, 3]
KO_BONUS = 1
WALL_SPLAT = 5
COUNTER = 14           # damage of a parry
NIBBLE = 18
PATIENCE, BOO = 3, 5  # the crowd allows this many passive beats in a row, then throws cheese for this much damage. It never knocks anyone out
SCRAP_ST = 2          # stamina a scrap gives back when it lands. With 3, boards that live off START beat all others
WASTED_REGEN = 0      # stamina regained on a beat where a parry catches nothing
STALE = 0.75
MAX_POWER, POWER_HIT = 9, 0.07  # every power level adds 7% damage; a round starts at power round - 1
LIMIT_HP, LIMIT_POWER, LIMIT_ST = 40, 3, 4  # limit break: once per round, when hurt to this HP or less
MAX_HIT = 60           # no single attack takes more than this
MAX_TESTS = 4          # tests in one condition
LANE = 1               # lanes run from -LANE to LANE, both fighters start in the middle one
FLANK, DIVE_HIT = 1.2, 1.35  # damage from the side, and out of a dive
DIVE = 2               # tiles a flying fighter covers when it attacks someone on the ground
MELEE = {"scrap", "jab", "sweep", "kick", "jump_kick", "uppercut", "grab"}
TRACKS = {"dash", "jump_kick", "scrap"}  # these line up with the opponent's lane

# kind: strike | grab | throw | ult (attacks), guard, move, exposed
MOVES = {
    "jab":          dict(cost=1, kind="strike", dmg=7, range=2, speed=5, push=0, text="Fastest attack. Stuffs every slower unarmored attack. Catches dodges."),
    "sweep":        dict(cost=3, kind="strike", dmg=8, range=2, speed=4, push=0, stun=True, text="Low kick that knocks down: target loses its next beat. Goes under parry, catches dodges. Whiffs on airborne."),
    "kick":         dict(cost=3, kind="strike", dmg=13, range=3, speed=3, push=1, wide=1, text="Roundhouse: also hits one lane to the side, and from there it goes around block and parry. Catches sidesteps. Pushes 1."),
    "jump_kick":    dict(cost=3, kind="strike", dmg=14, range=2, speed=3, push=0, leap=3, air=True, text="Leaps up to 3 forward into the opponent's lane, then hits. Reaches fliers. Airborne: immune to sweep, grab and cheese_throw. Loses to uppercut."),
    "uppercut":     dict(cost=4, kind="strike", dmg=20, range=2, speed=1, push=2, armor=True, text="Slow but armored: cannot be stuffed. Reaches fliers. 1.5x damage to a flier, and to a jump_kick, which it beats outright."),
    "grab":         dict(cost=2, kind="grab", dmg=14, range=2, speed=2, push=3, text="Ignores block and parry. Gets stuffed by jab, sweep, kick and jump_kick. Slams into walls well."),
    "cheese_throw": dict(cost=3, kind="throw", dmg=10, range=12, speed=2, push=0, text="A volley of ki cheese. Any range, any height, your lane only. Parry sends it back."),
    "fondue":       dict(cost=6, kind="ult", dmg=38, range=5, speed=0, push=3, uses=1, text="Ultimate beam, any height, your lane only. Once per round. Block halves it, dodge avoids it, parry does not work. Any connecting faster attack stuffs it."),
    "block":        dict(cost=1, kind="guard", step=1, text="Push 1 forward behind a shield. Strikes and cheese_throw deal 20%, fondue 50%, with no push or stun. +2 stamina if it blocks something. Loses to grab."),
    "parry":        dict(cost=2, kind="guard", step=1, text="Slide 1 forward into a counter. Negates jab, kick, jump_kick, uppercut and scrap: attacker takes 14 and is stunned next beat. Reflects cheese_throw. Loses to grab, sweep and fondue. If it catches nothing, you regain no stamina this beat."),
    "dodge":        dict(cost=1, kind="guard", step=-1, text="Steps back 1 first, then avoids everything except a jab or sweep that still reaches."),
    "dash":         dict(cost=1, kind="move", step=3, text="Move up to 3 forward and into the opponent's lane."),
    "sidestep":     dict(cost=1, kind="move", step=1, text="Circle: one lane sideways, off the opponent's line, and 1 tile forward. Only kick and jump_kick can follow. +2 stamina if it makes an attack miss. Does not play when no lane is free."),
    "fly":          dict(cost=1, kind="move", text="Take off before attacks land, too fast for a jump_kick to catch. Once you are up, from the ground only uppercut, jump_kick, cheese_throw and fondue reach you. You stay up until you dive, get hit or are stunned, and regain 1 stamina less per beat."),
    "charge":       dict(cost=0, kind="exposed", text="Power up: +1 power for the rest of the round and +3 stamina on top of regeneration. Takes 1.5x damage this beat."),
    "nibble":       dict(cost=3, kind="snack", uses=2, step=-1, text=f"Flip 1 back and eat magic cheese: heal {NIBBLE}. Twice per round. Any damage this beat cancels the heal."),
    "scrap":        dict(cost=0, kind="strike", dmg=7, range=2, speed=1, push=0, step=2, auto=True, text="Free. Rushes up to 2 forward into the opponent's lane and swings. If it lands: +2 stamina."),
}
ATTACK = {"strike", "grab", "throw", "ult"}
NUM = {"beat", "round", "distance", "my_hp", "opp_hp", "hp_lead", "my_stamina", "opp_stamina", "my_wall", "opp_wall", "lane_gap", "my_power", "opp_power", "opp_repeats", "visits"}
RESULTS = {"none", "hit", "blocked", "parried", "dodged", "stuffed", "whiff", "parry", "slipped", "healed", "interrupted"}
FLAGS = {"opp_stunned", "my_air", "opp_air"}
WORKED = {"hit", "parry", "slipped", "healed"}  # any other move worked if it took no damage
CARDS = [k for k, v in MOVES.items() if not v.get("auto")]
STATUS = {"none", "stunned"}
FIELDS = {
    "beat": "1 to 16, up to 20 in overtime", "round": "1 to 6", "distance": "1 to 12, fighters start 4 apart",
    "lane_gap": "0 to 2 lanes between you, 0 is the same lane", "my_air": "true while you fly", "opp_air": "true while the opponent flies",
    "my_hp": "0 to 100", "opp_hp": "0 to 100", "hp_lead": "my_hp - opp_hp",
    "my_stamina": "0 to 10", "opp_stamina": "0 to 10",
    "my_power": "0 to 9, starts at round - 1", "opp_power": "same, for the opponent",
    "my_wall": "free tiles behind me", "opp_wall": "free tiles behind the opponent",
    "my_last": "what I did last beat: a move, scrap, stunned, or none on beat 1", "opp_last": "same, for the opponent",
    "my_result": "how my last beat went: " + ", ".join(sorted(RESULTS)), "opp_result": "same, for the opponent",
    "opp_repeats": "how many beats in a row the opponent just used the same move, 0 on beat 1",
    "visits": "gates only: how often the spark came through this gate before, this round",
    "opp_stunned": "true when the opponent loses this beat",
}
COND = re.compile(r"^\s*(\w+)\s*(==|!=|<=|>=|<|>|\bin\b)\s*(.+?)\s*$")


KEYS = {"move", "when", "then", "else", "name"}


class BadCard(ValueError):
    pass


def parse_cond(s):
    if not isinstance(s, str) or len(s) > 160:
        raise BadCard(f'bad condition {str(s)[:80]!r}: write "field op value", e.g. "distance <= 2"')
    return _parse(s)


@functools.lru_cache(4096)
def _parse(s):
    """Tests joined by "and" and "or"; "and" binds tighter."""
    out = [[_test(x) for x in re.split(r"\s+and\s+", part)] for part in re.split(r"\s+or\s+", s)]
    if sum(map(len, out)) > MAX_TESTS:
        raise BadCard(f"at most {MAX_TESTS} tests in one condition")
    return out


def _test(s):
    m = COND.match(s)
    if not m:
        raise BadCard(f'bad condition {str(s)[:80]!r}: write "field op value", e.g. "distance <= 2"')
    f, op, v = m.groups()
    if f not in FIELDS:
        raise BadCard(f"unknown field {f!r}; use one of {', '.join(FIELDS)}")
    vals = [x.strip().strip("'\"") for x in v.strip("[]()").split(",")] if op == "in" else [v.strip("'\"")]
    if f in NUM and v in NUM and op != "in":
        return f, op, v  # compares two fields, e.g. my_hp < opp_hp
    if f in NUM:
        if not all(re.fullmatch(r"-?\d{1,4}", x) for x in vals):
            raise BadCard(f"{f} compares with whole numbers or another number field, got {v[:40]!r}")
        vals = [int(x) for x in vals]
    elif op not in ("==", "!=", "in"):
        raise BadCard(f"{f} supports only ==, != and in")
    elif f in FLAGS:
        if not all(x.lower() in ("true", "false") for x in vals):
            raise BadCard(f"{f} compares with true or false")
        vals = [x.lower() == "true" for x in vals]
    elif f in ("my_result", "opp_result"):
        for x in vals:
            if x not in RESULTS:
                raise BadCard(f"{f}: unknown result {x[:40]!r}; use one of {', '.join(sorted(RESULTS))}")
    else:
        for x in vals:
            if x not in MOVES and x not in STATUS:
                raise BadCard(f"{f}: unknown move {x[:40]!r}")
    return f, op, vals


def clean_cards(cards, limit=CARDS_PER_ROUND):
    if not isinstance(cards, list) or len(cards) > limit:
        raise BadCard(f"cards must be a list of 0 to {limit} cards")
    out = []
    for i, c in enumerate(cards):
        try:
            if not isinstance(c, dict) or not isinstance(c.get("move"), str) or c["move"] not in CARDS:
                raise BadCard(f"needs a move, one of {', '.join(CARDS)}")
            if set(c) - KEYS:
                raise BadCard(f"unknown keys {sorted(map(str, set(c) - KEYS))[:5]}; a card has {', '.join(sorted(KEYS))}")
            for k in ("then", "else"):
                if c.get(k) and c[k] not in CARDS:
                    raise BadCard(f"{k} must be a move, one of {', '.join(CARDS)}")
            when = c.get("when") or []
            if isinstance(when, str):
                when = [when]
            if not isinstance(when, list) or len(when) > MAX_CONDS:
                raise BadCard(f"when must be a list of up to {MAX_CONDS} conditions, all must hold")
            for w in when:
                parse_cond(w)
            card = {"move": c["move"], "when": when} | {k: c[k] for k in ("then", "else") if c.get(k)}
            name = re.sub(r"[^\w '!?.-]", "", str(c.get("name") or ""))[:24].strip()
            if name:
                card["name"] = name
            out.append(card)
        except BadCard as e:
            raise BadCard(f"card {i}: {e}")
    return out


OPS = {"==": operator.eq, "!=": operator.ne, "<": operator.lt, "<=": operator.le, ">": operator.gt, ">=": operator.ge}


def holds(cond, env):
    one = lambda f, op, v: env[f] in v if op == "in" else OPS[op](env[f], env[v] if isinstance(v, str) else v[0])
    return any(all(one(*t) for t in part) for part in cond)


class Fighter:
    def __init__(self, deck, x, face, rnd=1):
        self.deck = deck
        self.conds = [[parse_cond(w) for w in c["when"]] for c in deck]
        self.x, self.face = x, face
        self.z, self.air = 0, False
        self.power, self.limit = rnd - 1, False
        self.hp, self.st = HP, START_ST
        self.last, self.streak = "none", 0
        self.wear = {}  # move -> (beat it was last used, how worn it is)
        self.cool, self.stunned, self.immune, self.used, self.total = {}, False, 0, {}, 0
        self.passive = 0
        self.result, self.follow = "none", None  # follow: (move, card index, "then" or "else") for the next beat

    def wall(self):
        return self.x if self.face > 0 else ARENA - self.x

    def side(self, opp):
        """The lane a sidestep leads to: own right hand first, never the opponent's lane. None when there is none."""
        free = [z for z in (self.z + self.face, self.z - self.face) if abs(z) <= LANE and z != opp.z]
        return free[0] if free else None

    def cannot(self, move, opp):
        """Why this move is impossible right now, or None."""
        m = MOVES[move]
        return ("guarded last beat" if m["kind"] == "guard" and MOVES.get(self.last, {}).get("kind") == "guard"
                else f"needs {m['cost']} stamina, had {self.st}" if m["cost"] > self.st
                else "no uses left" if self.used.get(move, 0) >= m.get("uses", 99)
                else "no free lane" if move == "sidestep" and self.side(opp) is None
                else "already flying" if move == "fly" and self.air else None)

    def view(self, opp, beat, rnd):
        """Everything a condition can look at."""
        return dict(beat=beat, round=rnd, distance=abs(self.x - opp.x), my_hp=self.hp, opp_hp=opp.hp,
                    hp_lead=self.hp - opp.hp, my_stamina=self.st, opp_stamina=opp.st, my_wall=self.wall(),
                    opp_wall=opp.wall(), my_last=self.last, opp_last=opp.last, opp_stunned=opp.stunned,
                    lane_gap=abs(self.z - opp.z), my_air=self.air, opp_air=opp.air, my_power=self.power, opp_power=opp.power,
                    my_result=self.result, opp_result=opp.result, opp_repeats=0 if opp.last == "none" else opp.streak + 1, visits=0)

    def choose(self, opp, beat, rnd):
        """Returns (move, card index). Leaves the reason for every higher card it passed over in self.skipped."""
        self.skipped = []
        if self.stunned:
            self.follow = None
            return "stunned", None
        env = self.view(opp, beat, rnd)
        if self.follow:
            move, i, via = self.follow
            why = self.cannot(move, opp)
            if why is None:
                return move, i
            self.skipped.append(dict(card=i, move=move, why=f"{via}: {why}"))
            self.follow = None
        for i, c in enumerate(self.deck):  # index 0 is the top of the deck
            failed = next((w for w, k in zip(c["when"], self.conds[i]) if not holds(k, env)), None)
            why = f"false: {failed}" if failed else "played last beat" if self.cool.get(i) == beat - 1 else self.cannot(c["move"], opp)
            if why is None:
                self.cool[i] = beat
                return c["move"], i
            self.skipped.append(dict(card=i, move=c["move"], why=why))
        return "scrap", None


def shift(me, opp, step):
    """Move along the facing direction without crossing the opponent or a wall. Returns tiles blocked by a wall."""
    want = me.x + step * me.face
    if step > 0:
        want = min(want, opp.x - 1) if me.face > 0 else max(want, opp.x + 1)
        if (want - me.x) * me.face < 0:
            want = me.x
    x = max(0, min(ARENA, want))
    me.x, lost = x, abs(want - x)
    return lost


def land(att, df, move, dmove):
    """Outcome of one attack before stuffing: (result, damage multiplier)."""
    m, d = MOVES[move], MOVES.get(dmove, {})
    gap = abs(att.z - df.z)
    if abs(att.x - df.x) > m["range"] or gap > m.get("wide", 0):
        return "whiff", 0
    if df.air and not att.air and move in ("scrap", "jab", "sweep", "kick", "grab"):
        return "whiff", 0
    if d.get("air") and move in ("sweep", "grab", "cheese_throw"):
        return "whiff", 0
    if move == "jump_kick" and dmove == "fly":
        return "whiff", 0
    if move == "jump_kick" and dmove == "uppercut":
        return "stuffed", 0
    if dmove == "dodge" and move not in ("jab", "sweep"):
        return "dodged", 0
    if dmove == "parry" and not gap and move in ("scrap", "jab", "kick", "jump_kick", "uppercut", "cheese_throw"):
        return "parried", 0
    if dmove == "block" and not gap and m["kind"] != "grab":
        return "blocked", 0.5 if m["kind"] == "ult" else 0.2
    if move == "uppercut" and (dmove == "jump_kick" or df.air):
        return "hit", 1.5
    return "hit", 1.5 if d.get("kind") == "exposed" else 1


def calc(ev, base, by, most):
    """Damage of one blow. Leaves the way there in the beat: the base, every factor that is not 1, and the limit if it was reached."""
    raw = base
    for x in by.values():
        raw *= x
    d = min(most, max(1, round(raw)))
    ev["calc"] = dict(base=base, by={k: round(x, 3) for k, x in by.items() if x != 1}) | (dict(limit=most) if round(raw) > most else {})
    return d


def patience(beat):
    """How many passive beats in a row the crowd forgives at this point of the round."""
    return PATIENCE if heat(beat) == 1 else HOT_PATIENCE if beat <= BEATS else 0


def heat(beat):
    return 1 if beat <= BEATS - len(HEAT) else HEAT[beat - BEATS + len(HEAT) - 1] if beat <= BEATS else OVERHEAT


def run_round(deck_a, deck_b, rnd=1, explain=False):
    """Fight one round. Decks are top-first lists. Returns {start, beats, winner, ko, hp, dealt}."""
    f = [getattr(d, "fighter", Fighter)(d, x, face, rnd) for d, x, face in ((deck_a, 4, 1), (deck_b, 8, -1))]  # a grid.Board brings its own
    for me in f:
        me.explain = explain
    beats = []
    for beat in range(1, BEATS + OVERTIME + 1):
        hot = heat(beat)
        picks = [f[0].choose(f[1], beat, rnd), f[1].choose(f[0], beat, rnd)]
        mv = [p[0] for p in picks]
        ev = [dict(move=p[0], card=p[1], result=None, dmg=0) for p in picks]
        for i in (0, 1):
            if hasattr(f[i], "path"):
                ev[i]["path"] = f[i].path
                if explain:
                    ev[i]["could"] = f[i].could
            if f[i].follow:
                ev[i]["via"] = f[i].follow[2]
            if explain:
                ev[i]["skipped"] = f[i].skipped
        for i in (0, 1):
            me, m = f[i], MOVES.get(mv[i])
            me.streak = me.streak + 1 if mv[i] == me.last else 0
            before, worn = me.wear.get(mv[i], (-9, 0))
            me.wear[mv[i]] = (beat, worn + 1 if beat - before <= 2 else 0)
            if m:
                me.st -= m["cost"]
                me.used[mv[i]] = me.used.get(mv[i], 0) + 1
        # Movement happens together. If both advance, they meet in the middle.
        steps = [MOVES.get(x, {}).get("step", 0) for x in mv]
        gap = abs(f[0].x - f[1].x)
        for i in (0, 1):
            if steps[i] < 0:
                shift(f[i], f[1 - i], steps[i])
        for i in (0, 1):  # Nobody swings at thin air from afar: a melee attack out of range lunges one tile. Jab and sweep also follow a dodge.
            far = max(gap, abs(f[0].x - f[1].x)) if mv[i] in ("jab", "sweep") else gap
            if mv[i] in MELEE and not steps[i] and far > MOVES[mv[i]]["range"]:
                steps[i] = 1
        # Sidesteps and take-offs, then dashes and leaps line up with where the opponent went.
        old = [me.z for me in f]
        side = [f[i].side(f[1 - i]) if mv[i] == "sidestep" else f[i].z for i in (0, 1)]
        for i in (0, 1):
            f[i].z = side[i]
            f[i].air = f[i].air or mv[i] == "fly"
        track = [x in TRACKS for x in mv]
        if all(track) and f[0].z != f[1].z:
            f[0].z = f[1].z = 0
        elif any(track):
            i = track.index(True)
            f[i].z = f[1 - i].z
        dive = [f[i].air and mv[i] in MELEE and not f[1 - i].air for i in (0, 1)]
        for i in (0, 1):
            if MOVES.get(mv[i], {}).get("leap") or dive[i]:
                steps[i] = MOVES[mv[i]].get("leap") or DIVE
        left = [max(0, s) for s in steps]
        while any(left):
            gap = abs(f[0].x - f[1].x) - 1
            movers = [i for i in (0, 1) if left[i]]
            if gap < len(movers):
                break
            for i in movers:
                shift(f[i], f[1 - i], 1)
                left[i] -= 1
        for i in (0, 1):
            f[i].air = f[i].air and not dive[i]
            if dive[i]:
                ev[i]["dive"] = True
        for i in (0, 1):
            ev[i]["at"] = f[i].x
        # Attacks resolve together, then the faster one stuffs the slower one.
        res = [None, None]
        for i in (0, 1):
            if MOVES.get(mv[i], {}).get("kind") in ATTACK:
                res[i] = land(f[i], f[1 - i], mv[i], mv[1 - i])
        if all(r and r[0] == "hit" for r in res):
            s = [MOVES[x]["speed"] for x in mv]
            if s[0] != s[1]:
                slow = 0 if s[0] < s[1] else 1
                if not MOVES[mv[slow]].get("armor"):
                    res[slow] = ("stuffed", 0)
        for i in (0, 1):  # Would this attack have landed without the sidestep?
            if mv[i] == "sidestep" and res[1 - i] and res[1 - i][0] == "whiff":
                f[i].z, now = old[i], f[i].z
                if land(f[1 - i], f[i], mv[1 - i], mv[i])[0] != "whiff":
                    ev[i]["result"] = "slipped"
                    f[i].st += 2
                f[i].z = now
        hurt, stun, push = [0, 0], [False, False], [0, 0]
        for i in (0, 1):
            if not res[i]:
                continue
            o, m = 1 - i, MOVES[mv[i]]
            ev[i]["result"] = res[i][0]
            if res[i][0] in ("hit", "blocked"):
                why = "guard" if res[i][0] == "blocked" else "antiair" if mv[i] == "uppercut" else "open"
                by = dict(power=1 + POWER_HIT * f[i].power, flank=FLANK if f[0].z != f[1].z else 1, dive=DIVE_HIT if dive[i] else 1, wear=max(0.4, STALE ** f[i].wear[mv[i]][1]), heat=hot) | {why: res[i][1]}
                d = calc(ev[i], m["dmg"], by, MAX_HIT if hot == 1 else HP)
                hurt[o] += d
                ev[i]["dmg"] += d
                if res[i][0] == "hit":
                    if mv[i] == "scrap":
                        f[i].st += SCRAP_ST
                    if f[0].z != f[1].z:
                        ev[i]["flank"] = True
                    push[o] = m["push"]
                    stun[o] = stun[o] or bool(m.get("stun"))
                else:
                    f[o].st += 2
            elif res[i][0] == "parried":
                back = calc(ev[o], MOVES["cheese_throw"]["dmg"] if mv[i] == "cheese_throw" else COUNTER, dict(power=1 + POWER_HIT * f[o].power, heat=hot), HP)
                hurt[i] += back
                ev[o]["dmg"] += back
                ev[o]["result"] = "parry"
                stun[i] = stun[i] or mv[i] != "cheese_throw"
        for i in (0, 1):
            if push[i]:
                if shift(f[i], f[1 - i], -push[i]):
                    hurt[i] += WALL_SPLAT
                    ev[1 - i]["dmg"] += WALL_SPLAT
                    ev[1 - i]["calc"]["wall"] = WALL_SPLAT
                    ev[i]["splat"] = True
        for i in (0, 1):
            me = f[i]
            if ev[i]["result"] in ("hit", "blocked", "parried", "dodged", "stuffed", "parry", "slipped"):
                me.passive = 0  # an attack that reached the opponent, or a parry that worked
            elif mv[i] != "stunned":
                me.passive += 1
                if me.passive > patience(beat):
                    boo = min(round(BOO * hot), me.hp - hurt[i] - 1)
                    if boo > 0:  # cheese stings, but only a fighter can knock a fighter out
                        ev[i]["boo"] = boo
                        hurt[i] += boo
            if me.passive:  # the mood of the crowd: passive beats in a row, and how many it will forgive on the next beat
                ev[i].update(stall=me.passive, patience=patience(beat + 1))
            me.hp -= hurt[i]
            me.total += ev[i]["dmg"]
            if mv[i] == "nibble":
                ev[i]["result"] = "interrupted" if hurt[i] else "healed"
                if not hurt[i]:
                    me.hp = min(HP, me.hp + NIBBLE)
            me.raw, me.hp = me.hp, max(0, me.hp)   # raw settles a double knockout
            me.air = me.air and not hurt[i] and mv[i] != "stunned"
            me.st = min(MAX_ST, max(0, me.st - me.air) + (WASTED_REGEN if mv[i] == "parry" and ev[i]["result"] != "parry" else REGEN) + (3 if mv[i] == "charge" else 0))
            me.power = min(MAX_POWER, me.power + (mv[i] == "charge"))
            if hurt[i] and 0 < me.hp <= LIMIT_HP and not me.limit:
                me.limit, ev[i]["limit"] = True, True
                me.power, me.st = min(MAX_POWER, me.power + LIMIT_POWER), min(MAX_ST, me.st + LIMIT_ST)
            me.last, me.result = mv[i], ev[i]["result"] or "none"
            # Chain: a card names the move after it, one for when it worked and one for when it did not.
            card = None if picks[i][1] is None or me.follow else me.deck[picks[i][1]]
            works = ev[1 - i]["result"] == "blocked" if mv[i] == "block" else ev[i]["result"] in WORKED if ev[i]["result"] or mv[i] in ("parry", "sidestep") else not hurt[i]
            way = "then" if works else "else"
            if mv[i] != "stunned":
                me.worked = ev[i]["worked"] = works
            me.follow = (card[way], picks[i][1], way) if card and card.get(way) else None
            was = me.stunned
            me.stunned = stun[i] and not was and me.immune == 0
            me.immune = 2 if was else max(0, me.immune - 1)
            ev[i].update(hp=me.hp, st=me.st, x=me.x, z=me.z, air=me.air, power=me.power, stunned=me.stunned)
        beats.append(dict(beat=beat, a=ev[0], b=ev[1]) | (dict(heat=hot) if hot > 1 else {}))
        if min(f[0].hp, f[1].hp) <= 0:
            break
    ko = min(f[0].hp, f[1].hp) <= 0
    a, b = (f[0].raw, f[1].raw) if ko else (f[0].hp, f[1].hp)
    w = None if a == b else ("a" if a > b else "b")
    return dict(round=rnd, beats=beats, winner=w, ko=ko and w is not None, hp=[f[0].hp, f[1].hp], dealt=[f[0].total, f[1].total])


def rules():
    return dict(
        goal="Win the Big Cheese: hold more cheese wedges than your opponent after 6 rounds.",
        rounds=ROUNDS, beats_per_round=BEATS, cards_per_round=CARDS_PER_ROUND, max_conditions=MAX_CONDS,
        scrap_stamina=SCRAP_ST, wedges_by_round=WEDGES, ko_bonus=KO_BONUS, wall_splat=WALL_SPLAT, patience=PATIENCE, boo=BOO,
        start=dict(hp=HP, stamina=START_ST, max_stamina=MAX_ST, regen_per_beat=REGEN, distance=4, arena=ARENA + 1, lanes=2 * LANE + 1),
        power=dict(start="round - 1", max=MAX_POWER, damage_per_level=POWER_HIT, limit_break_hp=LIMIT_HP, limit_break_power=LIMIT_POWER, limit_break_stamina=LIMIT_ST), max_hit=MAX_HIT,
        meltdown=dict(first_beat=BEATS - len(HEAT) + 1, damage=HEAT, patience=HOT_PATIENCE, overtime_patience=0, overtime_beats=OVERTIME, overtime_damage=OVERHEAT),
        moves=MOVES, fields=FIELDS, operators=["==", "!=", "<", "<=", ">", ">=", "in"])
