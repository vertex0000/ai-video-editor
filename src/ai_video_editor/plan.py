"""The edit plan: what Claude may ask for, and the check that catches mistakes before the editor opens it."""

from __future__ import annotations

import hashlib
import json
import re
from functools import lru_cache
from pathlib import Path

WEB = Path(__file__).parent / "web"  # the editor's page, see pyproject.toml
if not WEB.is_dir():  # running from the source folder
    WEB = Path(__file__).parents[2] / "docs"

CAPTION_DESIGNS = {  # finished caption designs, see docs/captions.js
    "aura": "soft clean letters, the key word glows gently",
    "editor": "small modern words around one large italic serif word; magazines, food, fashion",
    "spotlight": "the whole line quietly there, the spoken word lights up",
    "glass": "on a dark rounded glass, the spoken word coloured; for busy pictures",
    "highlighter": "a marker stroke draws itself behind the key word",
    "underline": "a line draws itself under the key word",
    "luxe": "golden elegant serif word with tiny spaced capitals; jewellery, beauty, homes",
    "billboard": "one tall heavy word between small ones; strong claims",
    "tag": "the key word on a coloured label; technology, tips",
    "column": "words stacked from the left, one below the other",
}
STYLES = {
    "stack": "one big coloured key word, small words around it", "tall": "the same with a very tall white key word",
    "strike": "the key word is struck through", "steel": "grey metal capitals", "neon": "glowing key words in a running line",
    "duo": "two slanted lines in capitals, white then coloured", "curve": "serif text on a curve", "count": "a number large beside its words",
    "punch": "big capitals, zooms and whooshes", "bigword": "soft captions with small zooms", "clean": "plain, spoken word coloured",
    "bold": "big capitals, spoken word coloured", "minimal": "one white word at a time", "boxed": "on a dark box, for busy pictures",
    "headline": "one huge condensed word with small handwritten words above it, like the title of a film; with behind the huge word stands behind the speaker's head and the rest is written at the chest",
    "note": "one or two white words, and under them a line of handwriting in the accent colour, at the height of the chest; calm and personal, good for a talking head",
    **CAPTION_DESIGNS,
    "pill": "dark words on a white pill low in the picture, the spoken word on a coloured pill; goes with the teal and pink themes",
}
FONTS = ["inter", "montserrat", "poppins", "anton", "bebas", "serif", "hand", "exo"]
TRANSITIONS = ["zoom", "whip", "flash", "fade", "slide", "circle", "glitch", "blur", "push"]
CALM = ("fade", "blur", "push")  # those that are easy on the eye
SOUNDS = {  # the same names as in docs/sounds.js
    "whoosh": "fast movement", "swipe": "something slides in", "drop": "a water drop, for a small point", "pop": "something appears",
    "click": "a tap or a choice", "ding": "right, done, a good idea", "bell": "attention, a reminder", "cash": "money comes in or is spent",
    "sparkle": "magic, something new or beautiful", "shutter": "a photo", "typing": "text being typed", "boom": "a heavy moment, a big number",
    "riser": "tension before a reveal (2 s, so it starts 2 s before it)", "wrong": "a mistake, a no",
    "swoosh": "a low, soft movement", "impact": "a film-like hit, 4 s", "thud": "something soft lands", "drum": "a dull hit", "tick": "a small light tick", "glass": "a clear little tap",
    "chime": "two friendly notes", "softbell": "a gentle notification", "triangle": "a long clear ring", "plop": "a round plop", "blip": "a tiny digital blip", "glitch": "a digital disturbance, 3 s",
    "powerup": "something gets stronger", "keyboard": "fast typing, 4 s",
}
GRADES = re.findall(r'^  "colour-([\w-]+)": \{ label', (WEB / "grade.js").read_text(encoding="utf-8"), re.M)
MOVES = {"in": "comes slowly closer", "out": "goes slowly back", "close": "stands clearly closer for this moment, like a second camera", "still": "doesn't move"}
MUSIC = {  # the moods of the songs, see docs/music.js; the page picks the song, sets it on the beats and gives it a real ending
    "calm": "quiet and slow", "warm": "friendly, close, a little hopeful", "elegant": "refined; beauty, homes, jewellery, fashion", "hopeful": "grows slowly, gives strength",
    "upbeat": "light and happy with a clear beat; shops, food, everyday things", "bold": "strong beat, modern; sport, technology, launches", "serious": "tense or thoughtful",
}
THEMES = ["green", "purple", "blue", "light", "teal", "pink"]
PHOTO_TEMPLATES = ["title3d", "paper", "product", "ending", "card3d", "device3d"]
FROM_VIDEO = ("paper", "product", "card3d")  # scenes that show a picture of the video itself
DESIGN_TYPES = ("text", "box", "circle", "line", "icon", "picture", "path", "image", "bar", "ring", "cursor")
DESIGN_ENTERS = ("none", "fade", "blur", "pop", "rise", "drop", "left", "right", "grow", "type", "count", "spin")
DESIGN = """DESIGNED SCENES. "design" is your strongest tool: you build the scene yourself, layer by layer, for exactly this sentence. A ready template says something; a designed scene shows how it works. {"tpl": "design", "name": "what it shows", "words": [20, 34], "over": true | false, "dim": 0-0.6, "camera": [{"word": 24, "x", "y", "zoom": 0.6-2.5}, ...], "items": [ITEM, ...]}
- "over": true lays it on the video, in the free room beside or under the person (say the room it needs by keeping everything close together around the middle; the computer moves the whole to a free place). false fills the screen.
- x and y are measured from the middle of the screen, 1 is its short side: an upright video goes from x -0.5 to 0.5 and y -0.88 to 0.88, a wide one from x -0.88 to 0.88 and y -0.5 to 0.5. Keep 0.06 from the edges. The first item is at the back.
ITEM: {"type": "text" | "box" | "circle" | "line" | "icon" | "picture" | "path" | "bar" | "ring" | "cursor",
  "x", "y": its middle; "w", "h": of a box or bar, and the widest a text may be; "size": height of letters (0.05-0.24), or size of the others; "x2", "y2": end of a line,
  "text": words, \\n for a new line; "weight": "bold" | "normal"; "align": "left" | "center" | "right" (x is that edge); "font",
  "icon": for "picture" an emoji or one of LOGOS (shown as a coloured 3D picture), for "icon" one of ICONS (a thin line drawing); "d": for "path" an SVG path in a box of 100 x 100, "filled": true or a line,
  "color": "#rrggbb" or "main" (accent) | "ink" (text) | "soft" (quiet text) | "panel" (cards) | "bg" | "on" (text on main); "gradient": [two colours]; "border": colour; "thick": 0.003-0.03; "radius": 0-1; "shadow": 0-1; "opacity"; "rotate",
  "word": the position of the spoken word it appears on, "enter": %s, "time": 0.3-0.9 seconds, "until_word": the word on which it goes,
  "to": [{"word": 25, "x", "y", "w", "h", "size", "scale", "rotate", "opacity", "value"}, ...] what it turns into, and on which word: this is what makes it alive,
  "value": 0-1 of a bar or ring; "click_words": [26] for a cursor, the words on which it clicks}
Where nobody speaks: "start" and "end" for the scene in place of "words", and in the items "at", "until" and "clicks" in seconds from the beginning of the scene, in place of the word positions. A plan that is made already is written that way too.
How a good one is made:
- One idea, told in 2 to 5 states, each on its spoken word. The best kind is one shape that never cuts: a pill grows into a card, the card's content changes, the card shrinks into a tick.
- Show the real thing from the sentence: a phone with a message, an order, a slider pulled up, a switch, a search being typed, a list being ticked off, a chart that draws itself, two sides compared, a path from A to B with something travelling on it, a calendar, a map pin, parts of a product with thin lines to their names. Build it out of boxes with shadow, bars, circles, lines, pictures and short texts.
- A cursor that moves, clicks, and makes something change is the clearest way to show "do this".
- 6 to 20 items. Big enough for a phone: nothing smaller than 0.045. Space things evenly, line them up, leave room. Group what belongs together on one card and move the parts of a card together.
- The camera may come closer to one part, but what is being talked about stays completely in the picture.
- Movement: "blur", "rise" or "grow" to come in, 0.08 s apart when several come at once; "pop" for small things that are clicked. Something changes every 0.5 to 1.2 seconds, on a word. Everything lands and stands still.
- No made-up facts: unknown numbers become bars without a number, unknown texts become soft grey lines (thin boxes).
Example, for "just open the app, pick your colour and it is at your door" (words 20 to 31, upright):
{"tpl": "design", "name": "Order in three taps", "words": [20, 31], "over": false, "camera": [{"word": 23, "x": 0, "y": 0.05, "zoom": 1.2}, {"word": 27, "x": 0, "y": 0, "zoom": 1}], "items": [
 {"type": "box", "x": 0, "y": 0, "w": 0.3, "h": 0.12, "radius": 1, "color": "panel", "shadow": 0.6, "word": 20, "enter": "blur", "to": [{"word": 23, "w": 0.74, "h": 0.8}, {"word": 28, "w": 0.4, "h": 0.4}]},
 {"type": "text", "text": "Open", "x": 0, "y": 0, "size": 0.055, "color": "ink", "word": 20, "enter": "blur", "until_word": 23},
 {"type": "text", "text": "Pick your colour", "x": 0, "y": -0.28, "w": 0.6, "size": 0.065, "color": "ink", "word": 23, "enter": "rise", "until_word": 28},
 {"type": "circle", "x": -0.2, "y": 0, "size": 0.15, "color": "main", "word": 24, "enter": "pop", "until_word": 28},
 {"type": "circle", "x": 0, "y": 0, "size": 0.15, "color": "#2f3542", "word": 24, "enter": "pop", "until_word": 28, "to": [{"word": 26, "scale": 1.25}]},
 {"type": "circle", "x": 0.2, "y": 0, "size": 0.15, "color": "#e9b7a5", "word": 24, "enter": "pop", "until_word": 28},
 {"type": "picture", "icon": "📦", "x": 0, "y": -0.02, "size": 0.26, "word": 28, "enter": "pop"},
 {"type": "text", "text": "At your door", "x": 0, "y": 0.32, "size": 0.09, "color": "ink", "word": 29, "enter": "blur"},
 {"type": "cursor", "x": 0.36, "y": 0.5, "size": 0.1, "word": 20, "enter": "fade", "to": [{"word": 22, "x": 0.06, "y": 0.02}, {"word": 25, "x": 0.02, "y": 0.02}], "click_words": [23, 26], "until_word": 28}]}""" % " | ".join(f'"{e}"' for e in DESIGN_ENTERS)
REAL3D = {  # real 3D objects under studio light, see docs/depth.js. Only the 3D agent makes them
    "text3d": ("thick 3D letters that stand on the ground: one to four words, the strongest claim, a name or a spoken number; the last line has the accent colour; sub is one quiet line under it", ["text"], ["sub"]),
    "device3d": ("a 3D phone, tablet or laptop that turns in, the video itself running on its screen (or one of the user's photos): for an app, a website, a post, something online; device is \"phone\", \"laptop\" or \"tablet\", text is a short line above", ["device"], ["text", "sub"]),
    "card3d": ("the product on a thick 3D card that turns slowly in the light, its name or main benefit above (text), one quiet line under it (sub). The picture is taken from the video at the second \"at\": where the product is seen best, sharp and whole", ["text"], ["sub"]),
    "bars3d": ("spoken numbers as 3D bars that grow; values like \"20, 45, 80\", 2 to 6 of them, the last one stands out", ["values"], ["text", "sub"]),
    "object3d": ("one thing as a thick 3D object that turns in, for the one idea of a sentence; icon is an emoji:name, a logo:name or one of ICONS", ["icon"], ["text", "sub"]),
}
MATERIALS = {"metal": "polished, bands of light: strong, precious, technical", "gloss": "smooth coloured lacquer: friendly, products", "glass": "tinted and see-through: cool, modern, light", "matte": "soft and quiet: calm, homes, food"}
VIEWS3D = {"orbit": "goes slowly round it", "push": "comes slowly closer", "rise": "comes up from below", "still": "stands"}
DEPTH = {"push": "comes closer while the person or thing in front leaves the background behind: for the product and for the strongest line", "slide": "glides sideways, front and background move apart: for a place, a calm sentence, something in use", "focus": "the background goes soft and the front stays sharp: for a detail, a personal line"}
THREE = """THE 3D OF THIS EDIT
{
  "role": "3D artist for the adverts of the best technology and home brands",
  "less_is_more": "3D is precious because it is rare. scenes: at most 3 in the whole video, and only at the opening, the main benefit and the last line; none under 8 seconds of video, one up to 20 seconds. At least 5 seconds between two. The rest of the video stays simple.",
  "cam3d": {
    "what": "a camera that moves through the real picture in depth: person or product, background and words at different distances. The computer finds what is in front. It goes with whole thoughts of the speech.",
    "moves": %s,
    "how": "about every second or third thought, 3 to 7 seconds each, never two different ones directly after each other, always slow. Take a stretch where the footage stays in the same shot. Where the thing or the person fills the whole picture, leave it out."
  },
  "scenes": {
    "templates": %s,
    "fields": "\"material\": one of %s, the same in every scene of the video. \"cam3d\": one of %s",
    "length": "2.5 to 4 seconds: it comes in, lands, and stands still long enough to be read"
  },
  "when_a_product_is_shown": "The product is first seen in the real picture, with cam3d push resting on it for at least 2 seconds. Only then may a card3d with its name or main benefit follow. Nothing 3D in the first 2 seconds, and never while the product is seen in use for the first time.",
  "words": "only words and numbers that are spoken there, short: 'Soft and stable', '50%%'. Never a sentence.",
  "never": ["3D as decoration", "a number that is not spoken", "3D letters over a face", "two 3D scenes with the same template after each other"]
}"""
PREMIUM = ("reveal", "words", "product", "bento", "shapes")
TEMPLATES = {  # name: (what it shows, the texts it needs, the texts it can have)
    "design": ("a scene that you build yourself out of layers, see DESIGNED SCENES", [], []),
    "reveal": ("premium: one to three short lines coming softly out of a blur on a plain ground, the last one in the accent colour; \\n between lines, sub is one quiet line under them", ["text"], ["sub"]),
    "words": ("premium: single words or very short lines, one after the other in the same place; \\n between them, 2 to 6, at least half a second for each", ["text"], []),
    "product": ("premium: the thing itself on a large rounded card that comes slowly closer, a few words above it (text) and a quiet line under it (sub). The picture is taken from the video at the second \"at\": the one where the product is seen best, sharp and whole", ["text"], ["sub"]),
    "bento": ("premium: rounded tiles with one feature each, 2 to 6 of them; every line is \"one or two strong words | what it means in a few words\", the most important first", ["lines"], []),
    "shapes": ("premium and friendly: four plain coloured shapes glide together and a short line follows, for a hello, a new idea or something that helps people", ["text"], ["sub"]),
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
TEMPLATES |= REAL3D


@lru_cache(maxsize=1)
def icons() -> list[str]:
    return re.findall(r'^  "([\w-]+)":', (WEB / "icons.js").read_text(encoding="utf-8"), re.M)


@lru_cache(maxsize=1)
def pictures() -> tuple[dict[str, str], list[str]]:
    """The coloured pictures by their emoji, and the names of the app logos. See pictures.js."""
    text = (WEB / "pictures.js").read_text(encoding="utf-8")
    emoji = json.loads(re.search(r"EMOJI = (\{.*?\});", text)[1])
    return {_plain(c): name for name, c in emoji.items()}, re.findall(r'^  "([\w-]+)": \[', text, re.M)


def _plain(c: str) -> str:
    """An emoji without its skin tone, its gender and the invisible sign that asks for colour."""
    return re.sub("^[\U0001f468\U0001f469](?=\u200d)", "\U0001f9d1", re.sub("[\ufe0f\U0001f3fb-\U0001f3ff]|\u200d[\u2640\u2642]", "", c))


def picture(name) -> str | None:
    """What the page calls this icon: emoji:lion, logo:instagram or the name of a line icon."""
    emoji, logos = pictures()
    name = _plain(str(name or "").strip())
    if name in emoji:
        return f"emoji:{emoji[name]}"
    name = re.sub(r"^(emoji|logo):", "", name.lower()).replace(" ", "-")
    if name.replace("-", "") in logos:
        return f"logo:{name.replace('-', '')}"
    if name in emoji.values():
        return f"emoji:{name}"
    return name if name in icons() else None


PATH = re.compile(r"[MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]{4,1500}")


def drawing(shapes) -> list[dict] | None:
    """A picture that Claude drew: only shapes, colours and numbers. None if it can't be used."""
    if not isinstance(shapes, list) or not shapes:
        return None
    color = lambda v: isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v)  # noqa: E731
    out = []
    for o in shapes[:24]:
        if not isinstance(o, dict) or not isinstance(o.get("d"), str) or not PATH.fullmatch(o["d"]) or o["d"].strip()[0] not in "Mm":
            continue
        one: dict = {"d": o["d"]}
        fill = o.get("fill")
        if color(fill) or (isinstance(fill, list) and len(fill) == 2 and all(map(color, fill))):
            one["fill"] = fill
        if color(o.get("stroke")):
            width = o.get("width")
            one |= {"stroke": o["stroke"], "width": min(20, max(0.5, width)) if isinstance(width, (int, float)) and not isinstance(width, bool) else 4}
        if len(one) > 1:
            out.append(one)
    return out or None


def new_sound(o) -> dict | None:
    """A sound that Claude made up, as numbers for the page's own tone and noise makers. None if it can't be used."""
    if not isinstance(o, dict) or not isinstance(o.get("layers"), list):
        return None

    def num(v, lo: float, hi: float, other: float) -> float:
        return round(min(hi, max(lo, v)), 4) if isinstance(v, (int, float)) and not isinstance(v, bool) else other

    layers = []
    for a in o["layers"][:12]:
        if not isinstance(a, dict) or a.get("type") not in ("tone", "noise", "metal"):
            continue
        begin = num(a.get("from"), 25, 14000, 600)
        layers.append({"type": a["type"], "from": begin, "to": num(a.get("to"), 25, 14000, begin), "at": num(a.get("at"), 0, 2.5, 0), "len": num(a.get("len"), 0.02, 2.5, 0.3), "vol": num(a.get("vol"), 0.02, 1, 0.8),
                       "peak": num(a.get("peak"), 0.01, 0.98, 0.02), "q": num(a.get("q"), 0.3, 12, 1.2), "wave": a["wave"] if a.get("wave") in ("sine", "triangle", "square", "sawtooth") else "sine"})
    if not layers:
        return None
    key = hashlib.md5(json.dumps(layers, sort_keys=True).encode()).hexdigest()[:10]
    return {"id": f"made-{key}", "label": str(o.get("name") or "New sound").replace("-", " ")[:40], "layers": layers}


CAPTION_KEYS = {"name", "maxWords", "arrange", "align", "width", "lineGap", "tilt", "text", "words", "key", "active", "mark", "box", "enter", "enterTime"}
LETTER_FONTS = "inter, montserrat, poppins, anton (tall, heavy), bebas (tall capitals), exo (slanted), serif (Instrument Serif), oswald (narrow), archivo (wide and heavy), playfair (elegant serif), grotesk (technical), bangers (comic), marker (rough marker), script (round script), hand (handwriting)"
CAPTION = """{"name": "short name", "maxWords": 1-6 on screen at a time, "arrange": "lines" | "keyline" (the key word on a line of its own, the others small above and below) | "stacked" (every word on its own line), "align": "left" | "center" | "right", "width": 0.5-0.9 of the picture, "lineGap": 0.7-1.4, "tilt": -8 to 8 degrees, "text": LETTERS of all words, "words": [LETTERS, ...] what is different for the first word, the second, ... then from the beginning again (optional), "key": what is different for the key word, "active": what is different for the word being spoken, and "pop": 1-1.3 (optional), "mark": {"type": "underline" | "strike" | "marker" | "circle", "on": "key" | "active", "color", "width": 0.02-0.3} (optional), "box": {"color", "opacity": 0-1, "radius": 0-1, "pad": 0-1} behind the whole caption (optional), "enter": "fade" | "blur" | "pop" | "rise" | "drop" | "slide" | "type" | "zoom" | "swing" | "none", "enterTime": 0.1-0.4}"""
LETTERS = f"""LETTERS: {{"font": one of {LETTER_FONTS}; "size": 0.05-0.3 of the picture's short side (normal words 0.07-0.1), "weight": "bold" | "normal", "color": "#rrggbb" or "gradient": ["#top", "#bottom"], "upper": true, "italic": true, "spacing": -0.05 to 0.3, "stretch": 0.8-1.6 taller, "tilt": degrees, "opacity": 0-1, "outline": {{"color", "width": 0-0.15}}, "shadow": {{"color", "opacity", "blur", "x", "y"}}, "glow": {{"color", "strength": 0-1}}, "box": {{"color", "opacity", "radius", "pad"}} behind the word}}. Leave out what isn't needed."""


SHAPE = {  # what a plan consists of
    "about": '"2 or 3 plain sentences: what the video is about, what is seen, and why you edit it this way. The user reads this; write in the language the user uses with you, else the video\'s."',
    "look": '{"style": one of STYLES, "feel": "premium" or "free" (see below), "set": one of SETS, "highlight": "#rrggbb", "textColor": "#rrggbb", "font": one of FONTS, "capX" and "capY": 0.1-0.9 middle of the captions from the left and the top, "capSize": 0.6-1.5, "focus": 0-1 where the main person or thing is from the left (it stays in view when a wide video is shown upright), "maxWords": 1-6, "behind": true puts the big caption word behind the speaker (stack, tall, headline, strike, steel only), "zoom": 1-1.2 only when the user asks for a zoom with every other caption, "trLen": 0.15-1 transition seconds, "trColor": "#rrggbb", "trSound": one of SOUNDS or "" for silence, heard with every transition, "clean": true takes noise out of the sound, "grade": one of GRADES or "" for the colours of the whole video, "music": one of MUSIC or "" for soft music under the voice}',
    "camera": '[{"words": [0, 12], "move": one of MOVES, "dim": true darkens the background behind the person}]',
    "hook": '{"words": [40, 48]} or null',
    "caption": CAPTION,
    "beats": '[{"words": [0, 6], "design": one of the designs, "side": "left" | "right" where the person stands, "show": [x, y] middle of the thing that has to be seen, 0 to 1 from the left and the top, or null, "big": [3, 5] first and last position of the words that are set huge, or null, "marks": [{"type": "ring" | "line" | "label", "word": 4, "at": [x, y], "text": "for a label only, 1 to 3 words"}] (rarely), "flying": {"word": 4, "icon": "💸", "way": "up" | "down" | "out"} (rarely)}]',
    "fixes": '[{"words": [3, 5], "was": "the words as they stand at these positions", "text": "what was really said"}]',
    "speakers": '[{"words": [12, 25], "who": 2}]',
    "second": '[{"words": [0, 7], "text": "the same in the other language"}]',
    "key": "[positions of the words that carry the meaning, at most one per caption]",
    "cuts": '[{"start": 4.1, "end": 5.0, "why": "pause"}]',
    "slow": '[{"start": 12.0, "end": 14.5, "rate": 0.5}]',
    "transitions": '[{"at": 12.4, "type": one of TRANSITIONS}]',
    "scenes": '[{"tpl": one of TEMPLATES, "words": [20, 27], "theme": one of THEMES (optional), "color" and "bg": "#rrggbb" (optional), ...its texts}]',
    "cam3d": '[{"words": [0, 12], "move": "push" | "slide" | "focus"}]',
    "big_words": '[{"text": "FREEDOM", "sub": "a few small handwritten words above it (optional)", "words": [30, 33], "behind": true}]',
    "icons": '[{"word": 14, "icon": "🦁", "text": "Lion", "x": 0.2, "y": 0.25}, {"word": 20, "icon": "instagram"}, {"word": 31, "text": "Rangoli", "draw": [{"d": "M50 5 L95 95 L5 95 Z", "fill": "#ff8800"}, ...]}]',
    "broll": '[{"search": "counting cash close up", "words": [20, 27]}, {"clip": "clip-1", "words": [31, 36], "way": "room", "thing": [x, y]}]',
    "new_sounds": '[{"name": "ice-clink", "layers": [{"type": "tone" | "noise" | "metal", "from": 25-14000 Hz, "to": Hz where it slides to, "at": seconds, "len": 0.02-2.5 s, "vol": 0-1, "wave": "sine" | "triangle" | "square" | "sawtooth" (tone), "peak": 0-1 how far in it is loudest (noise), "q": 0.3-12 how narrow (noise)}]}]',
    "sounds": '[{"word": 14, "sound": one of SOUNDS or of your new_sounds, "vol": 0.1-0.8}, {"at": 12.4, "sound": "boom"}]',
    "kit": '{"scenes": sound, "big_words": sound, "icons": sound, "broll": sound}',
}
SETS = {  # one complete look for a video, see KITS in shots.js
    "studio": "heavy wide capitals, yellow on near black: energetic, business, tips",
    "editorial": "large elegant serif, soft peach on warm black: stories, people, culture, food",
    "clean": "tight modern sans in sentence case, white with one accent: technology, products, explaining",
    "impact": "tall heavy capitals, red on black: sport, news, strong opinions",
    "luxe": "elegant classic serif in gold with small spaced capitals: beauty, jewellery, homes, weddings",
    "tech": "technical sans from the left, mint on black, words are uncovered from the side: software, gadgets, facts",
    "soft": "round friendly sans, lilac, words come into focus: children, health, home, everyday products",
    "street": "tall narrow capitals from the left, orange, words slide in: fashion, travel, fitness, music",
    "glow": "the key word as glowing neon-yellow handwriting, small white words around it, a new angle every 2 seconds: a creator or founder who speaks to the camera with energy, offers, tips, promos, reels",
    "neon": "the key word in glowing heavy capitals, mint green, a new angle every 2 seconds: a creator who speaks fast and direct, money, growth, apps, challenges",
}
LIVELY = ("glow", "neon")  # the looks of a creator who speaks to the camera: a new angle every 2 seconds, see PACES in shots.js
DESIGNS = {  # the whole shots of shots.js
    "full": "the real picture, the words low: for calm sentences, and where the picture itself matters",
    "product": "the real picture, the camera goes slowly towards the thing at show and rests on it: only with show, the main shot of a video that shows something",
    "close": "the real picture, close on the face: something personal, a turn, a strong claim",
    "stack": "the person cut out on a dark room, the words large beside or above: the working shot for a statement",
    "behind": "1 or 2 huge words behind the head of the person: the subject of the video, a name, the hook",
    "far": "the person small under a huge word: a big idea, a surprise, loneliness, scale",
    "poster": "the person in black and white on rays in the accent colour: one attitude, one joke, one hard claim",
    "paper": "the picture as a photo on white paper, the words on it: the past, a memory, an example, a proof",
    "number": "only the big words on a dark ground: a number, a price, a time",
    "split": "the picture above, a coloured field with the words below: a new chapter, naming a tool, a definition",
    "duo": "the whole picture in the accent colour, the words large on it: tension, a warning, a turning point",
    "frame": "the picture in a frame with the words above: showing how something works, a demonstration",
    "end": "the last line alone on a calm ground: only for the last sentence",
    "chest": "the real picture, the key word large on the chest right below the face, the other words small before and after it: the working shot of a creator's reel, with 1 or 2 short words in big",
    "round": "the speaker in a circle with a line drawn around it, the words above: who is speaking, a name, an aside",
}
BEATS = """HOW BEATS WORK
{
  "role": "senior editor of reels and adverts, the kind that look like days of work in After Effects",
  "first_look_what_kind_of_video_it_is": {
    "talk": "somebody speaks to the camera: the person is the picture, and the rhythm below holds as it stands",
    "show": "a product, a place, food or work is shown, often with a voice over it: the viewer has to see and understand the thing, and nothing may compete with it. For this kind follow the_show_video instead of how_to_work and rhythm"
  },
  "what_a_beat_is": "one whole composition: background, person, type and movement belong together. The computer builds it from its design, so you never place anything. The words on screen are the spoken words themselves; the 1 to 3 words in big are set huge, the rest small.",
  "designs": %s,
  "how_to_work": [
    "Read the whole speech. Find its story: hook, problem, turn, solution, last line.",
    "Cut the speech into thoughts of 2 to 8 words, about 1 to 3 seconds each. A beat begins where a new thought begins, if possible together with a new picture in the footage, and never tears a phrase apart ('a computer vision model' stays together). Beats follow each other and cover every word.",
    "For each thought ask what a viewer has to feel or understand, and take the design that says it. The meaning decides, never decoration.",
    "Choose as big only words that make sense alone when the sound is off: 'CUCUMBER FARM', 'MANY HOURS'. Never a filler, never the end of one phrase with the start of the next.",
    "Read only the big words in order: they must tell the story of the video. If they don't, choose again."
  ],
  "marks": "a hand-drawn ring or line, or a small label, on a thing that can be seen in the real picture while the speech points at it ('look at this hinge'). at is the middle of that thing in the pictures you were shown, 0 to 1 from the left and the top. Only with the design full, and only where you see the thing clearly and it stays in its place. Most videos need none, others two or three.",
  "flying": "many small pictures of one thing in the air behind the person, from the moment its word is said: money at a price or a saving, parcels at a delivery, hearts at love, stars at a rating. icon is an emoji that shows exactly what is said. Only in a talk with energy, once or twice in 30 seconds, on the word that matters most; never in a video that shows a product, or at a sad or serious sentence.",
  "a_creators_reel": "when look.set is glow or neon: chest for about half of all beats, between them behind, far, stack, close and round. big is 1 or 2 short words, the ones a viewer remembers. The computer jumps to new angles by itself.",
  "clips_under_beats": "another agent may lay a video clip under some beats. The words are then set into that clip by themselves, so choose the design by the meaning, as always.",
  "rhythm": [
    "The first beat is the hook: behind, stack, far or poster; full only in a video that shows something.",
    "In a talk about half of all beats show the real picture (full, close, chest, frame, split), the other half the person cut out or type alone.",
    "Never the same design twice in a row. Go from close to far and from dark to light, so that the size changes.",
    "poster, paper, duo and split are strong spices: each at most twice in 30 seconds, and never two of them in a row.",
    "One quiet beat without big after two or three loud ones. The last sentence is end."
  ],
  "the_show_video": [
    "Calm and few: a beat holds 3 to 6 seconds, one or two whole sentences, 5 to 18 words. A minute has 11 to 15 beats, not 30. The eye needs time to find the thing, see it used, and believe it.",
    "Begin a beat where the footage changes to a new picture, and let it last as long as that picture where you can.",
    "Give every beat whose picture shows the thing its show: the middle of the thing itself (the pillow, not the laptop on it).",
    "On screen stands one short headline per beat, only the words in big: 1 to 4 words that name the benefit ('soft and stable', 'never gets hot'). The other words are only heard. big null leaves the picture alone, which is right for every fourth or fifth beat, above all when the thing is seen for the first time in use.",
    "Designs: product for about half of all beats, full for most others. At most one frame, split, duo or paper in 15 seconds, and only where the sentence turns (the problem before, a new part of the thing). No cut-outs. The last sentence is end.",
    "When the thing appears for the first time, that is the most important beat: product, its name as big, and no effect around it."
  ],
  "never": ["a number that is not spoken", "a beat of one filler word", "more than 9 words in a beat of a talk", "big with more than 4 words"],
  "scenes_beside_beats": "Beats carry the edit. A full-screen scene takes the place of beats only where the speech explains a process, a comparison, a chart or a place that can't be understood from words: at most 1 in 20 seconds, often none.",
  "leave_beats_empty_when": "the user asks for plain captions or a certain caption style only"
}"""
TEAM_ONLY = ("kit",)  # one plan by one Claude knows what is on screen and doesn't need it


def _lists() -> list[tuple[set, str]]:
    return [
        ({"look"}, f"STYLES: {'; '.join(f'{k} ({v})' for k, v in STYLES.items())}"),
        ({"look"}, f"SETS, the complete look of the shots: {'; '.join(f'{k} ({v})' for k, v in SETS.items())}. Take the one that fits the subject and the mood"),
        ({"beats"}, BEATS % json.dumps(DESIGNS, ensure_ascii=False)),
        ({"look"}, f"FONTS: {', '.join(FONTS)} (leave out to keep the style's own)"),
        ({"look"}, f"GRADES: {', '.join(GRADES)}\nMUSIC: {'; '.join(f'{k} ({v})' for k, v in MUSIC.items())}"),
        ({"camera"}, f"MOVES: {'; '.join(f'{k} ({v})' for k, v in MOVES.items())}"),
        ({"transitions"}, f"TRANSITIONS: {', '.join(TRANSITIONS)} (fade, blur and push are calm; the others are quick and loud)"),
        ({"sounds", "look"}, f"SOUNDS: {'; '.join(f'{k} ({v})' for k, v in SOUNDS.items())}"),
        ({"scenes"}, f"THEMES: {', '.join(THEMES)} (the first three are dark with a glow; teal and pink are a bright Miami pair with sun rays and a beach, made for title3d, tiles and ticket: change between the two from scene to scene. Without a theme each template keeps its own colours. Keep the scenes of one video in one family of colours that suits it)"),
        ({"scenes"}, "TEMPLATES:\n" + "\n".join(f"- {k}: {what}. Needs {', '.join(need)}{'; can have ' + ', '.join(can) if can else ''}" for k, (what, need, can) in TEMPLATES.items() if k not in REAL3D)),
        ({"cam3d"}, THREE % tuple(json.dumps(o, ensure_ascii=False) for o in (DEPTH, {k: what for k, (what, _, _) in REAL3D.items()}, MATERIALS, VIEWS3D))),
        ({"scenes"}, DESIGN),
        ({"scenes"}, f"ICONS (for scenes): {', '.join(icons())}"),
        ({"icons", "scenes"}, f"LOGOS: {', '.join(pictures()[1])}"),
        ({"caption"}, LETTERS),
    ]


RULES = [  # (the parts of a plan it is about, or nothing for all of them; the rule)
    (set(), "Read the pictures. Keep captions, icons and big words off faces and off text that is already in the video. x and y are the middle of an icon, scene or big word, 0 to 1 from the left and the top; leave them out of scenes and big words unless something is in the way."),
    (set(), "The feel is premium, like the adverts of the best technology brands, unless the user asks for another one (fun, loud, fast, a meme, a game, a certain style, or an edit like another video) or the video is clearly a joke or a party. Premium means: one thought at a time, a few plain words in sentence case, much empty room, black, white and one calm accent colour, movement that is soft and exact and lands once. Premium is not empty: those films are full of carefully designed motion that shows how a thing works. Never use the name, logo or slogan of those brands."),
    (set(), "The user mostly gives no instructions, or very few. Then you decide, like a senior motion designer who was handed the raw video and is trusted: find the idea of the video, the strongest line for its first two seconds, what has to be explained, shown or felt in every sentence, and make an edit that looks like days of work. A plain cut with captions is not an answer."),
    (set(), "Begin with the gain, the result or the question that keeps a stranger watching, never with a logo or a greeting. End with one thing to do, said and shown together, and let it stand."),
    ({"beats", "scenes", "big_words", "icons"}, "One thing moves at a time. When something new comes in, everything else on the screen is already still; the thing that is being shown stays easy to see and no graphic is stronger than it."),
    ({"look"}, '"feel": "premium" makes every movement on screen soft and slow. Give it with "grade": "clean" or "cinema", a "music" that suits the subject and "trSound": "". "free" for every other feel.'),
    ({"scenes"}, 'With speech, the beats carry the edit and a scene is the exception: only what has to be seen to be understood, built with "design", filling the screen for 2 to 5 seconds. Ready templates only for a single number ("stat"), a short line ("reveal", "words"), a product picture ("product") and the "ending"; those marked premium belong to the premium feel.'),
    ({"big_words"}, "In the premium feel write big words in sentence case, not in capitals."),
    ({"caption"}, 'In the premium feel: one clean font (inter), sentence case, white or nearly black, 3 to 6 words, the key word only by colour or weight and at most 1.4 times as large, "enter": "fade" or "rise" with "enterTime" 0.3 or more, no tilt, no outline, no box, a soft shadow at most.'),
    ({"transitions"}, 'In the premium feel only "fade", "blur" or "push", one kind in a video, slow, and at most one in 10 seconds.'),
    ({"sounds"}, "In the premium feel the sounds are soft, short and low, but clearly heard: a soft sweep with a scene, a light tick or tap with what lands, a warm thud with the strongest word. Never a cash till or a cartoon sound."),
    ({"look"}, '"clean" takes steady background noise (a fan, traffic, hiss) out of the whole sound, on the user\'s computer. It would take music and wanted atmosphere out too. Set it when the user asks for it, or when the sound between the words is less than 25 dB under the speech and nothing tells you that this is music or belongs there; then say so in "about".'),
    ({"look"}, "One look for the whole video: at most three fonts, and one accent colour for captions, scenes and graphics, best taken from something in the picture (clothes, the product). It has to stand out clearly from what is behind the captions: light colours on dark pictures, dark or strong ones on bright pictures."),
    ({"look"}, '"grade" suits the mood and keeps skin natural: teal-orange or cinema for most talking videos, clean for products and food, moody for serious ones; "" when the colours are already made. "music" only when nobody asked for silence, there is no music in the video, and the video is a reel, an ad or a story; never under something sad unless it is calm.'),
    ({"camera"}, 'One slow move in each shot, never in and out again: give nearly every shot a slow "in" or "out" from its beginning to its end, start another move only where the picture changes or a cut is, and use "close" for the one or two sentences that matter most, for 1.5 to 4 seconds. "still" where something moves by itself or has to be read. "dim" only with a big word behind the person or on the strongest line, at most twice.'),
    ({"fixes", "key"}, 'Captions show the words by themselves; do not write them again. Use "fixes" for misheard words, names, spelling and full stops (a full stop also ends a caption). Keep the speaker\'s language and meaning; Hindi stays Hinglish in Roman letters, with English words in their usual English spelling.'),
    ({"key"}, 'A key word carries the meaning when it stands alone: a thing, a name, a number, a strong verb or feeling. Never a filler or connecting word (just, even, now, my, the, and, really, very; bas, bhi, toh, hai, aur). A caption with nothing but such words gets no key word. Not in every caption: leave some quiet, so that the big ones count.'),
    ({"cuts"}, 'Every sentence has to make sense after the cut: never take out a "not", a name or the end of a thought. Cut in the pause between two sentences.'),
    ({"cuts"}, "Cut long pauses, false starts and repeats. Leave about 0.1 s around words, and never cut into a word you keep. Leave pauses that carry feeling or show something."),
    ({"hook"}, '"hook": a second opening for the same video, which the user can try with one click: 1.5 to 5 seconds from a later place in the speech that make a stranger stay, because they promise, surprise or claim something and are a whole phrase by themselves. It is played first, then the video begins as usual. Not from the first sentences. null when nothing is strong enough.'),
    ({"speakers"}, '"speakers": only when more than one person is heard (an interview, a podcast, questions and answers): the words of every person but the first, who = 2, 3 or 4. Their captions get a colour of their own. Told from what is said; [] when you are not sure, and in every video with one voice.'),
    ({"second"}, '"second": only when the user asks for captions in two languages: every phrase of 3 to 9 words once more in the other language, one after the other without a gap, short and natural, not word by word. It stands small under the caption. Otherwise [].'),
    ({"slow"}, '"slow": slow motion of the picture only, the voice goes on as it is. For the one or two moments worth looking at longer: the product in use, a hand on it, pouring, a landing. 1.2 to 4 seconds, ending where the footage changes to another picture. Never where somebody is seen speaking, because the lips would not fit. Mostly [] in a talk.'),
    ({"transitions"}, "Transitions belong where the subject, place or shot changes, not on every cut. Use one or two kinds."),
    ({"caption"}, 'Make a caption style of its own for this video: letters, colours, arrangement, marks and movement that fit its subject, its mood and the pace of the speech, and that a viewer would remember. Not the usual white capitals with a yellow word. It must be easy to read on this picture at a glance: strong contrast, or an outline, shadow or box; one or two fonts; calm for calm speech, bold for fast speech. The key word stands out by size, font or colour. Leave "caption" out when the user asks for one of the STYLES or for captions as they were.'),
    ({"icons"}, '"icon" is an emoji (any animal, food, object, place, planet, weather, feeling: it is shown as a big coloured picture, not as a character) or one of LOGOS when the speaker names that app or brand. When neither shows exactly what is said, draw it yourself with "draw" instead of "icon": 3 to 16 filled shapes in a box of 100 x 100, back to front, each {"d": SVG path, "fill": "#rrggbb" or ["#top", "#bottom"], or "stroke" and "width"}; clear big forms, soft shading, no letters, never a logo. Only for a named app, brand, animal, planet or thing that the viewer has to recognise and the picture does not show; at most one in 6 seconds, and none is a good answer. Never as decoration.'),
    ({"icons"}, '"icons": when a word names something that can be pictured (money, time, phone, a place, a feeling) and it can NOT be seen in the video at that moment, show it as that word is said. Never on a face or on the product, and no text that repeats the big word of the caption. Choose by meaning in the sentence, not by the word alone. None during a scene.'),
    ({"scenes", "big_words"}, 'The video itself comes first: text goes over it, in the free room. Fill the screen with a scene when the line describes something that has to be seen to be understood and the picture does not show it; otherwise lay it over the video. Never full-screen in the first second, never on an emotional line. Between two scenes the speaker is seen for at least 2 seconds.'),
    ({"scenes", "big_words"}, 'One idea at a time, and only one thing that moves: first the thing, then its label beside it, a list line by line as it is spoken. Movements are quick and settle once; nothing keeps bouncing, glowing or spinning. No template talk ("Did you know?"), only words from this video.'),
    ({"big_words"}, 'For a number, a name or the one word of a sentence, a big word behind the person is stronger than a scene: "9/10", "MICROMANAGING" with the "sub" "the truth about". One to three words, at most one every 6 seconds.'),
    ({"scenes"}, 'If the speaker says what to do at the end (order, follow, comment, call, visit), or the video sells something, close with one "ending" scene over the last 2 seconds: the last line and that one action in their words. Never make up an address, a link or an offer.'),
    ({"scenes"}, '"scenes" cover the picture, so use them where the speech explains, counts, lists or asks, and not where the picture itself matters. Scenes that fill the screen take 2 to 6 seconds, together under 45% of the video; scenes "over" the video can be longer. They never overlap. "behind": true keeps the speaker in front of a kinetic or title3d scene.'),
    ({"big_words"}, '"big_words" sit behind a person facing the camera, for the few strongest moments. Give them a "color" that stands out from the background there, and a word the caption is not already showing large.'),
    ({"broll"}, '"broll" shows another video in place of the speaker while the speech goes on, 1.5 to 4 seconds each, where the words name something that can be filmed and the picture shows only the speaker. "search" finds a free stock clip: 2 to 4 English words for a common thing that can be seen (hands counting cash, busy city street), never a name, a brand, a certain person or an idea. Not in the first 2 seconds, never during a scene. How many is decided by what is said: a story full of places, things and actions can show clips for up to 45% of the video, a personal or emotional talk one or two or none, because there the face is the picture. No icon or big word at the same time. Add "photo": true to a "search" where a still photo shows it better than a moving clip (a dish, a building, an object, a place): it gets a slow move of its own.'),
    ({"broll"}, 'The spoken words are set large into the clip, so take calm pictures with one clear thing and some empty space, and begin and end a clip with a whole thought. "way": "room" is for a wide, quiet view (a street, a sky, a hall): the speaker is cut out and stands in front of it; at most one or two in a video, never for a close-up. "thing" is for the user\'s own clips that you were shown: the middle of what the clip is about, 0 to 1 from the left and the top; leave it out for a search.'),
    ({"broll"}, "A clip has to show exactly what the words say. The same thing is never shown twice, and nothing that the video already shows."),
    ({"sounds"}, "Every sound belongs to a change that is seen at that moment, and starts with it: a whoosh with something that moves in, a pop or a click with something small, a boom with the strongest word. When the video ends without speech, let one soft sound close it."),
    ({"sounds"}, '"sounds" make a moment land: when an icon, scene or big word appears, or when a word or something in the picture calls for one (money: cash, a photo: shutter, a wrong answer: wrong). Choose by meaning. About one every 2 to 4 seconds, "vol" 0.35-0.6 under speech, never two at once, and few in sad or serious moments. The computer adds the taps and ticks inside designed scenes by itself. You cannot hear the video, only its words and how loud it is, so do not claim to have listened to it.'),
    ({"new_sounds"}, 'Make one to four "new_sounds" that belong to this video and that the list does not have: the thing it is about (a clink, a splash, a zip, a spark), or its own little signature that comes back. Build each from 2 to 8 short layers: noise for air, friction and hits, tone for body and pitch, metal for ringing. Give them a clear beginning, and use them in "sounds".'),
    ({"kit"}, '"kit" says which sound goes with every scene, big word, icon and clip that the others are placing right now: the computer lays it exactly where each one appears. One of SOUNDS or of your new_sounds for each, short and soft ones for icons; leave one out for silence. So in "sounds" give only what belongs to a spoken word or to something in the picture.'),
    (set(), """Everything on screen must come from this video. Never make up a number, price, result, quote or chat. Every number has to be among the spoken words or written in the user's request; if it was said in words, add "said": "fifty percent" with the exact words."""),
    (set(), "Match the energy: calm speech gets few, soft effects; fast speech can take more."),
    (set(), "No speech? Then edit to the pictures: cuts, transitions, a few big words or icons about what is seen."),
]


def shape(keys) -> str:
    return "{\n" + ",\n".join(f'  "{k}": {SHAPE[k]}' for k in keys) + "\n}"


def parts(photos=(), stock: bool = False) -> list[str]:
    """What a plan can have for this user: B-roll only with a key for free clips, or with clips of their own."""
    return [k for k in SHAPE if k not in TEAM_ONLY and (k != "broll" or stock or any(p.startswith("clip-") for p in photos))]


def details(keys, photos=(), stock: bool = False) -> str:
    """The names and rules that belong to these parts of a plan."""
    keys = set(keys)
    clips, photos = [p for p in photos if p.startswith("clip-")], [p for p in photos if not p.startswith("clip-")]
    if keys == {"cam3d", "scenes"}:  # the 3D agent has its own scenes and rules
        text = "\n".join([*(t for about, t in _lists() if about == {"cam3d"}), f"ICONS: {', '.join(icons())}", f"LOGOS: {', '.join(pictures()[1])}"])
        text += "\n\nWhat makes it good:\n" + "\n".join(f"- {t}" for about, t in RULES if not about)
        return text + (f"\n- The user gave photos: {', '.join(photos)}. A card3d or device3d scene can show one: \"photo\": \"{photos[0]}\"." if photos else "")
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


OPTIONAL = ("fixes", "new_sounds", "cuts", "slow", "camera", "cam3d", "beats", "scenes", "broll", "big_words", "icons", "transitions", "sounds", "key", "speakers", "second", "zooms", "shorts")  # in this order: numbers may come from the fixes, sounds from new_sounds


def mend(plan: dict, test) -> int:
    """Take out of the plan only what test() refuses, one thing at a time, so that a slip doesn't lose the whole edit. Says how many things went. Raises PlanError if what is left can't be used either."""
    try:
        test(plan)
        return 0
    except PlanError:
        pass

    def fine(p: dict) -> bool:
        try:
            test(p)
            return True
        except PlanError:
            return False

    lists = {k: plan[k] for k in OPTIONAL if k in plan}
    good, gone = {k: v for k, v in plan.items() if k not in lists}, 0
    if not fine(good):
        for k in ("hook", "caption", "kit"):
            if k in good and fine({q: v for q, v in good.items() if q != k}):
                del good[k]
                gone += 1
                break
        else:
            if isinstance(good.get("look"), dict):  # a look needs its style; the rest has a usual value
                look = {k: v for k, v in good["look"].items() if k == "style"}
                for k, v in good["look"].items():
                    if k != "style":
                        if fine({**good, "look": {**look, k: v}}):
                            look[k] = v
                        else:
                            gone += 1
                good["look"] = look
        test(good)
    for k, items in lists.items():
        if not isinstance(items, list):
            gone += 1
            continue
        kept: list = []
        for one in items:
            if fine({**good, k: [*kept, one]}):
                kept.append(one)
            else:
                gone += 1
        if kept or not items:
            good[k] = kept
    test(good)
    plan.clear()
    plan.update(good)
    return gone


def _bare(text: str) -> list[str]:
    """The words without marks and capitals."""
    return [w for w in (re.sub(r"[^\w']", "", x).lower() for x in text.split()) if w]


def _digits(text: str) -> list[str]:
    return [n.replace(",", "") for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]


def check(plan: dict, words: list[dict], length: float, photos=(), typed: str = "") -> dict:
    """The plan with every time worked out in seconds. Raises PlanError with all mistakes at once. typed: what the user wrote, whose numbers may be shown like spoken ones."""
    wrong: list[str] = []
    if not isinstance(plan, dict):
        raise PlanError("The plan must be a JSON object.")
    spoken = " ".join([w["word"] for w in words] + [str(f.get("text", "")) for f in plan.get("fixes") or [] if isinstance(f, dict)]).lower()
    said_numbers = set(_digits(f"{spoken} {typed}"))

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

    def counted(o: dict) -> bool:
        """Does it name words by their position?"""
        w = o.get("words")
        return isinstance(w, list) and len(w) == 2 and all(isinstance(p, int) and not isinstance(p, bool) and 0 <= p < len(words) for p in w) and w[0] <= w[1]

    def seconds(v) -> bool:
        """Is this a time that was written where a word position belongs? That happens where hardly anybody speaks."""
        return isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= length + 1 and (v != int(v) or len(words) < 5)

    def moment(v, where: str) -> float | None:
        """When a word is said."""
        if isinstance(v, int) and not isinstance(v, bool) and 0 <= v < len(words):
            return words[v]["start"]
        if seconds(v):
            return min(float(v), length)
        position(v, where)
        return None

    def span(o: dict, where: str) -> tuple[float, float] | None:
        if "words" in o and not counted(o):
            w = o["words"]
            if "start" in o and "end" in o:
                o = {"start": o["start"], "end": o["end"]}
            elif isinstance(w, list) and len(w) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= length + 1 for v in w) and any(map(seconds, w)) and w[0] < w[1]:
                o = {"start": w[0], "end": w[1]}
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
                wrong.append(f"{where}: the number {n} is not among the spoken words or in the request. Take it out, or if it was said in words add \"said\" with those exact words")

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
    for k in ("highlight", "accent", "textColor", "trColor"):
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
    if given.get("feel") == "premium":
        look["feel"] = "premium"
    if (mood := {"beat": "upbeat"}.get(given.get("music"), given.get("music"))) in MUSIC:
        look["music"] = mood
    if given.get("frontY") is not None and (v := num(given, "frontY", 0.1, 0.92, "look")) is not None:
        look["frontY"] = v
    if given.get("set") in SETS:
        look["set"] = given["set"]
    look["behind"], look["clean"] = given.get("behind") is True, given.get("clean") is True

    caption = None
    if (style := plan.get("caption")) not in (None, {}, ""):
        if not isinstance(style, dict) or not isinstance(style.get("text"), dict):
            wrong.append('caption: needs "text" with the LETTERS of all words')
        else:  # the page checks every setting in it, see recipe.js
            caption = {k: v for k, v in style.items() if k in CAPTION_KEYS}
            look["behind"] = False
            for k in ("font", "textColor", "maxWords", "capSize"):  # the style decides these
                look.pop(k, None)

    fixes, taken = [], set()
    for where, o in items("fixes"):
        if not counted(o):
            wrong.append(f"{where}: needs words: [first, last]")
            continue
        a, b = o["words"]
        if isinstance(o.get("was"), str) and (was := _bare(o["was"])):  # a slip in counting would put it on the wrong word
            n, held = len(was), [_bare(w["word"]) for w in words]
            flat = lambda i: [x for w in held[i:i + n] for x in w]  # noqa: E731,B023
            if [x for w in held[a:b + 1] for x in w] != was and (spots := [i for i in range(max(0, a - 6), min(len(words) - n, a + 6) + 1) if flat(i) == was]):
                a = min(spots, key=lambda i: abs(i - a))
                b = a + n - 1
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

    speakers = [{"words": o["words"], "who": o["who"]} for where, o in items("speakers") if o.get("who") in (2, 3, 4) and counted(o)]
    second = [{"words": o["words"], "text": " ".join(o["text"].split())[:140]} for where, o in items("second") if isinstance(o.get("text"), str) and o["text"].strip() and counted(o)]
    hook = None
    if isinstance(o := plan.get("hook"), dict) and (s := span(o, "hook")):
        hook = {"start": round(max(0.0, s[0] - 0.06), 3), "end": round(min(length, s[1] + 0.18), 3)}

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
            for k in ("at", "over"):  # what tidy() worked out before
                if isinstance(v := o.get(k), list) and len(v) == 2 and all(isinstance(n, (int, float)) and not isinstance(n, bool) for n in v):
                    camera[-1][k] = v
    camera.sort(key=lambda o: o["start"])
    for a, b in zip(camera, camera[1:]):
        a["end"] = min(a["end"], b["start"])
    camera = [c for c in camera if c["end"] - c["start"] > 0.3]

    slow = []
    for where, o in items("slow"):
        if s := span(o, where):
            rate = o.get("rate") if isinstance(o.get("rate"), (int, float)) and not isinstance(o.get("rate"), bool) else 0.5
            slow.append({"start": s[0], "end": s[1], "rate": round(min(0.8, max(0.5, rate)), 2)})

    cam3d = []
    for where, o in items("cam3d"):
        if s := span(o, where):
            cam3d.append({"start": s[0], "end": s[1], "move": o["move"] if o.get("move") in DEPTH else "push"})

    def spot(v) -> list[float] | None:
        """A place in the picture, 0 to 1 from the left and the top."""
        return [round(min(1.0, max(0.0, n)), 3) for n in v] if isinstance(v, list) and len(v) == 2 and all(isinstance(n, (int, float)) and not isinstance(n, bool) for n in v) else None

    beats = []
    for where, o in items("beats"):
        if not counted(o):
            wrong.append(f"{where}: needs words: [first, last]")
        elif one_of(o.get("design"), list(DESIGNS), f"{where}.design"):
            a, b = o["words"]
            big = o.get("big")
            if big in ([], ""):
                big = None
            if big is not None and not (isinstance(big, list) and len(big) == 2 and all(isinstance(i, int) and not isinstance(i, bool) for i in big) and a <= big[0] <= big[1] <= b):
                wrong.append(f"{where}: big must be [first, last] inside its words {a} to {b}, or null")
                continue
            if big and big[1] - big[0] > 3:
                wrong.append(f"{where}: big has {big[1] - big[0] + 1} words, 3 at most")
                continue
            marks = []
            for n, m in enumerate(o.get("marks") if isinstance(o.get("marks"), list) else []):
                at, text = spot(m.get("at")) if isinstance(m, dict) else None, " ".join(str(m.get("text") or "").split())[:40] if isinstance(m, dict) else ""
                if at and m.get("type") in ("ring", "line", "label") and isinstance(m.get("word"), int) and a <= m["word"] <= b and (text or m["type"] != "label"):
                    if strange := [d for d in _digits(text) if d not in said_numbers]:
                        wrong.append(f"{where}.marks[{n}]: {', '.join(strange)} is not spoken")
                    marks.append({"type": m["type"], "word": m["word"], "at": at, **({"text": text} if m["type"] == "label" else {})})
            fly = o.get("flying") if isinstance(o.get("flying"), dict) else {}
            name = picture(fly.get("icon")) or ""  # a line icon is too thin to fly
            flying = {"word": fly["word"], "icon": name, "way": fly.get("way") if fly.get("way") in ("up", "down", "out") else "up"} if ":" in name and isinstance(fly.get("word"), int) and not isinstance(fly.get("word"), bool) and a <= fly["word"] <= b else None
            beats.append({"words": [a, b], "design": o["design"], "side": "left" if o.get("side") == "left" else "right", "big": big, **({"show": show} if (show := spot(o.get("show"))) else {}), **({"marks": marks[:3]} if marks else {}), **({"flying": flying} if flying else {})})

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

    def design(o: dict, s: tuple[float, float], where: str) -> dict | None:
        """A scene that Claude built out of layers. What can't be used is left out; the page checks everything again, see recipe.js.
        Every time in it is made one from the beginning of the scene."""
        long = s[1] - s[0]

        def when(q: dict, word: str, at: str, other=None):
            w, t = q.get(word), q.get(at)
            if isinstance(w, int) and not isinstance(w, bool) and 0 <= w < len(words):
                t = words[w]["start"] - s[0]
            return round(min(long, max(0.0, float(t))), 3) if isinstance(t, (int, float)) and not isinstance(t, bool) else other

        def numbers(q: dict, limits: dict) -> dict:
            return {k: round(min(hi, max(lo, float(q[k]))), 4) for k, (lo, hi) in limits.items() if isinstance(q.get(k), (int, float)) and not isinstance(q[k], bool)}

        paint = lambda c: isinstance(c, str) and (c in ("main", "ink", "soft", "panel", "bg", "on") or re.fullmatch(r"#[0-9a-fA-F]{6}", c))  # noqa: E731
        move = {"x": (-1.5, 1.5), "y": (-1.5, 1.5), "w": (0.005, 3), "h": (0.005, 3), "size": (0.01, 1.2), "scale": (0, 5), "rotate": (-360, 360), "opacity": (0, 1), "value": (0, 1)}
        out = []
        for q in o.get("items") if isinstance(o.get("items"), list) else []:
            if not isinstance(q, dict) or q.get("type") not in DESIGN_TYPES:
                continue
            one = {"type": q["type"], **numbers(q, {k: v for k, v in move.items() if k != "scale"} | {"x2": (-1.5, 1.5), "y2": (-1.5, 1.5), "thick": (0.001, 0.2), "radius": (0, 1), "shadow": (0, 1), "glow": (0, 1)}),
                   "enter": q["enter"] if q.get("enter") in DESIGN_ENTERS else "fade", "at": min(max(0.0, long - 0.4), when(q, "word", "at", 0.0)), **(numbers(q, {"time": (0.05, 3)}) or {"time": 0.55})}
            for k in ("color", "border"):
                if paint(q.get(k)):
                    one[k] = q[k]
            if isinstance(q.get("gradient"), list) and len(q["gradient"]) >= 2 and all(map(paint, q["gradient"])):
                one["gradient"] = q["gradient"][:4]
            if q["type"] == "text":
                if not str(q.get("text") or "").strip():
                    continue
                one |= {"text": str(q["text"])[:200], "weight": "normal" if q.get("weight") == "normal" else "bold", "align": q["align"] if q.get("align") in ("left", "right") else "center"}
                if q.get("font") in FONTS:
                    one["font"] = q["font"]
            if q["type"] in ("picture", "icon"):
                name = picture(q.get("art") or q.get("icon"))
                if not name:
                    continue
                one |= {"type": "picture", "art": name} if ":" in name else {"type": "icon", "icon": name}
            if q["type"] == "path":
                if not (isinstance(q.get("d"), str) and len(q["d"]) <= 1500 and re.fullmatch(r"\s*[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]+", q["d"])):
                    continue
                one |= {"d": q["d"], "filled": q.get("filled") is True}
            if (gone := when(q, "until_word", "until")) is not None and gone > one["at"] + 0.2:
                one["until"] = gone
            steps = [{"at": t, **n, **numbers(p, {"time": (0.05, 3)})} for p in (q.get("to") if isinstance(q.get("to"), list) else [])[:12]
                     if isinstance(p, dict) and (t := when(p, "word", "at")) is not None and (n := numbers(p, move))]
            if steps:
                one["to"] = steps
            if q["type"] == "cursor":
                clicks = [when({"w": w}, "w", "-") for w in q.get("click_words") or [] if isinstance(w, int)] if isinstance(q.get("click_words"), list) else q.get("clicks")
                if clicks := [c for c in clicks or [] if isinstance(c, (int, float))][:12]:
                    one["clicks"] = clicks
            out.append(one)
        if len(out) < 2:
            wrong.append(f"{where}: a design scene needs at least two items, written as shown in DESIGNED SCENES")
            return None
        cam = [{"at": t, "x": 0.0, "y": 0.0, "zoom": 1.0, **numbers(c, {"x": (-1, 1), "y": (-1, 1), "zoom": (0.5, 3)})} for c in (o.get("camera") if isinstance(o.get("camera"), list) else [])[:8]
               if isinstance(c, dict) and (t := when(c, "word", "at")) is not None]
        texts = [re.sub(r"(?<![\d.,])\d(?![\d.,])", "", q["text"]) for q in out if q["type"] == "text"]  # 1, 2, 3 may count the steps
        spoken_numbers(o, texts, where)
        return {"name": str(o.get("name") or "Designed scene")[:60], "over": o.get("over") is True, **numbers(o, {"dim": (0, 0.6)}), "items": out[:40], **({"camera": cam} if cam else {})}

    scenes = []
    for where, o in items("scenes"):
        s = span(o, where)
        if not one_of(o.get("tpl"), list(TEMPLATES), f"{where}.tpl"):
            continue
        _, need, can = TEMPLATES[o["tpl"]]
        scene = {"tpl": o["tpl"], **extras(o, where), **color(o, "bg", where), "behind": o.get("behind") is True}
        if o["tpl"] == "design":
            if s and (made := design(o, (s[0], min(length, max(s[1], s[0] + 1.2))), where)):
                scenes.append({**scene, "behind": False, **made, "start": s[0], "end": min(length, max(s[1], s[0] + 1.2))})
            continue
        if o.get("theme") is not None and one_of(o["theme"], THEMES, f"{where}.theme"):
            scene["theme"] = o["theme"]
        if o.get("back") == "plain":
            scene["back"] = "plain"
        if o.get("said"):
            scene["said"] = str(o["said"])
        if o["tpl"] in FROM_VIDEO and isinstance(o.get("at"), (int, float)) and not isinstance(o["at"], bool):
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
            elif k == "icon" and o["tpl"] == "object3d":
                if name := picture(v):
                    scene[k] = name
                else:
                    wrong.append(f"{where}: there is no icon {v}")
            elif k == "icon":
                if one_of(v, icons(), f"{where}.icon"):
                    scene[k] = v
            elif k == "device":
                scene[k] = v if v in ("phone", "tablet", "laptop") else "phone"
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
        if o["tpl"] in REAL3D:
            scene |= {"material": o["material"] if o.get("material") in MATERIALS else "gloss", "cam3d": o["cam3d"] if o.get("cam3d") in VIEWS3D else "orbit", "behind": False}
        spoken_numbers(o, [str(scene.get(k, "")) for k in ("text", "sub", "lines", "values")], where)
        if s:
            if o["tpl"] in FROM_VIDEO:
                scene.setdefault("at", s[0])
            scenes.append({**scene, "start": s[0], "end": min(length, max(s[1], s[0] + 1.2))})
    scenes.sort(key=lambda o: o["start"])
    for a, b in zip(scenes, scenes[1:]):
        if b["start"] < a["end"] - 0.8:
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
            one = {"search": " ".join(o["search"].split())[:80], **({"photo": True} if o.get("photo") is True else {})}
        else:
            wrong.append(f"{where}: needs search or clip")
        if o.get("way") == "room" and one:
            one["way"] = "room"
        if one and (thing := spot(o.get("thing"))):
            one["thing"] = thing
        if s and one:
            broll.append({**one, "start": s[0], "end": min(length, s[0] + 6, max(s[1], s[0] + 1.2))})
    broll.sort(key=lambda o: o["start"])
    for a, b in zip(broll, broll[1:]):
        a["end"] = min(a["end"], b["start"])
    # a scene has the screen to itself, and so has a clip against icons
    broll = [b for b in broll if b["end"] - b["start"] > 0.5 and not any(b["start"] < s["end"] and b["end"] > s["start"] for s in scenes if not s.get("over"))]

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
        name, shapes = picture(o.get("icon")), drawing(o.get("draw"))
        ok = bool(name or shapes)  # one that nobody knows is left out: not worth asking again
        if "word" in o:
            s = (max(0.0, t - 0.1),) * 2 if (t := moment(o["word"], where)) is not None else None
        else:
            s = span(o, where)
        text = str(o.get("text") or "").strip()
        spoken_numbers(o, [text], where)
        if ok and s:
            place = {k: min(0.9, max(0.1, float(o[k]))) for k in ("x", "y") if isinstance(o.get(k), (int, float))}
            cards.append({"icon": name or "drawn", **({} if name else {"draw": shapes}), "text": text, "start": s[0], "end": min(length, max(s[1], s[0] + 1.6)), "behind": o.get("behind") is True, **extras(o, where), **place})
    cards.sort(key=lambda o: o["start"])
    for a, b in zip(cards, cards[1:]):
        a["end"] = min(a["end"], max(a["start"] + 0.5, b["start"]))
    # a scene has the screen to itself; a card that comes well before it goes in time
    for c in cards:
        c["end"] = min([c["end"], *(s["start"] for s in [*scenes, *broll] if c["start"] + 0.8 <= s["start"] < c["end"])])
    cards = [c for c in cards if not any(c["start"] < s["end"] and c["end"] > s["start"] + 0.2 for s in [*scenes, *broll])]

    made = {}  # by the name that Claude gave it, and by the one it has in the editor
    for where, o in items("new_sounds"):
        if one := new_sound(o):
            made[str(o.get("name"))] = made[one["id"]] = one

    def sounding(name: str) -> dict:
        return {"sound": made[name]["id"], "made": {k: made[name][k] for k in ("label", "layers")}} if name in made else {"sound": name}

    kit = {k: sounding(v) for k, v in plan["kit"].items() if k in ("scenes", "big_words", "icons", "broll") and isinstance(v, str) and (v in SOUNDS or v in made)} if isinstance(plan.get("kit"), dict) else {}
    sounds = []
    for where, o in items("sounds"):
        ok = one_of(o.get("sound"), [*SOUNDS, *made], f"{where}.sound")
        if "word" in o:
            at = moment(o["word"], where)
        else:
            at = num(o, "at", 0, length, where)
        vol = 0.35 if o.get("vol") is None else num(o, "vol", 0.05, 0.8, where)
        if ok and at is not None and vol is not None:
            at = min(at, max(0.0, length - 0.3))
            sounds.append({**sounding(o["sound"]), "vol": vol, "start": at, "end": min(length, at + 0.3)})  # the editor gives it its full length

    if wrong:
        raise PlanError("The plan needs these corrections:\n- " + "\n- ".join(dict.fromkeys(wrong)))
    return {"about": about.strip(), "look": look, "fixes": fixes, "key": key, "cuts": merged, "transitions": transitions, "camera": camera, "beats": beats, **({"cam3d": cam3d} if cam3d else {}), **({"slow": slow} if slow else {}), **{k: v for k, v in (("speakers", speakers), ("second", second), ("hook", hook)) if v},
            "scenes": scenes, "big_words": big, "broll": broll, "icons": cards, "sounds": sounds, **({"caption": caption} if caption else {}), **({"kit": kit} if kit else {})}
