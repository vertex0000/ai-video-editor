"""No two edits alike. Before an edit the computer picks its direction out of many, with what was used least lately, and Claude gets it
together with a line about the earlier edits of the same video. This costs no request. What the user asks for always goes first.

Also here: the edit that is only captions, cuts and transitions."""

from __future__ import annotations

import json
import random
import re

from .plan import GRADES, CAPTION_DESIGNS, LIVELY, MATERIALS, SETS
from .speech_model import home

KEPT = 60  # how many edits are remembered
OPENINGS = {
    "picture": "open on the picture alone, big null, and let the first words be heard before the first headline comes",
    "claim": "open with the strongest two or three words of the first sentence, set large at once",
    "close": "open near, on the face or on a detail of the thing, and show the whole only in the second beat",
    "framed": "open with the picture small in its frame, then go to the full picture",
    "wide": "open with the whole place or the whole thing, and come nearer with every beat",
}
RHYTHMS = {
    "even": "even and quiet: beats of much the same length",
    "long-short": "one long beat, then a shorter one, again and again",
    "building": "long beats at the beginning, shorter ones towards the main point, and a long rest at the end",
}
SPICES = {
    "frame": "frame is the one design that comes back in this edit; leave out paper, poster and duo",
    "paper": "paper is the one design that comes back in this edit; leave out poster, duo and frame",
    "split": "split is the one design that comes back in this edit; leave out paper, poster and frame",
    "duo": "duo is the one design that comes back in this edit; leave out paper, poster and split",
    "pure": "no frame, paper, split, duo or poster at all: only the real picture and good type",
}
CUTS = {"fade": "fade", "blur": "blur", "push": "push"}  # the transition of this edit
CHOICES = {"material": MATERIALS, "set": SETS, "caption": CAPTION_DESIGNS, "opening": OPENINGS, "rhythm": RHYTHMS, "spice": SPICES, "transition": CUTS, "grade": {k: k for k in ("clean", "cinema", "golden", "faded") if k in GRADES}}


def _file():
    return home() / "edits-made.json"


def _read() -> list[dict]:
    try:
        made = json.loads(_file().read_text(encoding="utf-8"))
        return [m for m in made if isinstance(m, dict)] if isinstance(made, list) else []
    except (OSError, ValueError):
        return []


def key_of(seen: dict) -> str:
    """The same raw video, also under another name: its length and what is said in it."""
    return f"{seen['length']:.1f}:{' '.join(w['word'] for w in seen['words'][:12])}"


def talks(seen: dict) -> bool:
    """Does somebody speak to the camera, and not slowly? That is known when the faces were looked for."""
    rooms, words = seen.get("rooms") or [], seen["words"]
    return bool(words) and sum(bool(r.get("faces")) for r in rooms) > 0.6 * max(1, len(rooms)) and len(words) / max(1.0, words[-1]["end"] - words[0]["start"]) > 1.8


def pick(seen: dict, rand: random.Random | None = None) -> dict:
    """A direction: one choice of every kind, each among those that this video and the last edits have had least."""
    rand, made, key = rand or random.Random(), _read(), key_of(seen)
    same, last = [m for m in made if m.get("video") == key], made[-4:]
    taste = lambda kind, name: sum({True: -0.5, False: 4}.get(m.get("liked"), 0) for m in made[-30:] if m.get(kind) == name)  # noqa: E731, what the user liked comes again sooner, but never twice in a row
    out, creator = {}, talks(seen)
    for kind, names in CHOICES.items():
        if kind == "set" and not creator:
            names = [n for n in names if n not in LIVELY]
        used = lambda name: 10 * sum(m.get(kind) == name for m in same[-len(names):]) + sum(m.get(kind) == name for m in last) + 5 * (made[-1:] and made[-1].get(kind) == name or 0) + max(-2, taste(kind, name)) - (3 if kind == "set" and name in LIVELY else 0)  # noqa: B023, E731
        least = min(map(used, names))
        out[kind] = rand.choice([n for n in names if used(n) == least])
    out["others"] = rand.sample([s for s in SETS if s != out["set"] and (creator or s not in LIVELY)], 2)
    out["before"] = same[-3:]
    out["liked"], out["disliked"] = ([m for m in made if m.get("liked") is good][-3:] for good in (True, False))
    return out


def judge(edit: str, good: bool) -> None:
    """The user liked an edit or not. Only its direction is kept, on this computer."""
    made = _read()
    for m in made:
        if m.get("edit") == edit:
            m["liked"] = good
    _write(made)


def _write(made: list[dict]) -> None:
    try:
        _file().parent.mkdir(parents=True, exist_ok=True)
        _file().write_text(json.dumps(made[-KEPT:], ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass


def keep(seen: dict, direction: dict, plan: dict, edit: str = "") -> None:
    """Remember what an edit really used. The next one is only less different when this can't be written."""
    look = plan["look"]
    now = {**{k: direction[k] for k in CHOICES}, "set": look.get("set", direction["set"]), "caption": look.get("style", ""), "highlight": look.get("accent") or look.get("highlight", ""), "video": key_of(seen), "edit": edit}
    _write([*_read(), now])


ONLY = r"\b(only|just|sirf|bas|keval|nothing but)\b|सिर्फ़?|केवल|बस"
CAPTIONS = r"captions?|subtitles?|कैप्शन|सबटाइटल"
MORE = r"motion|graphics?|music|sounds?|icons?|emojis?|b-?roll|titles?|scenes?|zooms?|photos?|मोशन|ग्राफिक्स|म्यूज़?िक|साउंड|गाना|आइकन"


def plain(wish: str) -> bool:
    """Does the user want captions, cuts and transitions and nothing else?"""
    for line in wish.splitlines():
        asked = re.sub(rf"\b(no|without|not|bina|except)\b[^.;]*|[^,.;]*\b(nahi|nahin|nhi|mat)\b[^,.;]*", " ", line, flags=re.I)
        if re.search(ONLY, line, re.I) and re.search(CAPTIONS, asked, re.I) and not re.search(MORE, asked, re.I):
            return True
    return False


def brief(direction: dict, only_plain: bool) -> str:
    """The direction as a part of every agent's prompt."""
    d, tell = direction, lambda kind: CHOICES[kind][direction[kind]]
    text: dict = {"why": "The user wants every edit to come out different, also of the same raw video. This is the direction of this one. What the user asks for, a skill or another video goes first; within that, keep to it."}
    if only_plain:
        text["what_the_user_wants"] = "ONLY captions, cuts and transitions. No motion graphics, scenes, shots, big words, icons, clips, sound effects or music: leave those parts empty, with \"music\": \"\" and \"trSound\": \"\". The captions are the design of this video, so they have to be perfect: every word right, one key word per caption that carries its meaning, 2 to 5 words at a time, broken where a speaker would breathe."
        text["captions"] = f"look.style is \"{d['caption']}\" ({tell('caption')}), unless the user names another look. Leave \"caption\" empty then. The highlight is one calm colour taken from the video or the brand in it."
        text["camera"] = "[] or at most one slow \"in\" in 15 seconds"
        text["transitions"] = f"\"{d['transition']}\" where the picture or the topic really changes, at most one in 8 seconds, slow (trLen 0.7 to 0.9). All other cuts stay plain."
    else:
        text["set"] = f"\"{d['set']}\" ({tell('set')}). Only if that would be wrong for this subject: {' or '.join(d['others'])}"
        text["opening"] = tell("opening")
        text["rhythm"] = tell("rhythm")
        text["designs"] = tell("spice")
        text["captions"] = f"look.style \"{d['caption']}\" ({tell('caption')})"
        text["3d"] = f"if this edit has 3D scenes, their material is \"{d['material']}\""
        text["transitions"] = f"only \"{d['transition']}\", and few"
    if d["grade"]:
        text["grade"] = f"\"{d['grade']}\", if it suits the footage"
    for k, say in (("liked", "the_user_liked_edits_with"), ("disliked", "the_user_did_not_like_edits_with")):
        if d.get(k):
            text[say] = [{o: m[o] for o in ("set", "opening", "rhythm", "spice", "caption", "highlight") if m.get(o)} for m in d[k]]
    if d["before"]:
        text["earlier_edits_of_this_same_video"] = [{k: m[k] for k in ("set", "opening", "spice", "caption", "highlight") if m.get(k)} for m in d["before"]]
        text["so"] = "Make this one clearly another film: another opening, other words set large, another highlight colour, other places for the shots."
    return "THE DIRECTION OF THIS EDIT\n" + json.dumps(text, ensure_ascii=False, indent=1)


def branded(brand: dict | None) -> str:
    """What the agents are told about the user's brand."""
    if not brand:
        return ""
    text = {**({"name": brand["name"], "spelling": "write the name exactly like this wherever it is said, also when it was misheard"} if brand.get("name") else {}),
            **({"color": brand["color"], "use": "it is look.highlight and the one accent colour of the whole edit, unless the user asks for another colour"} if brand.get("color") else {}),
            "logo": "the computer places the logo, so never draw it or write about it"}
    return "THE USER'S BRAND\n" + json.dumps(text, ensure_ascii=False, indent=1)


def read_brand(sent: str) -> dict | None:
    """The brand as the page sent it, with only what is safe to use."""
    try:
        o = json.loads(sent)
    except ValueError:
        return None
    if not isinstance(o, dict):
        return None
    out = {}
    if isinstance(o.get("name"), str) and o["name"].strip():
        out["name"] = " ".join(o["name"].split())[:60]
    if isinstance(o.get("color"), str) and re.fullmatch(r"#[0-9a-fA-F]{6}", o["color"]):
        out["color"] = o["color"].lower()
    return out or None


def paint(raw: dict, brand: dict | None, wish: str) -> dict:
    """The brand's colour for sure, unless the user spoke of colours."""
    if not brand or not brand.get("color") or re.search(r"colou?r|\brang\b|रंग|कलर", wish, re.I):
        return raw
    return {**raw, "look": {**raw["look"], "highlight": brand["color"], "accent": brand["color"]}}


def strip(raw: dict) -> dict:
    """A plan with nothing in it but captions, cuts, transitions and colours."""
    look = {k: v for k, v in raw["look"].items() if k not in ("music", "trSound", "behind", "zoom", "set")}
    return {**{k: v for k, v in raw.items() if k not in ("beats", "scenes", "big_words", "icons", "broll", "sounds", "new_sounds", "kit", "cam3d", "slow")}, "look": look}
