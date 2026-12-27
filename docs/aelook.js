// The parts of the computer layout that follow After Effects, besides the panels themselves (panels.js):
// Effects & Presets, the strip under the composition, the list in Project, and the search in the timeline.
//
// Effects & Presets copies the pickers that are on the page: every element with data-folder="Name" is a folder, and
// every button in it a row. So a new kind of look needs nothing here. Buttons may have data-group for a folder inside
// the folder. The preview is the button's own <canvas>, which keeps moving while the button has the class "play".

const $ = (id) => document.getElementById(id);
const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const inWorkspace = () => document.documentElement.classList.contains("ws");
const stage = $("stage"), view = $("view");

// ---------- Effects & Presets ----------
const openFolders = new Set(["Text Animation"]);
const pairs = new Map(); // the button on the page -> its row here
const nameOf = (b) => b.title || b.textContent.trim();

function readFolders() {
  return [...document.querySelectorAll("[data-folder]")].map((box) => ({
    name: box.dataset.folder,
    make: box.closest("[data-panel]").querySelector("[data-script], label.btn"), // your own look, or your own sound
    rows: [...box.children].map((n) => (n.matches("button")
      ? { from: n, name: nameOf(n), group: n.dataset.group }
      : { from: n, name: n.querySelector(".hear").textContent, hear: n.querySelector(".hear"), add: n.querySelector(".round") })), // a sound
  })).filter((f) => f.rows.length);
}
function drawPresets() {
  const list = $("presetList"), find = $("presetFind").value.trim().toLowerCase(), at = list.scrollTop, back = document.activeElement?.dataset?.key;
  hidePreview();
  pairs.clear();
  const folder = (key, name, rows, inner, depth) => {
    const open = !!find || openFolders.has(key), b = el("button", "folder", name), out = [b];
    b.dataset.key = key;
    b.style.setProperty("--depth", depth);
    b.setAttribute("aria-expanded", open);
    b.onclick = () => { if (openFolders.has(key)) openFolders.delete(key); else openFolders.add(key); drawPresets(); };
    if (open) out.push(...inner(), ...rows.map((r) => rowFor(r, depth + 1)));
    return out;
  };
  const all = readFolders().flatMap((f) => {
    const hit = f.name.toLowerCase().includes(find), rows = f.rows.filter((r) => hit || `${r.name} ${r.group || ""}`.toLowerCase().includes(find));
    if (!rows.length) return [];
    const groups = [...new Set(rows.map((r) => r.group).filter(Boolean))];
    return folder(f.name, f.name, rows.filter((r) => !r.group), () => [
      ...(f.make && !find ? [makeRow(f.make)] : []),
      ...groups.flatMap((g) => folder(`${f.name}/${g}`, g, rows.filter((r) => r.group === g), () => [], 1)),
    ], 0);
  });
  list.replaceChildren(...(all.length ? all : [el("p", "hint", "Nothing with that name.")]));
  list.scrollTop = at;
  if (back) list.querySelector(`[data-key="${CSS.escape(back)}"]`)?.focus();
  mark();
}
function makeRow(from) {
  const b = el("button", "preset make-row", from.textContent.trim());
  b.onclick = () => from.click();
  return b;
}
function rowFor({ from, name, hear, add }, depth) {
  const row = el("div", "preset-row"), b = el("button", "preset", name);
  row.style.setProperty("--depth", depth);
  b.onclick = () => (hear || from).click();
  b.title = hear ? "Hear it" : "";
  if (hear) {
    const plus = el("button", "preset-add", "+");
    plus.title = "Add at the playhead";
    plus.setAttribute("aria-label", `Add ${name}`);
    plus.onclick = () => add.click();
    row.append(b, plus);
  } else {
    row.append(b);
    b.onpointerenter = (e) => { if (e.pointerType === "mouse") showPreview(from, b); };
    b.onpointerleave = hidePreview;
  }
  pairs.set(from, row);
  return row;
}
/** The look that is in use, such as the caption style, is marked here as on its own button. */
function mark() { for (const [from, row] of pairs) row.classList.toggle("on", from.classList.contains("on")); }

const preview = el("div", "preset-preview");
let previewOf = null;
function showPreview(from, row) {
  hidePreview();
  const source = from.querySelector("canvas"), styled = from.closest(".styles");
  if (!source && !styled) return;
  previewOf = from;
  preview.className = `preset-preview${styled ? " styles" : ""}`;
  if (styled) {
    const b = from.cloneNode(true);
    b.classList.add("on"); // in its real colours
    preview.replaceChildren(b);
  } else {
    const c = el("canvas"), g = c.getContext("2d");
    c.width = source.width;
    c.height = source.height;
    preview.replaceChildren(c);
    const step = () => {
      if (previewOf !== from) return;
      g.drawImage(source, 0, 0);
      requestAnimationFrame(step);
    };
    from.classList.add("play");
    from.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    step();
  }
  document.body.append(preview);
  const r = row.closest(".dock").getBoundingClientRect(), y = row.getBoundingClientRect().top, w = preview.offsetWidth, h = preview.offsetHeight;
  preview.style.left = `${r.left - w - 8 > 0 ? r.left - w - 8 : Math.min(r.right + 8, innerWidth - w - 4)}px`;
  preview.style.top = `${Math.max(4, Math.min(y - h / 3, innerHeight - h - 4))}px`;
}
function hidePreview() {
  previewOf?.classList.remove("play");
  previewOf = null;
  preview.remove();
}
/** Opens the folder that holds the looks of one tool. */
export function showFolder(tab) {
  const name = document.querySelector(`[data-panel="${tab}"] [data-folder]`)?.dataset.folder;
  if (!name) return;
  openFolders.add(name);
  $("presetFind").value = "";
  drawPresets();
  $("presetList").querySelector(`[data-key="${CSS.escape(name)}"]`)?.scrollIntoView({ block: "start" });
}
function startPresets() {
  let waiting = false;
  const later = new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    setTimeout(() => { waiting = false; drawPresets(); });
  }), marks = new MutationObserver(mark);
  for (const box of document.querySelectorAll("[data-folder]")) {
    later.observe(box, { childList: true });
    marks.observe(box, { subtree: true, attributeFilter: ["class"] });
  }
  $("presetFind").oninput = drawPresets;
  $("presetList").onscroll = hidePreview;
  drawPresets();
}

// ---------- the strip under the composition ----------
let zoom = 0, pan = [0, 0]; // 0 fits the picture to the panel; 1 is one video pixel on one screen pixel
function sizeComp(moved) {
  const box = { w: stage.clientWidth - 20, h: stage.clientHeight - 48 }, dpr = devicePixelRatio || 1;
  $("compFit").textContent = view.hidden ? "Fit" : `Fit (${Math.round(Math.min(box.w / view.width, box.h / view.height) * dpr * 100)}%)`;
  $("compSize").textContent = view.hidden ? "" : `${view.width} x ${view.height}`;
  if (!zoom || !inWorkspace()) for (const k of ["left", "top", "width", "height"]) view.style[k] = "";
  else {
    const w = (view.width * zoom) / dpr, h = (view.height * zoom) / dpr, limit = (v, size, room) => Math.max(-1, Math.min(1, v / Math.max(1, (size - room) / 2))) * Math.max(0, (size - room) / 2);
    pan = [limit(pan[0], w, box.w), limit(pan[1], h, box.h)];
    Object.assign(view.style, { left: `${10 + (box.w - w) / 2 + pan[0]}px`, top: `${10 + (box.h - h) / 2 + pan[1]}px`, width: `${w}px`, height: `${h}px` });
  }
  moved();
}
function startComp(moved) {
  const redo = () => sizeComp(moved), steps = [...$("compZoom").options].map((o) => +o.value);
  $("compZoom").onchange = (e) => { zoom = +e.target.value; pan = [0, 0]; redo(); };
  stage.addEventListener("wheel", (e) => {
    if (!inWorkspace() || view.hidden || (!zoom && !e.ctrlKey)) return;
    e.preventDefault();
    if (e.ctrlKey) {
      const i = steps.indexOf(zoom) - Math.sign(e.deltaY);
      zoom = steps[Math.max(0, Math.min(steps.length - 1, i))];
      $("compZoom").value = zoom;
    } else pan = [pan[0] - (e.shiftKey ? e.deltaY : e.deltaX), pan[1] - (e.shiftKey ? 0 : e.deltaY)];
    redo();
  }, { passive: false });
  new ResizeObserver(redo).observe(stage);
  new MutationObserver(redo).observe(view, { attributeFilter: ["width", "height", "hidden"] });
  const time = () => { $("compTime").textContent = $("now").textContent; };
  new MutationObserver(time).observe($("now"), { childList: true });
  time();
}

// ---------- Project ----------
function startProject() {
  const show = (row) => {
    const box = $("mediaInfo"), poster = row?.querySelector("canvas"), c = el("canvas");
    box.hidden = !row;
    if (!row) return;
    if (poster) { c.width = poster.width; c.height = poster.height; c.getContext("2d").drawImage(poster, 0, 0); }
    const text = el("div");
    text.append(el("b", "", row.querySelector(".name").textContent), el("span", "", row.dataset.shape), el("span", "", row.querySelector("small").textContent));
    box.replaceChildren(c, text);
  };
  const filter = () => {
    const find = $("mediaFind").value.trim().toLowerCase();
    for (const row of $("media").children) row.classList.toggle("miss", !row.textContent.toLowerCase().includes(find));
  };
  const fresh = () => { show($("media").firstElementChild); filter(); };
  new MutationObserver(fresh).observe($("media"), { childList: true });
  for (const type of ["pointerover", "focusin"]) $("media").addEventListener(type, (e) => { const row = e.target.closest("button"); if (row) show(row); });
  $("mediaFind").oninput = filter;
  fresh();
}

// ---------- the search in the timeline ----------
function startFind() {
  const box = $("layerFind"), lanes = ["laneCaps", "laneGfx", "laneSnd"].map($);
  const filter = () => {
    const find = box.value.trim().toLowerCase(), hits = [];
    for (const lane of lanes) for (const item of lane.children) {
      const hit = !find || item.textContent.toLowerCase().includes(find);
      item.classList.toggle("miss", !hit);
      if (find && hit) hits.push(item);
    }
    return hits;
  };
  for (const lane of lanes) new MutationObserver(filter).observe(lane, { childList: true });
  box.oninput = () => {
    const first = filter().sort((a, b) => a.offsetLeft - b.offsetLeft)[0], s = $("scroller");
    if (first && (first.offsetLeft < s.scrollLeft || first.offsetLeft > s.scrollLeft + s.clientWidth - 40)) s.scrollLeft = first.offsetLeft - 40;
  };
}

/** moved: called when the picture has another place on the page. */
export function startLook(moved) {
  startPresets();
  startComp(moved);
  startProject();
  startFind();
}
