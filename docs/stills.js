// Pictures of the finished edit for the reviewer: both sides of the cuts, and moments with captions and graphics.
import { clipStart } from "./core.js?v=32";

const MOST_CUTS = 9, MOST_MOMENTS = 10, WIDE = 250;

/** The cuts that need a look most, and one moment of every kind of graphic: [{ t, name }], t on the timeline. */
export function momentsOf(P, captions, jumps) {
  const spread = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]));
  const ends = P.clips.slice(1).map((c, i) => ({ c, i: i + 1, before: P.clips[i] })).filter(({ c, before }) => Math.abs(before.e - c.s) > 0.05);
  const isJump = ({ c }) => jumps.some((j) => Math.abs(j - c.s) < 0.05);
  const first = spread(ends.filter(isJump), MOST_CUTS), rest = spread(ends.filter((o) => !isJump(o)), Math.max(0, MOST_CUTS - first.length));
  const cuts = (rest.length ? [...first, ...rest] : first).sort((a, b) => a.i - b.i).flatMap((o, n) => {
    const t = clipStart(P.clips, o.i);
    return [{ t: Math.max(0, t - 0.05), name: `cut ${n + 1} before` }, { t: t + (o.c.tr ? P.trLen + 0.05 : 0.05), name: `cut ${n + 1} after${isJump(o) ? ", eased" : ""}` }];
  });
  const things = spread(P.graphics.filter((g) => !g.sound && !g.off), 7).map((g) => ({ t: g.start + (g.end - g.start) * 0.6, name: g.roll ? "clip" : g.tpl ? "scene" : g.icon ? "icon" : "big word" }));
  const caps = spread(captions, MOST_MOMENTS - things.length).map((c) => ({ t: c.start + (c.end - c.start) * 0.6, name: "caption" }));
  return [...cuts, ...[...things, ...caps].sort((a, b) => a.t - b.t)];
}

/** One picture of every shot, when its words are there. beats: as in the plan, for their positions. */
export const shotsOf = (P, beats) => P.graphics.filter((g) => g.tpl === "shot" && !g.off && !P.graphics.some((s) => s.tpl && s.tpl !== "shot" && !s.off && s.start <= g.start + 0.1 && s.end >= g.end - 0.1)).map((g) => ({ t: Math.max(g.start, g.end - (g.calm ? 0.45 : 0.12)), name: `${beats.findIndex((b) => g.from?.includes(`"words":${JSON.stringify(b.words)}`))}: ${g.design}` }));

/** Draw them on sheets. show(t): puts that moment on the canvas view. at(t): its time in the original video. Gives JPEGs as base64. */
export async function sheetsOf(list, view, show, at) {
  const w = WIDE, h = Math.round((view.height / view.width) * w), cols = 6, rows = h > w ? 3 : 6, sheets = [];
  for (let i = 0; i < list.length; i += cols * rows) {
    const part = list.slice(i, i + cols * rows), c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = cols * w;
    c.height = Math.ceil(part.length / cols) * (h + 22);
    g.font = "15px sans-serif";
    for (const [n, { t, name }] of part.entries()) {
      await show(t);
      const x = (n % cols) * w, y = Math.floor(n / cols) * (h + 22);
      g.drawImage(view, x, y + 22, w - 4, h);
      g.fillStyle = "#ffe14d";
      g.fillText(`${at(t).toFixed(2)}s ${name}`, x + 4, y + 16, w - 8);
    }
    sheets.push(c.toDataURL("image/jpeg", 0.72).split(",")[1]);
  }
  return sheets;
}
