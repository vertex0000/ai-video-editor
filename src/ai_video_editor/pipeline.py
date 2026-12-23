"""The full edit: raw clip -> transcript -> pauses cut -> captions burned in -> finished MP4."""

from __future__ import annotations

import json
import os
from pathlib import Path

from . import captions as cap
from . import silence
from .ffmpeg_utils import output_path, probe
from .transcribe import load_transcript, transcribe


def get_words(video_path: str, transcript_json: str | None, model_size: str, language: str | None) -> dict:
    if transcript_json:
        return load_transcript(transcript_json)
    return transcribe(video_path, model_size=model_size, language=language)


def cut_silences(
    video_path: str,
    out_path: str | None = None,
    method: str = "audio",
    threshold_db: float = -35.0,
    min_silence: float = 0.5,
    padding: float = 0.15,
    transcript_json: str | None = None,
    model_size: str = "small",
    language: str | None = None,
) -> dict:
    """Cut pauses. method="audio" listens for quiet parts; method="words" uses gaps between spoken words."""
    info = probe(video_path)
    duration = info["duration"]
    transcript = None
    if method == "words":
        transcript = get_words(video_path, transcript_json, model_size, language)
        silences = silence.silences_from_words(transcript["words"], duration, min_silence)
    else:
        silences = silence.detect_silences(video_path, threshold_db, min_silence)
    keeps = silence.keep_segments(silences, duration, padding)
    out_path = out_path or output_path(video_path, "_cut")
    silence.render_segments(video_path, keeps, out_path)
    new_duration = probe(out_path)["duration"]

    result = {
        "output": out_path,
        "original_duration": round(duration, 2),
        "new_duration": round(new_duration, 2),
        "removed_seconds": round(duration - new_duration, 2),
        "pauses_cut": len(silences),
        "kept_segments": keeps,
    }
    if transcript:
        new_words = silence.remap_words(transcript["words"], keeps)
        tj = str(Path(out_path).with_suffix(".transcript.json"))
        with open(tj, "w", encoding="utf-8") as f:
            json.dump({**transcript, "words": new_words, "duration": new_duration}, f, ensure_ascii=False, indent=2)
        result["transcript_json"] = tj
    return result


def add_captions(
    video_path: str,
    out_path: str | None = None,
    style: str = "clean",
    position: str = "bottom",
    aspect: str = "original",
    transcript_json: str | None = None,
    font: str | None = None,
    max_words: int | None = None,
    highlight_color: str | None = None,
    model_size: str = "small",
    language: str | None = None,
    cut_times: list[float] | None = None,
) -> dict:
    transcript = get_words(video_path, transcript_json, model_size, language)
    out_path = out_path or output_path(video_path, "_captions")
    res = cap.burn_captions(
        video_path, transcript["words"], out_path, style=style, position=position,
        font=font, max_words=max_words, highlight_color=highlight_color, aspect=aspect,
        cut_times=cut_times,
    )
    srt_path = os.path.splitext(out_path)[0] + ".srt"
    with open(srt_path, "w", encoding="utf-8") as f:
        f.write(cap.build_srt(transcript["words"]))
    res["srt_file"] = srt_path
    res["words"] = len(transcript["words"])
    return res


def edit_video(
    video_path: str,
    out_path: str | None = None,
    style: str = "clean",
    position: str = "bottom",
    aspect: str = "original",
    cut_method: str = "words",
    min_silence: float = 0.5,
    padding: float = 0.15,
    threshold_db: float = -35.0,
    captions: bool = True,
    transcript_json: str | None = None,
    model_size: str = "small",
    language: str | None = None,
    font: str | None = None,
    max_words: int | None = None,
    highlight_color: str | None = None,
) -> dict:
    """One-shot edit: transcribe once, cut pauses, then burn captions on the cut version."""
    video_path = os.path.abspath(video_path)
    final = out_path or output_path(video_path, "_edited")
    transcript = get_words(video_path, transcript_json, model_size, language)
    tmp_json = transcript.get("json_path")
    if not tmp_json:
        tmp_json = str(Path(video_path).with_suffix(".transcript.json"))
        with open(tmp_json, "w", encoding="utf-8") as f:
            json.dump(transcript, f, ensure_ascii=False, indent=2)

    cut_target = output_path(video_path, "_cut") if captions else final
    cut = cut_silences(
        video_path, cut_target, method=cut_method, threshold_db=threshold_db,
        min_silence=min_silence, padding=padding, transcript_json=tmp_json,
    )
    # remap transcript timings onto the cut video (also needed when cutting by audio)
    if "transcript_json" not in cut:
        new_words = silence.remap_words(transcript["words"], cut["kept_segments"])
        cut_json = str(Path(cut_target).with_suffix(".transcript.json"))
        with open(cut_json, "w", encoding="utf-8") as f:
            json.dump({**transcript, "words": new_words}, f, ensure_ascii=False, indent=2)
        cut["transcript_json"] = cut_json

    cut_points, acc = [], 0.0
    for s, e in cut["kept_segments"][:-1]:
        acc += e - s
        cut_points.append(round(acc, 3))
    result = {"cut": {k: v for k, v in cut.items() if k != "kept_segments"}, "transcript_text": transcript.get("text", "")}
    if captions:
        result["captions"] = add_captions(
            cut_target, final, style=style, position=position, aspect=aspect,
            transcript_json=cut["transcript_json"], font=font, max_words=max_words,
            highlight_color=highlight_color, cut_times=cut_points,
        )
    result["output"] = final
    return result
