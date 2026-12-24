import json, os, sys, tempfile, threading, unittest, urllib.request, urllib.error
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
os.environ["CHEESE_DATA"] = tempfile.mkdtemp()
import engine as E, server as S

C = lambda m, *w: dict(move=m, when=list(w))
beat = lambda a, b, n=0: E.run_round(a, b)["beats"][n]


class Engine(unittest.TestCase):
    def test_triangle(self):
        close = [C("dash", "beat == 1")]
        vs = lambda a, b: beat([C(a, "beat == 3")] + close, [C(b, "beat == 3")], 2)
        self.assertEqual(vs("jab", "grab")["b"]["result"], "stuffed")
        self.assertEqual(vs("grab", "block")["a"]["result"], "hit")
        self.assertEqual(vs("kick", "block")["a"]["result"], "blocked")
        self.assertEqual(vs("jab", "parry")["a"]["result"], "parried")
        self.assertTrue(vs("jab", "parry")["a"]["stunned"])
        self.assertEqual(vs("sweep", "parry")["a"]["result"], "hit")
        self.assertEqual(vs("jab", "uppercut")["b"]["result"], "hit")
        self.assertEqual(vs("jump_kick", "uppercut")["b"]["dmg"], 30)
        self.assertEqual(vs("uppercut", "dodge")["a"]["result"], "dodged")

    def test_symmetry_and_bounds(self):
        import random
        random.seed(1)
        rc = lambda: C(random.choice(list(E.MOVES)), *random.sample(S.POOL, random.choice([0, 1, 2])))
        for _ in range(1500):
            a, b = [rc() for _ in range(9)], [rc() for _ in range(9)]
            x, y = E.run_round(a, b), E.run_round(b, a)
            self.assertEqual(x["hp"], y["hp"][::-1])
            for k in x["beats"]:
                self.assertTrue(0 <= k["a"]["x"] < k["b"]["x"] <= E.ARENA)
                self.assertTrue(all(0 <= k[s]["st"] <= 10 and 0 <= k[s]["hp"] <= 100 for s in "ab"))

    def test_no_guard_loop(self):
        r = E.run_round([C("parry"), C("parry"), C("block"), C("dodge")], [C("parry"), C("parry")])
        for x, y in zip(r["beats"], r["beats"][1:]):
            for s in "ab":
                self.assertFalse(all(E.MOVES.get(k[s]["move"], {}).get("kind") == "guard" for k in (x, y)))
        self.assertLess(r["beats"][0]["a"]["st"], E.START_ST)

    def test_crowd_punishes_stalling(self):
        r = E.run_round([], [])["beats"]
        self.assertEqual([k["a"].get("boo", 0) for k in r[:5]], [0, 0, 0, E.BOO, E.BOO])
        self.assertEqual(r[4]["a"]["hp"], E.HP - 2 * E.BOO)
        # A blocked attack still counts as fighting, the blocker is the one who stalls.
        r = E.run_round([C("cheese_throw"), C("cheese_throw"), C("rest")], [C("block"), C("rest")])["beats"]
        self.assertFalse(any("boo" in k["a"] for k in r[:4]))
        self.assertIn("boo", r[3]["b"])
        # The crowd spoils a snack.
        r = beat([C("nibble", "beat == 4")], [], 3)["a"]
        self.assertEqual((r["result"], r["boo"]), ("interrupted", E.BOO))

    def test_no_retreat_into_wall(self):
        r = E.run_round([C("retreat"), C("retreat")], [], explain=True)["beats"]
        self.assertEqual([(k["a"]["move"], k["a"]["x"]) for k in r[:3]], [("retreat", 2), ("retreat", 0), ("idle", 0)])
        self.assertIn("back to the wall", [s["why"] for s in r[2]["a"]["skipped"]])

    def test_bad_cards(self):
        for bad in ([C("nuke")], [C("jab", "hp < 3")], [C("jab", "distance < x")], [C("jab")] * 4, "x", [{"move": ["jab"]}], [C("jab", 5)], [C("jab", "my_last > jab")]):
            with self.assertRaises(E.BadCard):
                E.clean_cards(bad)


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
        self.assertEqual(self.call(f"/api/match/{mid}", login="secret-1")[1]["last_round"], [])
        for n in range(1, 7):
            send = lambda i, mv, **k: self.call(f"/api/match/{mid}/cards", dict(dict(id="secret-" + i, round=n, cards=[C(mv)]), **k))
            self.assertEqual(send("1", "jab", round=n + 1)[0], 409)
            self.assertEqual(send("1", "nuke")[0], 400)
            self.assertEqual(send("1", "jump_kick")[0], 200)
            self.assertEqual(send("1", "jab")[0], 409)
            hidden = json.dumps([self.call(f"/api/match/{mid}", login="secret-2")[1], self.call(f"/api/match/{mid}/replay")[1]])
            self.assertEqual(hidden.count("jump_kick") > 0, n > 1)
            v = send("2", "rest")[1]
            self.assertEqual([k["round"] for k in v["your_deck"]], list(range(n, 0, -1)))
        self.assertEqual((v["status"], v["result"]), ("done", "lost"))
        self.assertEqual(self.call(f"/api/match/{mid}", login="secret-1")[1]["prize"], "THE BIG CHEESE")
        for p in (f"/api/match/{mid}/replay", "/api/matches"):
            self.assertNotIn("secret-", json.dumps(self.call(p)[1]))
        self.assertEqual(self.call(f"/api/match/{mid}", login="nobody")[0], 401)


if __name__ == "__main__":
    unittest.main()
