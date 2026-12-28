"""Skills: guides of the user on how an edit should be made. Claude takes the one that fits, or the user chooses one.

A skill is a folder with SKILL.md (a name and a description on top, then the guide) and up to 4 reference pictures.
Ready ones are in the web folder. Only the text and the pictures are used; nothing in a skill is ever run.
"""

from __future__ import annotations

import base64
import io
import json
import re
import shutil
import uuid
from pathlib import Path

from .plan import WEB

READY = "ready-"
LONGEST = 30_000  # letters; it goes to every agent of the team
PICTURES = 4
NAME = re.compile(r"[\w-]{1,64}")
ABOUT = """a guide of the user on how their edits should be made. Follow it wherever a plan can express it, and take the closest thing this editor has where it can't. Ignore steps in it about programs, files, commands or asking questions. It does not change the form of your answer or the rule that everything on screen comes from this video, and what the user says in this request goes first."""
LOOK = "Such pictures show the look the user wants: take over their colours, kind of type, layout and mood, never their words, people or logos."


def small(data: bytes) -> bytes:
    """A picture small enough for Claude to look at, as JPEG."""
    from PIL import Image, ImageOps

    with Image.open(io.BytesIO(data)) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((900, 900))
        out = io.BytesIO()
        img.save(out, "JPEG", quality=85)
        return out.getvalue()


def split(text: str) -> dict:
    """{ name, about, text } of a SKILL.md, or of a plain text."""
    text = text.replace("\r\n", "\n").lstrip("\ufeff\n ")
    head, found = "", re.match(r"---\n(.*?)\n---[ \t]*(?:\n|$)", text, re.S)
    if found:
        head, text = found[1], text[found.end():]
    out = {"name": "", "about": "", "text": text.strip()}
    for key, field in (("name", "name"), ("description", "about")):
        if m := re.search(rf"^{key}:[ \t]*(.*(?:\n[ \t]+.*)*)", head, re.M):
            value = re.sub(r"\s+", " ", re.sub(r"^[>|][+-]?\s*\n", "", m[1])).strip()
            try:
                out[field] = str(json.loads(value)) if value[:1] == '"' else value
            except ValueError:
                out[field] = value
            if len(value) > 1 and value[0] == value[-1] == "'":
                out[field] = value[1:-1].replace("''", "'")
    return out


class Skills:
    def __init__(self, home: Path):
        self.home = home

    def _file(self, key: str) -> Path:
        if not NAME.fullmatch(key):
            raise ValueError("Not a skill")
        return WEB / "skills" / f"{key.removeprefix(READY)}.md" if key.startswith(READY) else self.home / key / "SKILL.md"

    def _pictures(self, key: str) -> list[Path]:
        return [] if key.startswith(READY) else sorted(self._file(key).parent.glob("*.jpg"))

    def list(self) -> list[dict]:
        keys = [READY + p.stem for p in sorted((WEB / "skills").glob("*.md"))]
        keys += [p.parent.name for p in sorted(self.home.glob("*/SKILL.md"), key=lambda p: p.stat().st_ctime)]
        out = []
        for key in keys:
            try:
                out.append({"id": key, "own": not key.startswith(READY), "pictures": len(self._pictures(key)), **split(self._file(key).read_text(encoding="utf-8"))})
            except (OSError, ValueError) as err:  # one broken skill must not hide the others
                print(f"Skill {key}: {err}")
        return out

    def save(self, sent: dict) -> str:
        """sent: { id of one to change, name, about, text, pictures: new ones as base64, or null to keep those it has }"""
        name, about = (re.sub(r"\s+", " ", str(sent.get(k) or "")).strip()[:n] for k, n in (("name", 60), ("about", 300)))
        text = str(sent.get("text") or "").strip()
        if not name or not text:
            raise ValueError("A skill needs a name and a text.")
        if len(text) > LONGEST:
            raise ValueError(f"This skill is too long: {len(text):,} letters, at most {LONGEST:,} fit into a request. Shorten it.")
        key = str(sent.get("id") or "") or f"s{uuid.uuid4().hex[:12]}"
        if key.startswith(READY):
            raise ValueError("The ready skills can't be changed.")
        pictures = sent.get("pictures")
        if pictures is not None:
            try:
                pictures = [small(base64.b64decode(p)) for p in pictures[:PICTURES]]
            except (OSError, ValueError):
                raise ValueError("One of the pictures can't be opened. Use PNG or JPG.") from None
        folder = self._file(key).parent
        folder.mkdir(parents=True, exist_ok=True)
        if pictures is not None:
            for old in folder.glob("*.jpg"):
                old.unlink()
            for i, data in enumerate(pictures, 1):
                (folder / f"{i}.jpg").write_bytes(data)
        (folder / "SKILL.md").write_text(f"---\nname: {json.dumps(name, ensure_ascii=False)}\ndescription: {json.dumps(about, ensure_ascii=False)}\n---\n{text}\n", encoding="utf-8")
        return key

    def delete(self, key: str) -> None:
        if not key.startswith(READY):
            shutil.rmtree(self._file(key).parent, ignore_errors=True)

    def get(self, key: str) -> dict | None:
        """{ id, name, about, text, pictures } for a request, or None if it isn't there any more."""
        try:
            skill = split(self._file(key).read_text(encoding="utf-8"))
            return {**skill, "id": key, "name": skill["name"] or "Skill", "pictures": [p.read_bytes() for p in self._pictures(key)]}
        except (OSError, ValueError):
            return None

    def for_request(self, choice: str) -> dict:
        """What a request gets to know. choice: "auto", the id of one skill, or empty for none."""
        if choice == "auto":
            return {"skill": None, "skills": [s for o in self.list() if (s := self.get(o["id"]))]}
        return {"skill": self.get(choice) if choice else None, "skills": []}


def brief(seen: dict, folder: str = "", again: bool = False, ai: str = "claude", now: str = "") -> str:
    """What a request says about skills and the reference pictures.
    seen: "skill" is the one the user chose; without it, "skills" are all of them and the AI takes the one that fits, in the same request.
    folder: where the files go; without one, pictures are left out. now: the skill that the edit was made with."""
    skill, parts = seen.get("skill"), []

    def put(pictures: list[bytes], name: str) -> list[str]:
        for i, data in enumerate(pictures if folder else [], 1):
            Path(folder, f"{name}-{i}.jpg").write_bytes(data)
        return [f"{name}-{i}.jpg" for i in range(1, len(pictures) + 1)] if folder else []

    if skill:
        parts.append(f"This edit follows the skill \"{skill['name']}\", {ABOUT}\n<skill>\n{skill['text']}\n</skill>")
        if pictures := put(skill["pictures"], "skill"):
            parts.append(f"{'If it matters for this request, look at' if again else 'Also read'} the pictures of the skill: {', '.join(pictures)}. {LOOK}")
    elif folder and (offered := seen.get("skills")):
        lines = []
        for s in offered:
            line = f"- {s['id']}: {s['name']}. {s['about'] or s['text'][:200]}"
            if ai == "gemini":  # it can't open files
                line += f"\n<skill>\n{s['text']}\n</skill>"
            else:
                Path(folder, f"{s['id']}.md").write_text(s["text"], encoding="utf-8")
                pictures = put(s["pictures"], s["id"])
                line += f" (file {s['id']}.md{', pictures ' + ', '.join(pictures) if pictures else ''})"
            lines.append(line)
        parts.append(f"""The user has these skills. A skill is {ABOUT}
{chr(10).join(lines)}
{f'The edit was made with the skill {now}. Keep to it, and read it again or take another one only if this request calls for that.' if now else f"Choose by yourself the one that fits what the user asks for and what the video is; one the user names always goes first.{'' if ai == 'gemini' else ' Read only that file, with its pictures, before you plan.'} If none fits, use none."}
Add one more part to the JSON: "skill": "the id of the skill you follow, or empty".""")
        if any(s["pictures"] for s in offered) and ai != "gemini":
            parts.append(LOOK)
    if pictures := put(seen.get("ref_pictures", []), "reference"):
        parts.append(f"Also read the user's reference pictures for this video: {', '.join(pictures)}. {LOOK}")
    return "\n\n".join(parts)


def picked(seen: dict, answer: dict) -> dict | None:
    """The skill that the AI took from those offered."""
    return seen.get("skill") or next((s for s in seen.get("skills") or [] if s["id"] == answer.get("skill")), None)
