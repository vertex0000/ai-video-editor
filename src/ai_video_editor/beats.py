"""Finds the beats of the music in a video. The same method as docs/ae/beats.js in the After Effects panel."""

from __future__ import annotations

import numpy as np

RATE, N, HOP = 16000, 512, 160  # 100 looks a second
STEADY = 0.42  # how alike the sound must be from beat to beat; 40 recordings of Hindi speech stayed below 0.39


def _onsets(sound: np.ndarray) -> np.ndarray | None:
    """How much new sound begins at each look, compared with its surroundings."""
    n = (len(sound) - N) // HOP
    if n < 300:
        return None
    shape = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N) / N)
    weight = np.full(N // 2, 0.15)  # drums over cymbals
    weight[:64], weight[:8], weight[0] = 1, 4, 0
    looks = np.lib.stride_tricks.sliding_window_view(sound, N)[::HOP][:n]
    out, before = np.zeros(n), None
    for a in range(0, n, 4000):
        v = np.log1p(4 * np.abs(np.fft.rfft(looks[a:a + 4000] * shape, axis=1)[:, :N // 2]))
        rise = np.diff(v, axis=0, prepend=v[:1] if before is None else before)
        out[a:a + 4000] = (np.maximum(rise, 0) * weight).sum(1)
        before = v[-1:]
    wide = np.ones(81)
    clean = np.maximum(0, out - np.convolve(out, wide, "same") / np.convolve(np.ones(n), wide, "same"))
    power = np.sqrt((clean ** 2).mean())
    return clean / power if power > 1e-3 else None


def find_beats(sound: np.ndarray) -> tuple[int, list[float]]:
    """sound: 16000 samples a second. Returns (beats a minute, their times), or (0, []) where there is no steady beat."""
    on = _onsets(sound)
    if on is None:
        return 0, []
    n = len(on)
    same = {lag: float((on[lag:] * on[:-lag]).mean()) for lag in range(30, 201) if lag < n}
    lags = np.arange(30, 101)  # 60 to 200 a minute, with a liking for about 120
    score = [(same[lag] + 0.5 * same.get(2 * lag, 0)) * np.exp(-0.5 * (np.log2(lag / 50) / 0.9) ** 2) for lag in lags]
    gap = int(lags[int(np.argmax(score))])
    if same[gap] < STEADY:
        return 0, []
    total, back = np.zeros(n), np.full(n, -1)
    near = round(gap / 2)
    cost = 100 * np.log(np.arange(2 * gap, near - 1, -1) / gap) ** 2  # for j = i - 2 * gap up to i - near
    for i in range(n):
        first, last = max(0, i - 2 * gap), i - near
        if last >= first:
            v = total[first:last + 1] - cost[-(last - first + 1):]
            j = int(np.argmax(v))
            if v[j] > 0:
                total[i], back[i] = v[j], first + j
        total[i] += on[i]
    at = max(0, n - 2 * gap) + int(np.argmax(total[-2 * gap:]))
    beats = []
    while at >= 0:
        beats.append(round((at * HOP + N / 2) / RATE, 2))
        at = int(back[at])
    beats.reverse()
    return (round(60 * (len(beats) - 1) / (beats[-1] - beats[0])), beats) if len(beats) > 3 else (0, [])
