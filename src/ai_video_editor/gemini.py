"""Asks Google Gemini for an edit plan, with the user's own free key. The key stays on this computer."""

from __future__ import annotations

import base64
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

from .speech_model import home

KEY = home() / "gemini-key.txt"
URL = "https://generativelanguage.googleapis.com/v1beta/models"
# all have free use, each with its own daily limit: when one is used up or gone, the next one answers
MODELS = ("gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite")


def key() -> str:
    try:
        return KEY.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def _call(path: str, secret: str, body: dict | None = None, timeout: float = 30) -> dict:
    # the key goes in a header, so that it never shows up in an address or a log
    req = urllib.request.Request(URL + path, None if body is None else json.dumps(body).encode(), {"x-goog-api-key": secret, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.load(res)


def _why(err: urllib.error.HTTPError) -> str:
    try:
        return str(json.loads(err.read())["error"]["message"])[:300]
    except (ValueError, KeyError, TypeError, OSError):
        return f"error {err.code}"


def save_key(secret: str) -> None:
    """Try the key and keep it. An empty one removes it."""
    secret = secret.strip()
    if not secret:
        return KEY.unlink(missing_ok=True)
    if not secret.isascii() or not secret.isprintable() or " " in secret:
        raise RuntimeError("That doesn't look like a Gemini key. Copy it again from Google's page.")
    try:
        _call("?pageSize=1", secret)
    except urllib.error.HTTPError as err:
        raise RuntimeError(f"Google didn't accept this key: {_why(err)}") from None
    except OSError as err:
        raise RuntimeError(f"Google could not be reached to test the key: {err}") from None
    KEY.parent.mkdir(parents=True, exist_ok=True)
    with os.fdopen(os.open(KEY, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write(secret)


def ask(prompt: str, folder: str) -> str:
    """One answer. The pictures in the folder go along, because Gemini can't open files here."""
    secret = key()
    if not secret:
        raise RuntimeError("Gemini isn't connected yet. Add your free key in AI settings.")
    parts: list[dict] = []
    for file in sorted(Path(folder).iterdir()):
        if kind := {".jpg": "image/jpeg", ".png": "image/png"}.get(file.suffix):
            parts += [{"text": f"The file {file.name}:"}, {"inline_data": {"mime_type": kind, "data": base64.b64encode(file.read_bytes()).decode()}}]
    body = {"contents": [{"role": "user", "parts": [*parts, {"text": prompt}]}], "generationConfig": {"responseMimeType": "application/json"}}
    used_up, why = True, ""
    for model in MODELS:
        for again in (True, False):
            try:
                got = _call(f"/{model}:generateContent", secret, body, 600)
            except urllib.error.HTTPError as err:
                why = _why(err)
                if err.code in (500, 503) and again:  # Google is busy for a moment
                    time.sleep(5)
                    continue
                if err.code not in (404, 429, 500, 503):
                    raise RuntimeError(f"Gemini couldn't answer: {why}") from None
                used_up = used_up and err.code in (404, 429)
                break
            except OSError as err:
                raise RuntimeError(f"Gemini could not be reached: {err}") from None
            said = (got.get("candidates") or [{}])[0]
            text = "".join(p.get("text", "") for p in (said.get("content") or {}).get("parts", []) if not p.get("thought"))
            if text:
                return text
            why = str(said.get("finishReason") or (got.get("promptFeedback") or {}).get("blockReason") or "an empty answer")
            raise RuntimeError(f"Gemini gave no edit: {why}. Try again, or choose another AI.")
    if used_up:
        raise RuntimeError(f"The free use of Gemini is used up for now. Try again later, or choose another AI. Google says: {why}")
    raise RuntimeError(f"Gemini is too busy right now. Try again in a few minutes. Google says: {why}")
