"""The team: every agent starts at the same moment, each with its own part of the edit. Nobody waits for anybody. What they write is put
together on this computer (tidy.py), which also settles it when two of them want the same place or the same moment. Only the reviewer
comes after them (review.py), because it looks at the finished edit."""

from __future__ import annotations

import json
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Lock

from . import skills
from .brain import MATERIAL, ask_json, check_looks, lay_out, more_looks, need_claude
from .live import Agent, Cancelled, Live
from .plan import TIMES, PlanError, check, details, parts, shape

LIGHT = "sonnet"  # Claude Code's name for the current smaller model
PICTURES, ONE_PICTURE = "all", "one"  # what an agent looks at
AGENTS = {  # name: (its parts of the plan, the model or "" for the user's own, the pictures it needs, its job)
    "Cuts": (["cuts", "transitions"], LIGHT, "", "You make the cuts: tighten the speech and place the transitions."),
    "Captions": (["fixes", "key", "caption"], LIGHT, ONE_PICTURE, "You look after the captions: put right what was misheard, choose the few words that stand out, and design a caption style for this video. Read every caption once more before you answer: no filler word is a key."),
    "Motion": (["scenes", "big_words"], "", PICTURES, "You make the motion graphics: animated scenes and big words, for the strong lines, numbers, lists and questions. Leave \"color\", \"bg\" and \"theme\" out unless the user asks for colours: the scenes get the colours of the edit."),
    "B-roll": (["scenes", "icons", "broll"], "", PICTURES, "You choose the pictures: icons for the things that are named, video clips over the speech if you can have them, and title3d scenes that show one of the user's photos. Only make a scene for a photo. Nothing for a thing that the picture already shows."),
    "Sound": (["new_sounds", "sounds", "kit"], LIGHT, "", "You make the sound: new sounds for this video, effects at the words that call for one, never two at once, and quiet where the speech is strong."),
}
STOPPED = (PlanError, RuntimeError, subprocess.SubprocessError)  # wrong twice, the plan's limit reached, or too slow
ORDER = ["Director", *AGENTS, "Reviewer"]

DIRECTOR = """You are the director of this video's edit. Your team works at the same time as you: cuts, captions, motion graphics, pictures (icons and clips) and sound are being made right now by others, so give no notes for them. You decide what holds for all of them, and the computer applies it to their work: the look, the camera, and what has to stay in sight. First understand the video: who is in it, what they say and mean, what happens in the picture, what the mood is, where it gets interesting.

Answer with this JSON:
{
  "about": %s,
  "look": %s,
  "camera": %s,
  "shots": [{"start": 0, "end": 3.2, "seen": "what is in the picture, in a few words", "never_cover": "what the viewer has to see here: the face, the product, a text in the picture", "keep": true when the picture itself matters so much that no full-screen scene, clip or icon may take its place (the product, food, hands at work, a place, a strong face)}]
}

"shots" cover the whole video in order, a new one for every new thought or change of picture, usually 2 to 6 seconds. Always give the "highlight" in "look": captions, scenes and graphics all take that colour. When the user asks for a style, bring it into the look."""


SMALL = """When the user asks only for one or two small things, such as just captions or just cutting the pauses, the team is not needed: make those parts yourself, and its work is thrown away. Answer with "about" and "look" as above, no "shots", and only the parts of the plan that were asked for:
%s

%s"""


def _notes(plan: dict) -> None:
    shots = plan.get("shots")
    if not isinstance(shots, list) or not shots or not all(isinstance(s, dict) and s.get("seen") for s in shots):
        raise PlanError('"shots" must be a list with a "seen" and a "never_cover" for every shot.')


def _merge(parts: list[dict]) -> dict:
    out: dict = {}
    for part in parts:
        for k, v in part.items():
            out[k] = out[k] + v if isinstance(out.get(k), list) else v
    return out


def make_team_plan(seen: dict, wish: str = "", on_status=lambda text: None, live: Live | None = None, off: frozenset[str] = frozenset()) -> tuple[dict, list[dict]]:
    """Returns the plan as check() takes it, with the director's shots if there was a team, and what each agent says it did: [{ who, note }, ...].

    off: agents that the user switched off. Their part is left out. The director always works: it decides the look."""
    claude, photos, stock = need_claude(), list(seen.get("photos") or {}), bool(seen.get("stock"))
    can = [*parts(photos, stock), "kit"]
    given, clips = [p for p in photos if not p.startswith("clip-")], [p for p in photos if p.startswith("clip-")]
    test = lambda plan: check(plan, seen["words"], seen["length"], photos)  # noqa: E731
    said = f"The user says: {wish.strip()}" if wish.strip() else ""
    ready = seen.get("ready") if said else None  # looks beyond a plan, only when the user asks for something
    team: list[dict] = []
    agents = {who: Agent(live, who) for who in ORDER}
    busy = [who for who in AGENTS if who not in off and (who != "Captions" or seen["words"])]  # without speech there is nothing to caption
    working, lock = {"Director", *busy}, Lock()

    def tell() -> None:
        on_status(f"All at work together: {', '.join(a for a in ORDER if a in working)}" if len(working) > 2 else f"Still working: {', '.join(a for a in ORDER if a in working)}")

    def left(who: str) -> None:
        with lock:
            working.discard(who)
            if working:
                tell()

    def finish(who: str, note: str, failed: bool = False) -> None:
        with lock:
            team.append({"who": who, "note": note})
        agents[who].done(note, failed)

    with tempfile.TemporaryDirectory(prefix="video_editor_") as folder:
        pictures, skill = lay_out(seen, folder), skills.brief(seen, folder)  # the files are there before anybody starts

        def alone(plan: dict) -> bool:
            """Did the director do a small request without the team?"""
            return bool(said) and "shots" not in plan

        def test_director(plan: dict) -> None:
            if ready:
                check_looks(plan, ready)
            if alone(plan):
                return test(plan)
            test({k: plan.get(k) for k in ("about", "look", "camera")})
            _notes(plan)

        def direct() -> dict:
            head = DIRECTOR % tuple(shape([k]).split(": ", 1)[1].rsplit("\n", 1)[0] for k in ("about", "look", "camera"))
            some = [k for k in can if k not in ("about", "look", "kit")]
            try:
                return ask_json(claude, "\n\n".join([
                    head, SMALL % (shape(some), details(["look", *some], photos, stock)) if said else details(["look", "camera"]),
                    pictures, seen["brief"], more_looks(ready) if ready else "", MATERIAL, skill, said, "Answer with the JSON only.",
                ]), folder, test_director, agent=agents["Director"])
            finally:
                left("Director")

        def run(who: str) -> dict:
            keys, model, looks_at, task = AGENTS[who]
            keys = [k for k in keys if k in can]
            wanted = shape(keys).replace("{\n", '{\n  "note": "one short sentence for the user: what you did and why, in the language the user uses with you, else the video\'s",\n', 1)
            more = []
            if who == "B-roll":
                if given:
                    more.append(f"The user gave photos: {', '.join(given)}. Use each where the speech is about what it shows.")
                if not stock and not clips:
                    more.append("There are no video clips this time, so you can only add icons" + (" and photo scenes." if given else "."))
            see = {PICTURES: pictures, ONE_PICTURE: "First read pictures-1.jpg, to see the colours and the mood of the video.", "": "You are not given the pictures; what was measured in them stands above."}[looks_at]
            prompt = "\n\n".join(filter(None, [
                f"You are one of a team of agents editing a video. {task} You all work at the same moment, so you can't see what the others make: a director decides the look and the camera, others do {', '.join(a.lower() for a in AGENTS if a != who and a not in off)}. Answer only with your own part. Where two of you want the same moment, the computer keeps the stronger one.",
                TIMES, wanted, details(keys, photos, stock), seen["brief"], see, *more, MATERIAL, skill.replace('Add one more part to the JSON: "skill": "the id of the skill you follow, or empty".', ""), said,
                "When the user asks only for something small that is not your part (for example just the captions), answer {} and nothing else." if said else "", "An empty list is a good answer where nothing is needed. Answer with the JSON only.",
            ]))

            def own(answer: dict) -> dict:
                part = {k: answer.get(k) or ({} if k in ("caption", "kit") else []) for k in keys}
                if any(not isinstance(v, dict if k in ("caption", "kit") else list) for k, v in part.items()):
                    raise PlanError(f"Every part must be written as shown: {', '.join(keys)}.")
                if who == "B-roll":
                    part["scenes"] = [s for s in part["scenes"] if not isinstance(s, dict) or s.get("photo")]
                return {k: v for k, v in part.items() if v}

            try:
                answer = ask_json(claude, prompt, folder, lambda a: test({"about": "-", "look": {"style": "clean"}, **own(a)}), model, agent=agents[who])
            except Cancelled:
                agents[who].state("skip")
                return {}
            except STOPPED:  # the edit goes on without this part, and the user is told
                finish(who, "didn't finish its part, so it is missing", True)
                return {}
            finally:
                left(who)
            if part := own(answer):
                finish(who, str(answer.get("note") or "done"))
            elif answer.get("note"):
                finish(who, str(answer["note"]))
            else:
                agents[who].state("skip")
            return part

        for who in AGENTS:
            if who not in busy:
                agents[who].state("skip")
        tell()
        with ThreadPoolExecutor(len(AGENTS) + 1) as pool:
            jobs = {who: pool.submit(run, who) for who in busy}
            try:
                lead = pool.submit(direct).result()
                if alone(lead):
                    for who in busy:
                        agents[who].cancel()
            except BaseException:  # without a look there is no edit
                for who in busy:
                    agents[who].cancel()
                raise
            looks = {"looks": lead["looks"]} if ready and lead.get("looks") else {}
            if alone(lead):
                finish("Director", "did it alone, the team wasn't needed")
                agents["Reviewer"].state("skip")
                return {k: lead[k] for k in [*can, "skill"] if k in lead} | looks, [a for a in team if a["who"] == "Director"]
            finish("Director", f"{len(lead['shots'])} shots looked at, look and camera decided")
            made = {who: job.result() for who, job in jobs.items()}

        base = {"about": lead["about"], "look": lead["look"], "camera": lead.get("camera") or []}
        if picked := skills.picked(seen, lead):
            base["skill"] = picked["id"]
        plan = {**base, **_merge(list(made.values()))}
        try:
            test(plan)
        except PlanError:  # each part was checked by itself; only the scenes of two agents can clash, and then the photo titles give way
            keep = list(made.get("Motion", {}).get("scenes", []))
            for scene in made.get("B-roll", {}).get("scenes", []):
                try:
                    test({**plan, "scenes": [*keep, scene]})
                    keep.append(scene)
                except PlanError:
                    pass
            plan["scenes"] = keep
            test(plan)
        plan["shots"] = lead["shots"]  # for the check on this computer and the reviewer
        if "Reviewer" in off:
            agents["Reviewer"].state("skip")
    return plan | looks, sorted(team, key=lambda a: ORDER.index(a["who"]))
