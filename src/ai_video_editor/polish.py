"""What a careful editor puts right by ear and by eye, measured on this computer without asking an AI:
an even voice, cuts that don't clip a word, and cuts where the picture jumps."""

from __future__ import annotations

import numpy as np

from .beats import find_beats

RATE = 16000
FRAME = RATE // 50
MOST = 9.0  # dB, up or down
ENOUGH = 1.0  # dB; smaller differences are how people talk


LOUD = -14.0  # LUFS, how loud reels are; music and effects come on top
MOST_UP = 20.0


def _weight(f: np.ndarray) -> np.ndarray:
    """How strongly the ear hears each frequency (the two filters of ITU-R BS.1770, given for 48 kHz)."""
    z = np.exp(-2j * np.pi * f / 48000)
    shelf = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z**2) / (1 - 1.69065929318241 * z + 0.73248077421585 * z**2)
    deep = (1 - 2 * z + z**2) / (1 - 1.99004745483398 * z + 0.99007225036621 * z**2)
    return np.abs(shelf * deep)


def loudness(sound: np.ndarray) -> float | None:
    """In LUFS, as played from two speakers. None if it is silent."""
    parts = []
    for i in range(0, len(sound), RATE * 60):  # a minute at a time, to spare the memory
        x = sound[i:i + RATE * 60]
        parts.append(np.fft.irfft(np.fft.rfft(x) * _weight(np.fft.rfftfreq(len(x), 1 / RATE)), len(x)).astype(np.float32))
    x = np.concatenate(parts) if parts else np.zeros(0, np.float32)
    step = RATE // 10
    n = len(x) // step
    if n < 4:
        return None
    tenth = (x[:n * step].reshape(n, step) ** 2).mean(1)
    power = np.convolve(tenth, np.ones(4) / 4, "valid") * 2  # blocks of 0.4 s, two speakers
    say = lambda p: -0.691 + 10 * np.log10(p + 1e-12)  # noqa: E731
    power = power[say(power) > -70]
    if not len(power):
        return None
    power = power[say(power) > say(power.mean()) - 10]
    return float(say(power.mean()))


def has_music(sound: np.ndarray, words: list[dict]) -> bool:
    """Is there music under or between the words? Notes hold their pitch for a while and then change; noise and a fan don't."""
    if find_beats(sound)[1]:
        return True
    size, hop, seen, end = 4096, 1600, [], 0.0
    shape = np.hanning(size)
    f = np.fft.rfftfreq(size, 1 / RATE)
    band = (f > 150) & (f < 2000)
    for w in [*words, {"start": len(sound) / RATE, "end": 0.0}]:
        part = sound[int((end + 0.12) * RATE):int(max(0, w["start"] - 0.08) * RATE)]
        for i in range(0, len(part) - size, hop):
            power = np.abs(np.fft.rfft(part[i:i + size] * shape))[band] ** 2
            total = power.sum()
            if total > 1e-4:
                top = np.argsort(power)[-6:]
                near = np.unique(np.clip(np.concatenate([top - 1, top, top + 1]), 0, len(power) - 1))
                seen.append((power[near].sum() / total, int(np.argmax(power))))
        end = max(end, w["end"])
    if len(seen) < 12:
        return False
    clear = [peak for share, peak in seen if share > 0.6]
    return len(clear) > len(seen) * 0.5 and len({p // 2 for p in clear}) >= 3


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
    """How much louder or softer each stretch of speech has to play to be as loud as the others, and all of it as loud as a reel.

    { points: [[second, factor], ...] (straight lines between them), spread: dB between soft and loud ones before, was: LUFS before }, or None if nothing has to change.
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
    if not found:  # nobody speaks: the whole sound by one amount
        was = loudness(sound)
        up = min(12.0, LOUD - was) if was is not None else 0
        return {"points": [[0, round(10 ** (up / 20), 3)]], "spread": 0, "was": round(was, 1)} if abs(up) > 1.5 else None
    usual = float(np.median([f[2] for f in found]))
    points = []
    for start, end, level, peak in found:
        change = usual - level
        change = 0.0 if abs(change) < ENOUGH else max(-MOST, min(MOST, change * 0.9))
        factor = 10 ** (change / 20)
        if factor > 1:
            factor = max(1.0, min(factor, 0.97 / max(peak, 1e-6)))  # never so loud that it crackles
        points += [[round(start, 2), round(factor, 3)], [round(end, 2), round(factor, 3)]]
    at = np.arange(len(sound)) / RATE
    was = loudness(sound * np.interp(at, [p[0] for p in points], [p[1] for p in points]).astype(np.float32))
    up = 10 ** (max(-12.0, min(MOST_UP, LOUD - was)) / 20) if was is not None else 1.0  # the editor's limiter catches the peaks
    points = [[t, round(v * up, 3)] for t, v in points]
    if all(abs(v - 1) < 0.1 for _, v in points):
        return None
    low, high = np.percentile([f[2] for f in found], [10, 90])
    return {"points": points, "spread": round(float(high - low), 1), "was": round(was, 1) if was is not None else None}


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
        if any(a - 0.3 <= c.get("over", [c["start"]])[0] <= b + 0.3 for c in plan.get("camera", [])[1:]):  # the camera begins another move here
            continue
        if out and b - out[-1] < 4:  # not closer and back again all the time
            continue
        out.append(b)
    return out
