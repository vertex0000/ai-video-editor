"""Lets Claude hear and see a video: a numbered transcript, how loud it is, and sheets of still pictures."""

from __future__ import annotations

import io
from pathlib import Path

import av
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from . import polish, room
from .beats import find_beats
from .transcribe import QUIET, load_transcript, transcribe

RATE = 16000
MAX_PICTURES = 40
MAX_BYTES = 600_000  # all sheets together; Claude Desktop refuses answers over 1 MB


def _sound(path: str) -> np.ndarray:
    """The sound as one row of samples between -1 and 1. Empty if there is none."""
    with av.open(path) as f:
        if not f.streams.audio:
            return np.zeros(0, np.float32)
        to_mono = av.AudioResampler(format="s16", layout="mono", rate=RATE)
        parts = [out.to_ndarray()[0] for frame in f.decode(audio=0) for out in to_mono.resample(frame)]
    return np.concatenate(parts).astype(np.float32) / 32768 if parts else np.zeros(0, np.float32)


def _tiny(img: Image.Image) -> np.ndarray:
    return np.asarray(img.resize((16, 9)), np.float32)


def _upright(frame) -> Image.Image:
    """Phones store upright videos sideways with a note to turn them."""
    img = frame.to_image()
    turn = round(getattr(frame, "rotation", 0) or 0) % 360
    return img.rotate(turn, expand=True) if turn else img


def _pictures(path: str, see=None) -> tuple[list[tuple[float, Image.Image]], list[float], float]:
    """Evenly spaced pictures plus one after each change of shot. see(t, picture) gets more of them, about two a second. Returns (pictures, shot changes, length)."""
    shots, seen, before = [], [], None
    with av.open(path) as f:
        stream = f.streams.video[0]
        stream.thread_type = "AUTO"
        length = float(f.duration or 0) / av.time_base
        every = max(0.5, length / MAX_PICTURES)
        first = next_look = next_keep = next_see = None
        for frame in f.decode(stream):
            if frame.time is None:
                continue
            first = frame.time if first is None else first
            t = frame.time - first
            length = max(length, t)
            if next_look is not None and t < next_look:
                continue
            next_look = t + 0.12  # often enough to notice a new shot
            img = _upright(frame)
            small = _tiny(img)
            jump = before is not None and float(np.abs(small - before).mean()) / 255 > 0.14
            before = small
            if jump and (not shots or t - shots[-1] > 0.5):
                shots.append(round(t, 2))
            if see and (next_see is None or t >= next_see or jump):
                see(t, img)
                next_see = t + max(0.5, length / 400)
            if next_keep is None or t >= next_keep or jump:
                img.thumbnail((500, 533))
                seen.append((t, img, jump))
                next_keep = t + every
    if len(seen) > MAX_PICTURES:  # many shots: keep an even spread
        seen = [seen[round(i * (len(seen) - 1) / (MAX_PICTURES - 1))] for i in range(MAX_PICTURES)]
    return [(t, img) for t, img, _ in seen], shots, length


def _sheets(pictures: list[tuple[float, Image.Image]], cols: int = 0, rows: int = 0) -> list[bytes]:
    """Several pictures per sheet, each marked with its time."""
    w, h = pictures[0][1].size
    if not cols:
        cols, rows = (5, 2) if h > w else (3, 4)
    font = ImageFont.load_default(26)
    sheets = []
    for i in range(0, len(pictures), cols * rows):
        part = pictures[i:i + cols * rows]
        sheet = Image.new("RGB", (cols * w, -(-len(part) // cols) * h))
        draw = ImageDraw.Draw(sheet)
        for n, (t, img) in enumerate(part):
            x, y = n % cols * w, n // cols * h
            sheet.paste(img, (x, y))
            label = f"{t:.2f}s" if cols == 6 else f"{t:.1f}s"
            draw.rectangle((x, y, x + draw.textlength(label, font) + 12, y + 34), fill="black")
            draw.text((x + 6, y + 2), label, "yellow", font)
        sheets.append(sheet)
    for quality in (75, 60, 45, 30):
        out = []
        for sheet in sheets:
            data = io.BytesIO()
            sheet.save(data, "JPEG", quality=quality)
            out.append(data.getvalue())
        if sum(map(len, out)) <= MAX_BYTES:
            break
    return out


def _phrases(words: list[dict]) -> list[tuple[int, int]]:
    out, first = [], 0
    for i, w in enumerate(words):
        last = i == len(words) - 1
        if last or i - first >= 11 or w["word"][-1:] in ".?!।" or words[i + 1]["start"] - w["end"] > 0.5:
            out.append((first, i))
            first = i + 1
    return out


def _music(sound: np.ndarray) -> list[str]:
    bpm, beats = find_beats(sound)
    if not beats:
        return []
    times = beats if len(beats) <= 240 else beats[::2] if len(beats) <= 480 else beats[::4]
    return [
        f"MUSIC: a steady beat, about {bpm} a minute. Beats at: {' '.join(f'{t:g}' for t in times)}",
        "When the user wants the edit to follow the song, or hardly anybody speaks, put transitions, scenes, big words, icons and sounds exactly on these beats, the strongest effects where the music changes. Where somebody speaks, the words come first. Cutting something out also cuts the song, so take out whole groups of 4 beats or nothing.",
    ]


def _noise(words: list[dict], sound: np.ndarray) -> list[str]:
    """How far the sound between the words lies under the speech."""
    spoken, between = [], []
    step = RATE // 50
    end = 0.0
    for w in [*words, {"start": len(sound) / RATE, "end": 0}]:
        if w["start"] - end > 0.3:
            between.append(sound[int((end + 0.1) * RATE):int((w["start"] - 0.1) * RATE)])
        if w["end"]:
            spoken.append(sound[int(w["start"] * RATE):int(w["end"] * RATE)])
            end = w["end"]
    level = lambda x, k: np.percentile(np.sqrt((x[:len(x) // step * step].reshape(-1, step) ** 2).mean(1)), k)  # noqa: E731
    spoken, between = (np.concatenate(p) if p else np.zeros(0) for p in (spoken, between))
    if len(spoken) < RATE or len(between) < RATE // 2:
        return []
    under = 20 * np.log10((level(spoken, 70) + 1e-6) / (level(between, 30) + 1e-6))
    return [f"SOUND BETWEEN THE WORDS: {max(0, under):.0f} dB under the speech (a quiet room is 35 or more; under 25 is clearly heard)"]


def _brief(name: str, words: list[dict], sound: np.ndarray, shots: list[float], length: float, size: tuple[int, int], language: str) -> str:
    def level(a: float, b: float) -> float:
        part = sound[int(a * RATE):int(b * RATE)]
        return float(np.sqrt((part ** 2).mean())) if len(part) else 0.0

    phrases = _phrases(words)
    levels = [level(words[a]["start"], words[b]["end"]) for a, b in phrases]
    usual = float(np.median(levels)) if levels else 0.0
    lines = [
        f"VIDEO: {name}, {length:.2f} s, {'upright' if size[1] > size[0] else 'wide'} ({size[0]}x{size[1]} pictures), language heard: {language}",
        f"NEW SHOTS START AT: {', '.join(f'{t}' for t in shots) or 'none, it is one shot'}",
        *_music(sound),
        *_noise(words, sound),
        "",
        "WORDS (position.word; the speech AI can mishear, above all names, numbers and Hindi; Hindi is written in Hinglish, so keep every fix in Roman letters):" if words else "WORDS: none heard",
    ]
    end = 0.0
    for (a, b), loud in zip(phrases, levels):
        gap = words[a]["start"] - end
        if gap > 0.4:
            lines.append(f"   ({gap:.1f} s without words, {end:.2f} to {words[a]['start']:.2f})")
        mark = " LOUD" if usual and loud > usual * 1.35 else " quiet" if loud < usual * 0.6 else ""
        lines.append(f"[{words[a]['start']:.2f}-{words[b]['end']:.2f}{mark}] " + " ".join(f"{i}.{words[i]['word']}" for i in range(a, b + 1)))
        end = words[b]["end"]
    if words and length - end > 0.4:
        lines.append(f"   ({length - end:.1f} s without words, {end:.2f} to {length:.2f})")
    return "\n".join(lines)


def watch(path: str, model_size: str = "auto", language: str | None = None, transcript_json: str | None = None, words: list[dict] | None = None, on_status=lambda text, value=None: None) -> dict:
    """words: what is said, if that is known already; an empty list to leave the speech out. Returns { words, length, brief (text for Claude), sheets (JPEG bytes), upright, shots (where a new one starts), levels (see polish.py), rooms (see room.py), music (is there any), size (of the pictures) }."""
    on_status("Looking at the picture, and finding faces and free room")
    rooms: list[dict] = []
    pictures, shots, length = _pictures(path, lambda t, img: rooms.append(room.measure(t, img)))
    if not pictures:
        raise ValueError("This file has no picture in it.")
    sound = _sound(path)
    heard = {"words": [], "language": "no speech"}
    if not len(sound) or float(np.abs(sound).max()) < QUIET:  # nobody can speak in it, whatever the page has
        words = []
    if words is not None:
        heard = {"words": words, "language": language or "unknown" if words else "not listened to"}
    elif transcript_json:
        heard = load_transcript(transcript_json)
    elif len(sound):
        heard = transcribe(path, model_size=model_size, language=language, save_json=False, on_status=on_status)
    words = [{"word": w["word"], "start": w["start"], "end": min(w["end"], length)} for w in heard["words"] if w["start"] < length]
    rooms, music = room.settle(rooms, shots), polish.has_music(sound, words)
    brief = _brief(Path(path).name, words, sound, shots, length, pictures[0][1].size, heard.get("language", "unknown"))
    brief += f"\n\n{room.describe(rooms, length)}\nMUSIC IN THE VIDEO: {'yes, so leave \"clean\" and \"music\" out' if music else 'none found'}"
    return {"words": words, "length": length, "brief": brief, "sheets": _sheets(pictures), "upright": pictures[0][1].height > pictures[0][1].width, "shots": shots, "levels": polish.levels(sound, words), "rooms": rooms, "music": music, "size": pictures[0][1].size}
