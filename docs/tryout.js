// How a pasted look plays before it is saved, in the editor and in the After Effects panel.
import { captionAt, chunkWords } from "./core.js?v=25";
import { drawCaption } from "./draw.js?v=25";
import { drawMove } from "./moves.js?v=25";
import { styleOf } from "./recipe.js?v=25";
import { drawScene } from "./scenes.js?v=25";
import { grader } from "./grade.js?v=25";
import { drawTransition } from "./transitions.js?v=25";

const words = "This is how your words look".split(" ").map((word, i) => ({ word, start: 0.15 + i * 0.3, end: 0.4 + i * 0.3 }));
/** r: a checked recipe. a and b: two pictures of W by H to show it on. It repeats by itself as t goes on. */
export function drawTry(g, r, t, W, H, a, b) {
  if (r.kind === "scene") {
    drawScene(g, { tpl: "try", size: 1, tilt: 0, x: 0.5, y: 0.5, start: 0, end: 3.3, bg: r.bg, bg2: r.bg2, color: r.color, back: r.back, recipe: r }, t % 3.4, W, H, null);
  } else if (r.kind === "transition") {
    const q = t % 2.2, back = Math.floor(t / 2.2) % 2, p = (q - 0.8) / 0.55;
    g.drawImage(p < 0 === !back ? a : b, 0, 0);
    if (p >= 0 && p < 1) drawTransition(g, "", back ? b : a, p, W, H, "#ffffff", r);
  } else if (r.kind === "grade") {
    const p = t % 4 < 2.6 ? 0 : 0.5 - 0.5 * Math.cos(((t % 4 - 2.6) / 1.4) * Math.PI * 2); // now and then the old colours come back from the left
    g.drawImage(grader()?.draw(b, r, { split: p > 0.01 ? p : -1, seed: Math.floor(t * 24) }) || b, 0, 0);
  } else if (r.kind === "text") {
    g.drawImage(a, 0, 0);
    drawMove(g, r, { text: "Your\ntext", x: 0.5, y: 0.5, size: W * 0.22 }, t % 2.8, W, H, 2.8);
  } else {
    g.drawImage(a, 0, 0);
    const at = captionAt(chunkWords(words, Math.round(r.maxWords)), t % 2.6);
    if (at) drawCaption(g, at, { ...styleOf(r), scale: 1, x: 0.5, y: r.y || 0.72 }, W, H, t % 2.6);
  }
}
