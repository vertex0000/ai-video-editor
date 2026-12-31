"""Serves the editor page on this computer only, and hands it videos with the edits Claude made for them."""

from __future__ import annotations

import atexit
import base64
import json
import mimetypes
import re
import secrets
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

from . import ae, brain, directions, gemini, music, noise, outside, photo_sites, polish, reference, skills, stock
from .chats import Chats
from .projects import Projects
from .skills import Skills
from .live import Live, Stopped
from .plan import WEB, PlanError, check
from .review import make_look, make_review
from .shorts import make_shorts
from .speech_model import home, is_here
from .tidy import as_raw, place_beats, settle, tidy
from .team import ORDER, make_team_change, make_team_plan
from .transcribe import HINDI_MODEL, transcribe
from .watch import watch

PORT = 8765
TYPES = {".json": "application/json", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8"}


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
        self.chats = Chats(home() / "chats")
        self.projects, self.skills = Projects(self.chats), Skills(home() / "skills")
        self.edits: dict[str, dict] = {}  # id -> { name, path, words, plan, and for changes: seen, raw }
        self.jobs: dict[str, Job] = {}
        self.photos: dict[str, tuple[str, bytes]] = {}  # id -> name and a small copy, for Claude to look at
        self.known: dict[str, tuple[list[dict] | None, dict]] = {}  # id -> the words, if the page has them, and its looks
        self.outside = outside.Outside(self)
        self.panel, self.panel_key = ae.Panel(self), secrets.token_hex(24)
        self.liked: dict[str, dict] = {}  # id -> what reference.study() found in a video that the user likes
        self.found: dict[str, dict] = {}  # stock clips by what was searched for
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

    def add_edit(self, path: str, seen: dict, raw: dict, name: str | None = None, team: list | None = None, on_status=lambda text, value=None: None, shots: list | None = None, whole: bool = True, asked: bool = False) -> str:
        """raw: the plan as Claude wrote it. shots: the director's. asked: the user asked for just this in the chat, so nothing is moved. Raises PlanError if something in it is wrong."""
        plan = check(raw, seen["words"], seen["length"], list(seen.get("photos", {})), seen.get("typed", ""))
        plan = place_beats(plan, seen, shots)
        if not asked:
            plan, put_right = tidy(plan, seen, shots, whole)
            raw = as_raw(plan, raw)
            if put_right:
                was = [n for a in team or [] if a["who"] == "Checked on this computer" for n in a["note"].split("; ")]
                team = [*(a for a in team or [] if a["who"] != "Checked on this computer"), {"who": "Checked on this computer", "note": "; ".join(dict.fromkeys([*was, *put_right]))}]
        plan["cuts"] = polish.clean_cuts(plan["cuts"], seen["words"], seen["length"])
        plan = place_beats(settle(plan), seen, shots)
        if trouble := stock.fill(plan, seen.get("upright", False), self.found, on_status):
            team = [*(team or []), {"who": "Free clips", "note": trouble}]
        key = uuid.uuid4().hex
        self.edits[key] = {"name": name or Path(path).name, "path": path, "words": seen["words"], "plan": plan, "seen": seen, "raw": raw, "team": team or [], "jumps": polish.jumps(plan, seen.get("shots", []), seen["length"]), "levels": (seen.get("levels") or {}).get("points", []),
                           "skill": (skills.picked(seen, raw) or {}).get("name", ""),
                           "like": reference.check(raw) | {"id": seen["reference"]["id"]} if seen.get("reference") else None}
        return key

    def _job(self, work, live: Live | None = None) -> str:
        key = uuid.uuid4().hex
        self.jobs[key] = Job(work, live)
        return key

    def edit_upload(self, path: Path, name: str, model: str, language: str | None, wish: str, team: bool = False, photos: dict[str, bytes] | None = None, words: list[dict] | None = None, ready: dict | None = None, ai: str = "claude", free_clips: bool = False, upright: bool | None = None, shorts: tuple[int, int] | None = None, liked: dict | None = None, manner: dict | None = None, off: frozenset[str] = frozenset(), brand: dict | None = None) -> str:
        """off: agents of the team that were switched off. upright: the shape the edit will have, if it isn't the video's own. shorts: how many, and how long at most; the job then gives the ids of several edits.
        liked: another video to take the manner of the edit from.
        manner: the chosen skill and reference pictures, see skills.brief()."""
        live, team = Live(), team and ai != "gemini"  # Gemini's free use is too small for a team

        def work(say):
            seen = self.look(path, name, model, language, words, say)
            seen["photos"], seen["ready"], seen["typed"] = photos or {}, ready or {}, wish
            seen |= manner or {}
            seen["reference"] = None if shorts else liked
            seen["stock"] = free_clips and stock.ready()
            if upright is not None:
                seen["upright"] = upright
            if shorts:
                live.heard(seen["words"], seen["length"], [brain.name_of(ai)])
                about, made = make_shorts(seen, *shorts, wish, say, live, ai)
                ids = []
                for one in made:
                    ids.append(self.add_edit(str(path), seen, one["raw"], name, on_status=say, whole=False))
                    self.edits[ids[-1]] |= {"short": {k: one[k] for k in ("title", "why", "start", "length")}, "about": about}
                live.final({"shorts": [{"title": one["title"], "words": one["words"]} for one in made]})
                return ids
            live.heard(seen["words"], seen["length"], ORDER if team else [brain.name_of(ai)])
            way, only_plain = directions.pick(seen), directions.plain(wish)
            seen["plain"], seen["direction"] = only_plain, "" if liked and not only_plain else directions.brief(way, only_plain)
            if brand:
                seen["direction"] = "\n\n".join(filter(None, [seen["direction"], directions.branded(brand)]))
            raw, notes = make_team_plan(seen, wish, say, live, off | {"Motion", "3D", "B-roll", "Sound", "Reviewer"} if only_plain else off) if team else (brain.make_plan(seen, wish, on_status=say, live=live, ai=ai), [])
            looks, shots = raw.pop("looks", None) or [], raw.pop("shots", None)
            if only_plain:
                raw = directions.strip(raw)
            edit = self.add_edit(str(path), seen, directions.paint(raw, brand, wish), name, notes, say, shots)
            self.edits[edit] |= {"looks": looks, "wish": wish}
            directions.keep(seen, way, self.edits[edit]["plan"], edit)
            self.edits[edit]["origin"] = edit
            if shots is not None and not only_plain:  # a team made it, so a reviewer may follow
                self.edits[edit] |= {"shots": shots, "began": live.began}
            live.final(self.edits[edit]["plan"])
            return edit

        return self._job(work, live)

    @staticmethod
    def hearing() -> str:
        """Which speech AI. The large one for Hindi is 1.6 GB: used by itself only once it is here, so that a first edit doesn't wait for it."""
        return "auto" if is_here(HINDI_MODEL) else "small"

    @staticmethod
    def look(path: Path, name: str, model: str, language: str | None, words: list[dict] | None, say) -> dict:
        """What watch() returns, with the name the user knows instead of the copy's."""
        seen = watch(str(path), model_size=model, language=language, words=words, on_status=say)
        return {**seen, "brief": seen["brief"].replace(path.name, name, 1), "path": str(path), "name": name}

    def change(self, edit: dict, wish: str, ready: dict, talk: list[dict], ai: str = "claude", skill: dict | None = None, team: bool = False, off: frozenset[str] = frozenset()) -> str:
        """A request from the chat. The answer is an edit too; "same" says that only its reply or looks are new.
        team: the director hands the work to the agents it belongs to, instead of one Claude doing everything."""
        live, seen = Live(), {**edit["seen"], **(skill or {}), "ref_pictures": [], "typed": f"{edit['seen'].get('typed', '')}\n{wish}"}
        team = team and ai != "gemini"
        live.wait(seen["words"], seen["length"], [a for a in ORDER if a != "Reviewer"] if team else [brain.name_of(ai)])

        def work(say):
            answer = make_team_change(seen, wish, edit["raw"], ready, talk, say, live, off) if team else brain.make_change(seen, wish, edit["raw"], ready, talk, say, live, ai)
            key = self.add_edit(edit["path"], seen, answer["plan"] or edit["raw"], edit["name"], answer.get("team"), say, asked=True)
            self.edits[key].update(reply=answer["reply"], looks=answer["looks"], same=not answer["plan"], **{k: edit[k] for k in ("short", "about", "origin") if k in edit})
            if answer["plan"]:
                live.final(self.edits[key]["plan"])
            return key

        return self._job(work, live)

    def review(self, edit: dict, sheets: list[bytes], own: bool = False) -> str:
        """own: the motion agent looks at its shots, before the reviewer. The reviewer looks at the finished edit. The result is an edit too, the same one if nothing had to change."""
        live, seen = Live(), edit["seen"]
        live.words, live.length, live.began = seen["words"], seen["length"], edit.get("began", live.began)

        def work(say):
            say("Motion: looking at its own shots" if own else "Reviewer: looking at the finished edit")
            raw, note = (make_look if own else make_review)(edit, sheets, live)
            try:
                key = self.add_edit(edit["path"], seen, raw, edit["name"], [*(a for a in edit["team"] if a["who"] != note["who"]), note], say, edit.get("shots"))
            except PlanError as err:  # the edit is there already: a second look must never cost it
                print(f"{note['who']}: {err}", file=sys.stderr)
                live.final(edit["plan"])
                return next(k for k, v in self.edits.items() if v is edit)
            self.edits[key] |= {k: edit[k] for k in ("looks", "wish", "origin", *(("shots", "began") if own else ())) if k in edit}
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

    def hear(self, sound: bytes, language: str | None) -> str:
        """What the user said into the microphone, as text."""
        def work(say):
            path = self.folder / f"{uuid.uuid4().hex}.webm"
            path.write_bytes(sound)
            try:
                return {"text": transcribe(str(path), model_size="small", language=language, save_json=False, on_status=say)["text"]}
            finally:
                path.unlink(missing_ok=True)

        return self._job(work)

    def clean(self, path: Path) -> str:
        """Take the noise out of a video's sound. The job's result is the name of the new file, see /api/clean/."""
        def work(say):
            try:
                return noise.clean_video(str(path), str(self.folder), say).name
            finally:
                path.unlink(missing_ok=True)

        return self._job(work)

    def open_chat(self, key: str) -> dict:
        chat = self.chats.read(key)
        kept = self.chats.read_edits(key)
        self.edits.update(kept)
        self.liked.update({ref["id"]: ref for e in kept.values() if (ref := e["seen"].get("reference"))})
        return chat

    def save_chat(self, key: str, chat: dict) -> None:
        used = [str(e) for e in chat.get("edits", [])]
        for e in used:
            if e in self.edits:
                self.chats.write_edit(key, e, self.edits[e])
        self.chats.write(key, chat)
        self.chats.drop_unused(key, [str(f) for f in chat.get("files", [])], used)
        self.fill_project(key, chat)

    def fill_project(self, key: str, chat: dict | None = None) -> None:
        """The project folder is an extra: when it can't be written, the chat is kept all the same."""
        try:
            self.projects.sync(key, chat or self.chats.read(key))
        except (OSError, ValueError, KeyError, TypeError) as err:
            print(f"Project folder of {key}: {type(err).__name__}: {err}", file=sys.stderr)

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

    def _bytes(self, body: bytes, kind: str, code: int = 200, more: dict | None = None):
        self.send_response(code)
        for name, value in (more or {}).items():
            self.send_header(name, value)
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
            return self._json({"claude": brain.signed_in(), "gemini": bool(gemini.key()), "stock": bool(stock.own_key()), "sites": photo_sites.sites(), "noise": noise.here()})
        elif parts[1:] == ["skills"]:
            return self._json({"skills": self.studio.skills.list()})
        elif parts[1:] == ["chats"]:
            return self._json({"chats": self.studio.chats.list()})
        elif parts[1] == "chats":
            try:
                if len(parts) == 3:
                    return self._json(self.studio.open_chat(parts[2]))
                if len(parts) == 5 and parts[3] == "files" and (path := self.studio.chats.file(parts[2], parts[4])).is_file():
                    return self._file(path, "application/octet-stream")
                if parts[3:] == ["new"]:
                    return self._json({"files": self.studio.projects.new_files(parts[2])})
                if len(parts) == 6 and parts[3] == "new" and (path := self.studio.projects.new_file(parts[2], parts[4], parts[5])):
                    return self._file(path, "application/octet-stream")
            except (OSError, ValueError, KeyError) as err:
                print(f"Chat {parts[2]}: {type(err).__name__}: {err}", file=sys.stderr)
            return self._json({"error": "This chat could not be opened."}, 404)
        elif len(parts) == 3 and parts[1] == "jobs" and (job := self.studio.jobs.get(parts[2])):
            since = parse_qs(urlsplit(self.path).query).get("since", ["0"])[0]
            done = {"edit": job.result, "error": job.error}  # looked up first, so that a finished job comes with all its events
            return self._json({"status": job.status, "progress": job.progress, **done, "events": job.live.since(int(since) if since.isdigit() else 0)})
        elif len(parts) >= 3 and parts[1] == "edits" and (edit := self.studio.edits.get(parts[2])):
            if parts[3:] == ["video"]:
                if not Path(edit["path"]).is_file():
                    return self._json({"error": "The video was moved or deleted."}, 404)
                return self._file(Path(edit["path"]), mimetypes.guess_type(edit["path"])[0] or "video/mp4")
            return self._json({k: edit[k] for k in ("name", "words", "plan", "team", "like", "skill", "reply", "looks", "same", "short", "about", "jumps", "levels") if k in edit} | {"review": "shots" in edit})
        elif len(parts) >= 3 and parts[1] == "liked" and (liked := self.studio.liked.get(parts[2])):
            if parts[3:] == ["colours"]:
                return self._bytes(liked["colours"], "image/jpeg")
            if parts[3:] == ["picture"]:
                return self._bytes(liked["sheets"][0], "image/jpeg")
            return self._json({k: liked[k] for k in ("name", "short")})
        elif len(parts) == 3 and parts[1] == "clean" and re.fullmatch(r"[0-9a-f]{32}-clean\.(mp4|webm)", parts[2]) and (path := self.studio.folder / parts[2]).is_file():
            return self._file(path, "video/webm" if path.suffix == ".webm" else "video/mp4")
        elif len(parts) == 3 and parts[1] == "stock" and (path := stock.path_of(parts[2])):
            return self._file(path, "video/mp4")
        self._json({"error": "This edit isn't here any more. Ask Claude to make it again."}, 404)

    def _receive(self, path: Path, left: int) -> bool:
        """Write what the page sends into a file. False if it broke off; then nothing stays."""
        with path.open("wb") as f:
            while left and (part := self.rfile.read(min(left, 1 << 20))):
                f.write(part)
                left -= len(part)
        if left:
            path.unlink()
        return not left

    def _panel(self, what: str, key: str):
        """The After Effects panel. It is not a page of ours, so it shows the key that the app wrote into the user's folder."""
        left = int(self.headers.get("Content-Length", 0))
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}" or not secrets.compare_digest(key.encode(), self.studio.panel_key.encode()) or left > 200_000:
            self.close_connection = True
            return self._json({"error": "Not allowed"}, 403)
        try:
            out, code = self.studio.panel.answer(what, json.loads(self.rfile.read(left) or b"{}")), 200
        except (RuntimeError, ValueError, KeyError, TypeError, OSError) as err:
            print(f"Panel, {what}: {type(err).__name__}: {err}", file=sys.stderr)
            out, code = {"error": str(err)}, 400
        self._bytes(json.dumps(out, ensure_ascii=False).encode(), "application/json", code, {"Access-Control-Allow-Origin": "*"})

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path.startswith("/api/panel/"):
            return self._panel(url.path.removeprefix("/api/panel/"), parse_qs(url.query).get("key", [""])[0])
        # a page from elsewhere can't send this header without asking first, and we never say yes
        if not self._own() or self.headers.get("X-Editor") != "1":
            self.close_connection = True
            return self._json({"error": "Not allowed"}, 403)
        left = int(self.headers.get("Content-Length", 0))
        parts = url.path.strip("/").split("/")
        if len(parts) == 4 and parts[3] == "change" and (edit := self.studio.edits.get(parts[2])) and left < 200_000:
            ask = json.loads(self.rfile.read(left))
            return self._json({"job": self.studio.change(edit, str(ask["wish"]), ask.get("ready", {}), ask.get("talk", []), ask.get("ai", "claude"), self.studio.skills.for_request(str(ask.get("skill") or "")), ask.get("team") is True, frozenset(map(str, ask.get("off") or [])))})
        if len(parts) == 4 and parts[3] == "verdict" and (edit := self.studio.edits.get(parts[2])) and left < 200:
            directions.judge(edit.get("origin", parts[2]), json.loads(self.rfile.read(left)).get("good") is True)
            return self._json({})
        if len(parts) == 4 and parts[3] == "review" and (edit := self.studio.edits.get(parts[2])) and left < 12_000_000:
            try:
                sent = json.loads(self.rfile.read(left))
                sheets = [base64.b64decode(s) for s in sent["sheets"]][:4]
            except (ValueError, KeyError, TypeError):
                return self._json({"error": "These pictures could not be read."}, 400)
            return self._json({"job": self.studio.review(edit, sheets, sent.get("own") is True)})
        if len(parts) >= 3 and parts[1] == "chats" and self.studio.chats.known(parts[2]):
            if len(parts) == 3 and 0 < left < 50_000_000:
                self.studio.save_chat(parts[2], json.loads(self.rfile.read(left)))
                return self._json({})
            if parts[3:] == ["delete"] and not left:
                self.studio.chats.delete(parts[2])
                return self._json({})
            if len(parts) == 5 and parts[3] == "files" and self.studio.chats.known(parts[4]):
                path = self.studio.chats.file(parts[2], parts[4])
                path.parent.mkdir(parents=True, exist_ok=True)
                part = path.with_name(f"{path.name}-new")
                if self._receive(part, left):
                    part.replace(path)
                    self.studio.fill_project(parts[2])
                    return self._json({})
                return None
            if parts[3:] in (["folder"], ["export"]):
                return self._project(parts[2], parts[3], parse_qs(url.query).get("name", [""])[0], left)
        if parts[:2] == ["api", "skills"] and left < 60_000_000:
            try:
                if len(parts) == 2:
                    return self._json({"id": self.studio.skills.save(json.loads(self.rfile.read(left)))})
                if parts[3:] == ["delete"]:
                    self.studio.skills.delete(parts[2])
                    return self._json({})
            except (OSError, ValueError, TypeError, AttributeError) as err:
                return self._json({"error": str(err)}, 400)
        if url.path == "/api/voice" and 0 < left < 50_000_000:
            return self._json({"job": self.studio.hear(self.rfile.read(left), parse_qs(url.query).get("language", [None])[0])})
        if url.path == "/api/look" and 0 < left < 100_000:
            prompt, ai = self.rfile.read(left).decode("utf-8", "replace"), parse_qs(url.query).get("ai", ["claude"])[0]
            live = Live()
            return self._json({"job": self.studio._job(lambda say: {"text": brain.make_look(prompt, say, live, ai)}, live)})
        if len(parts) == 4 and parts[1] == "jobs" and parts[3] == "stop" and not left and (job := self.studio.jobs.get(parts[2])):
            job.stopped = True
            job.live.stop()
            return self._json({})
        if url.path == "/api/words" and 0 < left < 8_000_000:
            try:
                sent = json.loads(self.rfile.read(left))
                words = [{"word": str(w["word"]), "start": float(w["start"]), "end": float(w["end"])} for w in sent.get("words") or []]
                ready = {str(kind): {str(k): str(v) for k, v in looks.items()} for kind, looks in sent["ready"].items()}
            except (ValueError, TypeError, KeyError, AttributeError):
                return self._json({"error": "These words could not be read."}, 400)
            key = uuid.uuid4().hex
            self.studio.known[key] = (sorted(words, key=lambda w: w["start"]) or None, ready)
            return self._json({"words": key})
        if parts[:2] in (["api", "ai"], ["api", "outside"]) and url.path != "/api/outside/video" and left < 2_000_000:
            return self._other_ai(parts[1:], self.rfile.read(left).decode("utf-8", "replace"))
        if url.path == "/api/stock-key" and left < 1000:
            try:
                stock.save_key(self.rfile.read(left).decode("utf-8", "replace"))
            except (RuntimeError, OSError) as err:
                return self._json({"error": str(err)}, 400)
            return self._json({"stock": bool(stock.own_key())})
        if parts[:2] == ["api", "sites"] and len(parts) == 3 and 0 < left < 5000:  # see photo_sites.py
            try:
                ask = json.loads(self.rfile.read(left))
                if parts[2] == "keys":
                    return self._json({"sites": photo_sites.set_keys(ask)})
                if parts[2] == "search":
                    photos, trouble = photo_sites.search(str(ask["words"]), bool(ask.get("upright")))
                    return self._json({"photos": [photo_sites.shown(p) for p in photos], "trouble": trouble})
                if parts[2] == "photo":
                    return self._file(photo_sites.fetch(str(ask["id"])), "image/jpeg")
            except (RuntimeError, OSError) as err:
                return self._json({"error": str(err)}, 400)
            except (ValueError, KeyError, TypeError, AttributeError):
                return self._json({"error": "This could not be read."}, 400)
        if parts[:2] == ["api", "music"] and len(parts) == 3 and 0 < left < 5000:  # see music.py
            try:
                ask = json.loads(self.rfile.read(left))
                if parts[2] == "search":
                    return self._json({"songs": [music.shown(s) for s in music.search(str(ask["words"]))]})
                if parts[2] == "about":
                    return self._json({"song": music.about(str(ask["id"]))})
                if parts[2] == "file":
                    return self._file(music.fetch(str(ask["id"]))[0], "application/octet-stream")
            except (RuntimeError, OSError) as err:
                return self._json({"error": str(err)}, 400)
            except (ValueError, KeyError, TypeError, AttributeError):
                return self._json({"error": "This could not be read."}, 400)
        if url.path == "/api/connect" and not left:
            return self._json({"job": self.studio.connect()})
        if url.path == "/api/photos" and 0 < left < 4_000_000:
            name = parse_qs(url.query).get("name", [""])[0]
            if re.fullmatch(r"(photo|clip)-\d{1,4}", name):  # it becomes a file name
                key = uuid.uuid4().hex
                self.studio.photos[key] = (name, self.rfile.read(left))
                return self._json({"photo": key})
        if url.path == "/api/liked" and not left and (link := parse_qs(url.query).get("link", [""])[0]):
            return self._json({"job": self.studio.study(None, "", link)})
        if url.path not in ("/api/videos", "/api/liked", "/api/clean", "/api/outside/video"):
            self.close_connection = True
            return self._json({"error": "This edit isn't here any more. Add the video again."}, 404)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        name = Path(q.get("name", "video.mp4").replace("\\", "/")).name
        path = self.studio.folder / f"{uuid.uuid4().hex}{Path(name).suffix}"
        if not self._receive(path, left):
            return None
        if url.path == "/api/liked":
            if self.studio.chats.known(q.get("chat", "")):
                try:
                    self.studio.projects.add_liked(q["chat"], path, name)
                except (OSError, ValueError, KeyError) as err:
                    print(f"Project folder of {q['chat']}: {type(err).__name__}: {err}", file=sys.stderr)
            return self._json({"job": self.studio.study(path, name)})
        if url.path == "/api/clean":
            return self._json({"job": self.studio.clean(path)})
        photos = dict(self.studio.photos[k] for k in q.get("photos", "").split(",") if k in self.studio.photos)
        words, ready = self.studio.known.pop(q.get("words", ""), (None, {}))
        if q.get("speech") == "0":
            words = []
        # the page offers the small models for browsers; this computer can do better
        model = {"tiny": "base", "base": "small", "small": "medium", "large": HINDI_MODEL}.get(q.get("model", ""))
        if not model:
            model = self.studio.hearing()
        if url.path == "/api/outside/video":
            self.studio.outside.look(Job(lambda say: self.studio.look(path, name, model, q.get("language"), words, say)))
            return self._json({})
        shape = {"9:16": True, "1:1": False, "16:9": False}.get(q.get("shape", ""))
        count, most = (int(q[k]) if q.get(k, "").isdigit() else 0 for k in ("shorts", "most"))
        shorts = (min(count, 10), min(max(most, 20), 180)) if count else None
        manner = {**self.studio.skills.for_request(q.get("skill", "")), "ref_pictures": self.studio.projects.ref_pictures(q["chat"]) if self.studio.chats.known(q.get("chat", "")) else []}
        self._json({"job": self.studio.edit_upload(path, name, model, q.get("language"), q.get("wish", ""), q.get("team") == "1", photos, words, ready, q.get("ai", "claude"), q.get("clips") == "1", shape, shorts, self.studio.liked.get(q.get("liked", "")), manner, frozenset(q.get("off", "").split(",")), directions.read_brand(q.get("brand", "")))})

    def _project(self, key: str, what: str, name: str, left: int):
        """Open the project folder of a chat, or keep a finished video in it."""
        try:
            if what == "folder":
                return self._json({"path": self.studio.projects.show(key, name)})
            path = self.studio.projects.export_path(key, name or "video.mp4")
            part = path.with_name(f"{path.name}.part")
            if self._receive(part, left):
                part.replace(path)
                return self._json({"path": str(path)})
        except (OSError, ValueError, KeyError) as err:
            self.close_connection = True
            print(f"Project folder of {key}: {type(err).__name__}: {err}", file=sys.stderr)
            self._json({"error": f"The project folder can't be used: {getattr(err, 'strerror', None) or err}"}, 400)

    def _other_ai(self, parts: list[str], body: str):
        """/api/ai: which AI answers here. /api/outside: other AI programs, see outside.py."""
        out = self.studio.outside
        try:
            if parts == ["ai", "gemini"]:
                gemini.save_key(body)
                return self._json({"gemini": bool(gemini.key())})
            if parts == ["ai", "tools"]:
                return self._json({"tools": outside.tools()})
            if parts == ["ai", "connect"]:
                outside.connect(body)
                return self._json({"tools": outside.tools()})
            if parts == ["outside", "next"]:
                return self._json(out.next())
            if parts == ["outside", "no"]:
                out.refuse(body or "The editor has no video to give.")
                return self._json({})
            if parts == ["outside", "watch"]:
                return self._json(out.watch())
            if parts == ["outside", "edit"]:
                return self._json(out.edit(json.loads(body)))
        except ConnectionError:  # the page was closed while it waited
            self.close_connection = True
            return
        except (RuntimeError, ValueError, KeyError, OSError) as err:
            return self._json({"error": str(err)}, 400)
        self._json({"error": "Not found"}, 404)


studio = Studio()
