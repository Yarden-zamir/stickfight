import itertools, json, os, sys, tempfile, threading, unittest
from pathlib import Path
from urllib import error, request
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
os.environ.setdefault("CHEESE_DATA", tempfile.mkdtemp())
import engine as E, grid as G, lab as L, lab_decks as D, server as S

MIXES = [list(c) for n in range(len(L.ORDER) + 1) for c in itertools.combinations(L.ORDER, n)]


def boards(name, last, rules):
    """The board a designed fighter has in a round, without the cards that these rules do not know."""
    out = []
    for n, cards in enumerate(D.rounds(name)[:last], 1):
        for c in cards:
            try:
                out += [dict(k, round=n) for k in L.clean_cards([c], n, rules)]
            except E.BadCard:
                pass
    return out


class Lab(unittest.TestCase):
    def test_without_rules_it_is_the_real_game(self):
        for n in range(1, 7):
            a, b = boards("Comet Carla", n, []), boards("Bastion Bo", n, [])
            self.assertEqual(L.fight(a, b, n, []), E.run_round(G.Board(a), G.Board(b), n))

    def test_every_mix_of_rules_plays_to_an_end_and_repeats_exactly(self):
        for rules in MIXES:
            with self.subTest("+".join(rules)):
                a, b = boards("Windup Wanda", 4, rules), boards("Breaker Ben", 4, rules)
                r = L.fight(a, b, 4, rules, True)
                self.assertEqual(r, L.fight(a, b, 4, rules, True))
                self.assertTrue(r["beats"] and all(0 <= k[s]["hp"] <= E.HP for k in r["beats"] for s in "ab"))

    def test_a_lap_plays_no_card_twice(self):
        r = L.fight(boards("Comet Carla", 5, ["laps"]), boards("Bastion Bo", 5, ["laps"]), 5, ["laps"], True)
        for s in "ab":
            lap = []
            for k in r["beats"]:
                if k[s]["move"] == "scrap":
                    lap = []
                elif k[s]["move"] != "stunned":
                    self.assertNotIn(k[s]["card"], lap)
                    lap.append(k[s]["card"])

    def test_the_triangle(self):
        def meet(a, b):
            """The first beat in which both play these moves and one of them connects."""
            deck = lambda m: [dict(at="A2", move=m, out="right", round=1), dict(at="B2", move=m, out="left", round=1)]
            return next((k["a"], k["b"]) for k in L.fight(deck(a), deck(b), 1, ["tri"])["beats"] if (k["a"]["move"], k["b"]["move"]) == (a, b) and (k["a"]["dmg"] or k["b"]["dmg"]))
        a, b = meet("kick", "jab")
        self.assertTrue(a["dmg"] and b["dmg"])          # strikes trade
        a, b = meet("jab", "grab")
        self.assertTrue(a["dmg"] and not b["dmg"])      # strike beats grab
        a, b = meet("grab", "parry")
        self.assertTrue(a["dmg"] and not b["dmg"])      # grab beats guard
        a, b = meet("parry", "kick")
        self.assertTrue(a["dmg"] and not b["dmg"])      # guard beats strike
        numbers = L.card_numbers(["tri"])["moves"]
        self.assertIn("beats a grab", numbers["jab"]["text"])
        self.assertIsNone(numbers["jab"]["speed"])

    def test_cards_show_what_the_engine_uses(self):
        self.assertEqual(L.card_numbers(["big"])["moves"]["uppercut"]["dmg"], L.BIG["uppercut"])
        self.assertEqual(L.card_numbers(["bar"])["pay"], "hp")
        self.assertEqual(L.card_numbers([]), dict(pay="stamina", moves={}))

    def test_wide_cards_need_two_cells(self):
        with self.assertRaises(E.BadCard):
            L.clean_cards([dict(at="D1", move="uppercut", out="left")], 1, ["big"])

    def test_demos_are_complete_designed_and_repeatable(self):
        files = sorted((ROOT / "lab_demos").glob("lab*.json"))
        self.assertEqual(len(files), 13)
        facts = json.loads((ROOT / "lab_demos" / "facts.json").read_text())
        for p in files:
            with self.subTest(p.name):
                m = json.loads(p.read_text())
                self.assertEqual((m["id"], m["status"], len(m["rounds"])), (p.stem, "done", 6))
                self.assertIn("+".join(m["lab"]), facts)
                for r in m["rounds"]:
                    n = r["round"]
                    again = L.fight(*[[c for c in m[s]["deck"] if c["round"] <= n] for s in "ab"], n, m["lab"])
                    self.assertEqual((again["winner"], again["hp"], len(again["beats"])), (r["winner"], r["hp"], len(r["beats"])))


class Api(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = S.Server(("127.0.0.1", 0), S.H)
        cls.url = f"http://127.0.0.1:{cls.srv.server_port}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def call(self, path, body=None):
        r = request.Request(self.url + path, None if body is None else json.dumps(body).encode())
        try:
            with request.urlopen(r) as f:
                return f.status, json.load(f)
        except error.HTTPError as e:
            return e.code, json.load(e)

    def test_a_practice_match_from_start_to_end(self):
        code, got = self.call("/api/lab/fight", dict(rules=["laps", "tri"]))
        self.assertEqual(code, 200)
        path, cards = f"/api/lab/{got['match']}/cards", [dict(at="A2", move="kick", out="right"), dict(at="B2", move="jab", out="left")]
        self.assertEqual(self.call(path, dict(key="wrong", round=1, cards=cards))[0], 403)
        self.assertEqual(self.call(path, dict(key=got["key"], round=2, cards=cards))[0], 409)
        self.assertEqual(self.call(path, dict(key=got["key"], round=1, cards=[dict(at="A2", move="block", out="right")]))[0], 400)
        for n in range(1, 7):
            code, m = self.call(path, dict(key=got["key"], round=n, cards=cards))
            self.assertEqual((code, len(m["rounds"])), (200, n))
        self.assertEqual(m["status"], "done")
        self.assertNotIn(got["key"], json.dumps(m))
        self.assertNotIn(got["match"], json.dumps(self.call("/api/matches")[1]))
        self.assertFalse(list((S.DATA / "matches").glob(got["match"] + "*")))

    def test_trying_a_board(self):
        code, r = self.call("/api/lab/try", dict(rules=["ring"], round=1, mine=[dict(at="A2", move="kick", out="right")], theirs=[]))
        self.assertEqual((code, r["result"] in ("won", "lost", "draw")), (200, True))
        self.assertEqual(self.call("/api/lab/try", dict(rules=["nope"], round=1, mine=[], theirs=[]))[0], 400)


if __name__ == "__main__":
    unittest.main()
