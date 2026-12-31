// The menu bar, the settings (Edit > Preferences) and the list of keys, on a computer screen.
import { toggleMenu } from "./panels.js?v=34";
import { brandPage } from "./brand.js?v=34";

const $ = (id) => document.getElementById(id);
const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });

// ---------- what is kept in this browser ----------
const KEY = "ai-video-editor-prefs";
export const prefs = { snapping: true, brightness: "dark", thumbnails: false, agentsOff: [] };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY))); } catch { /* nothing kept, or not readable */ }
function setPref(k, v) {
  prefs[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window: until the page is closed */ }
  usePrefs();
}
function usePrefs() {
  document.documentElement.dataset.brightness = prefs.brightness;
  document.documentElement.classList.toggle("thumbs", prefs.thumbnails);
  $("snapping").checked = prefs.snapping;
}

// ---------- dialogs ----------
function dialog(title, ...body) {
  const d = el("dialog", "prefs"), close = el("button", "btn primary", "OK");
  close.onclick = () => d.close();
  d.append(el("h2", "", title), ...body, close);
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
function line(name, field) {
  const l = el("label", "f inline", name);
  l.append(field);
  return l;
}
function tick(on, set) {
  const i = Object.assign(el("input"), { type: "checkbox", checked: on });
  i.onchange = () => set(i.checked);
  return i;
}
/** A setting that has its place in a panel, shown here too: both always say the same. */
function mirror(id) {
  const from = $(id), to = from.cloneNode(true);
  to.removeAttribute("id");
  to.value = from.value;
  to.checked = from.checked;
  to.disabled = from.disabled;
  to.oninput = null;
  to.onchange = () => {
    if (from.type === "checkbox") { if (from.checked !== to.checked) from.click(); return; }
    from.value = to.value;
    for (const type of ["input", "change"]) from.dispatchEvent(new Event(type, { bubbles: true }));
  };
  return to;
}
// The team that makes an edit (team.py). The director can't be switched off: the others work from its plan.
const AGENTS = [
  ["Director", "watches the video and plans every shot, always on"], ["Cuts", "tightens the speech, places transitions"], ["Captions", "corrects words, picks the ones that stand out"], ["Motion", "motion scenes and big words"], ["3D", "the 3D camera, 3D letters, phone, product card and charts"],
  ["B-roll", "icons, clips and photos over the speech"], ["Sound", "sound effects"], ["Reviewer", "checks the whole edit at the end"],
];
/** A switch for each agent. Every list of them on the page says the same. */
function agents() {
  const box = el("div", "agents");
  box.append(...AGENTS.map(([who, does]) => {
    const i = tick(!prefs.agentsOff.includes(who), (on) => {
      setPref("agentsOff", AGENTS.map(([name]) => name).filter((name) => (name === who ? !on : prefs.agentsOff.includes(name))));
      for (const o of document.querySelectorAll(`.agents [value="${who}"]`)) o.checked = on;
    });
    i.value = who;
    i.disabled = who === "Director";
    const l = line("", i);
    l.prepend(el("b", "", who), el("small", "", does));
    return l;
  }));
  return box;
}
function preferences(can, first = 0) {
  const look = el("select");
  for (const [v, name] of [["dark", "Darker"], ["grey", "Lighter"]]) look.append(new Option(name, v, false, prefs.brightness === v));
  look.onchange = () => setPref("brightness", look.value);
  const pages = [
    ["General", line("Snapping: layers stick to the playhead, cuts and each other", tick(prefs.snapping, (v) => setPref("snapping", v)))],
    ["Appearance", line("Brightness", look), line("Pictures and sound wave in the Video row", tick(prefs.thumbnails, (v) => { setPref("thumbnails", v); can.redraw(); }))],
    ["Video", line("Shape", mirror("aspect")), line("Zoom on every other caption", mirror("zoomAmount"))],
    ["Captions", line("Font", mirror("font")), line("Text colour", mirror("textColor")), line("Key word colour", mirror("highlight")), line("Size", mirror("capSize")), line("Glow", mirror("glow")), line("All capitals", mirror("caps")), line("Words per caption", mirror("maxWords"))],
    ["Brand", ...brandPage(line, tick, can.useBrand)],
    ["Cuts and Transitions", line("Cut pauses longer than (0.2 to 1.5 s)", mirror("minSilence")), line("Breathing room around speech", mirror("padding")), line("Length of transitions", mirror("trLen")), line("Flash and circle colour", mirror("trColor")), line("Sound with every transition", mirror("trSound"))],
    ["Speech", line("Language spoken", mirror("language")), line("Quality", mirror("model"))],
    ...(can.hasChats() ? [["Claude", line("Work as a team of agents", mirror("autoTeam")), line("Show me a preview before a big edit is kept", mirror("autoReview")), line("Start as soon as I add a video", mirror("autoStart")), line("Add free clips that match what is said", mirror("autoClips"))],
      ["Agents", agents(), el("p", "hint", "This counts from the next edit on. Each agent that is off saves one request to Claude, and its part stays out of the edit.")]] : []),
  ];
  const list = el("div", "pages"), page = el("div", "page"), body = el("div", "both");
  const open = (i) => { page.replaceChildren(el("h3", "", pages[i][0]), ...pages[i].slice(1)); [...list.children].forEach((b, k) => b.classList.toggle("on", k === i)); };
  pages.forEach(([name], i) => { const b = el("button", "", name); b.onclick = () => open(i); list.append(b); });
  body.append(list, page);
  open(Math.max(0, pages.findIndex(([name]) => name === first)));
  dialog("Preferences", body);
}
const KEYS = [
  ["Space", "Play and stop"], ["V H Z C T", "Selection, Hand, Zoom, Cut and Type tool"], ["Ctrl + click", "Add a layer to the selection, or take it out"], ["Shift + click a name", "Select all layers up to that one"],
  ["Drag on an empty place", "Box around everything you want to select"], ["Ctrl+A, Ctrl+Shift+A", "Select all, select nothing"], ["Ctrl+C, Ctrl+X, Ctrl+V", "Copy, cut, paste at the playhead"], ["Ctrl+D", "Duplicate"], ["S or Ctrl+Shift+D", "Split at the playhead"], ["Double-click", "Open a motion graphic, or go to the text of a layer"], ["Del", "Delete"],
  ["Ctrl+] and Ctrl+[", "Layer forward and backward"], ["Ctrl+Z, Ctrl+Y", "Undo, redo"], ["Left and right arrow", "One frame back or on"], ["= and -", "Zoom the timeline"], ["U", "Show only what has keyframes, in the selected layers or in all"], ["F9", "Easy Ease for the selected keyframes"], ["`", "Make the panel under the mouse as large as the window"], ["Ctrl+I, Ctrl+M", "Import, export"],
];
function keys() {
  const list = el("dl", "keys");
  for (const [k, what] of KEYS) list.append(el("dt", "", k), el("dd", "", what));
  dialog("Keyboard Shortcuts", list);
}
function sure(title, text, yes, run) {
  const go = el("button", "btn", yes), d = dialog(title, el("p", "", text), go);
  d.lastElementChild.textContent = "Cancel";
  go.onclick = () => { d.close(); run(); };
}
function newFolder(can) {
  const form = el("form"), name = Object.assign(el("input"), { type: "text", maxLength: 60, required: true }), go = el("button", "btn primary", "Make it"), note = el("p", "hint", "It is made in the project folder of this video.");
  name.setAttribute("aria-label", "Name of the folder");
  form.append(name, note, go);
  const d = dialog("New Folder", form);
  d.lastElementChild.className = "btn";
  d.lastElementChild.textContent = "Cancel";
  name.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    go.disabled = true;
    try { await can.showProject(name.value.trim()); d.close(); } catch (err) { note.textContent = err.message; go.disabled = false; }
  };
}

// ---------- the menu bar ----------
export function startMenus(can) {
  const click = (id) => () => $(id).click(), video = () => !can.video(), tab = (id) => () => can.openTab(id), busy = () => can.busy();
  const folder = (name = "") => can.showProject(name).catch((err) => can.say(err.message, { bad: true }));
  const bar = {
    File: () => [
      { label: "New Project", off: busy(), run: () => (can.hasChats() || !can.video() ? can.newProject() : sure("New Project", "The edit on this page will be gone. Export it first if you want to keep it.", "Start a new project", can.newProject)) },
      ...(can.hasChats() ? [{ label: "Open Project…", off: busy(), run: can.chats }] : []),
      ...(can.hasProject() ? [{ label: "New Folder…", run: () => newFolder(can) }, { label: "Open Project Folder", run: () => folder() }] : []),
      null,
      { label: "Import Video…", key: "Ctrl+I", off: busy(), run: click("file") },
      { label: "Import Sound…", off: video(), run: click("soundFile") },
      { label: "Import Transcript…", off: video(), run: click("transcriptFile") },
      null,
      { label: "Save Frame As PNG", off: video(), run: can.saveFrame },
      { label: "Export…", key: "Ctrl+M", off: video(), run: click("exportBtn") },
    ],
    Edit: () => {
      const items = can.layerItems();
      return [
        { label: "Undo", key: "Ctrl+Z", off: $("undoBtn").disabled, run: click("undoBtn") },
        { label: "Redo", key: "Ctrl+Y", off: $("redoBtn").disabled, run: click("redoBtn") },
        null,
        ...items.slice(0, items.indexOf(null)),
        null,
        { label: "Select All", key: "Ctrl+A", off: video(), run: can.selectAll },
        { label: "Deselect All", key: "Ctrl+Shift+A", off: video(), run: can.selectNone },
        null,
        { label: "Brand Kit…", run: () => preferences(can, "Brand") },
        { label: "Preferences…", run: () => preferences(can) },
      ];
    },
    Composition: () => [
      ...can.jobItems(),
      { label: "Shape of the video" },
      ...[...$("aspect").options].map((o) => ({ label: o.textContent, on: can.shape() === o.value, off: video(), run: () => can.shape(o.value) })),
      null,
      { label: "Play / Stop", key: "Space", off: video(), run: click("playBtn") },
      { label: "Save Frame As PNG", off: video(), run: can.saveFrame },
      { label: "Export…", key: "Ctrl+M", off: video(), run: click("exportBtn") },
    ],
    Layer: () => {
      const items = can.layerItems();
      return [
        { label: "New" },
        { label: "Text", off: video(), run: can.addTitle },
        { label: "Big Word Behind You", off: video(), run: click("wordAddBtn") },
        { label: "Motion Scene…", off: video(), run: tab("motion") },
        { label: "Icon…", off: video(), run: tab("word") },
        { label: "Music…", off: video(), run: tab("music") },
        { label: "Sound…", off: video(), run: tab("sounds") },
        null,
        ...items.slice(items.indexOf(null) + 1),
      ];
    },
    Effect: () => [
      { label: "Caption Styles", run: tab("captions") },
      { label: "Colour", run: tab("color") },
      { label: "Transitions", run: tab("pauses") },
      { label: "All Effects & Presets", run: tab("presets") },
      null,
      { label: "Effect Controls", run: () => can.openTab("props") },
    ],
    Animation: () => [
      { label: "Text Animations", run: tab("text") },
      { label: "Motion Scenes", run: tab("motion") },
      null,
      ...can.keyItems().concat(can.keyItems().length ? [null] : []),
      { label: "Make Captions from Speech", off: video(), run: click("captionBtn") },
      { label: "Cut the Pauses", off: video(), run: click("cutBtn") },
      { label: "Mix Transitions", off: video(), run: click("mixBtn") },
    ],
    View: () => [
      { label: "Zoom In", off: video(), run: () => can.zoomComp(1) },
      { label: "Zoom Out", off: video(), run: () => can.zoomComp(-1) },
      { label: "Fit in Panel", off: video(), run: () => can.zoomComp(0) },
      null,
      { label: "Zoom In the Timeline", key: "=", off: video(), run: () => can.zoom(1.5) },
      { label: "Zoom Out the Timeline", key: "-", off: video(), run: () => can.zoom(1 / 1.5) },
      { label: "Fit the Whole Video", off: video(), run: can.fit },
      null,
      { label: "Snapping", on: prefs.snapping, run: () => setPref("snapping", !prefs.snapping) },
    ],
    Window: null, // from panels.js
    Help: () => [
      { label: "Keyboard Shortcuts", run: keys },
      { label: "After Effects Plugin…", run: click("pluginBtn") },
    ],
  };
  const names = Object.keys(bar), buttons = names.map((name) => {
    if (!bar[name]) return $("windowBtn");
    const b = el("button", "", name);
    b.setAttribute("aria-haspopup", "menu");
    b.setAttribute("aria-expanded", "false");
    b.onclick = () => toggleMenu(b, bar[name]);
    return b;
  });
  $("menus").replaceChildren(...buttons);
  for (const b of buttons) b.addEventListener("pointerenter", () => { // once one is open, the mouse opens the next one
    const open = buttons.find((o) => o.getAttribute("aria-expanded") === "true");
    if (open && open !== b) b.click();
  });
  $("snapping").onchange = (e) => setPref("snapping", e.target.checked);
  usePrefs();
  $("agentList").append(agents());
}
