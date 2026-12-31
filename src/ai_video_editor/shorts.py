"""A long video into several Shorts. One request to the AI picks the moments and edits all of them."""

from __future__ import annotations

import tempfile

from . import skills
from .brain import MATERIAL, asker, ask_json, lay_out, name_of
from .live import Agent, Live
from .plan import TIMES, PlanError, check, details, parts, shape

OWN = ("look", "key", "cuts", "scenes", "big_words", "broll", "icons", "sounds")  # what each Short decides for itself

PICK = """You cut Shorts out of a long video: upright clips (9:16) for Reels, YouTube Shorts and TikTok. First understand the whole video. Then pick the %d best moments and edit each as a clip that works alone.

A good Short
- is one complete thought: somebody who never saw the video understands it, and it doesn't stop halfway
- opens with its strongest sentence; start right on it, without greetings or "so, as I said"
- has something in it: a surprise, a useful tip, a strong opinion, a story with its end, a good joke
- lasts 15 to %d seconds after its cuts. Pick fewer when there aren't that many good moments; never fill up, and never use a moment twice.

%s

Answer with this JSON:
{
  "about": "1 or 2 plain sentences for the user: what the video is about and how you picked. In the language the user uses with you, else the video's.",
  "look": %s,
  "fixes": %s,
  "shorts": [{"title": "what the clip is about, for the user, up to 8 words", "why": "one short sentence: why people keep watching", "words": [first, last], ...and any of its own parts:
%s
  }]
}

"look" is for all of them; a Short only has its own "look" where something differs, above all "focus" when its speaker sits elsewhere in the picture. The wide video is cropped to upright, so only about a third of its width is seen: get "focus" right from the pictures. "fixes" are only needed inside the Shorts. All parts of a Short lie inside its "words". Put the Shorts in the order you recommend them. Keep effects few: a key word per caption, at most one or two scenes, and what the speech calls for.

%s"""


def _whole(answer: dict, one: dict, seen: dict) -> tuple[dict, float, float]:
    """One Short as a plan for the full video: everything before and after it is cut. Also gives where it begins and ends."""
    words, given = seen["words"], one.get("words")
    if not (isinstance(given, list) and len(given) == 2 and all(isinstance(p, int) and not isinstance(p, bool) and 0 <= p < len(words) for p in given) and given[0] < given[1]):
        raise PlanError(f"words must be [first, last], positions from 0 to {len(words) - 1}")
    first, last = given
    # a little air around the speech, but nothing of the words before and after
    begin = max(words[first]["start"] - 0.15, words[first - 1]["end"] if first else 0.0, 0.0)
    end = min(words[last]["end"] + 0.35, words[last + 1]["start"] if last + 1 < len(words) else seen["length"], seen["length"])
    begin, end = min(begin, words[first]["start"]), max(end, words[last]["end"])
    looks = [look for look in (answer.get("look"), one.get("look")) if isinstance(look, dict)]
    fixes = [f for f in answer.get("fixes") or [] if isinstance(f, dict) and isinstance(f.get("words"), list) and len(f["words"]) == 2 and all(isinstance(p, int) and first <= p <= last for p in f["words"])]
    around = [{"start": a, "end": b} for a, b in ((0.0, begin), (end, seen["length"])) if b - a > 0.05]
    own = one.get("cuts") or []
    if not isinstance(own, list):
        raise PlanError("cuts must be a list")
    plan = {k: one[k] for k in OWN if one.get(k) and k not in ("look", "cuts")}
    return plan | {"about": str(one.get("why") or one.get("title") or "Short"), "look": {k: v for look in looks for k, v in look.items()}, "fixes": fixes, "cuts": [*own, *around]}, begin, end


def split_shorts(answer: dict, seen: dict, most: int) -> list[dict]:
    """[{ title, why, start, length, raw }]. Raises PlanError with all mistakes at once."""
    shorts = answer.get("shorts")
    if not isinstance(shorts, list) or not shorts or not all(isinstance(s, dict) for s in shorts):
        raise PlanError('"shorts" must be a list with at least one Short.')
    out, wrong = [], []
    for i, one in enumerate(shorts):
        where = f"shorts[{i}]"
        try:
            raw, begin, end = _whole(answer, one, seen)
            plan = check(raw, seen["words"], seen["length"], list(seen.get("photos") or {}), seen.get("typed", ""))
        except PlanError as err:
            wrong += [f"{where}: {line.removeprefix('- ')}" for line in str(err).split("\n") if not line.startswith("The plan needs")]
            continue
        length = seen["length"] - sum(c["end"] - c["start"] for c in plan["cuts"])
        if not 5 <= length <= most * 1.15:
            wrong.append(f"{where}: lasts {length:.0f} s after its cuts, it must be 15 to {most} s")
        for k in ("scenes", "big_words", "broll", "icons", "sounds"):
            if any(o["end"] <= begin or o["start"] >= end for o in plan[k]):
                wrong.append(f"{where}: something in {k} is outside of its words")
        if not isinstance(one.get("title"), str) or not one["title"].strip():
            wrong.append(f"{where}: needs a title")
        else:
            out.append({"title": one["title"].strip()[:90], "why": str(one.get("why") or ""), "start": round(begin, 2), "length": round(length, 1), "raw": raw, "words": one["words"]})
    if wrong:
        raise PlanError("The plan needs these corrections:\n- " + "\n- ".join(dict.fromkeys(wrong)))
    return out


def make_shorts(seen: dict, count: int, most: int, wish: str = "", on_status=lambda text: None, live: Live | None = None, ai: str = "claude") -> tuple[str, list[dict]]:
    """Returns what Claude says about it, and the Shorts as split_shorts gives them."""
    if len(seen["words"]) < 20:
        raise RuntimeError("Shorts are picked from what is said, and hardly any words were heard in this video.")
    name, photos, stock = name_of(ai), list(seen.get("photos") or {}), bool(seen.get("stock"))
    keys = [k for k in OWN if k in parts(photos, stock)]
    bare = lambda k: shape([k]).split(": ", 1)[1].rsplit("\n", 1)[0]  # noqa: E731
    with tempfile.TemporaryDirectory(prefix="video_editor_") as folder:
        prompt = "\n\n".join([
            PICK % (count, most, TIMES, bare("look"), bare("fixes"), shape([k for k in keys if k != "look"]).strip("{}\n"), details(["fixes", *keys], photos, stock)),
            lay_out(seen, folder), seen["brief"], MATERIAL, skills.brief(seen, folder, ai=ai),
            f"The user says: {wish.strip()}" if wish.strip() else "", "Answer with the JSON only.",
        ])
        on_status(f"{name} is picking the best moments and editing the Shorts")
        agent = Agent(live, name)
        answer = ask_json("", prompt, folder, lambda a: split_shorts(a, seen, most), on_retry=lambda: on_status(f"{name} is correcting the Shorts"), agent=agent, ask=asker(ai, agent))
        shorts = split_shorts(answer, seen, most)[:count]
        if skill := skills.picked(seen, answer):
            for one in shorts:
                one["raw"]["skill"] = skill["id"]
        agent.done(f"{len(shorts)} Short{'s' if len(shorts) != 1 else ''} ready")
    return str(answer.get("about") or ""), shorts
