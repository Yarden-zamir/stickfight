"""The Big Cheese fight engine. Deterministic: same decks, same round, same fight."""
import re

ROUNDS, BEATS, HP, MAX_ST, START_ST, REGEN = 6, 16, 100, 10, 4, 2
CARDS_PER_ROUND, MAX_CONDS, ARENA = 3, 3, 12
WEDGES = [1, 1, 2, 2, 3, 3]
KO_BONUS = 1
WALL_SPLAT = 5
NIBBLE = 18
PATIENCE, BOO = 3, 8  # the crowd allows this many passive beats in a row, then throws cheese for this much damage
WASTED_REGEN = 0      # stamina regained on a beat where a parry catches nothing
STALE = 0.75

# kind: strike | grab | throw | ult (attacks), guard, move, exposed
MOVES = {
    "jab":          dict(cost=1, kind="strike", dmg=7, range=2, speed=5, push=0, text="Fastest attack. Stuffs every slower unarmored attack. Catches dodges."),
    "sweep":        dict(cost=3, kind="strike", dmg=8, range=2, speed=4, push=0, stun=True, text="Low kick that knocks down: target loses its next beat. Goes under parry, catches dodges. Whiffs on airborne."),
    "kick":         dict(cost=2, kind="strike", dmg=13, range=3, speed=3, push=1, text="Longer reach than a jab, pushes 1."),
    "jump_kick":    dict(cost=3, kind="strike", dmg=14, range=2, speed=3, push=0, leap=3, air=True, text="Leaps up to 3 forward, then hits. Airborne: immune to sweep, grab and cheese_throw. Loses to uppercut."),
    "uppercut":     dict(cost=4, kind="strike", dmg=20, range=2, speed=1, push=2, armor=True, text="Slow but armored: cannot be stuffed. Beats jump_kick outright for 1.5x damage."),
    "grab":         dict(cost=2, kind="grab", dmg=14, range=2, speed=2, push=3, text="Ignores block and parry. Gets stuffed by jab, sweep, kick and jump_kick. Slams into walls well."),
    "cheese_throw": dict(cost=2, kind="throw", dmg=8, range=12, speed=2, push=0, text="Projectile, any range. Parry sends it back."),
    "fondue":       dict(cost=6, kind="ult", dmg=38, range=5, speed=0, push=3, uses=1, text="Ultimate. Once per round. Block halves it, dodge avoids it, parry does not work. Any connecting faster attack stuffs it."),
    "block":        dict(cost=1, kind="guard", text="Strikes and cheese_throw deal 20%, fondue 50%, with no push or stun. +2 stamina if it blocks something. Loses to grab."),
    "parry":        dict(cost=2, kind="guard", text="Negates jab, kick, jump_kick, uppercut: attacker takes 14 and is stunned next beat. Reflects cheese_throw. Loses to grab, sweep and fondue. If it catches nothing, you regain no stamina this beat."),
    "dodge":        dict(cost=1, kind="guard", step=-1, text="Steps back 1 first, then avoids everything except a jab or sweep that still reaches."),
    "dash":         dict(cost=1, kind="move", step=3, text="Move up to 3 forward."),
    "retreat":      dict(cost=1, kind="move", step=-2, text="Move up to 2 back. Does not play with your back to the wall."),
    "rest":         dict(cost=0, kind="exposed", text="+3 stamina on top of regeneration. Takes 1.5x damage this beat."),
    "nibble":       dict(cost=3, kind="snack", uses=2, text=f"Eat cheese: heal {NIBBLE}. Twice per round. Any damage this beat cancels the heal."),
}
ATTACK = {"strike", "grab", "throw", "ult"}
NUM = {"beat", "round", "distance", "my_hp", "opp_hp", "hp_lead", "my_stamina", "opp_stamina", "my_wall", "opp_wall"}
STATUS = {"none", "idle", "stunned"}
FIELDS = {
    "beat": "1 to 16", "round": "1 to 6", "distance": "1 to 12, fighters start 4 apart",
    "my_hp": "0 to 100", "opp_hp": "0 to 100", "hp_lead": "my_hp - opp_hp",
    "my_stamina": "0 to 10", "opp_stamina": "0 to 10",
    "my_wall": "free tiles behind me", "opp_wall": "free tiles behind the opponent",
    "my_last": "what I did last beat: a move, idle, stunned, or none on beat 1", "opp_last": "same, for the opponent",
    "opp_stunned": "true when the opponent loses this beat",
}
COND = re.compile(r"^\s*(\w+)\s*(==|!=|<=|>=|<|>|\bin\b)\s*(.+?)\s*$")


class BadCard(ValueError):
    pass


def parse_cond(s):
    m = COND.match(s) if isinstance(s, str) and len(s) <= 160 else None
    if not m:
        raise BadCard(f'bad condition {str(s)[:80]!r}: write "field op value", e.g. "distance <= 2"')
    f, op, v = m.groups()
    if f not in FIELDS:
        raise BadCard(f"unknown field {f!r}; use one of {', '.join(FIELDS)}")
    vals = [x.strip().strip("'\"") for x in v.strip("[]()").split(",")] if op == "in" else [v.strip("'\"")]
    if f in NUM:
        if not all(re.fullmatch(r"-?\d{1,4}", x) for x in vals):
            raise BadCard(f"{f} compares with whole numbers, got {v[:40]!r}")
        vals = [int(x) for x in vals]
    elif op not in ("==", "!=", "in"):
        raise BadCard(f"{f} supports only ==, != and in")
    elif f == "opp_stunned":
        if not all(x.lower() in ("true", "false") for x in vals):
            raise BadCard("opp_stunned compares with true or false")
        vals = [x.lower() == "true" for x in vals]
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
            if not isinstance(c, dict) or not isinstance(c.get("move"), str) or c["move"] not in MOVES:
                raise BadCard(f"needs a move, one of {', '.join(MOVES)}")
            if set(c) - {"move", "when", "name"}:
                raise BadCard(f"unknown keys {sorted(set(c) - {'move', 'when', 'name'})[:5]}")
            when = c.get("when") or []
            if isinstance(when, str):
                when = [when]
            if not isinstance(when, list) or len(when) > MAX_CONDS:
                raise BadCard(f"when must be a list of up to {MAX_CONDS} conditions, all must hold")
            for w in when:
                parse_cond(w)
            card = {"move": c["move"], "when": when}
            name = re.sub(r"[^\w '!?.-]", "", str(c.get("name") or ""))[:24].strip()
            if name:
                card["name"] = name
            out.append(card)
        except BadCard as e:
            raise BadCard(f"card {i}: {e}")
    return out


def holds(cond, env):
    f, op, vals = cond
    x, v = env[f], vals[0]
    return {"==": lambda: x == v, "!=": lambda: x != v, "<": lambda: x < v, "<=": lambda: x <= v,
            ">": lambda: x > v, ">=": lambda: x >= v, "in": lambda: x in vals}[op]()


class Fighter:
    def __init__(self, deck, x, face):
        self.deck = deck
        self.conds = [[parse_cond(w) for w in c["when"]] for c in deck]
        self.x, self.face = x, face
        self.hp, self.st = HP, START_ST
        self.last, self.streak = "none", 0
        self.cool, self.stunned, self.immune, self.used, self.total = {}, False, 0, {}, 0
        self.passive = 0

    def wall(self):
        return self.x if self.face > 0 else ARENA - self.x

    def choose(self, opp, beat, rnd):
        """Returns (move, card index). Leaves the reason for every higher card it passed over in self.skipped."""
        self.skipped = []
        if self.stunned:
            return "stunned", None
        env = dict(beat=beat, round=rnd, distance=abs(self.x - opp.x), my_hp=self.hp, opp_hp=opp.hp,
                   hp_lead=self.hp - opp.hp, my_stamina=self.st, opp_stamina=opp.st, my_wall=self.wall(),
                   opp_wall=opp.wall(), my_last=self.last, opp_last=opp.last, opp_stunned=opp.stunned)
        for i, c in enumerate(self.deck):  # index 0 is the top of the deck
            m = MOVES[c["move"]]
            failed = next((w for w, k in zip(c["when"], self.conds[i]) if not holds(k, env)), None)
            why = (f"false: {failed}" if failed else "played last beat" if self.cool.get(i) == beat - 1
                   else "guarded last beat" if m["kind"] == "guard" and MOVES.get(self.last, {}).get("kind") == "guard"
                   else f"needs {m['cost']} stamina, had {self.st}" if m["cost"] > self.st
                   else "no uses left" if self.used.get(c["move"], 0) >= m.get("uses", 99)
                   else "back to the wall" if c["move"] == "retreat" and self.wall() == 0 else None)
            if why is None:
                self.cool[i] = beat
                return c["move"], i
            self.skipped.append(dict(card=i, move=c["move"], why=why))
        return "idle", None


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
    if abs(att.x - df.x) > m["range"]:
        return "whiff", 0
    if d.get("air") and move in ("sweep", "grab", "cheese_throw"):
        return "whiff", 0
    if move == "jump_kick" and dmove == "uppercut":
        return "stuffed", 0
    if dmove == "dodge" and move not in ("jab", "sweep"):
        return "dodged", 0
    if dmove == "parry" and move in ("jab", "kick", "jump_kick", "uppercut", "cheese_throw"):
        return "parried", 0
    if dmove == "block" and m["kind"] != "grab":
        return "blocked", 0.5 if m["kind"] == "ult" else 0.2
    if move == "uppercut" and dmove == "jump_kick":
        return "hit", 1.5
    return "hit", 1.5 if d.get("kind") == "exposed" else 1


def run_round(deck_a, deck_b, rnd=1, explain=False):
    """Fight one round. Decks are top-first lists. Returns {start, beats, winner, ko, hp, dealt}."""
    f = [Fighter(deck_a, 4, 1), Fighter(deck_b, 8, -1)]
    beats = []
    for beat in range(1, BEATS + 1):
        picks = [f[0].choose(f[1], beat, rnd), f[1].choose(f[0], beat, rnd)]
        mv = [p[0] for p in picks]
        ev = [dict(move=p[0], card=p[1], result=None, dmg=0) for p in picks]
        if explain:
            for i in (0, 1):
                ev[i]["skipped"] = f[i].skipped
        for i in (0, 1):
            me, m = f[i], MOVES.get(mv[i])
            me.streak = me.streak + 1 if mv[i] == me.last else 0
            if m:
                me.st -= m["cost"]
                me.used[mv[i]] = me.used.get(mv[i], 0) + 1
        # Movement happens together. If both advance, they meet in the middle.
        steps = [MOVES.get(x, {}).get("step", 0) for x in mv]
        for i in (0, 1):
            if steps[i] < 0:
                shift(f[i], f[1 - i], steps[i])
        for i in (0, 1):
            if MOVES.get(mv[i], {}).get("leap"):
                steps[i] = MOVES[mv[i]]["leap"]
        left = [max(0, s) for s in steps]
        while any(left):
            gap = abs(f[0].x - f[1].x) - 1
            movers = [i for i in (0, 1) if left[i]]
            if gap < len(movers):
                break
            for i in movers:
                shift(f[i], f[1 - i], 1)
                left[i] -= 1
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
        hurt, stun, push = [0, 0], [False, False], [0, 0]
        for i in (0, 1):
            if not res[i]:
                continue
            o, m = 1 - i, MOVES[mv[i]]
            ev[i]["result"] = res[i][0]
            if res[i][0] in ("hit", "blocked"):
                d = max(1, round(m["dmg"] * res[i][1] * max(0.4, STALE ** f[i].streak)))
                hurt[o] += d
                ev[i]["dmg"] += d
                if res[i][0] == "hit":
                    push[o] = m["push"]
                    stun[o] = stun[o] or bool(m.get("stun"))
                else:
                    f[o].st += 2
            elif res[i][0] == "parried":
                back = MOVES["cheese_throw"]["dmg"] if mv[i] == "cheese_throw" else 14
                hurt[i] += back
                ev[o]["dmg"] += back
                ev[o]["result"] = "parry"
                stun[i] = stun[i] or mv[i] != "cheese_throw"
        for i in (0, 1):
            if push[i]:
                if shift(f[i], f[1 - i], -push[i]):
                    hurt[i] += WALL_SPLAT
                    ev[1 - i]["dmg"] += WALL_SPLAT
                    ev[i]["splat"] = True
        for i in (0, 1):
            me = f[i]
            if ev[i]["result"] in ("hit", "blocked", "parried", "dodged", "stuffed", "parry"):
                me.passive = 0  # an attack that reached the opponent, or a parry that worked
            elif mv[i] != "stunned":
                me.passive += 1
                if me.passive > PATIENCE:
                    hurt[i] += BOO
                    ev[i]["boo"] = BOO
            me.hp -= hurt[i]
            me.total += ev[i]["dmg"]
            if mv[i] == "nibble":
                ev[i]["result"] = "interrupted" if hurt[i] else "healed"
                if not hurt[i]:
                    me.hp = min(HP, me.hp + NIBBLE)
            me.hp = max(0, me.hp)
            me.st = min(MAX_ST, me.st + (WASTED_REGEN if mv[i] == "parry" and ev[i]["result"] != "parry" else REGEN) + (3 if mv[i] == "rest" else 0))
            me.last = mv[i]
            was = me.stunned
            me.stunned = stun[i] and not was and me.immune == 0
            me.immune = 2 if was else max(0, me.immune - 1)
            ev[i].update(hp=me.hp, st=me.st, x=me.x, stunned=me.stunned)
        beats.append(dict(beat=beat, a=ev[0], b=ev[1]))
        if min(f[0].hp, f[1].hp) <= 0:
            break
    ko = min(f[0].hp, f[1].hp) <= 0
    w = None if f[0].hp == f[1].hp else ("a" if f[0].hp > f[1].hp else "b")
    return dict(round=rnd, beats=beats, winner=w, ko=ko and w is not None, hp=[f[0].hp, f[1].hp], dealt=[f[0].total, f[1].total])


def rules():
    return dict(
        goal="Win the Big Cheese: hold more cheese wedges than your opponent after 6 rounds.",
        rounds=ROUNDS, beats_per_round=BEATS, cards_per_round=CARDS_PER_ROUND, max_conditions=MAX_CONDS,
        wedges_by_round=WEDGES, ko_bonus=KO_BONUS, wall_splat=WALL_SPLAT, patience=PATIENCE, boo=BOO,
        start=dict(hp=HP, stamina=START_ST, max_stamina=MAX_ST, regen_per_beat=REGEN, distance=4, arena=ARENA + 1),
        moves=MOVES, fields=FIELDS, operators=["==", "!=", "<", "<=", ">", ">=", "in"])
