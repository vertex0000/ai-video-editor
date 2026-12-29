"""The edit plan: what Claude may ask for, and the check that catches mistakes before the editor opens it."""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

WEB = Path(__file__).parent / "web"  # the editor's page, see pyproject.toml
if not WEB.is_dir():  # running from the source folder
    WEB = Path(__file__).parents[2] / "docs"

STYLES = {
    "stack": "one big coloured key word, small words around it", "tall": "the same with a very tall white key word",
    "strike": "the key word is struck through", "steel": "grey metal capitals", "neon": "glowing key words in a running line",
    "duo": "two slanted lines in capitals, white then coloured", "curve": "serif text on a curve", "count": "a number large beside its words",
    "punch": "big capitals, zooms and whooshes", "bigword": "soft captions with small zooms", "clean": "plain, spoken word coloured",
    "bold": "big capitals, spoken word coloured", "minimal": "one white word at a time", "boxed": "on a dark box, for busy pictures",
    "headline": "one huge condensed word with small handwritten words above it, like the title of a film; with behind the huge word stands behind the speaker's head and the rest is written at the chest",
    "note": "one or two white words, and under them a line of handwriting in the accent colour, at the height of the chest; calm and personal, good for a talking head",
    "pill": "dark words on a white pill low in the picture, the spoken word on a coloured pill; goes with the teal and pink themes",
}
FONTS = ["inter", "montserrat", "poppins", "anton", "bebas", "serif", "hand", "exo"]
TRANSITIONS = ["zoom", "whip", "flash", "fade", "slide", "circle", "glitch"]
SOUNDS = {  # the same names as in docs/sounds.js
    "whoosh": "fast movement", "swipe": "something slides in", "drop": "a water drop, for a small point", "pop": "something appears",
    "click": "a tap or a choice", "ding": "right, done, a good idea", "bell": "attention, a reminder", "cash": "money comes in or is spent",
    "sparkle": "magic, something new or beautiful", "shutter": "a photo", "typing": "text being typed", "boom": "a heavy moment, a big number",
    "riser": "tension before a reveal (2 s, so it starts 2 s before it)", "wrong": "a mistake, a no",
}
GRADES = re.findall(r'^  "colour-([\w-]+)": \{ label', (WEB / "grade.js").read_text(encoding="utf-8"), re.M)
MOVES = {"in": "comes slowly closer", "out": "goes slowly back", "close": "stands clearly closer for this moment, like a second camera", "still": "doesn't move"}
MUSIC = {"calm": "soft slow chords", "beat": "a light steady beat"}
THEMES = ["green", "purple", "blue", "light", "teal", "pink"]
PHOTO_TEMPLATES = ["title3d", "paper", "ending"]
TEMPLATES = {  # name: (what it shows, the texts it needs, the texts it can have)
    "title3d": ("huge slanted 3D letters dropping in, 1 or 2 short lines with \\n between, the second one yellow; a number counts up; sub is a small label above", ["text"], ["sub"]),
    "tiles": ("tiles unfolding one by one for days, dates or a countdown; every line is \"small word | number\", text is a short 3D line under them", ["lines"], ["text"]),
    "ticket": ("a cinema ticket with a short text; sub is small above it", ["text"], ["sub"]),
    "paper": ("a quiet page of light paper with a tilted black and white photo and a short line in capitals over its edge; sub is a few handwritten words under it. The photo is a picture from the video itself: \"at\" is the second to take it from, one where the person or the thing is seen well", ["text"], ["sub"]),
    "ending": ("the last thing the viewer sees: a last line (text) and one thing to do (sub, on a button)", ["text"], ["sub"]),
    "kinetic": ("a strong short line in big moving text; \\n between lines, the last one is coloured", ["text"], []),
    "search": ("an AI search bar typing a question that is asked", ["text"], ["sub"]),
    "stat": ("one number counting up; sub says what it is", ["text", "sub"], []),
    "chart": ("numbers compared; values like \"20, 80\", graph \"bars\" or \"line\", text is the title", ["text", "values"], ["graph"]),
    "orbit": ("a middle icon with up to 6 icons around it, for several things named together", ["icon", "icons"], ["text"]),
    "checklist": ("steps or points being ticked off; lines has one per line", ["text", "lines"], []),
    "nodes": ("boxes joined to a middle box (text), for parts of one thing; lines has one box per line", ["text", "lines"], []),
    "price": ("a price (text), what it is for (sub), what is in it (lines)", ["text", "sub", "lines"], []),
    "highlight": ("a short line with a marker swept over its last part; \\n between lines, the last one is marked", ["text"], []),
    "swap": ("an old idea crossed out and replaced: \"old\\nnew\"", ["text"], []),
    "ticker": ("two or three words running over the screen in bands, for energy", ["text"], []),
    "quote": ("a sentence worth remembering, word by word; sub is who said it, only if the video tells", ["text"], ["sub"]),
    "ring": ("a percentage as a ring filling up; sub says what it is", ["text", "sub"], []),
    "steps": ("numbered steps in order; lines has one per line", ["text", "lines"], []),
    "compare": ("two sides against each other; text is \"left title | right title\", every line is \"left | right\", the better side on the right", ["text", "lines"], []),
    "alerts": ("notifications dropping in; every line is \"title | message\", only for things the speaker says come in", ["lines"], ["icon"]),
    "phone": ("a chat on a phone; only for a conversation the speaker retells. text is the other person, a line starting with > is the reply", ["text", "lines"], ["sub"]),
}


@lru_cache(maxsize=1)
def icons() -> list[str]:
    return re.findall(r'^  "([\w-]+)":', (WEB / "icons.js").read_text(encoding="utf-8"), re.M)


SHAPE = {  # what a plan consists of
    "about": '"2 or 3 plain sentences: what the video is about, what is seen, and why you edit it this way. The user reads this; write in the language the user uses with you, else the video\'s."',
    "look": '{"style": one of STYLES, "highlight": "#rrggbb", "textColor": "#rrggbb", "font": one of FONTS, "capX" and "capY": 0.1-0.9 middle of the captions from the left and the top, "capSize": 0.6-1.5, "focus": 0-1 where the main person or thing is from the left (it stays in view when a wide video is shown upright), "maxWords": 1-6, "behind": true puts the big caption word behind the speaker (stack, tall, headline, strike, steel only), "zoom": 1-1.2 zoom on every other caption, "trLen": 0.15-1 transition seconds, "trColor": "#rrggbb", "trSound": one of SOUNDS or "" for silence, heard with every transition, "clean": true takes noise out of the sound, "grade": one of GRADES or "" for the colours of the whole video, "music": one of MUSIC or "" for soft music under the voice}',
    "camera": '[{"words": [0, 12], "move": one of MOVES, "dim": true darkens the background behind the person}]',
    "fixes": '[{"words": [3, 5], "text": "what was really said"}]',
    "key": "[positions of the words that carry the meaning, at most one per caption]",
    "cuts": '[{"start": 4.1, "end": 5.0, "why": "pause"}]',
    "transitions": '[{"at": 12.4, "type": one of TRANSITIONS}]',
    "scenes": '[{"tpl": one of TEMPLATES, "words": [20, 27], "theme": one of THEMES (optional), "color" and "bg": "#rrggbb" (optional), ...its texts}]',
    "big_words": '[{"text": "FREEDOM", "sub": "a few small handwritten words above it (optional)", "words": [30, 33], "behind": true}]',
    "icons": '[{"word": 14, "icon": "banknote", "text": "Money", "x": 0.2, "y": 0.25}]',
    "broll": '[{"search": "counting cash close up", "words": [20, 27]}, {"clip": "clip-1", "words": [31, 36]}]',
    "sounds": '[{"word": 14, "sound": one of SOUNDS, "vol": 0.1-0.8}, {"at": 12.4, "sound": "boom"}]',
}


def _lists() -> list[tuple[set, str]]:
    return [
        ({"look"}, f"STYLES: {'; '.join(f'{k} ({v})' for k, v in STYLES.items())}"),
        ({"look"}, f"FONTS: {', '.join(FONTS)} (leave out to keep the style's own)"),
        ({"look"}, f"GRADES: {', '.join(GRADES)}\nMUSIC: {'; '.join(f'{k} ({v})' for k, v in MUSIC.items())}"),
        ({"camera"}, f"MOVES: {'; '.join(f'{k} ({v})' for k, v in MOVES.items())}"),
        ({"transitions"}, f"TRANSITIONS: {', '.join(TRANSITIONS)}"),
        ({"sounds", "look"}, f"SOUNDS: {'; '.join(f'{k} ({v})' for k, v in SOUNDS.items())}"),
        ({"scenes"}, f"THEMES: {', '.join(THEMES)} (the first three are dark with a glow; teal and pink are a bright Miami pair with sun rays and a beach, made for title3d, tiles and ticket: change between the two from scene to scene. Without a theme each template keeps its own colours. Keep the scenes of one video in one family of colours that suits it)"),
        ({"scenes"}, "TEMPLATES:\n" + "\n".join(f"- {k}: {what}. Needs {', '.join(need)}{'; can have ' + ', '.join(can) if can else ''}" for k, (what, need, can) in TEMPLATES.items())),
        ({"icons", "scenes"}, f"ICONS: {', '.join(icons())}"),
    ]


RULES = [  # (the parts of a plan it is about, or nothing for all of them; the rule)
    (set(), "Read the pictures. Keep captions, icons and big words off faces and off text that is already in the video. x and y are the middle of an icon, scene or big word, 0 to 1 from the left and the top; leave them out of scenes and big words unless something is in the way."),
    ({"look"}, '"clean" takes steady background noise (a fan, traffic, hiss) out of the whole sound, on the user\'s computer. It would take music and wanted atmosphere out too. Set it when the user asks for it, or when the sound between the words is less than 25 dB under the speech and nothing tells you that this is music or belongs there; then say so in "about".'),
    ({"look"}, "One look for the whole video: at most three fonts, and one accent colour for captions, scenes and graphics, best taken from something in the picture (clothes, the product). It has to stand out clearly from what is behind the captions: light colours on dark pictures, dark or strong ones on bright pictures."),
    ({"look"}, '"grade" suits the mood and keeps skin natural: teal-orange or cinema for most talking videos, clean for products and food, moody for serious ones; "" when the colours are already made. "music" only when nobody asked for silence, there is no music in the video, and the video is a reel, an ad or a story; never under something sad unless it is calm.'),
    ({"camera"}, 'A talking head should never stand still for long: give nearly every shot a slow "in" or "out", change between them, and use "close" for the one or two sentences that matter most, for 1.5 to 4 seconds. "still" where something moves by itself or has to be read. "dim" only with a big word behind the person or on the strongest line, at most twice.'),
    ({"fixes", "key"}, 'Captions show the words by themselves; do not write them again. Use "fixes" for misheard words, names, spelling and full stops (a full stop also ends a caption). Keep the speaker\'s language and meaning; Hindi stays Hinglish in Roman letters, with English words in their usual English spelling.'),
    ({"key"}, 'A key word carries the meaning when it stands alone: a thing, a name, a number, a strong verb or feeling. Never a filler or connecting word (just, even, now, my, the, and, really, very; bas, bhi, toh, hai, aur). A caption with nothing but such words gets no key word. Not in every caption: leave some quiet, so that the big ones count.'),
    ({"cuts"}, 'Every sentence has to make sense after the cut: never take out a "not", a name or the end of a thought. Cut in the pause between two sentences.'),
    ({"cuts"}, "Cut long pauses, false starts and repeats. Leave about 0.1 s around words, and never cut into a word you keep. Leave pauses that carry feeling or show something."),
    ({"transitions"}, "Transitions belong where the subject, place or shot changes, not on every cut. Use one or two kinds."),
    ({"icons"}, '"icons": when a word names something that can be pictured (money, time, phone, a place, a feeling) and it can NOT be seen in the video at that moment, show it as that word is said. Never on a face or on the product, and no text that repeats the big word of the caption. Choose by meaning in the sentence, not by the word alone. Leave at least a second between them, and none during a scene.'),
    ({"scenes", "big_words"}, 'The video itself comes first: text goes over it, in the free room. Cover it with a full-screen scene only when the line describes something that has to be seen to be understood and the picture shows nothing useful: never when the director wrote "keep", never in the first second, never on an emotional line. Between two scenes the speaker is seen for at least 2 seconds.'),
    ({"scenes", "big_words"}, 'One idea at a time, and only one thing that moves: first the thing, then its label beside it, a list line by line as it is spoken. Movements are quick and settle once; nothing keeps bouncing, glowing or spinning. No template talk ("Did you know?"), only words from this video.'),
    ({"big_words"}, 'For a number, a name or the one word of a sentence, a big word behind the person is stronger than a scene: "9/10", "MICROMANAGING" with the "sub" "the truth about". One to three words, at most one every 6 seconds.'),
    ({"scenes"}, 'If the speaker says what to do at the end (order, follow, comment, call, visit), or the video sells something, close with one "ending" scene over the last 2 seconds: the last line and that one action in their words. Never make up an address, a link or an offer.'),
    ({"scenes"}, '"scenes" cover the picture, so use them where the speech explains, counts, lists or asks, and not where the picture itself matters. Usually 1 to 5 seconds, together under 40% of the video, never overlapping. "behind": true keeps the speaker in front of a kinetic or title3d scene.'),
    ({"big_words"}, '"big_words" sit behind a person facing the camera, for the few strongest moments. Give them a "color" that stands out from the background there, and a word the caption is not already showing large.'),
    ({"broll"}, '"broll" shows another video over the whole picture while the speech goes on, 1.5 to 4 seconds each, where the words name something that can be filmed and the picture shows only the speaker. "search" finds a free stock clip: 2 to 4 English words for a common thing that can be seen (hands counting cash, busy city street), never a name, a brand, a certain person or an idea. Not in the first 2 seconds, never during a scene, at most one every 6 seconds, together under 30% of the video. No icon or big word at the same time.'),
    ({"broll"}, "A clip has to show exactly what the words say. The same thing is never shown twice, and nothing that the video already shows."),
    ({"sounds"}, "Every sound belongs to a change that is seen at that moment, and starts with it: a whoosh with something that moves in, a pop or a click with something small, a boom with the strongest word. When the video ends without speech, let one soft sound close it."),
    ({"sounds"}, '"sounds" make a moment land: when an icon, scene or big word appears, or when a word or something in the picture calls for one (money: cash, a photo: shutter, a wrong answer: wrong). Choose by meaning. Usually one every 3 to 6 seconds at most, "vol" 0.2-0.4 under speech, never two at once, and none in sad or serious moments. You cannot hear the video, only its words and how loud it is, so do not claim to have listened to it.'),
    (set(), 'Everything on screen must come from this video. Never make up a number, price, result, quote or chat. Every number has to be among the spoken words; if it was said in words, add "said": "fifty percent" with the exact words.'),
    (set(), "Match the energy: calm speech gets few, soft effects; fast speech can take more."),
    (set(), "No speech? Then edit to the pictures: cuts, transitions, a few big words or icons about what is seen."),
]


def shape(keys) -> str:
    return "{\n" + ",\n".join(f'  "{k}": {SHAPE[k]}' for k in keys) + "\n}"


def parts(photos=(), stock: bool = False) -> list[str]:
    """What a plan can have for this user: B-roll only with a key for free clips, or with clips of their own."""
    return [k for k in SHAPE if k != "broll" or stock or any(p.startswith("clip-") for p in photos)]


def details(keys, photos=(), stock: bool = False) -> str:
    """The names and rules that belong to these parts of a plan."""
    keys = set(keys)
    clips, photos = [p for p in photos if p.startswith("clip-")], [p for p in photos if not p.startswith("clip-")]
    text = "\n".join(t for about, t in _lists() if about & keys)
    text += "\n\nWhat makes it good:\n" + "\n".join(f"- {t}" for about, t in RULES if not about or about & keys)
    if photos and "scenes" in keys:
        text += (f"\n- The user gave photos for this video: {', '.join(photos)}. A title3d, paper or ending scene can have one: \"photo\": \"{photos[0]}\". In title3d it stands on the lower edge "
                 "in front of the title, in paper it takes the place of the picture from the video, and an ending can have the logo. Use each where the speech is about what it shows, and do not say it shows something it does not.")
    if "broll" in keys and clips:
        text += f"\n- The user gave clips of their own: {', '.join(clips)}. You were shown one picture of each. Use one in \"broll\" with \"clip\" where the speech is about what it shows; that goes before a stock clip."
    if "broll" in keys and not stock:
        text += "\n- There are no stock clips this time, so use \"clip\" only, never \"search\"."
    return text


TIMES = 'Times are seconds in the original video. Anything with a length can say "words": [first, last] (positions in the transcript) or "start" and "end".'


def guide(photos=(), stock: bool = False) -> str:
    """How to write a plan. Goes to Claude together with the video's words and pictures."""
    return f"""You are the editor of this video. First understand it: who is in it, what they say and mean, what happens in the picture, what the mood is, where it gets interesting. Then make the whole edit as one JSON plan.

{TIMES}

{shape(parts(photos, stock))}

Only "about" and "look" with a "style" are required, but a good edit uses what the video calls for.

{details(parts(photos, stock), photos, stock)}"""


class PlanError(ValueError):
    """Everything wrong with a plan, written so that Claude can put it right."""


def _digits(text: str) -> list[str]:
    return [n.replace(",", "") for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]


def check(plan: dict, words: list[dict], length: float, photos=()) -> dict:
    """The plan with every time worked out in seconds. Raises PlanError with all mistakes at once."""
    wrong: list[str] = []
    if not isinstance(plan, dict):
        raise PlanError("The plan must be a JSON object.")
    spoken = " ".join([w["word"] for w in words] + [str(f.get("text", "")) for f in plan.get("fixes") or [] if isinstance(f, dict)]).lower()
    said_numbers = set(_digits(spoken))

    def num(o: dict, k: str, lo: float, hi: float, where: str):
        v = o.get(k)
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            wrong.append(f"{where}: {k} must be a number")
            return None
        return min(hi, max(lo, v))

    def one_of(v, names, where: str) -> bool:
        if v in names if isinstance(v, str) else False:
            return True
        wrong.append(f"{where}: {v!r} is not one of {', '.join(names) if len(names) < 30 else 'the ICONS listed'}")
        return False

    def position(v, where: str) -> bool:
        if isinstance(v, int) and not isinstance(v, bool) and 0 <= v < len(words):
            return True
        wrong.append(f"{where}: {v!r} is not a word position (0 to {len(words) - 1})")
        return False

    def span(o: dict, where: str) -> tuple[float, float] | None:
        if "words" in o:
            w = o["words"]
            if not (isinstance(w, list) and len(w) == 2 and all(position(p, where) for p in w) and w[0] <= w[1]):
                wrong.append(f"{where}: words must be [first, last]")
                return None
            return words[w[0]]["start"], min(length, words[w[1]]["end"] + 0.15)
        a, b = num(o, "start", 0, length, where), num(o, "end", 0, length, where)
        if a is None or b is None:
            return None
        if b - a < 0.05:
            wrong.append(f"{where}: end must come after start, inside the video ({length:.2f} s)")
            return None
        return a, b

    def color(o: dict, k: str, where: str) -> dict:
        if o.get(k) is None:
            return {}
        if isinstance(o[k], str) and re.fullmatch(r"#[0-9a-fA-F]{6}", o[k]):
            return {k: o[k]}
        wrong.append(f"{where}: {k} must look like #ff8800")
        return {}

    def spoken_numbers(o: dict, texts: list[str], where: str) -> None:
        said = str(o.get("said", "")).lower().strip()
        if said and said in spoken:
            return
        for n in _digits(" ".join(texts)):
            if n not in said_numbers:
                wrong.append(f"{where}: the number {n} is not among the spoken words. Take it out, or if it was said in words add \"said\" with those exact words")

    def items(k: str) -> list[tuple[str, dict]]:
        v = plan.get(k) or []
        if not isinstance(v, list) or not all(isinstance(o, dict) for o in v):
            wrong.append(f"{k} must be a list of objects")
            return []
        return [(f"{k}[{i}]", o) for i, o in enumerate(v)]

    about = plan.get("about")
    if not isinstance(about, str) or not about.strip():
        wrong.append("about: say in 2 or 3 sentences what the video is about")

    given = plan.get("look") if isinstance(plan.get("look"), dict) else {}
    look: dict = {}
    if one_of(given.get("style"), list(STYLES), "look.style"):
        look["style"] = given["style"]
    for k in ("highlight", "textColor", "trColor"):
        look |= color(given, k, "look")
    if given.get("font") is not None and one_of(given["font"], FONTS, "look.font"):
        look["font"] = given["font"]
    for k, lo, hi in (("capX", 0.1, 0.9), ("capY", 0.1, 0.92), ("capSize", 0.6, 1.5), ("zoom", 1, 1.2), ("focus", 0, 1), ("trLen", 0.15, 1), ("maxWords", 1, 6)):
        if given.get(k) is not None and (v := num(given, k, lo, hi, "look")) is not None:
            look[k] = round(v) if k == "maxWords" else v
    if given.get("trSound") is not None and one_of(given["trSound"], ["", *SOUNDS], "look.trSound"):
        look["trSound"] = given["trSound"]
    if (grade := str(given.get("grade") or "").removeprefix("colour-")) in GRADES:
        look["grade"] = grade
    if given.get("music") in MUSIC:
        look["music"] = given["music"]
    if given.get("frontY") is not None and (v := num(given, "frontY", 0.1, 0.92, "look")) is not None:
        look["frontY"] = v
    look["behind"], look["clean"] = given.get("behind") is True, given.get("clean") is True

    fixes, taken = [], set()
    for where, o in items("fixes"):
        if span(o, where) is None or "words" not in o:
            wrong.append(f"{where}: needs words: [first, last]")
            continue
        a, b = o["words"]
        if not isinstance(o.get("text"), str):
            wrong.append(f"{where}: needs text")
        elif taken & set(range(a, b + 1)):
            wrong.append(f"{where}: overlaps another fix")
        else:
            taken |= set(range(a, b + 1))
            fixes.append({"words": [a, b], "text": o["text"]})
    key = plan.get("key") or []
    if not isinstance(key, list):
        wrong.append("key must be a list of word positions")
        key = []
    key = [k for k in key if position(k, "key")]

    cuts = []
    for where, o in items("cuts"):
        if s := span({k: v for k, v in o.items() if k != "words"}, where):
            cuts.append({"start": s[0], "end": s[1]})
    cuts.sort(key=lambda c: c["start"])
    merged: list[dict] = []
    for c in cuts:
        if merged and c["start"] <= merged[-1]["end"]:
            merged[-1]["end"] = max(merged[-1]["end"], c["end"])
        else:
            merged.append(c)
    if sum(c["end"] - c["start"] for c in merged) > length - 0.5:
        wrong.append("cuts: nothing of the video would be left")

    camera: list[dict] = []
    for where, o in items("camera"):
        if s := span(o, where):
            camera.append({"start": s[0], "end": s[1], "move": o["move"] if o.get("move") in MOVES else "still", "dim": o.get("dim") is True})
    camera.sort(key=lambda o: o["start"])
    for a, b in zip(camera, camera[1:]):
        a["end"] = min(a["end"], b["start"])
    camera = [c for c in camera if c["end"] - c["start"] > 0.3]

    transitions = []
    for where, o in items("transitions"):
        at = num(o, "at", 0, length, where)
        if one_of(o.get("type"), TRANSITIONS, where) and at is not None:
            transitions.append({"at": at, "type": o["type"]})

    def extras(o: dict, where: str) -> dict:
        out = color(o, "color", where)
        for k, lo, hi in (("x", 0.05, 0.95), ("y", 0.05, 0.95), ("size", 0.4, 1.5), ("tilt", -1, 1)):
            if o.get(k) is not None and (v := num(o, k, lo, hi, where)) is not None:
                out[k] = v
        return out

    scenes = []
    for where, o in items("scenes"):
        s = span(o, where)
        if not one_of(o.get("tpl"), list(TEMPLATES), f"{where}.tpl"):
            continue
        _, need, can = TEMPLATES[o["tpl"]]
        scene = {"tpl": o["tpl"], **extras(o, where), **color(o, "bg", where), "behind": o.get("behind") is True}
        if o.get("theme") is not None and one_of(o["theme"], THEMES, f"{where}.theme"):
            scene["theme"] = o["theme"]
        if o.get("back") == "plain":
            scene["back"] = "plain"
        if o.get("said"):
            scene["said"] = str(o["said"])
        if o["tpl"] == "paper" and isinstance(o.get("at"), (int, float)) and not isinstance(o["at"], bool):
            scene["at"] = min(length, max(0.0, o["at"]))
        if o.get("photo") is not None:
            if o["tpl"] not in PHOTO_TEMPLATES:
                wrong.append(f"{where}: only {', '.join(PHOTO_TEMPLATES)} can have a photo")
            elif not photos:
                wrong.append(f"{where}: the user gave no photos, take \"photo\" out")
            elif one_of(o["photo"], [p for p in photos if not p.startswith("clip-")], f"{where}.photo"):
                scene["photo"] = o["photo"]
        for k in [*need, *can]:
            v = o.get(k)
            if k in ("lines", "icons") and isinstance(v, str):
                v = v.split("\n" if k == "lines" else ",")
            if v is None or v == [] or v == "":
                if k in need:
                    wrong.append(f"{where}: a {o['tpl']} scene needs {k}")
                else:
                    scene[k] = "bars" if k == "graph" else ""  # not the editor's sample text
            elif k == "icons":
                names = [str(n).strip() for n in v][:6]
                if all([one_of(n, icons(), f"{where}.icons") for n in names]):
                    scene[k] = names
            elif k == "icon":
                if one_of(v, icons(), f"{where}.icon"):
                    scene[k] = v
            elif k == "graph":
                if one_of(v, ["bars", "line"], f"{where}.graph"):
                    scene[k] = v
            elif k == "lines":
                scene[k] = "\n".join(str(n) for n in v)
            elif k == "values":
                scene[k] = ", ".join(_digits(str(v) if not isinstance(v, list) else " ".join(map(str, v))))
                if scene[k].count(",") < 1:
                    wrong.append(f"{where}: values needs at least two numbers")
            else:
                scene[k] = str(v)
        spoken_numbers(o, [str(scene.get(k, "")) for k in ("text", "sub", "lines", "values")], where)
        if s:
            if o["tpl"] == "paper":
                scene.setdefault("at", s[0])
            scenes.append({**scene, "start": s[0], "end": min(length, max(s[1], s[0] + 1.2))})
    scenes.sort(key=lambda o: o["start"])
    for a, b in zip(scenes, scenes[1:]):
        if b["start"] < a["end"] - 0.3:
            wrong.append(f"scenes: the ones at {a['start']:.2f} and {b['start']:.2f} overlap")
        a["end"] = min(a["end"], b["start"])

    broll = []
    for where, o in items("broll"):
        s = span(o, where)
        one: dict = {}
        if o.get("clip") is not None:
            if one_of(o["clip"], [p for p in photos if p.startswith("clip-")], f"{where}.clip"):
                one = {"clip": o["clip"]}
        elif isinstance(o.get("search"), str) and o["search"].strip():
            one = {"search": " ".join(o["search"].split())[:80]}
        else:
            wrong.append(f"{where}: needs search or clip")
        if s and one:
            broll.append({**one, "start": s[0], "end": min(length, s[0] + 6, max(s[1], s[0] + 1.2))})
    broll.sort(key=lambda o: o["start"])
    for a, b in zip(broll, broll[1:]):
        a["end"] = min(a["end"], b["start"])
    # a scene has the screen to itself, and so has a clip against icons
    broll = [b for b in broll if b["end"] - b["start"] > 0.5 and not any(b["start"] < s["end"] and b["end"] > s["start"] for s in scenes)]

    big = []
    for where, o in items("big_words"):
        s = span(o, where)
        if not isinstance(o.get("text"), str) or not o["text"].strip():
            wrong.append(f"{where}: needs text")
            continue
        sub = str(o.get("sub") or "").strip()[:40]
        spoken_numbers(o, [o["text"], sub], where)
        if s:
            big.append({"text": o["text"].strip(), "sub": sub, **({"said": str(o["said"])} if o.get("said") else {}), "start": s[0], "end": min(length, max(s[1], s[0] + 0.6)), "behind": o.get("behind") is not False, **extras(o, where)})

    cards = []
    for where, o in items("icons"):
        ok = one_of(o.get("icon"), icons(), where)
        if "word" in o:
            s = (max(0.0, words[o["word"]]["start"] - 0.1),) * 2 if position(o["word"], where) else None
        else:
            s = span(o, where)
        text = str(o.get("text") or "").strip()
        spoken_numbers(o, [text], where)
        if ok and s:
            place = {k: min(0.9, max(0.1, float(o[k]))) for k in ("x", "y") if isinstance(o.get(k), (int, float))}
            cards.append({"icon": o["icon"], "text": text, "start": s[0], "end": min(length, max(s[1], s[0] + 1.6)), "behind": o.get("behind") is True, **extras(o, where), **place})
    cards.sort(key=lambda o: o["start"])
    for a, b in zip(cards, cards[1:]):
        a["end"] = min(a["end"], max(a["start"] + 0.5, b["start"]))
    # a scene has the screen to itself
    cards = [c for c in cards if not any(c["start"] < s["end"] and c["end"] > s["start"] + 0.2 for s in [*scenes, *broll])]

    sounds = []
    for where, o in items("sounds"):
        ok = one_of(o.get("sound"), list(SOUNDS), f"{where}.sound")
        if "word" in o:
            at = words[o["word"]]["start"] if position(o["word"], where) else None
        else:
            at = num(o, "at", 0, length, where)
        vol = 0.35 if o.get("vol") is None else num(o, "vol", 0.05, 0.8, where)
        if ok and at is not None and vol is not None:
            at = min(at, max(0.0, length - 0.3))
            sounds.append({"sound": o["sound"], "vol": vol, "start": at, "end": min(length, at + 0.3)})  # the editor gives it its full length

    if wrong:
        raise PlanError("The plan needs these corrections:\n- " + "\n- ".join(dict.fromkeys(wrong)))
    return {"about": about.strip(), "look": look, "fixes": fixes, "key": key, "cuts": merged, "transitions": transitions, "camera": camera,
            "scenes": scenes, "big_words": big, "broll": broll, "icons": cards, "sounds": sounds}
