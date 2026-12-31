"""The reviewer: a senior editor who looks at the finished edit. It runs when the team's edit stands on the timeline,
because only the page can draw it: pictures from both sides of the cuts, and moments with captions and graphics."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from . import skills
from .brain import MATERIAL, ask_json, need_claude
from .live import Agent, Live
from .plan import TIMES, check, details, shape
from .team import STOPPED

JOB = """You are the senior editor who checks this video one last time before it goes out. A team made the edit; every agent has checked its own work, and the computer has already moved text off faces, evened the voice and brought it to the loudness of reels. You see it finished, as the viewer will, and judge the whole. First read these sheets with pictures from the finished edit: %s. Every picture has its time in the original video. "cut" pictures come in pairs, the last one before a cut and the first one after it.

Look for what an experienced editor would not let through. First the whole: does the first second hold the viewer, does the pace fit the speech, is the story complete, does it keep to one accent colour and one way of doing things, does it close with something to do or a clear last line? Then the details:
- Jump cuts: in a pair, the same person in the same shot who suddenly sits differently. The editor already comes closer or goes back at the ones marked "eased". Where a jump still hurts, move the cut to a better pause, lay a clip, an icon scene or a transition over it, or take the cut out if it saved little. Leave quick cuts alone when the pace wants them.
- Captions: compare them with the words and the sense of the whole speech. Put wrong words, names, numbers and spelling right with "fixes". Captions must not cover a face or text in the picture (move them with "look": capY), and must be easy to read there.
- The shots ("beats"): the big words must read as one story and never hide a face; a weak one gets another design or other big words.
- The picture: graphics on a face, cut off at the edge, too much at once, two things that say the same, a speaker who is cut off when a wide video is shown upright ("look": focus).
- A video that shows a product is calm on purpose: long shots, one short headline, no captions beside it. Never add effects, scenes or cuts there; take away what draws the eye from the product.
- The story: does it make sense without what was cut, does something important fall into a cut, does the pace fit, do the scenes keep to one family of colours?
- The captions may have a style that was made for this video; it stays.
The sound is measured, not heard: %s Never say that you listened to it.

Change only what is wrong. Fewer changes are better than different ones."""


LOOK_AGAIN = """You directed the shots of this video, and now you see them for the first time as the viewer will. First read these sheets with one picture of every beat, in order, taken when its words are on screen: %s. The number above a picture is its position in "beats", then its time and design.

Judge like the head of a studio who decides whether this goes out under the studio's name:
{
  "story": "read only the huge words from picture to picture: do they tell what the video is about, and does each make sense alone?",
  "picture": "does the person stand well: whole head, nothing cut badly, no torn edge of the cut-out, no words over the face?",
  "thing": "where a product or a thing is shown, can it be seen whole, with no words and no crop over it? Give that beat its \"show\" or a design with more of the real picture.",
  "calm": "in a video that shows a thing (the_show_video): is the thing the first thing the eye finds in every picture, is there time to look at it, is there anything that competes with it? Then join beats, take words away, go back to product or full.",
  "type": "is a line broken in a silly place, too long, too small, or a phrase torn between two beats?",
  "rhythm": "do sizes and grounds change from one to the next, is there a quiet one between loud ones, is the first one strong enough to stop a thumb?",
  "meaning": "does every design say what the sentence says, or is it decoration?"
}
Make every weak beat better: another design, other big words, another place to cut the speech, the person on the other side. Leave the good ones exactly as they are. When a cut-out has a torn edge, take a design with the real picture (full, close, frame, split) there."""


def make_look(edit: dict, sheets: list[bytes], live: Live) -> tuple[dict, dict]:
    """The motion agent sees the shots it has directed and makes the weak ones anew. Returns the plan and { who, note }."""
    agent, plan, seen, photos = Agent(live, "Motion"), edit["raw"], edit["seen"], list(edit["seen"].get("photos") or {})
    test = lambda a: check({**plan, **{k: a[k] for k in ("beats", "scenes") if k in a}}, seen["words"], seen["length"], photos, seen.get("typed", ""))  # noqa: E731
    try:
        with tempfile.TemporaryDirectory(prefix="video_editor_") as folder:
            names = [f"shots-{i}.jpg" for i in range(1, len(sheets) + 1)]
            for name, data in zip(names, sheets):
                Path(folder, name).write_bytes(data)
            beats = [{k: b[k] for k in ("words", "design", "side", "show", "big") if k in b} for b in edit["plan"]["beats"]]
            answer = ask_json(need_claude(), "\n\n".join([
                LOOK_AGAIN % ", ".join(names), shape(["beats"]), details(["beats"]), seen["brief"], f"The beats as they are now:\n{json.dumps(beats)}", MATERIAL,
                f"The user says: {edit['wish'].strip()}" if (edit.get("wish") or "").strip() else "",
                f'Answer with JSON only: {{"note": "one short sentence for the user: what you made better, in the language of this text: {json.dumps(str(plan.get("about", ""))[:200], ensure_ascii=False)[1:-1]}", "beats": [the whole list as it should be]}}. Leave "beats" out when all of them are good.',
            ]), folder, test, agent=agent)
    except STOPPED as err:
        print(f"Motion: {type(err).__name__}: {err}")
        agent.done("kept its first shots", True)
        return plan, {"who": "Motion", "note": "kept its first shots"}
    note = str(answer.get("note") or "looked at its shots once more")
    agent.done(note)
    return {**plan, **({"beats": answer["beats"]} if answer.get("beats") else {})}, {"who": "Motion", "note": note}


def make_review(edit: dict, sheets: list[bytes], live: Live) -> tuple[dict, dict]:
    """edit: as Studio keeps it. Returns the plan as it should be and what the reviewer says: { who, note }."""
    agent, plan, seen, photos = Agent(live, "Reviewer"), edit["raw"], edit["seen"], list(edit["seen"].get("photos") or {})
    if skill := skills.picked(seen, plan):  # the one that the director took
        seen = {**seen, "skill": skill}
    keys = [k for k in plan if k not in ("about", "skill", "looks", "like", "caption", "new_sounds")]
    level = seen.get("levels")
    sound = f"the voice went up and down by about {level['spread']} dB, and the editor has evened it out." if level and level["spread"] >= 2 else "the voice is even."
    marks = {j for j in edit.get("jumps", [])}
    cuts = ", ".join(f"{c['start']:.2f} to {c['end']:.2f}{' (eased)' if c['end'] in marks else ''}" for c in edit["plan"]["cuts"]) or "none"

    def reviewed(answer: dict) -> dict:
        new = {k: answer[k] for k in keys if k in answer}
        if isinstance(new.get("look"), dict):
            new["look"] = {**(plan.get("look") or {}), **new["look"]}
        return {**plan, **new}

    try:
        with tempfile.TemporaryDirectory(prefix="video_editor_") as folder:
            names = [f"finished-{i}.jpg" for i in range(1, len(sheets) + 1)]
            for name, data in zip(names, sheets):
                Path(folder, name).write_bytes(data)
            prompt = "\n\n".join([
                JOB % (", ".join(names), sound), TIMES, shape(keys), details(keys, photos, bool(seen.get("stock"))), seen["brief"],
                f"The shots the director planned:\n{json.dumps(edit.get('shots') or [], ensure_ascii=False)}",
                f"The edit:\n{json.dumps({k: plan[k] for k in keys}, ensure_ascii=False)}\n\nThe cuts as they were made, moved out of words where needed: {cuts}",
                MATERIAL, skills.brief(seen), f"The user says: {edit['wish'].strip()}" if (edit.get("wish") or "").strip() else "",
                f'Answer with JSON only: {{"note": "one or two short sentences for the user: what you changed and why, or that it was fine, in the language of this text: {json.dumps(str(plan.get("about", ""))[:200], ensure_ascii=False)[1:-1]}"}} and, for every part that you change, that whole part as it should be, for example "icons": [...]. In "look" give only what changes. Leave out the parts that stay as they are.',
            ])
            answer = ask_json(need_claude(), prompt, folder, lambda a: check(reviewed(a), seen["words"], seen["length"], photos, seen.get("typed", "")), agent=agent)
    except STOPPED as err:
        print(f"Reviewer: {type(err).__name__}: {err}")
        note = "couldn't finish, so the edit is as the team made it"
        agent.done(note, True)
        return plan, {"who": "Reviewer", "note": note}
    note = str(answer.get("note") or "checked")
    agent.done(note)
    return reviewed(answer), {"who": "Reviewer", "note": note}
