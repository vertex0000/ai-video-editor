"""Command line version.

  python -m ai_video_editor setup     (once: connects Claude Desktop, makes a desktop starter)
  python -m ai_video_editor open      (starts the editor; add a video and Claude edits it)

Without Claude:
  python -m ai_video_editor edit  my_clip.mp4 --style bold --aspect 9:16
  python -m ai_video_editor cut   my_clip.mp4 --min-silence 0.4
  python -m ai_video_editor captions my_clip.mp4 --style clean
  python -m ai_video_editor transcribe my_clip.mp4
"""

from __future__ import annotations

import argparse
import json

from . import pipeline
from .transcribe import transcribe


def open_editor() -> None:
    import time

    from .brain import find_claude
    from .studio import studio

    print(f"The editor is open in your browser: {studio.show()}")
    if not find_claude():
        print("Claude Code isn't installed, so Claude can't edit by itself here. See the README, step 2.")
    print("Keep this window open while you edit. Close it to stop.")
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass


def main() -> None:
    p = argparse.ArgumentParser(prog="ai_video_editor", description="A video editor that lets Claude make the edit.")
    sub = p.add_subparsers(dest="cmd", required=True)

    def common(sp):
        sp.add_argument("video")
        sp.add_argument("-o", "--output")
        sp.add_argument("--transcript", help="use an existing .transcript.json instead of transcribing")
        sp.add_argument("--model", default="small")
        sp.add_argument("--language")

    t = sub.add_parser("transcribe")
    t.add_argument("video")
    t.add_argument("--model", default="small")
    t.add_argument("--language")

    c = sub.add_parser("cut")
    common(c)
    c.add_argument("--method", default="audio", choices=["audio", "words"])
    c.add_argument("--min-silence", type=float, default=0.5)
    c.add_argument("--padding", type=float, default=0.15)
    c.add_argument("--threshold-db", type=float, default=-35.0)

    for name in ("captions", "edit"):
        s = sub.add_parser(name)
        common(s)
        s.add_argument("--style", default="clean")
        s.add_argument("--position", default="bottom", choices=["bottom", "middle", "top"])
        s.add_argument("--aspect", default="original", choices=["original", "9:16", "1:1", "16:9"])
        s.add_argument("--font")
        s.add_argument("--max-words", type=int)
        s.add_argument("--highlight-color")
        if name == "edit":
            s.add_argument("--cut-method", default="words", choices=["audio", "words"])
            s.add_argument("--min-silence", type=float, default=0.5)
            s.add_argument("--padding", type=float, default=0.15)
            s.add_argument("--no-captions", action="store_true")

    sub.add_parser("setup")
    sub.add_parser("open")

    a = p.parse_args()
    if a.cmd == "setup":
        from .setup import connect_claude_desktop, desktop_starter

        print(connect_claude_desktop())
        print(desktop_starter())
        return
    if a.cmd == "open":
        return open_editor()
    if a.cmd == "transcribe":
        res = transcribe(a.video, model_size=a.model, language=a.language)
        res.pop("words")
    elif a.cmd == "cut":
        res = pipeline.cut_silences(
            a.video, a.output, method=a.method, threshold_db=a.threshold_db, min_silence=a.min_silence,
            padding=a.padding, transcript_json=a.transcript, model_size=a.model, language=a.language,
        )
    elif a.cmd == "captions":
        res = pipeline.add_captions(
            a.video, a.output, style=a.style, position=a.position, aspect=a.aspect,
            transcript_json=a.transcript, font=a.font, max_words=a.max_words,
            highlight_color=a.highlight_color, model_size=a.model, language=a.language,
        )
    else:
        res = pipeline.edit_video(
            a.video, a.output, style=a.style, position=a.position, aspect=a.aspect,
            cut_method=a.cut_method, min_silence=a.min_silence, padding=a.padding,
            captions=not a.no_captions, transcript_json=a.transcript, model_size=a.model,
            language=a.language, font=a.font, max_words=a.max_words, highlight_color=a.highlight_color,
        )
    print(json.dumps(res, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
