"""Small helpers around the ffmpeg / ffprobe command line tools."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path


class FFmpegError(RuntimeError):
    pass


def _find(binary: str) -> str:
    env_key = f"{binary.upper()}_PATH"  # e.g. FFMPEG_PATH, FFPROBE_PATH
    if os.environ.get(env_key):
        return os.environ[env_key]
    found = shutil.which(binary)
    if not found:
        raise FFmpegError(
            f"'{binary}' was not found. Install FFmpeg and make sure it is on your PATH "
            f"(or set the {env_key} environment variable to the full path of {binary})."
        )
    return found


def ffmpeg_bin() -> str:
    return _find("ffmpeg")


def ffprobe_bin() -> str:
    return _find("ffprobe")


def run(cmd: list[str], cwd: str | None = None) -> subprocess.CompletedProcess:
    proc = subprocess.run(
        cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace"
    )
    if proc.returncode != 0:
        tail = "\n".join(proc.stderr.strip().splitlines()[-15:])
        raise FFmpegError(f"Command failed ({proc.returncode}): {' '.join(cmd[:3])} ...\n{tail}")
    return proc


def ffmpeg_major_version() -> int:
    out = run([ffmpeg_bin(), "-version"]).stdout
    m = re.search(r"ffmpeg version n?(\d+)", out)
    return int(m.group(1)) if m else 6


def probe(path: str | Path) -> dict:
    """Return basic info: duration, width, height, fps, has_audio."""
    out = run(
        [ffprobe_bin(), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)]
    ).stdout
    data = json.loads(out)
    info: dict = {
        "path": str(path),
        "duration": float(data.get("format", {}).get("duration", 0) or 0),
        "width": None,
        "height": None,
        "fps": None,
        "has_audio": False,
        "has_video": False,
    }
    for s in data.get("streams", []):
        if s.get("codec_type") == "video" and not info["has_video"]:
            info["has_video"] = True
            info["width"] = s.get("width")
            info["height"] = s.get("height")
            rate = s.get("avg_frame_rate") or s.get("r_frame_rate") or "0/1"
            try:
                num, den = rate.split("/")
                info["fps"] = round(float(num) / float(den), 3) if float(den) else None
            except (ValueError, ZeroDivisionError):
                info["fps"] = None
        elif s.get("codec_type") == "audio":
            info["has_audio"] = True
    return info


def output_path(input_path: str | Path, suffix: str, ext: str = ".mp4") -> str:
    p = Path(input_path)
    return str(p.with_name(f"{p.stem}{suffix}{ext}"))


# Good quality, widely compatible encoding settings (works in Premiere / Resolve / phones).
VIDEO_ENCODE = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"]
AUDIO_ENCODE = ["-c:a", "aac", "-b:a", "192k"]
