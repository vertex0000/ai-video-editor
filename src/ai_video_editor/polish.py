"""What a careful editor puts right by ear and by eye, measured on this computer without asking an AI:
an even voice, cuts that don't clip a word, and cuts where the picture jumps."""

from __future__ import annotations

import numpy as np

RATE = 16000
FRAME = RATE // 50
MOST = 9.0  # dB, up or down
ENOUGH = 1.0  # dB; smaller differences are how people talk


def _db(x: float) -> float:
    return 20 * float(np.log10(max(x, 1e-6)))


def _stretches(words: list[dict]) -> list[tuple[float, float]]:
    """Pieces of speech of up to 2 seconds: short enough to follow a voice that turns away, long enough to leave single words alone."""
    out: list[tuple[float, float]] = []
    for w in words:
        if out and w["start"] - out[-1][1] < 0.4 and w["end"] - out[-1][0] <= 2:
            out[-1] = (out[-1][0], w["end"])
        else:
            out.append((w["start"], w["end"]))
    return out


def levels(sound: np.ndarray, words: list[dict]) -> dict | None:
    """How much louder or softer each stretch of speech has to play to be as loud as the others.

    { points: [[second, factor], ...] (straight lines between them), spread: dB between soft and loud ones before }, or None if it is even.
    """
    found = []
    for start, end in _stretches(words):
        part = sound[int(start * RATE):int(end * RATE)]
        n = len(part) // FRAME
        if n < 8:
            continue
        loud = np.sqrt((part[:n * FRAME].reshape(n, FRAME) ** 2).mean(1))
        loud = loud[loud > loud.max() * 0.15]  # the gaps between words say nothing about the voice
        level = _db(float(np.sqrt((loud ** 2).mean())))
        if level > -55:
            found.append((start, end, level, float(np.abs(part).max())))
    if len(found) < 2:
        return None
    usual = float(np.median([f[2] for f in found]))
    points, moved = [], False
    for start, end, level, peak in found:
        change = usual - level
        change = 0.0 if abs(change) < ENOUGH else max(-MOST, min(MOST, change * 0.9))
        factor = 10 ** (change / 20)
        if factor > 1:
            factor = max(1.0, min(factor, 0.97 / max(peak, 1e-6)))  # never so loud that it crackles
        moved |= abs(factor - 1) > 0.1
        points += [[round(start, 2), round(factor, 3)], [round(end, 2), round(factor, 3)]]
    if not moved:
        return None
    low, high = np.percentile([f[2] for f in found], [10, 90])
    return {"points": points, "spread": round(float(high - low), 1)}


def clean_cuts(cuts: list[dict], words: list[dict], length: float) -> list[dict]:
    """The same cuts, moved out of words: a word that is mostly cut goes completely, any other stays whole."""
    out: list[dict] = []
    for c in cuts:
        a, b = c["start"], c["end"]
        for i, w in enumerate(words):
            if w["end"] <= c["start"] or w["start"] >= c["end"]:
                continue
            size = max(0.01, w["end"] - w["start"])
            gone = (min(w["end"], c["end"]) - max(w["start"], c["start"])) / size > 0.6
            if w["start"] < c["start"]:  # the cut begins inside this word
                before = words[i - 1]["end"] if i else 0.0
                a = max(before, w["start"] - 0.04) if gone else max(a, min(length, w["end"] + 0.04))
            if w["end"] > c["end"]:  # it ends inside this word
                after = words[i + 1]["start"] if i + 1 < len(words) else length
                b = min(after, w["end"] + 0.04) if gone else min(b, max(0.0, w["start"] - 0.04))
        if b - a < 0.05:
            continue
        if out and a <= out[-1]["end"]:
            out[-1]["end"] = max(out[-1]["end"], b)
        else:
            out.append({**c, "start": round(a, 3), "end": round(b, 3)})
    return out


def jumps(plan: dict, shots: list[float], length: float) -> list[float]:
    """Where the picture jumps: the times after which it goes on, for cuts inside one shot that nothing covers."""
    covers = [*plan["scenes"], *plan["broll"]]
    out = []
    for c in plan["cuts"]:
        a, b = c["start"], c["end"]
        if a < 0.1 or b > length - 0.1:  # the beginning or the end of the video
            continue
        if any(a - 0.1 <= s <= b + 0.1 for s in shots) or any(a - 0.4 <= t["at"] <= b + 0.4 for t in plan["transitions"]):
            continue
        if any(o["start"] < a - 0.1 and o["end"] > b + 0.1 for o in covers):
            continue
        out.append(b)
    return out
