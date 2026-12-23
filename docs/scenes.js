// Motion scenes: full-screen animated graphics that cover the video for a moment while the voice goes on.
// A scene is a graphic { tpl, bg, color, back, text, sub, lines, icon, values, graph, image, tilt, y, size, start, end, behind }.
import { graphemes } from "./core.js?v=11";
import { alpha, iconPath, isLight, setFont } from "./draw.js?v=11";

/** Looks that Claude can name; the editor turns them into the colours of the scene. */
export const THEMES = {
  green: { bg: "#050a07", color: "#2dff9a", back: "glow" },
  purple: { bg: "#0a0614", color: "#b987ff", back: "glow" },
  blue: { bg: "#040914", color: "#4fa8ff", back: "glow" },
  light: { bg: "#f7f6ff", color: "#5b3df5", back: "glow" },
};
export const BACKS = { glow: "Soft glow", grid: "Grid", dots: "Dots", plain: "Plain" };

/**
 * look: the colours a new scene starts with. fields: which settings the editor shows.
 * captions: whether spoken captions stay on over the scene (in upright videos). thumb: shorter texts for the small picture in the panel.
 */
export const TEMPLATES = {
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
function colours({ bg, color }) {
  const light = isLight(bg), ink = light ? "#15161c" : "#ffffff", [r, g, b] = rgb(color);
  const near = `#${[g * 0.4 + r * 0.6, b * 0.4 + g * 0.6, r * 0.4 + b * 0.6].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  return { light, base: bg, ink, soft: mix(ink, bg, 0.4), panel: mix(bg, "#ffffff", light ? 0.85 : 0.07), glow: [color, near], on: isLight(color) ? "#101114" : "#ffffff" };
}

const clamp = (v) => Math.min(1, Math.max(0, v));
const out = (p) => 1 - (1 - clamp(p)) ** 3;
const spring = (p) => { const q = clamp(p); return 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2; };

/** Shrink the font until the text fits, then return the size used. */
function fit(ctx, text, font, size, maxW, light) {
  setFont(ctx, font, size, light);
  const w = ctx.measureText(text).width;
  if (w > maxW) setFont(ctx, font, size *= maxW / w, light);
  return size;
}
const linesOf = (g) => (g.lines || "").split("\n").map((l) => l.trim()).filter(Boolean);
function box(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function background(ctx, th, back, t, W, H, base2) {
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

// Each template draws around (0, 0). u is the short side of the video; age is seconds since it began.
const DRAW = {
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
    const c = u * 0.24 * spring(age / 0.5);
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

/** A scene made from pasted code (see recipe.js). */
function drawItems(ctx, { items }, g, th, u, age, images) {
  const paint = (c, other = "ink") => { const v = c || other; return v[0] === "#" ? v : { main: g.color, ink: th.ink, soft: th.soft, panel: th.panel, bg: th.base, on: th.on }[v]; };
  let nth = 0, photo = 0;
  for (const o of items) {
    const text = o.type === "text" ? g.texts?.[nth++] ?? o.text : "", image = o.type === "image" ? images?.[photo++] : null;
    const p = o.enter === "none" ? 1 : (age - o.at) / o.time;
    if (p <= 0) continue;
    const q = out(p), s = spring(p), beat = age * 2.2 + o.x * 7 + o.y * 5, size = (o.size || (o.type === "text" ? 0.1 : 0.2)) * u, w = (o.w || (o.type === "text" ? 0.9 : 0.3)) * u, h = (o.h || (o.type === "bar" ? 0.03 : 0.3)) * u;
    ctx.save();
    ctx.globalAlpha *= o.opacity * (["none", "type", "grow"].includes(o.enter) ? 1 : clamp(p * 1.6));
    ctx.translate(o.x * u, o.y * u);
    if (o.enter === "rise" || o.enter === "drop") ctx.translate(0, (1 - q) * u * (o.enter === "rise" ? 0.18 : -0.18));
    else if (o.enter === "left" || o.enter === "right") ctx.translate((1 - q) * u * (o.enter === "left" ? -0.5 : 0.5), 0);
    else if (o.enter === "pop") ctx.scale(0.4 + 0.6 * s, 0.4 + 0.6 * s);
    else if (o.enter === "spin") { ctx.rotate((1 - q) * -Math.PI); ctx.scale(q, q); }
    if (o.loop === "float") ctx.translate(0, Math.sin(beat) * u * 0.012);
    else if (o.loop === "drift") ctx.translate(Math.sin(beat * 0.6) * u * 0.02, Math.cos(beat * 0.5) * u * 0.015);
    else if (o.loop === "pulse") { const k = 1 + Math.sin(beat * 1.6) * 0.035; ctx.scale(k, k); } else if (o.loop === "spin") ctx.rotate(age * 1.2);
    else if (o.loop === "blink") ctx.globalAlpha *= Math.sin(beat * 2) > -0.2 ? 1 : 0.15;
    ctx.rotate((o.rotate * Math.PI) / 180);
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
      box(ctx, -w / 2, -h / 2, w * k, h, (Math.min(w * k, h) / 2) * o.radius);
      ctx.fill();
      edge();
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
      ctx.lineTo((o.x2 - o.x) * u * k, (o.y2 - o.y) * u * k);
      ctx.stroke();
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
 * Paint a scene. It rises in as a rounded sheet and fades out. image: the picture for "screen" or "orbit", if any;
 * for a pasted recipe, a list with a picture for each of its image items.
 * bare: without its background, to find out where its contents are.
 */
export function drawScene(ctx, g, t, W, H, image, bare = false) {
  const age = t - g.start, th = colours(g), u = Math.min(W, H), rise = out(age / 0.38), left = clamp((g.end - t) / 0.2);
  ctx.save();
  ctx.globalAlpha = left;
  if (rise < 1) {
    const s = 0.88 + 0.12 * rise, w = W * s, h = H * s;
    box(ctx, (W - w) / 2, H * (1 - rise) + (H - h) / 2, w, h, u * 0.09 * (1 - rise));
    ctx.clip();
    ctx.translate(0, H * (1 - rise) * 0.5);
  }
  if (!bare) background(ctx, th, g.back, age, W, H * 1.5, g.bg2);
  ctx.translate(W * g.x, H * g.y);
  ctx.scale(g.size, g.size);
  if (g.tilt) { // leans as if seen from the side, and drifts a little
    const a = g.tilt * (1 + 0.15 * Math.sin(age * 0.9));
    ctx.transform(1 - 0.1 * Math.abs(a), -0.13 * a, 0.05 * a, 1, 0, 0);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (DRAW[g.tpl]) DRAW[g.tpl](ctx, g, th, u, age, H * 0.62, image);
  else drawItems(ctx, g.recipe || TEMPLATES[g.tpl].recipe, g, th, u, age, image);
  ctx.restore();
}
