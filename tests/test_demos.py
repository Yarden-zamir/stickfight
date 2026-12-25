import json, sys, unittest
from pathlib import Path
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
import grid as G


class Demos(unittest.TestCase):
    """Demos are finished matches between fighters whose boards were designed card by card."""

    def test_every_demo_is_a_complete_match_with_legal_boards_and_no_secrets(self):
        files = sorted((ROOT / "demos").glob("*.json"))
        self.assertGreaterEqual(len(files), 2)
        for p in files:
            with self.subTest(p.name):
                m = json.loads(p.read_text())
                self.assertEqual((m["id"], m["status"], len(m["rounds"]), m["house"]), (p.stem, "done", 6, False))
                self.assertNotIn("ip", m)
                self.assertEqual((m["a"]["login"], m["b"]["login"]), ("", ""))
                for s in "ab":
                    G.clean_board(m[s]["deck"])
                    self.assertGreater(len({c["move"] for c in m[s]["deck"] if "move" in c}), 4)
                for r in m["rounds"]:
                    self.assertTrue(r["beats"] and all(b[s]["hp"] >= 0 for b in r["beats"] for s in "ab"))


if __name__ == "__main__":
    unittest.main()
