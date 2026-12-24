# AI Video Editor in After Effects

A panel for After Effects 2024 (24), 2025 (25) and 2026 (26) on Windows. It shows the editor's motion scenes, captions and transitions, and builds them as normal layers with keyframes.

## Install (once)

1. Download [the ZIP file](https://vertex0000.github.io/ai-video-editor/ai-video-editor-ae.zip) (or press *Download After Effects plugin* in the editor) and unzip all of it.
2. Open the folder **after-effects** and double-click **install-windows.bat**.
3. Restart After Effects and open **Window > Extensions > AI Video Editor**.

The installer copies the panel to `%APPDATA%\Adobe\CEP\extensions` and sets `PlayerDebugMode` for CSXS 11, 12 and 13. That setting lets Adobe programs open panels that are not signed by a store, not only this one. To remove everything, delete the folder `com.vertex.aivideoeditor` there and set `PlayerDebugMode` back to 0.

When a font is missing the panel names it; click the name to get it from Google Fonts.

## Use

- **Motion:** choose one, change its text and colours, press *Add at the playhead*. It arrives as a comp with editable layers.
- **Captions:** select the layer with speech and press *Listen to the selected layer* (Whisper, free, on your computer; it downloads once). Or open the words file that the editor saves under Captions > Speech and language, or type the words.
- **Transitions:** select the two layers that meet at the cut.
- **Beats:** select the music and press *Find the beats*, then select the clips and press *Cut on the beats*.
- Search finds a look by name or type, the star keeps it on top, and holding the mouse over a look plays it.

## What updates by itself

The panel page comes from the website, so looks saved to the library, looks added to the editor's code, and changes to the panel itself arrive when the panel is opened. Only `CSXS/`, `index.html`, `shell.js` and `host.jsx` in this folder need the installer again. Without internet the installed copy is used.

After a change here or in `docs/`, run `after-effects/make-zip.sh` so that the download on the website is current.

`docs/ae/record.js` runs the editor's own drawing code and writes down each shape and text it paints; `host.jsx` turns that into layers. The website can only send data to After Effects, never code.

## What looks different from the editor

- Soft glows and shadows are made with After Effects effects, so their strength differs a little.
- A fade from a colour to transparent becomes one half-transparent colour.
- The Glitch transition flickers and has the coloured bars, but not the torn strips. Red and blue edges and torn strips of your own transitions are left out too.
- Pictures (logo, screenshot) are added by hand in the new comp. Text behind the person needs Roto Brush.
- The zoom of the video and the sounds that belong to some looks are not added.
