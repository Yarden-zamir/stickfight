import json, shutil, subprocess, unittest
from pathlib import Path
ROOT = Path(__file__).parent.parent

CHECK = """
import { remarks, choose, plain } from '%s'
const n = { a: 'Gouda Vibes', b: 'House Rat' }, moves = ['jab', 'kick', 'jump_kick', 'uppercut', 'sweep', 'grab', 'cheese_throw', 'fondue', 'scrap', 'charge', 'nibble', 'fly', 'dash'], results = ['hit', 'whiff', 'stuffed', 'parry', 'dodged', 'blocked', 'healed', 'interrupted', 'slipped', null]
let seed = 7; const u = () => (seed = seed * 16807 %% 2147483647) / 2147483647, any = l => l[Math.floor(u() * l.length)], long = new Set(), bad = new Set(), all = new Set(); let twice = 0, talks = 0
for (let m = 0; m < 60; m++) { const said = new Set(), heard = new Set(), seen = new Set(), rounds = Array.from({ length: 6 }, () => { const ko = u() < .9; return { ko, winner: any(['a', 'b', ko ? 'a' : null]), beats: Array.from({ length: 6 + Math.floor(u() * 14) }, () => { const f = () => ({ move: any(moves), result: any(results), dmg: any([0, 0, 3, 9, 27, 45]), hp: Math.floor(u() * 100), st: Math.floor(u() * 10), x: Math.floor(u() * 13), power: Math.floor(u() * 9), air: u() < .2, stunned: u() < .1, boo: u() < .05 ? 5 : 0, limit: u() < .05, flank: u() < .1, dive: u() < .1, splat: u() < .1 }); return { a: f(), b: f() } }) } })
  rounds.forEach((r, ri) => { for (let i = -1; i < r.beats.length; i++) { const T = remarks({ rounds, ri, i, n, move: x => x, mood: { a: { level: Math.floor(u() * 4) }, b: { level: 0 } }, scene: ri, passing: any([0, 1, 2, null]) }); for (const t of T) for (const l of t.lines) { all.add(plain(l, n)); if (/undefined|null|[{}]/.test(l) || l.split('|').length > 2 || l.endsWith('|')) bad.add(l); for (const h of l.split('|')) if (h.length > 46) long.add(h) }
    const c = choose(T, u, said, heard, n); if (!c) continue; talks++; if (seen.has(c.id)) twice++; seen.add(c.id); said.add(c.id); said.add('#' + c.key) } }) }
console.log(JSON.stringify({ lines: all.size, talks, twice, bad: [...bad], long: [...long] }))
"""


@unittest.skipUnless(shutil.which("node"), "needs node")
class Chatter(unittest.TestCase):
    def test_no_line_is_said_twice_and_all_of_them_fit_a_bubble(self):
        out = subprocess.run(["node", "--input-type=module", "-e", CHECK % (ROOT / "static" / "chatter.js").as_uri()], capture_output=True, text=True, timeout=40)
        self.assertEqual(out.returncode, 0, out.stderr[-600:])
        got = json.loads(out.stdout)
        self.assertGreater(got["lines"], 600)
        self.assertEqual((got["twice"], got["bad"], got["long"]), (0, [], []))


if __name__ == "__main__":
    unittest.main()
