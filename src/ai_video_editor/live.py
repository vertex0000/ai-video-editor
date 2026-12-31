"""What the agents are doing right now, for the live screen. Everything here comes from Claude's own output while it is written:
nothing is made up or played back from the finished plan."""

from __future__ import annotations

import json
import re
import time
from threading import Lock

from .plan import picture

NAMES = {"camera": "camera", "cam3d": "3D camera", "scenes": "scene", "big_words": "big word", "icons": "icon", "broll": "clip", "shorts": "Short", "sounds": "sound", "cuts": "cut", "slow": "slow motion", "speakers": "speaker", "second": "translation", "transitions": "transition", "fixes": "correction", "key": "key word", "shots": "shot", "beats": "shot"}


class Stopped(Exception):
    """The user pressed Stop."""


class Cancelled(RuntimeError):
    """This one agent isn't needed after all."""


class Pieces:
    """Reads a JSON answer while it arrives. Gives back each entry of its top-level lists as soon as that entry is complete."""

    def __init__(self):
        self.text, self.at, self.stack, self.quoted, self.skip = "", 0, [], False, False
        self.begin = 0  # where the current string or list entry began
        self.word = self.key = ""

    def feed(self, more: str) -> list[tuple[str, object]]:
        self.text += more
        out = []
        while self.at < len(self.text):
            c, i = self.text[self.at], self.at
            self.at += 1
            if self.quoted:
                if self.skip:
                    self.skip = False
                elif c == "\\":
                    self.skip = True
                elif c == '"':
                    self.quoted = False
                    if self.stack == ["{"]:
                        self.word = self.text[self.quote + 1:i]
                continue
            if not self.stack and c != "{":  # words before the JSON
                continue
            if c == '"':
                self.quoted, self.quote = True, i
            elif c == ":" and self.stack == ["{"]:
                self.key = self.word
            elif c in "{[":
                self.stack.append(c)
                if self.stack == ["{", "["]:
                    self.begin = i + 1
            elif c in ",]" and self.stack == ["{", "["]:
                out += self._entry(self.text[self.begin:i])
                self.begin = i + 1
                if c == "]":
                    self.stack.pop()
            elif c in "}]" and self.stack:
                self.stack.pop()
        return out

    def begun(self) -> tuple[str, str]:
        """The entry that is being written right now: its list, and what there is of it."""
        return (self.key, self.text[self.begin:]) if self.stack[:2] == ["{", "["] else ("", "")

    def _entry(self, text: str) -> list[tuple[str, object]]:
        try:
            return [(self.key, json.loads(text))]
        except ValueError:  # an empty list, or something the check will complain about
            return []


def place(part: str, o, words: list[dict], length: float) -> dict | None:
    """An entry of the plan as something to show at a time: { part, label, start, end, item }. None if it makes no sense (yet)."""
    try:
        if part == "key":
            w = words[o]
            return {"part": part, "label": w["word"], "start": w["start"], "end": w["end"], "item": o}
        if part not in NAMES or not isinstance(o, dict):
            return None
        if "word" in o:
            start = end = words[o["word"]]["start"]
        elif "words" in o:
            start, end = words[o["words"][0]]["start"], words[o["words"][1]]["end"]
        elif "at" in o:
            start = end = float(o["at"])
        else:
            start, end = float(o["start"]), float(o["end"])
        if not 0 <= start <= length:
            return None
        text = o.get("title") or o.get("search") or o.get("clip") or o.get("text") or o.get("sound") or o.get("move") or o.get("type") or o.get("icon") or o.get("why") or o.get("lines") or o.get("seen") or o.get("name") or o.get("tpl") or o.get("design") or NAMES[part]
        if isinstance(text, list):
            text = ", ".join(map(str, text))
        return {"part": part, "label": re.sub("^(emoji|logo):", "", " ".join(str(text).split()))[:80], "start": round(start, 2), "end": round(min(length, max(start, end)), 2), "item": o}
    except (KeyError, IndexError, TypeError, ValueError):
        return None


class Live:
    """The list of everything that happened, in order. The page asks for what is new."""

    def __init__(self):
        self.events: list[dict] = []
        self.lock, self.began = Lock(), time.monotonic()
        self.words: list[dict] = []
        self.length = 0.0
        self.waiting: list[str] | None = None
        self.stopped, self.running = False, set()  # the programs that work for this job

    def stop(self) -> None:
        """End the job now, also in the middle of an answer."""
        self.stopped = True
        for run in list(self.running):
            run.kill()

    def add(self, kind: str, who: str = "", **more) -> None:
        if self.waiting:
            if kind != "item":
                return
            agents, self.waiting = self.waiting, None
            self.heard(self.words, self.length, agents)
        with self.lock:
            self.events.append({"kind": kind, "who": who, "t": round(time.monotonic() - self.began, 1), **more})

    def since(self, n: int) -> list[dict]:
        with self.lock:
            return self.events[max(0, n):]

    def wait(self, words: list[dict], length: float, agents: list[str]) -> None:
        """For the chat: the screen only opens once something for the timeline is written, not for a question."""
        self.words, self.length, self.waiting = words, length, agents

    def open(self) -> None:
        """Something for the timeline is coming: show the screen now."""
        if self.waiting:
            agents, self.waiting = self.waiting, None
            self.heard(self.words, self.length, agents)

    def heard(self, words: list[dict], length: float, agents: list[str]) -> None:
        self.words, self.length = words, length
        self.add("ready", length=round(length, 2), agents=agents, words=[[w["word"], w["start"], w["end"]] for w in words])

    def final(self, plan: dict) -> None:
        """The plan that was accepted, so that the screen ends on what is really in the edit."""
        self.add("final", items=[p for part in NAMES for o in plan.get(part) or [] if (p := place(part, o, self.words, self.length))])


class Agent:
    """One agent's line to the live screen. brain._ask tells it what Claude does."""

    def __init__(self, live: Live | None, who: str):
        self.live, self.who, self.pieces, self.doing = live or Live(), who, Pieces(), ""
        self.run, self.cancelled = None, False
        self.aimed = -1

    def cancel(self) -> None:
        """Its work isn't needed: end it, without ending the others."""
        self.cancelled = True
        if self.run:
            self.run.kill()

    def state(self, doing: str) -> None:
        """start, think, read, write, fix, done, failed or skip (not needed)"""
        if doing != self.doing:
            self.doing = doing
            self.live.add("state", self.who, doing=doing)

    def read(self, name: str) -> None:
        self.state("read")
        self.live.add("read", self.who, file=name)

    def wrote(self, text: str) -> None:
        self.state("write")
        for part, o in self.pieces.feed(text):
            if part == "new_sounds" and isinstance(o, dict):
                self.live.add("made", self.who, what="sound", name=str(o.get("name") or "")[:40])
            if at := place(part, o, self.live.words, self.live.length):
                if part == "icons":
                    at["picture"] = picture(o.get("icon")) or ""
                    if at["picture"] and not o.get("text"):
                        at["label"] = at["picture"].split(":")[-1].replace("-", " ")
                self.live.add("item", self.who, **at)
        part, now = self.pieces.begun()
        if part in NAMES and self.pieces.begin != self.aimed and (t := self._time(now)) is not None:
            self.aimed = self.pieces.begin
            self.live.add("aim", self.who, part=part, start=round(t, 2))  # it has said where, and is still writing what

    def _time(self, text: str) -> float | None:
        """Where in the video an unfinished entry will be, as soon as that is written."""
        if not (hit := re.search(r'"(words?|start|at)"\s*:\s*\[?\s*(\d+(?:\.\d+)?)\s*[,\]}]', text)):
            return None
        words, n = self.live.words, float(hit[2])
        if hit[1].startswith("word"):
            return words[int(n)]["start"] if int(n) < len(words) else None
        return n if n <= self.live.length else None

    def again(self, why: str = "") -> None:
        """Its answer had mistakes, and it writes the whole of it once more."""
        self.pieces, self.aimed = Pieces(), -1
        self.state("fix")
        self.live.add("again", self.who, why=why.replace("The plan needs these corrections:\n- ", "").split("\n")[0][:160])

    def done(self, note: str, failed: bool = False) -> None:
        self.state("failed" if failed else "done")
        self.live.add("note", self.who, text=note)
