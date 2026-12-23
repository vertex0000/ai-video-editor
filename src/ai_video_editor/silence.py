"""Find pauses / dead air and cut them out with FFmpeg."""

from __future__ import annotations

import os
import re
import tempfile

from .ffmpeg_utils import (
    AUDIO_ENCODE,
    VIDEO_ENCODE,
    ffmpeg_bin,
    ffmpeg_major_version,
    probe,
    run,
)

Segment = tuple[float, float]


def detect_silences(video_path: str, threshold_db: float = -35.0, min_silence: float = 0.5) -> list[Segment]:
    """Use FFmpeg's silencedetect to find quiet parts. Returns [(start, end), ...]."""
    proc = run(
        [
            ffmpeg_bin(), "-hide_banner", "-nostats", "-i", str(video_path),
            "-af", f"silencedetect=noise={threshold_db}dB:d={min_silence}",
            "-f", "null", "-",
        ]
    )
    duration = probe(video_path)["duration"]
    silences: list[Segment] = []
    start = None
    for line in proc.stderr.splitlines():
        m = re.search(r"silence_start: (-?[\d.]+)", line)
        if m:
            start = max(0.0, float(m.group(1)))
            continue
        m = re.search(r"silence_end: ([\d.]+)", line)
        if m and start is not None:
            silences.append((start, float(m.group(1))))
            start = None
    if start is not None:  # silence runs to the end of the file
        silences.append((start, duration))
    return silences


def silences_from_words(words: list[dict], duration: float, min_silence: float = 0.5) -> list[Segment]:
    """Gaps between spoken words (from the transcript) that are longer than min_silence."""
    silences: list[Segment] = []
    prev_end = 0.0
    for w in words:
        if w["start"] - prev_end >= min_silence:
            silences.append((prev_end, w["start"]))
        prev_end = max(prev_end, w["end"])
    if duration - prev_end >= min_silence:
        silences.append((prev_end, duration))
    return silences


def keep_segments(silences: list[Segment], duration: float, padding: float = 0.15, min_keep: float = 0.2) -> list[Segment]:
    """Turn a list of silences into the list of parts to KEEP.

    padding: seconds of breathing room left before/after speech so cuts don't feel abrupt.
    min_keep: drop tiny leftover pieces shorter than this (clicks, breaths).
    """
    keeps: list[Segment] = []
    cursor = 0.0
    for s, e in sorted(silences):
        if s > cursor:
            keeps.append((cursor, s))
        cursor = max(cursor, e)
    if cursor < duration:
        keeps.append((cursor, duration))

    padded = [(max(0.0, s - padding), min(duration, e + padding)) for s, e in keeps]
    merged: list[Segment] = []
    for s, e in padded:
        if merged and s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    result = [(round(s, 3), round(e, 3)) for s, e in merged if e - s >= min_keep]
    return result or [(0.0, round(duration, 3))]


def render_segments(video_path: str, segments: list[Segment], out_path: str) -> str:
    """Join only the given (start, end) parts of the video into a new file."""
    info = probe(video_path)
    has_audio, has_video = info["has_audio"], info["has_video"]
    lines = []
    concat_inputs = ""
    for i, (s, e) in enumerate(segments):
        if has_video:
            lines.append(f"[0:v]trim=start={s}:end={e},setpts=PTS-STARTPTS[v{i}];")
            concat_inputs += f"[v{i}]"
        if has_audio:
            lines.append(f"[0:a]atrim=start={s}:end={e},asetpts=PTS-STARTPTS[a{i}];")
            concat_inputs += f"[a{i}]"
    outs = ("[outv]" if has_video else "") + ("[outa]" if has_audio else "")
    lines.append(f"{concat_inputs}concat=n={len(segments)}:v={int(has_video)}:a={int(has_audio)}{outs}")

    fd, script = tempfile.mkstemp(suffix=".txt", prefix="cuts_")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    try:
        script_args = (
            ["-/filter_complex", script] if ffmpeg_major_version() >= 7 else ["-filter_complex_script", script]
        )
        cmd = [ffmpeg_bin(), "-hide_banner", "-y", "-i", str(video_path), *script_args]
        if has_video:
            cmd += ["-map", "[outv]", *VIDEO_ENCODE]
        if has_audio:
            cmd += ["-map", "[outa]", *AUDIO_ENCODE]
        cmd += ["-movflags", "+faststart", out_path]
        run(cmd)
    finally:
        os.remove(script)
    return out_path


def remap_words(words: list[dict], segments: list[Segment]) -> list[dict]:
    """Shift transcript word timings onto the new (cut) timeline, so we don't need to re-transcribe."""
    out = []
    offset = 0.0
    for s, e in segments:
        for w in words:
            mid = (w["start"] + w["end"]) / 2
            if s <= mid < e:
                ns = max(w["start"], s) - s + offset
                ne = min(w["end"], e) - s + offset
                out.append({"word": w["word"], "start": round(ns, 3), "end": round(max(ne, ns + 0.05), 3)})
        offset += e - s
    return out
