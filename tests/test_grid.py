import random, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
import engine as E, grid as G

M = lambda at, move, out="right": dict(at=at, move=move, out=out)
Q = lambda at, test, yes, no: {"at": at, "if": test, "yes": yes, "no": no}
fight = lambda a, b=(), n=1: E.run_round(G.Board(a), G.Board(b), n)["beats"]


class Grid(unittest.TestCase):
    def test_gate_routes_without_using_a_beat(self):
        board = [Q("A2", "distance > 3", "up", "down"), M("A1", "dash"), M("A3", "jab")]
        r = fight(board)
        self.assertEqual([k["a"]["move"] for k in r[:2]], ["dash", "jab"])
        self.assertEqual(r[0]["a"]["path"], [dict(tile=None), dict(tile=0, exit="yes"), dict(tile=1, exit=None)])

    def test_follows_pipes_and_returns_to_start(self):
        r = fight([M("A2", "charge"), M("B2", "sidestep", "down")])
        self.assertEqual([k["a"]["move"] for k in r[:3]], ["charge", "sidestep", "charge"])

    def test_unaffordable_move_is_passed_through(self):
        r = fight([M("A2", "fondue"), M("B2", "jab")])[0]["a"]
        self.assertEqual((r["move"], r["path"][1]["why"]), ("jab", "needs 6 stamina, had 4"))

    def test_loop_without_a_move_ends_in_instinct(self):
        self.assertEqual(fight([Q("A2", "distance > 0", "right", "right"), Q("B2", "distance > 0", "left", "left")])[0]["a"]["move"], "instinct")

    def test_tiles_are_locked_and_limited(self):
        old = G.clean_tiles([M("A2", "jab")])
        for bad in ([M("A2", "kick")], [M("B2", "jab")] * 2, [M("B1", "jab"), M("B2", "jab"), M("B3", "jab")], [M("F2", "jab")],
                    [M("B2", "nuke")], [M("B2", "jab", "north")], [Q("B2", "hp < 3", "up", "up")], [dict(at="B2", move="jab")], [3]):
            with self.assertRaises(E.BadCard):
                G.clean_tiles(bad, old, 2)

    def test_same_for_both_sides(self):
        R, tests = random.Random(3), ["distance <= 2", "my_hp < opp_hp", "opp_air == true", "my_result == hit", "my_stamina >= 6"]
        side = lambda: R.choice(list(G.SIDES))
        def board():
            cells = R.sample([c + r for c in "ABCDE" for r in "123" if c + r != "A2"], 12) + ["A2"]
            return G.Board(Q(c, R.choice(tests), side(), side()) if R.random() < .35 else M(c, R.choice(E.CARDS), side()) for c in cells)
        for _ in range(400):
            a, b = board(), board()
            self.assertEqual(E.run_round(a, b, 6)["hp"], E.run_round(b, a, 6)["hp"][::-1])


if __name__ == "__main__":
    unittest.main()
