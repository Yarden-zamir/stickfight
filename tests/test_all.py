import json, os, sys, tempfile, threading, unittest, urllib.request, urllib.error
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
os.environ["CHEESE_DATA"] = tempfile.mkdtemp()
import engine as E, grid as G, server as S

C = lambda m, *w: dict(move=m, when=list(w))
beat = lambda a, b, n=0: E.run_round(a, b)["beats"][n]


class Engine(unittest.TestCase):
    def test_who_beats_whom(self):
        close = [C("dash", "beat == 1"), C("charge", "beat == 2")]
        vs = lambda a, b: beat([C(a, "beat == 3")] + close, [C(b, "beat == 3"), C("charge"), C("nibble", "beat == 2")], 2)
        self.assertEqual(vs("grab", "block")["a"]["result"], "hit")
        self.assertEqual((vs("kick", "block")["a"]["result"], vs("kick", "block")["a"]["dmg"]), ("blocked", 0))
        for move in ("jab", "cheese_throw"):       # whatever it catches, a counter strikes back once, and nothing more
            k = vs(move, "parry")
            self.assertEqual((k["a"]["result"], k["a"]["stunned"], k["b"]["calc"]["base"]), ("parried", False, E.COUNTER))
        self.assertEqual(vs("sweep", "parry")["a"]["result"], "hit")
        self.assertEqual(vs("kick", "dodge")["a"]["result"], "dodged")

    def test_the_faster_blow_lands_first(self):
        close = [C("dash", "beat == 1"), C("charge", "beat == 2")]
        k = beat([C("jab", "beat == 3")] + close, [C("sweep", "beat == 3"), C("charge"), C("nibble", "beat == 2")], 2)
        self.assertEqual((k["a"]["result"], k["b"]["result"], k["b"]["calc"]["by"]["late"]), ("hit", "hit", E.HALF))
        self.assertNotIn("late", k["a"]["calc"]["by"])
        self.assertFalse(k["a"]["stunned"])          # a sweep that comes second knocks nobody down
        import random, grid as G
        R, seen = random.Random(3), 0
        for _ in range(600):                         # and it never comes at all when the first one was a knockout
            r = E.run_round(*(G.Board(G.clean_cards(G.improvise([], 1, R))) for _ in "ab"), 6)
            k = r["beats"][-1]
            for s, o in ("ab", "ba"):
                if k[s]["result"] == "stuffed":
                    seen += 1
                    self.assertEqual((k[s]["dmg"], k[s]["hp"], k[o]["hp"] > 0), (0, 0, True))
        self.assertGreater(seen, 0)

    def test_symmetry_and_bounds(self):
        import random
        random.seed(1)
        rc = lambda: C(random.choice(E.CARDS), *random.sample(G.TESTS, random.choice([0, 1, 2])))
        for _ in range(1500):
            a, b = [rc() for _ in range(9)], [rc() for _ in range(9)]
            x, y = E.run_round(a, b), E.run_round(b, a)
            self.assertEqual(x["hp"], y["hp"][::-1])
            for k in x["beats"]:
                self.assertTrue(0 <= k["a"]["x"] < k["b"]["x"] <= E.ARENA)
                self.assertTrue(all(0 <= k[s]["hp"] <= 100 for s in "ab"))

    def test_a_loop_longer_than_the_rest_stays_fresh(self):
        import grid as G
        ring = lambda ms: [dict(at=a, move=m, out=o, round=1) for m, (a, o) in zip(ms, [("A2", "right"), ("B2", "right"), ("C2", "right"), ("D2", "up"), ("D1", "left"), ("C1", "up")][:len(ms) - 1] + [(["A2", "B2", "C2", "D2", "D1", "C1"][len(ms) - 1], "up" if len(ms) > 4 else "right")])]
        worn = lambda ms: sum(k["a"].get("calc", {}).get("by", {}).get("wear", 1) < 1 for k in E.run_round(G.Board(ring(ms)), G.Board([]), 1)["beats"])
        moves = ["jab", "kick", "uppercut", "cheese_throw", "jump_kick", "sweep"]
        self.assertEqual(worn(moves[:E.FRESH + 1]), 0)
        self.assertGreater(worn(moves[:E.FRESH]), 0)

    def test_a_counter_tires_like_any_attack(self):
        r = E.run_round([C("parry"), C("sidestep")], [C("jab"), C("kick", "beat > 30"), C("jab")])["beats"]
        back = [k["a"]["calc"]["by"].get("wear", 1) for k in r if k["a"]["result"] == "parry"]
        self.assertGreater(len(back), 2)
        self.assertEqual(back[:3], [1, E.HALF, E.TIRED])

    def test_no_guard_loop(self):
        r = E.run_round([C("parry"), C("parry"), C("block"), C("dodge")], [C("parry"), C("parry")])
        for x, y in zip(r["beats"], r["beats"][1:]):
            for s in "ab":
                self.assertFalse(all(E.MOVES.get(k[s]["move"], {}).get("kind") == "guard" for k in (x, y)))

    def test_crowd_punishes_stalling(self):
        r = E.run_round([C("block"), C("charge"), C("charge")], [C("block"), C("charge"), C("charge")])["beats"]
        self.assertEqual([k["a"].get("boo", 0) for k in r[:5]], [0, 0, 0, E.BOO, E.BOO])
        self.assertEqual([(k["a"]["stall"], k["a"]["patience"]) for k in r[:4]], [(1, 3), (2, 3), (3, 3), (4, 3)])
        self.assertEqual(r[4]["a"]["hp"], E.HP - 2 * E.BOO)
        self.assertEqual([E.patience(b) for b in (12, 13, 16, 17)], [3, 1, 1, 0])
        # A blocked attack still counts as fighting, the blocker is the one who stalls.
        r = E.run_round([C("cheese_throw", "beat in 1,3"), C("jab")], [C("block"), C("charge")])["beats"]
        self.assertFalse(any("boo" in k["a"] for k in r[:4]))
        # The crowd spoils a snack.
        r = beat([C("nibble", "beat == 4"), C("charge"), C("dodge")], [C("charge"), C("dodge")], 3)["a"]
        self.assertEqual((r["result"], r["boo"]), ("interrupted", E.BOO))

    def test_cheese_never_knocks_out(self):
        for n in range(1, 7):
            r = E.run_round([C("charge"), C("dodge")], [C("charge"), C("dodge")], n)
            self.assertFalse(r["ko"])
            self.assertGreater(min(k[s]["hp"] for k in r["beats"] for s in "ab"), 0)

    def test_nobody_stands_still(self):
        r = E.run_round([], [])["beats"]
        self.assertEqual({k[s]["move"] for k in r for s in "ab"}, {"scrap"})
        self.assertEqual((r[0]["a"]["result"], r[0]["a"]["dmg"]), ("hit", E.MOVES["scrap"]["dmg"]))
        with self.assertRaises(E.BadCard):
            E.clean_cards([C("scrap")])

    def test_lanes(self):
        side, wait = C("sidestep", "beat == 1"), C("charge", "beat == 1")
        first = lambda mv: beat([side], [C(mv)])
        self.assertEqual(first("cheese_throw")["a"]["result"], "slipped")
        self.assertEqual((first("cheese_throw")["a"]["z"], beat([wait], [side])["b"]["z"]), (1, -1))
        self.assertEqual(first("kick")["b"]["result"], "hit")
        for move in ("jump_kick", "jab", "uppercut", "cheese_throw"):       # a sidestep escapes one beat: the next attack finds the lane
            self.assertEqual(first(move)["b"]["result"], "whiff")
            r = beat([side, wait, C("charge")], [C(move)], 1)
            self.assertEqual(r["a"]["z"], r["b"]["z"])
        r = beat([side, C("dash")], [side, C("dash")], 1)  # Both line up: they meet in the middle.
        self.assertEqual((r["a"]["z"], r["b"]["z"]), (0, 0))

    def test_slip_needs_a_real_threat(self):
        r = beat([C("fly", "beat == 1"), C("sidestep")], [C("charge", "beat == 1"), C("jab")], 1)
        self.assertEqual((r["b"]["result"], r["a"]["result"]), ("whiff", None))

    def test_meltdown_multiplies_and_ends_rounds(self):
        self.assertEqual([E.heat(n) for n in (1, 12, 13, 16, 17, 20)], [1, 1, 1.5, 3, 4, 4])
        r = E.run_round([C("charge"), C("charge")], [C("fly", "beat == 1"), C("sidestep"), C("sidestep"), C("dodge")])
        self.assertLessEqual(len(r["beats"]), E.BEATS + E.OVERTIME)
        self.assertEqual({k["beat"]: k.get("heat") for k in r["beats"] if k["beat"] in (12, 13)}.get(12), None)
        r = E.run_round([C("block"), C("dodge"), C("nibble")], [C("block"), C("dodge"), C("nibble")])
        self.assertFalse(any(k[s].get("boo", 0) > round(E.BOO * E.heat(k["beat"])) for k in r["beats"] for s in "ab"))

    def test_double_knockout_has_a_winner(self):
        import random, grid as G
        R, seen = random.Random(2), 0
        for _ in range(500):
            b = [G.clean_cards(G.improvise([], 1, R)) for _ in "ab"]
            r = E.run_round(G.Board(b[0]), G.Board(b[1]), 6)
            if r["hp"] == [0, 0]:
                seen += 1
                self.assertEqual(r["ko"], r["winner"] is not None)
        self.assertGreater(seen, 0)

    def test_loops_wear_out(self):
        dmg = [k["a"]["dmg"] for k in E.run_round([C("cheese_throw", "beat in 1,3,5"), C("charge")], [C("charge"), C("dash", "distance < 1"), C("charge")])["beats"][:5]]
        self.assertGreater(dmg[0], 0)
        a = [C("jab"), C("sweep"), C("charge")]
        r = E.run_round(a, [C("charge"), C("charge")])["beats"]
        jabs = [k["a"]["dmg"] for k in r if k["a"]["move"] == "jab" and k["a"]["result"] == "hit" and "heat" not in k]
        self.assertGreater(jabs[0], jabs[-1])

    def test_calc_explains_every_point_of_damage(self):
        import math, random, grid as G
        R, seen = random.Random(6), set()
        for _ in range(40):
            b = [[], []]
            for n in range(1, 7):
                b = [x + G.clean_cards(G.improvise(x, n, R), n) for x in b]
                for k in E.run_round(G.Board(b[0]), G.Board(b[1]), n)["beats"]:
                    for e in (k["a"], k["b"]):
                        self.assertEqual("calc" in e, e["dmg"] > 0)
                        if e["dmg"]:
                            c = e["calc"]
                            seen |= {*c["by"], *c} - {"base", "by"}
                            d = c["base"] * math.prod(c["by"].values())
                            self.assertAlmostEqual(max(1, d), e["dmg"], delta=0.6)
        self.assertEqual(seen, {"power", "wear", "late", "heat"})

    def test_nothing_costs_anything_and_wear_is_the_only_brake(self):
        r = E.run_round([C("cheese_throw"), C("cheese_throw")], [C("sidestep", "beat > 9"), C("jab", "beat > 9"), C("charge"), C("charge")])["beats"]
        self.assertEqual([k["a"]["move"] for k in r[:4]], ["cheese_throw"] * 4)
        self.assertEqual([k["a"]["calc"]["by"].get("wear", 1) for k in r[:4]], [1, E.HALF, E.TIRED, E.TIRED])
        self.assertFalse(any("cost" in m for m in E.MOVES.values()) or any("stamina" in f for f in E.FIELDS))

    def test_double_knockout_says_how_far(self):
        import random, grid as G
        R = random.Random(2)
        both = [r for r in (E.run_round(*(G.Board(G.clean_cards(G.improvise([], 1, R))) for _ in "ab"), 6) for _ in range(500)) if r["hp"] == [0, 0]]
        self.assertTrue(both)
        for r in both:
            a, b = r["beyond"]
            self.assertEqual(r["winner"], None if a == b else "a" if a < b else "b")

    def test_scrap_finds_the_lane(self):
        r = E.run_round([C("sidestep", "beat == 1")], [C("block", "beat == 1")])["beats"]
        self.assertEqual(r[1]["a"]["z"], r[1]["b"]["z"])
        self.assertTrue(all(k["a"]["result"] != "whiff" for k in r[1:]))

    def test_one_rule_decides_who_hits_whom(self):
        """An attack lands if it hits a height the target is at and does not guard. Every pair of moves, face to face."""
        from types import SimpleNamespace as At
        for a, m in E.MOVES.items():
            if "hits" not in m:
                continue
            for d, v in E.MOVES.items():
                for flies in (False, True):
                    at = {"high"} if flies or d == "fly" else {"low", "mid"}
                    reach = at & set(m["hits"])
                    open_ = reach if a == "grab" else reach - set(v.get("guards", []))
                    want = "whiff" if not reach else "dodged" if d == "dodge" and a not in ("jab", "sweep") else "hit" if open_ else "parried" if d == "parry" else "blocked"
                    self.assertEqual(E.land(At(x=4, z=0, air=False), At(x=5, z=0, air=flies), a, d)[0], want, (a, d, flies))
        self.assertTrue(all("hits" in m for m in E.MOVES.values() if m["kind"] in E.ATTACK))

    def test_jab_catches_a_dodge_in_reach(self):
        r = beat([C("dash", "beat == 1"), C("jab")], [C("charge", "beat == 1"), C("dodge")], 1)
        self.assertEqual((r["a"]["result"], r["b"]["x"] - r["a"]["x"]), ("hit", 2))

    def test_flying(self):
        up, wait = C("fly", "beat == 1"), C("charge", "beat == 1")
        r = lambda mv: beat([up, C("nibble", "beat == 2")], [wait, C(mv)], 1)
        self.assertEqual([r(m)["b"]["result"] for m in ("jab", "sweep", "kick", "grab", "jump_kick")], ["whiff"] * 5)
        self.assertEqual(r("cheese_throw")["b"]["result"], "hit")
        self.assertFalse(r("cheese_throw")["a"]["air"])
        for move in ("uppercut", "cheese_throw"):       # any attack ends the flight
            d = beat([up, C(move)], [wait, C("charge"), C("charge")], 1)["a"]
            self.assertEqual((d["result"], d["dive"], d["air"]), ("hit", True, False))

    def test_power_scales(self):
        hit = lambda n: E.run_round([C("cheese_throw")], [C("sidestep", "beat > 1"), C("dodge", "beat > 1"), C("grab")], n)["beats"][0]["a"]
        self.assertEqual((hit(1)["dmg"], hit(6)["dmg"], hit(6)["power"]), (E.MOVES["cheese_throw"]["dmg"], round(E.MOVES["cheese_throw"]["dmg"] * (1 + 5 * E.POWER_HIT)), 5))
        r = E.run_round([C("jab"), C("jab"), C("kick")], [C("charge"), C("charge")], 6)["beats"]
        self.assertEqual(sum(bool(k["b"].get("limit")) for k in r), 1)
        self.assertTrue(all(0 <= k[s]["power"] <= 9 for k in r for s in "ab"))

    def test_chains(self):
        combo = [dict(C("sweep", "beat == 1"), then="uppercut", **{"else": "dodge"}), C("charge")]
        r = E.run_round(combo, [C("charge"), C("charge")], explain=True)["beats"]
        self.assertEqual((r[0]["a"]["result"], r[1]["a"]["move"], r[1]["a"]["via"], r[1]["a"]["card"]), ("whiff", "dodge", "else", 0))
        hit = E.run_round([dict(C("cheese_throw"), then="jab")], [C("charge"), C("charge")])["beats"]
        self.assertEqual((hit[0]["a"]["result"], hit[1]["a"]["move"], hit[1]["a"]["via"]), ("hit", "jab", "then"))
        for idle in ("parry", "sidestep"):  # Catching nothing is not a success.
            r = E.run_round([dict(C(idle, "beat == 1"), then="charge", **{"else": "dash"})], [C("charge"), C("fly")])["beats"]
            self.assertEqual((r[1]["a"]["move"], r[1]["a"]["via"]), ("dash", "else"))
        # A chain is one step long: the follow-up does not chain again.
        r = E.run_round([dict(C("charge"), then="charge")], [C("sidestep"), C("charge"), C("charge")])["beats"]
        self.assertEqual([b["a"].get("via") for b in r[:3]], [None, "then", None])

    def test_conditions(self):
        env = dict(distance=3, my_hp=40, opp_hp=60, opp_air=True, my_result="hit", opp_repeats=2)
        for text, want in {"distance <= 2 or opp_air == true": True, "my_hp < opp_hp": True, "my_hp >= opp_hp": False,
                           "my_result in hit,parry": True, "opp_repeats >= 3 or distance == 4": False}.items():
            self.assertEqual(E.holds(E.parse_cond(text), env), want, text)

    def test_bad_cards(self):
        for bad in ([C("nuke")], [C("jab", "hp < 3")], [C("jab", "distance < x")], [C("jab")] * 4, "x", [{"move": ["jab"]}], [C("jab", 5)], [C("jab", "my_last > jab")], [dict(C("jab"), then="nuke")], [C("jab", "distance < 2 or")], [C("jab", "my_result == nice")], [C("jab", "my_hp < opp_air")]):
            with self.assertRaises(E.BadCard):
                E.clean_cards(bad)


class OldRecordings(unittest.TestCase):
    def test_the_old_name_of_the_start_move_is_gone_but_words_stay(self):
        side = lambda: dict(name="Trust instinct", deck=[dict(move="jab", when=["opp_last in charge,instinct"])])
        beat = dict(a=dict(move="instinct", dmg=5, path=[dict(card=0, saw=dict(opp_last="instinct"))]), b=dict(move="jab", dmg=0))
        m = S.renamed(dict(a=side(), b=side(), rounds=[dict(decks=dict(a=side()["deck"], b=[]), beats=[beat])]))
        self.assertNotIn("instinct", json.dumps(m["rounds"]) + json.dumps(m["a"]["deck"]))
        self.assertEqual((m["rounds"][0]["beats"][0]["a"]["move"], m["rounds"][0]["decks"]["a"][0]["when"]), ("scrap", ["opp_last in charge,scrap"]))
        self.assertEqual((m["a"]["name"], m["start"]), ("Trust instinct", dict(dmg=5, stamina=0)))
        self.assertNotIn("start", S.renamed(dict(a=side() | dict(deck=[]), b=None, rounds=[])))


class Api(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = S.Server(("127.0.0.1", 0), S.H)
        cls.url = f"http://127.0.0.1:{cls.srv.server_port}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    def call(self, path, body=None, login=None):
        r = urllib.request.Request(self.url + path, None if body is None else json.dumps(body).encode(), {"X-Login-Id": login} if login else {})
        try:
            with urllib.request.urlopen(r) as f:
                return f.status, json.load(f)
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    def test_leftover_bytes_do_not_become_a_request(self):
        import socket
        with socket.create_connection(("127.0.0.1", self.srv.server_port)) as s:
            inner = b"GET /api/rules HTTP/1.1\r\nHost: x\r\n\r\n"
            s.sendall(b"GET /api/none HTTP/1.1\r\nHost: x\r\nContent-Length: %d\r\n\r\n" % len(inner) + inner)
            s.settimeout(3)
            got = b""
            try:
                while part := s.recv(65536):
                    got += part
            except ConnectionResetError:
                pass
        self.assertEqual(got.count(b"HTTP/1.0 "), 1)
        self.assertNotIn(b"wedges_by_round", got)

    def test_old_match_ends_cleanly(self):
        for i in "ab":
            self.call("/api/login", dict(id="old-seat-" + i, name="Old " + i))
        mid = [self.call("/api/fight", dict(id="old-seat-" + i, room="old"))[1]["match"] for i in "ab"][1]
        S.MATCHES[mid]["a"]["deck"] = [dict(move="retreat", when=[], round=1)]
        S.save_match(S.MATCHES[mid])
        S.load()
        self.assertEqual((S.MATCHES[mid]["status"], S.MATCHES[mid]["winner"]), ("done", None))
        S.MATCHES[mid]["rounds"] = [dict(round=1, winner=None, ko=False, hp=[1, 1], beats=[], decks={})]
        code, v = self.call(f"/api/match/{mid}", login="old-seat-a")  # its players still learn how it ended
        self.assertEqual((code, v["status"], v["reason"], v["round_result"]), (200, "done", "the rules changed during this match", None))

    def test_worked_counts_moves_without_a_blow(self):
        import grid as G
        M = lambda at, move, out: dict(at=at, move=move, out=out, round=1)
        a, b = [M("A2", "charge", "right"), M("B2", "block", "left")], [M("A2", "charge", "right"), M("B2", "dash", "left")]
        r = E.run_round(G.Board(a), G.Board(b))
        k = S.card_report(dict(r, decks=dict(a=a, b=b)), "a")[0]
        hurt = sum(bool(x["b"]["dmg"] or x["a"].get("boo")) for x in r["beats"] if x["a"]["move"] == "charge")
        self.assertEqual((k["move"], k["worked"]), ("charge", k["played"] - hurt))
        self.assertGreater(k["worked"], 0)

    def test_older_matches_keep_their_rules(self):
        old, new = self.call("/api/rules/1")[1], self.call("/api/rules")[1]
        self.assertEqual((old["moves"]["uppercut"]["dmg"], old["wall_splat"]), (20, 5))
        self.assertNotIn("wall_splat", new)
        self.assertEqual(S.public(S.new_match(dict(login="", name="x", color="#ffffff")))["rules"], E.VERSION)
        self.assertEqual(self.call("/api/rules/2")[1]["moves"]["parry"]["cost"], 2)

    def test_shared_prompt(self):
        with urllib.request.urlopen(self.url + "/prompt.txt") as f:
            text = f.read().decode()
        self.assertIn(self.url + "/llms.txt", text)
        self.assertNotIn("{{", text)
        self.assertLess(len((Path(S.HERE) / "static" / "prompt.txt").read_text()), 600)  # the rules live in llms.txt, not here
        # The README shows the same prompt, with the public address.
        self.assertIn(S.prompt("stickfight.yarden-zamir.com").strip(), (Path(S.HERE) / "README.md").read_text())

    def test_color_can_change_between_matches(self):
        login = dict(id="painter-secret", name="Painter")
        first = self.call("/api/login", login | dict(color="#ff4d6d"))[1]
        self.assertEqual(first["color"], S.visible("#ff4d6d"))
        self.assertEqual(self.call("/api/login", login)[1]["color"], first["color"])              # no color: keep it
        self.assertEqual(self.call("/api/login", login | dict(color="nonsense"))[1]["color"], first["color"])
        again = self.call("/api/login", login | dict(color="#2ee6c5"))[1]
        self.assertEqual((again["color"], again["returning"]), (S.visible("#2ee6c5"), True))
        match = self.call("/api/fight", dict(id="painter-secret", vs="house"))[1]["match"]
        self.assertEqual(S.MATCHES[match]["a"]["color"], again["color"])
        self.call(f"/api/match/{match}/forfeit", dict(id="painter-secret"))

    def test_every_rule_has_a_picture_on_screen(self):
        import re
        js = (S.HERE / "static" / "rules.js").read_text()
        fields = set(re.findall(r"(\w+): \['\w+', '(?:me|foe|)', '", js))
        self.assertEqual(fields, set(E.FIELDS) | set(json.loads((S.HERE / "rules_2.json").read_text())["fields"]))  # older boards still ask about stamina
        names = js[js.index("NAMES = {"):js.index("KIND = {")]
        for move in E.MOVES:
            self.assertRegex(names, rf"\b{move}: '")
        kinds = js[js.index("KIND = {"):js.index("export const title")]
        for move in E.CARDS:
            self.assertRegex(kinds, rf"\b{move}: '")

    def test_limits_and_color(self):
        S.LOGINS.clear()
        codes = [self.call("/api/login", dict(id=f"flood-{i}", name=f"Flood {i}", color="#000000"))[0] for i in range(61)]
        self.assertEqual((codes[59], codes[60]), (200, 429))
        self.assertEqual(S.PLAYERS["flood-0"]["color"], S.visible("#000000"))
        self.assertNotEqual(S.visible("#000000"), "#000000")
        rooms = [self.call("/api/fight", dict(id=f"flood-{i}", room=f"flood{i}"))[0] for i in range(21)]
        self.assertEqual((rooms[19], rooms[20]), (200, 429))
        for i in range(20):
            self.call(f"/api/match/{self.call('/api/fight', dict(id=f'flood-{i}', room=f'flood{i}'))[1]['match']}/forfeit", dict(id=f"flood-{i}"))
        S.LOGINS.clear()

    def test_full_match(self):
        for i in "12":
            self.assertEqual(self.call("/api/login", dict(id="secret-" + i, name="P " + i))[0], 200)
        mid = self.call("/api/fight", dict(id="secret-1", room="r"))[1]["match"]
        self.assertEqual(self.call("/api/fight", dict(id="secret-2", room="r"))[1]["match"], mid)
        v = self.call(f"/api/match/{mid}", login="secret-1")[1]
        self.assertEqual((v["last_round"], v["round_result"]), ([], None))
        for n in range(1, 7):
            move = lambda mv, at="A2": dict(at=at, move=mv, out="left")
            send = lambda i, mv, **k: self.call(f"/api/match/{mid}/cards", dict(dict(id="secret-" + i, round=n, cards=[move(mv)]), **k))
            self.assertEqual(send("1", "jab", round=n + 1)[0], 409)
            self.assertEqual(send("1", "nuke")[0], 400)
            self.assertEqual(send("1", "jab", cards=[move("jab", c) for c in ("A1", "A2", "A3", "B1", "B2")])[0], 400)
            self.assertEqual(send("1", "jump_kick")[0], 200)
            self.assertEqual(send("1", "jab")[0], 409)
            hidden = json.dumps([self.call(f"/api/match/{mid}", login="secret-2")[1], self.call(f"/api/match/{mid}/replay")[1]])
            self.assertEqual(hidden.count("jump_kick") > 0, n > 1)
            gate = {"at": "A2", "if": [{"test": "distance > 9", "go": "up"}], "else": "right"}
            v = send("2", "charge", cards=[gate, move("charge", "B2")])[1]
            q = v["round_result"]
            self.assertEqual([k["at"] for k in v["your_board"]], ["A2", "B2"])  # new cards cover old ones
            self.assertEqual({k["round"] for k in v["your_board"]}, {n})
            self.assertEqual((q["round"], q["damage_taken"]), (n, sum(k["opponent"]["dmg"] for k in v["last_round"])))
            self.assertEqual((q["your_cards"][0]["exits"], q["opponent_added"][0]["move"]), ({"else": q["your_cards"][0]["passed"]}, "jump_kick"))
            self.assertEqual(v["last_round"][0]["you"]["path"], [dict(at="START"), {"at": "A2", "exit": "else", "saw": {"distance": 4}}, dict(at="B2")])
            self.assertTrue(q["notes"])
            sim = self.call("/api/simulate", dict(my_board=v["your_board"], opponent_board=v["opponent_board"], round=n))[1]
            way = lambda beats: [(k["you"]["move"], k["you"]["path"], k["you"]["hp"], k["opponent"]["hp"]) for k in beats]
            self.assertEqual(way(sim["beats"]), way(v["last_round"]))
        self.assertEqual((v["status"], v["result"]), ("done", "lost"))
        self.assertEqual(self.call(f"/api/match/{mid}", login="secret-1")[1]["prize"], "THE BIG CHEESE")
        for p in (f"/api/match/{mid}/replay", "/api/matches"):
            self.assertNotIn("secret-", json.dumps(self.call(p)[1]))
        self.assertEqual(self.call(f"/api/match/{mid}", login="nobody")[0], 401)

    def test_house_fights_six_rounds_and_reloads(self):
        self.call("/api/login", dict(id="house-guest", name="Guest"))
        mid = self.call("/api/fight", dict(id="house-guest", vs="house"))[1]["match"]
        for n in range(1, 7):
            S.save_match(S.MATCHES[mid])
            S.load()
            self.assertEqual(S.MATCHES[mid]["status"], "live")
            v = self.call(f"/api/match/{mid}/cards", dict(id="house-guest", round=n, cards=[dict(at="A2", move="kick", out="right")] if n == 1 else []))[1]
        self.assertEqual(v["status"], "done")

    def test_batch_simulation_and_its_limit(self):
        S.SIMS.clear()
        mine = [[dict(at="A2", move=m, out="left")] for m in ("jab", "kick", "charge")]
        one = lambda x, y: {k: v for k, v in self.call("/api/simulate", dict(my_board=x, opponent_board=y, round=3))[1].items() if k != "beats"}
        code, v = self.call("/api/simulate", dict(my_boards=mine, opponent_boards=mine[:2], round=3))
        self.assertEqual((code, v["fights"]), (200, [[one(x, y) for y in mine[:2]] for x in mine]))
        self.assertEqual(self.call("/api/simulate", dict(my_boards=mine, opponent_board=mine[0], round=3))[1]["fights"], [[one(x, mine[0])] for x in mine])
        for bad in (dict(my_boards=mine * 40, opponent_boards=mine), dict(my_boards="x"), dict(my_boards=mine), dict(my_boards=5, opponent_boards=mine), dict(my_boards=mine, opponent_boards=mine, round="1")):
            self.assertEqual(self.call("/api/simulate", bad)[0], 400, bad)
        S.SIMS["127.0.0.1"] = (3, S.time.time())
        code, v = self.call("/api/simulate", dict(my_boards=mine, opponent_boards=mine * 11))
        self.assertEqual((code, v["retry_after"] > 0), (429, True))
        S.SIMS.clear()

    def test_llms_examples_are_valid(self):
        import re, grid as G
        text = (Path(S.HERE) / "static/llms.txt").read_text()
        cards = [json.loads(x) for x in re.findall(r"card:\*\* `(\{.*?\})`\.", text)]
        self.assertEqual(len(cards), 2)
        for c in cards:
            G.clean_cards([c])
        G.clean_cards(json.loads(re.search(r'"cards":(\[.*?\]),"taunt"', text)[1]))


if __name__ == "__main__":
    unittest.main()
