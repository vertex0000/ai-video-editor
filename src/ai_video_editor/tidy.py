"""Every agent's work is checked against what was measured in the picture and the sound, and small mistakes are put right here
and at once. Nobody is asked again for them, so this costs no request."""

from __future__ import annotations

import colorsys
import re
from functools import lru_cache

from .plan import WEB
from .room import View

SHORT = set("a an the my now so and but or is are was were to of in on at it we he she me you our its not no yes ok too as by if do did has had can all any one get got let up out off hai ho ka ki ke ko se ye wo jo ek bhi na ji ab hi aur par tab jab".split())
BEHIND = ("stack", "tall", "strike", "steel", "headline")  # styles whose big word can stand behind the person
SPOKEN = ("kinetic", "title3d", "highlight", "stat")  # scenes that are only a few words, so the video can stay in sight under them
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

    # ---------- camera: it moves towards the face ----------
    camera = []
    for c in plan.get("camera", []):
        boxes = view.faces(c["start"], c["end"])
        x, y = ((boxes[0][0] + boxes[0][2]) / 2, (boxes[0][1] + boxes[0][3]) / 2) if boxes else (0.5, 0.45)
        camera.append({**c, "at": [round(min(0.85, max(0.15, x)), 3), round(min(0.8, max(0.15, y)), 3)], "dim": c["dim"] and bool(boxes)})
    plan["camera"] = camera

    def faces(o: dict) -> list[list[float]]:
        shot = next((c for c in camera if _during(c, o)), None)
        zoom = {"close": 1.22, "in": 1.1, "out": 1.1}.get(shot["move"], 1.0) if shot else 1.0
        return view.faces(o["start"], o["end"], zoom, shot["at"] if shot else (0.5, 0.5))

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
    size = look.get("capSize", 1)
    high = (0.13 if look["style"] in BEHIND and not look["behind"] else 0.075) * size  # half the height of the captions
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
    if view.rooms and look["style"] not in ("pill", "boxed"):
        light = view.light([0.15, y - high, 0.85, y + high], 0, length)
        from_style = "highlight" not in look
        color = look.get("highlight") or _style_color(look["style"])
        if color and light is not None and (better := readable(color, light)) != color:
            look["highlight"] = better
            notes.append("caption colour made easier to read" if not from_style else "captions got a colour that can be read here")
    captions = [0.08, look[place] - high, 0.92, look[place] + high]

    # ---------- motion: the video stays in sight ----------
    scenes, big, moved = [], list(plan["big_words"]), 0
    for s in plan["scenes"]:
        covered = sum(max(0.0, min(s["end"], k["end"]) - max(s["start"], k["start"])) for k in keep)
        if covered < 0.4 * (s["end"] - s["start"]) or s["tpl"] == "ending":
            scenes.append(s)
            continue
        moved += 1
        line = " ".join(str(s.get("text", "")).split("\n")[-1:]).strip()
        if s["tpl"] in SPOKEN and 0 < len(line) <= 18 and not any(_during(s, b) for b in big):
            above = s.get("sub") or " ".join(str(s["text"]).split("\n")[:-1])
            big.append({"text": line, "sub": above[:40], "start": s["start"], "end": s["end"], "behind": bool(faces(s))})
    told(moved, "a full-screen scene made way for the video", "{} full-screen scenes made way for the video")
    accent = look.get("highlight") or _style_color(look["style"]) or "#ffffff"
    for s in scenes:  # one family of colours: the captions' colour on dark or on paper
        if not s.get("theme") and not s.get("bg") and s["tpl"] not in ("title3d", "tiles", "ticket"):
            color = s.get("color") or accent
            s["bg"] = "#f3f0ea" if s["tpl"] == "paper" or _lum(color) < 0.25 else "#0d0e12"
            s["color"] = readable(color, _lum(s["bg"]) ** (1 / 2.2), 3)
            s["back"] = "plain"
    plan["scenes"] = scenes

    def spot(o: dict, w: float, h: float, spots) -> tuple[float, float] | None:
        """The first place for something this big where it hides no face and no caption."""
        others = [*faces(o), captions]
        for x, at in spots:
            box = [x - w / 2, at - h / 2, x + w / 2, at + h / 2]
            if box[1] >= top - 0.03 and box[3] <= (low + 0.1) and not any(_hits(box, q, 0.01) for q in others):
                return round(x, 3), round(at, 3)
        return None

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

    # ---------- sound ----------
    if look.get("clean") and seen.get("music"):
        look["clean"] = False
        notes.append("the noise stays, because taking it out would take the music out too")
    if look.get("music") and seen.get("music"):
        look["music"] = ""
    sounds: list[dict] = []
    shown = [o["start"] for k in ("scenes", "big_words", "icons", "broll") for o in plan[k]]
    for s in sorted(plan["sounds"], key=lambda o: o["start"]):
        near = min(shown, key=lambda t: abs(t - s["start"]), default=None)
        if near is not None and abs(near - s["start"]) < 0.4 and s["sound"] != "riser":
            s = {**s, "start": near, "end": min(length, near + 0.3)}  # it lands exactly with what it belongs to
        s = {**s, "vol": min(s["vol"], 0.45)}
        if sounds and s["start"] - sounds[-1]["start"] < (0.7 if sounds[-1]["sound"] != "riser" else 0.3):
            if s["vol"] > sounds[-1]["vol"]:
                sounds[-1] = s
            continue
        sounds.append(s)
    told(len(plan["sounds"]) - len(sounds), "a sound left out, two came at once", "{} sounds left out, they came at once")
    plan["sounds"] = sounds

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
    return plan, notes


@lru_cache(maxsize=None)
def _style_color(style: str) -> str:
    hit = re.search(rf'^  {style}: style\("[^"]*", "\w+", "\w+", "(#\w{{6}})"', (WEB / "core.js").read_text(encoding="utf-8"), re.M)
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
    return {**raw, **{k: v for k, v in own.items() if v or k in raw}}

