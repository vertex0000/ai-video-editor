# AI Video Editor in After Effects

A panel for After Effects 2024 (24), 2025 (25), 2026 (26) and 2027 (27) on Windows. It shows the editor's motion scenes, captions and transitions, and builds them as normal layers with keyframes.

## Install (once)

1. Download [the ZIP file](https://vertex0000.github.io/ai-video-editor/ai-video-editor-ae.zip) (or press *Download After Effects plugin* in the editor) and unzip all of it.
2. Close After Effects and double-click **install-windows.bat**.
3. Start After Effects and open **Window > Extensions > AI Video Editor**.

The installer copies the folder `panel` to `%APPDATA%\Adobe\CEP\extensions\com.vertex.aivideoeditor` and sets `PlayerDebugMode` to 1 under `HKEY_CURRENT_USER\Software\Adobe\CSXS.11` to `CSXS.15`. That setting lets Adobe programs open panels that are not from the Adobe store, not only this one. To remove everything, delete that folder and set `PlayerDebugMode` back to 0.

The panel is also signed, for programs that ignore the setting. Changing a file in the installed folder breaks the signature.

If the panel is not in the menu, the reason is in the file `CEP12-AEFT.log` (or `CEP11-AEFT.log`) in the folder `%TEMP%`.

The fonts of the looks are in the folder `fonts` and are installed for the current user (`%LOCALAPPDATA%\Microsoft\Windows\Fonts`). They are free to use and share; the licenses are next to them. If the panel still names a missing font, restart the computer, or select the files in `fonts`, right-click and choose *Install for all users*.

## Edit with Claude

The section **Claude** writes a whole edit into After Effects. It needs the Windows app (0.7 or newer), open and connected to Claude.

1. Open a comp with your video, and with pictures if you want them used. Or have no video and only write what you want.
2. Write your wish and press *Make the edit*. Claude makes a new comp; yours stays as it is.
3. Write what should be different and press *Change the last edit*. That makes another new comp.

*Add a reel* takes a video file as a reference. Its pace, beat and colours are measured on the computer; Claude looks at it once, writes notes, and designs something of its own at that level. The reel stays in the list.

One edit is one request to Claude, two if its answer needs a correction. The live view shows real work only: what Claude has just planned and what After Effects is building. After Effects makes one change at a time, and the agents' cursors move on the panel's timeline, not on After Effects' own.

How it works: `src/ai_video_editor/ae.py` asks Claude for a plan and checks it, `docs/ae/compose.js` and `docs/ae/scenes.js` turn it into layers with keyframes, and `host.jsx` builds them. `docs/ae/preview.js` draws the same layers without After Effects. `node after-effects/check/check.js` builds sample edits in a stand-in for After Effects and saves pictures of them; it can't show what the real program makes of them.

## Use

- **Motion:** choose one, change its text and colours, press *Add at the playhead*. It arrives as a comp with editable layers.
- **Captions:** select the layer with speech and press *Listen to the selected layer* (Whisper, free, on your computer; it downloads once). Or open the words file that the editor saves under Captions > Speech and language, or type the words.
- **Text:** select your own text layers, choose a style and press *Apply to the selected text*. The font, colour and words stay as they are, and the text can still be edited. Another style replaces the first one; *Remove the animation* takes it away.
- **Transitions:** select the two layers that meet at the cut.
- **Beats:** select the music and press *Find the beats*, then select the clips and press *Cut on the beats*.
- **Script:** copy the prompt, send it to Claude, ChatGPT or another AI with a picture, paste the answer and press *Save to library*. The look then shows in the panel and on the website. Only the library's owner can save (sign in once); everyone else can use the looks.
- Search finds a look by name or type, the star keeps it on top, and holding the mouse over a look plays it.

## What updates by itself

The panel page comes from the website, so looks saved to the library (motion, captions, transitions and text animations), looks added to the editor's code, and changes to the panel itself arrive when the panel is opened. Only `CSXS/`, `index.html`, `shell.js` and `host.jsx` in this folder need the installer again. Without internet the installed copy is used. Looks saved only in one browser (without *Save to library*) and new fonts do not arrive by themselves.

After a change here or in `docs/`, run `after-effects/make-zip.sh` (it needs Adobe's signing tool, see the top of that file) so that the download on the website is current.

`docs/ae/record.js` runs the editor's own drawing code and writes down each shape and text it paints; `host.jsx` turns that into layers. The website can only send data to After Effects, never code; the few expressions are made in `host.jsx` from numbers and quoted text.

## What looks different from the editor

- Soft glows and shadows are made with After Effects effects, so their strength differs a little.
- A fade from a colour to transparent becomes one half-transparent colour.
- The Glitch transition flickers and has the coloured bars, but not the torn strips. Red and blue edges and torn strips of your own transitions are left out too.
- Pictures (logo, screenshot) are added by hand in the new comp. Text behind the person needs Roto Brush.
- The zoom of the video and the sounds that belong to some looks are not added.
