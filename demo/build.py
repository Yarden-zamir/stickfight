"""Fights two sample boards with the real engine and writes demo/pipe-boards.html."""
import json, re, sys
from pathlib import Path
HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
import engine as E, grid as G

M = lambda at, move, out="right": dict(at=at, move=move, out=out)
Q = lambda at, test, yes, no: {"at": at, "if": test, "yes": yes, "no": no}
BRIE = [
    [Q("A2", "distance > 3", "up", "right"), M("A1", "kick", "right"), M("B2", "charge", "right")],
    [Q("B1", "my_stamina >= 6", "right", "down"), M("C1", "jump_kick", "down")],
    [Q("C2", "distance <= 2", "down", "right"), M("C3", "fondue", "right")],
    [M("D2", "sweep", "right"), M("E2", "grab", "up")],
    [M("D1", "uppercut", "left"), M("E1", "sidestep", "left")],
    [Q("D3", "my_result == hit", "left", "right"), M("E3", "jab", "left")]]
COLBY = [
    [M("A2", "grab", "right"), Q("B2", "distance > 3", "up", "right"), M("C2", "charge", "right")],
    [M("B1", "fly", "right"), Q("C1", "opp_result == whiff", "down", "left")],
    [Q("D2", "distance <= 2", "down", "right"), M("D3", "dodge", "left")],
    [M("E2", "parry", "up"), M("C3", "kick", "left")],
    [M("D1", "uppercut", "left"), M("B3", "cheese_throw", "left")],
    [Q("E1", "lane_gap > 0", "left", "right"), M("A3", "jump_kick", "up")]]


def grow(rounds):
    out, board = [], []
    for n, tiles in enumerate(rounds, 1):
        board = board + G.clean_tiles(tiles, board, n)
        out.append(board)
    return out


def main():
    a, b = grow(BRIE), grow(COLBY)
    rounds = [dict(E.run_round(G.Board(a[n]), G.Board(b[n]), n + 1), boards=dict(a=a[n], b=b[n])) for n in range(6)]
    poses = re.search(r"^const S = (\{.*?^\})", (HERE.parent / "static/arena.js").read_text(), re.S | re.M)[1]
    data = dict(rounds=rounds, moves={k: dict(cost=v["cost"]) for k, v in E.MOVES.items()})
    html = (HERE / "template.html").read_text().replace("/*DATA*/", json.dumps(data, separators=(",", ":"))).replace("/*POSES*/", poses)
    (HERE / "pipe-boards.html").write_text(html)
    for r in rounds:
        print(r["round"], r["winner"], "KO" if r["ko"] else "", r["hp"], len(r["beats"]), "tiles used", [len({b[s]["card"] for b in r["beats"]} - {None}) for s in "ab"],
              "instinct", sum(b[s]["move"] == "instinct" for b in r["beats"] for s in "ab"), "gates", sum("yes" == p.get("exit") or "no" == p.get("exit") for b in r["beats"] for s in "ab" for p in b[s]["path"]))


if __name__ == "__main__":
    main()
