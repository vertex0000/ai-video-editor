"""Free video clips from Pexels and Pixabay that go with the speech (B-roll), or a photo where there is no clip (see photo_sites.py).

Needs a free key: the user's own, kept on this computer, or the one in the owner's table.

Only the few search words that Claude wrote go to these sites, never the video or what is said in it.
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from . import photo_sites
from .speech_model import home

HOME = home()
KEY = HOME / "pexels-key.txt"
CLIPS = HOME / "clips"
MOST = 60_000_000  # bytes of one clip
KEEP = 80  # clips on this computer
AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) video-editor"  # Pexels turns Python's own name away


def own_key() -> str:
    try:
        return KEY.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def key() -> str:
    return own_key() or photo_sites.keys.get("pexels", "")


def ready() -> bool:
    """Is there anywhere to look for something to show?"""
    return bool(key()) or any(site in photo_sites.keys for site in photo_sites.AGENTS)


def _search(words: str, upright: bool, secret: str) -> list[dict]:
    query = urllib.parse.urlencode({"query": words, "orientation": "portrait" if upright else "landscape", "per_page": 15})
    ask = urllib.request.Request(f"https://api.pexels.com/v1/videos/search?{query}", headers={"Authorization": secret, "User-Agent": AGENT})
    try:
        with urllib.request.urlopen(ask, timeout=20) as res:
            return json.load(res).get("videos") or []
    except urllib.error.HTTPError as err:
        why = {401: "Pexels doesn't know this key. Copy it again from pexels.com/api.", 403: "Pexels doesn't accept this key. Copy it again from pexels.com/api.", 429: "This hour's free Pexels searches are used up. Try again later."}
        raise RuntimeError(why.get(err.code, f"Pexels answered with an error ({err.code}).")) from None
    except (OSError, ValueError):
        raise RuntimeError("Couldn't reach Pexels. Check the internet connection.") from None


def save_key(secret: str) -> None:
    """Try the key and keep it. An empty one takes it away."""
    secret = secret.strip()
    if not secret:
        return KEY.unlink(missing_ok=True)
    if not re.fullmatch(r"[\w-]{20,200}", secret):
        raise RuntimeError("That doesn't look like a Pexels key. Copy it again from pexels.com/api.")
    _search("city", False, secret)
    HOME.mkdir(parents=True, exist_ok=True)
    KEY.write_text(secret, encoding="utf-8")


def _best(videos: list[dict], seconds: float, used: set) -> tuple[dict, dict] | None:
    """The first good hit that is long enough, and its smallest file that still looks sharp."""
    fits = [v for v in videos if v.get("id") not in used]
    fits.sort(key=lambda v: (v.get("duration") or 0) < seconds)  # keeps Pexels' own order otherwise
    for v in fits:
        files = [f for f in v.get("video_files") or [] if f.get("file_type") == "video/mp4" and str(f.get("link", "")).startswith(("https://", *photo_sites.PLACES["pixabay"])) and f.get("width") and f.get("height")]
        side = lambda f: min(f["width"], f["height"])  # noqa: E731
        sharp = sorted((f for f in files if side(f) >= 700), key=side) or sorted(files, key=side, reverse=True)
        if sharp:
            return v, sharp[0]
    return None


def path_of(clip: str) -> Path | None:
    path = CLIPS / f"{clip}.mp4"
    return path if re.fullmatch(r"(pixabay-)?\d{1,15}", clip) and path.is_file() else None


def _fetch(url: str, to: Path) -> None:
    part = to.with_suffix(".part")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=30) as res, part.open("wb") as f:
            while block := res.read(1 << 18):
                f.write(block)
                if f.tell() > MOST:
                    raise RuntimeError("too large")
        part.replace(to)
    finally:
        part.unlink(missing_ok=True)


def _tidy(keep: set[str]) -> None:
    clips = sorted(CLIPS.glob("*.mp4"), key=lambda p: p.stat().st_mtime, reverse=True)
    for p in [p for p in clips if p.stem not in keep][KEEP:]:
        p.unlink(missing_ok=True)


def fill(plan: dict, upright: bool, found: dict, on_status=lambda text, value=None: None) -> str:
    """Get the clips that a checked plan searches for. An entry without a clip is taken out. found: searches made before.

    Returns what went wrong, in words for the user, or "".
    """
    wanted = [o for o in plan.get("broll", []) if "search" in o]
    if not wanted:
        return ""
    trouble: dict[str, str] = {}  # what a site said: the key, the limit or the connection, so the next searches there would fail too
    secret, no_photo = key(), ""
    sites = [*(["pexels"] if secret else []), *(["pixabay"] if "pixabay" in photo_sites.keys else [])]

    def clips(site: str, words: str) -> list[dict]:
        return photo_sites.videos(words) if site == "pixabay" else _search(words, upright, secret) or _search(words, not upright, secret)

    CLIPS.mkdir(parents=True, exist_ok=True)
    used = {o["id"] for o in found.values()}
    for i, o in enumerate(wanted):
        on_status(f"Getting free clips and photos: {o['search']}", i / len(wanted))
        name = f"{o['search'].lower()}|{upright}|{'photo' if o.get('photo') else ''}"
        for site in [] if o.get("photo") else sites:
            if name in found or site in trouble:
                continue
            try:
                if hit := _best(clips(site, o["search"]), o["end"] - o["start"], used):
                    video, file = hit
                    if not path_of(str(video["id"])):
                        _fetch(file["link"], CLIPS / f"{video['id']}.mp4")
                    used.add(video["id"])
                    user = video.get("user") or {}
                    found[name] = {"id": video["id"], "by": str(user.get("name") or ""), "page": str(video.get("url") or "")}
            except (RuntimeError, OSError) as err:
                if isinstance(err, RuntimeError) and str(err) != "too large":
                    trouble[site] = str(err)
        if name not in found:  # a photo was asked for, or there is no clip
            photo, wrong = photo_sites.for_agent(o["search"], upright, used)
            no_photo = no_photo or wrong
            if photo:
                used.add(photo["id"])
                found[name] = photo
        if hit := found.get(name):
            o |= {"picture": hit["id"], "by": hit["by"], "page": hit["page"], "byPage": hit["byPage"]} if "site" in hit else {"stock": str(hit["id"]), "by": hit["by"], "page": hit["page"]}
    missing = [o["search"] for o in wanted if "stock" not in o and "picture" not in o]
    plan["broll"] = [o for o in plan["broll"] if "search" not in o or "stock" in o or "picture" in o]
    _tidy({str(o["id"]) for o in found.values()})
    if not missing:
        return ""
    why = " ".join(dict.fromkeys(filter(None, [*trouble.values(), no_photo]))) or ("" if ready() else "Free clips and photos need a key.")
    if why:
        return f"{why} So {len(missing)} clip{'s are' if len(missing) != 1 else ' is'} missing."
    return f"No free clip or photo found for: {', '.join(missing)}."

