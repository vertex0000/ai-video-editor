"""One-time setup: connects Claude Desktop and puts an "AI Video Editor" starter on the desktop."""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path


def _claude_config() -> Path:
    if sys.platform == "win32":
        return Path(os.environ["APPDATA"]) / "Claude" / "claude_desktop_config.json"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Claude" / "claude_desktop_config.json"
    return Path.home() / ".config" / "Claude" / "claude_desktop_config.json"


def connect_claude_desktop() -> str:
    path = _claude_config()
    if not path.parent.is_dir():
        return "Claude Desktop isn't installed, so it was not connected. Install it and run this again if you want to use it."
    config = {}
    if path.is_file() and (text := path.read_text(encoding="utf-8-sig")).strip():
        try:
            config = json.loads(text)
        except ValueError:
            return f"Claude Desktop's settings file could not be read, so it was left alone: {path}"
        shutil.copy2(path, path.with_suffix(".backup.json"))
    config.setdefault("mcpServers", {})["ai-video-editor"] = {"command": sys.executable, "args": ["-m", "ai_video_editor.server"]}
    path.write_text(json.dumps(config, indent=2, ensure_ascii=False), encoding="utf-8")
    return "Claude Desktop is connected. Quit it fully and open it again."


def desktop_starter() -> str:
    desktop = Path.home() / "Desktop"
    if sys.platform == "win32":
        import winreg  # the desktop can live in OneDrive

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
            desktop = Path(os.path.expandvars(winreg.QueryValueEx(k, "Desktop")[0]))
        path, text = desktop / "AI Video Editor.bat", f'@echo off\r\nchcp 65001 >nul\r\n"{sys.executable}" -m ai_video_editor open\r\npause\r\n'
    else:
        path, text = desktop / "AI Video Editor.command", f'#!/bin/sh\nexec "{sys.executable}" -m ai_video_editor open\n'
    if not desktop.is_dir():
        return "No desktop folder found. Start the editor with: python -m ai_video_editor open"
    path.write_bytes(text.encode())
    path.chmod(0o755)
    return f'"{path.stem}" is on your desktop. Double-click it to start the editor.'
