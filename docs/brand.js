// The brand kit: logo, colour and font, given once and kept in this browser. Every new edit takes them.
import { FONTS } from "./draw.js?v=32";

const KEY = "ai-video-editor-brand";
export const brand = { on: false, name: "", color: "", font: "", logo: "", where: "corner" };
try { Object.assign(brand, JSON.parse(localStorage.getItem(KEY))); } catch { /* nothing kept, or not readable */ }
let picture = null;
function readLogo() {
  picture = null;
  if (!/^data:image\/png;base64,/.test(brand.logo)) return Promise.resolve();
  const img = new Image();
  return new Promise((done) => {
    img.onload = () => { picture = img; done(); };
    img.onerror = () => done();
    img.src = brand.logo;
  });
}
readLogo();
function put(k, v) {
  brand[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(brand)); } catch { /* private window: until the page is closed */ }
}
/** What Claude is told, or nothing. */
export const brandForClaude = () => (brand.on ? { name: brand.name, color: brand.color, font: brand.font } : null);
/** The settings of a video that the brand decides. */
export const brandLook = (always = false) => (brand.on || always ? { ...(brand.color && { highlight: brand.color }), ...(brand.font && { font: brand.font }), logo: brand.logo ? brand.where : "" } : {});

/** The logo on the finished picture. where: "corner" all the time, "end" large in the last seconds. */
export function drawLogo(ctx, where, t, total, W, H) {
  if (!picture || !where) return;
  const u = Math.min(W, H), last = t - (total - 2.4), end = where === "end", tall = H > W;
  if (end && last < 0) return;
  const k = Math.min((end ? 0.42 : 0.17) * u / picture.width, (end ? 0.16 : 0.075) * u / picture.height), w = picture.width * k, h = picture.height * k, a = end ? Math.min(1, last / 0.5) : 1;
  ctx.save();
  ctx.globalAlpha = (1 - (1 - a) ** 3) * (end ? 1 : 0.92);
  ctx.shadowColor = "rgba(0,0,0,.35)";
  ctx.shadowBlur = u * 0.012;
  ctx.drawImage(picture, end ? (W - w) / 2 : W - w - 0.05 * u, end ? H * 0.13 : (tall ? 0.075 * H : 0.05 * u), w, h);
  ctx.restore();
}

/** The logo as a small PNG, with the empty edges cut off. */
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  g.drawImage(img, 0, 0, c.width, c.height);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let l = c.width, t = c.height, r = -1, b = -1;
  for (let y = 0, i = 3; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) if (data[i] > 12) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = y; }
  if (r < 0) throw new Error("This logo is empty.");
  const o = document.createElement("canvas");
  o.width = r - l + 1;
  o.height = b - t + 1;
  o.getContext("2d").drawImage(c, -l, -t);
  return o.toDataURL("image/png");
}

/** The fields for the settings. line(name, input) and tick(on, change) as in menu.js; use(): put the brand on the open video. */
export function brandPage(line, tick, use) {
  const make = (tag, o) => Object.assign(document.createElement(tag), o);
  const name = make("input", { type: "text", value: brand.name, maxLength: 60, placeholder: "Rinipo" });
  name.onchange = () => put("name", name.value.trim());
  const color = make("input", { type: "color", value: brand.color || "#ffd21f" });
  color.oninput = () => put("color", color.value);
  const font = make("select", {});
  font.append(new Option("The style's own", ""), ...Object.entries(FONTS).map(([k, f]) => new Option(f.label || f.name || (Array.isArray(f) ? f[0] : k), k)));
  font.value = brand.font;
  font.onchange = () => put("font", font.value);
  const where = make("select", {});
  where.append(new Option("Small in the corner", "corner"), new Option("Large at the end", "end"));
  where.value = brand.where;
  where.onchange = () => put("where", where.value);
  const shown = make("img", { alt: "Your logo", hidden: !brand.logo, src: brand.logo || "data:," });
  shown.style.cssText = "max-width:120px;max-height:60px;background:#777;padding:6px;border-radius:6px";
  const note = make("p", { className: "hint", textContent: "A PNG with a see-through background looks best." });
  const file = make("input", { type: "file", accept: "image/*" });
  file.onchange = async () => {
    try {
      put("logo", await shrink(file.files[0]));
      await readLogo();
      shown.src = brand.logo;
      shown.hidden = false;
      note.textContent = "The logo is kept in this app.";
    } catch (err) { note.textContent = err instanceof Error && /empty/.test(err.message) ? err.message : "This picture can't be opened."; }
  };
  const now = make("button", { className: "btn", textContent: "Put it on this video now" });
  now.onclick = () => { if (!brand.color) put("color", color.value); use(); };
  const on = tick(brand.on, (v) => { if (v && !brand.color) put("color", color.value); put("on", v); });
  return [line("Use my brand in every new edit", on), line("Name", name), line("Colour", color), line("Font", font), line("Logo", file), shown, note, line("Where the logo stands", where), now];
}
