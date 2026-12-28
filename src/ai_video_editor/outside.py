"""Lets other AI programs on this computer (Antigravity, Cursor, VS Code) edit the video that is open in the editor.

They start our MCP server (server.py) themselves. It asks the running editor for the video that is loaded, and hands back
an edit plan. The editor's page waits for such questions in next().
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import threading
import time
from pathlib import Path

from .plan import PlanError

NAME = "ai-video-editor"


def _tools() -> dict[str, dict]:
    """config: the program's list of MCP servers. signs: folders that show the program is on this computer."""
    home, roaming = Path.home(), Path(os.environ.get("APPDATA") or Path.home() / ".config")
    programs = Path(os.environ.get("LOCALAPPDATA") or home / ".local" / "share") / "Programs"
    return {
        "antigravity": {"name": "Antigravity", "config": home / ".gemini" / "config" / "mcp_config.json", "list": "mcpServers",
                        "signs": [home / ".gemini" / "antigravity", home / ".gemini" / "antigravity-cli", programs / "Antigravity"], "get": "https://antigravity.google/download"},
        "cursor": {"name": "Cursor", "config": home / ".cursor" / "mcp.json", "list": "mcpServers",
                   "signs": [home / ".cursor", programs / "cursor"], "get": "https://cursor.com/download"},
        "vscode": {"name": "VS Code (Copilot)", "config": roaming / "Code" / "User" / "mcp.json", "list": "servers", "more": {"type": "stdio"},
                   "signs": [roaming / "Code" / "User", programs / "Microsoft VS Code"], "get": "https://code.visualstudio.com/download"},
    }


def _read(path: Path) -> dict:
    """The settings in a file; {} if there is none. Raises ValueError for anything that we could damage by writing it back."""
    text = path.read_text(encoding="utf-8-sig") if path.is_file() else ""
    config = json.loads(text) if text.strip() else {}
    if not isinstance(config, dict):
        raise ValueError
    return config


def add_server(path: Path, group: str = "mcpServers", more: dict | None = None) -> None:
    """Add our MCP server to a program's settings and leave the rest as it is. Raises ValueError if they can't be read."""
    config = _read(path)
    servers = config.setdefault(group, {})
    if not isinstance(servers, dict):
        raise ValueError
    # the app itself runs in pythonw.exe, which can't talk through a pipe
    python = Path(sys.executable)
    if python.name.lower() == "pythonw.exe":
        python = python.with_name("python.exe")
    servers[NAME] = {**(more or {}), "command": str(python), "args": ["-m", "ai_video_editor.server"]}
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_file():
        shutil.copy2(path, path.with_suffix(".backup.json"))
    path.write_text(json.dumps(config, indent=2, ensure_ascii=False), encoding="utf-8")


def tools() -> list[dict]:
    out = []
    for key, tool in _tools().items():
        try:
            connected = NAME in _read(tool["config"]).get(tool["list"], {})
        except (OSError, ValueError, TypeError):
            connected = False
        out.append({"id": key, "name": tool["name"], "get": tool["get"], "here": any(p.exists() for p in tool["signs"]), "connected": connected})
    return out


def connect(key: str) -> None:
    tool = _tools()[key]
    try:
        add_server(tool["config"], tool["list"], tool.get("more"))
    except (OSError, ValueError):
        raise RuntimeError(f"{tool['name']}'s settings file could not be changed, so it was left alone: {tool['config']}") from None


class Outside:
    """Passes the open video to another AI program, and its edit back to the page."""

    def __init__(self, studio):
        self.studio = studio
        self.change = threading.Condition()
        self.waiting, self.seen_at = 0, 0.0  # pages that wait in next(), and when one last did
        self.events: list[dict] = []  # for the page
        self.job = None  # the looking and listening that runs or has just finished
        self.asked = 0.0  # when the page was asked for the video, while it sends it
        self.why_not = ""  # why the page gave no video
        self.last: dict | None = None  # what the program was told about, for its plan

    def _tell(self, event: dict) -> None:
        with self.change:
            if not self.waiting and time.monotonic() - self.seen_at > 5:
                raise RuntimeError("The AI Video Editor's window isn't open. Ask the user to open it and add the video.")
            self.events.append(event)
            self.change.notify_all()

    def next(self, patience: float = 5) -> dict:
        """The page waits here. Returns { video: true } when a program wants the video, { edit: id } for a new edit, or {}."""
        with self.change:
            self.waiting += 1
            try:
                self.change.wait_for(lambda: self.events, patience)
                return self.events.pop(0) if self.events else {}
            finally:
                self.waiting -= 1
                self.seen_at = time.monotonic()

    def refuse(self, why: str) -> None:
        with self.change:
            self.why_not = why
            self.change.notify_all()

    def look(self, job) -> None:
        """The page has handed over the video, and this job watches it."""
        with self.change:
            self.job = job
            self.change.notify_all()

    def watch(self, patience: float = 40) -> dict:
        """What the program sees of the open video: { brief, sheets (paths) }, or { status } while it is not ready."""
        until = time.monotonic() + patience  # the programs give up on a tool that takes too long
        if not self.job:
            if not self.asked:
                self.why_not = ""
                self._tell({"video": True})
                self.asked = time.monotonic()
            with self.change:
                self.change.wait_for(lambda: self.job or self.why_not, patience)
                if not self.job and not self.why_not and not self.events and time.monotonic() - self.asked < 70:
                    return {"status": "The editor is handing over the video"}
                self.asked = 0.0
                if not self.job:
                    self.events = [e for e in self.events if "video" not in e]
                    raise RuntimeError(self.why_not or "The editor didn't answer. Ask the user to look at the editor's window, then try again.")
        self.asked = 0.0
        job = self.job
        job.thread.join(max(1, until - time.monotonic()))
        if job.thread.is_alive():
            return {"status": job.status}
        self.job = None  # a later question looks at whatever is open then
        if job.error:
            raise RuntimeError(job.error)
        self.last = job.result
        paths = []
        for i, sheet in enumerate(self.last["sheets"], 1):
            paths.append(self.studio.folder / f"pictures-{i}.jpg")
            paths[-1].write_bytes(sheet)
        return {"brief": self.last["brief"], "sheets": [str(p) for p in paths]}

    def edit(self, plan: dict) -> dict:
        if not self.last:
            raise RuntimeError("Call watch_video first.")
        try:
            key = self.studio.add_edit(self.last["path"], self.last, plan, self.last["name"])
        except PlanError as err:
            return {"problems": str(err)}
        self._tell({"edit": key})
        return {}
