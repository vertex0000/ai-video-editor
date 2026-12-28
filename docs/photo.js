// Gets a person's photo ready for a scene. A picture with a see-through background is used as it is; in others the
// person is cut out. Where there is neither, the whole picture is used, fading into the backdrop at its top.
import { loadPerson, cutOutPerson } from "./draw.js?v=22";

const canvasOf = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

/** Where the picture is not see-through, as { l, t, r, b } from 0 to 1, and the share of it that is solid. */
function solid(img) {
  const k = 200 / Math.max(img.width, img.height), c = canvasOf(img.width * k, img.height * k), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, c.width, c.height);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let l = c.width, t = c.height, r = 0, b = 0, n = 0;
  for (let y = 0, i = 3; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    if (data[i] < 40) continue;
    n++;
    l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = y + 1;
  }
  return { l: l / c.width, t: t / c.height, r: r / c.width, b: b / c.height, share: n / (c.width * c.height) };
}
function trimmed(img, { l, t, r, b }) {
  const c = canvasOf((r - l) * img.width, (b - t) * img.height);
  c.getContext("2d").drawImage(img, -l * img.width, -t * img.height);
  return c;
}

/** file -> a canvas for drawScene. whole: leave the background in. */
export async function preparePhoto(file, whole = false) {
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), full = canvasOf(img.width * k, img.height * k);
  full.getContext("2d").drawImage(img, 0, 0, full.width, full.height);
  img.close();
  const own = solid(full);
  if (!own.share) throw new Error("This picture is empty.");
  if (own.share < 0.97) return trimmed(full, own);
  if (!whole) {
    try {
      await loadPerson();
      const person = cutOutPerson(full, true), found = solid(person);
      if (found.share > 0.06) return trimmed(person, found);
    } catch (err) { console.error(err); } // without the AI the whole picture is used
  }
  const g = full.getContext("2d"), fade = g.createLinearGradient(0, 0, 0, full.height * 0.22);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = fade;
  g.fillRect(0, 0, full.width, full.height * 0.22);
  full.wide = true;
  return full;
}

/** A small copy for Claude to look at. */
export function previewOf(photo) {
  const k = Math.min(1, 480 / Math.max(photo.width, photo.height)), c = canvasOf(photo.width * k, photo.height * k);
  c.getContext("2d").drawImage(photo, 0, 0, c.width, c.height);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("Couldn't read that photo."))), "image/png"));
}
