"""Speech to text with word-level timestamps, using faster-whisper (runs locally, free)."""

from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path

import numpy as np

from .hinglish import hinglish_words, to_hinglish
from .speech_model import model_folder

HEARD_AS_HINDI = {"ur", "sa", "ne", "sd"}  # what Whisper often takes spoken Hindi for

HINDI_MODEL = "large-v3-turbo"  # the smaller ones get a lot of Hindi wrong


QUIET = 0.002  # the loudest moment of a sound track with nothing in it


def made_up(count: int, sure: float, length: float) -> bool:
    """A word or two in a long clip that the speech AI itself doubts: it heard them in music or noise."""
    return length > 6 and count <= min(4, length / 5) and sure < 0.8


@lru_cache(maxsize=2)
def _load_model(folder: str, device: str, compute_type: str):
    from faster_whisper import WhisperModel  # imported lazily: it is slow to import

    return WhisperModel(folder, device=device, compute_type=compute_type, cpu_threads=max(4, min(12, (os.cpu_count() or 8) // 2)))


def _best_device() -> str:
    """The graphics card only where NVIDIA's libraries are there too. Many computers have the card alone, and then it fails."""
    if os.name != "nt":
        return "auto"
    there = any(Path(p, "cublas64_12.dll").is_file() for p in os.environ.get("PATH", "").split(os.pathsep) if p)
    return "auto" if there else "cpu"


def _kept(video_path: str, result: dict, save_json: bool) -> dict:
    if save_json:
        json_path = str(Path(video_path).with_suffix(".transcript.json"))
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        result["json_path"] = json_path
    return result


def transcribe(
    video_path: str,
    model_size: str = "auto",
    language: str | None = None,
    device: str = "auto",
    save_json: bool = True,
    on_status=lambda text, value=None: None,
) -> dict:
    """Transcribe a video/audio file.

    Returns {"language", "duration", "text", "words": [{"word", "start", "end"}], "json_path"}.
    model_size: tiny, base, small, medium, large-v3-turbo, large-v3 (bigger = better but slower).
        auto: small, and large-v3-turbo for Hindi.
    language: e.g. "en", "hi". None = auto-detect. Hindi is written in Hinglish.
    """
    device = _best_device() if device == "auto" else device
    compute_type = "int8" if device in ("auto", "cpu") else "float16"
    from faster_whisper import decode_audio

    try:
        sound = decode_audio(str(video_path))
    except IndexError:  # no sound in the file at all
        sound = np.zeros(0, np.float32)
    if not len(sound) or float(np.abs(sound).max()) < QUIET:  # in silence the speech AI makes words up
        return _kept(video_path, {"language": "no speech", "duration": round(len(sound) / 16000, 3), "text": "", "words": []}, save_json)
    size = {"auto": HINDI_MODEL if language == "hi" else "small"}.get(model_size, model_size)
    listen = lambda lang: _load_model(model_folder(size, on_status), device, compute_type).transcribe(  # noqa: E731 - the words are only worked out when they are read below
        sound,
        language=lang,
        word_timestamps=True,
        vad_filter=False,  # keep real timings; we cut silences ourselves
        condition_on_previous_text=lang != "hi",  # one wrong Hindi sentence would spoil the next ones
    )
    on_status("Listening to what is said")
    segments, info = listen(language or None)
    if not language and (info.language in HEARD_AS_HINDI or (info.language == "hi" and model_size == "auto")):
        size = HINDI_MODEL if model_size == "auto" else size
        segments, info = listen("hi")
    on_status("Listening to what is said: 0%", 0)
    words, sure = [], []
    text_parts = []
    for seg in segments:
        text_parts.append(seg.text.strip())
        done = min(1, seg.end / info.duration) if info.duration else 1
        on_status(f"Listening to what is said: {done:.0%}", done)
        for w in seg.words or []:
            token = w.word.strip()
            if not token:
                continue
            words.append({"word": token, "start": round(w.start, 3), "end": round(w.end, 3)})
            sure.append(w.probability)

    if words and made_up(len(words), sum(sure) / len(sure), info.duration):
        words, text_parts = [], []
    result = {
        "language": info.language,
        "duration": round(info.duration, 3),
        "text": to_hinglish(" ".join(text_parts).strip()),
        "words": hinglish_words(words),
    }
    return _kept(video_path, result, save_json)


def load_transcript(json_path: str) -> dict:
    with open(json_path, encoding="utf-8") as f:
        data = json.load(f)
    return {**data, "words": hinglish_words(data["words"])}  # files from before were in Hindi letters
