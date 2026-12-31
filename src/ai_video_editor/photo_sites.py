"""Free photos from Pexels, Pixabay and Unsplash.

The keys stay in the owner's private table (docs/library.js reads them after the login) and are only held in memory here: they are never written
to a file, a log or a message. Only the search words go to the sites, never the video or what is said in it.

What the sites ask for: say whose photo it is and link to it (all), keep an answer for 24 hours (Pixabay), show results from the site's own
addresses and tell it when a photo is taken (Unsplash). Unsplash is for "non-automated" use, so only a person's own search asks it, never an agent.
"""

from __future__ import annotations

import io
import json
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from .speech_model import home

HOME = home()
PHOTOS, ANSWERS = HOME / "photos", HOME / "photo-searches.json"
NAMES = {"pexels": "Pexels", "pixabay": "Pixabay", "unsplash": "Unsplash"}
ROWS = {"PEXELS_API_KEY": "pexels", "PIXABAY_API_KEY": "pixabay", "UNSPLASH_ACCESS_KEY": "unsplash"}  # name in the table: site
AGENTS = ("pexels", "pixabay")  # who may be asked without a person
API = {"pexels": "https://api.pexels.com/v1/search", "pixabay": "https://pixabay.com/api/", "unsplash": "https://api.unsplash.com/search/photos"}
PLACES = {"pexels": ("https://images.pexels.com/",), "pixabay": ("https://pixabay.com/get/", "https://cdn.pixabay.com/"), "unsplash": ("https://images.unsplash.com/", "https://plus.unsplash.com/")}
TOLD = "https://api.unsplash.com/"  # where Unsplash hears that a photo was taken
FROM = "utm_source=video_editor&utm_medium=referral"  # Unsplash wants this on its links
AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) video-editor"
DAY, MOST, KEEP = 24 * 3600, 25_000_000, 80
ID = re.compile(r"(pexels|pixabay|unsplash)-([\w-]{1,40})")

keys: dict[str, str] = {}
_lock = threading.Lock()


def set_keys(rows: dict) -> list[str]:
    """Take over what the owner's table holds, instead of what was there. Returns the sites that can be asked now."""
    fresh = {site: rows[name].strip() for name, site in ROWS.items() if isinstance(rows.get(name), str) and re.fullmatch(r"[\w-]{10,200}", rows[name].strip())}
    with _lock:
        keys.clear()
        keys.update(fresh)
    return sites()


def sites() -> list[str]:
    return [s for s in NAMES if s in keys]


def _ask(site: str, url: str, headers: dict | None = None) -> bytes:
    """Addresses can hold a key, so no error from here shows one."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT, **(headers or {})}), timeout=20) as res:
            body = res.read(MOST + 1)
    except urllib.error.HTTPError as err:
        why = {400: "didn't accept the key or the words", 401: "doesn't know the key in your table", 403: "doesn't accept the key, or this hour's searches are used up", 429: "has no free searches left for now"}
        raise RuntimeError(f"{NAMES[site]} {why.get(err.code, f'answered with an error ({err.code})')}.") from None
    except (OSError, ValueError):
        raise RuntimeError(f"Couldn't reach {NAMES[site]}.") from None
    if len(body) > MOST:
        raise RuntimeError(f"That photo from {NAMES[site]} is too large.")
    return body


def _mark(link: str) -> str:
    return f"{link}{'&' if '?' in link else '?'}{FROM}"


def _search(site: str, words: str, upright: bool) -> list[dict]:
    """The photos in the site's own order: { id, site, by, byPage, page, thumb, full, told }."""
    secret, out = keys[site], []
    if site == "pexels":
        query = {"query": words, "orientation": "portrait" if upright else "landscape", "per_page": 15}
        for p in json.loads(_ask(site, f"{API[site]}?{urllib.parse.urlencode(query)}", {"Authorization": secret})).get("photos") or []:
            out.append({"id": p["id"], "by": p.get("photographer"), "byPage": p.get("photographer_url"), "page": p.get("url"), "thumb": p["src"]["medium"], "full": p["src"]["large2x"]})
    elif site == "pixabay":
        query = {"key": secret, "q": words[:100], "image_type": "photo", "orientation": "vertical" if upright else "horizontal", "safesearch": "true", "per_page": 15}
        for p in json.loads(_ask(site, f"{API[site]}?{urllib.parse.urlencode(query)}")).get("hits") or []:
            out.append({"id": p["id"], "by": p.get("user"), "byPage": f"https://pixabay.com/users/{p.get('user_id')}/", "page": p.get("pageURL"), "thumb": p["webformatURL"], "full": p["largeImageURL"]})
    else:
        query = {"query": words, "orientation": "portrait" if upright else "landscape", "per_page": 15, "content_filter": "high"}
        for p in json.loads(_ask(site, f"{API[site]}?{urllib.parse.urlencode(query)}", {"Authorization": f"Client-ID {secret}", "Accept-Version": "v1"})).get("results") or []:
            who = p.get("user") or {}
            out.append({"id": p["id"], "by": who.get("name"), "byPage": _mark(who["links"]["html"]), "page": _mark(p["links"]["html"]), "thumb": p["urls"]["small"],
                        "full": f"{p['urls']['raw']}&w=1920&fit=max&fm=jpg&q=85", "told": p["links"]["download_location"]})
    good = []
    for o in out:
        o |= {"id": f"{site}-{o['id']}", "site": site, "by": str(o["by"] or "somebody")[:80]}
        links = all(re.match(r"https://", str(o[k])) for k in ("page", "byPage"))
        if ID.fullmatch(o["id"]) and links and all(str(o[k]).startswith(PLACES[site]) for k in ("thumb", "full")) and str(o.get("told", TOLD)).startswith(TOLD):
            good.append(o)
    return good


def _answers() -> dict:
    try:
        kept = json.loads(ANSWERS.read_text(encoding="utf-8"))
        return {k: v for k, v in kept.items() if time.time() - v["at"] < DAY}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {}


def _find(site: str, words: str, upright: bool) -> list[dict]:
    name = f"{site}|{words.lower()}|{upright}"
    with _lock:
        if name in (kept := _answers()):
            return kept[name]["photos"]
    photos = _search(site, words, upright)
    with _lock:
        kept = _answers() | {name: {"at": time.time(), "photos": photos}}
        HOME.mkdir(parents=True, exist_ok=True)
        ANSWERS.write_text(json.dumps(dict(list(kept.items())[-200:])), encoding="utf-8")
    return photos


def videos(words: str) -> list[dict]:
    """Clips from Pixabay, written the way Pexels writes its own, see stock.py. Raises RuntimeError."""
    site, words = "pixabay", " ".join(words.split())[:100]
    if site not in keys:
        return []
    name = f"{site}-video|{words.lower()}"
    with _lock:
        if name in (kept := _answers()):
            return kept[name]["photos"]
    query = urllib.parse.urlencode({"key": keys[site], "q": words, "safesearch": "true", "per_page": 15})
    out = []
    try:
        for p in json.loads(_ask(site, f"{API[site].rstrip('/')}/videos/?{query}")).get("hits") or []:
            files = [{"file_type": "video/mp4", "link": f["url"], "width": f["width"], "height": f["height"]} for f in p["videos"].values() if f.get("url") and str(f["url"]).startswith(PLACES[site])]
            if files and re.match(r"https://", str(p.get("pageURL"))):
                out.append({"id": f"{site}-{int(p['id'])}", "duration": p.get("duration"), "url": p["pageURL"], "user": {"name": str(p.get("user") or "somebody")[:80]}, "video_files": files})
    except (ValueError, KeyError, TypeError, AttributeError):
        raise RuntimeError(f"{NAMES[site]} answered in a way that can't be read.") from None
    with _lock:
        kept = _answers() | {name: {"at": time.time(), "photos": out}}
        HOME.mkdir(parents=True, exist_ok=True)
        ANSWERS.write_text(json.dumps(dict(list(kept.items())[-200:])), encoding="utf-8")
    return out


def search(words: str, upright: bool, ask: list[str] | tuple = tuple(NAMES)) -> tuple[list[dict], str]:
    """Photos from every site that has a key, taking turns, and what went wrong. One site that fails doesn't stop the others."""
    words, lists, wrong = " ".join(words.split())[:80], [], []
    for site in [s for s in sites() if s in ask] if words else []:
        try:
            lists.append(_find(site, words, upright))
        except (RuntimeError, OSError) as err:
            wrong.append(str(err) if isinstance(err, RuntimeError) else "The photos can't be kept on this computer.")
        except (ValueError, KeyError, TypeError, AttributeError):
            wrong.append(f"{NAMES[site]} answered in a way that can't be read.")
    mixed = [one for i in range(max(map(len, lists), default=0)) for one in (li[i] for li in lists if i < len(li))]
    return mixed, " ".join(wrong)


def shown(photo: dict) -> dict:
    """What the page needs of it."""
    return {k: photo[k] for k in ("id", "site", "by", "byPage", "page", "thumb")}


def path_of(photo: str) -> Path | None:
    path = PHOTOS / f"{photo}.jpg"
    return path if ID.fullmatch(photo) and path.is_file() else None


def fetch(photo: str) -> Path:
    """Bring one photo from a search to this computer, as a JPEG."""
    if there := path_of(photo):
        return there
    with _lock:
        known = next((p for v in _answers().values() for p in v["photos"] if p["id"] == photo), None)
    if not known:
        raise RuntimeError("Search for this photo again.")
    from PIL import Image, ImageOps

    site = known["site"]
    try:
        with Image.open(io.BytesIO(_ask(site, known["full"])), formats=("JPEG", "PNG", "WEBP")) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
    except (OSError, ValueError, Image.DecompressionBombError):
        raise RuntimeError(f"That photo from {NAMES[site]} can't be opened.") from None
    if site == "unsplash" and site in keys:
        try:
            _ask(site, known["told"], {"Authorization": f"Client-ID {keys[site]}"})
        except RuntimeError:
            pass  # the photo is here already
    image.thumbnail((2560, 2560))
    PHOTOS.mkdir(parents=True, exist_ok=True)
    path = PHOTOS / f"{photo}.jpg"
    image.save(path, quality=90)
    for old in sorted(PHOTOS.glob("*.jpg"), key=lambda p: p.stat().st_mtime, reverse=True)[KEEP:]:
        old.unlink(missing_ok=True)  # a chat keeps its own copy
    return path


def for_agent(words: str, upright: bool, used: set) -> tuple[dict | None, str]:
    """The first photo that isn't in the video yet, for an agent, and what went wrong."""
    photos, wrong = search(words, upright, AGENTS)
    for photo in [p for p in photos if p["id"] not in used][:3]:
        try:
            fetch(photo["id"])
            return photo, ""
        except (RuntimeError, OSError) as err:
            wrong = str(err) if isinstance(err, RuntimeError) else "The photos can't be kept on this computer."
    return None, wrong
