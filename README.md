# AI Video Editor

Give it a video and Claude edits it. Claude hears what is said and looks at the picture, then adds captions, cuts, transitions, motion scenes, and icons for the words that call for one. Everything it adds stays editable.

There are two ways to use it:

| | Desktop version | Web page |
|---|---|---|
| Open | "AI Video Editor" on your desktop, or ask in the Claude app | **https://vertex0000.github.io/ai-video-editor/** |
| Claude makes the edit | Yes | No, you edit by hand |
| Setup | Once, below | None |

**What leaves your computer:** the desktop version sends still pictures from the video (up to 40, small) and the words said in it to Claude, through your own Claude account. This counts towards your plan. The video file stays on your computer. There is no API key and no other paid service. If you choose Google Gemini or connect another AI program (section 2), the pictures and words go to that company instead. The web page sends nothing.

---

## 1. Set it up once

### Windows

1. Download **AI-Video-Editor-Setup.exe** from [Releases](https://github.com/vertex0000/ai-video-editor/releases) and open it. Windows may say "Windows protected your PC", because the file has no paid signature: choose *More info → Run anyway*.
2. **AI Video Editor** opens, and is on your desktop from now on. Press **Connect Claude** and sign in when the browser asks. If Claude Code is missing, it is installed first.

Nothing else is needed: no Python, no terminal. The app is made from `windows/`, on GitHub (`.github/workflows/windows-app.yml`). If something goes wrong, the log is `%LOCALAPPDATA%\AI Video Editor data\log.txt`.

The Claude app (second way below) needs the older setup: **Code → Download ZIP**, unzip, double-click **setup-windows.bat**.

### Mac

Install [Python](https://www.python.org/downloads/) 3.10 or newer and [Claude Code](https://code.claude.com/docs/en/setup). Then open a terminal in the unzipped folder and run:

```
python3 -m venv ~/.ai-video-editor
~/.ai-video-editor/bin/python -m pip install .
~/.ai-video-editor/bin/python -m ai_video_editor setup
```

Claude Code needs a Pro plan or higher. Without it, the Claude app can still make the edits (second way below).

## 2. Edit a video

**In the editor:** open **AI Video Editor**, add a video, and write in the chat what you want, for example "Pause kaat do aur Hinglish captions lagao". Hindi, Hinglish and English all work, and with the microphone button you can say it instead. *Edit it the way you think is best* leaves the choice to Claude. When the work is done, the chat says what was changed; go on from there, or change anything by hand.

**The chat:** *New* starts another one, *Chats* opens or deletes earlier ones. Each chat keeps its video and its edit on your computer. You can also just ask something: a question doesn't change the edit. Ask for a caption style, text animation, scene, transition or colour look that doesn't exist yet, and Claude makes it; it stays in Effects & Presets.

**A video with music:** Claude gets the beats of the song and can put cuts and effects on them. If nobody speaks in it, switch off *Somebody speaks in the video* in the settings (the gear in the chat); then the speech AI isn't needed at all.

**The project folder:** every new video gets a folder of its own in your Videos folder: `AI Video Editor > Claude Edit > name of the video`, with `Raw` (the video), `Ref`, `B-Roll` and `Export`. Clips and photos you put into `B-Roll` come into the editor by themselves when you go back to it. A video in `Ref` is taken as the style for a new edit, pictures in it as the look. Finished videos are saved to `Export`. *Open project folder* opens it. Deleting a chat leaves the folder alone.

**Skills:** a skill is your own guide on how a video should be made. Write one under *Skills* in the chat or add a `SKILL.md` or text file, with up to 4 reference pictures. Claude takes the one that fits your words and the video, in the same request, and says which one it followed; name or choose another if you like. A skill is text and pictures only, nothing in it is run. One is included: *Shot ideas*, written for this editor after the shot cards of [Video-Shotcraft](https://github.com/Vincentwei1021/video-shotcraft) (Apache License 2.0).

**Noise:** *Take the noise out* in the Project panel removes a fan, traffic or hiss from the whole sound, on your computer and without Claude. It takes music out too, so leave it off for songs. Claude switches it on by itself when the noise is clearly heard, or when you ask. The AI is [DeepFilterNet3](https://github.com/Rikorose/DeepFilterNet) (MIT or Apache 2.0).

**The team:** in the editor a small team of Claude agents makes the edit. A director watches the video and plans every shot; then separate agents do the cuts, captions, motion, pictures (b-roll) and sounds, and a reviewer checks the whole. The chat shows what each one did. This asks Claude 7 times or a few more, so it uses more of your plan; switch off *Work as a team of agents* in the Claude panel to let one Claude do everything. Later changes in the chat are always made by one Claude, and so are edits from the Claude app.

**The live screen:** while Claude works, a screen shows each agent with its own cursor, a log, what it is writing, and the timeline filling up. All of it is their real work: a cursor goes to what its agent has just written and stands still while the agent thinks. *Hide* brings back the editor while they go on; *Stop* ends the work at once. It asks Claude nothing extra.

**Like a video you liked:** open *Make it like a video you liked* in the chat and choose that video's file or a screen recording of it. The computer measures its cuts, beat, kinds of transitions and colours for free; Claude sees pictures of it in the same single request that makes your edit. The chat says what was taken over and what this editor can't do. A link works only if it leads straight to a video file: Instagram, YouTube, Pinterest, TikTok and similar sites don't let apps read their videos. Footage, music and words of the other video are never copied.

**Photos:** you don't need any. If you want your own in the edit, add them in the settings before you ask for the edit. Small copies go to Claude, and the photos can appear under 3D titles. People are cut out by themselves. For things and animals use a PNG with a see-through background; any other photo is shown whole. For the bright pink and teal look, tell Claude "GTA style: 3D titles, pill captions, teal and pink".

**Another AI, for free:** press *Settings* in the chat. Under *Who makes the edit?* choose **Google Gemini**, press *Get a free key from Google* and paste the key. It is kept only on your computer (`gemini-key.txt` in `%LOCALAPPDATA%\AI Video Editor data`). Google limits the free use per day and may use what it gets to improve its products. One Gemini makes the whole edit, without the team. Don't turn on billing for the key, or Google can charge you.

**From Antigravity, Cursor or VS Code (Copilot):** connect the program once in the same panel, open it again, add your video in the editor, and write in that program's chat "Edit the video that is open in AI Video Editor". It uses its own account and its own free limit. Any other AI program that can start a local MCP server works too: the command is the editor's `python.exe` with `-m ai_video_editor.server`.

**In the Claude app:** say "Edit `C:\Users\you\Videos\reel1.mp4`". The finished edit opens in the editor.

The first video takes longer, because the speech AI downloads once (about 500 MB; the 1.6 GB one that hears Hindi best only if you choose it under Quality). Press **Export** to save the video. It records in real time, so a one-minute video takes about a minute.

How it works: the tool writes down the words with their times (Whisper, on your computer), measures loudness, finds new shots, and puts still pictures on sheets. Claude reads all of that and writes an edit plan. The tool checks the plan before opening it: for example, a number that nobody said is sent back to Claude.

**In After Effects:** a panel for After Effects 2024 to 2027 uses the same looks. See [after-effects/README.md](after-effects/README.md).

### In the editor

- **Panels, as in After Effects (on a computer):** drag a panel by its name to dock it next to another one, into its tabs, or at the edge of the window; hold Ctrl to make it a window of its own. The × closes it, **Window** opens it again. Drag the lines between panels to resize them; the ` key makes the panel under the mouse as large as the window. The workspace names are at the top right: click the active one to reset it, save it, or save a new one. The layout is kept in this browser.
- **Effects & Presets:** every text animation, motion scene, caption style, transition, colour look, icon and sound in one panel, with folders and a search.
- **Effect Controls:** select anything to see what is applied to it. Each effect can be changed, switched off with *fx*, reset, or removed with the ×. With nothing selected it shows the effects of the whole video: caption style, zoom and colour.
- **Captions:** 15 styles. Colours, font, size, height, glow, capitals and zoom can be changed for each.
- **Colour:** a page of its own, laid out like the Color page of DaVinci Resolve: looks and stills, the video, a node graph, the clips, the tools and scopes.
  - **Nodes:** serial, parallel, layer (with blend modes), outside, key mixer and splitter. Pull lines between the green points for the picture and the blue ones for a mask. Alt+S, Alt+P, Alt+L and Alt+O add nodes, Ctrl+D switches one off, Alt+D the whole grade.
  - **Colour tools:** wheels, bars, log wheels, zones, curves, hue curves, colour slice, warper, RGB mixer, LUTs (`.cube`, open and save), log video from Sony, Canon, Panasonic, ARRI, DJI and HLG, automatic colour, matching to a picture or clip.
  - **Masks:** circle, box, gradient and pen shapes that add to or cut out of each other, a tracker that follows place, size and turn, a qualifier for a range of colours, the person, and masks of other nodes.
  - **Effects on a node:** 37 of them, such as blurs, glow, light rays, smooth skin, film look, grain and lens distortion.
  - Not possible here: camera RAW, HDR output, an AI mask for anything but a person, 3D tracking, grades that change over time, and Resolve's own plug-ins.
- **Sounds:** water drop, bell, pop, click, ding, money and more, all made by the editor itself, plus your own sound files. They sit on their own track on the timeline.
- **Make a look from a picture:** copy the prompt (first line of the folder in Effects & Presets; on a phone, in the Captions, Motion, Colour or Cuts tab), send it to Claude with your picture, and paste the answer. It becomes a caption style, a motion template or a transition that is saved in your browser. The code is only settings (JSON); the editor never runs it.
- **Template library:** the captions, motion scenes and transitions come from a public Supabase table, so every browser shows the same ones. Without a connection the editor uses the copy from last time, or its own looks. `library/templates.sql` makes the table and says what goes in it. The built-in ones can only be changed from the Supabase dashboard. Your own looks go in with **Save to library** in the editor, after signing in; `library/owner.sql` makes one login the owner, and nobody else can add anything.
- **Motion:** 21 animated full-screen scenes, each with its own look: 3D title with your photo in front, day tiles, ticket, bold lines, marker, old to new, running bands, quote, big number, ring, chart, price card, steps, checklist, side by side, connected boxes, AI search, notifications, phone chat, floating icons with your own logo, app screen with your own screenshot. Main colour, background and backdrop can be changed in every scene.
- **Graphics:** one giant word behind the speaker's head, and icon cards (209 icons).
- **Cuts:** 7 transitions (Zoom, Whip, Flash, Fade, Slide, Circle, Glitch) with length, colour and sound; pause cutting.
- **Moving things:** drag any caption, word, icon or motion scene on the video, with the mouse or a finger. Captions move together, or one alone with "Move only this caption".
- **Timeline (on a computer):** one row for each layer, as in After Effects, with a switch to hide, mute or lock it. Drag a name up or down to bring the layer in front or behind. Unfold a layer to drag its position and scale. Select several with Ctrl and a click, Shift and a click on a name, or a box drawn on an empty place, then move, copy, duplicate, split or delete them together. The clips of the main video always play one after the other.
- **Inside a motion graphic (on a computer):** double-click it to open it in a timeline tab of its own. Looks made by AI have a layer for every part, to move, time, recolour or hide; the built-in ones have a layer for each text. The speed is in Effect Controls.
- **Menu bar, tools and settings:** File, Edit and the rest at the top, a Selection, Hand, Zoom, Cut and Type tool below, and all settings in Edit > Preferences. Every panel opens from the Window menu.
- **Agents:** switch each agent of the team on or off in its panel or in the Preferences. The director always works, because the others follow its plan.
- **Timeline (on a phone):** tap a caption to fix its text, drag edges to trim, split, delete, undo.
- **Keys:** Space play, S split, Delete remove, Ctrl+Z undo, Ctrl+Y redo. All of them are under Help > Keyboard Shortcuts.
- When Claude changes an edit, what you changed or deleted by hand stays that way, unless you ask for that same thing to change.
- Chrome 126+ and Safari save MP4; older browsers save WebM.
- Icons are from Lucide (ISC License). Finding the person uses MediaPipe (Apache 2.0), downloaded once (about 14 MB).

---

## 3. Plain MP4 without the editor

The Claude app can also cut pauses and burn in simple captions directly. This needs FFmpeg (`winget install Gyan.FFmpeg` on Windows, `brew install ffmpeg` on Mac).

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
| `watch_video` | Shows Claude the words, times and pictures of a video; without a file, of the one that is open in the editor |
| `open_edit` | Checks Claude's edit plan and opens it in the editor |
| `edit_video` | Direct edit in one go: transcript → cut pauses → captions → `_edited.mp4` |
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
| `language` | `en`, `hi`, … Empty = auto-detect. Hindi is written in Hinglish: `aaj hum baat karenge` |

---

## 5. Command line (without Claude)

```
python -m ai_video_editor edit clip.mp4 --style clean --aspect 9:16
python -m ai_video_editor cut clip.mp4 --min-silence 0.4
python -m ai_video_editor captions clip.mp4 --style boxed --position middle
python -m ai_video_editor transcribe clip.mp4 --language hi
```

---

## Troubleshooting

- **"Claude couldn't answer"** in the editor → open a terminal, run `claude`, sign in, and try again. The message also says if your plan's limit is reached.
- **Words are misheard** → choose the language, and a better speech AI, in Captions before adding the video.
- **"ffmpeg was not found"** → install it (section 3) and reopen the terminal / Claude.
- **Captions use a different font** → that font isn't installed; pass `font` with one you have.
- **Slow transcription** → use `model_size="base"` or `"tiny"`. A computer with an NVIDIA GPU is much faster.
- **Words cut too tightly** → raise `padding` to `0.25` or `min_silence` to `0.7`.
