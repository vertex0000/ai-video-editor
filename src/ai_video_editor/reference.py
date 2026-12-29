"""A video the user likes: measures how it is edited and picks pictures of it, so that Claude can edit another video the same way.

Everything here happens on this computer and costs nothing. Claude sees the result together with the user's own video, in the
one request that makes the edit. Nothing of the liked video ends up in the edit: no footage, no music, no words.
"""

from __future__ import annotations

import io
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urlsplit

import av
import numpy as np
from PIL import Image

from .beats import HOP, N, RATE, _onsets, find_beats
from .plan import PlanError
from .watch import _sheets, _sound, _upright

LONGEST = 180  # seconds that are looked at; the manner of a longer video shows well before that
LOOKS = 15  # a second
MOST_BYTES = 1_000_000_000
VIDEO = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}
# These say in their terms that apps may not fetch their videos, or show them only to people who are signed in. We don't try.
CLOSED = {"instagram": "Instagram", "youtube": "YouTube", "youtu": "YouTube", "pinterest": "Pinterest", "pin": "Pinterest", "tiktok": "TikTok",
          "facebook": "Facebook", "fb": "Facebook", "twitter": "X", "x": "X", "threads": "Threads", "snapchat": "Snapchat"}
HOW = "Save the video with the site's own Download button if it has one, or record it from the screen (Windows: Snipping Tool, Record), then choose that file under \"Make it like a video you liked\"."


# ---------- links ----------
def closed(link: str) -> str | None:
    """The name of the site if its videos can't be read by link."""
    parts = (urlsplit(link).hostname or "").lower().split(".")
    if len(parts) > 3 or (len(parts) == 3 and parts[1] not in ("co", "com")):  # www.instagram.com, in.pinterest.com, m.youtube.com
        parts = parts[1:]
    return CLOSED.get(parts[0]) if len(parts) > 1 else None


def _refuse_closed(link: str) -> None:
    if site := closed(link):
        raise ValueError(f"{site} doesn't let apps read its videos, so this link can't be used. {HOW}")


def fetch(link: str, folder: Path, on_status=lambda text, value=None: None) -> tuple[Path, str]:
    """Load a link that leads straight to a video file. Returns (the file, its name)."""
    link = link.strip()
    if urlsplit(link).scheme not in ("http", "https") or not urlsplit(link).hostname:
        raise ValueError("That is not a link. It has to begin with https://")
    _refuse_closed(link)
    not_a_file = f"This link leads to a page, not to a video file, so there is nothing to study. {HOW}"
    try:
        with urllib.request.urlopen(urllib.request.Request(link, headers={"User-Agent": "video-editor"}), timeout=30) as page:
            _refuse_closed(page.url)  # a short link can lead there
            name = Path(unquote(urlsplit(page.url).path)).name or "video.mp4"
            kind, size = page.headers.get_content_type(), int(page.headers.get("Content-Length") or 0)
            if not kind.startswith("video/") and not (kind in ("application/octet-stream", "binary/octet-stream") and Path(name).suffix.lower() in VIDEO):
                raise ValueError(not_a_file)
            if size > MOST_BYTES:
                raise ValueError("This video is larger than 1 GB. A short piece of it is enough.")
            path, done = folder / f"liked{Path(name).suffix.lower() if Path(name).suffix.lower() in VIDEO else '.mp4'}", 0
            with path.open("wb") as f:
                while part := page.read(1 << 18):
                    done += len(part)
                    if done > MOST_BYTES:
                        raise ValueError("This video is larger than 1 GB. A short piece of it is enough.")
                    f.write(part)
                    on_status("Loading the video you liked", done / size if size else None)
    except urllib.error.HTTPError as err:
        raise ValueError(f"The site didn't give out this video (error {err.code}). {HOW}") from None
    except (urllib.error.URLError, TimeoutError) as err:
        raise ValueError(f"The link could not be opened: {getattr(err, 'reason', err)}") from None
    if size and done < size:
        raise ValueError("The connection broke off while the video was loading. Try once more.")
    return path, name


# ---------- measuring ----------
def _look(path: str) -> tuple[np.ndarray, np.ndarray, float, float]:
    """Small pictures, 15 a second. Returns (pictures, their times, the time of the first frame, the length of the video)."""
    small, times, first, due = [], [], None, 0.0
    with av.open(path) as f:
        if not f.streams.video:
            raise ValueError("The video you liked has no picture in it.")
        stream = f.streams.video[0]
        stream.thread_type = "AUTO"
        length = float(f.duration or 0) / av.time_base
        for frame in f.decode(stream):
            if frame.time is None:
                continue
            first = frame.time if first is None else first
            t = frame.time - first
            if t > LONGEST:
                break
            if t + 1e-6 < due:
                continue
            due = max(due + 1 / LOOKS, t)
            k = 96 / max(frame.width, frame.height)
            img = frame.reformat(width=max(2, round(frame.width * k)), height=max(2, round(frame.height * k)), format="rgb24").to_ndarray()
            turn = round((getattr(frame, "rotation", 0) or 0) / 90) % 4
            small.append(np.rot90(img, turn) if turn else img)
            times.append(t)
    if len(small) < 5:
        raise ValueError("The video you liked is too short to see how it is edited.")
    small = [s for s in small if s.shape == small[0].shape]
    return np.stack(small), np.array(times[:len(small)]), first, max(length, times[-1])


def _jumps(small: np.ndarray) -> np.ndarray:
    """How different each picture is from the one before, 0 to 1."""
    return np.array([0.0, *(float(np.abs(b.astype(np.int16) - a).mean()) / 255 for a, b in zip(small, small[1:]))])


def _area(small: np.ndarray, jumps: np.ndarray) -> tuple[float, float, float, float]:
    """Where the video itself is, for a recording of a screen: the part that changes, when all around it is still and plain."""
    whole = (0.0, 0.0, 1.0, 1.0)
    some = small[::max(1, len(small) // 200)].mean(3)
    moves = some.std(0) > 5
    rows, cols = np.flatnonzero(moves.mean(1) > 0.12), np.flatnonzero(moves.mean(0) > 0.12)
    if len(rows) < 8 or len(cols) < 8 or (jumps > 0.04).sum() < 2:
        return whole
    h, w = moves.shape
    top, bottom, left, right = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    if (bottom - top) * (right - left) > 0.92 * h * w:
        return whole
    outside = np.ones((h, w), bool)
    outside[top:bottom, left:right] = False
    middle = np.median(some, 0)
    steps = np.abs(np.diff(middle, axis=1, prepend=middle[:, :1]))[outside]
    if (steps > 4).mean() > 0.3:  # a real picture that happens to be still, not a page or a black edge
        return whole
    return left / w, top / h, right / w, bottom / h


def _changes(small: np.ndarray, times: np.ndarray, jumps: np.ndarray) -> list[dict]:
    """Every change of picture: { at, kind }. kind: cut, flash, black, dissolve or move (a whip, a zoom and the like, over several pictures)."""
    n, light = len(small), small.reshape(len(small), -1).mean(1) / 255
    out, i = [], 1
    while i < n:
        near = np.r_[jumps[max(1, i - 8):max(1, i - 2)], jumps[i + 3:i + 9]]
        usual = float(np.median(near)) if len(near) else 0.0
        if jumps[i] > max(0.075, 3 * usual):
            last = i
            while last + 1 < n and jumps[last + 1] > max(0.05, 2 * usual) and last - i < 9:
                last += 1
            a, b = max(0, i - 2), min(n - 1, last + 2)
            sides = light[max(0, a - 2)], light[min(n - 1, b + 2)]
            kind = "cut"
            if light[a:b + 1].max() > max(sides) + 0.18:
                kind = "flash"
            elif light[a:b + 1].min() < min(0.06, min(sides) - 0.12):
                kind = "black"
            elif last - i >= 2:
                kind = "move"
            most = i + int(np.argmax(jumps[i:last + 1]))
            out.append({"at": round(float(times[most]), 2), "kind": kind})
            i = last + 3
            continue
        i += 1
    # a dissolve has no jump: half way through, the picture is the mix of both
    for i in range(6, n - 6, 3):
        if any(abs(c["at"] - times[i]) < 0.8 for c in out):
            continue
        a, m, b = (small[j].astype(np.float32) for j in (i - 6, i, i + 6))
        far = np.abs(b - a).mean()
        if far > 28 and np.abs(m - (a + b) / 2).mean() < 0.16 * far:
            out.append({"at": round(float(times[i]), 2), "kind": "dissolve"})
    one: list[dict] = []
    for c in sorted(out, key=lambda c: c["at"]):
        if one and c["at"] - one[-1]["at"] < 0.4 and (c["kind"], one[-1]["kind"]) != ("cut", "cut"):  # both ends of one flash or whip
            one[-1]["kind"] = c["kind"] if one[-1]["kind"] == "cut" else one[-1]["kind"]
        else:
            one.append(c)
    return one


def _sound_facts(sound: np.ndarray, changes: list[dict]) -> list[str]:
    if len(sound) < RATE or float(np.sqrt((sound ** 2).mean())) < 1e-3:
        return ["Sound: none"]
    out, at = [], [c["at"] for c in changes]
    bpm, beats = find_beats(sound)
    if beats:
        gap = 60 / bpm
        on = [t for t in at if min(abs(t - b) for b in beats) < 0.1]
        chance = min(1.0, 0.2 / gap)
        follows = len(at) >= 4 and len(on) / len(at) > chance + 0.25
        out.append(f"Music: a steady beat, {bpm} a minute. {len(on)} of {len(at)} changes of picture are on a beat" + (", so the edit follows the music" if follows else ", so the edit does not follow the music"))
    else:
        out.append("Music: no steady beat was found")
    on = _onsets(sound)
    if on is not None and len(at) >= 4:
        hit = lambda t: on[max(0, int((t - 0.08) * RATE / HOP)):int((t + 0.12) * RATE / HOP) + 1].max(initial=0) > 3  # noqa: E731
        usual = np.mean([hit(t) for t in np.arange(0.2, (len(sound) - N) / RATE - 0.2, 0.1)])
        share = np.mean([hit(t) for t in at])
        if share > 0.5 and share > usual + 0.25:
            out.append(f"Something is heard starting at {share:.0%} of the changes of picture (elsewhere {usual:.0%}): sound effects or strong beats land on them")
    return out


# ---------- pictures ----------
def _grab(path: str, first: float, times: list[float], area: tuple, size: tuple[int, int]) -> list[tuple[float, Image.Image]]:
    out = []
    with av.open(path) as f:
        stream = f.streams.video[0]
        stream.thread_type = "AUTO"
        before = None
        for t in sorted(times):
            if before is None or t < before or t - before > 2:  # otherwise it is quicker to go on from here
                f.seek(max(0, int((t + first) * av.time_base)))
                frames = f.decode(stream)
            for frame in frames:
                if frame.time is not None and frame.time - first >= t - 0.02:
                    img = _upright(frame)
                    w, h = img.size
                    img = img.crop((round(area[0] * w), round(area[1] * h), round(area[2] * w), round(area[3] * h)))
                    img.thumbnail(size)
                    out.append((t, img))
                    before = frame.time - first
                    break
            else:
                before = None  # past the end
    return out


def _evenly(items: list, most: int) -> list:
    return items if len(items) <= most else [items[round(i * (len(items) - 1) / (most - 1))] for i in range(most)]


def _strips(path: str, first: float, moments: list[tuple[str, list[float]]], area: tuple) -> bytes:
    """One row of pictures shortly after each other for every moment, to see how something moves."""
    rows = [(what, _grab(path, first, times, area, (260, 300))) for what, times in moments]
    rows = [(what, r) for what, r in rows if r]
    w, h = rows[0][1][0][1].size
    sheet = _sheets([(t, img.resize((w, h))) for _, r in rows for t, img in (r + [r[-1]] * 6)[:6]], cols=6, rows=len(rows))
    return sheet[0]


def _montage(pictures: list[Image.Image]) -> bytes:
    """Many small pictures in one, for its colours."""
    small = [p.resize((96, 96)) for p in pictures]
    cols = 4
    out = Image.new("RGB", (cols * 96, len(small) // cols * 96))
    for i, p in enumerate(small[:len(small) // cols * cols]):
        out.paste(p, (i % cols * 96, i // cols * 96))
    data = io.BytesIO()
    out.save(data, "JPEG", quality=90)
    return data.getvalue()


def study(path: str, name: str, on_status=lambda text, value=None: None) -> dict:
    """Returns { name, facts (text for Claude), short (one line for the user), sheets (JPEG bytes), colours (JPEG bytes) }."""
    on_status("Studying how the video you liked is edited")
    try:
        small, times, first, length = _look(path)
    except av.FFmpegError as err:
        raise ValueError(f"The video you liked could not be opened: {err.strerror}") from None
    area = _area(small, _jumps(small))
    h, w = small.shape[1:3]
    small = small[:, round(area[1] * h):round(area[3] * h), round(area[0] * w):round(area[2] * w)]
    jumps = _jumps(small)
    changes = _changes(small, times, jumps)
    seen = float(times[-1])
    on_status("Listening to the video you liked")
    sound = _sound(path)[:int(LONGEST * RATE)]
    heard = _sound_facts(sound, changes)

    edges = [0.0, *[c["at"] for c in changes], seen]
    shots = [b - a for a, b in zip(edges, edges[1:])]
    kinds = Counter(c["kind"] for c in changes)
    names = {"cut": "plain cuts", "flash": "through a white flash", "black": "through black", "dissolve": "dissolves", "move": "over several frames (a whip, zoom, slide or similar; see the strips)"}
    upright = small.shape[1] > small.shape[2]
    facts = [
        f"Length {length:.1f} s" + (f" (the first {LONGEST} s were studied)" if length > LONGEST + 1 else "") + f", {'upright' if upright else 'wide or square'}",
        f"Changes of picture: {len(changes)}, that is {len(changes) / seen * 10:.1f} in 10 s; in the first 3 s: {sum(c['at'] <= 3 for c in changes)}. A shot lasts {np.median(shots):.1f} s in the middle, {min(shots):.1f} to {max(shots):.1f} s in all" if changes else "Changes of picture: none, it is one shot",
        *([f"Their kinds: {', '.join(f'{v} {names[k]}' for k, v in kinds.most_common())}", "Times: " + " ".join(f"{c['at']:g}{'' if c['kind'] == 'cut' else '(' + c['kind'] + ')'}" for c in changes[:90])] if changes else []),
        *heard,
        "Measured by a program, which can miss a change or take a fast movement for one. You cannot hear the video.",
    ]

    on_status("Choosing pictures of the video you liked")
    middles = [a + (b - a) * 0.6 for a, b in zip(edges, edges[1:]) if b - a > 0.25] or [seen / 2]
    even = [seen * (i + 0.5) / 20 for i in range(20)]
    picks = _evenly(middles, 20)
    if len(picks) < 20:  # long shots: more pictures of them, because titles come and go inside a shot
        picks += [t for t in even if all(abs(t - p) > seen / 30 for p in picks)][:20 - len(picks)]
    pictures = _grab(path, first, sorted(picks), area, (420, 460))
    if not pictures:
        raise ValueError("The video you liked could not be read.")
    special = [c for c in changes if c["kind"] != "cut"] or changes
    moments = [("change", [min(seen, max(0, c["at"] + d)) for d in (-0.2, -0.07, 0, 0.07, 0.2, 0.4)]) for c in _evenly(special, 2)]
    calm = sorted(zip(edges, edges[1:]), key=lambda s: s[0] - s[1])[:3]  # the longest shots: how words and graphics come in
    moments += [("inside", [min(seen, a + min(b - a, 1.6) * k + (b - a - min(b - a, 1.6)) * 0.4) for k in (0.05, 0.22, 0.39, 0.56, 0.73, 0.9)]) for a, b in sorted(calm)]
    sheets = [*_sheets(pictures), _strips(path, first, moments, area)]
    short = [f"{len(changes) / seen * 60:.0f} picture changes a minute" if changes else "one long shot"]
    short += [heard[0].split(".")[0].removeprefix("Music: ")] if heard[0].startswith("Music: a") else []
    return {"name": name, "facts": "\n".join(facts), "short": ", ".join(short), "sheets": sheets, "changes": len(changes) / seen,
            "strips": len([m for m in moments if m[0] == "change"]), "colours": _montage([p for _, p in _evenly(pictures, 16)] if len(pictures) >= 4 else [pictures[0][1]] * 4)}


# ---------- what Claude is told ----------
def lay_out(ref: dict, folder: str) -> str:
    names = [f"liked-{i}.jpg" for i in range(1, len(ref["sheets"]) + 1)]
    for name, data in zip(names, ref["sheets"]):
        Path(folder, name).write_bytes(data)
    rows = ref["strips"]
    return (f"Pictures of the liked video, each with its time: {', '.join(names)}. In the last one every row is one moment, a fraction of a second between the pictures: "
            + (f"the first {'row shows a change' if rows == 1 else f'{rows} rows show a change'} of picture, the others how words and graphics move inside a shot." if rows else "how words and graphics move inside a shot."))


def brief(ref: dict, folder: str, length: float, again: bool = False, part: bool = False) -> str:
    """What make_plan adds to its request. part: for one agent of a team, whose answer has no "like". again: the edit was already made this way and the user wants something changed."""
    pictures = lay_out(ref, folder)
    answer = """Add one more part to the JSON:
  "like": {"same": "what you took over, in one or two short sentences", "different": "what of the liked video this editor can't do or this material doesn't allow, plainly; empty if nothing", "caps": true or false for captions in capitals, "glow": 0-1 around the captions, "colour": 0-1 how strongly the picture gets the liked video's colours}
Write "same" and "different" in the language of "about". The colours are matched by a program from the pictures; you only choose how much: about 0.7 when the liked video has a grade of its own and this one can carry it, 0 when they already look alike or it would spoil skin or a product's real colour."""
    if part:
        answer = "Follow this only as far as your own part goes; the others do theirs."
    if again:
        return f"The edit follows another video that the user likes. What was measured in it:\n{ref['facts']}\n{pictures} Read them only if the wish is about that video." + ("" if part else f"\n\n{answer}\nCopy \"like\" from the plan before where nothing about it changes.")
    pace = ref["changes"] * length
    return f"""THE LIKED VIDEO. The user wants this video edited in the same manner as another one that they like. Read its pictures too, then match it as closely as this editor allows. This comes before your own taste and before the usual amounts named above.

{pictures}

What was measured in it:
{ref['facts']}

Work out how it is made, then do the same here:
- Pace: over this video's length its rhythm comes to about {pace:.0f} changes of picture. Reach a similar rhythm with cuts, transitions, scenes and, where they are offered, clips over the video, as far as the speech allows. A plain cut inside one unbroken shot can't be seen, so there a transition, a zoom or a scene has to carry the rhythm. If the liked video is calm, stay as calm.
- Opening: does it start with a title, a question, a fast run of shots? Open the same way.
- Captions: whether there are any, words at a time (maxWords), place, size, colours read off the pictures as hex, the font and style nearest to it, whether one word stands out. If it has no captions, take the quietest style and say so in "different".
- Titles and graphics: which kinds, how often, how large, in which colours. Take the nearest template and give it their colours. If it has none, add none.
- Transitions: the nearest kinds, as often as there, with a matching length and colour. If it has only plain cuts, add none.
- Sound: effects as dense as the pictures suggest, on the beat of this video's own music if the liked one follows its music.
Where "looks" are offered, you may "use" a ready caption, text, scene or transition that comes closer than what a plan can say. Don't "make" a new one unless the user asks for it, because that costs them another request, and leave the colours to the program.
Take over the manner only. Its words, names, numbers, logos and claims never go into this edit; every text comes from the user's own video.

{answer}"""


def check(plan: dict) -> dict:
    """The "like" part of a plan, made safe. Raises PlanError with what is wrong."""
    got = plan.get("like")
    if not isinstance(got, dict) or not isinstance(got.get("same"), str) or not got["same"].strip():
        raise PlanError('"like" is missing. It needs "same", "different", "caps", "glow" and "colour".')
    number = lambda k: min(1.0, max(0.0, float(got[k]))) if isinstance(got.get(k), (int, float)) and not isinstance(got[k], bool) else None  # noqa: E731
    return {"same": got["same"].strip(), "different": str(got.get("different") or "").strip(), "colour": number("colour") or 0.0, "glow": number("glow"),
            "caps": got["caps"] if isinstance(got.get("caps"), bool) else None}

