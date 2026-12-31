// What happens at a cut: blends the last picture of one clip into the next clip.

export const TRANSITIONS = {
  zoom: "Zoom", whip: "Whip", flash: "Flash", fade: "Fade", slide: "Slide", circle: "Circle", glitch: "Glitch",
  blur: "Soft blur", push: "Slow push", // the calm ones
};

const next = document.createElement("canvas"), nextCtx = next.getContext("2d");
const thin = document.createElement("canvas"), thinCtx = thin.getContext("2d");
const tintCanvas = document.createElement("canvas"), tintCtx = tintCanvas.getContext("2d");
const ease = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);

/** ctx already shows the new clip; still is the old clip's last frame; p goes 0..1. */
export function drawTransition(ctx, type, still, p, W, H, color, recipe) {
  if (next.width !== W || next.height !== H) { next.width = W; next.height = H; }
  nextCtx.drawImage(ctx.canvas, 0, 0);
  if (recipe) return drawMix(ctx, recipe, still, p, W, H);
  const e = ease(p);
  const scaled = (img, k, a = 1) => {
    ctx.globalAlpha = a;
    ctx.drawImage(img, (W - W * k) / 2, (H - H * k) / 2, W * k, H * k);
  };
  ctx.save();
  if (type === "zoom") { // push into the old picture, land out of the new one
    const old = p < 0.4, img = old ? still : next, k = old ? 1 + (p / 0.4) ** 2 * 0.7 : 1 + 0.6 * (1 - (p - 0.4) / 0.6) ** 3;
    scaled(img, k);
    for (let i = 1; i <= 3; i++) scaled(img, k + (k - 1) * 0.12 * i, 0.3); // streaks towards the edges
  } else if (type === "whip" || type === "slide") {
    const [dx, dy] = type === "whip" ? [W, 0] : [0, H];
    ctx.drawImage(still, -dx * e, -dy * e);
    ctx.drawImage(next, dx * (1 - e), dy * (1 - e));
    if (type === "whip") { // squeeze sideways and stretch back: a cheap motion blur
      const w = Math.max(24, Math.round(W * (1 - 0.96 * Math.sin(Math.PI * p))));
      thin.width = w;
      thin.height = H;
      thinCtx.imageSmoothingQuality = "high"; // no stairs in the smear
      thinCtx.drawImage(ctx.canvas, 0, 0, w, H);
      ctx.drawImage(thin, 0, 0, W, H);
    }
  } else if (type === "flash") {
    if (p < 0.15) ctx.drawImage(still, 0, 0);
    ctx.globalAlpha = p < 0.15 ? p / 0.15 : (1 - (p - 0.15) / 0.85) ** 1.6;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
  } else if (type === "fade") {
    ctx.globalAlpha = 1 - e;
    ctx.drawImage(still, 0, 0);
  } else if (type === "blur") { // both pictures out of focus in the middle
    const far = Math.sin(Math.PI * p) * Math.min(W, H) * 0.022;
    ctx.filter = `blur(${far.toFixed(1)}px)`;
    scaled(next, 1.03 + 0.02 * (1 - e));
    scaled(still, 1.03 + 0.02 * e, 1 - e);
    ctx.filter = "none";
    if (p > 0.85) scaled(next, 1, (p - 0.85) / 0.15);
    else if (p < 0.15) scaled(still, 1, 1 - p / 0.15);
  } else if (type === "push") { // the old picture goes slower than the new one, which lies over it
    ctx.drawImage(still, -W * 0.3 * e, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${0.45 * e})`;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(next, W * (1 - e), 0);
  } else if (type === "circle") {
    ctx.drawImage(still, 0, 0);
    const r = Math.hypot(W, H) / 2 * e;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, r, 0, 7);
    ctx.save();
    ctx.clip();
    ctx.drawImage(next, 0, 0);
    ctx.restore();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.min(W, H) * 0.012 * (1 - p);
    ctx.stroke();
  } else if (type === "glitch") {
    const step = Math.floor(p * 9), rand = (n) => { const v = Math.sin((n + step * 31.7) * 127.1) * 43758.5; return v - Math.floor(v); };
    const img = rand(99) > p ? still : next, force = 1 - p;
    ctx.drawImage(img, 0, 0);
    for (let i = 0; i < 9; i++) {
      const y = Math.floor(rand(i) * H), h = Math.min(H - y, Math.ceil((0.02 + rand(i + 20) * 0.1) * H)), dx = (rand(i + 40) - 0.5) * W * 0.3 * force;
      ctx.drawImage(img, 0, y, W, h, dx, y, W, h);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.45 * force;
      ctx.fillStyle = i % 2 ? "#ff003c" : "#00e5ff";
      ctx.fillRect(dx, y, W, h * 0.5);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

// ---------- transitions made from pasted code (see recipe.js) ----------
const EASES = { linear: (p) => p, in: (p) => p ** 3, out: (p) => 1 - (1 - p) ** 3, inout: ease, back: (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2 };
/** Where a list of values is at p: they are spread evenly from 0 to 1. */
function along(values, p, rest) {
  if (!values) return rest;
  const at = Math.min(1, Math.max(0, p)) * (values.length - 1), i = Math.min(values.length - 2, Math.floor(at));
  return values.length === 1 ? values[0] : values[i] + (values[i + 1] - values[i]) * (at - i);
}
function squeeze(source, w, h) { // drawn small and stretched back it looks blurred, in every browser
  thin.width = Math.max(4, Math.round(w));
  thin.height = Math.max(4, Math.round(h));
  thinCtx.drawImage(source, 0, 0, thin.width, thin.height);
  return thin;
}
function maskPath(ctx, { shape, count }, e, W, H) {
  const n = Math.round(count);
  ctx.beginPath();
  if (shape === "left") ctx.rect(W * (1 - e), 0, W, H);
  else if (shape === "right") ctx.rect(0, 0, W * e, H);
  else if (shape === "up") ctx.rect(0, H * (1 - e), W, H);
  else if (shape === "down") ctx.rect(0, 0, W, H * e);
  else if (shape === "diagonal") { const x = (W + H) * e; ctx.moveTo(0, 0); ctx.lineTo(x, 0); ctx.lineTo(x - H, H); ctx.lineTo(-H, H); }
  else if (shape === "circle") ctx.arc(W / 2, H / 2, (Math.hypot(W, H) / 2) * e, 0, 7);
  else if (shape === "diamond") { const r = ((W + H) / 2) * e; ctx.moveTo(W / 2, H / 2 - r); ctx.lineTo(W / 2 + r, H / 2); ctx.lineTo(W / 2, H / 2 + r); ctx.lineTo(W / 2 - r, H / 2); }
  else if (shape === "blinds") for (let i = 0; i < n; i++) ctx.rect((W / n) * i, 0, (W / n) * e, H);
  else {
    const s = Math.max(W, H) / n, cols = Math.ceil(W / s), rows = Math.ceil(H / s);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = Math.min(1, Math.max(0, e * 2 - (x + y) / (cols + rows - 2 || 1))), d = (s * (1 - k)) / 2;
      if (k) ctx.rect(x * s + d - 0.5, y * s + d - 0.5, s * k + 1, s * k + 1);
    }
  }
  ctx.closePath();
}
function drawMix(ctx, r, still, p, W, H) {
  const e = EASES[r.ease](p), calm = Math.sin(Math.PI * p), rand = (n) => { const v = Math.sin((n + Math.floor(p * 12) * 31.7) * 127.1) * 43758.5; return v - Math.floor(v); };
  const picture = (img, m) => {
    const blur = along(m.blur, e, 0), s = along(m.scale, e, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, along(m.opacity, e, 1)));
    ctx.translate(W * (0.5 + along(m.x, e, 0)), H * (0.5 + along(m.y, e, 0)));
    ctx.rotate((along(m.rotate, e, 0) * Math.PI) / 180);
    ctx.scale(s, s);
    ctx.drawImage(blur > 0.02 ? squeeze(img, W * (1 - blur) ** 3 * 0.25 + 8, H * (1 - blur) ** 3 * 0.25 + 8) : img, -W / 2, -H / 2, W, H);
    ctx.restore();
  };
  ctx.save();
  ctx.fillStyle = r.background;
  ctx.fillRect(0, 0, W, H);
  if (r.shake) ctx.translate((rand(1) - 0.5) * W * 0.12 * r.shake * calm, (rand(2) - 0.5) * W * 0.12 * r.shake * calm);
  if (r.mask) {
    picture(still, r.old);
    ctx.save();
    maskPath(ctx, r.mask, Math.min(1, Math.max(0, e)), W, H);
    ctx.clip();
    picture(next, r.new);
    ctx.restore();
  } else if (r.panels && !Object.keys(r.old).length && !Object.keys(r.new).length) picture(p < 0.5 ? still : next, {}); // the sheets hide the change
  else if (r.top === "old") { picture(next, r.new); picture(still, r.old); } else { picture(still, r.old); picture(next, r.new); }
  ctx.restore();
  ctx.save();
  if (r.smear) {
    const k = 1 - 0.97 * r.smear * calm;
    ctx.drawImage(r.smearWay === "upright" ? squeeze(ctx.canvas, W, H * k) : squeeze(ctx.canvas, W * k, H), 0, 0, W, H);
  }
  if (r.slices) for (let i = 0; i < 10; i++) {
    const y = Math.floor(rand(i) * H * 0.95), h = Math.max(2, Math.floor((0.02 + rand(i + 20) * 0.08) * H));
    ctx.drawImage(ctx.canvas, 0, y, W, h, (rand(i + 40) - 0.5) * W * 0.5 * r.slices * calm, y, W, h);
  }
  if (r.split * calm > 0.02) {
    const d = W * 0.03 * r.split * calm, copy = squeeze(ctx.canvas, W / 2, H / 2);
    ctx.globalCompositeOperation = "lighten";
    for (const [tint, dx] of [["#ff0033", -d], ["#00d5ff", d]]) {
      tintCanvas.width = copy.width;
      tintCanvas.height = copy.height;
      tintCtx.drawImage(copy, 0, 0);
      tintCtx.globalCompositeOperation = "multiply";
      tintCtx.fillStyle = tint;
      tintCtx.fillRect(0, 0, copy.width, copy.height);
      tintCtx.globalCompositeOperation = "source-over";
      ctx.drawImage(tintCanvas, dx, 0, W, H);
    }
    ctx.globalCompositeOperation = "source-over";
  }
  if (r.panels) {
    const n = r.panels.colors.length, side = r.panels.from === "left" || r.panels.from === "right", L = side ? W : H, across = side ? H : W, lean = r.panels.slant * across;
    const wide = L + Math.abs(lean), way = r.panels.from === "right" || r.panels.from === "down" ? -1 : 1;
    r.panels.colors.forEach((c, i) => { // each sheet covers the whole picture in the middle of its way
      const q = (p - i * 0.06) / (1 - (n - 1) * 0.06), at = ease(Math.min(1, Math.max(0, q))) * 2 - 1; // -1 before, 0 covering, 1 gone
      const a = (L - wide) / 2 + at * wide * way;
      ctx.fillStyle = c;
      ctx.beginPath();
      for (const [u, v] of [[a, 0], [a + wide, 0], [a + wide, 1], [a, 1]]) ctx.lineTo(...(side ? [u + lean * (v - 0.5), v * across] : [v * across, u + lean * (v - 0.5)]));
      ctx.fill();
    });
  }
  if (r.flash) {
    ctx.globalAlpha = r.flash.strength * Math.max(0, 1 - Math.abs(p - r.flash.at) / (r.flash.width / 2)) ** 1.3 * Math.min(1, (1 - p) * 6);
    ctx.fillStyle = r.flash.color;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
