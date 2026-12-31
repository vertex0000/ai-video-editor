"""Free songs from Openverse (openverse.org), a search over openly licensed sound. No key and no login.

Only songs that may be used in an advert and cut to length are taken: CC0, public domain and CC BY. Openverse does not promise that a licence is right,
so the page of the song is always shown, and what was found (who made it, the licence, where, when) is kept beside the file and beside the finished video.
Only the search words go out, and only when a person searches.
"""

from __future__ import annotations

import ipaddress
import json
import re
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from .speech_model import home

HOME = home() / "music"
ANSWERS = HOME / "searches.json"
API = "https://api.openverse.org/v1/audio/"
AGENT = "video-editor (desktop tool)"
LICENCES = {"cc0": "CC0 (public domain)", "pdm": "Public domain", "by": "CC BY"}
DAY, MOST, KEEP = 24 * 3600, 40_000_000, 40
ID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
_lock = threading.Lock()


def _public(url: str) -> None:
    """The address of a song comes from a stranger's list: never one inside the user's own network."""
    host = urllib.parse.urlsplit(url)
    if host.scheme != "https" or not host.hostname:
        raise RuntimeError("This song has no safe address.")
    if urllib.request.getproxies().get("https"):
        return  # the proxy looks it up
    try:
        found = {a[4][0] for a in socket.getaddrinfo(host.hostname, 443)}
    except OSError:
        raise RuntimeError("Couldn't reach the place where this song is.") from None
    if not all(ipaddress.ip_address(a).is_global for a in found):
        raise RuntimeError("This song has no safe address.")


class _Careful(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _public(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _get(url: str, what: str, most: int = MOST) -> bytes:
    _public(url)
    try:
        with urllib.request.build_opener(_Careful).open(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=30) as res:
            body = res.read(most + 1)
    except urllib.error.HTTPError as err:
        raise RuntimeError(f"{what} has no free searches left for now. Try again later." if err.code == 429 else f"{what} answered with an error ({err.code}).") from None
    except (OSError, ValueError):
        raise RuntimeError(f"Couldn't reach {what}. Is there internet?") from None
    if len(body) > most:
        raise RuntimeError("That song is too large.")
    return body


def _read(o: dict) -> dict | None:
    """One answer of the site as we keep it, or None if it may not be used."""
    link = lambda v: v if isinstance(v, str) and v.startswith("https://") else ""  # noqa: E731
    page, file = link(o.get("foreign_landing_url")), link(o.get("url"))
    seconds = (o.get("duration") or 0) / 1000
    if o.get("license") not in LICENCES or o.get("mature") or not page or not file or not ID.fullmatch(str(o.get("id"))) or not 20 <= seconds <= 900:
        return None
    by = str(o.get("creator") or "")[:80]
    if o["license"] == "by" and not by:
        return None  # nobody to name
    version = str(o.get("license_version") or "")[:8]
    return {"id": o["id"], "title": str(o.get("title") or "Song")[:80], "by": by, "licence": f"{LICENCES[o['license']]}{f' {version}' if o['license'] == 'by' else ''}".strip(), "licencePage": link(o.get("license_url")),
            "page": page, "len": round(seconds), "credit": o["license"] == "by", "from": str(o.get("source") or "")[:30].replace("_", " "), "file": file}


def _answers() -> dict:
    try:
        return {k: v for k, v in json.loads(ANSWERS.read_text(encoding="utf-8")).items() if time.time() - v["at"] < DAY}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {}


def search(words: str) -> list[dict]:
    words = " ".join(words.split())[:80]
    if not words:
        return []
    name = words.lower()
    with _lock:
        if name in (kept := _answers()):
            return kept[name]["songs"]
    query = urllib.parse.urlencode({"q": words, "category": "music", "license": ",".join(LICENCES), "page_size": 20, "mature": "false"})
    try:
        songs = [s for o in json.loads(_get(f"{API}?{query}", "Openverse", 3_000_000)).get("results") or [] if (s := _read(o))]
    except (ValueError, KeyError, TypeError, AttributeError):
        raise RuntimeError("Openverse answered in a way that can't be read.") from None
    with _lock:
        HOME.mkdir(parents=True, exist_ok=True)
        ANSWERS.write_text(json.dumps(dict(list((_answers() | {name: {"at": time.time(), "songs": songs}}).items())[-100:])), encoding="utf-8")
    return songs


def shown(song: dict) -> dict:
    return {k: v for k, v in song.items() if k != "file"}


def about(key: str) -> dict:
    """What was kept about a song, also when its file is gone again."""
    path = HOME / f"{key}.json"
    return json.loads(path.read_text(encoding="utf-8")) if ID.fullmatch(key) and path.is_file() else fetch(key)[1]


def fetch(key: str) -> tuple[Path, dict]:
    """Bring one song from a search to this computer, with what is known about it."""
    if not ID.fullmatch(key):
        raise RuntimeError("Search for this song again.")
    path, about = HOME / f"{key}.audio", HOME / f"{key}.json"
    if path.is_file() and about.is_file():
        path.touch()
        return path, json.loads(about.read_text(encoding="utf-8"))
    with _lock:
        song = next((s for v in _answers().values() for s in v["songs"] if s["id"] == key), None)
    if not song:
        raise RuntimeError("Search for this song again.")
    body = _get(song["file"], "The place where this song is")
    if body[:1] == b"<" or len(body) < 20_000:
        raise RuntimeError("There is no song at its address any more.")
    HOME.mkdir(parents=True, exist_ok=True)
    song = {**shown(song), "taken": time.strftime("%Y-%m-%d")}
    path.write_bytes(body)
    about.write_text(json.dumps(song, ensure_ascii=False), encoding="utf-8")
    for old in sorted(HOME.glob("*.audio"), key=lambda p: p.stat().st_mtime, reverse=True)[KEEP:]:
        old.unlink(missing_ok=True)  # a chat keeps its own copy; the note about the licence stays
    return path, song
