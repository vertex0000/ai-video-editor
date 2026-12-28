"""The editor as a program of its own on Windows: one window, no browser and no terminal.

The installer starts this with pythonw.exe, which has no console. Whatever is printed goes to a log file instead.
"""

from __future__ import annotations

import ctypes
import os
import sys
import traceback
from pathlib import Path

NAME = "AI Video Editor"
HOME = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share") / "AI Video Editor data"
PORT = 8766  # not the port the Claude app uses, and always the same: the window keeps layouts and saved looks per address


def _already_open() -> bool:
    """True if the editor runs already. Then its window comes to the front."""
    kernel, user = ctypes.WinDLL("kernel32", use_last_error=True), ctypes.windll.user32
    kernel.CreateMutexW(None, False, "ai-video-editor-app")  # Windows lets go of it when the program ends
    if ctypes.get_last_error() != 183:  # ERROR_ALREADY_EXISTS
        return False
    if window := user.FindWindowW(None, NAME):
        user.ShowWindow(window, 9)  # SW_RESTORE
        user.SetForegroundWindow(window)
    return True


def _open_window() -> None:
    import webview

    from .studio import Studio

    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.create_window(
        NAME, Studio(PORT).start(), width=1440, height=900, min_size=(900, 600), maximized=True,
        background_color="#141414", confirm_close=True, text_select=True,
    )
    webview.start(
        gui="edgechromium", private_mode=False, storage_path=str(HOME / "window"), icon=str(Path(sys.executable).with_name("icon.ico")),
        localization={"global.quitConfirmation": "Close the editor? The edit on the timeline is not kept, so export your video first."},
    )


def main() -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    log = HOME / "log.txt"
    if _already_open():
        return
    sys.stdout = sys.stderr = log.open("w", encoding="utf-8", buffering=1)
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("vertex0000.ai-video-editor")
        _open_window()
    except Exception:  # noqa: BLE001 - without a console nobody would see it
        traceback.print_exc()
        ctypes.windll.user32.MessageBoxW(None, f"The editor could not start. Send this file to Claude:\n{log}", NAME, 0x10)
        sys.exit(1)


if __name__ == "__main__":
    main()
