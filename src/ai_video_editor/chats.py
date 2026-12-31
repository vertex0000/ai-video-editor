"""Keeps the chats of the app on this computer: what was said, the edit that belongs to it, and its videos.

A chat is a folder: chat.json (messages and the editor's project, as the page sent them), files/ (videos, photos and sounds),
and edits/ (what Claude needs to go on with an edit it made).
"""

from __future__ import annotations

import base64
import json
import re
import shutil
import sys
import time
from pathlib import Path
from threading import Lock

NAME = re.compile(r"[\w-]{1,64}")


class Chats:
    def __init__(self, home: Path):
        self.home = home
        self.lock = Lock()

    @staticmethod
    def known(name: str) -> bool:
        """Only names like these become folders and files."""
        return bool(NAME.fullmatch(name))

    def folder(self, key: str) -> Path:
        if not NAME.fullmatch(key):
            raise ValueError("Not the name of a chat")
        return self.home / key

    def list(self) -> list[dict]:
        out = []
        for path in self.home.glob("*/chat.json"):
            try:
                chat = json.loads(path.read_text(encoding="utf-8"))
                out.append({"id": path.parent.name, "title": str(chat.get("title") or "Chat"), "at": path.stat().st_mtime})
            except (OSError, ValueError, AttributeError) as err:  # one broken chat must not hide the others
                print(f"{path}: {err}", file=sys.stderr)
        return sorted(out, key=lambda c: -c["at"])

    def read(self, key: str) -> dict:
        return json.loads((self.folder(key) / "chat.json").read_text(encoding="utf-8"))

    def write(self, key: str, chat: dict) -> None:
        folder = self.folder(key)
        with self.lock:
            folder.mkdir(parents=True, exist_ok=True)
            new = folder / "chat.new"  # first beside it, so that a crash can't leave half a chat
            new.write_text(json.dumps(chat, ensure_ascii=False), encoding="utf-8")
            new.replace(folder / "chat.json")

    def delete(self, key: str) -> None:
        with self.lock:
            shutil.rmtree(self.folder(key), ignore_errors=True)

    def file(self, key: str, name: str) -> Path:
        if not NAME.fullmatch(name):
            raise ValueError("Not the name of a file")
        return self.folder(key) / "files" / name

    def write_edit(self, key: str, name: str, edit: dict) -> None:
        """edit: as Studio keeps it. The pictures Claude saw are kept too, so that it can go on later."""
        path = self.folder(key) / "edits" / f"{name}.json"
        if path.is_file() or not NAME.fullmatch(name):
            return
        seen = {**edit["seen"], "sheets": [base64.b64encode(s).decode() for s in edit["seen"]["sheets"]],
                "photos": {k: base64.b64encode(v).decode() for k, v in edit["seen"].get("photos", {}).items()}}
        if ref := seen.get("reference"):  # a video that the user likes, see reference.py
            seen["reference"] = {**ref, "sheets": [base64.b64encode(s).decode() for s in ref["sheets"]], "colours": base64.b64encode(ref["colours"]).decode()}
        for k in ("skill", "skills", "ref_pictures"):  # chosen anew with every request
            seen.pop(k, None)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({**edit, "seen": seen}, ensure_ascii=False), encoding="utf-8")

    def read_edits(self, key: str) -> dict[str, dict]:
        out = {}
        for path in (self.folder(key) / "edits").glob("*.json"):
            edit = json.loads(path.read_text(encoding="utf-8"))
            seen = edit["seen"]
            seen["sheets"] = [base64.b64decode(s) for s in seen["sheets"]]
            seen["photos"] = {k: base64.b64decode(v) for k, v in seen["photos"].items()}
            if ref := seen.get("reference"):
                ref.update(sheets=[base64.b64decode(s) for s in ref["sheets"]], colours=base64.b64decode(ref["colours"]))
            out[path.stem] = edit
        return out

    def drop_unused(self, key: str, files: list[str], edits: list[str]) -> None:
        """Older versions of an edit, and videos that were taken out, only take up room."""
        for folder, keep in (("files", set(files)), ("edits", {f"{e}.json" for e in edits})):
            for path in (self.folder(key) / folder).glob("*"):
                if path.name not in keep and time.time() - path.stat().st_mtime > 3600:  # not one that is just arriving
                    path.unlink(missing_ok=True)
