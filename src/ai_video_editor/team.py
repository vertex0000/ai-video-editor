"""A small team of Claude agents that makes one edit plan together.

The director looks at the pictures and writes notes for every shot. Four agents then work at the same time, each on its own
part of the plan. The sound agent follows, because it needs to know what appears when, and a reviewer checks the whole.
Only the director is given the pictures, and the simpler jobs go to a smaller model, to spare the user's Claude plan.
"""

from __future__ import annotations

import json
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Lock

from . import skills
from .brain import MATERIAL, ask_json, check_looks, lay_out, more_looks, need_claude
from .live import Agent, Live
from .plan import TIMES, PlanError, check, details, parts, shape

LIGHT = "sonnet"  # Claude Code's name for the current smaller model
AGENTS = {  # name: (its parts of the plan, the model or "" for the user's own, its job)
    "Cuts": (["cuts", "transitions"], LIGHT, "You make the cuts: tighten the speech and place the transitions."),
    "Captions": (["fixes", "key"], LIGHT, "You look after the captions: put right what was misheard and choose the words that stand out."),
    "Motion": (["scenes", "big_words"], "", "You make the motion graphics: animated scenes and big words. Only take the shots where the director wrote a note for motion."),
    "B-roll": (["scenes", "icons", "broll"], "", "You choose the pictures: icons for what is said, video clips over the speech if you can have them, and title3d scenes that show one of the user's photos. Only make a scene for a photo, and only in shots where the director wrote a note for broll."),
}
SOUND = (["sounds"], LIGHT, "You make the sound: effects that land together with what appears on screen.")
STOPPED = (PlanError, RuntimeError, subprocess.SubprocessError)  # wrong twice, the plan's limit reached, or too slow
ORDER = ["Director", *AGENTS, "Sound", "Reviewer"]
NOTES = {"Cuts": "cuts", "Captions": "captions", "Motion": "motion", "B-roll": "broll", "Sound": "sound"}

DIRECTOR = """You are the director of this video's edit and lead a team of agents. First understand the video: who is in it, what they say and mean, what happens in the picture, what the mood is, where it gets interesting. Then decide the look and give the team notes. They read the words but cannot see the pictures, so they depend on what you write.

Answer with this JSON:
{
  "about": %s,
  "look": %s,
  "shots": [{"start": 0, "end": 3.2, "seen": "what is in the picture, where the face and any text are, where there is free room (x and y from 0 to 1)", "cuts": "...", "captions": "...", "motion": "...", "broll": "...", "sound": "..."}]
}

"shots" cover the whole video in order, a new one for every new thought or change of picture, usually 2 to 6 seconds. "seen" is always there. Leave a note out where that agent has nothing to do; most shots need only one or two. Say what the moment needs, in a few words, and leave the how to them. A shot gets a full-screen scene from motion or from broll, never from both, and scenes together stay under 40%% of the video. When the user asks for a style, bring it into the look and the notes."""


SMALL = """When the user asks only for one or two small things, such as just captions or just cutting the pauses, the team is not needed: make those parts yourself. Answer with "about" and "look" as above, no "shots", and only the parts of the plan that were asked for:
%s

%s"""


def _notes(plan: dict) -> None:
    shots = plan.get("shots")
    if not isinstance(shots, list) or not shots or not all(isinstance(s, dict) and s.get("seen") for s in shots):
        raise PlanError('"shots" must be a list with a "seen" for every shot.')


def _merge(parts: list[dict]) -> dict:
    out: dict = {}
    for part in parts:
        for k, v in part.items():
            out[k] = out.get(k, []) + v
    return out


def make_team_plan(seen: dict, wish: str = "", on_status=lambda text: None, live: Live | None = None, off: frozenset[str] = frozenset()) -> tuple[dict, list[dict]]:
    """Returns the plan as check() takes it, and what each agent says it did: [{ who, note }, ...].

    off: agents that the user switched off. Their part is left out. The director always works: the others need its plan."""
    claude, photos, stock = need_claude(), list(seen.get("photos") or {}), bool(seen.get("stock"))
    can = parts(photos, stock)
    given, clips = [p for p in photos if not p.startswith("clip-")], [p for p in photos if p.startswith("clip-")]
    test = lambda plan: check(plan, seen["words"], seen["length"], photos)  # noqa: E731
    said = f"The user says: {wish.strip()}" if wish.strip() else ""
    ready = seen.get("ready") if said else None  # looks beyond a plan, only when the user asks for something
    team: list[dict] = []
    agents = {who: Agent(live, who) for who in ORDER}

    def finish(who: str, note: str, failed: bool = False) -> None:
        team.append({"who": who, "note": note})
        agents[who].done(note, failed)

    with tempfile.TemporaryDirectory(prefix="video_editor_") as folder:
        on_status("Director: watching the video and planning the shots")

        parts_of = [k for k in can if k not in ("about", "look")]

        def alone(plan: dict) -> bool:
            """Did the director do a small request without the team?"""
            return bool(said) and "shots" not in plan

        def test_director(plan: dict) -> None:
            if ready:
                check_looks(plan, ready)
            if alone(plan):
                return test(plan)
            test({"about": plan.get("about"), "look": plan.get("look")})
            _notes(plan)

        pictures = [f"The user gave photos for broll: {', '.join(given)}. Describe in the notes what each shows and in which shot it belongs." if given else "There are no photos of the user."]
        if clips:
            pictures.append(f"The user gave video clips for broll: {', '.join(clips)}, each seen as one picture. Say in the notes what each shows and in which shot it belongs.")
        if stock:
            pictures.append("Broll can also lay a free stock clip of a common thing over the speech: say in its note what to show, in shots where only the speaker is seen.")
        elif not given and not clips:
            pictures.append("So broll can only add icons.")
        if without := [who for who in NOTES if who in off]:
            pictures.append(f"The user switched off these agents: {', '.join(without)}. Write no notes for them.")
        head = DIRECTOR % tuple(shape([k]).split(": ", 1)[1].rsplit("\n", 1)[0] for k in ("about", "look"))
        lead = ask_json(claude, "\n\n".join([
            head, SMALL % (shape(parts_of), details(["look", *parts_of], photos, stock)) if said else details(["look"]),
            f"The scenes motion can make: 3D titles, day tiles, tickets, moving text, numbers, charts, lists, chats and more. Themes: teal and pink (bright Miami pair, go with the pill captions), green, purple, blue, light. {' '.join(pictures)}",
            lay_out(seen, folder), seen["brief"], more_looks(ready) if ready else "", MATERIAL, skills.brief(seen, folder), said, "Answer with the JSON only.",
        ]), folder, test_director, agent=agents["Director"])
        looks = {"looks": lead["looks"]} if ready and lead.get("looks") else {}
        if alone(lead):
            finish("Director", "did it alone, the team wasn't needed")
            for who in ORDER[1:]:
                agents[who].state("skip")
            return {k: lead[k] for k in [*can, "skill"] if k in lead} | looks, team
        base = {"about": lead["about"], "look": lead["look"]}
        if skill := skills.picked(seen, lead):  # the others follow the one that the director took
            base["skill"], seen = skill["id"], {**seen, "skill": skill}
        finish("Director", f"{len(lead['shots'])} shots planned")
        plan_of_shots = json.dumps({"look": lead["look"], "shots": lead["shots"]}, ensure_ascii=False)

        # an agent without a single note has nothing to do, so it isn't asked: that saves a request
        busy = [who for who in AGENTS if who not in off and (who in ("Cuts", "Captions") or any(s.get(NOTES[who]) for s in lead["shots"]))]
        for who in AGENTS:
            if who not in busy:
                agents[who].state("skip")
        working, lock = set(busy), Lock()

        def tell() -> None:
            on_status(f"Working now: {', '.join(a for a in AGENTS if a in working)}")

        def run(who: str, job: tuple, more: str = "") -> dict:
            keys, model, task = job
            keys = [k for k in keys if k in can]
            wanted = shape(keys).replace("{\n", '{\n  "note": "one short sentence for the user: what you did and why, in the language of the director\'s \\"about\\"",\n', 1)
            prompt = "\n\n".join([
                f"You are one of a team of agents editing a video. {task} The others do the rest, so answer only with your own part.", TIMES, wanted, details(keys, photos, stock),
                seen["brief"], f"What the director planned (\"seen\" tells you what is in the picture, your notes are under \"{NOTES[who]}\"):\n{plan_of_shots}",
                f"The video is about: {lead['about']}", more, MATERIAL, skills.brief(seen), said, "You were not given the pictures. An empty list is a good answer where nothing is needed. Answer with the JSON only.",
            ])

            def own(answer: dict) -> dict:
                part = {k: answer.get(k) or [] for k in keys}
                if any(not isinstance(v, list) for v in part.values()):
                    raise PlanError(f"{', '.join(keys)} must be lists.")
                if who == "B-roll":
                    part["scenes"] = [s for s in part["scenes"] if not isinstance(s, dict) or s.get("photo")]
                return part

            try:
                answer = ask_json(claude, prompt, folder, lambda a: test({**base, **own(a)}), model, agent=agents[who])
            except STOPPED:  # the edit goes on without this part, and the user is told
                finish(who, "didn't finish its part, so it is missing", True)
                return {}
            finally:
                with lock:
                    working.discard(who)
                    if working:
                        tell()
            finish(who, str(answer.get("note") or "done"))
            return own(answer)

        tell()
        with ThreadPoolExecutor(len(AGENTS)) as pool:
            made = dict(zip(busy, pool.map(lambda a: run(a, AGENTS[a]), busy)))
        together = _merge(list(made.values()))

        sounds: dict = {}
        if "Sound" in off:
            agents["Sound"].state("skip")
        else:
            on_status("Sound: placing the effects")
            sounds = run("Sound", SOUND, f"This is what the others made, with its times:\n{json.dumps(together, ensure_ascii=False)}")

        plan = {**base, **together, **sounds}
        problems = ""
        try:
            test(plan)
        except PlanError as err:
            problems = f"\n\nThese mistakes have to go:\n{err}"

        def unclash() -> None:  # only the scenes of two agents can clash; each agent's own part was checked before
            plan["scenes"] = made.get("Motion", {}).get("scenes", [])
            test(plan)

        if "Reviewer" in off:
            agents["Reviewer"].state("skip")
            if problems:
                unclash()
            return plan | looks, sorted(team, key=lambda a: ORDER.index(a["who"]))
        on_status("Reviewer: checking the whole edit")
        keys = [k for k in plan if k not in ("about", "look", "skill")]
        review = "\n\n".join([
            "You review the edit that a team of agents made for a video. Look at it as a whole: does it tell the same story as the speech, do things crowd or repeat each other (a scene, an icon and a big word saying the same), does something important fall into a cut, do the scenes keep to one family of colours, does the pace fit? Change only what is wrong.",
            TIMES, shape(keys), details(keys, photos, stock), seen["brief"], f"The shots the director planned:\n{plan_of_shots}",
            f"The edit:\n{json.dumps(plan, ensure_ascii=False)}{problems}", MATERIAL, skills.brief(seen), said,
            'Answer with JSON only: {"note": "one short sentence for the user: what you changed, or that it was fine, in the language of \\"about\\""} and, for every part that you change, that whole part as it should be, for example "icons": [...]. Leave out the parts that stay as they are.',
        ])

        def reviewed(answer: dict) -> dict:
            return {**plan, **{k: answer[k] for k in keys if k in answer}}

        try:
            answer = ask_json(claude, review, folder, lambda a: test(reviewed(a)), agent=agents["Reviewer"])
            plan = reviewed(answer)
            finish("Reviewer", str(answer.get("note") or "checked"))
        except STOPPED:
            if problems:
                unclash()
            finish("Reviewer", "didn't finish, so the edit is as the team made it" + (", without the photo titles that clashed" if problems else ""), True)
    return plan | looks, sorted(team, key=lambda a: ORDER.index(a["who"]))
