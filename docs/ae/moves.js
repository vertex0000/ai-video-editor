// Text animations for text that is already in After Effects. Each one is only numbers: how a letter, word or line differs from
// its place at the start. after-effects/host.jsx makes a text animator of them, and drawMove() shows the same thing here.
// x, y and blur are parts of the font size; tracking is in thousandths of it. each: seconds between one letter (or word) and the next.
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

/** The preview: lines of text in the middle of the picture. */
export function drawMove(ctx, m, text, t, W, H, end) {
  const size = W * 0.25, lines = text.split("\n").map((l) => l.split(" ")), f = m.from;
  ctx.save();
  ctx.font = `700 ${size}px "Inter Tight", sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const count = m.by === "all" ? 1 : m.by === "lines" ? lines.length : m.by === "words" ? lines.flat().length : lines.flat().join("").length;
  let word = 0, letter = 0;
  lines.forEach((words, l) => {
    const line = words.join(" "), y = H * 0.5 + (l - (lines.length - 1) / 2) * size * 1.05 + size * 0.35;
    let x = W / 2 - ctx.measureText(line).width / 2;
    const mid = line.length / 2;
    let nth = 0;
    for (const w of words) {
      const wide = ctx.measureText(w).width, wx = x + wide / 2;
      for (const c of w) {
        const cw = ctx.measureText(c).width, i = { all: 0, lines: l, words: word, letters: letter }[m.by], a = amount(m, i, count, t, end);
        const cx = { all: W / 2, lines: W / 2, words: wx, letters: x + cw / 2 }[m.by], cy = m.by === "all" ? H / 2 : y - size * 0.35, k = f.scale === undefined ? 1 : Math.max(0, 1 + (f.scale / 100 - 1) * a);
        ctx.save();
        ctx.globalAlpha = f.opacity === undefined ? 1 : clamp(1 - a);
        if (f.blur && a > 0.01) ctx.filter = `blur(${f.blur * size * a * 0.4}px)`;
        ctx.translate(cx + (f.x || 0) * size * a, cy + (f.y || 0) * size * a);
        ctx.rotate(((f.rotate || 0) * a * Math.PI) / 180);
        ctx.scale(k, k);
        ctx.fillText(c, x + cw / 2 - cx + ((f.tracking || 0) / 1000) * size * a * (nth + 0.5 - mid), y - cy);
        ctx.restore();
        x += cw;
        letter++;
        nth++;
      }
      x += ctx.measureText(" ").width;
      nth++;
      word++;
    }
  });
  ctx.restore();
}
