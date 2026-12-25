import random, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
import engine as E, grid as G

M = lambda at, move, out="right", **k: dict(at=at, move=move, out=out, **k)
Q = lambda at, *tests, other="right": {"at": at, "if": [dict(test=t, go=g) for t, g in tests], "else": other}
fight = lambda a, b=(), n=1: E.run_round(G.Board(a), G.Board(b), n)["beats"]
moves = lambda r, n=3: [k["a"]["move"] for k in r[:n]]


class Grid(unittest.TestCase):
    def test_gate_checks_in_order_without_using_a_beat(self):
        board = [Q("A2", ("distance > 9", "right"), ("distance > 3 and my_power >= 0", "up"), other="down"), M("A1", "dash", "up"), M("A3", "jab", "down")]
        r = fight(board)
        self.assertEqual(moves(r, 2), ["dash", "jab"])
        self.assertEqual(r[0]["a"]["path"], [dict(card=None), dict(card=0, exit=1, saw=dict(distance=4, my_power=0)), dict(card=1, exit=None)])

    def test_miss_exit(self):
        board = [M("A2", "sweep", "up", miss="down"), M("A1", "jab"), M("A3", "charge")]
        self.assertEqual(moves(fight(board, [M("A2", "charge")]), 2), ["sweep", "charge"])   # too far away: the sweep misses
        near = [M("A2", "cheese_throw", "up", miss="down"), M("A1", "jab"), M("A3", "charge")]
        self.assertEqual(moves(fight(near, [M("A2", "charge")]), 2), ["cheese_throw", "jab"])

    def test_visits_change_the_plan(self):
        board = [Q("A2", ("visits == 0", "up"), other="down"), M("A1", "charge", "up"), M("A3", "dash", "down")]
        self.assertEqual(moves(fight(board)), ["charge", "dash", "dash"])

    def test_impossible_move_is_passed_through(self):
        r = fight([M("A2", "fly"), M("B2", "fly"), M("C2", "jab")])[1]["a"]
        self.assertEqual((r["move"], r["path"][1]["why"]), ("jab", "already flying"))

    def test_loop_without_a_move_plays_the_start_card(self):
        loop = [Q("A2", ("distance > 0", "right")), Q("B2", ("distance > 0", "left"))]
        self.assertEqual(moves(fight(loop), 1), ["scrap"])
        self.assertEqual([q["card"] for q in fight(loop)[0]["a"]["path"]], [None, 0, 1, None])   # the spark runs back to START
        self.assertEqual(moves(fight([]), 1), ["scrap"])
        self.assertEqual(fight([])[0]["a"]["path"], [dict(card=None)])

    def test_block_works_only_when_it_blocks(self):
        board = [M("A2", "block", "up", miss="down"), M("A1", "jab"), M("A3", "charge")]
        self.assertEqual(moves(fight(board, [M("A2", "cheese_throw")]), 2), ["block", "jab"])
        self.assertEqual(moves(fight(board, [M("A2", "charge")]), 2), ["block", "charge"])

    def test_could_always_names_the_played_card(self):
        R = random.Random(8)
        for _ in range(60):
            b = [[], []]
            for n in range(1, 7):
                b = [x + G.clean_cards(G.improvise(x, n, R), n) for x in b]
                for k in E.run_round(G.Board(b[0]), G.Board(b[1]), n, explain=True)["beats"]:
                    for s in "ab":
                        if k[s]["move"] != "stunned":
                            self.assertIn(k[s]["card"], k[s]["could"])

    def test_new_card_covers_old_one(self):
        old = G.clean_cards([M("A2", "jab")])
        self.assertEqual(moves(fight(old + G.clean_cards([M("A2", "dash")], 2)), 1), ["dash"])

    def test_bad_cards(self):
        many = [M(c, "jab") for c in ("A1", "A2", "A3", "B1", "B2")]
        gates = [Q(c, ("distance > 1", "up")) for c in ("A1", "A2")]
        for bad in ([M("A2", "jab"), M("A2", "kick")], many, gates, [M("E1", "jab")], [M("B4", "jab")], [M("B2", "nuke")], [M("B2", ["jab"])], [M("B2", "jab", "north")],
                    [M("B2", "jab", ["up"])], [M("B2", "jab", miss="x")], [Q("B2", ("hp < 3", "up"))], [Q("B2")], [Q("B2", *[("distance > 1", "up")] * 4)], [dict(at="B2", move="jab")],
                    [dict(M("B2", "jab"), when=[])], [{"at": "B2", "if": "distance > 1", "else": "up"}], [Q("B2", (" and ".join(["distance > 1"] * 5), "up"))], [3], "x", [dict(at=7)]):
            with self.assertRaises(E.BadCard, msg=str(bad)):
                G.clean_cards(bad)
        with self.assertRaises(E.BadCard):
            G.clean_cards(many[:4], 2)
        self.assertEqual((len(G.clean_cards(many[:4])), len(G.clean_cards(many[:3], 2))), (4, 3))

    def test_same_for_both_sides(self):
        R = random.Random(3)
        def board():
            b = []
            for n in range(1, 7):
                b += G.clean_cards(G.improvise(b, n, R), n)
            return G.clean_board(b)
        for _ in range(300):
            a, b = board(), board()
            self.assertEqual(E.run_round(a, b, 6)["hp"], E.run_round(b, a, 6)["hp"][::-1])


if __name__ == "__main__":
    unittest.main()
