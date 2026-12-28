// "Make it like a video you liked": the box in the Claude panel, and what of that video is taken over without asking Claude.
// The desktop tool studies the video on this computer (reference.py). Claude sees the result in the same request that makes the edit.
import { studyLiked, likedInfo, likedFile } from "./claude.js?v=25";
import { matchTo, measure } from "./grade.js?v=25";

const LINK = /https?:\/\/[^\s<>"']+/i;
/** Takes the first link out of what somebody wrote. Returns [link or "", the rest]. */
export function linkIn(text) {
  const link = text.match(LINK)?.[0].replace(/[),.;!?]+$/, "") || "";
  return [link, link ? text.replace(link, "").replace(/\s{2,}/g, " ").trim() : text];
}

/**
 * box: an empty element in the panel. h, what the editor offers: task(fn), say(text, options), begin() before something that can be stopped, changed().
 * Returns { id() of the liked video or "", use(file or link), clear() }.
 */
export function likedBox(box, h) {
  let liked = null; // { id, name, short, url }
  const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });

  /** Study a video, a file or a link to one. An error says how else to get it here. */
  async function use(from) {
    h.begin();
    const id = await studyLiked(from, (text, value = null) => h.say(text, { value, canStop: true }));
    const info = await likedInfo(id), url = URL.createObjectURL(await likedFile(id, "picture"));
    if (liked) URL.revokeObjectURL(liked.url);
    liked = { id, ...info, url };
    draw();
    h.changed();
  }
  function clear() {
    if (liked) URL.revokeObjectURL(liked.url);
    liked = null;
    draw();
    h.changed();
  }
  function draw() {
    const head = el("p", "f", "Make it like a video you liked");
    if (liked) {
      const card = el("div", "liked"), img = Object.assign(el("img"), { src: liked.url, alt: "Pictures from the video you liked" }), text = el("p"), off = el("button", "btn", "Take it out");
      text.append(el("b", "", liked.name), el("small", "", liked.short));
      off.type = "button";
      off.onclick = clear;
      card.append(img, text, off);
      return box.replaceChildren(head, card, el("p", "hint", "Claude will edit your video in this manner: pace, captions, titles, transitions, colours and sounds. One Claude does it in one request, without the team. Its footage, music and words are not copied."));
    }
    const row = el("form", "liked-add"), link = Object.assign(el("input"), { type: "url", placeholder: "Link to a video file" }), add = el("button", "btn", "Use link");
    link.setAttribute("aria-label", "Link to a video file");
    row.append(link, add);
    row.onsubmit = (e) => {
      e.preventDefault();
      const from = link.value.trim();
      if (from) h.task(async () => { await use(from); return "I know how that video is edited now. Press the edit button when you are ready."; });
    };
    const pick = el("label", "btn block", "Choose its file or a screen recording"), input = Object.assign(el("input", "sr"), { type: "file", accept: "video/*" });
    input.onchange = () => {
      const [file] = input.files;
      input.value = "";
      if (file) h.task(async () => { await use(file); return "I know how that video is edited now. Press the edit button when you are ready."; });
    };
    pick.append(input);
    box.replaceChildren(head, pick, row, el("p", "hint", "Instagram, YouTube, Pinterest and TikTok don't let apps read a video from its link. Save the video or record it from the screen, and choose that file."));
  }
  draw();
  return { id: () => liked?.id || "", use, clear };
}

/** Many small pictures of the own video in one, to compare its colours. frames: canvases. */
function together(frames) {
  const c = document.createElement("canvas"), g = Object.assign(c, { width: 96 * frames.length, height: 96 }).getContext("2d", { willReadFrequently: true });
  frames.forEach((f, i) => g.drawImage(f, i * 96, 0, 96, 96));
  return c;
}
/** The grade that brings the own video's colours to those of the liked one, or null. much: 0 to 1, chosen by Claude. */
export async function likedGrade({ id, colour }, frames) {
  if (!(colour > 0.05) || !frames.length) return null;
  const wanted = await createImageBitmap(await likedFile(id, "colours"));
  return { strength: +colour.toFixed(2), nodes: [{ ...matchTo(measure(together(frames)), measure(wanted)), name: "Match", match: true }], liked: id };
}
