"""Serves the editor page on this computer only, and hands it videos with the edits Claude made for them."""

from __future__ import annotations

import atexit
import json
import mimetypes
import re
import shutil
import sys
import tempfile
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from . import brain, reference
from .live import Live, Stopped
from .plan import WEB, check
from .speech_model import is_here
from .team import ORDER, make_team_plan
from .transcribe import HINDI_MODEL
from .watch import watch

PORT = 8765
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png"}


class Job:
    """Work that takes minutes, done in the background while somebody asks how far it is."""

    def __init__(self, work, live: Live | None = None):
        self.live = live or Live()
        self.status, self.progress, self.result, self.error, self.stopped = "Starting", None, None, None, False
        self.thread = threading.Thread(target=self._run, args=(work,), daemon=True)
        self.thread.start()

    def _run(self, work):
        try:
            self.result = work(self._say)
        except Stopped:
            self.error = "Stopped"
        except Exception as err:  # noqa: BLE001 - shown to the user
            print(f"{type(err).__name__}: {err}", file=sys.stderr)
            self.error = str(err) or type(err).__name__

    def _say(self, text: str, value: float | None = None):
        """value: how far it is, 0 to 1, where that is known."""
        if self.stopped:
            raise Stopped
        if not value:  # for the log; not every percent
            print(f"{time.strftime('%H:%M:%S')} {text}", file=sys.stderr)
        self.status, self.progress = text, value


class Studio:
    def __init__(self, port: int = PORT):
        self.port = port
        self.edits: dict[str, dict] = {}  # id -> { name, path, words, plan, and for changes: seen, raw }
        self.jobs: dict[str, Job] = {}
        self.photos: dict[str, tuple[str, bytes]] = {}  # id -> name and a small copy, for Claude to look at
        self.words: dict[str, list[dict]] = {}  # id -> words that the page knows already
        self.liked: dict[str, dict] = {}  # id -> what reference.study() found in a video that the user likes
        self.server = None
        self.lock = threading.Lock()

    def start(self) -> str:
        """Start serving, if not already. Returns the address."""
        with self.lock:
            if not self.server:
                handler = type("Handler", (_Handler,), {"studio": self})
                try:
                    self.server = _Server(("127.0.0.1", self.port), handler)
                except OSError:  # already used, for example by a second copy
                    self.server = _Server(("127.0.0.1", 0), handler)
                self.folder = Path(tempfile.mkdtemp(prefix="video_editor_"))
                atexit.register(shutil.rmtree, self.folder, ignore_errors=True)
                threading.Thread(target=self.server.serve_forever, daemon=True).start()
            return f"http://127.0.0.1:{self.server.server_port}/"

    def add_edit(self, path: str, seen: dict, raw: dict, name: str | None = None, team: list | None = None) -> str:
        """raw: the plan as Claude wrote it. Raises PlanError if something in it is wrong."""
        plan = check(raw, seen["words"], seen["length"], list(seen.get("photos", {})))
        key = uuid.uuid4().hex
        self.edits[key] = {"name": name or Path(path).name, "path": path, "words": seen["words"], "plan": plan, "seen": seen, "raw": raw, "team": team or [],
                           "like": reference.check(raw) | {"id": seen["reference"]["id"]} if seen.get("reference") else None}
        return key

    def _job(self, work, live: Live | None = None) -> str:
        key = uuid.uuid4().hex
        self.jobs[key] = Job(work, live)
        return key

    def edit_upload(self, path: Path, name: str, model: str, language: str | None, wish: str, team: bool = False, photos: dict[str, bytes] | None = None, words: list[dict] | None = None, liked: dict | None = None) -> str:
        """liked: another video to take the manner of the edit from. Then one Claude does it all, because only who sees that video can follow it."""
        live, team = Live(), team and not liked

        def work(say):
            seen = watch(str(path), model_size=model, language=language, words=words, on_status=say)
            seen["brief"] = seen["brief"].replace(path.name, name, 1)
            seen["photos"], seen["reference"] = photos or {}, liked
            live.heard(seen["words"], seen["length"], ORDER if team else ["Claude"])
            raw, notes = make_team_plan(seen, wish, say, live) if team else (brain.make_plan(seen, wish, on_status=say, live=live), [])
            edit = self.add_edit(str(path), seen, raw, name, notes)
            live.final(self.edits[edit]["plan"])
            return edit

        return self._job(work, live)

    def change(self, edit: dict, wish: str) -> str:
        live, seen = Live(), edit["seen"]
        live.heard(seen["words"], seen["length"], ["Claude"])

        def work(say):
            raw = brain.make_plan(seen, wish, edit["raw"], say, live)
            key = self.add_edit(edit["path"], seen, raw, edit["name"])
            live.final(self.edits[key]["plan"])
            return key

        return self._job(work, live)

    def study(self, path: Path | None, name: str, link: str = "") -> str:
        """Look at a video that the user likes, a file or a link to one. The job's result is its id in liked."""
        def work(say):
            with tempfile.TemporaryDirectory(dir=self.folder) as folder:
                try:
                    file, title = reference.fetch(link, Path(folder), say) if link else (path, name)
                    found = reference.study(str(file), title, say)
                finally:
                    if path:
                        path.unlink(missing_ok=True)
            key = uuid.uuid4().hex
            self.liked[key] = found | {"id": key}
            return key

        return self._job(work)

    def connect(self) -> str:
        return self._job(brain.connect)

    def show(self, edit: str | None = None) -> str:
        url = self.start() + (f"?edit={edit}" if edit else "")
        webbrowser.open(url)
        return url


class _Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = sys.platform != "win32"  # on Windows this would let two copies share the port


class _Handler(BaseHTTPRequestHandler):
    studio: Studio
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):  # stdout belongs to the Claude connection
        pass

    def _own(self) -> bool:
        """Only this computer's own editor page may talk to us, not other websites open in the browser."""
        port = self.server.server_port
        host, origin = self.headers.get("Host"), self.headers.get("Origin")
        return host == f"127.0.0.1:{port}" and origin in (None, f"http://127.0.0.1:{port}")

    def _json(self, data: dict, code: int = 200):
        self._bytes(json.dumps(data, ensure_ascii=False).encode(), "application/json", code)

    def _bytes(self, body: bytes, kind: str, code: int = 200):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _file(self, path: Path, kind: str):
        with path.open("rb") as f:
            self.send_response(200)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(path.stat().st_size))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            shutil.copyfileobj(f, self.wfile, 1 << 20)

    def do_GET(self):
        if not self._own():
            return self._json({"error": "Not allowed"}, 403)
        parts = [unquote(p) for p in urlsplit(self.path).path.strip("/").split("/")]
        if parts[0] != "api":
            path = (WEB / ("/".join(parts) or "index.html")).resolve()
            if path.is_file() and path.is_relative_to(WEB.resolve()) and path.suffix in TYPES:
                return self._file(path, TYPES[path.suffix])
        elif parts[1:] == ["hello"]:
            return self._json({"claude": brain.signed_in()})
        elif len(parts) == 3 and parts[1] == "jobs" and (job := self.studio.jobs.get(parts[2])):
            since = parse_qs(urlsplit(self.path).query).get("since", ["0"])[0]
            done = {"edit": job.result, "error": job.error}  # looked up first, so that a finished job comes with all its events
            return self._json({"status": job.status, "progress": job.progress, **done, "events": job.live.since(int(since) if since.isdigit() else 0)})
        elif len(parts) >= 3 and parts[1] == "edits" and (edit := self.studio.edits.get(parts[2])):
            if parts[3:] == ["video"]:
                if not Path(edit["path"]).is_file():
                    return self._json({"error": "The video was moved or deleted."}, 404)
                return self._file(Path(edit["path"]), mimetypes.guess_type(edit["path"])[0] or "video/mp4")
            return self._json({k: edit[k] for k in ("name", "words", "plan", "team", "like")})
        elif len(parts) >= 3 and parts[1] == "liked" and (liked := self.studio.liked.get(parts[2])):
            if parts[3:] == ["colours"]:
                return self._bytes(liked["colours"], "image/jpeg")
            if parts[3:] == ["picture"]:
                return self._bytes(liked["sheets"][0], "image/jpeg")
            return self._json({k: liked[k] for k in ("name", "short")})
        self._json({"error": "This edit isn't here any more. Ask Claude to make it again."}, 404)

    def do_POST(self):
        url = urlsplit(self.path)
        # a page from elsewhere can't send this header without asking first, and we never say yes
        if not self._own() or self.headers.get("X-Editor") != "1":
            self.close_connection = True
            return self._json({"error": "Not allowed"}, 403)
        left = int(self.headers.get("Content-Length", 0))
        parts = url.path.strip("/").split("/")
        if len(parts) == 4 and parts[3] == "change" and (edit := self.studio.edits.get(parts[2])) and left < 20_000:
            return self._json({"job": self.studio.change(edit, self.rfile.read(left).decode("utf-8", "replace"))})
        if len(parts) == 4 and parts[1] == "jobs" and parts[3] == "stop" and not left and (job := self.studio.jobs.get(parts[2])):
            job.stopped = True
            job.live.stop()
            return self._json({})
        if url.path == "/api/words" and 0 < left < 8_000_000:
            try:
                words = [{"word": str(w["word"]), "start": float(w["start"]), "end": float(w["end"])} for w in json.loads(self.rfile.read(left))]
            except (ValueError, TypeError, KeyError):
                return self._json({"error": "These words could not be read."}, 400)
            key = uuid.uuid4().hex
            self.studio.words[key] = sorted(words, key=lambda w: w["start"])
            return self._json({"words": key})
        if url.path == "/api/connect" and not left:
            return self._json({"job": self.studio.connect()})
        if url.path == "/api/photos" and 0 < left < 4_000_000:
            name = parse_qs(url.query).get("name", [""])[0]
            if re.fullmatch(r"photo-\d{1,4}", name):  # it becomes a file name
                key = uuid.uuid4().hex
                self.studio.photos[key] = (name, self.rfile.read(left))
                return self._json({"photo": key})
        if url.path == "/api/liked" and not left and (link := parse_qs(url.query).get("link", [""])[0]):
            return self._json({"job": self.studio.study(None, "", link)})
        if url.path not in ("/api/videos", "/api/liked"):
            self.close_connection = True
            return self._json({"error": "This edit isn't here any more. Add the video again."}, 404)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        name = Path(q.get("name", "video.mp4").replace("\\", "/")).name
        path = self.studio.folder / f"{uuid.uuid4().hex}{Path(name).suffix}"
        with path.open("wb") as f:
            while left and (part := self.rfile.read(min(left, 1 << 20))):
                f.write(part)
                left -= len(part)
        if left:
            return path.unlink()
        if url.path == "/api/liked":
            return self._json({"job": self.studio.study(path, name)})
        photos = dict(self.studio.photos[k] for k in q.get("photos", "").split(",") if k in self.studio.photos)
        words = [] if q.get("speech") == "0" else self.studio.words.pop(q.get("words", ""), None)
        # the page offers the small models for browsers; this computer can do better
        model = {"tiny": "base", "base": "small", "small": "medium", "large": HINDI_MODEL}.get(q.get("model", ""))
        if not model:  # the large one for Hindi is 1.6 GB: used by itself only once it is here, so that a first edit doesn't wait for it
            model = "auto" if is_here(HINDI_MODEL) else "small"
        self._json({"job": self.studio.edit_upload(path, name, model, q.get("language"), q.get("wish", ""), q.get("team") == "1", photos, words, self.studio.liked.get(q.get("liked", "")))})


studio = Studio()
