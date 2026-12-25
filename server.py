"""The Big Cheese server. Standard library only: python3 server.py [port]"""
import colorsys, hashlib, json, os, random, re, secrets, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import engine as E
import grid as G
import lab as L

HERE = Path(__file__).parent
DATA = Path(os.environ.get("CHEESE_DATA", HERE / "data"))
TURN = int(os.environ.get("CHEESE_TURN_SECONDS", 300))
MAX_BODY, MAX_WAIT, MAX_LIVE, MAX_PLAYERS, MAX_POLLS = 64_000, 25, 300, 20_000, 200
LOCK, SIM_LOCK = threading.Condition(), threading.Lock()
POLLS = threading.BoundedSemaphore(MAX_POLLS)
PER_IP = dict(logins=60, matches=20, polls=20)  # logins count per hour, the others at the same time
SIM_RATE, SIM_BURST, SIM_BATCH = 100, 600, 100  # simulated fights per second and address, saved up at most, per request
SIMS = {}  # ip -> (fights left, time)
LOGINS, POLLING = {}, {}  # ip -> recent login times, ip -> open polls
PLAYERS, MATCHES = {}, {}  # login id -> player, match id -> match. A login id never leaves the server.
SIDE = ("a", "b")
KINDS = {".js": "text/javascript", ".jpg": "image/jpeg"}
ASSETS = {f"/{p.relative_to(HERE / 'static').as_posix()}": p for p in (HERE / "static").rglob("*") if p.suffix in KINDS}
VERSION = hashlib.sha256(b"".join(ASSETS[k].read_bytes() for k in sorted(ASSETS))).hexdigest()[:10]


class Err(Exception):
    def __init__(self, code, msg, **extra):
        self.code, self.body = code, dict(error=msg, **extra)


# ---------- storage ----------
def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj))
    tmp.replace(path)


def save_match(m):
    if m.get("lab") is not None:
        return  # practice matches live in memory only
    save(DATA / "matches" / f"{m['id']}.json", m)


def renamed(m):
    """Recordings from before the START card call its move "instinct", and it hit for 5 without giving stamina back.
    They are translated when they are read, so nothing after this point knows the old name. Players' own words stay."""
    old = False

    def walk(x, rule=False):
        nonlocal old
        if isinstance(x, dict):
            return {k: walk(v, rule or k in ("move", "when", "if", "my_last", "opp_last")) for k, v in x.items()}
        if isinstance(x, list):
            return [walk(v, rule) for v in x]
        if rule and isinstance(x, str) and re.search(r"\binstinct\b", x):
            old = True
            return re.sub(r"\binstinct\b", "scrap", x)
        return x
    m["rounds"] = walk(m["rounds"])
    for s in SIDE:
        if m[s]:
            m[s]["deck"] = walk(m[s]["deck"])
    if old:
        m["start"] = dict(dmg=5, stamina=0)
    return m


def load():
    if (DATA / "players.json").exists():
        PLAYERS.update(json.loads((DATA / "players.json").read_text()))
    for p in (DATA / "matches").glob("*.json"):
        m = renamed(json.loads(p.read_text()))
        if m["status"] == "live":
            m["deadline"] = time.time() + TURN  # downtime does not cost anyone a turn
            try:
                for s in SIDE:
                    G.clean_board(m[s]["deck"])
                    G.clean_cards([{k: v for k, v in c.items() if k != "round"} for c in (m[s]["pending"] or {}).get("cards", [])], m["round"])
            except E.BadCard:  # a deck from older rules cannot be fought, and locked cards are never rewritten
                m.update(status="done", winner=None, reason="the rules changed during this match", ended=time.time())
                save_match(m)
        MATCHES[m["id"]] = m
    for p in sorted((HERE / "demos").glob("*.json")):  # finished matches between fighters whose boards were designed card by card
        m = json.loads(p.read_text())
        MATCHES[m["id"]] = m | dict(demo=True)
    for p in sorted((HERE / "lab_demos").glob("lab*.json")):
        m = json.loads(p.read_text())
        MATCHES[m["id"]] = m | dict(demo=True)


# ---------- house bot ----------
OPENINGS = [
    [{"at": "A2", "if": [{"test": "distance > 3", "go": "up"}], "else": "right"}, dict(at="A1", move="jump_kick", out="right", miss="down"),
     dict(at="B2", move="jab", out="right", miss="up"), dict(at="B1", move="uppercut", out="down")],
    [dict(at="A2", move="fly", out="right"), {"at": "B2", "if": [{"test": "my_air == true", "go": "up"}], "else": "down"},
     dict(at="B1", move="kick", out="left", miss="down"), dict(at="B3", move="parry", out="left")],
    [dict(at="A2", move="sidestep", out="right"), {"at": "B2", "if": [{"test": "lane_gap == 1 and distance <= 4", "go": "right"}, {"test": "visits == 0", "go": "up"}], "else": "down"},
     dict(at="C2", move="kick", out="down", miss="up"), dict(at="B3", move="sweep", out="left", miss="right")]]


def house_cards(m, side):
    """Uses only what a player can see: the locked boards."""
    n = m["round"]
    if n == 1:
        return OPENINGS[m["house_style"]]
    mine, foe = m[side]["deck"], G.Board(m["b" if side == "a" else "a"]["deck"])
    best, score = [], -1e9
    for _ in range(15):
        new = G.improvise(mine, n, random)
        r = E.run_round(G.Board(mine + new), foe, n)
        s = r["hp"][0] - r["hp"][1] + random.random() * 40
        if s > score:
            best, score = new, s
    return [dict(k, round=n) for k in best]


# ---------- matches ----------
def new_match(a, room=None):
    m = dict(id=secrets.token_hex(5), status="waiting", room=room, created=time.time(), round=1, pot=0,
             a=seat(a), b=None, rounds=[], winner=None, reason=None, deadline=None, house=False)
    MATCHES[m["id"]] = m
    return m


def seat(p):
    return dict(login=p["login"], name=p["name"], color=p["color"], deck=[], pending=None, cheese=0, dealt=0, missed=0, seen=time.time())


def start(m):
    m["status"], m["deadline"] = "live", time.time() + TURN
    if m.get("lab") is not None:  # nobody is in a hurry in the lab
        m["deadline"] = time.time() + 86400
        m["b"]["pending"] = dict(cards=L.answer(m["b"]["deck"], m["a"]["deck"], m["round"], m["lab"]), taunt="")
    elif m["house"]:
        m["b"]["pending"] = dict(cards=house_cards(m, "b"), taunt="")


def current(login):
    for m in MATCHES.values():
        if m["status"] in ("waiting", "live") and login in (m["a"]["login"], (m["b"] or {}).get("login")):
            return m


def finish(m, winner, reason):
    m["status"], m["winner"], m["reason"], m["ended"] = "done", winner, reason, time.time()


def play(m):
    """Both decks are in: lock them, fight, hand out cheese."""
    n = m["round"]
    for s in SIDE:
        p = m[s]
        got = p["pending"] or dict(cards=[], taunt="", missed=True)
        p["missed"] = p["missed"] + 1 if got.get("missed") else 0
        p["deck"] = p["deck"] + [dict(k, round=n) for k in got["cards"]]  # laid on the board, old cards untouched
        p["said"], p["pending"] = got["taunt"], None
    rules = m.get("lab")
    r = E.run_round(G.Board(m["a"]["deck"]), G.Board(m["b"]["deck"]), n, explain=True) if rules is None else L.fight(m["a"]["deck"], m["b"]["deck"], n, rules, explain=True)
    prize = E.WEDGES[n - 1] + m["pot"]
    r.update(prize=prize, bonus=0, taunts={s: m[s]["said"] for s in SIDE}, decks={s: m[s]["deck"] for s in SIDE} if "shared" not in (rules or ()) else dict.fromkeys(SIDE, L.merge(m["a"]["deck"], m["b"]["deck"])))
    if r["winner"]:
        r["bonus"] = E.KO_BONUS if r["ko"] else 0
        m[r["winner"]]["cheese"] += prize + r["bonus"]
        m["pot"] = 0
    else:
        m["pot"] = prize
    for i, s in enumerate(SIDE):
        m[s]["dealt"] += r["dealt"][i]
    r["cheese"] = {s: m[s]["cheese"] for s in SIDE}
    m["rounds"].append(r)
    a, b = m["a"], m["b"]
    out = [s for s in SIDE if m[s]["missed"] >= 2]
    if len(out) == 2:
        finish(m, None, "both fighters left the ring")
    elif out:
        finish(m, "b" if out[0] == "a" else "a", "opponent missed two rounds in a row")
    elif n == E.ROUNDS:
        ka, kb = (a["cheese"], a["dealt"]), (b["cheese"], b["dealt"])
        reason = "more cheese" if ka[0] != kb[0] else "cheese tied, more damage dealt" if ka != kb else "perfect tie, the cheese is shared"
        finish(m, None if ka == kb else "a" if ka > kb else "b", reason)
    else:
        m["round"] += 1
        start(m)
    save_match(m)
    LOCK.notify_all()


def prune(now):
    """Forget logins that never fought, so the roster cannot fill up."""
    seen = {m[s]["login"] for m in MATCHES.values() for s in SIDE if m[s]}
    old = [k for k, p in PLAYERS.items() if k not in seen and now - p["created"] > 86400]
    for k in old:
        del PLAYERS[k]
    if old:
        save(DATA / "players.json", PLAYERS)
    for ip in [ip for ip, ts in LOGINS.items() if now - ts[-1] > 3600]:
        del LOGINS[ip]


def clock():
    pruned = 0
    while True:
        time.sleep(1)
        now = time.time()
        with LOCK:
            todo = list(MATCHES.values())
            if now - pruned > 3600:
                prune(now)
                pruned = now
        for m in todo:  # one lock hold per match, so requests get through in between
            with LOCK:
                try:
                    if m["status"] == "live" and now > m["deadline"]:
                        play(m)
                    elif m["status"] == "waiting" and now - m["a"]["seen"] > 900:
                        MATCHES.pop(m["id"], None)
                except Exception as e:  # one broken match must not stop the clock for the others
                    print("clock", m["id"], repr(e), file=sys.stderr, flush=True)
                    finish(m, None, "server error")


# ---------- the lab ----------
LAB_LIMIT = 150


def lab_info():
    facts = json.loads((HERE / "lab_demos" / "facts.json").read_text()) if (HERE / "lab_demos" / "facts.json").exists() else {}
    demos = [dict(match=m["id"], rules=m["lab"], a=m["a"]["name"], b=m["b"]["name"], score=[m["a"]["cheese"], m["b"]["cheese"]]) for m in MATCHES.values() if m.get("demo") and m.get("lab") is not None]
    return dict(rules=[dict(key=k, **v) for k, v in L.RULES.items()], facts=facts, demos=demos)


def lab_fight(b, ip):
    """A practice match against the bot, under any mix of lab rules. The key belongs to whoever started it."""
    rules = L.clean_rules(b.get("rules"))
    mine = sorted((m for m in MATCHES.values() if m.get("lab") is not None and not m.get("demo")), key=lambda m: m["created"])
    for m in mine[:max(0, len(mine) - LAB_LIMIT + 1)] + [m for m in mine if m.get("ip") == ip][:-8]:
        MATCHES.pop(m["id"], None)
    key = secrets.token_urlsafe(18)
    m = new_match(dict(login="lab:" + key, name="You", color="#ff7a3d"))
    m.update(ip=ip, house=True, lab=rules)
    m["b"] = seat(dict(login="", name="Sparring Rat", color="#4fb0ff"))
    start(m)
    return dict(match=m["id"], key=key)


def lab_match(mid, b):
    m = get_match(mid)
    if m.get("lab") is None or m.get("demo") or not isinstance(b.get("key"), str) or not secrets.compare_digest(m["a"]["login"], "lab:" + b["key"]):
        raise Err(403, "this is not your practice match")
    return m


def lab_cards(mid, b):
    m = lab_match(mid, b)
    if m["status"] != "live" or b.get("round") != m["round"]:
        raise Err(409, "that round is over", round=m["round"])
    m["a"]["pending"] = dict(cards=[{k: v for k, v in c.items() if k != "round"} for c in L.clean_cards(b.get("cards"), m["round"], m["lab"])], taunt="")
    play(m)
    return public(m)


def lab_try(b, ip):
    """Fights two boards once, without a match."""
    spend(ip, 1)
    rules, n = L.clean_rules(b.get("rules")), b.get("round")
    if n not in range(1, E.ROUNDS + 1):
        raise Err(400, "round must be 1 to 6")
    decks = []
    for side in ("mine", "theirs"):
        deck, out = b.get(side), []
        if not isinstance(deck, list) or len(deck) > G.FIRST + G.EACH * (E.ROUNDS - 1):
            raise Err(400, "boards are lists of cards")
        for c in deck:
            if not isinstance(c, dict):
                raise Err(400, "a card is an object")
            rnd = c.get("round") if c.get("round") in range(1, E.ROUNDS + 1) else n
            out += [dict(k, round=rnd) for k in L.clean_cards([{k: v for k, v in c.items() if k not in ("round", "by")}], n, rules)]
        decks.append(out)
    r = L.fight(*decks, n, rules)
    return dict(result="won" if r["winner"] == "a" else "lost" if r["winner"] else "draw", ko=r["ko"], hp=r["hp"], beats=len(r["beats"]), out=any(k[s].get("out") for k in r["beats"] for s in SIDE))


# ---------- views ----------
def public(m, full=True):
    def fighter(s):
        p = m[s]
        return p and dict(name=p["name"], color=p["color"], cheese=p["cheese"], dealt=p["dealt"], ready=p["pending"] is not None)
    v = dict(match=m["id"], status=m["status"], round=m["round"], pot=m["pot"], a=fighter("a"), b=fighter("b"), private=bool(m["room"]),
             winner=m["winner"], reason=m["reason"], deadline=m["deadline"], created=m["created"], rounds_played=len(m["rounds"]))
    if m.get("lab") is not None:
        v["lab"] = dict(rules=m["lab"], lines=[L.RULES[k] for k in m["lab"]], numbers=L.card_numbers(m["lab"]), boards={s: m[s]["deck"] for s in SIDE if m[s]})
    if full:
        v["rounds"] = m["rounds"]
        if m.get("start"):
            v["start"] = m["start"]  # what the START card did when this match was fought
    return v


def on_top(deck):
    """The top card of every cell. Covered cards do nothing any more."""
    return list({k["at"]: k for k in deck}.values())


def by_cell(deck, e):
    """One fighter's beat with cells instead of card numbers."""
    way = lambda p: dict(at="START") if p["card"] is None else dict(at=deck[p["card"]]["at"], **{k: p[k] for k in ("exit", "saw", "why") if p.get(k) is not None})
    return {k: v for k, v in e.items() if k not in ("card", "path", "skipped", "could")} | dict(at_cell=None if e["card"] is None else deck[e["card"]]["at"], path=[way(p) for p in e.get("path", [])])

def card_report(r, s):
    """What each visible card of one side did this round."""
    o, deck = "b" if s == "a" else "a", r["decks"][s]
    out = {}
    for i, k in enumerate(deck):
        out[k["at"]] = i, dict(at=k["at"], round=k["round"], **(dict(gate=True, passed=0, exits={}) if "if" in k else dict(move=k["move"], played=0, worked=0, damage=0, taken=0, skipped=0)))
    row = {i: c for i, c in out.values()}
    for b in r["beats"]:
        me, op = b[s], b[o]
        for p in me.get("path", []):
            k = row.get(p["card"])
            if k and k.get("gate"):
                k["passed"] += 1
                k["exits"][str(p["exit"])] = k["exits"].get(str(p["exit"]), 0) + 1
            elif k and p.get("why"):
                k["skipped"] += 1
        if me["card"] in row:
            k = row[me["card"]]
            k["played"] += 1
            k["worked"] += bool(me.get("worked"))
            k["damage"] += me["dmg"]
            k["taken"] += op["dmg"] + me.get("boo", 0)
    return list(row.values())


def round_result(m, s):
    """The result of the last round, digested so that a player can build the next cards from it."""
    r, o = m["rounds"][-1], "b" if s == "a" else "a"
    cards, foe, beats, i = card_report(r, s), card_report(r, o), r["beats"], SIDE.index(s)
    moves, theirs = [k for k in cards if "move" in k], [k for k in foe if "move" in k]
    name = lambda k: f"{k['at']} {k.get('move', 'gate')}"
    lead = [(b[s]["hp"] > b[o]["hp"]) - (b[s]["hp"] < b[o]["hp"]) for b in beats]
    turn = next((n + 1 for n in range(len(lead) - 1, 0, -1) if lead[n - 1] != lead[-1]), 1)
    notes = []
    if (best := max(moves, key=lambda k: k["damage"], default=None)) and best["damage"]:
        notes.append(f"Your best: {name(best)} dealt {best['damage']} damage in {best['played']} plays.")
    if (worst := max(moves, key=lambda k: k["taken"] - k["damage"], default=None)) and worst["taken"] > worst["damage"]:
        notes.append(f"Your most costly: {name(worst)} dealt {worst['damage']} and took {worst['taken']}.")
    if (threat := max(theirs, key=lambda k: k["damage"], default=None)) and threat["damage"]:
        notes.append(f"Their biggest threat: {name(threat)} dealt {threat['damage']} damage in {threat['played']} plays.")
    if idle := [k for k in cards if not k.get("played", k.get("passed"))]:
        notes.append("The spark never used: " + ", ".join(name(k) for k in idle) + ".")
    if tired := [k for k in moves if k["skipped"]]:
        notes.append("Passed through because they were impossible at that moment: " + ", ".join(f"{name(k)} ({k['skipped']}x)" for k in tired) + ".")
    if stuck := [k for k in cards if k.get("gate") and k["passed"] > 2 and len(k["exits"]) == 1]:
        notes.append("These gates always chose the same exit: " + ", ".join(f"{name(k)} ({next(iter(k['exits']))})" for k in stuck) + ".")
    if n := sum(b[s]["move"] == "scrap" for b in beats):
        notes.append(f"No playable move on the route on {n} of {len(beats)} beats, so you played the scrap on START. The path of those beats says why each card was passed.")
    if n := sum(b[s]["move"] == "stunned" for b in beats):
        notes.append(f"You lost {n} beats to stuns.")
    if n := sum(b[s].get("boo", 0) for b in beats):
        notes.append(f"The crowd took {n} HP from you for stalling.")
    return dict(round=r["round"], result="draw" if not r["winner"] else "won" if r["winner"] == s else "lost", ko=r["ko"],
                wedges=r["prize"] + r["bonus"] if r["winner"] else 0, score=dict(you=r["cheese"][s], opponent=r["cheese"][o]),
                your_hp=r["hp"][i], opponent_hp=r["hp"][1 - i], damage_dealt=r["dealt"][i], damage_taken=r["dealt"][1 - i], beats=len(beats),
                decided_on_beat=turn, your_cards=cards, opponent_cards=foe,
                opponent_added=[k for k in r["decks"][o] if k["round"] == r["round"]], notes=notes)


def mine(m, s):
    o = "b" if s == "a" else "a"
    v = dict(match=m["id"], watch=f"/m/{m['id']}", status=m["status"], round=m["round"])
    if m["status"] == "waiting":
        return dict(v, your_turn=False, next="Waiting for an opponent. GET this match again with wait=25.")
    me, op = m[s], m[o]
    piped = all("at" in k for x in SIDE for k in m[x]["deck"])  # matches from before the boards still show their outcome
    turn = m["status"] == "live" and me["pending"] is None
    v.update(your_turn=turn, you=dict(name=me["name"], cheese=me["cheese"], damage=me["dealt"]),
             opponent=dict(name=op["name"], cheese=op["cheese"], damage=op["dealt"], ready=op["pending"] is not None),
             your_board=on_top(me["deck"]) if piped else me["deck"], opponent_board=on_top(op["deck"]) if piped else op["deck"])
    if m["status"] == "live":
        v["prize"] = E.WEDGES[m["round"] - 1] + m["pot"]
        v["seconds_left"] = max(0, int(m["deadline"] - time.time()))
        v["next"] = (("Read round_result, then " if m["rounds"] else "") + f"POST /api/match/{m['id']}/cards with round={m['round']} and up to {G.budget(m['round'])} new cards, at most {G.GATES} of them a gate."
                     if turn else "Cards locked. GET this match again with wait=25 until your_turn is true or status is done.")
    else:
        v["result"] = "shared" if not m["winner"] else "won" if m["winner"] == s else "lost"
        v["reason"] = m["reason"]
        v["prize"] = {"won": "THE BIG CHEESE", "lost": "a crumb", "shared": "half a cheese each"}[v["result"]]
    v["history"] = [dict(round=r["round"], result="draw" if not r["winner"] else "won" if r["winner"] == s else "lost", ko=r["ko"],
                         your_hp=r["hp"][s == "b"], opponent_hp=r["hp"][s == "a"]) for r in m["rounds"]]
    v["round_result"] = round_result(m, s) if m["rounds"] and piped else None
    v["last_round"] = [dict({k: b[k] for k in ("beat", "heat") if k in b}, you=by_cell(m[s]["deck"], b[s]), opponent=by_cell(m[o]["deck"], b[o])) for b in m["rounds"][-1]["beats"]] if m["rounds"] and piped else []
    return v


def board():
    t = {}
    for m in MATCHES.values():
        if m["status"] != "done" or not m["b"] or m["house"] or m.get("demo") or m["reason"] == "both fighters left the ring":
            continue
        for s in SIDE:
            p = m[s]
            r = t.setdefault(p["login"], dict(name=p["name"], color=p["color"], big_cheeses=0, fights=0, wedges=0, kos=0))
            r["fights"] += 1
            r["wedges"] += p["cheese"]
            r["big_cheeses"] += m["winner"] == s
            r["kos"] += sum(x["ko"] and x["winner"] == s for x in m["rounds"])
    return sorted(t.values(), key=lambda r: (-r["big_cheeses"], -r["wedges"], r["fights"]))[:50]


# ---------- actions ----------
def player(login):
    if not isinstance(login, str) or login not in PLAYERS:
        raise Err(401, "unknown login id; POST /api/login first")
    return PLAYERS[login]


def seat_of(m, login):
    for s in SIDE:
        if m[s] and m[s]["login"] == login:
            return s
    raise Err(403, "you are not in this match")


def visible(color):
    """Keep any requested hue, but light and strong enough to read on the dark stage."""
    r, g, b = (int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    r, g, b = colorsys.hls_to_rgb(h, min(0.75, max(0.55, l)), max(0.55, s))
    return "#" + "".join(f"{round(x * 255):02x}" for x in (r, g, b))


def do_login(b, ip):
    login, name = b.get("id"), b.get("name")
    if not isinstance(login, str) or not re.fullmatch(r"[\w.:-]{6,80}", login):
        raise Err(400, "id must be 6 to 80 characters: letters, digits, _ . : -")
    color = b.get("color")
    color = visible(color) if isinstance(color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", color) else None
    if login in PLAYERS:
        if color and color != PLAYERS[login]["color"]:  # counts from the next match on
            PLAYERS[login]["color"] = color
            save(DATA / "players.json", PLAYERS)
        return dict(name=PLAYERS[login]["name"], color=PLAYERS[login]["color"], returning=True, next="POST /api/fight")
    if not isinstance(name, str) or not re.fullmatch(r"\w[\w .-]{0,22}\w", name):
        raise Err(400, "name must be 2 to 24 characters: letters, digits, space, _ . -")
    if name == login:
        raise Err(400, "name is public and id is your key, so they must differ")
    if name.lower() == "house rat" or any(p["name"].lower() == name.lower() for p in PLAYERS.values()):
        raise Err(409, "that name is taken")
    if len(PLAYERS) >= MAX_PLAYERS:
        raise Err(503, "the roster is full")
    color = color or visible(random.choice(["#ff4d6d", "#3ec6ff", "#7cf25a", "#c77dff", "#ff9f1c", "#2ee6c5", "#ff70d9"]))
    recent = [t for t in LOGINS.get(ip, []) if time.time() - t < 3600]
    if len(recent) >= PER_IP["logins"]:
        raise Err(429, "too many new logins from your address, try again later")
    LOGINS[ip] = recent + [time.time()]
    PLAYERS[login] = dict(login=login, name=name, color=color, created=time.time())
    save(DATA / "players.json", PLAYERS)
    return dict(name=name, color=color, returning=False, next="POST /api/fight")


def do_fight(b, ip):
    p, room, vs = player(b.get("id")), b.get("room"), b.get("vs")
    if room is not None and (not isinstance(room, str) or not re.fullmatch(r"[\w-]{1,40}", room)):
        raise Err(400, "room must be 1 to 40 characters: letters, digits, _ -")
    if vs not in (None, "house"):
        raise Err(400, 'vs can only be "house"; use the same room to meet a specific opponent')
    m = current(p["login"])
    if m:
        if m["status"] == "live" or (m["room"] == room and not vs):
            return dict(mine(m, seat_of(m, p["login"])), note="You are already in this match.")
        del MATCHES[m["id"]]  # still waiting, and the player asked for something else
    if sum(x["status"] != "done" for x in MATCHES.values()) >= MAX_LIVE:
        raise Err(503, "every ring is busy, try again soon")
    mine_open = sum(x["status"] != "done" and x.get("ip") == ip for x in MATCHES.values())
    if vs:
        cap(mine_open)
        m = new_match(p)
        m["ip"] = ip
        m.update(house=True, house_style=random.randrange(len(OPENINGS)))
        m["b"] = seat(dict(login="", name="House Rat", color="#ffd23f"))
    else:
        m = next((x for x in MATCHES.values() if x["status"] == "waiting" and x["room"] == room), None)
        if not m:
            cap(mine_open)
            m = new_match(p, room)
            m["ip"] = ip
            return mine(m, "a")
        m["b"] = seat(p)
    start(m)
    save_match(m)
    LOCK.notify_all()
    return mine(m, seat_of(m, p["login"]))


def cap(open_matches):
    if open_matches >= PER_IP["matches"]:
        raise Err(429, "too many open matches from your address, finish or forfeit one")


def get_match(mid):
    if mid not in MATCHES:
        raise Err(404, "no such match")
    return MATCHES[mid]


def do_cards(mid, b):
    m = get_match(mid)
    s = seat_of(m, player(b.get("id"))["login"])
    if m["status"] != "live":
        raise Err(409, f"match is {m['status']}")
    if type(b.get("round")) is not int or b["round"] != m["round"]:
        raise Err(409, f"send round={m['round']}, the current round", round=m["round"])
    if m[s]["pending"]:
        raise Err(409, "your cards for this round are already locked")
    if "cards" not in b:
        raise Err(400, "cards is required; send [] to pass")
    cards = G.clean_cards(b["cards"], m["round"])
    taunt = b.get("taunt")
    taunt = re.sub(r"[^\w '!?.,-]", "", taunt)[:80] if isinstance(taunt, str) else ""
    m[s]["pending"] = dict(cards=cards, taunt=taunt)
    if m["b" if s == "a" else "a"]["pending"]:
        play(m)
    else:
        save_match(m)
        LOCK.notify_all()
    return mine(m, s)


def do_forfeit(mid, b):
    m = get_match(mid)
    s = seat_of(m, player(b.get("id"))["login"])
    if m["status"] == "waiting":
        del MATCHES[mid]
        return dict(status="cancelled")
    if m["status"] == "live":
        finish(m, "b" if s == "a" else "a", "forfeit")
        save_match(m)
        LOCK.notify_all()
    return mine(m, s)


def spend(ip, fights):
    """A fair share of the simulator for every address."""
    with SIM_LOCK:
        now = time.time()
        left, at = SIMS.get(ip, (SIM_BURST, now))
        left = min(SIM_BURST, left + (now - at) * SIM_RATE)
        if left < fights:
            wait = round((fights - left) / SIM_RATE, 1)
            raise Err(429, f"simulator limit: {SIM_RATE} fights per second, retry in {wait} s", retry_after=wait)
        if len(SIMS) > 5000:
            SIMS.clear()
        SIMS[ip] = (left - fights, now)


def do_simulate(b, ip):
    many = "my_boards" in b or "opponent_boards" in b
    if many:  # every board of mine against every board of theirs, results only
        mine_, opp = (b.get(k + "s") or [b.get(k)] for k in ("my_board", "opponent_board"))
        if not isinstance(mine_, list) or not isinstance(opp, list) or len(mine_) * len(opp) > SIM_BATCH:
            raise Err(400, f"my_boards and opponent_boards are lists of boards, up to {SIM_BATCH} fights per request")
        mine_, opp, rnd = [G.clean_board(x) for x in mine_], [G.clean_board(x) for x in opp], b.get("round", 1)
        if type(rnd) is not int or not 1 <= rnd <= E.ROUNDS:
            raise Err(400, "round must be 1 to 6")
        spend(ip, len(mine_) * len(opp))
        short = lambda r: dict(result="draw" if not r["winner"] else "won" if r["winner"] == "a" else "lost", ko=r["ko"], your_hp=r["hp"][0], opponent_hp=r["hp"][1])
        return dict(fights=[[short(E.run_round(x, y, rnd)) for y in opp] for x in mine_])
    mine_, opp, rnd = G.clean_board(b.get("my_board")), G.clean_board(b.get("opponent_board")), b.get("round", 1)
    if type(rnd) is not int or not 1 <= rnd <= E.ROUNDS:
        raise Err(400, "round must be 1 to 6")
    spend(ip, 1)
    r = E.run_round(mine_, opp, rnd)
    return dict(result="draw" if not r["winner"] else "won" if r["winner"] == "a" else "lost", ko=r["ko"], your_hp=r["hp"][0], opponent_hp=r["hp"][1],
                beats=[dict({k: x[k] for k in ("beat", "heat") if k in x}, you=by_cell(mine_, x["a"]), opponent=by_cell(opp, x["b"])) for x in r["beats"]])


def base_url(host):
    local = host.startswith(("127.0.0.1", "localhost"))
    return ("http://" if local else "https://") + host if re.fullmatch(r"[\w.:-]{1,120}", host or "") else ""


# The prompt people share. The lobby fills these in; whoever opens /prompt.txt gets a version that works as it is.
PROMPT = {"{{NAME}}": "pick a cheesy one", "{{COLOR}}": "any hex color you like", "{{ROOM}}": "Join the public queue. If nobody shows up within 5 minutes, forfeit that match and fight the house bot instead.",
          "{{COACHING}}": "(write your own strategy here, up to 280 characters)"}


def prompt(host):
    t = (HERE / "static" / "prompt.txt").read_text().replace("{{BASE}}", base_url(host))
    for k, v in PROMPT.items():
        t = t.replace(k, v)
    return t


def docs(host):
    t = (HERE / "static" / "llms.txt").read_text()
    base = base_url(host)
    moves = "\n".join(f"- `{k}` ({v['cost']} stamina" + (f", {v['dmg']} dmg, range {v['range']}, speed {v['speed']}" if "dmg" in v else "") + f"): {v['text']}" for k, v in E.MOVES.items() if k in E.CARDS)
    fields = "\n".join(f"- `{k}`: {v}" for k, v in E.FIELDS.items())
    return t.replace("{{BASE}}", base).replace("{{MOVES}}", moves).replace("{{FIELDS}}", fields).replace("{{PUSH}}", ", ".join(f"{k} {v['push']}" for k, v in E.MOVES.items() if v.get("push")))


class H(BaseHTTPRequestHandler):
    # HTTP/1.0 means one request per connection. Unread body bytes can then never become the start of someone else's request.
    protocol_version, timeout, server_version = "HTTP/1.0", 40, "BigCheese"

    def ip(self):
        return self.headers.get("CF-Connecting-IP") or self.client_address[0]

    def log_message(self, *a):
        pass  # paths can hold login ids

    def send(self, code, body, kind="application/json", cache="no-store"):
        raw = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body)).encode()
        self.send_response(code)
        for k, v in {"Content-Type": kind + "; charset=utf-8", "Content-Length": len(raw), "Cache-Control": cache, "X-Content-Type-Options": "nosniff",
                     "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, X-Login-Id", "Access-Control-Allow-Methods": "GET, POST, OPTIONS"}.items():
            self.send_header(k, str(v))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(raw)

    def do_OPTIONS(self):
        self.send(204, b"")

    def run(self, fn):
        try:
            r = fn()
            self.send(200, *r) if isinstance(r, tuple) else self.send(200, r)
        except Err as e:
            self.send(e.code, e.body)
        except E.BadCard as e:
            self.send(400, dict(error=str(e)))
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:
            print("error", type(e).__name__, e, file=sys.stderr, flush=True)
            self.send(500, dict(error="server error"))

    def do_GET(self):
        self.run(self.get)

    do_HEAD = do_GET

    def do_POST(self):
        self.run(self.post)

    def get(self):
        u = urlsplit(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        path = u.path.rstrip("/") or "/"
        if path == "/" or re.fullmatch(r"/m/\w+", path):
            return (HERE / "static" / "index.html").read_text().replace("{{V}}", VERSION).replace("{{PUBLIC}}", json.dumps(PROMPT["{{ROOM}}"])).replace("{{TEMPLATE}}", json.dumps((HERE / "static" / "prompt.txt").read_text())), "text/html"
        if path == "/lab":
            return (HERE / "static" / "lab.html").read_text().replace("{{V}}", VERSION), "text/html"
        if path == "/api/lab":
            with LOCK:
                return lab_info()
        if path in ("/llms.txt", "/skill.md", "/api"):
            return docs(self.headers.get("Host", "")), "text/plain"
        if path in ASSETS:
            # The page asks for assets with ?v=<version>, so a new release is never mixed with an old copy.
            return ASSETS[path].read_bytes(), KINDS[ASSETS[path].suffix], "public, max-age=86400"
        if path == "/prompt.txt":
            return prompt(self.headers.get("Host", "")), "text/plain"
        if path == "/api/rules":
            return E.rules() | dict(cards=E.CARDS, cards_per_round=dict(first=G.FIRST, later=G.EACH, gates_among_them=G.GATES),
                                    board=dict(columns=G.COLS, rows=G.ROWS, start=G.START, directions=list(G.SIDES), max_branches=G.MAX_BRANCHES, max_tests=E.MAX_TESTS))
        if path == "/api/matches":
            with LOCK:
                ms = sorted((m for m in MATCHES.values() if not m.get("demo") and m.get("lab") is None and (not m["room"] or m["status"] != "waiting")), key=lambda m: (m["status"] == "done", -m["created"]))[:40]
                return dict(matches=[public(m, False) for m in ms], leaderboard=board(), demos=[public(m, False) for m in MATCHES.values() if m.get("demo") and m.get("lab") is None])
        g = re.fullmatch(r"/api/match/(\w+)(/replay)?", path)
        if not g:
            raise Err(404, "no such path; read /llms.txt")
        if g[2]:
            with LOCK:
                return public(get_match(g[1]))
        login = self.headers.get("X-Login-Id") or q.get("id")
        wait = min(MAX_WAIT, int(q["wait"])) if re.fullmatch(r"\d{1,4}", q.get("wait", "")) else 0
        with LOCK:
            m = get_match(g[1])
            s = seat_of(m, player(login)["login"])
            m[s]["seen"] = time.time()
            idle = lambda: m["status"] == "waiting" or (m["status"] == "live" and m[s]["pending"])
            if wait and idle() and POLLING.get(self.ip(), 0) < PER_IP["polls"] and POLLS.acquire(blocking=False):
                ip = self.ip()
                POLLING[ip] = POLLING.get(ip, 0) + 1
                try:
                    end = time.time() + wait
                    while idle() and (left := end - time.time()) > 0:
                        LOCK.wait(left)
                finally:
                    POLLS.release()
                    POLLING[ip] -= 1
                    if not POLLING[ip]:
                        del POLLING[ip]
                m[s]["seen"] = time.time()
            return mine(m, s)

    def post(self):
        n = self.headers.get("Content-Length", "0")
        if self.headers.get("Transfer-Encoding"):
            raise Err(411, "send Content-Length, not a chunked body")
        if not re.fullmatch(r"[0-9]{1,7}", n) or int(n) > MAX_BODY * (4 if self.path.startswith("/api/simulate") else 1):
            raise Err(413, "body too large")
        try:
            b = json.loads(self.rfile.read(int(n)) or b"{}")
        except (ValueError, RecursionError):
            raise Err(400, "body must be JSON")
        if not isinstance(b, dict):
            raise Err(400, "body must be a JSON object")
        b.setdefault("id", self.headers.get("X-Login-Id"))
        path = urlsplit(self.path).path.rstrip("/")
        if path == "/api/simulate":
            return do_simulate(b, self.ip())
        if path == "/api/lab/try":
            return lab_try(b, self.ip())
        with LOCK:
            if path == "/api/login":
                return do_login(b, self.ip())
            if path == "/api/lab/fight":
                return lab_fight(b, self.ip())
            if g := re.fullmatch(r"/api/lab/(\w+)/cards", path):
                return lab_cards(g[1], b)
            if path == "/api/fight":
                return do_fight(b, self.ip())
            g = re.fullmatch(r"/api/match/(\w+)/(cards|forfeit)", path)
            if g:
                return (do_cards if g[2] == "cards" else do_forfeit)(g[1], b)
        raise Err(404, "no such path; read /llms.txt")


class Server(ThreadingHTTPServer):
    daemon_threads, request_queue_size = True, 128


if __name__ == "__main__":
    load()
    threading.Thread(target=clock, daemon=True).start()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
    print(f"The Big Cheese is on http://127.0.0.1:{port}", flush=True)
    Server(("127.0.0.1", port), H).serve_forever()
