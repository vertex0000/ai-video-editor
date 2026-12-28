// The After Effects like parts of the timeline that only draw: the row of a layer, the row of a number under it, and the
// bar over the ruler that shows which part of the video is in view. What clicks and drags do is in app.js.

export const FPS = 30; // as in the finished video
const two = (n) => String(n).padStart(2, "0");
/** Seconds -> 0:00:25:07, the last part being frames. */
export function timecode(t) {
  const all = Math.round(t * FPS), s = Math.floor(all / FPS);
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}:${two(all % FPS)}`;
}

const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
function icon(name) {
  const box = document.createElementNS("http://www.w3.org/2000/svg", "svg"), use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  box.append(use);
  return box;
}
function sw(cls, act, title, on, name) {
  const b = el("button", `${cls}${on ? "" : " off"}`);
  b.dataset.do = act;
  b.title = title;
  b.setAttribute("aria-label", title);
  b.setAttribute("aria-pressed", on);
  b.append(icon(name));
  return b;
}
/** eye, sound, lock, behind: true or false for a switch, undefined for none. open: null if there is nothing to unfold. */
export function layerHead({ n, name, icon: sign, kind, hot, inner, eye, sound, lock, behind, fx, open, dim, from, to, data }) {
  const row = el("div", `row ${kind}${hot ? " hot" : ""}${inner ? " inner" : ""}${dim ? " dim" : ""}`), label = el("span", "a-name", name);
  Object.assign(row.dataset, data);
  label.title = name;
  label.prepend(icon(sign));
  if (eye !== undefined) row.append(sw("a-eye", "off", "Show or hide", eye, "eye"));
  if (sound !== undefined) row.append(sw("a-snd", "off", "Sound on or off", sound, "sound"));
  if (lock !== undefined) row.append(sw("a-lock", "lock", "Lock", lock, "lock"));
  if (open != null) {
    const b = el("button", "fold a-fold");
    b.dataset.do = "fold";
    b.setAttribute("aria-expanded", open);
    b.setAttribute("aria-label", "Show its numbers");
    row.append(b);
  }
  row.append(el("i", "a-label"), el("b", "a-num", n), label);
  if (behind !== undefined) row.append(sw("a-person", "behind", "Behind the person", behind, "person"));
  if (fx) row.append(el("span", "a-fx", "fx"));
  row.append(el("span", "a-in", timecode(from)), el("span", "a-len", timecode(to - from)));
  return row;
}
/** The line over the numbers of a layer. key: what folds it. */
export function groupHead(name, id, key, open) {
  const row = el("div", "number group"), b = el("button", "fold"), reset = el("button", "reset", "Reset");
  Object.assign(b.dataset, { do: "fold", key });
  b.setAttribute("aria-expanded", open);
  b.setAttribute("aria-label", name);
  Object.assign(reset.dataset, { do: "reset", id });
  row.append(b, el("span", "what", name), reset);
  return row;
}
/** keys: { id, ks: "x,y", on: it has keyframes, here: one at the playhead }. list: the numbers, as [{ id, k, by, min, max, unit, text }]. by: how many of what is shown make 1. */
export function propHead(name, list, keys) {
  const row = el("div", "number"), box = el("span", "vals");
  if (keys) { // the stopwatch, and once it runs the way to the keyframe before, one here, and the next
    const { id, ks, on, here } = keys, nav = el("span", "keynav");
    const act = (cls, what, title, text = "") => { const b = el("button", cls, text); Object.assign(b.dataset, { do: what, id, ks }); b.title = title; b.setAttribute("aria-label", `${name}: ${title}`); return b; };
    if (on) {
      const at = act(`kat${here ? " on" : ""}`, "keyhere", "Add or remove a keyframe here");
      nav.append(act("kstep", "keyback", "To the keyframe before", "\u2039"), at, act("kstep", "keynext", "To the next keyframe", "\u203a"));
    }
    const watch = act(`watch${on ? " on" : ""}`, "watch", on ? "Take all its keyframes away" : "Animate it with keyframes");
    watch.setAttribute("aria-pressed", on);
    watch.append(icon("watch"));
    row.append(nav, watch);
  }
  list.forEach(({ id, k, by, min, max, unit, text }, i) => {
    const v = el("span", "val", text);
    Object.assign(v.dataset, { id, k, by, min, max });
    v.title = "Drag to change, click to type";
    if (i) box.append(", ");
    box.append(v);
    if (unit) box.append(unit);
  });
  row.append(el("span", "what", name), box);
  return row;
}

/** Drag the bar to move along the video, or one of its ends to zoom. go(scale, left): left in seconds. */
export function startNavigator(scroller, scale, go) {
  const bar = document.getElementById("navigator"), thumb = bar.firstElementChild, [start] = thumb.children;
  const draw = () => {
    const { scrollLeft, scrollWidth, clientWidth } = scroller, k = clientWidth / scrollWidth;
    Object.assign(bar.style, { width: `${clientWidth}px` });
    Object.assign(thumb.style, { left: `${scrollLeft * k}px`, width: `${Math.max(16, clientWidth * k)}px` });
  };
  scroller.addEventListener("scroll", draw);
  new ResizeObserver(draw).observe(scroller);
  new ResizeObserver(draw).observe(document.getElementById("content"));
  bar.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    const wide = scroller.clientWidth, all = scroller.scrollWidth / scale(), a0 = scroller.scrollLeft / scale(), b0 = a0 + wide / scale(), end = e.target.matches("i") ? (e.target === start ? "a" : "b") : null;
    const off = new AbortController(), o = { signal: off.signal };
    addEventListener("pointermove", (ev) => {
      const d = ((ev.clientX - e.clientX) / wide) * all, a = end === "b" ? a0 : Math.max(0, Math.min(end ? b0 - 0.2 : all, a0 + d)), b = end === "a" ? b0 : Math.max(a + 0.2, b0 + d);
      if (end) go(wide / (b - a), a); else scroller.scrollLeft = a * scale();
    }, o);
    for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => off.abort(), o);
  });
  draw();
}
