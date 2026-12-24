// Text animations, for titles in the editor and for text layers in After Effects. Each one is only numbers: how a letter, word or line differs from
// its place at the start. after-effects/host.jsx makes a text animator of them, and drawMove() draws the same thing.
// x, y and blur are parts of the font size; tracking is in thousandths of it. each: seconds between one letter (or word) and the next.
import { graphemes } from "./core.js?v=17";

export const MOVES = {
  rise: { label: "Rise", by: "words", ease: "out", dur: 0.6, each: 0.09, from: { y: 0.8, opacity: 0 } },
  letters: { label: "Letter by letter", by: "letters", ease: "out", dur: 0.45, each: 0.035, from: { y: 0.5, opacity: 0 } },
  type: { label: "Typewriter", by: "letters", ease: "step", dur: 0.05, each: 0.06, from: { opacity: 0 } },
  pop: { label: "Pop", by: "words", ease: "back", dur: 0.45, each: 0.12, from: { scale: 0, opacity: 0 } },
  punch: { label: "Punch in", by: "words", ease: "out", dur: 0.4, each: 0.14, from: { scale: 260, opacity: 0 } },
  blur: { label: "Blur in", by: "letters", ease: "out", dur: 0.7, each: 0.04, from: { blur: 0.35, opacity: 0 } },
  drop: { label: "Drop and bounce", by: "letters", ease: "bounce", dur: 0.9, each: 0.05, from: { y: -1.6, opacity: 0 } },
  slide: { label: "Slide in", by: "lines", ease: "out", dur: 0.7, each: 0.15, from: { x: -2.5, opacity: 0 } },
  spin: { label: "Spin in", by: "letters", ease: "back", dur: 0.6, each: 0.05, from: { rotate: -120, scale: 20, opacity: 0 } },
  wide: { label: "Close together", by: "all", ease: "out", dur: 1.1, each: 0, from: { tracking: 500, opacity: 0 } },
  fade: { label: "Soft fade", by: "words", ease: "out", dur: 0.9, each: 0.12, from: { opacity: 0 } },
  wave: { label: "Wave", by: "letters", ease: "out", loop: true, dur: 1.4, each: 0, from: { y: 0.14 } },
};

const clamp = (v) => Math.min(1, Math.max(0, v));
const LEFT = {
  out: (x) => (1 - x) ** 3,
  back: (x) => -(2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2),
  bounce: (x) => 1 - (x < 1 / 2.75 ? 7.5625 * x * x : x < 2 / 2.75 ? 7.5625 * (x - 1.5 / 2.75) ** 2 + 0.75 : x < 2.5 / 2.75 ? 7.5625 * (x - 2.25 / 2.75) ** 2 + 0.9375 : 7.5625 * (x - 2.625 / 2.75) ** 2 + 0.984375),
  step: (x) => (x > 0 ? 0 : 1),
};
/** How far part i of n still is from its place: 1 at the start, 0 when it has arrived. The same sums are in after-effects/host.jsx. */
export function amount(m, i, n, t, end) {
  const s = Math.min(m.each, 1.5 / n);
  if (m.loop) return Math.sin(2 * Math.PI * (t / m.dur) - i * 0.6);
  let a = LEFT[m.ease](clamp((t - i * s) / m.dur));
  const e = m.out ? (t - (end - m.dur - (n - 1) * s) - i * s) / m.dur : 0;
  if (e > 0) a = m.ease === "step" ? 1 : Math.min(1, e) ** 3;
  return a;
}

/** Draws animated text. o: { text, x, y (middle, 0 to 1), size (of the letters, in pixels), font (CSS name), weight, italic, color, shadow }. t and end count from its start. */
export function drawMove(ctx, m, o, t, W, H, end) {
  const { size } = o, lines = o.text.split("\n").map((l) => l.split(/\s+/).filter(Boolean)), f = m.from;
  ctx.save();
  ctx.font = `${o.italic ? "italic " : ""}${o.weight || 700} ${size}px ${o.font || '"Inter Tight"'}, Poppins, sans-serif`;
  ctx.fillStyle = o.color || "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (o.shadow) { ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = size * 0.18; ctx.shadowOffsetY = size * 0.03; }
  const count = m.by === "all" ? 1 : m.by === "lines" ? lines.length : m.by === "words" ? lines.flat().length : lines.flat().reduce((n, w) => n + graphemes(w).length, 0);
  let word = 0, letter = 0;
  lines.forEach((words, l) => {
    const line = words.join(" "), y = H * o.y + (l - (lines.length - 1) / 2) * size * 1.05 + size * 0.35, mid = graphemes(line).length / 2;
    let x = W * o.x - ctx.measureText(line).width / 2, nth = 0;
    for (const w of words) {
      const wide = ctx.measureText(w).width, wx = x + wide / 2;
      let before = "";
      for (const c of graphemes(w)) {
        const from = ctx.measureText(before).width, cw = ctx.measureText(before + c).width - from, cxx = x + from + cw / 2; // with the kerning of the whole word
        const a = amount(m, { all: 0, lines: l, words: word, letters: letter }[m.by], count, t, end);
        const cx = { all: W * o.x, lines: W * o.x, words: wx, letters: cxx }[m.by], cy = m.by === "all" ? H * o.y : y - size * 0.35, k = f.scale === undefined ? 1 : Math.max(0, 1 + (f.scale / 100 - 1) * a);
        ctx.save();
        ctx.globalAlpha *= f.opacity === undefined ? 1 : clamp(1 + (f.opacity / 100 - 1) * a);
        if (f.blur && a > 0.01) ctx.filter = `blur(${f.blur * size * a * 0.4}px)`;
        ctx.translate(cx + (f.x || 0) * size * a, cy + (f.y || 0) * size * a);
        ctx.rotate(((f.rotate || 0) * a * Math.PI) / 180);
        ctx.scale(k, k);
        if (ctx.globalAlpha > 0.003 && k > 0.003) ctx.fillText(c, cxx - cx + ((f.tracking || 0) / 1000) * size * a * (nth + 0.5 - mid), y - cy);
        ctx.restore();
        before += c;
        letter++;
        nth++;
      }
      x += wide + ctx.measureText(" ").width;
      nth++;
      word++;
    }
  });
  ctx.restore();
}
