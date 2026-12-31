"""Every agent's work is checked against what was measured in the picture and the sound, and small mistakes are put right here
and at once. Nobody is asked again for them, so this costs no request."""

from __future__ import annotations

import colorsys
import re
from functools import lru_cache

from .plan import CALM, DESIGNS, CAPTION_DESIGNS, LIVELY, WEB, REAL3D
from .room import View

SHORT = set("a an the my now so and but or is are was were to of in on at it we he she me you our its not no yes ok too as by if do did has had can all any one get got let up out off hai ho ka ki ke ko se ye wo jo ek bhi na ji ab hi aur par tab jab".split())
BEHIND = ("stack", "tall", "strike", "steel", "headline")  # styles whose big word can stand behind the person
QUIET = {"boom": "thud", "impact": "thud", "drum": "thud", "whoosh": "swoosh", "swipe": "swoosh", "cash": "chime", "pop": "tick", "glitch": "blip"}  # for the premium feel
SPOKEN = ("kinetic", "title3d", "highlight", "stat", "reveal", "text3d")  # scenes that are only a few words, so the video can stay in sight under them
SAFE = {True: (0.14, 0.72), False: (0.08, 0.86)}  # upright: the app's own buttons and texts lie above and below this


@lru_cache(maxsize=1)
def _small() -> set[str]:
    """The filler words that the editor knows, see core.js."""
    text = (WEB / "core.js").read_text(encoding="utf-8")
    block = text[text.index("SMALL_WORDS = new Set"):]
    return set(" ".join(re.findall(r'"([^"]*)"', block[:block.index(".split")])).split()) | SHORT


def filler(word: str) -> bool:
    bare = re.sub(r"['’]", "", word.lower()).strip(".,!?;:\"“”()।-")
    return not bare or (bare in _small() and not (word.isupper() and len(word) > 1))


def _lum(color: str) -> float:
    r, g, b = (int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    line = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4  # noqa: E731
    return 0.2126 * line(r) + 0.7152 * line(g) + 0.0722 * line(b)


def _contrast(a: float, b: float) -> float:
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def readable(color: str, light: float, least: float = 4.5) -> str:
    """The same colour, as much lighter or darker as it takes to read it on a background this light (0 to 1)."""
    ground = light ** 2.2
    if _contrast(_lum(color), ground) >= least:
        return color
    h, l, s = colorsys.rgb_to_hls(*(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    best = color
    for step in range(1, 21):
        to = l + (1 - l) * step / 20 if ground < 0.18 else l * (1 - step / 20)
        best = "#" + "".join(f"{round(v * 255):02x}" for v in colorsys.hls_to_rgb(h, to, s))
        if _contrast(_lum(best), ground) >= least:
            break
    return best


def _hits(a, b, gap: float = 0.0) -> bool:
    return a[0] < b[2] + gap and a[2] > b[0] - gap and a[1] < b[3] + gap and a[3] > b[1] - gap


def _during(a: dict, b: dict, gap: float = 0.0) -> bool:
    return a["start"] < b["end"] + gap and a["end"] > b["start"] - gap


def calm(camera: list[dict], cuts: list[dict], shots: list[float], length: float) -> list[dict]:
    """One slow move in each shot. Another one begins only where the picture changes anyway, at a cut or a new shot, or where the
    camera stands closer for one strong moment; everything else goes on with the move before it. "over" is the whole of a move."""
    def turn(a: float, b: float) -> bool:
        return any(a - 0.3 <= s <= b + 0.3 for s in shots) or any(c["start"] <= b + 0.3 and c["end"] >= a - 0.3 for c in cuts)

    groups: list[list[dict]] = []
    close = -99.0
    for c in camera:
        c = {**c}
        last = groups[-1] if groups else None
        if c["move"] == "close" and c["start"] - close < 12:
            c["move"] = "in"
        if last is None or c["move"] == "close" or last[0]["move"] == "close" or (last[0]["move"] == "still" and c["move"] == "in") or (turn(last[-1]["end"], c["start"]) and c["start"] - last[0]["start"] >= 4):
            groups.append([c])
        elif c["dim"] == last[-1]["dim"]:
            last[-1]["end"] = c["end"]
        else:
            last[-1]["end"] = c["start"]
            c["move"] = last[0]["move"]
            last.append(c)
        if c["move"] == "close":
            close = c["end"]
    if groups and groups[-1][0]["move"] != "close" and not turn(groups[-1][-1]["end"], length):
        groups[-1][-1]["end"] = length
    for g in groups:
        for c in g:
            c["over"] = [round(g[0]["start"], 3), round(g[-1]["end"], 3)]
    return [c for g in groups for c in g]


def tidy(plan: dict, seen: dict, shots: list[dict] | None = None, whole: bool = True) -> tuple[dict, list[str]]:
    """plan: as check() gives it. shots: the director's, with "keep" where the picture itself matters. whole: the edit is of the
    whole video, not a Short. Returns the plan and what was put right, in short pieces of text."""
    plan = {**plan, "look": dict(plan["look"])}
    look, words, length, notes = plan["look"], seen["words"], seen["length"], []
    wide = View(seen)
    if (middle := wide.focus()) is not None:
        look["focus"] = middle
    view = View(seen, look.get("focus", 0.5))
    top, low = SAFE[view.upright]
    keep = [s for s in shots or [] if s.get("keep") is True and isinstance(s.get("start"), (int, float)) and isinstance(s.get("end"), (int, float))]

    def told(n: int, one: str, many: str) -> None:
        if n:
            notes.append(one if n == 1 else many.format(n))

    soft = look.get("feel") == "premium"
    if soft:  # nothing jumps, bangs or bounces
        harsh = [t for t in plan["transitions"] if t["type"] not in CALM]
        told(len(harsh), "a transition made softer", "{} transitions made softer")
        plan["transitions"] = [t if t["type"] in CALM else {**t, "type": "fade"} for t in plan["transitions"]]
        look["trSound"], look["trLen"] = "", max(0.6, look.get("trLen", 0.7))
        plan["sounds"] = [{**s, "sound": QUIET.get(s["sound"], s["sound"]), "vol": min(s["vol"], 0.5)} for s in plan["sounds"]]
        if own := plan.get("caption"):
            plan["caption"] = {**own, "tilt": 0, "enter": own["enter"] if own.get("enter") in ("fade", "blur", "rise") else "blur", "enterTime": max(0.3, own["enterTime"]) if isinstance(own.get("enterTime"), (int, float)) else 0.35}

    # ---------- whole shots: they carry the picture, the type and the movement by themselves ----------
    beats = plan.get("beats") or []
    if beats:
        if look.get("highlight"):
            look.setdefault("accent", look["highlight"])  # the captions' own colour may change below, to be read on the footage
        full = [s for s in plan["scenes"] if not s.get("over")]
        told(len(plan["scenes"]) - len(full), "a scene over the video made way for the shots", "{} scenes over the video made way for the shots")
        real = [b for b in beats if b["design"] in ("full", "close")]
        icons = [c for c in plan["icons"] if any(b["start"] - 0.05 <= c["start"] < b["end"] - 0.7 for b in real)]
        told(len(plan["icons"]) - len(icons), "an icon left out, the shot says it already", "{} icons left out, the shots say it already")
        plan["icons"] = [{**c, "end": min(c["end"], next(b["end"] for b in real if b["start"] - 0.05 <= c["start"] < b["end"] - 0.7))} for c in icons]
        edges = [e for b in beats for e in (b["start"], b["end"])]
        for i, s in enumerate(full):  # a scene comes and goes with a cut, never in the middle of a shot
            start, end = (min(edges, key=lambda e: abs(e - s[k])) for k in ("start", "end"))
            if end - start >= 1.2 and all(end <= o["start"] + 0.01 or start >= o["end"] - 0.01 for o in full if o is not s):  # and never into another scene
                moved = lambda o, by=s["start"] - start: {**o, **{k: round(max(0, o[k] + by), 3) for k in ("at", "until") if k in o}, **({"clicks": [round(max(0, t + by), 3) for t in o["clicks"]]} if o.get("clicks") else {})}  # noqa: E731
                full[i] = {**s, "start": start, "end": end, **({"items": [{**moved(o), **({"to": [moved(p) for p in o["to"]]} if o.get("to") else {})} for o in s["items"]]} if s["tpl"] == "design" else {}), **({"camera": [moved(c) for c in s["camera"]]} if s["tpl"] == "design" and s.get("camera") else {})}
        plan["scenes"], plan["big_words"], look["zoom"] = full, [], 1
        plan["transitions"] = [t for t in plan["transitions"] if not any(b["start"] - 0.2 < t["at"] < b["end"] + 0.2 for b in beats)]
        if beats[-1]["end"] > length * 0.6:
            plan["camera"] = []

    # ---------- camera: it moves towards the face ----------
    camera, wild = [], plan.get("camera", [])
    if wild:
        look["zoom"] = 1  # the camera moves already
    steady = calm(wild, plan["cuts"], seen.get("shots", []), length)
    if len(steady) < len(wild):
        notes.append("the camera keeps to one slow move in each shot")
    for c in steady:
        boxes = view.faces(*c["over"])
        x, y = ((boxes[0][0] + boxes[0][2]) / 2, (boxes[0][1] + boxes[0][3]) / 2) if boxes else (0.5, 0.45)
        camera.append({**c, "at": [round(min(0.85, max(0.15, x)), 3), round(min(0.8, max(0.15, y)), 3)], "dim": c["dim"] and bool(boxes)})
    plan["camera"] = camera

    def faces(o: dict) -> list[list[float]]:
        shot = next((c for c in camera if _during(c, o)), None)
        zoom = {"close": 1.22, "in": 1.1, "out": 1.1}.get(shot["move"], 1.0) if shot else 1.0
        return view.faces(o["start"], o["end"], zoom, shot["at"] if shot else (0.5, 0.5))

    # ---------- the second opening: a whole phrase from later on, nothing of it cut ----------
    if h := plan.get("hook"):
        if not (h["start"] >= min(6.0, 0.25 * length) and 1.2 <= h["end"] - h["start"] <= 7) or any(min(c["end"], h["end"]) - max(c["start"], h["start"]) > 0.25 for c in plan["cuts"]):
            del plan["hook"]

    # ---------- captions ----------
    text = {i: w["word"] for i, w in enumerate(words)}
    for f in plan["fixes"]:
        now = f["text"].split()
        for n, i in enumerate(range(f["words"][0], f["words"][1] + 1)):
            text[i] = now[n] if n < len(now) else ""
    strong = [k for k in plan["key"] if not filler(text.get(k, ""))]
    told(len(plan["key"]) - len(strong), "a filler word stays small", "{} filler words stay small")
    plan["key"] = strong

    gone = lambda t: any(c["start"] <= t <= c["end"] for c in plan["cuts"])  # noqa: E731
    boxes = [q for r in view.rooms if not gone(r["t"]) for q in faces({"start": r["t"], "end": r["t"]})]
    if look["behind"] and (look["style"] not in BEHIND or (view.rooms and not boxes)):
        look["behind"] = False
    size, own = look.get("capSize", 1), plan.get("caption")
    high = _tall(own, view.upright) if own else 0.09 if look["style"] in CAPTION_DESIGNS else (0.13 if look["style"] in BEHIND and not look["behind"] else 0.075) * size  # half the height of the captions
    place = "frontY" if look["behind"] else "capY"
    y = look.get("capY", 0.88 if look["style"] == "pill" and not view.upright else 0.72) if place == "capY" else 0.66
    least, most = (0.2, low + 0.03) if view.upright else (0.12, 0.88)
    y = min(most, max(least, y))
    on = lambda at: sum(_hits([0.1, at - high, 0.9, at + high], q) for q in boxes)  # noqa: E731
    if on(y) > len(boxes) * 0.1:
        spots = [round(least + i * 0.02, 2) for i in range(int((most - least) / 0.02) + 1)]
        few = min(map(on, spots))
        if few < on(y):
            y = min((s for s in spots if on(s) <= few + len(boxes) * 0.02), key=lambda s: (s < 0.45, abs(s - y)))
            notes.append("captions moved off the face")
    look[place] = look["capY"] = round(y, 3)
    if view.rooms and not (own.get("box") if own else look["style"] in ("pill", "boxed", "glass", "highlighter", "tag")):  # with a ground of their own
        light = view.light([0.15, y - high, 0.85, y + high], 0, length)
        from_style = "highlight" not in look
        color = look.get("highlight") or (((own.get("key") or {}).get("color") or own["text"].get("color")) if own else _style_color(look["style"]))
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", str(color or "")):
            color = ""
        if color and light is not None and (better := readable(color, light)) != color:
            look["highlight"] = better
            notes.append("caption colour made easier to read" if not from_style else "captions got a colour that can be read here")
    captions = [0.08, 0.6, 0.92, 0.86] if beats else [0.08, look[place] - high, 0.92, look[place] + high]

    # ---------- 3D: rare, and out of one hand ----------
    solid, most3d = [s for s in plan["scenes"] if s["tpl"] in REAL3D], 0 if length < 8 else 1 if length < 20 else 2 if length < 40 else 3
    if solid:
        few = []
        for s in solid:
            if len(few) < most3d and (not few or s["start"] - few[-1]["end"] >= 4):
                few.append(s)
        told(len(solid) - len(few), "a 3D scene left out, 3D stays rare", "{} 3D scenes left out, 3D stays rare")
        plan["scenes"] = [{**s, "material": few[0]["material"]} if s["tpl"] in REAL3D else s for s in plan["scenes"] if s["tpl"] not in REAL3D or any(s is o for o in few)]

    # ---------- motion: the video stays in sight ----------
    scenes, big, moved = [], list(plan["big_words"]), 0
    for s in plan["scenes"]:
        covered = sum(max(0.0, min(s["end"], k["end"]) - max(s["start"], k["start"])) for k in keep)
        if s["tpl"] == "design" and covered >= 0.4 * (s["end"] - s["start"]):
            s = {**s, "over": True}  # the video stays in sight under it
            covered = 0
        if covered < 0.4 * (s["end"] - s["start"]) or s["tpl"] in ("ending", "product", "card3d", "device3d"):
            scenes.append(s)
            continue
        moved += 1
        line = " ".join(str(s.get("text", "")).split("\n")[-1:]).strip()
        if s["tpl"] in SPOKEN and 0 < len(line) <= 18 and not any(_during(s, b) for b in big):
            above = s.get("sub") or " ".join(str(s["text"]).split("\n")[:-1])
            big.append({"text": line, "sub": above[:40], "start": s["start"], "end": s["end"], "behind": bool(faces(s))})
    told(moved, "a full-screen scene made way for the video", "{} full-screen scenes made way for the video")
    bright = soft and (view.light([0.05, 0.05, 0.95, 0.95], 0, length) or 0) > 0.5  # the ground goes with the pictures around it
    accent = look.get("highlight") or _style_color(look["style"]) or "#ffffff"
    for s in scenes:  # one family of colours: the captions' colour on dark or on paper
        if not s.get("theme") and not s.get("bg") and s["tpl"] not in ("title3d", "tiles", "ticket"):
            color = s.get("color") or accent
            s["bg"] = ("#f5f5f7" if bright else "#000000") if soft else "#f3f0ea" if s["tpl"] == "paper" or _lum(color) < 0.25 else "#0d0e12"
            s["color"] = readable(color, _lum(s["bg"]) ** (1 / 2.2), 3)
            s["back"] = "plain"
        if s["tpl"] == "design" and look.get("font"):  # the director chose the letters; one video, one hand
            s["items"] = [{"font": look["font"], **o} if o["type"] == "text" else o for o in s["items"]]
    plan["scenes"] = scenes

    def spot(o: dict, w: float, h: float, spots, clear: tuple = (True, False)) -> tuple[float, float] | None:
        """The first place for something this big where it hides no face, no caption and no product. A product may be
        touched if there is no other place, a face never. clear: whether to keep off it, in the order to try."""
        spots, others = list(spots), [*faces(o), *([captions] if words else [])]
        things = view.things(o["start"], o["end"])
        for more in (things if k else [] for k in clear):
            for x, at in spots:
                box = [x - w / 2, at - h / 2, x + w / 2, at + h / 2]
                if box[1] >= top - 0.03 and box[3] <= (low + 0.1) and not any(_hits(box, q, 0.01) for q in [*others, *more]):
                    return round(x, 3), round(at, 3)
        return None

    placed, moved, out = [], 0, 0
    for s in scenes:
        if s.get("over") and view.rooms:
            x0, y0, x1, y1 = extent(s["items"], view.upright)
            here = (s.get("x", 0.5), s.get("y", 0.5))
            now = s.get("size", 1)
            for clear, size in ((c, k) for c in (True, False) for k in (now, now * 0.85, max(min(now, 0.7), now * 0.7))):  # rather smaller than over a product
                w, h = (x1 - x0) * size, (y1 - y0) * size
                off = ((x0 + x1) / 2 * size, (y0 + y1) / 2 * size)
                rows = [top - 0.029 + h / 2 + i * 0.03 for i in range(31)]
                at = spot(s, min(w, 0.98), h, [(here[0] + off[0], here[1] + off[1]), *((x, y) for y in sorted(rows, key=lambda v: abs(v - here[1] - off[1])) for x in ((0.5,) if w > 0.8 else (0.5, w / 2 + 0.04, 0.96 - w / 2)))], (clear,))
                if at:
                    break
            if not at:
                if s["start"] >= 1 and s["end"] - s["start"] <= 6 and not any(_during(s, k) for k in keep):
                    placed.append({**s, "over": False, "x": 0.5, "y": 0.5, "size": 1})  # it gets the screen to itself
                else:
                    out += 1
                continue
            new = (round(at[0] - off[0], 3), round(at[1] - off[1], 3))
            if size != now or max(abs(new[0] - here[0]), abs(new[1] - here[1])) > 0.01:
                moved += 1
                s = {**s, "x": new[0], "y": new[1], "size": round(size, 3)}
        elif s["tpl"] == "design" and not s.get("over"):
            x0, y0, x1, y1 = extent(s["items"], view.upright)
            if (reach := max(-x0, x1, -y0, y1)) > 0.48:  # it reaches over the edge of the screen
                s = {**s, "size": round(0.48 / reach, 3)}
        placed.append(s)
    told(moved, "a scene moved to free room", "{} scenes moved to free room")
    told(out, "a scene left out, there was no room beside the face", "{} scenes left out, there was no room beside the face")
    plan["scenes"] = scenes = placed

    kept, moved = [], 0
    for b in sorted(big, key=lambda o: o["start"]):
        if any(_during(b, s) for s in scenes) or (kept and b["start"] < kept[-1]["end"]):
            continue  # one thing at a time
        if b["behind"] and view.rooms and not faces(b):
            b["behind"] = False
        if not b["behind"] and view.rooms:
            h = min(0.24, (0.9 if view.upright else 1.6) / max(3, len(b["text"])) * (0.9 if view.upright else 1.0))
            now = (0.5, b.get("y", 0.3))
            at = spot(b, 0.9, h, [now, *((0.5, top + h / 2 + i * 0.04) for i in range(16))])
            if at is None:
                if faces(b):
                    b["behind"] = True  # there is no room, but behind the person there always is
                    b.pop("y", None)
            else:
                moved += at != (0.5, round(now[1], 3)) and "y" in b
                b["y"] = at[1]
        kept.append(b)
    told(moved, "a big word moved off the face", "{} big words moved off the face")
    plan["big_words"] = kept

    # ---------- pictures ----------
    rolls, searched, before = [], set(), len(plan["broll"])
    for b in plan["broll"]:
        name = b.get("search", "").lower()
        if any(_during(b, k, -0.3) for k in keep) or any(_during(b, w) for w in kept) or (name and name in searched) or (whole and b["start"] < 1):
            continue
        searched.add(name)
        rolls.append(b)
    told(before - len(rolls), "a clip left out where the video shows it better", "{} clips left out where the video shows it better")
    plan["broll"] = rolls
    cards, moved, out = [], 0, 0
    width = 0.27 if view.upright else 0.27 * 9 / 16
    for c in plan["icons"]:
        if cards and cards[-1]["end"] + 0.3 > c["start"] >= cards[-1]["start"] + 1.3:
            cards[-1] = {**cards[-1], "end": round(c["start"] - 0.3, 3)}  # the one before goes a little sooner
        if any(_during(c, o) for o in [*kept, *rolls]) or (cards and c["start"] < cards[-1]["end"] + 0.3):
            out += 1
            continue
        if view.rooms:
            w = width * c.get("size", 1)
            h = w * (9 / 16 if view.upright else 16 / 9)
            now = (c.get("x", 0.2), c.get("y", 0.22))
            across, down = (0.2, 0.8, 0.5), [top + h / 2 + i * 0.05 for i in range(12)]
            at = spot(c, w, h, [now, *((x, at) for at in down for x in sorted(across, key=lambda v: abs(v - now[0])))])
            if at is None:
                out += 1
                continue
            moved += at != (round(now[0], 3), round(now[1], 3))
            c = {**c, "x": at[0], "y": at[1], "behind": False}
        said = {text[i].lower().strip(".,!?") for i, w in enumerate(words) if i in plan["key"] and w["start"] < c["end"] and w["end"] > c["start"]}
        if c["text"].lower() in said:
            c = {**c, "text": ""}  # the caption says it already
        cards.append(c)
    told(moved, "an icon moved to free room", "{} icons moved to free room")
    told(out, "an icon left out, there was no room for it", "{} icons left out, there was no room for them")
    plan["icons"] = cards

    for i, c in enumerate(plan["icons"]):  # one thing moves at a time: first the shot comes in, then the icon
        on = next((b for b in beats if -0.1 < c["start"] - b["start"] < 0.6), None)
        if on and c["end"] - on["start"] >= 1.7:
            plan["icons"][i] = {**c, "start": round(on["start"] + 0.7, 3)}

    # ---------- sound ----------
    if look.get("clean") and seen.get("music"):
        look["clean"] = False
        notes.append("the noise stays, because taking it out would take the music out too")
    if look.get("music") and seen.get("music"):
        look["music"] = ""
    inside = hits(plan["scenes"])  # what happens inside a designed scene is heard, exactly then
    plan["sounds"] = [s for s in plan["sounds"] if not any(s["sound"] == name and abs(s["start"] - t) < 0.02 for t, name, _ in inside)]  # from last time
    sounds: list[dict] = []
    shown = [o["start"] for k in ("scenes", "big_words", "icons", "broll", "beats") for o in plan.get(k, [])]
    for s in sorted(plan["sounds"], key=lambda o: o["start"]):
        near = min(shown, key=lambda t: abs(t - s["start"]), default=None)
        if near is not None and abs(near - s["start"]) < 0.4 and s["sound"] != "riser":
            s = {**s, "start": near, "end": min(length, near + 0.3)}  # it lands exactly with what it belongs to
        s = {**s, "vol": min(0.6, max(s["vol"], 0.35))}  # to be heard under a voice as loud as in reels
        if sounds and s["start"] - sounds[-1]["start"] < (0.7 if sounds[-1]["sound"] != "riser" else 0.3):
            if s["vol"] > sounds[-1]["vol"]:
                sounds[-1] = s
            continue
        sounds.append(s)
    told(len(plan["sounds"]) - len(sounds), "a sound left out, two came at once", "{} sounds left out, they came at once")
    kit, last = plan.pop("kit", {}), -9.0
    for t, one in sorted(((o["start"], kit[k]) for k in ("scenes", "big_words", "icons", "broll") if k in kit for o in plan[k]), key=lambda p: p[0]):
        if t - last >= 1.2 and all(abs(t - s["start"]) >= 0.7 for s in sounds):  # what appears gets its sound, exactly then
            sounds.append({**one, "vol": 0.4, "start": t, "end": min(length, t + 0.3)})
            last = t
    for b in beats:  # a new ground is heard as it comes in, a huge word as it lands
        hard = b["design"] in ("poster", "paper", "split", "duo", "frame")
        loud = b["design"] in ("behind", "far", "number", "stack", "end", "poster") and b.get("bigAt")
        for on, t, k, other in ((hard, b["start"], "scenes", "swoosh"), (loud, b["bigAt"][0] if loud else 0, "big_words", "thud")):
            if on and 0.05 < t < length - 0.1 and all(abs(t - s["start"]) >= 0.8 for s in sounds):
                sounds.append({**(kit.get(k) or {"sound": other}), "vol": 0.4, "start": round(t, 3), "end": min(length, t + 0.3)})
    for t, name, vol in inside:
        if t < length - 0.1 and all(abs(t - s["start"]) >= 0.4 for s in sounds):
            sounds.append({"sound": name, "vol": vol, "start": round(t, 3), "end": min(length, t + 0.3)})
    for a, z, pace, _ in paces(shots):  # a slow part stays quiet: one effect, the strongest
        if pace == "slow" and len(inner := [s for s in sounds if a <= s["start"] < z]) > 1:
            best = max(inner, key=lambda s: s["vol"])
            sounds = [s for s in sounds if s is best or s not in inner]
    if is_calm(plan):  # an effect now and then, on what matters most
        few: list[dict] = []
        for s in sorted(sounds, key=lambda s: -s["vol"]):
            if all(abs(s["start"] - o["start"]) >= 4 for o in few):
                few.append({**s, "vol": min(s["vol"], 0.35)})
        sounds = few
    plan["sounds"] = sorted(sounds, key=lambda s: s["start"])

    if soft:
        for k in ("scenes", "big_words", "icons"):
            plan[k] = [{**o, "soft": True} for o in plan[k]]

    # ---------- the end ----------
    if whole and words:
        last, busy = words[-1]["end"], [o["end"] for k in ("scenes", "big_words", "icons", "broll") for o in plan[k]]
        ending = next((s for s in scenes if s["tpl"] == "ending"), None)
        stop = min(length, max([last + 0.8, *busy]))
        if length - stop > 0.7 and not seen.get("music") and not any(t > last - 0.2 for t in seen.get("shots", [])) and not ending:
            plan["cuts"] = [*(c for c in plan["cuts"] if c["start"] < stop - 0.05), {"start": stop, "end": length}]
            notes.append("the silent end is cut off")
        if ending and any(c["end"] > ending["start"] for c in plan["cuts"]):  # it needs its time on screen
            plan["cuts"] = [{**c, "end": min(c["end"], ending["start"])} for c in plan["cuts"] if c["start"] < ending["start"] - 0.05]

    # ---------- slow motion: it ends where the picture changes, at a cut or with the video, or the jump back to real time would show ----------
    if plan.get("slow"):
        edges, kept = [*(t for t in seen.get("shots") or []), *(c["start"] for c in plan["cuts"]), length], []
        for o in sorted(plan["slow"], key=lambda o: o["start"]):
            cut = next((c["start"] for c in plan["cuts"] if o["start"] < c["start"] < o["end"] <= c["end"] + 0.05), None)  # its end is cut away, like a silent end: then it ends there
            end = cut or min(edges, key=lambda t: abs(t - o["end"]))
            start = max([o["start"], *(t for t in edges if o["start"] - 0.05 < t < end - 0.5)])  # inside one picture
            if (cut or abs(end - o["end"]) <= 1.2) and 0.9 <= end - start <= 6 and len(kept) < 3 and (not kept or start - kept[-1]["end"] > 3) and (is_calm(plan) or not view.faces(start, end)):
                kept.append({**o, "start": round(start, 3), "end": round(end, 3)})
        told(len(plan["slow"]) - len(kept), "a slow motion left out, it would have jumped or the lips would not fit", "{} slow motions left out, they would have jumped or the lips would not fit")
        plan["slow"] = kept
    return plan, notes


CUT_OUT, REAL, SPICE = ("stack", "behind", "far", "poster"), ("full", "close", "chest", "frame", "round", "split"), ("poster", "paper", "duo")


ACCENTS = ("frame", "split", "duo", "paper", "number")


def is_calm(plan: dict) -> bool:
    """A video that shows a thing: few long shots, one headline at a time, nothing that takes the eye off the thing."""
    beats = plan.get("beats") or []
    return len(beats) > 1 and sum(1 for b in beats if b.get("show")) >= 0.4 * len(beats) and plan["look"].get("feel") != "free"


def on_thing(face: list[float], show: list[float]) -> list[float]:
    """Where a face stands when the camera is on the thing, as rect() in shots.js."""
    k = 1.28
    x, y = (min(0.0, max(1 - k, middle - v * k)) for middle, v in ((0.5, show[0]), (0.56, show[1])))
    return [x + face[0] * k, y + face[1] * k, x + face[2] * k, y + face[3] * k]


def paces(shots: list[dict] | None) -> list[tuple[float, float, str, bool]]:
    """(start, end, pace, hero) of the director's shots. After nine fast seconds the eye gets a rest, and there is one hero moment, a slow one."""
    good = sorted((s for s in shots or [] if all(isinstance(s.get(k), (int, float)) for k in ("start", "end"))), key=lambda s: s["start"])
    hero = next((s for s in good if s.get("hero") is True), None)
    out, fast = [], 0.0
    for s in good:
        pace = "slow" if s is hero else s.get("pace") if s.get("pace") in ("slow", "fast") else "normal"
        if pace == "fast" and fast >= 9:
            pace = "slow"
        fast = fast + s["end"] - s["start"] if pace == "fast" else 0.0
        out.append((s["start"], s["end"], pace, s is hero))
    return out


def place_beats(plan: dict, seen: dict, shots: list[dict] | None = None) -> dict:
    """The shots as one chain without holes: when each begins and ends, and where the face is. What an editor would not do is put
    right here: a hole, a thought that is much too long, the same design twice in a row, a cut-out where nobody is seen."""
    words, length = seen["words"], seen["length"]
    beats = sorted((dict(b) for b in plan.get("beats") or []), key=lambda b: b["words"][0])
    if not beats:
        return {**plan, "beats": []}
    if calm := is_calm(plan):  # short pauses stay: they are the breath of such a video, and every cut is one more jump
        plan = {**plan, "cuts": [c for c in plan["cuts"] if c["end"] - c["start"] >= 0.8 or any(c["start"] < (w["start"] + w["end"]) / 2 < c["end"] for w in words)]}
    gone = lambda i: any(c["start"] < (words[i]["start"] + words[i]["end"]) / 2 < c["end"] for c in plan["cuts"])  # noqa: E731
    own: list[dict] = []
    at = 0
    for b in beats:  # every word once
        a, z = max(b["words"][0], at), b["words"][1]
        if a > at:
            own.append({"words": [at, a - 1], "design": "full", "side": "right", "big": None})
        if z >= a:
            own.append({**b, "words": [a, z], "big": b["big"] if b["big"] and b["big"][0] >= a else None})
            at = z + 1
    if at < len(words):
        own.append({"words": [at, len(words) - 1], "design": "full", "side": "right", "big": None})
    parts: list[dict] = []
    for b in own:  # what the cuts took out doesn't count, and nothing gets too long to read
        kept = [i for i in range(b["words"][0], b["words"][1] + 1) if not gone(i)]
        while kept:
            n = len(kept)
            if n > (20 if calm else 10):
                stops = [k + 1 for k in range(3, 9) if words[kept[k]]["word"][-1:] in ".,!?;:।"]
                n = stops[-1] if stops else min(8, n - 3)
            now, kept = kept[:n], kept[n:]
            big = b["big"] if b["big"] and now[0] <= b["big"][0] and b["big"][1] <= now[-1] and not gone(b["big"][0]) else None
            design = b["design"] if big or not b["big"] and not (parts and parts[-1].get("from") == id(b)) else "full"
            parts.append({**b, "words": [now[0], now[-1]], "big": big, "design": design, "from": id(b)})
    chain: list[dict] = []
    for b in parts:  # a flash of a moment goes with the one before
        first, last = words[b["words"][0]], words[b["words"][1]]
        if chain and last["end"] - first["start"] < 0.38 and b["words"][1] - chain[-1]["words"][0] < 10:
            chain[-1]["words"][1] = b["words"][1]
            chain[-1]["big"] = chain[-1]["big"] or b["big"]
            continue
        begin = max(0.0, first["start"] - 0.06)
        if chain:  # a very short word before it stays with its own shot
            begin = min(first["start"], max(begin, words[chain[-1]["words"][1]]["start"] + 0.06))
        said = words[chain[-1]["words"][1]]["end"] if chain else 0.0
        if turn := [c["end"] for c in plan["cuts"] if c["start"] > said - 0.1 and c["end"] <= first["start"] + 0.05]:
            begin = turn[-1]  # with the cut before it, so that the last shot doesn't flash up again
        chain.append({**b, "words": list(b["words"]), "start": begin})
    if not chain:
        return {**plan, "beats": []}
    lively = not calm and plan["look"].get("set") in LIVELY
    parts_of = [(a, z, "normal" if lively else pace, hero) for a, z, pace, hero in paces(shots)]  # a creator's reel never slows down
    slow = lambda b: calm or any(a <= b["start"] + 0.1 < z and pace == "slow" for a, z, pace, _ in parts_of)  # noqa: E731
    if calm or any(p[2] == "slow" for p in parts_of):  # too short to look at: it goes with its neighbour
        n = 0
        while n < len(chain) and len(chain) > 2:
            b, ends = chain[n], chain[n + 1]["start"] if n + 1 < len(chain) else words[chain[n]["words"][1]]["end"]
            if not slow(b) or ends - b["start"] >= (2.4 if calm else 1.8) or b["design"] == "end" or (not calm and b["words"][1] - b["words"][0] > 12):
                n += 1
                continue
            whole = lambda k: words[chain[k]["words"][1]]["word"][-1:] in ".!?।"  # noqa: E731 - does a sentence end with this shot?
            ways = [k for k in (n, n - 1) if k >= 0 and k + 1 < len(chain) and (k != n or chain[k + 1]["design"] != "end")]
            same = [k for k in ways if not whole(k) and chain[k + 1]["words"][1] - chain[k]["words"][0] < 13]
            if not calm and not same and ends - b["start"] >= 0.9:  # two sentences in one shot read as one that makes no sense
                n += 1
                continue
            first = next(iter(same or ways), -1)
            if first < 0:
                break
            one, two = chain[first], chain[first + 1]
            main = max((one, two), key=lambda o: (o["big"] is not None, o["words"][1] - o["words"][0]))
            fly = one.get("flying") or two.get("flying")
            chain[first:first + 2] = [{**main, **({"flying": fly} if fly else {}), "words": [one["words"][0], two["words"][1]], "start": one["start"]}]
            n = max(0, first)
    if chain[0]["start"] < 1.5:
        chain[0]["start"] = 0.0
    for b, after in zip(chain, [*chain[1:], None]):
        said = words[b["words"][1]]["end"]
        b["end"] = after["start"] if after and after["start"] - said < 2.5 else min(length, said + (0.9 if length - said > 1.6 else 1.6))

    turns = [t for t in seen.get("shots") or [] if not any(c["start"] < t < c["end"] for c in plan["cuts"])]
    for b, after in zip(chain, chain[1:]):  # the shot changes with the footage, so that the old picture doesn't flash up in the new shot
        begins, spoken = words[after["words"][0]]["start"], words[b["words"][1]]["start"]
        near = [t for t in turns if -0.45 < t - after["start"] < 0.3 and t > spoken + 0.15 and t - b["start"] > 0.38 and after["end"] - t > 0.38]
        if near:
            joined = abs(b["end"] - after["start"]) < 0.01
            after["start"] = min(near, key=lambda t: abs(t - after["start"]))
            b["end"] = after["start"] if joined else min(b["end"], after["start"])
            if after["start"] > begins:  # its first word is heard over the old picture, but written in the new one
                after["lead"] = b["tail"] = round(after["start"] - begins + 0.02, 3)

    view, keep = View(seen, plan["look"].get("focus", 0.5)), [s for s in shots or [] if s.get("keep") is True and isinstance(s.get("start"), (int, float)) and isinstance(s.get("end"), (int, float))]
    all_faces = view.faces(0, length)
    middle = lambda boxes: [round(sorted(q[i] for q in boxes)[len(boxes) // 2], 3) for i in range(4)]  # noqa: E731
    last_design, last_accent, last_flight = "", -99.0, -99.0
    for n, b in enumerate(chain):
        boxes = [q for r in view.near(b["start"], b["end"]) for q in view.faces(r["t"], r["t"])[:1]]
        b["face"] = middle(boxes) if boxes else middle(all_faces) if all_faces and not b.get("show") else None
        design, alone = b["design"], bool(boxes)
        if b.get("show") and design in (*CUT_OUT, "number"):  # nothing but the person would be left
            design = "split" if b["big"] else "full"
        if design in CUT_OUT and view.rooms and not alone:
            design = "split" if b["big"] else "full"
        if design in ("close", "chest", "round") and not alone:
            design = "full"
        if design in ("chest", "round") and b.get("show"):
            design = "full"
        if design not in REAL and not (b.get("show") and design in ("paper", "duo")) and sum(max(0.0, min(b["end"], k["end"]) - max(b["start"], k["start"])) for k in keep) > 0.5 * (b["end"] - b["start"]):
            design = "full"
        if design == "chest" and not b["big"]:
            design = "close"
        if design in ("behind", "far", "number", "poster") and not b["big"]:
            design = "stack" if alone else "full"
        if design == "end" and n < len(chain) - 1:
            design = "number" if b["big"] else "full"
        new_picture = any(b["start"] - 0.3 < t < b["start"] + 0.3 for t in turns)
        if design == last_design and not (design == "full" and b.get("show") and new_picture) and not (design == "chest" and lively) or (design in SPICE and last_design in SPICE):
            design = ("close" if last_design == "full" else "full") if alone and not b.get("show") else "frame" if last_design == "full" else "full"
        if calm:
            design = b["design"]
            inside = any(b["start"] + 0.6 < t < b["end"] - 0.6 for t in turns)
            plain = "product" if b.get("show") and not inside else "full"
            if design in (*CUT_OUT, "chest", "round") or design == "number" or (design == "close" and (b.get("show") or not alone)) or (design == "product" and plain == "full") or (design == "end" and n < len(chain) - 1):
                design = plain
            if design in ACCENTS and (b["start"] - last_accent < 12 or not b["big"]):
                design = plain
            last_accent = b["end"] if design in ACCENTS else last_accent
            b["calm"], b["fresh"] = True, any(abs(t - b["start"]) < 0.08 for t in turns)
        elif design == "product" and not b.get("show"):
            design = "full"
        b["design"] = last_design = design
        b.pop("top", None)
        b.pop("pace", None)
        if lively and design in ("full", "close", "chest"):  # the user can change it in the shot
            b["pace"] = 1.8
        if fly := b.pop("flying", None):  # what is in the air belongs to one word, and never stands before a thing that is shown
            if not calm and not b.get("show") and design in (*CUT_OUT, "full", "close", "chest") and b["words"][0] <= fly["word"] <= b["words"][1] and not gone(fly["word"]) and b["start"] - last_flight >= 8:
                b["flying"], last_flight = {**fly, "t": round(max(b["start"], words[fly["word"]]["start"] - 0.1), 3)}, b["start"]
        if design == "product":
            boxes = [on_thing(q, b["show"]) for q in boxes]
        hides = lambda y0, y1: sum(max(0.0, min(q[3], y1) - max(q[1], y0)) for q in boxes) + (1.0 if b.get("show") and y0 - 0.05 < b["show"][1] < y1 + 0.05 else 0.0) * 0.1 * max(1, len(boxes))  # noqa: E731,B023
        if calm:  # always in the same place, unless a face is there
            if view.upright and hides(0.08, 0.24) <= hides(0.7, 0.86):
                b["top"] = True
        elif design in ("full", "product") and view.upright and hides(0.1, 0.32) < hides(0.6, 0.86):
            b["top"] = True  # the words go above
        b.pop("from", None)
        b["start"], b["end"] = round(b["start"], 3), round(b["end"], 3)
        b["marks"] = [{**m, "t": round(words[m["word"]]["start"], 3)} for m in b.get("marks") or [] if design == "full" and b["words"][0] <= m["word"] <= b["words"][1] and not gone(m["word"]) and not any(b["start"] + 0.1 < t < b["end"] - 0.1 for t in turns)]
        if not b["marks"]:
            del b["marks"]
        if b["big"]:
            b["bigAt"] = [words[b["big"][0]]["start"], words[b["big"][1]]["end"]]
        else:
            b.pop("bigAt", None)
    for a, z, _, hero in parts_of:
        if hero and (own := max(chain, key=lambda b: min(z, b["end"]) - max(a, b["start"]))) and min(z, own["end"]) > max(a, own["start"]):  # noqa: B023
            for b in chain:
                b.pop("hero", None)
            own["hero"] = True
    for b in chain:  # the 3D camera belongs to the thought it was made for
        b.pop("cam3d", None)
        over = lambda c: min(b["end"], c["end"]) - max(b["start"], c["start"])  # noqa: E731,B023
        best = max(plan.get("cam3d") or [], key=over, default=None)
        turned = any(b["start"] + 0.4 < t < b["end"] - 0.4 for t in turns)  # another picture in the middle: what is in front changes
        if best and not turned and b["end"] - b["start"] >= 1.2 and over(best) > 0.5 * (b["end"] - b["start"]) and b["design"] in ("full", "product", "close"):
            b["cam3d"] = best["move"]
    return {**plan, "beats": chain, "broll": under_beats(plan.get("broll") or [], chain)}


def under_beats(rolls: list[dict], chain: list[dict]) -> list[dict]:
    """A clip lies under whole shots: one that began in the middle of a sentence's shot would tear its words apart. It never
    reaches the first shot by this, grows by little, and leaves alone a shot that shows a thing of the video."""
    out: list[dict] = []
    for r in rolls:
        both = lambda b: min(b["end"], r["end"]) - max(b["start"], r["start"])  # noqa: E731,B023
        under = [b for b in chain if not b.get("show") and both(b) > 0.5 * min(b["end"] - b["start"], r["end"] - r["start"]) and (b["start"] >= 1 or r["start"] < 1)]
        while len(under) > 1 and under[-1]["end"] - under[0]["start"] > 6.5:
            under.remove(min((under[0], under[-1]), key=both))
        if under and under[-1]["end"] - under[0]["start"] <= max(6.5, r["end"] - r["start"] + 1):
            r = {**r, "start": under[0]["start"], "end": under[-1]["end"]}
        if out and r["start"] < out[-1]["end"]:
            r = {**r, "start": out[-1]["end"]}
        if r["end"] - r["start"] > 0.6:
            out.append(r)
    return out


def extent(items: list[dict], upright: bool) -> tuple[float, float, float, float]:
    """How far a designed scene reaches from its middle in all its states: left, top, right, bottom, as parts of the picture."""
    box = [9.0, 9.0, -9.0, -9.0]
    for o in items:
        if o["type"] == "cursor":
            continue
        states, now = [dict(o)], dict(o)
        for step in o.get("to", []):
            now = {**now, **step}
            states.append(now)
        for q in states:
            x, y, k = q.get("x", 0), q.get("y", 0), q.get("scale", 1)
            if o["type"] == "text":
                lines, size = o["text"].split("\n"), q.get("size", 0.1)
                w, h = min(q.get("w", 0.9), max(map(len, lines)) * size * 0.56), size * 1.15 * len(lines)
                x += {"left": w / 2, "right": -w / 2}.get(o.get("align"), 0)
            elif o["type"] in ("box", "bar", "image"):
                w, h = q.get("w", 0.3), q.get("h", 0.03 if o["type"] == "bar" else 0.3)
            elif o["type"] == "line":
                x, y, w, h = (x + q.get("x2", 0)) / 2, (y + q.get("y2", 0)) / 2, abs(q.get("x2", 0) - x), abs(q.get("y2", 0) - y)
            else:
                w = h = q.get("size", 0.2)
            box = [min(box[0], x - w * k / 2), min(box[1], y - h * k / 2), max(box[2], x + w * k / 2), max(box[3], y + h * k / 2)]
    a, b = (1, 9 / 16) if upright else (9 / 16, 1)
    if box[0] > box[2]:
        return 0.0, 0.0, 0.0, 0.0
    return box[0] * a, box[1] * b, box[2] * a, box[3] * b


def hits(scenes: list[dict]) -> list[tuple[float, str, float]]:
    """The moments in designed scenes that ask for a sound: (time, sound, volume), at least 0.45 s apart."""
    out: list[tuple[float, str, float]] = []
    for s in scenes:
        if s["tpl"] != "design":
            continue
        found = [(0.0, 0, "swoosh", 0.4)]
        for o in s["items"]:
            found += [(t, 0, "click", 0.55) for t in o.get("clicks", [])]
            if o["at"] > 0.2 and o["type"] in ("picture", "icon", "circle", "ring"):
                found.append((o["at"], 1, "chime" if o.get("icon") in ("check", "circle-check") else "plop", 0.4))
            elif o["at"] > 0.2 and o["type"] in ("box", "path", "bar", "text"):
                found.append((o["at"], 3 if o["type"] == "text" else 2, "tick", 0.4))
            found += [(p["at"], 2, "swoosh", 0.32) for p in o.get("to", []) if o["type"] == "box" and p["at"] > 0.2]
        mine: list[tuple[float, str, float]] = []
        for t, _, name, vol in sorted(found, key=lambda f: f[1]):  # clicks first, then pictures, then the rest
            if len(mine) < 9 and all(abs(t - m[0]) >= 0.45 for m in mine):
                mine.append((t, name, vol))
        out += [(s["start"] + t, name, vol) for t, name, vol in sorted(mine)]
    return out


def settle(plan: dict) -> dict:
    """The times inside designed scenes as they are once the cuts are made. The scene itself is moved by the page."""
    def left(start: float, t: float) -> float:
        return round(t - sum(max(0.0, min(c["end"], start + t) - max(c["start"], start)) for c in plan["cuts"]), 3)

    def turned(o: dict, start: float) -> dict:
        return {**o, **{k: left(start, o[k]) for k in ("at", "until") if k in o}, **({"clicks": [left(start, t) for t in o["clicks"]]} if o.get("clicks") else {}), **({"to": [turned(p, start) for p in o["to"]]} if o.get("to") else {})}

    return {**plan, "scenes": [{**s, "items": [turned(o, s["start"]) for o in s["items"]], **({"camera": [turned(c, s["start"]) for c in s["camera"]]} if s.get("camera") else {})} if s["tpl"] == "design" else s for s in plan["scenes"]]}


def _tall(caption: dict, upright: bool) -> float:
    """About half the height of captions in a style that was made for this video, as a part of the picture's height."""
    size = lambda o, other: o["size"] if isinstance(o, dict) and isinstance(o.get("size"), (int, float)) else other  # noqa: E731
    text = size(caption["text"], 0.08)
    key, n = size(caption.get("key"), text), caption.get("maxWords")
    lines = {"stacked": (n if isinstance(n, int) else 3) * max(text, key * 0.8), "keyline": key + 2 * text}.get(caption.get("arrange"), max(2 * text, key + text * 0.5))
    return min(0.2, max(0.05, lines * 1.1 * (9 / 16 if upright else 1) / 2))


@lru_cache(maxsize=None)
def _style_color(style: str) -> str:
    hit = re.search(rf'^  {style}: style\("[^"]*", "\w+", "\w+", "(#\w{{6}})"', (WEB / "core.js").read_text(encoding="utf-8"), re.M) or re.search(rf'^  {style}: made\("[^"]*", "(#\w{{6}})"', (WEB / "captions.js").read_text(encoding="utf-8"), re.M)
    return hit[1] if hit else ""


def as_raw(plan: dict, raw: dict) -> dict:
    """The plan in the way that Claude writes one, so that the reviewer and later changes start from what is really there."""
    own = {k: v for k, v in plan.items() if v or k in raw}
    own["sounds"] = [{"sound": s["sound"], "vol": s["vol"], "at": s["start"]} for s in plan["sounds"]]
    for k in ("sounds",):
        if not own[k] and k not in raw:
            del own[k]
    own["cuts"] = [dict(c) for c in plan["cuts"]]
    own["scenes"] = [{k: v for k, v in s.items() if v != ""} for s in plan["scenes"]]
    raw = {k: v for k, v in raw.items() if k != "kit"}  # its sounds have their places now
    own.pop("kit", None)
    return {**raw, **{k: v for k, v in own.items() if v or k in raw}}

