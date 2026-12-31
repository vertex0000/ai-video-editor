// Motion scenes: full-screen animated graphics that cover the video for a moment while the voice goes on.
// A scene is a graphic { tpl, bg, color, back, text, sub, lines, icon, values, graph, image, tilt, y, size, start, end, behind }.
import { moved } from "./keys.js?v=33";
import { graphemes } from "./core.js?v=33";
import { alpha, iconPath, isLight, setFont } from "./draw.js?v=33";
import { draw3d } from "./depth.js?v=33";
import { drawArt } from "./art.js?v=33";

/** Looks that Claude can name; the editor turns them into the colours of the scene. */
export const THEMES = {
  green: { bg: "#050a07", color: "#2dff9a", back: "glow" },
  purple: { bg: "#0a0614", color: "#b987ff", back: "glow" },
  blue: { bg: "#040914", color: "#4fa8ff", back: "glow" },
  light: { bg: "#f7f6ff", color: "#5b3df5", back: "glow" },
  teal: { bg: "#12c4c2", color: "#ff4fa6", back: "rays" }, // these two belong together: Miami colours
  pink: { bg: "#ff86d2", color: "#14bdbb", back: "beach" },
};
export const BACKS = { glow: "Soft glow", grid: "Grid", dots: "Dots", rays: "Sun rays", beach: "Beach", plain: "Plain" };

/**
 * look: the colours a new scene starts with. fields: which settings the editor shows.
 * captions: whether spoken captions stay on over the scene (in upright videos). thumb: shorter texts for the small picture in the panel.
 */
export const TEMPLATES = {
  shot: { label: "Shot", group: "Premium", hidden: true, fields: ["design", "side", "bigText"], captions: false, look: { bg: "#000000", color: "#ffd21f", back: "plain" }, start: { design: "full", side: "right", kit: "studio", big: null } }, // the whole picture, see shots.js
  design: { label: "Designed by Claude", group: "Premium", hidden: true, fields: ["texts"], captions: false, recipe: { items: [] }, look: { bg: "#000000", color: "#7aa8ff", back: "plain" }, start: { y: 0.5 } }, // every one is different, see designed() in recipe.js
  reveal: { label: "Soft reveal", group: "Premium", fields: ["text", "sub"], captions: false, look: { bg: "#000000", color: "#7aa8ff", back: "plain" }, start: { text: "Made simple.\nMade for you.", sub: "", y: 0.48 }, thumb: { y: 0.5 } },
  words: { label: "One by one", group: "Premium", fields: ["text"], captions: false, look: { bg: "#f5f5f7", color: "#5b3df5", back: "plain" }, start: { text: "Lighter.\nFaster.\nYours.", y: 0.48 }, thumb: { y: 0.5 } },
  product: { label: "Product card", group: "Premium", fields: ["text", "sub", "image"], captions: false, look: { bg: "#f5f5f7", color: "#5b3df5", back: "plain" }, start: { text: "Look closer.", sub: "", y: 0.48 }, thumb: { y: 0.5 } },
  bento: { label: "Feature tiles", group: "Premium", fields: ["lines"], captions: false, look: { bg: "#f5f5f7", color: "#5b3df5", back: "plain" }, start: { lines: "Soft | all day\nLight | to carry\nCool | in summer", y: 0.48 }, thumb: { y: 0.5 } },
  shapes: { label: "Friendly shapes", group: "Premium", fields: ["text", "sub"], captions: false, look: { bg: "#ffffff", color: "#3b6cf6", back: "plain" }, start: { text: "Here to help", sub: "", y: 0.48 }, thumb: { y: 0.5 } },
  text3d: { label: "3D letters", group: "3D", real: true, fields: ["text", "sub"], captions: false, look: { bg: "#0d0b14", color: "#c9b6ff", back: "plain" }, start: { text: "Soft and stable", sub: "", material: "metal", cam3d: "orbit", font: "archivo", y: 0.5 }, thumb: { text: "Wow" } },
  device3d: { label: "3D phone or laptop", group: "3D", real: true, fields: ["text", "sub", "device", "image"], captions: true, look: { bg: "#f1f2f6", color: "#4f8dff", back: "plain" }, start: { text: "See it work", sub: "", device: "phone", cam3d: "orbit", y: 0.5 }, thumb: { text: "" } },
  card3d: { label: "3D product card", group: "3D", real: true, fields: ["text", "sub", "image"], captions: true, look: { bg: "#f4efe6", color: "#e8c98a", back: "plain" }, start: { text: "Look closer", sub: "", material: "gloss", cam3d: "push", y: 0.5 }, thumb: { text: "" } },
  bars3d: { label: "3D chart", group: "3D", real: true, fields: ["text", "sub", "values"], captions: true, look: { bg: "#070b0b", color: "#6df2c1", back: "plain" }, start: { text: "Growth", sub: "", values: "12, 24, 38, 70", material: "gloss", cam3d: "orbit", y: 0.5 }, thumb: { text: "" } },
  object3d: { label: "3D icon", group: "3D", real: true, fields: ["text", "sub", "icon"], captions: true, look: { bg: "#0a1220", color: "#8fd3ff", back: "plain" }, start: { text: "", sub: "", icon: "rocket", material: "metal", cam3d: "orbit", y: 0.5 } },
  title3d: { label: "3D title", group: "Text", fields: ["text", "sub", "photo"], fonts: ["anton", "montserrat"], captions: true, look: { bg: "#12c4c2", color: "#ff4fa6", back: "rays" }, start: { text: "Before\nlaunch", sub: "", y: 0.22, photoSize: 1 }, thumb: { y: 0.5 } },
  tiles: { label: "Day tiles", group: "Numbers", fields: ["lines", "text"], fonts: ["anton", "montserrat"], captions: true, look: { bg: "#ff86d2", color: "#14bdbb", back: "beach" }, start: { text: "Sold out", lines: "Day | 1\nDay | 2\nDay | 3", y: 0.24 }, thumb: { y: 0.5 } },
  ticket: { label: "Ticket", group: "Text", fields: ["text", "sub"], fonts: ["anton", "montserrat"], captions: true, look: { bg: "#ff86d2", color: "#ff3f9e", back: "beach" }, start: { text: "Admit one", sub: "Tonight only", y: 0.26 }, thumb: { y: 0.5 } },
  paper: { label: "Paper page", group: "Text", fields: ["text", "sub", "image"], captions: false, look: { bg: "#f3f0ea", color: "#8a3df0", back: "plain" }, start: { text: "What nobody\ntells you", sub: "about this", y: 0.47 }, thumb: { y: 0.5 } },
  ending: { label: "Ending", group: "Text", fields: ["text", "sub", "image"], captions: false, look: { bg: "#0d0e12", color: "#ffd21f", back: "plain" }, start: { text: "See you\nsoon", sub: "Follow for more", y: 0.47 }, thumb: { y: 0.5 } },
  kinetic: { label: "Bold lines", group: "Text", fields: ["text"], captions: false, look: { bg: "#f3f0ff", color: "#5b3df5", back: "glow" }, start: { text: "Attention\nis expensive" } },
  highlight: { label: "Marker", group: "Text", fields: ["text"], captions: false, look: { bg: "#fbf8f0", color: "#ffd93b", back: "plain" }, start: { text: "Read this\none more time" }, thumb: { text: "Read\nthis twice" } },
  swap: { label: "Old to new", group: "Text", fields: ["text"], captions: false, look: { bg: "#15171c", color: "#ff7a45", back: "plain" }, start: { text: "Guessing\nTesting" } },
  ticker: { label: "Running bands", group: "Text", fields: ["text"], captions: false, look: { bg: "#ffffff", color: "#f0590c", back: "plain" }, start: { text: "Don't scroll" } },
  quote: { label: "Quote", group: "Text", fields: ["text", "sub"], captions: false, look: { bg: "#e9f1ff", color: "#2463eb", back: "plain" }, start: { text: "Start before you feel ready", sub: "Your name" }, thumb: { text: "Start before you're ready", sub: "" } },
  stat: { label: "Big number", group: "Numbers", fields: ["text", "sub"], captions: true, look: { bg: "#06120c", color: "#2dff9a", back: "glow" }, start: { text: "50%", sub: "more reach" } },
  ring: { label: "Ring", group: "Numbers", fields: ["text", "sub"], captions: true, look: { bg: "#ffffff", color: "#12b76a", back: "dots" }, start: { text: "80%", sub: "watch without sound", y: 0.37 }, thumb: { sub: "" } },
  chart: { label: "Chart", group: "Numbers", fields: ["text", "values", "graph"], captions: true, look: { bg: "#eef2ff", color: "#3b6cf6", back: "grid" }, start: { text: "Growth", values: "10, 24, 38, 70", graph: "bars", tilt: 0 }, thumb: { values: "24, 38, 70" } },
  price: { label: "Price card", group: "Numbers", fields: ["text", "sub", "lines"], captions: true, look: { bg: "#fff1e8", color: "#f0590c", back: "plain" }, start: { text: "₹999", sub: "Starter plan", lines: "First feature\nSecond feature\nThird feature" }, thumb: { lines: "Feature one\nFeature two" } },
  steps: { label: "Steps", group: "Lists", fields: ["text", "lines"], captions: true, look: { bg: "#0b1020", color: "#7aa8ff", back: "glow" }, start: { text: "How it works", lines: "Record\nEdit\nPost" }, thumb: { text: "" } },
  checklist: { label: "Checklist", group: "Lists", fields: ["text", "lines"], captions: true, look: { bg: "#e9f8ef", color: "#0f9d58", back: "plain" }, start: { text: "Before you post", lines: "Strong hook\nClear captions\nOne call to action" }, thumb: { text: "To do", lines: "Hook\nCaptions" } },
  compare: { label: "Side by side", group: "Lists", fields: ["text", "lines"], captions: true, look: { bg: "#f1f2f5", color: "#14161a", back: "plain" }, start: { text: "Before | After", lines: "Slow | Fast\nMessy | Clear\nCostly | Free" }, thumb: { lines: "Slow | Fast\nMessy | Clear" } },
  nodes: { label: "Connected", group: "Lists", fields: ["text", "lines"], captions: true, look: { bg: "#ffffff", color: "#d6336c", back: "dots" }, start: { text: "Too many tools", lines: "Email\nSheets\nChat\nCRM\nAds\nNotes" }, thumb: { text: "Tools", lines: "Email\nSheets\nChat\nAds" } },
  search: { label: "AI search", group: "Apps", fields: ["text", "sub"], captions: false, look: { bg: "#0d0819", color: "#b987ff", back: "glow" }, start: { text: "How do I get more clients?", sub: "Ask anything" }, thumb: { text: "Get clients?" } },
  alerts: { label: "Notifications", group: "Apps", fields: ["lines", "icon"], captions: true, look: { bg: "#dbe7fb", color: "#2463eb", back: "glow" }, start: { icon: "bell", lines: "New order | Just now\nNew message | Can we talk today?\nNew follower | Say hello" }, thumb: { lines: "New order\nNew message" } },
  phone: { label: "Phone chat", group: "Apps", fields: ["text", "lines", "sub"], captions: false, look: { bg: "#ece6ff", color: "#6b4df5", back: "plain" }, start: { text: "Customer", lines: "Hi, is this available?\n> Yes, it is!\nGreat, I want two", sub: "New order received" }, thumb: { sub: "", size: 1.6, y: 0.86 } },
  orbit: { label: "Floating icons", group: "Apps", fields: ["text", "icon", "image", "icons"], captions: true, look: { bg: "#070c1a", color: "#4fa8ff", back: "glow" }, start: { text: "", icon: "rocket", icons: ["mail", "play", "message-circle", "users", "trending-up", "globe"] } },
  screen: { label: "App screen", group: "Apps", fields: ["text", "image"], captions: true, look: { bg: "#ffe9ef", color: "#e0457b", back: "plain" }, start: { text: "Your app", tilt: 0.5 }, thumb: { text: "" } },
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
/** Every colour a scene needs, from the two that can be chosen. on: text on top of the main colour. */
export function colours({ bg, color }) {
  const light = isLight(bg), ink = light ? "#15161c" : "#ffffff", [r, g, b] = rgb(color);
  const near = `#${[g * 0.4 + r * 0.6, b * 0.4 + g * 0.6, r * 0.4 + b * 0.6].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  return { light, base: bg, ink, soft: mix(ink, bg, 0.4), panel: mix(bg, "#ffffff", light ? 0.85 : 0.07), glow: [color, near], on: isLight(color) ? "#101114" : "#ffffff" };
}

const clamp = (v) => Math.min(1, Math.max(0, v));
const out = (p) => 1 - (1 - clamp(p)) ** 3;
const calm = (p) => 1 - (1 - clamp(p)) ** 5; // a long, soft landing
const spring = (p) => { const q = clamp(p); return 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2; };

/** Shrink the font until the text fits, then return the size used. */
function fit(ctx, text, font, size, maxW, light) {
  setFont(ctx, font, size, light);
  const w = ctx.measureText(text).width;
  if (w > maxW) setFont(ctx, font, size *= maxW / w, light);
  return size;
}
const blur = (ctx, px) => { if (px > 0.4) ctx.filter = `blur(${px.toFixed(1)}px)`; };
function shade(ctx, [a, b], from, to) {
  const g = ctx.createLinearGradient(from, 0, to, 0);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}
/** The colour, turned round the colour circle. */
function turned(hex, degrees) {
  const [r, g, b] = rgb(hex).map((v) => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo || 1e-6;
  const h = (hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + degrees, l = Math.min(0.62, Math.max(0.5, (hi + lo) / 2)), s = 0.8;
  const f = (n) => { const k = (((n + h / 30) % 12) + 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const pair = (color) => [color, mix(color, turned(color, 40), 0.65)]; // the accent, running into its neighbour
/** One centred line at y. Its words come out of a soft blur, one shortly after the other. */
function softRow(ctx, text, y, size, fill, age, light = false, first = 0) {
  setFont(ctx, "inter", size, light);
  const list = text.split(/\s+/).filter(Boolean), space = ctx.measureText(" ").width, wide = list.map((w) => ctx.measureText(w).width);
  let x = -(wide.reduce((a, b) => a + b, 0) + space * (list.length - 1)) / 2;
  const paint = Array.isArray(fill) ? shade(ctx, fill, x, -x) : fill;
  ctx.save();
  ctx.textAlign = "left";
  ctx.fillStyle = paint;
  list.forEach((w, i) => {
    const now = age - (first + i) * 0.08, p = calm(now / 0.95);
    if (now > 0) {
      ctx.save();
      ctx.globalAlpha *= clamp(now / 0.4);
      blur(ctx, size * 0.1 * (1 - p));
      ctx.fillText(w, x, y + (1 - p) * size * 0.28);
      ctx.restore();
    }
    x += wide[i] + space;
  });
  ctx.restore();
  return list.length;
}
/** Lines of one size around the middle; last: two colours for the last line, sub: a quiet line under them. */
function softLines(ctx, lines, { u, size, ink, last, age, sub, soft }) {
  if (!lines.length) return;
  size = Math.min(...lines.map((l) => fit(ctx, l, "inter", size, u * 0.88)));
  const step = size * 1.12;
  let y = (-step * (lines.length - 1)) / 2 - (sub ? size * 0.3 : 0), n = 0;
  lines.forEach((l, i) => {
    n += softRow(ctx, l, y, size, last && i === lines.length - 1 ? last : ink, age, false, n) + 1;
    y += step;
  });
  if (sub) softRow(ctx, sub, y - step + size * 0.62 + u * 0.075, fit(ctx, sub, "inter", u * 0.055, u * 0.84, true), soft, age - n * 0.08 - 0.1, true);
}
const linesOf = (g) => (g.lines || "").split("\n").map((l) => l.trim()).filter(Boolean);
function box(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** The backdrop. H is one and a half times the height of the video, see drawScene. */
export function background(ctx, th, back, t, W, H, base2) {
  ctx.fillStyle = th.base;
  if (base2) {
    const g = ctx.createLinearGradient(0, 0, 0, H / 1.5); // the area is taller than the video, see drawScene
    g.addColorStop(0, th.base);
    g.addColorStop(1, base2);
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, W, H);
  const step = Math.min(W, H) / 12;
  if (back === "glow") {
    const big = Math.max(W, H), k = th.light ? 0.5 : 1;
    [[0.12, 0.06, th.glow[0], 0.6], [0.95, 0.5, th.glow[0], 0.5], [0.35, 0.68, th.glow[1], 0.4]].forEach(([x, y, c, a], i) => {
      const cx = W * (x + 0.08 * Math.sin(t * 0.7 + i * 2)), cy = H * (y + 0.05 * Math.cos(t * 0.6 + i));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, big * (th.light ? 0.45 : 0.34));
      g.addColorStop(0, alpha(c, a * k));
      g.addColorStop(0.45, alpha(c, a * k * 0.25)); // bright core, quick fall
      g.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
  } else if (back === "grid") {
    ctx.strokeStyle = alpha(th.ink, 0.07);
    ctx.lineWidth = Math.max(1, step * 0.015);
    ctx.beginPath();
    for (let x = (W % step) / 2; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = (t * step * 0.25) % step; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  } else if (back === "rays") { // a slow sunburst from behind the subject
    const n = 13, cx = W / 2, cy = H * 0.42, r = Math.hypot(W, H);
    ctx.fillStyle = "rgba(255,255,255,0.17)";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.25) / n) * Math.PI * 2 + t * 0.07, half = (Math.PI / n) * 0.5;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - half) * r, cy + Math.sin(a - half) * r);
      ctx.lineTo(cx + Math.cos(a + half) * r, cy + Math.sin(a + half) * r);
      ctx.closePath();
    }
    ctx.fill();
  } else if (back === "beach") { // sky that pales towards the sea, then sand
    const h = H / 1.5, sky = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.72);
    sky.addColorStop(0, base2 ? mix(th.base, base2, 0.3) : th.base);
    sky.addColorStop(1, mix(th.base, "#ffffff", 0.75));
    ctx.fillStyle = sky;
    ctx.fillRect(0, h * 0.2, W, h * 0.53);
    ctx.fillStyle = "#35cfd0";
    ctx.fillRect(0, h * 0.72, W, h * 0.05);
    ctx.fillStyle = "#bdf1ec";
    ctx.fillRect(0, h * 0.765, W, h * (0.018 + 0.004 * Math.sin(t * 1.5)));
    ctx.fillStyle = "#fff3ee";
    ctx.fillRect(0, h * 0.778, W, H);
  } else if (back === "dots") {
    ctx.fillStyle = alpha(th.ink, 0.13);
    ctx.beginPath();
    for (let x = (W % step) / 2; x < W; x += step) for (let y = (t * step * 0.25) % step; y < H; y += step) { ctx.moveTo(x, y); ctx.arc(x, y, step * 0.05, 0, 7); }
    ctx.fill();
  }
}

/** Break a text into rows no wider than max, in the font that is set. */
function wrap(ctx, text, max) {
  const rows = [""];
  for (const word of text.split(/\s+/)) {
    const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
    if (rows.at(-1) && ctx.measureText(next).width > max) rows.push(word); else rows[rows.length - 1] = next;
  }
  return rows;
}
const pairOf = (line) => { const [a, ...b] = line.split("|"); return [a.trim(), b.join("|").trim()]; };

function panel(ctx, th, color, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = th.light ? "rgba(20,24,50,0.16)" : alpha(color, 0.45);
  ctx.shadowBlur = Math.min(w, h) * 0.22;
  ctx.fillStyle = th.panel;
  box(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, alpha(color, 0.9));
  g.addColorStop(0.5, alpha(color, 0.12));
  g.addColorStop(1, alpha(color, 0.55));
  ctx.strokeStyle = g;
  ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.008);
  box(ctx, x, y, w, h, r);
  ctx.stroke();
}
function icon(ctx, name, x, y, size, color) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.9;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke(iconPath(name));
  ctx.restore();
}

/** "₹1,50,000" at p of the way there: counts up, keeps the sign, the unit and the decimals. */
export function countTo(text, p) {
  const m = text.match(/\d[\d,]*(\.\d+)?/);
  if (!m || p >= 1) return text;
  const value = parseFloat(m[0].replaceAll(",", "")), digits = m[1] ? m[1].length - 1 : 0;
  const now = (value * p).toLocaleString(/\d,\d\d,/.test(m[0]) ? "en-IN" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: m[0].includes(",") });
  return text.slice(0, m.index) + now + text.slice(m.index + m[0].length);
}

const SLANT = -0.16, SUN = "#ffd92e";
/** A line of heavy slanted letters with depth, standing on y; they drop in one after the other. */
function letters3d(ctx, text, size, y, face, side, age, wait = 0.045) {
  setFont(ctx, "anton", size);
  // letters that join (Hindi) move as whole words
  const list = /[^\u0000-\u024f\u2000-\u20cf]/.test(text) ? text.split(/(\s+)/) : graphemes(text), widths = list.map((s) => ctx.measureText(s).width);
  const depth = size * 0.1, steps = ctx.ops ? 2 : 9; // in After Effects every step is a layer
  const from = -widths.reduce((a, b) => a + b, 0) / 2;
  const each = (paint) => {
    let x = from;
    list.forEach((s, i) => {
      const age2 = age - i * wait, p = spring(age2 / 0.4), mid = x + widths[i] / 2;
      x += widths[i];
      if (age2 <= 0 || !s.trim()) return;
      ctx.save();
      ctx.globalAlpha *= clamp(age2 / 0.12);
      ctx.translate(mid, y - (1 - p) * size * 0.7);
      ctx.rotate((1 - p) * 0.5);
      ctx.transform(1, 0, SLANT, 1, 0, 0);
      ctx.translate(0, size * 0.36); // turns and leans around the middle of the letter
      paint(s);
      ctx.restore();
    });
  };
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.035;
  ctx.fillStyle = ctx.strokeStyle = side;
  for (let n = steps; n >= 0; n--) { // the whole depth first, so that it never covers the next letter
    const k = (n / steps) * depth;
    each((s) => { ctx.strokeText(s, k * 0.55, k); ctx.fillText(s, k * 0.55, k); });
  }
  ctx.fillStyle = face;
  each((s) => ctx.fillText(s, 0, 0));
  ctx.restore();
}
function label(ctx, text, y, size, fill, ink, p, maxW) {
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha *= clamp(p);
  ctx.translate(0, y);
  ctx.scale(0.6 + 0.4 * p, 0.6 + 0.4 * p);
  size = fit(ctx, text, "montserrat", size, maxW);
  const w = ctx.measureText(text).width + size * 1.3, h = size * 1.75;
  ctx.fillStyle = fill;
  box(ctx, -w / 2, -h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.fillText(text, 0, size * 0.03);
  ctx.restore();
}
/** The person's photo, standing on the lower edge in front of the title. photo.wide: a whole picture instead of a cut-out. */
function drawPhoto(ctx, g, photo, age, W, H) {
  const p = spring((age - 0.12) / 0.55), grow = 1 + age * 0.012, size = g.photoSize || 1;
  if (age < 0.12) return;
  const k = photo.wide ? Math.max(W / photo.width, (H * 0.6) / photo.height) * Math.max(1, size) : Math.min((H * 0.58) / photo.height, (W * 0.94) / photo.width) * size;
  ctx.save();
  ctx.translate(W / 2, H * 1.012 + (1 - p) * H * 0.5);
  ctx.scale(k * grow, k * grow);
  if (!photo.wide) ctx.rotate(Math.sin(age * 1.3) * 0.008);
  ctx.drawImage(photo, -photo.width / 2, -photo.height);
  ctx.restore();
}

// Each template draws around (0, 0). u is the short side of the video; age is seconds since it began.
const DRAW = {
  title3d(ctx, g, th, u, age) {
    const lines = g.text.toUpperCase().split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 4);
    const sizes = lines.map((l) => fit(ctx, l, "anton", u * (lines.length > 2 ? 0.23 : 0.3), u * 0.82)), gap = 1.07;
    const slam = 1 + 0.1 * (1 - out(age / 0.3)), high = sizes.reduce((a, s) => a + s * gap, 0);
    if (!ctx.ops) for (let i = 0; i < 16; i++) { // confetti
      const x = (((i * 0.618) % 1) - 0.5) * u * 1.05, fall = ((i * 0.37 + age * (0.1 + (i % 4) * 0.03)) % 1) * u * 1.7 - u * 0.4;
      ctx.save();
      ctx.globalAlpha *= 0.9 * out(age / 0.5);
      ctx.translate(x + Math.sin(age * 2 + i) * u * 0.02, fall);
      ctx.rotate(age * (1 + (i % 3)) + i);
      ctx.fillStyle = [SUN, "#ffffff", g.color][i % 3];
      ctx.fillRect(-u * 0.009, -u * 0.005, u * 0.018, u * 0.01);
      ctx.restore();
    }
    ctx.scale(slam, slam);
    let y = -high / 2, wait = 0;
    lines.forEach((l, i) => {
      const s = sizes[i], sunny = lines.length > 1 && i === lines.length - 1;
      y += (s * gap) / 2;
      letters3d(ctx, countTo(l, out((age - wait) / 1.1)), s, y, sunny ? SUN : "#ffffff", g.color, age - wait);
      wait += Math.min(0.3, l.length * 0.04);
      y += (s * gap) / 2;
    });
    ctx.textAlign = "center";
    if (g.sub) label(ctx, g.sub.toUpperCase(), -high / 2 - u * 0.055, u * 0.05, g.color, "#ffffff", spring((age - 0.1) / 0.4), u * 0.76);
  },

  tiles(ctx, g, th, u, age) { // a line is "small word | big number"
    const all = linesOf(g).slice(0, 14).map(pairOf), per = all.length > 4 ? Math.min(7, Math.ceil(all.length / Math.ceil(all.length / 7))) : all.length || 1;
    const step = Math.min(u * 0.29, (u * 0.9) / per), w = step * 0.9, h = w * 1.12, rows = Math.ceil(all.length / per), wait = Math.min(0.35, ((g.end - g.start) * 0.5) / Math.max(1, all.length));
    const size = g.text ? fit(ctx, g.text.toUpperCase(), "anton", u * 0.22, u * 0.8) : 0, top = -(rows * h * 1.1 + size * 1.15) / 2;
    all.forEach(([small, big], i) => {
      const p = spring((age - 0.1 - i * wait) / 0.35), row = Math.floor(i / per), many = Math.min(per, all.length - row * per);
      if (p <= 0) return;
      const number = big || small, word = big ? small.toUpperCase() : "";
      ctx.save();
      ctx.globalAlpha *= clamp(p);
      ctx.translate(((i % per) - (many - 1) / 2) * step, top + h * 1.1 * (row + 0.5));
      ctx.scale(p, Math.max(0.01, p)); // unfolds
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      box(ctx, -w / 2, -h / 2, w, h, w * 0.14);
      ctx.fill();
      ctx.fillStyle = g.color;
      box(ctx, -w * 0.47, -h / 2 + w * 0.03, w * 0.94, h - w * 0.06, w * 0.12);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      if (word) { fit(ctx, word, "montserrat", w * 0.22, w * 0.8); ctx.fillText(word, 0, -h * 0.29); }
      fit(ctx, number.toUpperCase(), "anton", h * (word ? 0.52 : 0.62), w * 0.8);
      ctx.fillText(number.toUpperCase(), 0, word ? h * 0.13 : h * 0.02);
      ctx.restore();
    });
    if (g.text) letters3d(ctx, g.text.toUpperCase(), size, top + rows * h * 1.1 + size * 0.62, SUN, "#ff4fa6", age - 0.2 - all.length * wait);
  },

  ticket(ctx, g, th, u, age) {
    const p = spring(age / 0.5), w = u * 0.84, h = u * 0.36, r = u * 0.03;
    ctx.translate(0, (1 - p) * -u * 0.4);
    ctx.rotate(-0.035 - (1 - p) * 0.3);
    ctx.save();
    ctx.shadowColor = "rgba(60,10,50,0.3)";
    ctx.shadowBlur = u * 0.05;
    ctx.shadowOffsetY = u * 0.015;
    ctx.fillStyle = "#fffafc";
    box(ctx, -w / 2, -h / 2, w, h, r);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = g.color;
    ctx.lineWidth = u * 0.005;
    box(ctx, -w / 2 + r, -h / 2 + r, w - r * 2, h - r * 2, r * 0.6);
    ctx.stroke();
    ctx.fillStyle = g.color;
    ctx.beginPath(); // where it is torn off
    for (const x of [-w / 2 + r * 2.6, w / 2 - r * 2.6]) for (let i = 0; i < 7; i++) { const y = (i - 3) * h * 0.115; ctx.moveTo(x + u * 0.006, y); ctx.arc(x, y, u * 0.006, 0, 7); }
    ctx.fill();
    if (g.sub) {
      fit(ctx, g.sub.toUpperCase(), "montserrat", u * 0.055, w * 0.7);
      ctx.fillText(g.sub.toUpperCase(), 0, -h * 0.24);
    }
    ctx.fillStyle = "#1d1a1f";
    const s = fit(ctx, g.text.toUpperCase() || " ", "anton", u * (g.sub ? 0.17 : 0.21), w * 0.7);
    ctx.fillText(countTo(g.text.toUpperCase(), out((age - 0.2) / 0.9)), 0, g.sub ? h * 0.12 : s * 0.02);
  },

  highlight(ctx, g, th, u, age) { // the last line gets a marker swept over it
    const lines = g.text.split("\n").filter((l) => l.trim());
    const sizes = lines.map((l) => fit(ctx, l, "inter", u * 0.17, u * 0.8)), total = sizes.reduce((a, b) => a + b * 1.25, 0);
    let y = -total / 2;
    lines.forEach((l, i) => {
      const last = i === lines.length - 1, p = out((age - 0.1 - i * 0.18) / 0.4), s = sizes[i];
      setFont(ctx, "inter", s);
      y += s * 0.625;
      const w = ctx.measureText(l).width + s * 0.36, q = out((age - 0.4 - i * 0.18) / 0.55);
      if (last && q > 0) {
        ctx.save();
        ctx.translate(-w / 2, y);
        ctx.rotate(-0.018);
        ctx.fillStyle = g.color;
        box(ctx, 0, -s * 0.52, w * q, s * 1.08, s * 0.1);
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.fillStyle = last && q > 0.5 ? th.on : th.ink;
      ctx.fillText(l, 0, y + (1 - p) * s * 0.3);
      ctx.restore();
      y += s * 0.625;
    });
  },

  swap(ctx, g, th, u, age) { // the first line is crossed out, the second takes its place
    const [from = "", ...rest] = g.text.split("\n").filter((l) => l.trim()), to = rest.join(" "), turn = Math.min(1.1, (g.end - g.start) * 0.35);
    const p = out(age / 0.4), strike = out((age - turn * 0.6) / 0.3), q = spring((age - turn) / 0.45), up = clamp(q);
    ctx.save();
    ctx.globalAlpha *= p * (1 - up * 0.5);
    ctx.translate(0, -u * 0.13 * up);
    ctx.scale(1 - up * 0.42, 1 - up * 0.42);
    const s = fit(ctx, from || " ", "inter", u * 0.19, u * 0.84), w = ctx.measureText(from).width;
    ctx.fillStyle = th.ink;
    ctx.fillText(from, 0, 0);
    ctx.fillStyle = g.color;
    ctx.fillRect(-w / 2 - s * 0.1, -s * 0.02, (w + s * 0.2) * strike, s * 0.09);
    ctx.restore();
    if (q <= 0) return;
    ctx.globalAlpha *= up;
    ctx.translate(0, u * 0.05);
    ctx.scale(0.7 + 0.3 * q, 0.7 + 0.3 * q);
    fit(ctx, to || " ", "inter", u * 0.24, u * 0.88);
    ctx.fillStyle = g.color;
    ctx.fillText(to, 0, 0);
  },

  ticker(ctx, g, th, u, age) { // bands of the same words running past each other
    const s = u * 0.15, band = s * 1.45, text = `${g.text.replaceAll("\n", " ")}  •  `, half = u * 1.3;
    ctx.rotate(-0.12);
    setFont(ctx, "inter", s);
    ctx.textAlign = "left";
    const w = Math.max(s, ctx.measureText(text).width);
    for (let r = -2; r <= 2; r++) {
      const p = out((age - Math.abs(r) * 0.07) / 0.5), way = r % 2 ? -1 : 1, shift = (((age * u * 0.16 * way) % w) + w) % w;
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.translate((1 - p) * way * -u, r * band);
      if (!r) { ctx.fillStyle = g.color; ctx.fillRect(-half * 1.5, -band / 2, half * 3, band); }
      ctx.fillStyle = r ? alpha(th.ink, Math.abs(r) === 1 ? 0.85 : 0.3) : th.on;
      for (let x = -half - w + shift; x < half; x += w) ctx.fillText(text, x, s * 0.03);
      ctx.restore();
    }
  },

  quote(ctx, g, th, u, age) {
    let s = u * 0.115, rows;
    do { setFont(ctx, "inter", s, true); rows = wrap(ctx, g.text.replaceAll("\n", " "), u * 0.8); s *= 0.94; } while (rows.length * s > u * 0.6 && s > u * 0.04);
    s /= 0.94;
    const top = (-rows.length * s * 1.2) / 2, x0 = -u * 0.4, pace = Math.min(0.09, ((g.end - g.start) * 0.5) / g.text.split(/\s+/).length);
    ctx.textAlign = "left";
    ctx.save();
    const p = spring(age / 0.45);
    ctx.translate(x0, top - u * 0.09);
    ctx.scale(p, p);
    ctx.fillStyle = g.color; // the quote marks
    for (const x of [0, u * 0.085]) {
      ctx.beginPath();
      ctx.arc(x + u * 0.032, 0, u * 0.032, 0, 7);
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x, -u * 0.06, x + u * 0.05, -u * 0.07);
      ctx.lineTo(x + u * 0.055, -u * 0.05);
      ctx.quadraticCurveTo(x + u * 0.03, -u * 0.045, x + u * 0.032, -u * 0.02);
      ctx.fill();
    }
    ctx.restore();
    setFont(ctx, "inter", s, true);
    const space = ctx.measureText(" ").width;
    let n = 0;
    rows.forEach((row, i) => {
      let x = x0;
      for (const w of row.split(" ")) {
        ctx.save();
        ctx.globalAlpha *= 0.15 + 0.85 * out((age - 0.25 - n++ * pace) / 0.3);
        ctx.fillStyle = th.ink;
        ctx.fillText(w, x, top + s * 1.2 * (i + 0.5));
        ctx.restore();
        x += ctx.measureText(w).width + space;
      }
    });
    if (!g.sub) return;
    ctx.globalAlpha *= out((age - 0.6) / 0.4);
    ctx.fillStyle = g.color;
    ctx.fillRect(x0, -top + u * 0.08, u * 0.07, u * 0.008);
    fit(ctx, g.sub, "inter", u * 0.05, u * 0.66, true);
    ctx.fillStyle = th.soft;
    ctx.fillText(g.sub, x0 + u * 0.1, -top + u * 0.084);
  },

  ring(ctx, g, th, u, age) {
    const share = g.text.match(/(\d+(\.\d+)?)\s?%/), part = share ? Math.min(1, share[1] / 100) : 1, p = out((age - 0.15) / 1.1), r = u * 0.27;
    if (g.sub) ctx.translate(0, -u * 0.06);
    ctx.lineWidth = u * 0.055;
    ctx.lineCap = "round";
    ctx.strokeStyle = alpha(th.ink, 0.08);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = g.color;
    ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, part * p)); ctx.stroke();
    fit(ctx, g.text || " ", "inter", u * 0.16, r * 1.55);
    ctx.fillStyle = th.ink;
    ctx.fillText(countTo(g.text, p), 0, u * 0.008);
    if (!g.sub) return;
    ctx.globalAlpha *= out((age - 0.4) / 0.4);
    fit(ctx, g.sub, "inter", u * 0.068, u * 0.86, true);
    ctx.fillText(g.sub, 0, r + u * 0.11);
  },

  steps(ctx, g, th, u, age) {
    const lines = linesOf(g).slice(0, 6), row = u * (lines.length > 4 ? 0.15 : 0.19), r = u * 0.055, h = (lines.length - 1) * row, x = -u * 0.33;
    if (g.text) {
      ctx.save();
      ctx.globalAlpha *= out(age / 0.4);
      fit(ctx, g.text, "inter", u * 0.09, u * 0.8);
      ctx.fillStyle = th.ink;
      ctx.textAlign = "left";
      ctx.fillText(g.text, x - r, -h / 2 - u * 0.17);
      ctx.restore();
    }
    ctx.textAlign = "left";
    const wait = Math.min(0.6, ((g.end - g.start) * 0.6) / Math.max(1, lines.length));
    lines.forEach((l, i) => {
      const y = -h / 2 + i * row, at = age - 0.25 - i * wait, q = spring(at / 0.35), next = clamp((at - 0.15) / Math.max(0.15, wait - 0.1));
      if (i < lines.length - 1) {
        ctx.fillStyle = alpha(th.ink, 0.14);
        ctx.fillRect(x - u * 0.004, y + r, u * 0.008, row - r * 2);
        ctx.fillStyle = g.color;
        ctx.fillRect(x - u * 0.004, y + r, u * 0.008, (row - r * 2) * next);
      }
      ctx.fillStyle = mix(th.base, th.ink, 0.12);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (q > 0) { ctx.fillStyle = g.color; ctx.beginPath(); ctx.arc(x, y, r * q, 0, 7); ctx.fill(); }
      ctx.textAlign = "center";
      setFont(ctx, "inter", r * 1.05);
      ctx.fillStyle = q > 0.5 ? th.on : th.soft;
      ctx.fillText(String(i + 1), x, y);
      ctx.textAlign = "left";
      ctx.save();
      ctx.globalAlpha *= 0.3 + 0.7 * clamp(q);
      fit(ctx, l, "inter", u * 0.088, u * 0.64);
      ctx.fillStyle = th.ink;
      ctx.fillText(l, x + r + u * 0.05, y);
      ctx.restore();
    });
  },

  compare(ctx, g, th, u, age) { // two cards; every line is "left | right"
    const rows = linesOf(g).slice(0, 6).map(pairOf), heads = pairOf(g.text), w = u * 0.43, row = u * 0.115, h = u * 0.2 + rows.length * row;
    [0, 1].forEach((side) => {
      const p = spring((age - side * 0.25) / 0.5), good = side === 1;
      ctx.save();
      ctx.globalAlpha *= clamp(p);
      ctx.translate((good ? 1 : -1) * (u * 0.225 + (1 - p) * u * 0.25), 0);
      if (good) {
        ctx.fillStyle = g.color;
        box(ctx, -w / 2, -h / 2, w, h, u * 0.045);
        ctx.fill();
      } else panel(ctx, th, mix(th.soft, th.base, 0.5), -w / 2, -h / 2, w, h, u * 0.045);
      const ink = good ? th.on : th.ink;
      ctx.textAlign = "left";
      const x = -w / 2 + u * 0.04;
      fit(ctx, heads[side] || " ", "inter", u * 0.068, w - u * 0.08);
      ctx.fillStyle = ink;
      ctx.fillText(heads[side], x, -h / 2 + u * 0.085);
      rows.forEach((r, i) => {
        const y = -h / 2 + u * 0.21 + i * row, q = out((age - 0.45 - i * 0.18 - side * 0.2) / 0.35);
        ctx.save();
        ctx.globalAlpha *= q;
        icon(ctx, good ? "check" : "circle-x", x + u * 0.02, y, u * 0.05, good ? ink : th.soft);
        fit(ctx, r[side] || " ", "inter", u * 0.056, w - u * 0.14, true);
        ctx.fillStyle = good ? ink : th.soft;
        ctx.fillText(r[side], x + u * 0.06, y);
        ctx.restore();
      });
      ctx.restore();
    });
  },

  alerts(ctx, g, th, u, age) { // notifications dropping in; a line is "title | message"
    const lines = linesOf(g).slice(0, 5), w = u * 0.86, h = u * 0.17, gap = h * 1.16, wait = Math.min(0.6, ((g.end - g.start) * 0.55) / Math.max(1, lines.length));
    lines.forEach((raw, i) => {
      const [title, message] = pairOf(raw), p = spring((age - 0.15 - i * wait) / 0.45), y = (i - (lines.length - 1) / 2) * gap;
      if (p <= 0) return;
      ctx.save();
      ctx.globalAlpha *= clamp(p);
      ctx.translate(0, y - (1 - p) * h);
      ctx.scale(0.85 + 0.15 * p, 0.85 + 0.15 * p);
      ctx.save();
      ctx.shadowColor = "rgba(10,16,40,0.2)";
      ctx.shadowBlur = h * 0.3;
      ctx.shadowOffsetY = h * 0.08;
      ctx.fillStyle = th.panel;
      box(ctx, -w / 2, -h / 2, w, h, h * 0.28);
      ctx.fill();
      ctx.restore();
      const c = h * 0.6, x = -w / 2 + h * 0.2;
      ctx.fillStyle = g.color;
      box(ctx, x, -c / 2, c, c, c * 0.28);
      ctx.fill();
      icon(ctx, g.icon || "bell", x + c / 2, 0, c * 0.56, th.on);
      ctx.textAlign = "left";
      fit(ctx, title || " ", "inter", h * (message ? 0.3 : 0.36), w - h * 1.3);
      ctx.fillStyle = th.ink;
      ctx.fillText(title, x + c + h * 0.2, message ? -h * 0.17 : 0);
      if (message) {
        fit(ctx, message, "inter", h * 0.25, w - h * 1.3, true);
        ctx.fillStyle = th.soft;
        ctx.fillText(message, x + c + h * 0.2, h * 0.19);
      }
      ctx.restore();
    });
  },

  // ---------- premium: few words, much room, everything lands softly and then stands still ----------
  reveal(ctx, g, th, u, age) {
    const lines = g.text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3), long = Math.max(1, g.end - g.start);
    ctx.scale(1 + 0.04 * clamp(age / long), 1 + 0.04 * clamp(age / long));
    softLines(ctx, lines, { u, size: u * 0.16, ink: th.ink, last: lines.length > 1 ? pair(g.color) : null, age, sub: g.sub, soft: th.soft });
  },

  words(ctx, g, th, u, age) { // one thought at a time, each in the same place
    const lines = g.text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8), each = Math.max(0.35, (g.end - g.start - 0.4) / Math.max(1, lines.length));
    lines.forEach((l, i) => {
      const from = i * each, end = i === lines.length - 1, p = calm((age - from) / Math.min(0.8, each)), q = end ? 0 : clamp((age - from - each + 0.12) / 0.16);
      if (age < from || q >= 1) return;
      const size = fit(ctx, l, "inter", u * 0.24, u * 0.86), s = 0.93 + 0.07 * p + 0.04 * q;
      ctx.save();
      ctx.globalAlpha *= clamp((age - from) / 0.18) * (1 - q);
      ctx.scale(s, s);
      blur(ctx, size * (0.09 * (1 - p) + 0.05 * q));
      ctx.fillStyle = end ? shade(ctx, pair(g.color), -u * 0.4, u * 0.4) : th.ink;
      ctx.fillText(l, 0, 0);
      ctx.restore();
    });
  },

  product(ctx, g, th, u, age, room, image) { // the picture on a rounded card that comes slowly closer
    const long = Math.max(1, g.end - g.start), p = calm(age / 1.1);
    const ratio = image ? Math.min(1.6, Math.max(0.8, image.width / image.height)) : 1, high = Math.min(room * 0.78, (u * 0.84) / ratio), wide = high * ratio;
    const title = g.text.replace(/\s*\n\s*/g, " ").trim(), size = title ? fit(ctx, title, "inter", u * 0.1, u * 0.86) : 0, top = -high / 2 + size * 0.75;
    ctx.save();
    ctx.globalAlpha *= clamp(age / 0.4);
    ctx.translate(0, top + high / 2 + (1 - p) * u * 0.12);
    ctx.scale(0.94 + 0.06 * p, 0.94 + 0.06 * p);
    ctx.shadowColor = th.light ? "rgba(20,24,50,0.22)" : "rgba(0,0,0,0.6)";
    ctx.shadowBlur = u * 0.09;
    ctx.shadowOffsetY = u * 0.035;
    ctx.fillStyle = th.panel;
    box(ctx, -wide / 2, -high / 2, wide, high, u * 0.07);
    ctx.fill();
    ctx.shadowColor = "transparent";
    if (image) {
      const k = Math.max(wide / image.width, high / image.height) * (1 + 0.07 * clamp(age / long));
      ctx.clip();
      ctx.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k);
    }
    ctx.restore();
    if (title) softRow(ctx, title, top - size * 0.95, size, th.ink, age - 0.25);
    if (g.sub) softRow(ctx, g.sub, top + high + u * 0.09, fit(ctx, g.sub, "inter", u * 0.052, u * 0.84, true), th.soft, age - 0.55, true);
  },

  bento(ctx, g, th, u, age, room) { // rounded tiles, one feature on each
    const list = linesOf(g).slice(0, 6).map(pairOf), gap = u * 0.03, wide = u * 0.86, odd = list.length % 2, rows = Math.ceil((list.length + odd) / 2);
    const high = Math.min(u * 0.4, (room * 1.05 - gap * (rows - 1)) / Math.max(1, rows)), top = -(rows * high + (rows - 1) * gap) / 2;
    list.forEach(([big, small], i) => {
      const n = i + (odd && i > 0 ? 1 : 0), full = (odd && i === 0), w = full ? wide : (wide - gap) / 2, p = calm((age - i * 0.13) / 0.9);
      if (age < i * 0.13) return;
      const x = -wide / 2 + (full || n % 2 === 0 ? 0 : w + gap), y = top + Math.floor(n / 2) * (high + gap), strong = i === 0, pad = u * 0.05;
      ctx.save();
      ctx.globalAlpha *= clamp((age - i * 0.13) / 0.35);
      ctx.translate(x + w / 2, y + high / 2 + (1 - p) * u * 0.1);
      ctx.scale(0.95 + 0.05 * p, 0.95 + 0.05 * p);
      ctx.fillStyle = strong ? shade(ctx, pair(g.color), -w / 2, w / 2) : th.light ? "#ffffff" : mix(th.base, "#ffffff", 0.11);
      box(ctx, -w / 2, -high / 2, w, high, u * 0.06);
      ctx.fill();
      ctx.textAlign = "left";
      const size = fit(ctx, big, "inter", Math.min(u * (full ? 0.13 : 0.095), high * 0.36), w - pad * 2);
      ctx.fillStyle = strong ? th.on : th.ink;
      ctx.fillText(big, -w / 2 + pad, high / 2 - pad - (small ? u * 0.062 : 0) - size * 0.42);
      if (small) {
        fit(ctx, small, "inter", u * 0.043, w - pad * 2, true);
        ctx.fillStyle = strong ? alpha(th.on, 0.8) : th.soft;
        ctx.fillText(small, -w / 2 + pad, high / 2 - pad - u * 0.02);
      }
      ctx.restore();
    });
  },

  shapes(ctx, g, th, u, age) { // plain coloured shapes meet in a row on round paths, and the words follow
    const lines = g.text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2), r = u * 0.062, colors = [0, 45, 150, 215].map((d) => turned(g.color, d));
    [[-1.1, -0.9], [0.9, -1.2], [-0.8, 1.2], [1.2, 0.8]].forEach(([sx, sy], i) => {
      const p = calm((age - i * 0.07) / 1.2), far = (1 - p) * u * 0.6, a = Math.atan2(sy, sx) + (1 - p) * 1.6;
      ctx.save();
      ctx.globalAlpha *= clamp((age - i * 0.07) / 0.25);
      ctx.translate((i - 1.5) * r * 2.5 + Math.cos(a) * far, -u * 0.2 + Math.sin(a) * far);
      ctx.rotate((1 - p) * (i % 2 ? 2.4 : -2.4));
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      if (i === 0) ctx.arc(0, 0, r, 0, Math.PI * 2);
      else if (i === 1) ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.5);
      else if (i === 2) { ctx.moveTo(-r, r); ctx.arc(-r, r, r * 2, -Math.PI / 2, 0); ctx.closePath(); } else ctx.roundRect(-r, -r * 0.5, r * 2, r, r * 0.5);
      ctx.fill();
      ctx.restore();
    });
    ctx.translate(0, u * 0.08);
    softLines(ctx, lines, { u, size: u * 0.13, ink: th.ink, last: null, age: age - 0.55, sub: g.sub, soft: th.soft });
  },

  paper(ctx, g, th, u, age, room, image) { // a tilted black and white photo, capitals over its edge, handwriting under it
    const lines = g.text.toUpperCase().split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3);
    const high = image ? Math.min(u * 0.92, room * 1.02) : 0, wide = image ? Math.min(u * 0.74, high * 1.3) : 0;
    if (image) {
      const p = out(age / 0.45), grow = 1.02 + Math.min(0.08, age * 0.018), k = Math.max(wide / image.width, high / image.height) * grow;
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.translate(0, (1 - p) * u * 0.08);
      ctx.rotate(-0.045 + age * 0.004);
      ctx.shadowColor = "rgba(20,16,10,0.3)";
      ctx.shadowBlur = u * 0.05;
      ctx.shadowOffsetY = u * 0.02;
      ctx.fillStyle = "#ddd";
      box(ctx, -wide / 2, -high / 2, wide, high, u * 0.045);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.clip();
      ctx.filter = "grayscale(1) contrast(1.12)";
      ctx.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k);
      ctx.restore();
    }
    const sizes = lines.map((l) => fit(ctx, l, "anton", u * (image ? 0.17 : 0.25), u * 0.86)), all = sizes.reduce((a, s) => a + s * 1.12, 0);
    let y = image ? -high / 2 - all * 0.78 : -all / 2;
    lines.forEach((l, i) => {
      const p = out((age - 0.18 - i * 0.14) / 0.4);
      setFont(ctx, "anton", sizes[i]);
      y += sizes[i] * 0.56;
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.fillStyle = i === lines.length - 1 ? g.color : th.ink;
      ctx.fillText(l, 0, y + (1 - p) * sizes[i] * 0.4);
      ctx.restore();
      y += sizes[i] * 0.56;
    });
    if (g.sub) {
      const p = clamp((age - 0.5) / 0.5), size = fit(ctx, g.sub, "hand", u * 0.15, u * 0.8), at = image ? high / 2 + size * 0.55 : all / 2 + size * 0.7, w = ctx.measureText(g.sub).width;
      ctx.save(); // it is written from the left to the right
      ctx.beginPath();
      ctx.rect(-w / 2 - size * 0.3, at - size, (w + size * 0.6) * p, size * 2);
      ctx.clip();
      ctx.fillStyle = image ? g.color : th.ink;
      ctx.fillText(g.sub, 0, at);
      ctx.restore();
    }
    [[-0.41, -0.5, 1], [0.42, -0.36, 0.7], [0.4, 0.5, 0.85]].forEach(([sx, sy, k], i) => { // small stars
      const p = spring((age - 0.35 - i * 0.12) / 0.4), r = u * 0.03 * k * Math.max(0, p), cx = sx * u, cy = sy * Math.max(high, all * 1.2);
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      for (const [ax, ay] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) ctx.quadraticCurveTo(cx, cy, cx + ax * r, cy + ay * r);
      ctx.fill();
    });
  },

  ending(ctx, g, th, u, age, room, image) { // the last line, and one thing to do
    const lines = g.text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3), logo = image ? u * 0.24 : 0;
    const sizes = lines.map((l) => fit(ctx, l, "inter", u * 0.15, u * 0.84)), all = sizes.reduce((a, s) => a + s * 1.1, 0);
    let y = -(all + logo * 1.3 + (g.sub ? u * 0.2 : 0)) / 2;
    if (image) {
      const p = spring(age / 0.5), k = Math.min(logo / image.height, (u * 0.5) / image.width);
      ctx.save();
      ctx.translate(0, y + logo / 2);
      ctx.scale(0.8 + 0.2 * p, 0.8 + 0.2 * p);
      ctx.globalAlpha *= clamp(age / 0.2);
      ctx.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k);
      ctx.restore();
      y += logo * 1.3;
    }
    lines.forEach((l, i) => {
      const p = out((age - 0.12 - i * 0.12) / 0.4);
      setFont(ctx, "inter", sizes[i]);
      y += sizes[i] * 0.55;
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.fillStyle = th.ink;
      ctx.fillText(l, 0, y + (1 - p) * sizes[i] * 0.5);
      ctx.restore();
      y += sizes[i] * 0.55;
    });
    if (g.sub) label(ctx, g.sub, y + u * 0.13, u * 0.062, g.color, th.on, spring((age - 0.45) / 0.4), u * 0.8);
  },

  kinetic(ctx, g, th, u, age, room) {
    const lines = g.text.split("\n").filter((l) => l.trim());
    const count = lines.join(" ").split(/\s+/).length, pace = Math.min(0.13, (g.end - g.start) * 0.5 / Math.max(1, count));
    const sizes = lines.map((l) => fit(ctx, l, "inter", u * 0.21, u * 0.88));
    const heights = sizes.map((s) => s * 1.02);
    ctx.textAlign = "left";
    let y = -heights.reduce((a, b) => a + b, 0) / 2, n = 0;
    lines.forEach((l, i) => {
      setFont(ctx, "inter", sizes[i]);
      const space = ctx.measureText(" ").width, list = l.split(/\s+/).filter(Boolean);
      let x = -ctx.measureText(list.join(" ")).width / 2;
      y += heights[i] / 2;
      for (const w of list) {
        const p = out((age - 0.12 - n++ * pace) / 0.4), wide = ctx.measureText(w).width;
        ctx.save();
        ctx.globalAlpha *= p;
        ctx.translate(0, (1 - p) * sizes[i] * 0.7);
        const last = i === lines.length - 1;
        if (last && !th.light) { ctx.shadowColor = alpha(g.color, 0.75); ctx.shadowBlur = sizes[i] * 0.35; }
        ctx.fillStyle = last ? g.color : th.ink;
        ctx.fillText(w, x, y);
        ctx.restore();
        x += wide + space;
      }
      y += heights[i] / 2;
    });
  },

  search(ctx, g, th, u, age) {
    const w = u * 0.88, h = u * 0.3, p = spring(age / 0.55);
    ctx.scale(0.8 + 0.2 * p, 0.8 + 0.2 * p);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, h * 0.26);
    const typed = g.text.slice(0, Math.ceil(g.text.length * clamp((age - 0.35) / Math.max(0.4, (g.end - g.start) * 0.55))));
    const size = u * 0.056, pad = u * 0.05;
    setFont(ctx, "inter", size, true);
    ctx.textAlign = "left";
    const rows = wrap(ctx, typed || g.sub, w - pad * 2);
    ctx.fillStyle = typed ? th.ink : th.soft;
    const show = rows.slice(-2);
    show.forEach((r, i) => ctx.fillText(r, -w / 2 + pad, -h / 2 + pad + size * (0.5 + i * 1.2)));
    if (Math.floor(age * 2.5) % 2 === 0 && typed) ctx.fillRect(-w / 2 + pad + ctx.measureText(show.at(-1)).width + size * 0.12, -h / 2 + pad + size * (show.length - 1) * 1.2, size * 0.07, size);
    const by = h / 2 - u * 0.065; // the row of buttons
    icon(ctx, "globe", -w / 2 + pad + u * 0.022, by, u * 0.044, th.soft);
    icon(ctx, "camera", -w / 2 + pad + u * 0.092, by, u * 0.044, th.soft);
    const done = typed.length === g.text.length, pulse = done ? 1 + 0.08 * Math.sin(age * 9) : 1;
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.arc(w / 2 - u * 0.075, by, u * 0.04 * pulse, 0, 7);
    ctx.fill();
    ctx.strokeStyle = th.on;
    ctx.lineWidth = u * 0.008;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    const ax = w / 2 - u * 0.075, a = u * 0.015;
    ctx.moveTo(ax, by + a); ctx.lineTo(ax, by - a); ctx.moveTo(ax - a, by - a * 0.1); ctx.lineTo(ax, by - a); ctx.lineTo(ax + a, by - a * 0.1);
    ctx.stroke();
  },

  stat(ctx, g, th, u, age) {
    const p = spring(age / 0.55), w = u * 0.8, h = u * 0.56;
    ctx.scale(0.75 + 0.25 * p, 0.75 + 0.25 * p);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, u * 0.06);
    const size = fit(ctx, g.text, "inter", u * 0.27, w * 0.86);
    ctx.save();
    ctx.shadowColor = alpha(g.color, th.light ? 0.25 : 0.7);
    ctx.shadowBlur = size * 0.3;
    ctx.fillStyle = g.color;
    ctx.fillText(countTo(g.text, out((age - 0.15) / 0.9)), 0, g.sub ? -h * 0.1 : 0);
    ctx.restore();
    if (g.sub) {
      fit(ctx, g.sub, "inter", u * 0.066, w * 0.84, true);
      ctx.globalAlpha *= out((age - 0.35) / 0.4);
      ctx.fillStyle = th.ink;
      ctx.fillText(g.sub, 0, h * 0.27);
    }
    const share = g.text.match(/^(\d+(\.\d+)?)\s?%$/); // a bar only when the number really is a share
    if (share && share[1] <= 100) {
      const bw = w * 0.8, bh = u * 0.018, y = h * 0.4;
      ctx.fillStyle = alpha(th.ink, 0.14);
      box(ctx, -bw / 2, y, bw, bh, bh);
      ctx.fill();
      ctx.fillStyle = g.color;
      box(ctx, -bw / 2, y, Math.max(bh, (bw * share[1] / 100) * out((age - 0.3) / 0.9)), bh, bh);
      ctx.fill();
    }
  },

  orbit(ctx, g, th, u, age, room, image) {
    const list = g.icons?.length ? g.icons : TEMPLATES.orbit.start.icons, r = u * 0.34, tile = u * 0.15;
    ctx.strokeStyle = alpha(g.color, 0.28);
    ctx.lineWidth = u * 0.003;
    for (const k of [0.62, 1]) { ctx.beginPath(); ctx.arc(0, 0, r * k * out(age / 0.6), 0, 7); ctx.stroke(); }
    list.forEach((name, i) => {
      const p = spring((age - 0.2 - i * 0.07) / 0.5), a = (i / list.length) * Math.PI * 2 - Math.PI / 2 + age * 0.22;
      const x = Math.cos(a) * r * p, y = Math.sin(a) * r * p;
      ctx.save();
      ctx.globalAlpha *= clamp(p);
      ctx.strokeStyle = alpha(g.color, 0.35);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, y); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha *= clamp(p);
      panel(ctx, th, g.color, x - tile / 2, y - tile / 2, tile, tile, tile * 0.26);
      icon(ctx, name, x, y, tile * 0.5, th.ink);
      ctx.restore();
    });
    const c = Math.max(0, u * 0.24 * spring(age / 0.5)); // a hair below zero in the very first frame
    ctx.save();
    ctx.shadowColor = g.color;
    ctx.shadowBlur = u * 0.12;
    ctx.fillStyle = g.color;
    box(ctx, -c / 2, -c / 2, c, c, c * 0.27);
    ctx.fill();
    ctx.restore();
    if (image) { // the person's own logo
      const k = Math.max(c / image.width, c / image.height);
      ctx.save();
      box(ctx, -c / 2, -c / 2, c, c, c * 0.27);
      ctx.clip();
      ctx.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k);
      ctx.restore();
    } else icon(ctx, g.icon, 0, 0, c * 0.52, th.on);
    if (g.text) {
      fit(ctx, g.text, "inter", u * 0.09, u * 0.88);
      ctx.globalAlpha *= out((age - 0.4) / 0.4);
      ctx.fillStyle = th.ink;
      ctx.fillText(g.text, 0, -r - u * 0.17);
    }
  },

  chart(ctx, g, th, u, age) {
    const values = (g.values || "").split(/[,\s]+/).map(Number).filter((v) => Number.isFinite(v) && v >= 0).slice(0, 8);
    const p = spring(age / 0.55), w = u * 0.86, h = u * 0.64, top = Math.max(...values, 1);
    ctx.translate(0, (1 - p) * u * 0.3);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, u * 0.05);
    ctx.textAlign = "left";
    fit(ctx, g.text || " ", "inter", u * 0.066, w * 0.8);
    ctx.fillStyle = th.ink;
    ctx.fillText(g.text, -w / 2 + u * 0.05, -h / 2 + u * 0.075);
    ctx.textAlign = "center";
    const left = -w / 2 + u * 0.05, room = w - u * 0.1, floor = h / 2 - u * 0.05, high = h - u * 0.27, step = room / Math.max(1, values.length);
    ctx.strokeStyle = alpha(th.ink, 0.1);
    ctx.lineWidth = u * 0.002;
    for (let i = 0; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(left, floor - (high * i) / 3); ctx.lineTo(left + room, floor - (high * i) / 3); ctx.stroke(); }
    if (g.graph === "line") {
      const q = out((age - 0.25) / 1.1), at = (i) => [left + step * (i + 0.5), floor - high * (values[i] / top)];
      const path = () => { ctx.beginPath(); values.forEach((_, i) => ctx.lineTo(...at(i))); };
      ctx.save();
      ctx.beginPath(); // drawn from left to right
      ctx.rect(left - step, -h, (room + step * 2) * q, h * 2);
      ctx.clip();
      const area = ctx.createLinearGradient(0, floor - high, 0, floor);
      area.addColorStop(0, alpha(g.color, 0.4));
      area.addColorStop(1, alpha(g.color, 0));
      path();
      ctx.lineTo(at(values.length - 1)[0], floor);
      ctx.lineTo(at(0)[0], floor);
      ctx.fillStyle = area;
      ctx.fill();
      path();
      ctx.strokeStyle = g.color;
      ctx.lineWidth = u * 0.012;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.shadowColor = g.color;
      ctx.shadowBlur = u * 0.04;
      ctx.stroke();
      ctx.shadowColor = "transparent";
      setFont(ctx, "inter", Math.min(u * 0.05, step * 0.34));
      values.forEach((v, i) => {
        const [x, y] = at(i);
        ctx.fillStyle = i === values.length - 1 ? g.color : th.soft;
        ctx.fillText(String(v), x, y - u * 0.045);
        ctx.fillStyle = th.panel;
        ctx.lineWidth = u * 0.006;
        ctx.beginPath(); ctx.arc(x, y, u * 0.012, 0, 7); ctx.fill(); ctx.stroke();
      });
      ctx.restore();
    } else values.forEach((v, i) => {
      const q = out((age - 0.25 - i * 0.1) / 0.6), bh = Math.max(u * 0.012, (high * v) / top) * q, x = left + step * i + step * 0.18, bw = step * 0.64;
      const last = i === values.length - 1, fill = ctx.createLinearGradient(0, floor - bh, 0, floor);
      fill.addColorStop(0, last ? g.color : alpha(g.color, 0.55));
      fill.addColorStop(1, alpha(g.color, last ? 0.5 : 0.12));
      ctx.fillStyle = fill;
      box(ctx, x, floor - bh, bw, bh, [bw * 0.16, bw * 0.16, 0, 0]);
      ctx.fill();
      setFont(ctx, "inter", Math.min(u * 0.05, step * 0.34));
      ctx.fillStyle = last ? g.color : th.soft;
      ctx.fillText(countTo(String(v), q), x + bw / 2, floor - bh - u * 0.034);
    });
  },

  checklist(ctx, g, th, u, age) {
    const lines = linesOf(g).slice(0, 7), p = spring(age / 0.55), w = u * 0.82, row = u * 0.115, h = u * 0.2 + lines.length * row;
    ctx.translate(0, (1 - p) * u * 0.3);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, u * 0.05);
    ctx.textAlign = "left";
    const x = -w / 2 + u * 0.06;
    fit(ctx, g.text || " ", "inter", u * 0.075, w - u * 0.12);
    ctx.fillStyle = th.ink;
    ctx.fillText(g.text, x, -h / 2 + u * 0.085);
    const wait = Math.min(0.5, ((g.end - g.start) * 0.6) / Math.max(1, lines.length));
    lines.forEach((l, i) => {
      const y = -h / 2 + u * 0.215 + i * row, q = spring((age - 0.45 - i * wait) / 0.3), s = u * 0.06;
      ctx.strokeStyle = alpha(th.ink, 0.3);
      ctx.lineWidth = u * 0.005;
      box(ctx, x, y - s / 2, s, s, s * 0.28);
      ctx.stroke();
      if (q > 0) {
        ctx.save();
        ctx.translate(x + s / 2, y);
        ctx.scale(q, q);
        ctx.fillStyle = g.color;
        box(ctx, -s / 2, -s / 2, s, s, s * 0.28);
        ctx.fill();
        icon(ctx, "check", 0, 0, s * 0.75, th.on);
        ctx.restore();
      }
      fit(ctx, l, "inter", u * 0.056, w - u * 0.24, true);
      ctx.fillStyle = q > 0.5 ? th.ink : th.soft;
      ctx.fillText(l, x + s + u * 0.035, y);
    });
  },

  phone(ctx, g, th, u, age, room) {
    const p = spring(age / 0.6), h = Math.min(room * 1.15, u * 1.15), w = h * 0.52, r = w * 0.13;
    ctx.translate(0, (1 - p) * h * 0.6);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, r);
    ctx.fillStyle = alpha(th.ink, 0.85);
    box(ctx, -w * 0.14, -h / 2 + h * 0.018, w * 0.28, h * 0.022, h);
    ctx.fill();
    const pad = w * 0.07, size = w * 0.062;
    ctx.fillStyle = g.color;
    ctx.beginPath(); ctx.arc(-w / 2 + pad + w * 0.06, -h / 2 + h * 0.095, w * 0.06, 0, 7); ctx.fill();
    icon(ctx, "users", -w / 2 + pad + w * 0.06, -h / 2 + h * 0.095, w * 0.065, th.on);
    ctx.textAlign = "left";
    fit(ctx, g.text || " ", "inter", w * 0.07, w * 0.65);
    ctx.fillStyle = th.ink;
    ctx.fillText(g.text, -w / 2 + pad + w * 0.16, -h / 2 + h * 0.095);
    ctx.fillStyle = alpha(th.ink, 0.1);
    ctx.fillRect(-w / 2, -h / 2 + h * 0.15, w, h * 0.002);
    const lines = linesOf(g).slice(0, 7), wait = Math.min(0.7, ((g.end - g.start) * 0.6) / Math.max(1, lines.length));
    let y = -h / 2 + h * 0.18;
    lines.forEach((raw, i) => { // a line that starts with ">" is the reply, on the right
      const mine = raw.startsWith(">"), q = spring((age - 0.35 - i * wait) / 0.35);
      setFont(ctx, "inter", size, true);
      const rows = wrap(ctx, raw.replace(/^>\s*/, ""), w * 0.62);
      const bw = Math.max(...rows.map((s) => ctx.measureText(s).width)) + size * 1.3, bh = rows.length * size * 1.25 + size * 0.8;
      if (q > 0) {
        ctx.save();
        ctx.globalAlpha *= clamp(q);
        ctx.translate(mine ? w / 2 - pad : -w / 2 + pad, y + bh);
        ctx.scale(q, q);
        const x = mine ? -bw : 0;
        ctx.fillStyle = mine ? g.color : alpha(th.ink, 0.12);
        box(ctx, x, -bh, bw, bh, size * 0.8);
        ctx.fill();
        ctx.fillStyle = mine ? th.on : th.ink;
        rows.forEach((s, n) => ctx.fillText(s, x + size * 0.65, -bh + size * (1.02 + n * 1.25)));
        ctx.restore();
      }
      y += bh + h * 0.018;
    });
    if (g.sub) { // a notification flies in over the phone
      const q = spring((age - 0.6 - lines.length * wait * 0.5) / 0.5), nw = w * 1.25, nh = h * 0.12;
      ctx.globalAlpha *= clamp(q);
      ctx.translate((1 - q) * w * 0.7, h * 0.33);
      panel(ctx, th, g.color, -nw / 2, -nh / 2, nw, nh, nh * 0.3);
      icon(ctx, "bell", -nw / 2 + nh * 0.55, 0, nh * 0.46, g.color);
      fit(ctx, g.sub, "inter", nh * 0.32, nw - nh * 1.4);
      ctx.fillStyle = th.ink;
      ctx.fillText(g.sub, -nw / 2 + nh, 0);
    }
  },

  nodes(ctx, g, th, u, age) {
    const lines = linesOf(g).slice(0, 8), rx = u * 0.33, ry = u * 0.4, n = lines.length;
    const spots = lines.map((_, i) => {
      const a = ((i + (n % 4 ? 0 : 0.5)) / n) * Math.PI * 2 - Math.PI / 2; // keeps boxes clear of the middle one's sides
      return [Math.cos(a) * rx, Math.sin(a) * ry + Math.sin(age * 1.6 + i) * u * 0.008];
    });
    spots.forEach(([x, y], i) => {
      const q = out((age - 0.3 - i * 0.1) / 0.45);
      const at = (k) => [x * k, y * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2)]; // a soft S-shaped line
      ctx.beginPath();
      for (let k = 0; k <= q + 0.001; k += 0.05) ctx.lineTo(...at(k));
      ctx.strokeStyle = alpha(g.color, 0.55);
      ctx.lineWidth = u * 0.005;
      ctx.stroke();
      if (q === 1) { // a dot of light running along the line
        ctx.save();
        ctx.shadowColor = ctx.fillStyle = g.color;
        ctx.shadowBlur = u * 0.03;
        ctx.beginPath(); ctx.arc(...at(1 - ((age * 0.7 + i * 0.23) % 1)), u * 0.009, 0, 7); ctx.fill();
        ctx.restore();
      }
    });
    const pill = (text, x, y, size, p, main) => {
      if (p <= 0) return;
      ctx.save();
      ctx.globalAlpha *= clamp(p);
      ctx.translate(x, y);
      ctx.scale(p, p);
      size = fit(ctx, text || " ", "inter", size, u * (main ? 0.42 : 0.26), !main);
      const w = ctx.measureText(text).width + size * 1.5, h = size * 2.1;
      panel(ctx, main ? { ...th, panel: g.color } : th, g.color, -w / 2, -h / 2, w, h, h * 0.32);
      ctx.fillStyle = main ? th.on : th.ink;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    spots.forEach(([x, y], i) => pill(lines[i], x, y, u * 0.048, spring((age - 0.45 - i * 0.1) / 0.4)));
    pill(g.text, 0, 0, u * 0.06, spring(age / 0.5), true);
  },

  price(ctx, g, th, u, age) {
    const lines = linesOf(g).slice(0, 5), p = spring(age / 0.55);
    const w = u * 0.72, h = u * (0.42 + lines.length * 0.085);
    ctx.translate(0, (1 - p) * u * 0.35);
    ctx.rotate((1 - p) * 0.08);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, u * 0.055);
    ctx.textAlign = "left";
    const x = -w / 2 + u * 0.06;
    fit(ctx, g.sub || " ", "inter", u * 0.055, w * 0.8, true);
    ctx.fillStyle = th.soft;
    ctx.fillText(g.sub || "", x, -h / 2 + u * 0.085);
    fit(ctx, g.text, "inter", u * 0.17, w * 0.8);
    ctx.fillStyle = th.ink;
    ctx.fillText(countTo(g.text, out((age - 0.15) / 0.8)), x, -h / 2 + u * 0.21);
    ctx.fillStyle = alpha(th.ink, 0.12);
    ctx.fillRect(x, -h / 2 + u * 0.325, w - u * 0.12, u * 0.003);
    lines.forEach((l, i) => {
      const q = out((age - 0.45 - i * 0.12) / 0.35), y = -h / 2 + u * (0.39 + i * 0.085);
      ctx.save();
      ctx.globalAlpha *= q;
      icon(ctx, "check", x + u * 0.022, y, u * 0.05, g.color);
      fit(ctx, l, "inter", u * 0.048, w - u * 0.2, true);
      ctx.fillStyle = th.ink;
      ctx.fillText(l, x + u * 0.07 + (1 - q) * u * 0.05, y);
      ctx.restore();
    });
  },

  screen(ctx, g, th, u, age, room, image) {
    const p = spring(age / 0.65), ratio = image ? Math.min(1.5, Math.max(0.5, image.height / image.width)) : 0.72;
    const bar = u * 0.06, w = Math.min(u * 0.88, (room - u * 0.2) / ratio), h = w * ratio + bar;
    ctx.translate(0, (1 - p) * u * 0.6 + (g.text ? u * 0.07 : 0));
    ctx.scale(0.86 + 0.14 * p + age * 0.008, 0.86 + 0.14 * p + age * 0.008);
    panel(ctx, th, g.color, -w / 2, -h / 2, w, h, u * 0.04);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(-w / 2 + u * (0.04 + i * 0.032), -h / 2 + bar / 2, u * 0.01, 0, 7); ctx.fill();
    });
    ctx.save();
    box(ctx, -w / 2 + 2, -h / 2 + bar, w - 4, h - bar - 2, [0, 0, u * 0.038, u * 0.038]);
    ctx.clip();
    if (image) ctx.drawImage(image, -w / 2, -h / 2 + bar, w, (w * image.height) / image.width);
    else { // a plain outline of an app until a picture is added
      const x = -w / 2, y = -h / 2 + bar, a = (n) => 0.07 + 0.05 * Math.sin(age * 3 + n);
      [[0.03, 0.05, 0.2, 0.9], [0.27, 0.05, 0.7, 0.13], [0.27, 0.24, 0.33, 0.3], [0.64, 0.24, 0.33, 0.3], [0.27, 0.6, 0.7, 0.35]].forEach(([bx, by, bw, bh], i) => {
        ctx.fillStyle = i === 2 ? alpha(g.color, 0.55) : alpha(th.ink, a(i));
        box(ctx, x + bx * w, y + by * (h - bar), bw * w, bh * (h - bar), u * 0.018);
        ctx.fill();
      });
    }
    ctx.restore();
    if (g.text) {
      fit(ctx, g.text, "inter", u * 0.085, u * 0.86);
      ctx.fillStyle = th.ink;
      ctx.fillText(g.text, 0, -h / 2 - u * 0.09);
    }
  },
};

/**
 * A scene made from pasted code (see recipe.js). In the editor an item can also have keyframes, scale, off, and until: when it goes.
 * g.only: draw just this one.
 */
const drawn = new Map(); // a path -> { path, length }
function lineOf(d) {
  if (!drawn.has(d)) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "path");
    node.setAttribute("d", d);
    drawn.set(d, { path: new Path2D(d), length: node.getTotalLength() + 1 });
  }
  return drawn.get(d);
}
/** Where the camera of a designed scene stands: it glides from one place to the next. */
function camera(cam, age) {
  let now = { x: 0, y: 0, zoom: 1 };
  for (const c of cam) {
    const p = calm((age - c.at) / 1.1);
    now = { x: now.x + (c.x - now.x) * p, y: now.y + (c.y - now.y) * p, zoom: now.zoom + (c.zoom - now.zoom) * p };
  }
  return now;
}
export function drawItems(ctx, { items }, g, th, u, age, image) {
  const paint = (c, other = "ink") => { const v = c || other; return v[0] === "#" ? v : { main: g.color, ink: th.ink, soft: th.soft, panel: th.panel, bg: th.base, on: th.on }[v]; };
  let nth = 0;
  for (const [i, item] of items.entries()) {
    const text = item.type === "text" ? g.texts?.[nth++] ?? item.text : "", o = moved(item, age);
    if (o.off || age > (o.until ?? Infinity) || (g.only ?? i) !== i) continue;
    const going = o.until !== undefined ? clamp((o.until - age) / 0.22) : 1;
    const p = o.enter === "none" ? 1 : (age - o.at) / o.time;
    if (p <= 0) continue;
    const q = out(p), s = spring(p), beat = age * 2.2 + item.x * 7 + item.y * 5, size = (o.size || (o.type === "text" ? 0.1 : 0.2)) * u, w = (o.w || (o.type === "text" ? 0.9 : 0.3)) * u, h = (o.h || (o.type === "bar" ? 0.03 : 0.3)) * u;
    ctx.save();
    ctx.globalAlpha *= going * (o.opacity ?? 1) * (["none", "type", "grow"].includes(o.enter) ? 1 : clamp(p * 1.6));
    ctx.translate(o.x * u, o.y * u);
    if (o.enter === "rise" || o.enter === "drop") ctx.translate(0, (1 - q) * u * (o.enter === "rise" ? 0.18 : -0.18));
    else if (o.enter === "left" || o.enter === "right") ctx.translate((1 - q) * u * (o.enter === "left" ? -0.5 : 0.5), 0);
    else if (o.enter === "blur") { ctx.translate(0, (1 - calm(p)) * u * 0.03); blur(ctx, size * 0.12 * (1 - calm(p))); }
    else if (o.enter === "pop") ctx.scale(0.4 + 0.6 * s, 0.4 + 0.6 * s);
    else if (o.enter === "spin") { ctx.rotate((1 - q) * -Math.PI); ctx.scale(q, q); }
    if (o.loop === "float") ctx.translate(0, Math.sin(beat) * u * 0.012);
    else if (o.loop === "drift") ctx.translate(Math.sin(beat * 0.6) * u * 0.02, Math.cos(beat * 0.5) * u * 0.015);
    else if (o.loop === "pulse") { const k = 1 + Math.sin(beat * 1.6) * 0.035; ctx.scale(k, k); } else if (o.loop === "spin") ctx.rotate(age * 1.2);
    else if (o.loop === "blink") ctx.globalAlpha *= Math.sin(beat * 2) > -0.2 ? 1 : 0.15;
    ctx.rotate((o.rotate * Math.PI) / 180);
    if (o.scale !== undefined) ctx.scale(o.scale, o.scale);
    const main = paint(o.color, ["box", "image"].includes(o.type) ? "panel" : ["bar", "ring", "line", "circle"].includes(o.type) ? "main" : "ink");
    const high = o.type === "text" ? size : o.type === "box" || o.type === "bar" || o.type === "image" ? h : size;
    ctx.fillStyle = ctx.strokeStyle = main;
    if (o.gradient) {
      const f = ctx.createLinearGradient(0, -high / 2, 0, high / 2);
      o.gradient.forEach((c, i) => f.addColorStop(i / Math.max(1, o.gradient.length - 1), paint(c)));
      ctx.fillStyle = ctx.strokeStyle = f;
    }
    if (o.glow) { ctx.shadowColor = alpha(main, 0.4 + o.glow * 0.6); ctx.shadowBlur = u * 0.12 * o.glow; }
    else if (o.shadow) { ctx.shadowColor = `rgba(0,0,0,${0.5 * o.shadow})`; ctx.shadowBlur = u * 0.08 * o.shadow; ctx.shadowOffsetY = u * 0.02 * o.shadow; }
    const edge = () => { if (!o.border) return; ctx.shadowColor = "transparent"; ctx.strokeStyle = paint(o.border); ctx.lineWidth = o.thick * u; ctx.stroke(); };
    if (o.type === "text") {
      const lines = text.split("\n");
      let fs = size;
      for (const l of lines) { setFont(ctx, o.font, size, o.weight === "normal"); fs = Math.min(fs, size * Math.min(1, w / Math.max(1, ctx.measureText(l).width))); }
      setFont(ctx, o.font, fs, o.weight === "normal");
      const all = graphemes(text).length;
      let left = o.enter === "type" ? Math.ceil(all * clamp(p)) : Infinity;
      lines.forEach((l, i) => {
        const y = (i - (lines.length - 1) / 2) * fs * 1.12, parts = graphemes(l), shown = parts.length > left ? parts.slice(0, Math.max(0, left)).join("") : l;
        left -= parts.length + 1;
        ctx.textAlign = shown === l ? o.align : "left";
        const full = ctx.measureText(l).width;
        ctx.fillText(o.enter === "count" ? countTo(l, q) : shown, shown === l ? 0 : o.align === "center" ? -full / 2 : o.align === "right" ? -full : 0, y);
      });
    } else if (o.type === "box") {
      const k = o.enter === "grow" ? q : 1;
      const corner = (Math.min(w * k, h) / 2) * o.radius; // a pill that grows into a card gets the corners of a card
      box(ctx, -w / 2, -h / 2, w * k, h, g.tpl === "design" ? Math.min(corner, u * 0.075) : corner);
      ctx.fill();
      edge();
      if (g.tpl === "design" && !o.border && (o.color || "panel") === "panel") { ctx.shadowColor = "transparent"; ctx.strokeStyle = alpha(th.ink, 0.12); ctx.lineWidth = u * 0.003; ctx.stroke(); }
    } else if (o.type === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, (size / 2) * (o.enter === "grow" ? q : 1), 0, 7);
      ctx.fill();
      edge();
    } else if (o.type === "line") {
      const k = o.enter === "grow" ? q : 1;
      ctx.lineWidth = o.thick * u;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo((item.x2 - item.x) * u * k, (item.y2 - item.y) * u * k);
      ctx.stroke();
    } else if (o.type === "picture") {
      const k = o.enter === "grow" ? Math.max(0.01, q) : 1;
      if (o.art) drawArt(ctx, { icon: o.art }, size * k);
    } else if (o.type === "path") {
      if (o.d) {
        const line = lineOf(o.d), k = size / 100;
        ctx.scale(k, k);
        ctx.translate(-50, -50);
        ctx.lineWidth = (o.thick * u) / k;
        ctx.lineCap = ctx.lineJoin = "round";
        if (o.enter === "grow" && q < 1) { ctx.setLineDash([line.length * q, line.length]); }
        if (o.filled) ctx.fill(line.path); else ctx.stroke(line.path);
      }
    } else if (o.type === "cursor") {
      const s = (o.size || 0.09) * u, near = Math.min(9, ...(o.clicks || []).map((c) => Math.abs(age - c)));
      for (const c of o.clicks || []) {
        const d = (age - c) / 0.5;
        if (d <= 0 || d >= 1) continue;
        ctx.save();
        ctx.shadowColor = "transparent";
        ctx.globalAlpha *= 1 - d;
        ctx.strokeStyle = g.color;
        ctx.lineWidth = s * 0.07;
        ctx.beginPath(); ctx.arc(0, 0, s * (0.15 + 0.75 * out(d)), 0, 7); ctx.stroke();
        ctx.restore();
      }
      const k = (s / 16) * (1 - 0.18 * clamp(1 - near / 0.12));
      ctx.scale(k, k);
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = s * 0.2;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, 15); ctx.lineTo(3.7, 11.5); ctx.lineTo(6.2, 17); ctx.lineTo(8.8, 15.8); ctx.lineTo(6.3, 10.5); ctx.lineTo(11.3, 10.5); ctx.closePath();
      ctx.lineJoin = "round";
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#111318";
      ctx.fill();
    } else if (o.type === "icon") icon(ctx, o.icon, 0, 0, size * (o.enter === "grow" ? q : 1), ctx.strokeStyle);
    else if (o.type === "image") {
      box(ctx, -w / 2, -h / 2, w, h, (Math.min(w, h) / 2) * o.radius);
      ctx.fill();
      edge();
      ctx.shadowColor = "transparent";
      ctx.clip();
      if (image) { const k = Math.max(w / image.width, h / image.height); ctx.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k); }
      else icon(ctx, "image", 0, 0, Math.min(w, h) * 0.35, th.soft);
    } else if (o.type === "bar") {
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = alpha(th.ink, 0.14);
      box(ctx, -w / 2, -h / 2, w, h, h / 2);
      ctx.fill();
      ctx.restore();
      box(ctx, -w / 2, -h / 2, Math.max(h, w * o.value * q), h, h / 2);
      ctx.fill();
    } else {
      const thick = Math.max(o.thick, 0.012) * u;
      ctx.lineWidth = thick;
      ctx.lineCap = "round";
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = alpha(th.ink, 0.12);
      ctx.beginPath(); ctx.arc(0, 0, size / 2, 0, 7); ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, size / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, o.value * q)); ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Paint a scene. It rises in as a rounded sheet and fades out. image: the picture for "screen" or "orbit", if any.
 * bare: without its background, to find out where its contents are.
 */
export function drawScene(ctx, g, t, W, H, image, bare = false) {
  if (TEMPLATES[g.tpl]?.real) return draw3d(ctx, g, t, W, H, image, bare);
  const age = (t - g.start) * (g.speed || 1), th = colours(g), u = Math.min(W, H), soft = g.soft || TEMPLATES[g.tpl]?.group === "Premium";
  const rise = soft || g.cut ? 1 : out(age / 0.38), left = g.cut ? 1 : soft ? clamp(age / 0.35) * clamp((g.end - t) / 0.35) : clamp((g.end - t) / 0.2);
  ctx.save();
  ctx.globalAlpha = left;
  if (rise < 1) {
    const s = 0.88 + 0.12 * rise, w = W * s, h = H * s;
    box(ctx, (W - w) / 2, H * (1 - rise) + (H - h) / 2, w, h, u * 0.09 * (1 - rise));
    ctx.clip();
    ctx.translate(0, H * (1 - rise) * 0.5);
  }
  const over = g.recipe?.over; // it lies on the video instead of taking its place
  if (over && g.recipe.dim && !bare) { ctx.fillStyle = `rgba(0,0,0,${g.recipe.dim})`; ctx.fillRect(0, 0, W, H); }
  if (g.tpl === "design" && !th.light) th.panel = mix(th.base, "#ffffff", 0.11);
  if (!bare && !over) background(ctx, th, g.back, age, W, H * 1.5, g.bg2);
  if (g.tpl === "design" && !bare && !over && g.back === "plain") { // a soft light behind it, so that black isn't flat
    const f = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, Math.max(W, H) * 0.6);
    f.addColorStop(0, alpha(g.color, th.light ? 0.14 : 0.2));
    f.addColorStop(1, alpha(g.color, 0));
    ctx.fillStyle = f;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.save();
  ctx.translate(W * g.x, H * g.y);
  ctx.scale(g.size, g.size);
  if (g.rotate) ctx.rotate((g.rotate * Math.PI) / 180);
  if (g.tilt) { // leans as if seen from the side, and drifts a little
    const a = g.tilt * (1 + 0.15 * Math.sin(age * 0.9));
    ctx.transform(1 - 0.1 * Math.abs(a), -0.13 * a, 0.05 * a, 1, 0, 0);
  }
  if (g.recipe?.cam) {
    const c = camera(g.recipe.cam, age);
    ctx.scale(c.zoom, c.zoom);
    ctx.translate(-c.x * u, -c.y * u);
  }
  if (g.tpl === "design" && !over) { const k = 1 + 0.03 * clamp(age / Math.max(1, g.end - g.start)); ctx.scale(k, k); }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (DRAW[g.tpl]) DRAW[g.tpl](ctx, g, th, u, age, H * 0.62, image);
  else drawItems(ctx, g.recipe || TEMPLATES[g.tpl].recipe, g, th, u, age, image);
  ctx.restore();
  if (image && !bare && TEMPLATES[g.tpl].fields?.includes("photo")) drawPhoto(ctx, g, image, age, W, H);
  ctx.restore();
}
