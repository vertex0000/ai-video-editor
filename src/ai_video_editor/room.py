"""Where the faces are, how light the picture is and where there is room, measured on this computer. Agents that can't see the
pictures get it as text, and tidy.py checks their work against it.

The AI is Ultra-Light-Fast-Generic-Face-Detector-1MB by linzai (MIT). It comes with the app (see windows/build.ps1); without it
only the light is measured.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

MODEL = Path(__file__).parent / "face_ai" / "face.onnx"
COLS, ROWS = 12, 10  # the light is measured in this many fields


@lru_cache(maxsize=1)
def _net():
    if not MODEL.is_file():
        return None
    import onnxruntime

    options = onnxruntime.SessionOptions()
    options.log_severity_level = 3
    return onnxruntime.InferenceSession(str(MODEL), options, providers=["CPUExecutionProvider"])


def faces(img: Image.Image) -> list[list[float]]:
    """[left, top, right, bottom] of every face, from 0 to 1, the largest first. Small ones in the background don't count."""
    net = _net()
    if net is None:
        return []
    x = (np.asarray(img.convert("RGB").resize((320, 240)), np.float32) - 127) / 128
    scores, boxes = net.run(None, {net.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})
    score, boxes = scores[0][:, 1], boxes[0]
    left = [i for i in np.argsort(-score) if score[i] > 0.7]
    found: list[np.ndarray] = []
    while left:
        best = boxes[left[0]]
        found.append(np.clip(best, 0, 1))
        rest = []
        for i in left[1:]:
            b = boxes[i]
            both = max(0.0, min(best[2], b[2]) - max(best[0], b[0])) * max(0.0, min(best[3], b[3]) - max(best[1], b[1]))
            size = lambda q: (q[2] - q[0]) * (q[3] - q[1])  # noqa: E731
            if both < 0.3 * (size(best) + size(b) - both):
                rest.append(i)
        left = rest
    found.sort(key=lambda q: -(q[2] - q[0]) * (q[3] - q[1]))
    high = found[0][3] - found[0][1] if found else 0
    return [[round(float(v), 3) for v in q] for q in found if q[3] - q[1] > max(0.05, high * 0.4)][:4]


def thing(img: Image.Image) -> list[float] | None:
    """[left, top, right, bottom] of what stands on a plain ground, as in a product photo. None if the ground isn't plain."""
    a = np.asarray(img.convert("RGB").resize((90, 90), Image.Resampling.BOX), np.float32)
    left, right = np.median(a[:, :5], axis=1), np.median(a[:, -5:], axis=1)
    if np.mean(np.abs(left - right).max(axis=1) < 14) < 0.9 or max(a[:, :5].std(axis=1).mean(), a[:, -5:].std(axis=1).mean()) > 6 or np.abs(np.diff(left, axis=0)).max(axis=1).mean() > 5:
        return None
    other = np.abs(a - ((left + right) / 2)[:, None]).max(axis=2) > 26
    rows, cols = np.flatnonzero(other.sum(axis=1) >= 2), np.flatnonzero(other.sum(axis=0) >= 2)
    if not len(rows) or not len(cols):
        return None
    box = [cols[0] / 90, rows[0] / 90, (cols[-1] + 1) / 90, (rows[-1] + 1) / 90]
    return [round(float(v), 3) for v in box] if 0.02 < (box[2] - box[0]) * (box[3] - box[1]) < 0.75 else None


def measure(t: float, img: Image.Image) -> dict:
    """{ t, faces, thing: a product on a plain ground, light: ROWS rows of COLS numbers from 0 to 255 }"""
    found = faces(img)
    return {"t": round(t, 2), "faces": found, "thing": None if found else thing(img), "light": np.asarray(img.convert("L").resize((COLS, ROWS), Image.Resampling.BOX)).tolist()}


def settle(rooms: list[dict], shots: list[float]) -> list[dict]:
    """A face that is missed for a moment, because a hand passes or it turns, is still there."""
    for a, now, b in zip(rooms, rooms[1:], rooms[2:]):
        if not now["faces"] and a["faces"] and b["faces"] and b["t"] - a["t"] < 2.5 and not any(a["t"] < s <= b["t"] for s in shots):
            now["faces"] = [*a["faces"], *b["faces"]]
    return rooms


def _say(one: dict) -> str:
    light = float(np.mean(one["light"]))
    tone = "dark" if light < 75 else "bright" if light > 165 else "medium"
    if not one["faces"]:
        if q := one.get("thing"):
            return f"no face; one thing on a plain ground, x {q[0]:.1f}-{q[2]:.1f}, y {q[1]:.2f}-{q[3]:.2f}: keep words off it; {tone}"
        return f"no face; {tone}"
    x0, y0, x1, y1 = (f([q[i] for q in one["faces"]]) for i, f in enumerate((min, min, max, max)))
    room = [name for name, ok in (("above it", y0 > 0.2), ("left of it", x0 > 0.38), ("right of it", x1 < 0.62), ("below it", y1 < 0.62)) if ok]
    return f"{'face' if len(one['faces']) == 1 else 'faces'} x {x0:.1f}-{x1:.1f}, y {y0:.1f}-{y1:.1f}; room {', '.join(room) or 'only behind the person'}; {tone}"


def describe(rooms: list[dict], length: float) -> str:
    """The same for Claude, one line for as long as it stays like that."""
    lines: list[list] = []
    for one in rooms:
        text = _say(one)
        if not lines or lines[-1][1] != text:
            lines.append([one["t"], text])
    if len(lines) > 40:
        lines = lines[::-(-len(lines) // 40)]
    ends = [*(a for a, _ in lines[1:]), length]
    return "MEASURED IN THE PICTURE (x from the left, y from the top, 0 to 1 of the whole picture):\n" + "\n".join(f"{a:.1f}-{b:.1f} s: {text}" for (a, text), b in zip(lines, ends))


class View:
    """The picture as the finished edit shows it: a wide video that is shown upright loses its sides."""

    def __init__(self, seen: dict, focus: float = 0.5):
        self.rooms = seen.get("rooms") or []
        w, h = seen.get("size") or (9, 16)
        self.upright = bool(seen.get("upright", h > w))
        self.part = min(1.0, (h * 9 / 16) / w) if self.upright and w >= h else 1.0
        self.at = min(1 - self.part, max(0.0, focus - self.part / 2))  # as cropRect() in core.js

    def _box(self, q: list[float]) -> list[float]:
        return [(q[0] - self.at) / self.part, q[1], (q[2] - self.at) / self.part, q[3]]

    def near(self, start: float, end: float) -> list[dict]:
        """The pictures of this time, or the closest one."""
        inside = [r for r in self.rooms if start - 0.1 <= r["t"] <= end + 0.1]
        return inside or sorted(self.rooms, key=lambda r: abs(r["t"] - (start + end) / 2))[:1]

    def faces(self, start: float, end: float, zoom: float = 1.0, at=(0.5, 0.5)) -> list[list[float]]:
        """Every place that a face takes in this time."""
        out = []
        for r in self.near(start, end):
            for q in map(self._box, r["faces"]):
                q = [at[i % 2] + (v - at[i % 2]) * zoom for i, v in enumerate(q)]
                if q[2] > 0.02 and q[0] < 0.98:
                    out.append(q)
        return out

    def things(self, start: float, end: float) -> list[list[float]]:
        """Every place that a product on a plain ground takes in this time."""
        return [self._box(r["thing"]) for r in self.near(start, end) if r.get("thing")]

    def light(self, box: list[float], start: float, end: float) -> float | None:
        """How light the picture is there, 0 to 1."""
        found = []
        for r in self.near(start, end):
            a, b = (min(COLS - 1, max(0, int((self.at + x * self.part) * COLS))) for x in (box[0], box[2] - 0.001))
            c, d = (min(ROWS - 1, max(0, int(y * ROWS))) for y in (box[1], box[3] - 0.001))
            found.append(np.asarray(r["light"])[c:d + 1, a:b + 1].mean())
        return float(np.median(found)) / 255 if found else None

    def focus(self) -> float | None:
        """Where a wide video has to be cut so that the face is in the middle, or None if there is nothing to decide."""
        if self.part > 0.99:
            return None
        middle = [(min(q[0] for q in r["faces"]) + max(q[2] for q in r["faces"])) / 2 for r in self.rooms if r["faces"]]
        if len(middle) < max(1, len(self.rooms) * 0.3):
            return None
        return round(min(1.0, max(0.0, float(np.median(middle)))), 3)
