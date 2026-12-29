// Free photos from Pexels, Pixabay and Unsplash, only in the desktop version (see photo_sites.py).
// The owner's login (library.js) opens the keys; they go to the desktop tool and are kept nowhere here.
import { photoKeys } from "./library.js?v=31";

const SITES = { pexels: ["Pexels", "https://www.pexels.com"], pixabay: ["Pixabay", "https://pixabay.com"], unsplash: ["Unsplash", "https://unsplash.com/?utm_source=video_editor&utm_medium=referral"] };
export const siteName = (id = "") => SITES[id.split("-")[0]]?.[0] || "the web";

async function post(what, body) {
  let res;
  try { res = await fetch(`/api/sites/${what}`, { method: "POST", headers: { "X-Editor": "1" }, body: JSON.stringify(body) }); } catch { throw new Error("The desktop tool isn't running any more. Start it again, then try once more."); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The desktop tool answered with an error (${res.status}).`);
  return res;
}
/** Hand the keys to the desktop tool. Without a login it forgets them. Gives the sites that can be searched. */
export const openSites = async () => (await (await post("keys", (await photoKeys()) || {})).json()).sites;
export const closeSites = () => post("keys", {});
/** { photos: [{ id, by, byPage, page, thumb }], trouble } */
export const searchPhotos = async (words, upright) => (await post("search", { words, upright })).json();
export const sitePhoto = async (id) => new File([await (await post("photo", { id })).blob()], `${id}.jpg`, { type: "image/jpeg" });

const link = (text, href) => Object.assign(document.createElement("a"), { textContent: text, href, target: "_blank", rel: "noopener" });
/** "Photo by Jane on Pexels", with links to both. */
export function credit({ by, byPage, page, id }) {
  const p = document.createElement("p");
  p.className = "hint";
  p.append("Photo by ", link(by || "somebody", byPage || page), " on ", link(siteName(id), page));
  return p;
}
/** Draw what was found. onPick(photo) */
export function drawPhotos(box, photos, onPick) {
  box.replaceChildren(...photos.map((o) => {
    const one = document.createElement("div"), b = document.createElement("button");
    b.type = "button";
    b.title = "Put this photo over the video, where the playhead is";
    b.setAttribute("aria-label", `${b.title}: by ${o.by}`);
    b.append(Object.assign(document.createElement("img"), { src: o.thumb, alt: "", loading: "lazy", referrerPolicy: "no-referrer" }));
    b.onclick = () => onPick(o);
    one.append(b, credit(o));
    return one;
  }));
}
/** "Free photos from Pexels and Pixabay" */
export function sitesLine(box, sites) {
  box.replaceChildren("Free photos from ", ...sites.flatMap((s, i) => [i ? (i === sites.length - 1 ? " and " : ", ") : "", link(...SITES[s])]), ".");
}
