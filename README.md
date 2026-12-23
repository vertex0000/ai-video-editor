# AI Video Editor (Claude + MCP)

Your own video editing tool that Claude can use on your computer.
Give Claude a raw clip, and it will:

1. **Transcribe** it (every word gets a timestamp) — free, runs on your PC with Whisper
2. **Cut pauses / dead air** — FFmpeg
3. **Add word-by-word captions** (active word highlighted) — burned into the video, plus `.srt` / `.ass` files
4. **Reframe** to 9:16 for Reels / Shorts if you want

Everything runs locally. No paid API, no upload.

> Version 0.1 — pause cutting + captions. Motion graphics, text-behind-head, SFX and music come later.

---

## 0. Browser version (no install)

Open **https://vertex0000.github.io/ai-video-editor/** on any phone or computer and add a video. It opens in an editor with a library, a preview and a timeline (Captions, Graphics and Video tracks).
Everything happens inside your browser; the video is never uploaded.

- **Motion** adds animated full-screen scenes: bold text, AI search bar, big number, floating icons (with your own logo), bar and line charts, price card, checklist, phone chat, connected nodes, app screen (with your own screenshot), in neon green, purple, blue or light.
- **Auto edit** makes captions, cuts pauses, and adds transitions, motion scenes, big words and icon cards. Numbers and lines on screen come only from what is said. It goes by your words, loudness, pauses, scene changes and whether a person is in the picture. It does not understand what the picture shows. One undo takes it all back.
- 14 caption styles. Colours, font, size, height, glow, capitals and zoom can be changed for each.
- 7 transitions (Zoom, Whip, Flash, Fade, Slide, Circle, Glitch) for all cuts or just one, with length, colour and sound settings.
- Caption style **Stack** shows one big coloured word with the small words around it, in front of the speaker or behind their head. **Duo** is two slanted lines, white then coloured.
- Caption styles **Punch** and **Soft** also zoom in on every other phrase and add a whoosh on cuts.
- **Big word behind you** puts one large word per phrase behind the speaker's head. You can change its text, colour, size and place.
- On the timeline: tap a caption to fix its text, drag a clip's edges to trim, split, delete, reorder, undo.
- Keys: Space play, S split, Delete remove, Ctrl+Z undo, Ctrl+Y redo.
- First run downloads the speech AI once (40–250 MB, then cached).
- The final video is recorded in real time, so keep the tab open and the screen on.
- Chrome 126+ and Safari save MP4; older browsers save WebM.
- Icons are from Lucide (ISC License).
- Finding the person uses MediaPipe (Apache 2.0), downloaded once (about 14 MB).
- The browser version can't be controlled by Claude. For that, use the desktop version below.

Code: `docs/` (served by GitHub Pages from the `main` branch, `/docs` folder).

## 1. One-time setup (desktop version, works with Claude)

### Step 1 — Install Python (3.10 or newer)

- **Windows:** download from <https://www.python.org/downloads/>. In the installer, **tick "Add python.exe to PATH"**, then Install.
- **Mac:** download the macOS installer from the same page and install it.

Check it worked (open Command Prompt on Windows / Terminal on Mac):

```
python --version
```

(On Mac use `python3` instead of `python` everywhere in this guide.)

### Step 2 — Install FFmpeg

- **Windows:** open Command Prompt and run:
  ```
  winget install Gyan.FFmpeg
  ```
  Close and reopen Command Prompt afterwards.
- **Mac:** install Homebrew from <https://brew.sh> if you don't have it, then:
  ```
  brew install ffmpeg
  ```

Check: `ffmpeg -version` should print a version.

### Step 3 — Install this tool

1. On this GitHub page click **Code → Download ZIP**, and unzip it (for example to `Documents\ai-video-editor`).
2. Open a terminal **inside that folder**
   (Windows: open the folder, click the address bar, type `cmd`, press Enter. Mac: right-click the folder → *New Terminal at Folder*).
3. Run:
   ```
   python -m pip install .
   ```

### Step 4 — Quick test without Claude

```
python -m ai_video_editor edit "C:\Users\you\Videos\clip.mp4" --style bold --aspect 9:16
```

The first run downloads the Whisper speech model once (the `small` model is about 500 MB).
The result is saved next to your clip as `clip_edited.mp4`.

---

## 2. Connect it to Claude

### Claude Desktop

1. Open Claude Desktop → **Settings → Developer → Edit Config**.
   This opens `claude_desktop_config.json`
   (Windows: `%APPDATA%\Claude\claude_desktop_config.json`, Mac: `~/Library/Application Support/Claude/claude_desktop_config.json`).
2. Paste this (if the file already has `"mcpServers"`, just add the `"ai-video-editor"` part inside it):

**Windows**
```json
{
  "mcpServers": {
    "ai-video-editor": {
      "command": "python",
      "args": ["-m", "ai_video_editor.server"]
    }
  }
}
```

**Mac**
```json
{
  "mcpServers": {
    "ai-video-editor": {
      "command": "python3",
      "args": ["-m", "ai_video_editor.server"]
    }
  }
}
```

3. Save, then **fully quit and reopen Claude Desktop**. You should see the video editor tools in the tools menu.

If Claude says it can't start the server, put the full path of Python in `"command"`.
Find it with `where python` (Windows) or `which python3` (Mac). On Windows write backslashes twice, like
`"C:\\Users\\you\\AppData\\Local\\Programs\\Python\\Python313\\python.exe"`.

### Claude Code

```
claude mcp add ai-video-editor -- python -m ai_video_editor.server
```

---

## 3. What to say to Claude

- "Edit `C:\Users\you\Videos\reel1.mp4`: cut the pauses, add bold captions, make it 9:16."
- "Cut silences in `D:\shoot\chair-demo.mov` but keep it relaxed, only pauses longer than 0.8 seconds."
- "Transcribe `clip.mp4` and show me the text."
- "Add clean captions in the middle of the screen, highlight colour #FF3366."
- "Which caption styles do you have?"
- "Edit this Hindi video, language hi."

Tip: copy the file path with **Shift + right-click → Copy as path** (Windows) or **Option + right-click → Copy as Pathname** (Mac).

---

## 4. Tools inside

| Tool | What it does |
|---|---|
| `edit_video` | Full edit in one go: transcript → cut pauses → captions → `_edited.mp4` |
| `cut_silences` | Only removes pauses. `method="audio"` (fast) or `"words"` (uses the transcript, ignores background noise) |
| `add_captions` | Only adds word-by-word captions. Also saves `.srt` (for Premiere / Resolve / CapCut) and `.ass` |
| `transcribe` | Speech → text with word timings, saved as `.transcript.json` |
| `list_caption_styles` | Shows the caption looks |
| `get_video_info` | Duration, size, fps |

### Caption styles

| Style | Look |
|---|---|
| `punch` | Big UPPERCASE words, zoom punch-ins, whoosh on cuts |
| `bigword` | One giant word per phrase behind the captions, whoosh on cuts |
| `clean` (default) | White text, black outline, active word yellow with a small pop |
| `bold` | Big UPPERCASE, 2 words at a time, active word green — Reels look |
| `minimal` | One word at a time, white |
| `boxed` | White text on a dark box, active word yellow — good on busy footage |

### Useful settings

| Setting | Meaning |
|---|---|
| `min_silence` | Only cut pauses longer than this (seconds). `0.3` = tight/jumpy, `0.8` = relaxed. Default `0.5` |
| `padding` | Breathing room kept around speech. Default `0.15` s |
| `aspect` | `original`, `9:16`, `1:1`, `16:9` (centre crop) |
| `position` | `bottom`, `middle`, `top` |
| `font` | Any font installed on your computer, e.g. `"Montserrat ExtraBold"` |
| `max_words` | Words per caption line |
| `model_size` | `tiny`, `base`, `small` (default), `medium`, `large-v3`. Bigger = more accurate, slower |
| `language` | `en`, `hi`, … Empty = auto-detect. For Hinglish in Roman letters try `en`; `hi` gives Devanagari |

---

## 5. Command line (without Claude)

```
python -m ai_video_editor edit clip.mp4 --style clean --aspect 9:16
python -m ai_video_editor cut clip.mp4 --min-silence 0.4
python -m ai_video_editor captions clip.mp4 --style boxed --position middle
python -m ai_video_editor transcribe clip.mp4 --language hi
```

---

## Roadmap

- Motion graphics / animated titles (Remotion or After Effects)
- Text behind the speaker's head (background removal model)
- Sound effects + music from a royalty-free library
- More caption looks as "style files"
- Zoom-ins on key words, B-roll suggestions

## Troubleshooting

- **"ffmpeg was not found"** → redo Step 2 and reopen the terminal / Claude.
- **Captions use a different font** → that font isn't installed; pass `font` with one you have.
- **Slow transcription** → use `model_size="base"` or `"tiny"`. A computer with an NVIDIA GPU is much faster.
- **Words cut too tightly** → raise `padding` to `0.25` or `min_silence` to `0.7`.
