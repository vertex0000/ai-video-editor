// "Make it like a video you liked": the box in the Claude panel, and what of that video is taken over without asking Claude.
// The desktop tool studies the video on this computer (reference.py). Claude sees the result in the same request that makes the edit.
import { studyLiked, likedInfo, likedFile } from "./claude.js?v=31";
import { matchTo, measure } from "./grade.js?v=31";

const LINK = /https?:\/\/[^\s<>"']+/i;
const VIDEO = /\.(mp4|mov|m4v|webm|mkv)(\?|$)|\/(reels?|p|shorts|watch|pin|video|tv|status)\b|\/\/(youtu\.be|pin\.it|vm\.tiktok\.com|fb\.watch)\//i;
/** Takes a link to a video out of what somebody wrote. Returns [link or "", the rest]. Any other link is only text, for example for a title. */
export function linkIn(text) {
  const link = (text.match(LINK)?.[0] || "").replace(/[),.;!?]+$/, "");
  if (!link || (!VIDEO.test(link) && link !== text.trim())) return ["", text];
  return [link, text.replace(link, "").replace(/\s{2,}/g, " ").trim()];
}

/**
 * box: a <details> in the chat. h, what the editor offers: task(fn), say(text, options), chat: whose project folder keeps a copy, begin() before something that can be stopped, edit() makes the edit or asks for a video, ready(): is there a video to edit.
 * Returns { id() of the liked video or "", use(file or link), restore(id) }.
 */
export function likedBox(box, h) {
  let liked = null; // { id, name, short, url }
  const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });

  async function put(id) {
    const info = await likedInfo(id), url = URL.createObjectURL(await likedFile(id, "picture"));
    if (liked) URL.revokeObjectURL(liked.url);
    liked = { id, ...info, url };
    draw();
  }
  /** Study a video, a file or a link to one. An error says how else to get it here. */
  async function use(from) {
    h.begin();
    await put(await studyLiked(from, (text, value = null) => h.say(text, { value, canStop: true }), h.chat));
    box.open = h.ready();
  }
  function draw() {
    const head = el("summary", "", liked ? `Like the video ${liked.name}` : "Make it like a video you liked");
    if (liked) {
      const card = el("div", "liked"), img = Object.assign(el("img"), { src: liked.url, alt: "Pictures from the video you liked" }), row = el("div"), go = el("button", "btn primary", "Edit mine like this"), off = el("button", "btn", "Take it out");
      go.type = off.type = "button";
      go.onclick = () => h.task(h.edit);
      off.onclick = () => { URL.revokeObjectURL(liked.url); liked = null; draw(); };
      row.append(go, off);
      card.append(img, el("small", "", `${liked.short}. The team of agents follows it. With the team switched off, one Claude does it all in one request.`), row);
      return box.replaceChildren(head, card);
    }
    const pick = el("label", "btn block", "Choose its file or a screen recording"), input = Object.assign(el("input", "sr"), { type: "file", accept: "video/*", id: "likedFile" });
    input.onchange = () => {
      const [file] = input.files;
      input.value = "";
      if (file) h.task(async () => { await use(file); if (!h.ready()) h.edit(); });
    };
    pick.append(input);
    box.replaceChildren(head, pick, el("p", "hint", "Links from Instagram, YouTube, Pinterest and TikTok can't be read. A link straight to a video file works: paste it in the chat."));
  }
  draw();
  return { id: () => liked?.id || "", use, restore: (id) => put(id).catch((err) => console.warn("The liked video of this chat is gone:", err.message)) };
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
