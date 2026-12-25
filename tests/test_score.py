import json, random, shutil, subprocess, sys, unittest
from pathlib import Path
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
import engine as E, grid as G

CHECK = """
import { compose } from '%s'
const bad = []; let beats = 0, input = ''; for await (const c of process.stdin) input += c
for (const [n, r] of JSON.parse(input).entries()) r.forEach((b, i) => { beats++; const s = compose(b, r[i - 1], n + ',' + i)
  if (JSON.stringify(s) !== JSON.stringify(compose(b, r[i - 1], n + ',' + i))) bad.push('not repeatable')
  for (const q of 'ab') { const sum = f => s.list.filter(f).reduce((a, c) => a + c.n, 0); if (sum(c => c.by === q) !== b[q].dmg || sum(c => c.by === 'crowd' && c.to === q) !== (b[q].boo || 0)) bad.push([b[q].move, b[q].dmg]) }
  if (s.list.some(c => !(c.t <= s.end))) bad.push('after the end'); if (s.both) { const t = q => s.list.filter(c => c.by === q && c.kind === 'hit').map(c => c.t), o = s.first === 'a' ? 'b' : 'a'; if (Math.min(...t(o)) <= Math.max(...t(s.first))) bad.push('trade overlaps') } })
console.log(JSON.stringify({ beats, bad: bad.slice(0, 5) }))
"""


@unittest.skipUnless(shutil.which("node"), "needs node")
class Score(unittest.TestCase):
    def test_every_contact_adds_up_to_the_damage_of_the_engine(self):
        R, rounds = random.Random(4), []
        for _ in range(30):
            b = [[], []]
            for n in range(1, 7):
                b = [x + G.clean_cards(G.improvise(x, n, R), n) for x in b]
                rounds.append(E.run_round(G.Board(b[0]), G.Board(b[1]), n)["beats"])
        out = subprocess.run(["node", "--input-type=module", "-e", CHECK % (ROOT / "static" / "score.js").as_uri()], input=json.dumps(rounds), capture_output=True, text=True, timeout=30)
        self.assertEqual(out.returncode, 0, out.stderr[-500:])
        got = json.loads(out.stdout)
        self.assertGreater(got["beats"], 1000)
        self.assertEqual(got["bad"], [])


if __name__ == "__main__":
    unittest.main()
