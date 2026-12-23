"""Word-by-word captions: builds an .ass subtitle file and burns it into the video with FFmpeg."""

from __future__ import annotations

import os
import re
import shutil
import tempfile

from .ffmpeg_utils import AUDIO_ENCODE, VIDEO_ENCODE, ffmpeg_bin, probe, run


def _ass_color(hex_rgb: str, alpha: int = 0) -> str:
    """'#FFDD00' -> ASS '&H0000DDFF' (ASS uses alpha + BGR)."""
    h = hex_rgb.lstrip("#")
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha:02X}{b}{g}{r}".upper()


# Each style: font, size (as a fraction of the video's shorter side), colours, words per line, effects.
STYLES: dict[str, dict] = {
    "punch": {
        "description": "Big bold UPPERCASE words, zoom punch-ins on every other phrase, whoosh on cuts.",
        "font": "Arial Black", "bold": True, "size": 0.09, "color": "#FFFFFF", "highlight": "#FFD21F",
        "outline": "#000000", "outline_w": 0.009, "shadow": 0.004, "box": False,
        "max_words": 2, "uppercase": True, "pop": 122, "zoom": 1.14, "whoosh": True, "big_word": False,
    },
    "bigword": {
        "description": "One giant word per phrase in the background, clean captions, whoosh on cuts. "
                       "(The desktop version puts the word over the video; the browser version cuts you out in front of it.)",
        "font": "Arial", "bold": True, "size": 0.065, "color": "#FFFFFF", "highlight": "#FF4D6D",
        "outline": "#000000", "outline_w": 0.005, "shadow": 0.003, "box": False,
        "max_words": 3, "uppercase": False, "pop": 110, "zoom": 1.06, "whoosh": True, "big_word": True,
    },
    "clean": {
        "description": "White text, black outline, current word turns yellow and pops. Good default.",
        "font": "Arial", "bold": True, "size": 0.07, "color": "#FFFFFF", "highlight": "#FFE600",
        "outline": "#000000", "outline_w": 0.006, "shadow": 0.003, "box": False,
        "max_words": 3, "uppercase": False, "pop": 112,
    },
    "bold": {
        "description": "Big UPPERCASE punchy captions, current word in green. Reels / shorts look.",
        "font": "Arial Black", "bold": True, "size": 0.085, "color": "#FFFFFF", "highlight": "#3CFF5A",
        "outline": "#000000", "outline_w": 0.008, "shadow": 0.004, "box": False,
        "max_words": 2, "uppercase": True, "pop": 120,
    },
    "minimal": {
        "description": "One word at a time, white with a soft shadow, no colour change.",
        "font": "Arial", "bold": True, "size": 0.075, "color": "#FFFFFF", "highlight": None,
        "outline": "#000000", "outline_w": 0.003, "shadow": 0.004, "box": False,
        "max_words": 1, "uppercase": False, "pop": 100,
    },
    "boxed": {
        "description": "White text on a dark box behind the line, current word in yellow. Readable on busy footage.",
        "font": "Arial", "bold": True, "size": 0.06, "color": "#FFFFFF", "highlight": "#FFE600",
        "outline": "#000000", "outline_w": 0.012, "shadow": 0.0, "box": True,
        "max_words": 4, "uppercase": False, "pop": 100,
    },
}


def list_styles() -> dict[str, str]:
    return {name: s["description"] for name, s in STYLES.items()}


def _fmt_time(t: float) -> str:
    t = max(0.0, t)
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def _escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "(").replace("}", ")")


def chunk_words(words: list[dict], max_words: int, max_gap: float = 0.6) -> list[list[dict]]:
    """Group words into short caption lines. Break on max_words, sentence punctuation or long gaps."""
    chunks: list[list[dict]] = []
    cur: list[dict] = []
    for w in words:
        if cur and (len(cur) >= max_words or w["start"] - cur[-1]["end"] > max_gap):
            chunks.append(cur)
            cur = []
        cur.append(w)
        if w["word"].rstrip()[-1:] in ".?!।":
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)
    return chunks


def build_ass(
    words: list[dict],
    width: int,
    height: int,
    style: str = "clean",
    position: str = "bottom",
    font: str | None = None,
    max_words: int | None = None,
    highlight_color: str | None = None,
) -> str:
    """Return the text of an .ass subtitle file with word-by-word highlighted captions."""
    if style not in STYLES:
        raise ValueError(f"Unknown style '{style}'. Choose one of: {', '.join(STYLES)}")
    st = dict(STYLES[style])
    if font:
        st["font"] = font
    if max_words:
        st["max_words"] = max_words
    if highlight_color:
        st["highlight"] = highlight_color

    short_side = min(width, height)
    vertical = height > width
    size = round(short_side * st["size"])
    outline = max(1, round(short_side * st["outline_w"]))
    shadow = round(short_side * st["shadow"])
    alignment = {"bottom": 2, "middle": 5, "top": 8}.get(position, 2)
    if position == "bottom":
        margin_v = round(height * (0.22 if vertical else 0.08))  # stay above phone UI on reels
    elif position == "top":
        margin_v = round(height * (0.12 if vertical else 0.06))
    else:
        margin_v = 0
    margin_h = round(width * 0.06)
    border_style = 3 if st["box"] else 1
    outline_col = _ass_color(st["outline"], 0x60 if st["box"] else 0)

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{st['font']},{size},{_ass_color(st['color'])},{_ass_color(st['color'])},{outline_col},&H80000000,{-1 if st['bold'] else 0},0,0,0,100,100,0,0,{border_style},{outline},{shadow},{alignment},{margin_h},{margin_h},{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []
    chunks = chunk_words(words, st["max_words"])
    for ci, chunk in enumerate(chunks):
        next_chunk_start = chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else None
        if st.get("big_word"):
            key = max((re.sub(r"[^\w']", "", w["word"]) for w in chunk), key=len).upper()
            if key:
                b_end = min(chunk[-1]["end"] + 0.25, next_chunk_start) if next_chunk_start else chunk[-1]["end"] + 0.25
                b_size = round(min(short_side * 0.34, width * 0.9 / (0.78 * max(len(key), 1))))
                tags = (f"\\an5\\pos({width // 2},{round(height * (0.38 if vertical else 0.42))})"
                        f"\\fnArial Black\\fs{b_size}\\bord0\\shad0\\c{_ass_color(st['highlight'])}"
                        f"\\alpha&H14&\\fscx125\\fscy125\\t(0,180,\\fscx100\\fscy100)\\fad(90,0)")
                events.append(f"Dialogue: 0,{_fmt_time(chunk[0]['start'])},{_fmt_time(max(b_end, chunk[0]['start'] + 0.1))},Cap,,0,0,0,,{{{tags}}}{_escape(key)}")
        tokens = [_escape(w["word"].upper() if st["uppercase"] else w["word"]) for w in chunk]
        for wi, w in enumerate(chunk):
            start = w["start"]
            if wi + 1 < len(chunk):
                end = chunk[wi + 1]["start"]
            else:
                end = w["end"] + 0.25  # hold the last word a moment
                if next_chunk_start is not None:
                    end = min(end, next_chunk_start)
            end = max(end, start + 0.05)
            parts = []
            for ti, tok in enumerate(tokens):
                if ti == wi and (st["highlight"] or st["pop"] != 100):
                    tags = ""
                    if st["highlight"]:
                        tags += f"\\c{_ass_color(st['highlight'])}"
                    if st["pop"] != 100:
                        tags += f"\\fscx{st['pop']}\\fscy{st['pop']}"
                    parts.append(f"{{{tags}}}{tok}{{\\r}}")
                else:
                    parts.append(tok)
            events.append(f"Dialogue: 1,{_fmt_time(start)},{_fmt_time(end)},Cap,,0,0,0,,{' '.join(parts)}")
    return header + "\n".join(events) + "\n"


def reframe_filter(info: dict, aspect: str) -> str | None:
    """Centre-crop + scale filter for 9:16 (vertical), 1:1 or 16:9 output. None = keep as is."""
    targets = {"9:16": (1080, 1920), "1:1": (1080, 1080), "16:9": (1920, 1080)}
    if aspect in (None, "", "original") or aspect not in targets:
        return None
    tw, th = targets[aspect]
    return (
        f"crop='min(iw,ih*{tw}/{th})':'min(ih,iw*{th}/{tw})',"
        f"scale={tw}:{th}:flags=lanczos,setsar=1"
    )


def burn_captions(
    video_path: str,
    words: list[dict],
    out_path: str,
    style: str = "clean",
    position: str = "bottom",
    font: str | None = None,
    max_words: int | None = None,
    highlight_color: str | None = None,
    aspect: str = "original",
    keep_ass: bool = True,
    cut_times: list[float] | None = None,
) -> dict:
    """Burn word-by-word captions into the video. Optionally reframe to 9:16 / 1:1 / 16:9 first."""
    info = probe(video_path)
    if not info["has_video"]:
        raise ValueError("This file has no video stream to put captions on.")
    rf = reframe_filter(info, aspect)
    if rf:
        targets = {"9:16": (1080, 1920), "1:1": (1080, 1080), "16:9": (1920, 1080)}
        width, height = targets[aspect]
    else:
        width, height = info["width"], info["height"]

    ass_text = build_ass(words, width, height, style, position, font, max_words, highlight_color)

    # libass + Windows drive letters ("C:\...") break the filter syntax, so we run ffmpeg
    # inside a temp folder and refer to the subtitle file by a plain name.
    workdir = tempfile.mkdtemp(prefix="captions_")
    try:
        with open(os.path.join(workdir, "captions.ass"), "w", encoding="utf-8") as f:
            f.write(ass_text)
        st = STYLES[style]
        vchain = [rf] if rf else []
        if st.get("zoom") and words:
            z = st["zoom"]
            spans = [(c[0]["start"], c[-1]["end"] + 0.25) for i, c in enumerate(chunk_words(words, max_words or st["max_words"])) if i % 2 == 1]
            if spans:
                cond = "+".join(f"between(t,{s:.3f},{e:.3f})" for s, e in spans[:400])
                vchain.append(f"scale=w='trunc(iw*(1+{z - 1:.3f}*gt({cond},0))/2)*2':h=-2:eval=frame")
                vchain.append(f"crop={width}:{height}:(iw-{width})/2:(ih-{height})/2")
        vchain.append("ass=captions.ass")
        cmd = [ffmpeg_bin(), "-hide_banner", "-y", "-i", os.path.abspath(video_path)]
        times = [t for t in (cut_times or []) if t > 0.05] if st.get("whoosh") and info["has_audio"] else []
        if times:
            cmd += ["-f", "lavfi", "-i", "anoisesrc=d=0.35:c=pink:a=0.6,bandpass=f=1600:width_type=h:w=1800,"
                    "afade=t=in:d=0.08,afade=t=out:st=0.1:d=0.25,volume=0.5"]
            fc = f"[0:v]{','.join(vchain)}[v];[1:a]asplit={len(times)}" + "".join(f"[w{i}]" for i in range(len(times))) + ";"
            fc += "".join(f"[w{i}]adelay={int(t * 1000)}|{int(t * 1000)}[d{i}];" for i, t in enumerate(times))
            fc += "[0:a]" + "".join(f"[d{i}]" for i in range(len(times))) + f"amix=inputs={len(times) + 1}:normalize=0:duration=first[a]"
            with open(os.path.join(workdir, "graph.txt"), "w", encoding="utf-8") as f:
                f.write(fc)
            from .ffmpeg_utils import ffmpeg_major_version
            cmd += (["-/filter_complex", "graph.txt"] if ffmpeg_major_version() >= 7 else ["-filter_complex_script", "graph.txt"])
            cmd += ["-map", "[v]", "-map", "[a]", *VIDEO_ENCODE, *AUDIO_ENCODE]
        else:
            cmd += ["-vf", ",".join(vchain), *VIDEO_ENCODE]
            cmd += [*AUDIO_ENCODE] if info["has_audio"] else ["-an"]
        cmd += ["-movflags", "+faststart", os.path.abspath(out_path)]
        run(cmd, cwd=workdir)
    finally:
        shutil.rmtree(workdir, ignore_errors=True)

    ass_path = None
    if keep_ass:  # handy to re-use in Premiere / Resolve or to tweak by hand
        ass_path = os.path.splitext(out_path)[0] + ".ass"
        with open(ass_path, "w", encoding="utf-8") as f:
            f.write(ass_text)
    return {"output": out_path, "ass_file": ass_path, "caption_lines": ass_text.count("Dialogue:")}


def build_srt(words: list[dict], max_words: int = 4) -> str:
    """Plain .srt captions (one line per group of words) for importing into Premiere / Resolve / CapCut."""
    def fmt(t: float) -> str:
        t = max(0.0, t)
        ms = int(round(t * 1000))
        h, ms = divmod(ms, 3_600_000)
        m, ms = divmod(ms, 60_000)
        s, ms = divmod(ms, 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

    blocks = []
    for i, chunk in enumerate(chunk_words(words, max_words), start=1):
        text = " ".join(w["word"] for w in chunk)
        blocks.append(f"{i}\n{fmt(chunk[0]['start'])} --> {fmt(chunk[-1]['end'])}\n{text}\n")
    return "\n".join(blocks)
