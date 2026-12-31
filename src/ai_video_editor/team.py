"""The team: every agent starts at the same moment, each with its own part of the edit. Nobody waits for anybody. What they write is put
together on this computer (tidy.py), which also settles it when two of them want the same place or the same moment. Only the reviewer
comes after them (review.py), because it looks at the finished edit."""

from __future__ import annotations

import json
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Lock

from . import reference, skills
from .brain import MATERIAL, _chat, ask_json, check_looks, lay_out, more_looks, need_claude
from .live import Agent, Cancelled, Live
from .plan import REAL3D, TIMES, PlanError, check, details, mend, parts, shape
from .tidy import hits

LIGHT = "sonnet"  # Claude Code's name for the current smaller model
PICTURES, ONE_PICTURE = "all", "one"  # what an agent looks at
AGENTS = {  # name: (its parts of the plan, the model or "" for the user's own, the pictures it needs, its job)
    "Cuts": (["cuts", "transitions", "slow"], LIGHT, "", "You make the cuts: tighten the speech and place the transitions."),
    "Captions": (["fixes", "key", "speakers", "second", "caption"], LIGHT, ONE_PICTURE, "You look after the captions: put right what was misheard, and choose the words that carry the meaning. Only when the user asks for captions in a certain look, make that style. Read every word once more before you answer: no filler word is a key."),
    "Motion": (["beats", "scenes", "big_words"], "", PICTURES, "You direct the shots, and they decide whether this edit looks professional: with \"beats\" you give every thought of the speech one whole composition. Leave \"color\", \"bg\" and \"theme\" out unless the user asks for colours: the scenes get the colours of the edit."),
    "3D": (["cam3d", "scenes"], LIGHT, PICTURES, "You are the 3D artist: the camera that moves through the picture in depth, and one to three real 3D scenes at the moments that matter most. The colours come from the edit, so give none."),
    "B-roll": (["scenes", "icons", "broll"], "", PICTURES, "You choose the pictures: the few icons that are really needed, video clips over the speech if you can have them, and title3d scenes that show one of the user's photos. Only make a scene for a photo. Nothing for a thing that the picture already shows. Read the whole speech first and decide which of its moments a viewer has to see to understand or feel them; look for exactly those, and leave the face where the person tells something personal."),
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
  "hook": %s,
  "shots": [{"start": 0, "end": 3.2, "seen": "what is in the picture, in a few words", "feel": "what the viewer should feel here, one or two words", "pace": "slow" | "normal" | "fast", "never_cover": "what the viewer has to see here: the face, the product, a text in the picture", "keep": true when the picture itself matters so much that no full-screen scene, clip or icon may take its place (the product, food, hands at work, a place). A person who only talks is not a reason, "hero": true for the ONE moment that the whole video is about: the product at its best, the result, the strongest claim; false for all others}]
}

"shots" cover the whole video in order, a new one for every new thought or change of picture, usually 2 to 6 seconds. Decide first how each part should feel, then its pace: a good edit breathes, so after a fast part comes a slow one, and the hero moment is slow and stays. The music rises at the hero moment. Always give "set" and "highlight" in "look": the shots, captions and scenes all take them. The highlight is light and strong enough to be read on black. When the user asks for a style, bring it into the look."""


SMALL = """When the user asks only for one or two small things, such as just captions or just cutting the pauses, most of the team is not needed. Then leave "shots" out and name the agents whose work was asked for: "only": ["Captions"]. They are at it already; the others are stopped. You can name %s. "only": [] when the look and the camera are all that was asked for. In "look" give a "style" and then only what was asked for. For anything bigger give "shots" and no "only"."""


# what of the look belongs to an agent when the user asks for a change; the rest is the director's
LOOK_OF = {"Captions": ("style", "highlight", "textColor", "font", "capX", "capY", "capSize", "maxWords", "behind"), "Cuts": ("trLen", "trColor"), "Sound": ("music", "trSound", "clean")}
CAN = {"Cuts": "cuts, transitions and slow motion, their length and colour", "Captions": "the words of the captions and what was misheard, a second language under them, a colour for each speaker, key words, their style, colour, font, size and place", "Motion": "the shots (beats): their design, their big words, where the person stands; scenes, titles, big words", "3D": "the 3D camera on the real picture, and real 3D scenes: letters, phone or laptop, product card, bars, objects", "B-roll": "icons and pictures of things, video clips over the speech", "Sound": "sound effects, music, noise"}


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


def wants_3d(seen: dict, wish: str) -> bool:
    """The 3D agent costs a request, so it only comes when there is something for it: not in a very short video, and not when the user wants none."""
    return seen["length"] >= 5 and not seen.get("plain") and not re.search(r"\b(no|without|bina)\s+3\s?-?d\b|\b3\s?-?d\b[^,.;]{0,12}\b(nahi|nahin|nhi|mat|hatao)\b", wish, re.I)


def make_team_plan(seen: dict, wish: str = "", on_status=lambda text: None, live: Live | None = None, off: frozenset[str] = frozenset()) -> tuple[dict, list[dict]]:
    """Returns the plan as check() takes it, with the director's shots if there was a team, and what each agent says it did: [{ who, note }, ...].

    off: agents that the user switched off. Their part is left out. The director always works: it decides the look."""
    claude, photos, stock = need_claude(), list(seen.get("photos") or {}), bool(seen.get("stock"))
    can = [*parts(photos, stock), "kit"]
    given, clips = [p for p in photos if not p.startswith("clip-")], [p for p in photos if p.startswith("clip-")]
    test = lambda plan: check(plan, seen["words"], seen["length"], photos, seen.get("typed", ""))  # noqa: E731
    said, small = f"The user says: {wish.strip()}" if wish.strip() else "", bool(wish.strip()) and not seen.get("plain")
    liked = seen.get("reference")
    ready = seen.get("ready") if said or liked else None  # looks beyond a plan, only when the user asks for something
    team: list[dict] = []
    agents = {who: Agent(live, who) for who in ORDER}
    busy = [who for who in AGENTS if who not in off and (who != "Captions" or seen["words"]) and (who != "3D" or wants_3d(seen, wish))]  # without speech there is nothing to caption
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
        pictures, skill = lay_out(seen, folder), "\n\n".join(filter(None, [skills.brief(seen, folder), seen.get("direction", "")]))  # the files are there before anybody starts

        follow = reference.brief(liked, folder, seen["length"], part=True) if liked else ""

        def alone(plan: dict) -> bool:
            """Did the director do a small request without the team?"""
            return small and "shots" not in plan and "only" in plan

        def test_director(plan: dict) -> None:
            if ready:
                check_looks(plan, ready)
            if liked:
                reference.check(plan)
            if alone(plan) and not (isinstance(plan["only"], list) and set(map(str, plan["only"])) <= set(busy)):
                raise PlanError(f'"only" must be a list with names out of {", ".join(busy)}')
            test({k: plan.get(k) for k in ("about", "look", "camera")})
            if not alone(plan):
                _notes(plan)

        def direct() -> dict:
            head = DIRECTOR % tuple(shape([k]).split(": ", 1)[1].rsplit("\n", 1)[0] for k in ("about", "look", "camera", "hook"))
            try:
                return ask_json(claude, "\n\n".join([
                    head, SMALL % ", ".join(f"{a} ({CAN[a]})" for a in busy) if small else "", details(["look", "camera", "hook"], photos, stock),
                    pictures, seen["brief"], reference.brief(liked, folder, seen["length"]) if liked else "", more_looks(ready) if ready else "", MATERIAL, skill, said, "Answer with the JSON only.",
                ]), folder, test_director, agent=agents["Director"])
            finally:
                left("Director")

        def run(who: str) -> dict:
            keys, model, looks_at, task = AGENTS[who]
            keys = [k for k in keys if k in can and not (seen["words"] and k == "big_words") and not (k in ("caption", "second") and not said) and (seen["words"] or k != "beats")]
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
                TIMES, wanted, details(keys, photos, stock), seen["brief"], see, follow if looks_at else follow.replace("Read its pictures too, then match", "Match"), *more, MATERIAL, skill.replace('Add one more part to the JSON: "skill": "the id of the skill you follow, or empty".', ""), said,
                "When the user asks only for something small that is not your part (for example just the captions), answer {} and nothing else." if small else "", "An empty list is a good answer where nothing is needed. Answer with the JSON only.",
            ]))

            def own(answer: dict) -> dict:
                part = {k: answer.get(k) or ({} if k in ("caption", "kit") else []) for k in keys}
                if any(not isinstance(v, dict if k in ("caption", "kit") else list) for k, v in part.items()):
                    raise PlanError(f"Every part must be written as shown: {', '.join(keys)}.")
                if who == "B-roll":
                    part["scenes"] = [s for s in part["scenes"] if not isinstance(s, dict) or s.get("photo")]
                if "scenes" in part and who != "B-roll":
                    part["scenes"] = [s for s in part["scenes"] if not isinstance(s, dict) or (s.get("tpl") in REAL3D) == (who == "3D")]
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
                for who in busy if alone(lead) else ():
                    if who not in lead["only"]:
                        agents[who].cancel()
            except BaseException:  # without a look there is no edit
                for who in busy:
                    agents[who].cancel()
                raise
            looks = {"looks": lead["looks"]} if ready and lead.get("looks") else {}
            few = alone(lead)
            finish("Director", (f"gave this to {' and '.join(lead['only'])}" if lead["only"] else "changed the look and the camera") if few else f"{len(lead['shots'])} shots looked at, look and camera decided")
            made = {who: job.result() for who, job in jobs.items() if not few or who in lead["only"]}

        base = {"about": lead["about"], "look": lead["look"], "camera": lead.get("camera") or [], **({"hook": lead["hook"]} if isinstance(lead.get("hook"), dict) else {})}
        if picked := skills.picked(seen, lead):
            base["skill"] = picked["id"]
        plan = {**base, **_merge(list(made.values()))}
        try:
            test(plan)
        except PlanError:  # each part was checked by itself; only the scenes of two agents can clash. The few in 3D stay, then what motion made, and the photo titles give way
            keep = list(made.get("3D", {}).get("scenes", []))
            for scene in [*made.get("Motion", {}).get("scenes", []), *made.get("B-roll", {}).get("scenes", [])]:
                try:
                    test({**plan, "scenes": [*keep, scene]})
                    keep.append(scene)
                except PlanError:
                    pass
            plan["scenes"] = keep
            mend(plan, test)
        if liked:
            plan["like"] = lead["like"]
        if not few:
            plan["shots"] = lead["shots"]  # for the check on this computer and the reviewer
        else:
            team[:] = [a for a in team if a["who"] in ("Director", *lead["only"])]
        if few or "Reviewer" in off:
            agents["Reviewer"].state("skip")
    return plan | looks, sorted(team, key=lambda a: ORDER.index(a["who"]))


CHAT = """You are the director of the team that edits this video, and you talk with the user. You don't make the edit alone: every kind of work has its own agent, and you give each one its part of what the user asks for. They start when you have answered, all at the same time.

The agents: %s.

Your own part is the camera and, in "look", these: %s."""
HOW = """answer {"reply": "what will be different, said as done", "agents": {"Captions": "what exactly this agent has to do, in one or two sentences, with the user's wish and the times it is about"}}. Name every agent whose work the wish touches and no other; each one costs the user a request. When the user wants the whole edit made anew, name them all. For your own part add "look": {only what changes} or "camera": [the whole list as it should be]."""


TALKS_OF = {  # words that name one agent's work without doubt, in English, Hinglish and Hindi
    "Captions": r"captions?|subtitles?|कैप्शन\w*|सबटाइटल\w*",
    "Cuts": r"slow ?-?mo(?:tion)?|cuts?|pauses?|kaato|kaat|silence|transitions?|कट|पॉज़?",
    "Sound": r"music|sounds?|gaana|gaane|noise|shor|म्यूज़?िक|साउंड|गाना",
    "B-roll": r"icons?|emojis?|b-?roll|stock|आइकन\w*",
    "3D": r"3\s?-?d|थ्री ?डी",
    "Motion": r"motion graphics?|titles?|scenes?|big words?|मोशन ग्राफिक्स",
}
ASKS = r"\?|\b(kya|kaise|kyun?|kyon|kaunsa|kaun|kitn[aei]|what|why|how|which|when|who|undo|wapas|sab|poora|puri|pura|everything|all|video)\b|क्या|कैसे|क्यों|कौन|कितन|पूरा|सब |वीडियो"


def only_for(wish: str) -> str:
    """The one agent that a short, plain wish is for, or nothing when the director has to read it. Saves a request."""
    if len(wish.split()) > 12 or re.search(ASKS, wish, re.I):
        return ""
    hits = [who for who, words in TALKS_OF.items() if re.search(rf"(?<!\w)(?:{words})(?!\w)", wish, re.I)]
    return hits[0] if len(hits) == 1 else ""


def make_team_change(seen: dict, wish: str, before: dict, ready: dict, talk: list[dict], on_status=lambda text, value=None: None, live: Live | None = None, off: frozenset[str] = frozenset()) -> dict:
    """One request from the chat. The director answers the user and gives the work to the agents it belongs to, who do it at the same time.
    Gives { reply, looks, plan, team }; plan is None when the edit itself stays as it is. A question takes one request, and so does a short wish
    that is plainly for one agent; every other change takes one for the director and one for each agent."""
    claude, live, photos, stock, liked = need_claude(), live or Live(), list(seen.get("photos") or {}), bool(seen.get("stock")), seen.get("reference")
    can, team, lock = parts(photos, stock), [], Lock()
    here = [a for a in AGENTS if a not in off and (a != "Captions" or seen["words"])]
    agents = {who: Agent(live, who) for who in ORDER if who != "Reviewer"}
    taken = {k for keys in LOOK_OF.values() for k in keys}
    base = {**before, "about": before.get("about") or "-"}

    def finish(who: str, note: str, failed: bool = False) -> None:
        with lock:
            team.append({"who": who, "note": note})
        agents[who].done(note, failed)

    def joined(own: dict) -> dict:
        """The edit with this part put in."""
        out = {**base, **own}
        if own.get("look"):
            out["look"] = {**base["look"], **own["look"]}
        if own.get("new_sounds"):  # the ones it has are in use
            names = {o.get("name") for o in own["new_sounds"] if isinstance(o, dict)}
            out["new_sounds"] = [*(o for o in base.get("new_sounds") or [] if o.get("name") not in names), *own["new_sounds"]]
        return out

    def test(own: dict) -> dict:
        return check(joined(own), seen["words"], seen["length"], photos, seen.get("typed", ""))

    def mine(answer: dict, who: str, keys) -> dict:
        """What an agent may change, out of its answer."""
        own = {k: answer[k] for k in keys if k in answer}
        for k, new in own.items():
            old = base.get(k)
            if isinstance(new, list) and isinstance(old, list):
                same = [o["same"] for o in new if isinstance(o, dict) and set(o) == {"same"}]
                if any(not isinstance(i, int) or isinstance(i, bool) or not 0 <= i < len(old) for i in same):
                    raise PlanError(f'{k}: "same" must be a position in the list as it is now, 0 to {len(old) - 1}')
                own[k] = [old[o["same"]] if isinstance(o, dict) and set(o) == {"same"} else o for o in new]
        if who in ("3D", "Motion") and isinstance(own.get("scenes"), list):  # each has its own kind of scene and leaves the other's alone
            theirs = lambda s: isinstance(s, dict) and (s.get("tpl") in REAL3D) == (who == "3D")  # noqa: E731
            own["scenes"] = [*(s for s in own["scenes"] if theirs(s)), *(s for s in base.get("scenes") or [] if not theirs(s))]
        if isinstance(answer.get("look"), dict) and (look := {k: v for k, v in answer["look"].items() if (k in LOOK_OF[who] if who in LOOK_OF else who == "Director" and k not in taken)}):
            own["look"] = look
        return own

    def test_director(answer: dict) -> None:
        if not isinstance(answer.get("reply"), str) or not answer["reply"].strip():
            raise PlanError('"reply" is missing')
        check_looks(answer, ready)
        work = answer.get("agents") or {}
        if not isinstance(work, dict) or not set(work) <= set(here) or not all(isinstance(t, str) and t.strip() for t in work.values()):
            raise PlanError(f'"agents" must say what each agent has to do, with names out of {", ".join(here)}')
        test(mine(answer, "Director", ["camera"]))
        if liked and "like" in answer:
            reference.check(answer)

    now = f"This is the edit as it is now:\n{json.dumps(before, ensure_ascii=False)}"
    with tempfile.TemporaryDirectory(prefix="video_editor_") as folder:
        pictures = lay_out(seen, folder).replace("First read these picture sheets from the video, all of them", "If you need to see the video for this request, read these picture sheets; otherwise don't, to save time")
        skill, follow = skills.brief(seen, folder, True, "claude", before.get("skill", "")), reference.brief(liked, folder, seen["length"], again=True, part=True) if liked else ""
        one = only_for(wish)
        one = one if one in here else ""
        if not one:
            on_status("Director is working on it")
        lead = {"reply": "", "agents": {one: wish.strip()}} if one else ask_json(claude, "\n\n".join(filter(None, [
            CHAT % ("; ".join(f"{a}: {CAN[a]}" for a in here) or "all of them are switched off", ", ".join(k for k in ("feel", "grade", "zoom", "focus"))),
            f"The user switched off: {', '.join(a for a in AGENTS if a in off)}. If the wish needs one of them, say so in the reply." if any(a in off for a in AGENTS) else "",
            f"{shape(['look', 'camera'])}\n\n{details(['look', 'camera'], photos, stock)}", pictures, seen["brief"],
            reference.brief(liked, folder, seen["length"], again=True) if liked else "", MATERIAL, skill, now,
            _chat(ready, talk, HOW), f"The user says: {wish.strip()}", "Answer with one JSON object only.",
        ])), folder, test_director, on_retry=lambda: on_status("Director is correcting the answer"), agent=agents["Director"])
        work, looks = lead.get("agents") or {}, lead.get("looks") or []
        done = mine(lead, "Director", ["camera"])

        def run(who: str) -> dict:
            keys, model, looks_at, task = AGENTS[who]
            keys = [k for k in keys if k in can and not (who == "B-roll" and k == "scenes")]
            own_look = f' In "look" you may change only {", ".join(LOOK_OF[who])}, and you give only what changes.' if who in LOOK_OF else ""
            if who == "Captions":
                own_look += ' When the user asks for one of the STYLES, answer "caption": {} too, so that the style made for this video goes.'
            prompt = "\n\n".join(filter(None, [
                f"You are one of a team of agents editing a video. {task} The edit is there already and the user wants something changed. The director gives you this to do: {work[who]}",
                f"Do that and nothing else. Answer with JSON: \"note\", one short sentence for the user on what you changed, and every part of yours that changes, the whole part as it should be then. In a list, write {{\"same\": 3}} for an entry that stays exactly as it is (3 is its position in that list now, counted from 0) and never copy it out. Leave out the parts that stay.{own_look}",
                TIMES, shape([*(["look"] if who in LOOK_OF else []), *keys]), details([*(["look"] if who in LOOK_OF else []), *keys], photos, stock), seen["brief"],
                pictures if looks_at else "", follow, MATERIAL, skill.replace('Add one more part to the JSON: "skill": "the id of the skill you follow, or empty".', ""), now, f"The user said: {wish.strip()}", "Answer with the JSON only.",
            ]))
            try:
                answer = ask_json(claude, prompt, folder, lambda a: test(mine(a, who, keys)), model, agent=agents[who])
            except STOPPED:
                finish(who, "didn't finish its part, so that stays as it was", True)
                return {}
            finish(who, str(answer.get("note") or "done"))
            return mine(answer, who, keys)

        if work:
            live.open()
            for who, agent in agents.items():
                if who != "Director" and who not in work:
                    agent.state("skip")
            if one:
                agents["Director"].state("skip")
            else:
                finish("Director", f"gave the work to {', '.join(work)}")
            on_status(f"{'All at work together' if len(work) > 1 else 'At work'}: {', '.join(work)}")
            with ThreadPoolExecutor(len(work)) as pool:
                for who, part in zip(work, pool.map(run, work)):
                    if "scenes" in part and "scenes" in done:  # motion and 3D both changed theirs
                        flat, deep = (part, done) if who == "Motion" else (done, part)
                        part = {**part, "scenes": [*(s for s in flat["scenes"] if s.get("tpl") not in REAL3D), *(s for s in deep["scenes"] if s.get("tpl") in REAL3D)]}
                    if part:
                        done = {**done, **part} | ({"look": {**done.get("look", {}), **part["look"]}} if part.get("look") else {})
        elif done:
            finish("Director", "did it")
        else:
            agents["Director"].state("done")
    if liked and lead.get("like"):
        done["like"] = lead["like"]
    if lead.get("skill"):
        done["skill"] = lead["skill"]
    if not set(done) - {"skill", "like"}:
        done = {}
    if done:
        if "scenes" in done and base.get("sounds"):  # what was heard inside the old scenes goes with them, and the new ones get their own
            inside = hits(test({})["scenes"])
            done["sounds"] = [s for s in done.get("sounds", base["sounds"]) if not any(s.get("sound") == name and abs(s.get("start", s.get("at", -9)) - t) < 0.02 for t, name, _ in inside)]
            taken = [s["start"] for s in test(done)["sounds"]]
            done["sounds"] += [{"sound": name, "vol": vol, "at": round(t, 3)} for t, name, vol in hits(test(done)["scenes"]) if t < seen["length"] - 0.35 and all(abs(t - at) >= 0.4 for at in taken)]
        mend(done, test)
    reply = lead["reply"].strip() or (f"{one}: {team[0]['note']}" if team else "")
    return {"reply": reply, "looks": looks, "plan": {**joined(done), "about": before.get("about") or reply} if done else None, "team": sorted(team, key=lambda a: ORDER.index(a["who"])) if work and not one else []}
