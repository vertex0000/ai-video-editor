// B-roll: another video that covers the picture while the speech goes on. The clips are muted and follow the playhead.
import { cropRect } from "./core.js?v=27";
import { once, seek } from "./media.js?v=27";

const pool = new Map(); // id -> { video, duration, file }
export const hasRoll = (id) => pool.has(id);
export const rollFile = (id) => pool.get(id)?.file;
export const rollLength = (id) => pool.get(id)?.duration || 0;

export async function addRoll(id, file) {
  if (pool.has(id)) return;
  const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: URL.createObjectURL(file) });
  await new Promise((done, fail) => {
    video.onloadeddata = done;
    video.onerror = () => { URL.revokeObjectURL(video.src); fail(new Error("This clip can't be opened. Try an MP4 file.")); };
    video.load();
  });
  if (!Number.isFinite(video.duration)) { // recorded files have no length until you seek to the end
    const known = once(video, "durationchange");
    video.currentTime = 1e7;
    await known;
    await seek(video, 0);
  }
  pool.set(id, { video, duration: video.duration, file });
}
/** Get a free clip that the desktop tool has downloaded. */
export async function addStock(id) {
  if (pool.has(`stock-${id}`)) return `stock-${id}`;
  const res = await fetch(`/api/stock/${id}`);
  if (!res.ok) throw new Error("This free clip isn't on the computer any more.");
  await addRoll(`stock-${id}`, new File([await res.blob()], `${id}.mp4`, { type: "video/mp4" }));
  return `stock-${id}`;
}
/** A picture from its middle, for Claude and for the list. */
export async function rollPicture(id) {
  const { video, duration } = pool.get(id), k = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight)), c = document.createElement("canvas");
  await seek(video, duration / 2);
  c.width = Math.round(video.videoWidth * k);
  c.height = Math.round(video.videoHeight * k);
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("Couldn't read that clip."))), "image/png"));
}

const timeIn = (g, t) => ((g.skip || 0) + Math.max(0, t - g.start)) % Math.max(0.1, pool.get(g.roll).duration - 0.05);
export const rollAt = (graphics, t) => graphics.reduce((a, g) => (g.roll && !g.off && pool.has(g.roll) && t >= g.start && t < g.end && (!a || g.start >= a.start) ? g : a), null);

/** While the playhead stands still: the right picture of the clip. */
export async function seekRoll(g, t) {
  const { video } = pool.get(g.roll);
  video.pause();
  await seek(video, timeIn(g, t));
}
/** While playing: the clip on screen runs, the next one waits at its first picture, all others stand. */
export function runRolls(graphics, t) {
  const now = rollAt(graphics, t), next = graphics.find((g) => g.roll && !g.off && pool.has(g.roll) && g.start > t && g.start < t + 1.5);
  for (const [id, { video }] of pool) if (id !== now?.roll && !video.paused) video.pause();
  if (now) {
    const { video } = pool.get(now.roll), want = timeIn(now, t);
    if (Math.abs(video.currentTime - want) > 0.3 && !video.seeking) video.currentTime = want;
    if (video.paused) video.play().catch(() => {});
  }
  if (next && next.roll !== now?.roll) {
    const { video } = pool.get(next.roll), want = timeIn(next, next.start);
    if (Math.abs(video.currentTime - want) > 0.05 && !video.seeking) video.currentTime = want;
  }
}
export function stopRolls() {
  for (const { video } of pool.values()) video.pause();
}
export function drawRoll(ctx, g, W, H) {
  const { video } = pool.get(g.roll);
  if (video.readyState < 2) return;
  const [x, y, w, h] = cropRect(video.videoWidth, video.videoHeight, W, H, g.focus);
  ctx.drawImage(video, x, y, w, h, 0, 0, W, H);
}
