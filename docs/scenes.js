// Motion scenes: full-screen animated graphics that cover the video for a moment while the voice goes on.
// A scene is a graphic { tpl, theme, color, text, sub, lines, icon, values, graph, image, tilt, y, size, start, end, behind }.
import { alpha, iconPath, setFont } from "./draw.js?v=8";

export const THEMES = {
  green: { label: "Neon green", base: "#050a07", glow: ["#19f58a", "#0b8f6a"], accent: "#2dff9a", ink: "#ffffff", soft: "#9fb5a9", panel: "#0e1712" },
  purple: { label: "Purple", base: "#0a0614", glow: ["#8b3dff", "#e03bd0"], accent: "#b987ff", ink: "#ffffff", soft: "#b3a8c9", panel: "#171024" },
  blue: { label: "Blue", base: "#040914", glow: ["#1f6bff", "#13c8ff"], accent: "#4fa8ff", ink: "#ffffff", soft: "#9fb0c9", panel: "#0d1626" },
  light: { label: "Light", base: "#f7f6ff", glow: ["#c4b5ff", "#ffc9a8"], accent: "#5b3df5", ink: "#15131f", soft: "#676379", panel: "#ffffff", light: true },
};

/** fields: which settings the editor shows. captions: whether spoken captions stay on over the scene. */
export const TEMPLATES = {
  kinetic: { label: "Bold text", fields: ["text"], captions: false, start: { text: "Attention\nis expensive" } },
  search: { label: "AI search bar", fields: ["text", "sub"], captions: false, start: { text: "How do I get more clients?", sub: "Ask anything" } },
  stat: { label: "Big number", fields: ["text", "sub"], captions: true, start: { text: "50%", sub: "more reach" } },
  orbit: { label: "Floating icons", fields: ["text", "icon", "image", "icons"], captions: true, start: { text: "", icon: "rocket", icons: ["mail", "play", "message-circle", "users", "trending-up", "globe"] } },
  chart: { label: "Chart", fields: ["text", "values", "graph"], captions: true, start: { text: "Growth", values: "10, 24, 38, 70", graph: "bars", tilt: 0.5 } },
  price: { label: "Price card", fields: ["text", "sub", "lines"], captions: true, start: { text: "₹999", sub: "Starter plan", lines: "First feature\nSecond feature\nThird feature" } },
  checklist: { label: "Checklist", fields: ["text", "lines"], captions: true, start: { text: "Before you post", lines: "Strong hook\nClear captions\nOne call to action" } },
  phone: { label: "Phone chat", fields: ["text", "lines", "sub"], captions: false, start: { text: "Customer", lines: "Hi, is this available?\n> Yes, it is!\nGreat, I want two", sub: "New order received" } },
  nodes: { label: "Connected nodes", fields: ["text", "lines"], captions: true, start: { text: "Too many tools", lines: "Email\nSheets\nChat\nCRM\nAds\nNotes" } },
  screen: { label: "App screen", fields: ["text", "image"], captions: true, start: { text: "Your app", tilt: 0.5 } },
};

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

function background(ctx, th, color, t, W, H) {
  ctx.fillStyle = th.base;
  ctx.fillRect(0, 0, W, H);
  const big = Math.max(W, H);
  [[0.12, 0.06, color, 0.6], [0.95, 0.5, th.glow[0], 0.62], [0.35, 0.68, th.glow[1], 0.4]].forEach(([x, y, c, a], i) => {
    const cx = W * (x + 0.08 * Math.sin(t * 0.7 + i * 2)), cy = H * (y + 0.05 * Math.cos(t * 0.6 + i));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, big * (th.light ? 0.45 : 0.34));
    g.addColorStop(0, alpha(c, a));
    g.addColorStop(0.45, alpha(c, a * 0.25)); // bright core, quick fall to dark
    g.addColorStop(1, alpha(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  const step = Math.min(W, H) / 12; // a faint grid, stronger near the middle
  ctx.strokeStyle = alpha(th.ink, th.light ? 0.05 : 0.045);
  ctx.lineWidth = Math.max(1, step * 0.015);
  ctx.beginPath();
  for (let x = (W % step) / 2; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = (t * step * 0.25) % step; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
}

function panel(ctx, th, color, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = th.light ? "rgba(60,40,140,0.22)" : alpha(color, 0.45);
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
        if (last) { ctx.shadowColor = alpha(g.color, th.light ? 0.3 : 0.75); ctx.shadowBlur = sizes[i] * 0.35; }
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
    const words = (typed || g.sub).split(" "), rows = [""];
    for (const word of words) {
      const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > w - pad * 2 && rows.at(-1)) rows.push(word); else rows[rows.length - 1] = next;
    }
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
    ctx.strokeStyle = th.light ? "#fff" : th.base;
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
    } else icon(ctx, g.icon, 0, 0, c * 0.52, th.light ? "#fff" : th.base);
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
        icon(ctx, "check", 0, 0, s * 0.75, th.light ? "#fff" : th.base);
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
    icon(ctx, "users", -w / 2 + pad + w * 0.06, -h / 2 + h * 0.095, w * 0.065, th.light ? "#fff" : th.base);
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
      const rows = [""];
      for (const word of raw.replace(/^>\s*/, "").split(" ")) {
        const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
        if (rows.at(-1) && ctx.measureText(next).width > w * 0.62) rows.push(word); else rows[rows.length - 1] = next;
      }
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
        ctx.fillStyle = mine ? (th.light ? "#fff" : th.base) : th.ink;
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
      ctx.fillStyle = main ? (th.light ? "#fff" : th.base) : th.ink;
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

/** Paint a scene. It rises in as a rounded sheet and fades out. image: the picture for "screen", if any. */
export function drawScene(ctx, g, t, W, H, image) {
  const age = t - g.start, th = THEMES[g.theme], u = Math.min(W, H), rise = out(age / 0.38), left = clamp((g.end - t) / 0.2);
  ctx.save();
  ctx.globalAlpha = left;
  if (rise < 1) {
    const s = 0.88 + 0.12 * rise, w = W * s, h = H * s;
    box(ctx, (W - w) / 2, H * (1 - rise) + (H - h) / 2, w, h, u * 0.09 * (1 - rise));
    ctx.clip();
    ctx.translate(0, H * (1 - rise) * 0.5);
  }
  background(ctx, th, g.color, age, W, H * 1.5);
  ctx.translate(W / 2, H * g.y);
  ctx.scale(g.size, g.size);
  if (g.tilt) { // leans as if seen from the side, and drifts a little
    const a = g.tilt * (1 + 0.15 * Math.sin(age * 0.9));
    ctx.transform(1 - 0.1 * Math.abs(a), -0.13 * a, 0.05 * a, 1, 0, 0);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  DRAW[g.tpl](ctx, g, th, u, age, H * 0.62, image);
  ctx.restore();
}
