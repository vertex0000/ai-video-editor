// The pictures on icon cards: coloured ones (emoji:lion), app logos (logo:instagram), and ones that Claude drew for a video.
// A drawing is only shapes, colours and numbers. Everything in it is checked here again; it is never read as HTML or SVG code.
import { EMOJI, LOGOS } from "./pictures.js?v=33";
import { ICONS } from "./icons.js?v=33";

const images = new Map(); // name -> { image } once it is there
const BOX = 100;

/** The name for a person: "emoji:hot-beverage" -> "Hot beverage". */
export const artLabel = (name) => {
  if (name === "drawn") return "Drawn by Claude";
  const key = name.replace(/^(emoji|logo):/, "");
  return name.startsWith("logo:") ? LOGOS[key]?.[0] || key : key[0].toUpperCase() + key.slice(1).replaceAll("-", " ");
};
/** Every picture to choose from: { id: label }, the coloured ones first. */
export const allArt = () => Object.fromEntries([...Object.keys(EMOJI).map((k) => `emoji:${k}`), ...Object.keys(LOGOS).map((k) => `logo:${k}`), ...Object.keys(ICONS)].map((k) => [k, artLabel(k)]));
export const isPicture = (name = "") => name === "drawn" || (name.startsWith("emoji:") && Object.hasOwn(EMOJI, name.slice(6))) || (name.startsWith("logo:") && Object.hasOwn(LOGOS, name.slice(5)));

/** Fetch the coloured pictures that these graphics need. Resolves when all are there or have failed. */
export function loadArt(graphics) {
  const names = [...new Set(graphics.flatMap((g) => [g.icon, ...(g.recipe?.items || []).map((o) => o.art), ...(g.layers || []).map((o) => o.icon)]).filter((n) => n?.startsWith("emoji:") && isPicture(n)))];
  return Promise.all(names.map((name) => {
    if (!images.has(name)) {
      const o = { image: null };
      o.ready = (async () => {
        const got = await fetch(new URL(`./emoji/${name.slice(6)}.webp`, import.meta.url));
        if (!got.ok) throw new Error(`${got.status}`);
        o.image = await createImageBitmap(await got.blob());
      })().catch((err) => { console.warn(`Icon ${name}: ${err.message}`); images.delete(name); });
      images.set(name, o);
    }
    return images.get(name).ready;
  }));
}

const isColour = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
export const isPath = (d) => typeof d === "string" && d.length <= 1500 && /^\s*[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]+$/.test(d);
const drawings = new WeakMap(); // the shapes of a card -> [{ path, fill, stroke, width }]
function shapesOf(list) {
  if (!drawings.has(list)) drawings.set(list, list.slice(0, 24).filter((o) => o && isPath(o.d)).map((o) => ({
    path: new Path2D(o.d), fill: isColour(o.fill) || (Array.isArray(o.fill) && o.fill.length === 2 && o.fill.every(isColour)) ? o.fill : null,
    stroke: isColour(o.stroke) ? o.stroke : null, width: Math.min(20, Math.max(0.5, Number(o.width) || 4)),
  })).filter((o) => o.fill || o.stroke));
  return drawings.get(list);
}
const logos = {};

/** Paint the picture of card g with its middle at 0, 0 and this size. */
export function drawArt(ctx, g, size) {
  ctx.save();
  if (g.icon === "drawn") {
    ctx.scale(size / BOX, size / BOX);
    ctx.translate(-BOX / 2, -BOX / 2);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const o of Array.isArray(g.draw) ? shapesOf(g.draw) : []) {
      if (o.fill) {
        ctx.fillStyle = o.fill;
        if (Array.isArray(o.fill)) {
          const f = ctx.createLinearGradient(0, 0, 0, BOX);
          o.fill.forEach((c, i) => f.addColorStop(i, c));
          ctx.fillStyle = f;
        }
        ctx.fill(o.path);
      }
      if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.width; ctx.stroke(o.path); }
    }
  } else if (g.icon.startsWith("logo:")) {
    const key = g.icon.slice(5), [, colour, shape] = LOGOS[key], r = size * 0.23;
    const f = ctx.createLinearGradient(-size / 2, size / 2, size / 2, -size / 2);
    const all = key === "instagram" ? ["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5"] : [colour, colour];
    all.forEach((c, i) => f.addColorStop(i / (all.length - 1), c));
    ctx.fillStyle = f;
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 2, size, size, r);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = key === "snapchat" ? "#111111" : "#ffffff";
    const k = (size * 0.6) / 24;
    ctx.scale(k, k);
    ctx.translate(-12, -12);
    ctx.fill(logos[key] ||= new Path2D(shape));
  } else {
    const image = images.get(g.icon)?.image;
    if (image) ctx.drawImage(image, -size / 2, -size / 2, size, size);
  }
  ctx.restore();
}
