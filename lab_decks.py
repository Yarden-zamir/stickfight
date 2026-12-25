"""Fighters designed by hand for the lab, card by card. One line per round, cards separated by commas.

Move:  A2 jump_kick right/down      played at A2, leaves right, or down when it missed
Gate:  A2 ? distance > 3: up; opp_air == true: right; else down
"""
FIGHTERS = {
    # Built for laps: long snakes through the board, with a second way round for the misses.
    "Comet Carla": dict(color="#ff6a3d", style="laps", taunts=["Try to keep up!", "I run on snacks", "Blink and it's over", "My legs have a mind", "Still warming up", "Last lap!"], rounds="""
        A2 jump_kick right, B2 jab right/up, C2 kick up/down, C1 uppercut left
        B1 grab left/down, C3 sweep right, A1 kick down
        D3 uppercut up, D2 ? opp_air == true: up; distance <= 2: up; else left, D1 jump_kick left
        B3 grab right/up, A3 sweep right, B2 ? distance > 3: up; opp_last == parry: down; else right
        C2 parry up/down, A1 jab right, B1 kick left/right
        A2 ? my_hp < opp_hp and my_stamina >= 6: up; distance > 2: right; else down, B2 jump_kick right/down, C1 fondue left"""),
    "Bastion Bo": dict(color="#4fb0c6", style="laps", taunts=["Come in, it's open", "That's my good side", "I've seen that one", "Patience is a punch", "Mind the step", "Closing time"], rounds="""
        A2 ? distance > 3: up; else right, A1 jump_kick right, B2 parry right/down, B1 kick down
        C2 uppercut right, B3 grab right, C3 sweep up/right
        D2 ? opp_stunned == true: up; opp_air == true: up; else down, D1 uppercut left, D3 kick left
        C1 fondue left, A3 jab right, B1 jump_kick down/left
        C3 parry up/left, A1 sidestep right, B2 ? opp_last in jab,kick,sweep: right; opp_last == parry: down; else up
        C2 kick right/up, D3 grab left, B3 uppercut right"""),
    # Built for big moves: the wind-ups sit behind something that keeps the rival busy.
    "Windup Wanda": dict(color="#c77dff", style="big", taunts=["Wait for it...", "Almost ready!", "Hold still please", "It's worth the wait", "Tick tock", "And... NOW!"], rounds="""
        A2 sweep right/down, B2 uppercut right, D2 kick up, A3 jab right
        D1 jump_kick left, B3 grab right, C3 sweep up
        B1 fondue left, A1 sidestep down, D3 kick left
        D2 ? opp_stunned == true: up; distance <= 2: down; else up, C3 parry left/up, B3 jab left
        A2 ? opp_stunned == true: right; distance > 3: up; else down, A1 jump_kick right, A3 sweep up/right
        D1 grab left, D3 jump_kick left, B3 kick right"""),
    "Breaker Ben": dict(color="#8fd14f", style="big", taunts=["Not on my watch", "Interrupting is an art", "Too slow!", "I don't do waiting", "Oops, was that yours?", "Snap!"], rounds="""
        A2 jump_kick right, B2 jab right, C2 sweep down/up, C3 kick left
        B3 grab left, C1 parry right/down, D1 kick down
        D2 ? opp_air == true: up; else down, D3 jump_kick left, A3 sidestep up
        A1 uppercut right, B2 kick right/up, C2 jab right
        A2 ? opp_stunned == true: up; else right, B3 fondue left, D3 sweep left
        C1 grab left, D1 jab left, A3 kick right"""),
    # Built for one shared board: Lefty enters at A2, Righty at D2, and both lay traps on the other one's road.
    "Lefty Lou": dict(color="#ffb02e", style="shared", taunts=["This side is mine", "Nice card. Thanks!", "Who put that there?", "I moved your stuff", "Sharing is caring", "My house now"], rounds="""
        A2 jump_kick right, A1 kick down, B2 jab right/up, B1 sweep left
        B3 uppercut left, A3 grab up, C2 sidestep up
        D1 parry left, C3 kick left/up, B1 ? distance > 3: left; else down
        D2 fly left, A1 uppercut right, C1 sweep left/down
        A2 ? opp_stunned == true: up; distance <= 2: right; else down, B2 kick right/down, D3 parry left
        D2 jab right, C2 uppercut down, A3 jump_kick right"""),
    "Righty Rae": dict(color="#5aa9ff", style="shared", taunts=["Coming through!", "Wrong way, Lou", "I like your half better", "Detour!", "Mind the paint", "All mine"], rounds="""
        D2 sweep left/up, D1 uppercut down, D3 kick up, C1 jab right
        C2 grab left/up, C3 jump_kick right, D1 kick left
        B2 parry left/up, D3 uppercut up, A3 sidestep right
        A2 fly left, C2 jab up/down, D2 ? opp_stunned == true: up; distance > 3: left; else down
        B1 grab right, C1 kick right/down, B3 sweep right
        A2 jab left, D1 jump_kick left, C3 uppercut right"""),
}


def cards(text):
    out = []
    for part in text.strip().split(","):
        out.append(part) if not out or not _open(out[-1]) else out.__setitem__(-1, out[-1] + "," + part)
    return [_card(p.strip()) for p in out]


def _open(part):
    """A gate goes on until its else: its tests may hold commas."""
    return " ? " in part and "else " not in part


def _card(p):
    at, rest = p.split(" ", 1)
    if rest.startswith("? "):
        ways = [w.strip() for w in rest[2:].split(";")]
        return {"at": at, "if": [dict(test=w.rsplit(":", 1)[0].strip(), go=w.rsplit(":", 1)[1].strip()) for w in ways[:-1]], "else": ways[-1].split()[1]}
    move, way = rest.split()
    out, _, miss = way.partition("/")
    return dict(at=at, move=move, out=out) | (dict(miss=miss) if miss else {})


def rounds(name):
    return [cards(line) for line in FIGHTERS[name]["rounds"].strip().splitlines()]
