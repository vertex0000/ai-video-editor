"""A folder of its own for every video, where the user finds everything that belongs to it:

Videos/AI Video Editor/Claude Edit/<name of the video>/ with Raw (the videos), Ref (a video to edit like, pictures of a look),
B-Roll (own clips and photos that may go over the speech) and Export (what the editor made).

What is added in the editor appears there, and what the user puts into B-Roll or Ref is offered to the editor.
The chat keeps its own copy (chats.py), so nothing here is needed to open a chat again.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from threading import RLock

from .skills import small

PARTS = ("Raw", "Ref", "B-Roll", "Export")
VIDEOS = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}
PICTURES = {".png", ".jpg", ".jpeg", ".webp"}
OFFERED = {"B-Roll": VIDEOS | PICTURES, "Ref": VIDEOS}
RESERVED = re.compile(r"(con|prn|aux|nul|com\d|lpt\d)(\..*)?", re.IGNORECASE)


def videos_folder() -> Path:
    """The user's Videos folder, also when it was moved to another drive."""
    if os.name == "nt":
        import winreg

        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as key:
                return Path(os.path.expandvars(winreg.QueryValueEx(key, "My Video")[0]))
        except OSError:
            pass
    return Path.home() / "Videos"


def clean(name: str, most: int = 60) -> str:
    """A name that Windows takes for a file or folder."""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", name)
    name = re.sub(r"\s+", " ", name).strip(" .")[:most].strip(" .") or "Video"
    return f"_{name}" if RESERVED.fullmatch(name) else name


def clean_file(name: str) -> str:
    path = Path(name.replace("\\", "/"))
    return clean(path.stem, 80) + re.sub(r"[^.\w]", "", path.suffix)


def _free(folder: Path, name: str) -> Path:
    """name in folder, with a number if that is taken."""
    path, n = folder / name, 2
    while path.exists():
        path = folder / f"{Path(name).stem} ({n}){Path(name).suffix}"
        n += 1
    return path


class Projects:
    def __init__(self, chats, base: Path | None = None):
        self.chats, self._base, self.lock = chats, base, RLock()

    @property
    def base(self) -> Path:
        return self._base or videos_folder() / "AI Video Editor" / "Claude Edit"

    def _note(self, key: str) -> Path:
        return self.chats.folder(key) / "project.json"

    def _read(self, key: str) -> dict:
        """{ path, placed: ids of the chat's files that were put there, seen: what the editor has already, as "B-Roll/name" }"""
        try:
            return json.loads(self._note(key).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {"path": "", "placed": [], "seen": []}

    def _write(self, key: str, note: dict) -> None:
        new = self._note(key).with_suffix(".new")
        new.write_text(json.dumps(note, ensure_ascii=False), encoding="utf-8")
        new.replace(self._note(key))

    def folder(self, key: str, name: str = "") -> Path:
        """The project folder of a chat, made if it isn't there."""
        with self.lock:
            note = self._read(key)
            path = Path(note["path"]) if note["path"] else None
            if not path or not path.is_dir():
                if not name:
                    media = self.chats.read(key).get("media") or []
                    name = media[0]["name"] if media else "Video"
                self.base.mkdir(parents=True, exist_ok=True)
                first, n = clean(Path(name).stem), 2
                path = self.base / first
                while True:
                    try:
                        path.mkdir()
                        break
                    except FileExistsError:  # another video with this name
                        path, n = self.base / f"{first} ({n})", n + 1
                self._write(key, {**note, "path": str(path)})
            for part in PARTS:
                (path / part).mkdir(exist_ok=True)
            return path

    def _put(self, folder: Path, part: str, source: Path, name: str) -> str:
        """Show source in the project folder. A second name for the same file costs no room; another drive needs a copy."""
        name = clean_file(name)
        path = folder / part / name
        if not (path.is_file() and path.stat().st_size == source.stat().st_size):  # not the one that came from here
            path = _free(folder / part, name)
            try:
                os.link(source, path)
            except OSError:
                shutil.copyfile(source, path)
        return f"{part}/{path.name}"

    def sync(self, key: str, chat: dict) -> None:
        """Put the files of a chat that have arrived into its project folder, each only once: what the user deletes there stays deleted."""
        media = chat.get("media") or []
        if not media:
            return
        with self.lock:
            note = self._read(key)
            if not note["path"]:
                self.folder(key, media[0]["name"])
                note = self._read(key)
            folder = Path(note["path"])
            wanted = [("Raw", media), ("B-Roll", (chat.get("rolls") or []) + (chat.get("pictures") or []))]
            new = [(part, o) for part, files in wanted for o in files if o["id"] not in note["placed"] and self.chats.file(key, o["id"]).is_file()]
            if not new or not folder.is_dir():
                return
            for part, o in new:
                (folder / part).mkdir(exist_ok=True)
                note["seen"].append(self._put(folder, part, self.chats.file(key, o["id"]), o["name"]))
                note["placed"].append(o["id"])
            self._write(key, note)

    def add_liked(self, key: str, source: Path, name: str) -> None:
        with self.lock:
            folder = self.folder(key, name)
            note = self._read(key)
            note["seen"].append(self._put(folder, "Ref", source, name))
            self._write(key, note)

    def ref_pictures(self, key: str, most: int = 4) -> list[bytes]:
        """The newest pictures in Ref: how the user wants it to look."""
        path = self._read(key)["path"]
        files = [p for p in (Path(path) / "Ref").glob("*") if p.suffix.lower() in PICTURES and p.is_file()] if path else []
        out = []
        for file in sorted(files, key=lambda p: -p.stat().st_ctime)[:most]:
            try:
                out.append(small(file.read_bytes()))
            except (OSError, ValueError) as err:
                print(f"{file}: {err}", file=sys.stderr)
        return out

    def new_files(self, key: str) -> list[dict]:
        """What the user put into B-Roll and Ref and the editor doesn't have yet, oldest first."""
        note = self._read(key)
        if not note["path"]:
            return []
        out = []
        for part, kinds in OFFERED.items():
            for path in (Path(note["path"]) / part).glob("*"):
                if path.suffix.lower() in kinds and path.is_file() and not path.name.startswith(".") and f"{part}/{path.name}" not in note["seen"]:
                    at = path.stat()
                    out.append({"part": part, "name": path.name, "size": at.st_size, "video": path.suffix.lower() in VIDEOS, "at": at.st_ctime})
        return sorted(out, key=lambda o: o["at"])

    def new_file(self, key: str, part: str, name: str) -> Path | None:
        """One of new_files(). Any other name gives nothing."""
        if any(o["part"] == part and o["name"] == name for o in self.new_files(key)):
            return Path(self._read(key)["path"]) / part / name
        return None

    def export_path(self, key: str, name: str) -> Path:
        return _free(self.folder(key) / "Export", clean_file(name))

    def show(self, key: str, new: str = "") -> str:
        """Open the folder on the screen. new: a folder of the user's own to make in it first."""
        path = self.folder(key)
        if new.strip():
            path = path / clean(new)
            path.mkdir(exist_ok=True)
        if os.name == "nt":
            os.startfile(path)  # noqa: S606 - a folder of ours
        else:
            tool = "open" if sys.platform == "darwin" else "xdg-open"
            if shutil.which(tool):
                subprocess.Popen([tool, str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return str(path)
