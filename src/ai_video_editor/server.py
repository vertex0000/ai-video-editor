"""MCP server: lets Claude (Desktop / Code) and other AI programs that know MCP edit videos on your computer.

Run it with:  python -m ai_video_editor.server
"""

from __future__ import annotations

import functools
import json
import os
import urllib.error
import urllib.request
from pathlib import Path

from . import captions as cap
from . import pipeline
from .plan import PlanError, guide
from .studio import Job, studio
from .ffmpeg_utils import probe
from .transcribe import transcribe as _transcribe
from .watch import watch

try:  # MCP Python SDK v2
    from mcp.server.mcpserver import Image
    from mcp.server.mcpserver import MCPServer as _Server
    from mcp.server.mcpserver.exceptions import ToolError
except ImportError:  # MCP Python SDK v1
    from mcp.server.fastmcp import FastMCP as _Server
    from mcp.server.fastmcp import Image
    from mcp.server.fastmcp.exceptions import ToolError

INSTRUCTIONS = """A video editor on the user's own computer. All paths are files on that computer.

When the user wants a video edited, you are the editor:
0. "My video" without a file means the one that is open in the AI Video Editor window: leave video_path empty.
1. watch_video gives you its words with timings, still pictures, and how to write an edit plan. It can take
   minutes; while it says it is still working, call it again.
2. Understand the video, then send your plan to open_edit. It opens in the editor, where
   everything you added can be changed and the finished video is exported.
Don't ask the user for edit decisions first; make them, then offer changes. To change an edit, call open_edit
again with the whole new plan.

The other tools (edit_video, cut_silences, add_captions) make a plain MP4 file directly, without an editor or
any understanding of the video, and need FFmpeg. Use them only when the user asks for just that."""

mcp = _Server("ai-video-editor", instructions=INSTRUCTIONS)


def tool(**more):
    """mcp.tool, but the AI is told why something failed. The SDK hides the reason of every other error."""
    def add(fn):
        @functools.wraps(fn)
        def run(*args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except (RuntimeError, ValueError, OSError) as err:
                raise ToolError(str(err)) from err

        mcp.tool(**more)(run)
        return fn
    return add


def _check(path: str) -> str:
    path = os.path.abspath(os.path.expanduser(path))
    if not os.path.isfile(path):
        raise FileNotFoundError(f"File not found: {path}")
    return path


def _editor(path: str, body: str = "") -> dict:
    """Ask the editor that is running on this computer."""
    direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for port in (8766, 8765):  # the Windows app, or the one in the browser
        try:
            with direct.open(urllib.request.Request(f"http://127.0.0.1:{port}/api/outside/{path}", body.encode(), {"X-Editor": "1"}), timeout=100) as res:
                return json.load(res)
        except urllib.error.HTTPError as err:
            try:
                why = json.load(err)["error"]
            except (ValueError, KeyError, TypeError):
                continue  # something else uses this port
            raise RuntimeError(why) from None
        except (urllib.error.URLError, ValueError):
            continue
    raise RuntimeError("The AI Video Editor isn't open. Ask the user to open it and add the video, or to tell you the video's file.")


_watched: dict[tuple, Job] = {}


def _watching(path: str, model_size: str = "auto", language: str | None = None) -> Job:
    key = (path, os.path.getmtime(path), model_size, language)
    if key not in _watched or _watched[key].error:
        _watched[key] = Job(lambda say: watch(path, model_size=model_size, language=language, on_status=say))
    return _watched[key]


@tool(structured_output=False)
def watch_video(video_path: str | None = None, language: str | None = None, model_size: str = "auto") -> list:
    """Hear and see a video, so you can edit it: every spoken word with its time, sheets of still pictures,
    and how to write the edit plan for open_edit. Call again with the same values while it is still working.

    video_path: leave empty for the video that is open in the AI Video Editor.
    language: "en", "hi", ... or leave empty to detect it. model_size "auto" takes a larger speech AI for Hindi.
    """
    if not video_path:  # the editor has its own settings for the speech AI
        got = _editor("watch")
        if "status" in got:
            return [f"Still working: {got['status']}. Call watch_video again with the same values."]
        files = ", ".join(got["sheets"])
        return [got["brief"], *[Image(data=Path(s).read_bytes(), format="jpeg") for s in got["sheets"]], f"If you can't see the pictures here, open these files: {files}", guide()]
    path = _check(video_path)
    job = _watching(path, model_size, language)
    job.thread.join(45)  # Claude gives up on a tool that takes too long
    if job.error:
        raise RuntimeError(job.error)
    if not job.result:
        return [f"Still working: {job.status}. Call watch_video again with the same values."]
    _last[path] = job.result
    return [job.result["brief"], *[Image(data=s, format="jpeg") for s in job.result["sheets"]], guide()]


_last: dict[str, dict] = {}  # what was watched, for open_edit


@tool()
def open_edit(plan: dict, video_path: str | None = None) -> str:
    """Put your edit of a watched video in the editor. The plan is described by watch_video. Use the same video_path as there.
    If something in it is wrong, nothing opens and you get the list of corrections."""
    if not video_path:
        if wrong := _editor("edit", json.dumps(plan)).get("problems"):
            return f"Not opened. {wrong}"
        return ("The edit is on the timeline of the AI Video Editor. Tell the user in a few sentences what the video is about and what you did, "
                "that everything can be changed there, that one undo takes it all back, and that Export saves the video.")
    path = _check(video_path)
    if path not in _last:
        raise RuntimeError("Call watch_video for this video first.")
    try:
        url = studio.show(studio.add_edit(path, _last[path], plan))
    except PlanError as err:
        return f"Not opened. {err}"
    return (f"The edit is open in the browser: {url}\nTell the user in a few sentences what the video is about and what you did, "
            "that everything can be changed there, and that Export saves the video. Claude Desktop must stay open until the video has loaded.")


@tool()
def get_video_info(video_path: str) -> dict:
    """Duration, resolution, fps and whether the file has audio/video."""
    return probe(_check(video_path))


@tool()
def list_caption_styles() -> dict:
    """The available caption looks and what each one looks like."""
    return cap.list_styles()


@tool()
def transcribe(video_path: str, model_size: str = "auto", language: str | None = None) -> dict:
    """Speech to text with a timestamp for every word. Saves <video>.transcript.json next to the video.

    model_size: tiny / base / small / medium / large-v3 (bigger = more accurate, slower).
    language: "en", "hi", ... or leave empty to auto-detect.
    """
    res = _transcribe(_check(video_path), model_size=model_size, language=language)
    return {
        "language": res["language"],
        "duration": res["duration"],
        "word_count": len(res["words"]),
        "text": res["text"],
        "transcript_json": res.get("json_path"),
    }


@tool()
def cut_silences(
    video_path: str,
    output_path: str | None = None,
    method: str = "audio",
    min_silence: float = 0.5,
    padding: float = 0.15,
    threshold_db: float = -35.0,
    transcript_json: str | None = None,
) -> dict:
    """Remove pauses / dead air.

    method: "audio" (listens for quiet parts, fast, no transcript needed) or
            "words" (uses gaps between spoken words, ignores background noise; transcribes if needed).
    min_silence: only cut pauses longer than this many seconds (0.3 = tight/jumpy, 0.8 = relaxed).
    padding: seconds of breathing room kept around speech.
    threshold_db: for method="audio", how quiet counts as silence (-30 = cut more, -45 = cut less).
    """
    res = pipeline.cut_silences(
        _check(video_path), output_path, method=method, threshold_db=threshold_db,
        min_silence=min_silence, padding=padding, transcript_json=transcript_json,
    )
    res["kept_segments"] = len(res["kept_segments"])
    return res


@tool()
def add_captions(
    video_path: str,
    output_path: str | None = None,
    style: str = "clean",
    position: str = "bottom",
    aspect: str = "original",
    transcript_json: str | None = None,
    font: str | None = None,
    max_words: int | None = None,
    highlight_color: str | None = None,
    language: str | None = None,
) -> dict:
    """Burn word-by-word animated captions into the video. Also saves .srt and .ass files.

    style: clean | bold | minimal | boxed.  position: bottom | middle | top.
    aspect: original | 9:16 | 1:1 | 16:9 (centre-crops to that shape first).
    font: any font installed on the computer.  max_words: words shown per line.
    highlight_color: hex like "#FF3366" for the active word.
    """
    return pipeline.add_captions(
        _check(video_path), output_path, style=style, position=position, aspect=aspect,
        transcript_json=transcript_json, font=font, max_words=max_words,
        highlight_color=highlight_color, language=language,
    )


@tool()
def edit_video(
    video_path: str,
    output_path: str | None = None,
    style: str = "clean",
    position: str = "bottom",
    aspect: str = "original",
    cut_method: str = "words",
    min_silence: float = 0.5,
    padding: float = 0.15,
    captions: bool = True,
    model_size: str = "auto",
    language: str | None = None,
    font: str | None = None,
    max_words: int | None = None,
    highlight_color: str | None = None,
) -> dict:
    """Full edit in one go: raw clip -> transcript -> pauses cut -> captions -> finished MP4.

    Saves <name>_edited.mp4 next to the input unless output_path is given.
    """
    res = pipeline.edit_video(
        _check(video_path), output_path, style=style, position=position, aspect=aspect,
        cut_method=cut_method, min_silence=min_silence, padding=padding, captions=captions,
        model_size=model_size, language=language, font=font, max_words=max_words,
        highlight_color=highlight_color,
    )
    return res


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
