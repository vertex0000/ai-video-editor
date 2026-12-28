"""Speech to text with word-level timestamps, using faster-whisper (runs locally, free)."""

from __future__ import annotations

import json
import sys
from functools import lru_cache
from pathlib import Path

from .hinglish import hinglish_words, to_hinglish

TOO_SMALL_FOR_HINDI = {"tiny", "base"}  # they get many Hindi words wrong
HEARD_AS_HINDI = {"ur", "sa", "ne", "sd"}  # what Whisper often takes spoken Hindi for

HINDI_MODEL = "large-v3-turbo"  # the smaller ones get a lot of Hindi wrong


@lru_cache(maxsize=2)
def _load_model(model_size: str, device: str, compute_type: str):
    from faster_whisper import WhisperModel  # imported lazily: it is slow to import

    return WhisperModel(model_size, device=device, compute_type=compute_type)


def transcribe(
    video_path: str,
    model_size: str = "auto",
    language: str | None = None,
    device: str = "auto",
    save_json: bool = True,
) -> dict:
    """Transcribe a video/audio file.

    Returns {"language", "duration", "text", "words": [{"word", "start", "end"}], "json_path"}.
<<<<<<< HEAD
    model_size: tiny, base, small, medium, large-v3 (bigger = better but slower).
    language: e.g. "en", "hi". None = auto-detect. Hindi is written in Hinglish,
    and heard with "small" where tiny or base was asked for.
    """
    compute_type = "int8" if device in ("auto", "cpu") else "float16"

    def listen(size: str, lang: str | None):  # the words are only worked out when they are read below
        return _load_model(size, device, compute_type).transcribe(
            str(video_path),
            language=lang,
            word_timestamps=True,
            vad_filter=False,  # keep real timings; we cut silences ourselves
        )

    heard, segments = language or None, None
    if not heard:
        segments, info = listen(model_size, None)
        heard = "hi" if info.language in HEARD_AS_HINDI else info.language
    if heard == "hi" and model_size in TOO_SMALL_FOR_HINDI:
        try:
            segments, info = listen("small", heard)
        except Exception as err:  # noqa: BLE001 - no internet: the chosen one will do
            print(f"The better speech AI for Hindi did not load: {err}", file=sys.stderr)
    if segments is None or info.language != heard:
        segments, info = listen(model_size, heard)
=======
    model_size: tiny, base, small, medium, large-v3-turbo, large-v3 (bigger = better but slower).
        auto: small, and large-v3-turbo for Hindi.
    language: e.g. "en", "hi". None = auto-detect. Hindi is written in Hinglish.
    """
    compute_type = "int8" if device in ("auto", "cpu") else "float16"
    size = {"auto": HINDI_MODEL if language == "hi" else "small"}.get(model_size, model_size)
    listen = lambda lang: _load_model(size, device, compute_type).transcribe(  # noqa: E731 - the words are only worked out when they are read below
        str(video_path),
        language=lang,
        word_timestamps=True,
        vad_filter=False,  # keep real timings; we cut silences ourselves
        condition_on_previous_text=lang != "hi",  # one wrong Hindi sentence would spoil the next ones
    )
    segments, info = listen(language or None)
    if not language and (info.language in HEARD_AS_HINDI or (info.language == "hi" and model_size == "auto")):
        size = HINDI_MODEL if model_size == "auto" else size
        segments, info = listen("hi")
>>>>>>> origin/main
    words = []
    text_parts = []
    for seg in segments:
        text_parts.append(seg.text.strip())
        for w in seg.words or []:
            token = w.word.strip()
            if not token:
                continue
            words.append({"word": token, "start": round(w.start, 3), "end": round(w.end, 3)})

    result = {
        "language": info.language,
        "duration": round(info.duration, 3),
        "text": to_hinglish(" ".join(text_parts).strip()),
        "words": hinglish_words(words),
    }
    if save_json:
        json_path = str(Path(video_path).with_suffix(".transcript.json"))
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        result["json_path"] = json_path
    return result


def load_transcript(json_path: str) -> dict:
    with open(json_path, encoding="utf-8") as f:
        data = json.load(f)
    return {**data, "words": hinglish_words(data["words"])}  # files from before were in Hindi letters
