// The music under a video: the free songs that come with the editor (music/songs.json), songs found on Openverse (only the desktop version, see music.py) and the user's own.
import { audio } from "./media.js?v=33";
import { SOUNDS, bufferOf, keepSound, soundFiles } from "./sounds.js?v=33";
import { beatsIn, layOut, startOf, studySong, writeSong } from "./song.js?v=33";

export const MOODS = { calm: "Calm", warm: "Warm", elegant: "Elegant", hopeful: "Hopeful", upbeat: "Upbeat", bold: "Bold", serious: "Serious" };
/** Where nothing else is there: the two loops that the page makes itself. */
export const plainLoop = (mood) => (["upbeat", "bold", "hopeful", "beat"].includes(mood) ? "music-beat" : "music-calm");
const NEAR = { calm: ["warm", "elegant"], warm: ["calm", "hopeful"], elegant: ["calm", "warm"], hopeful: ["warm", "upbeat"], upbeat: ["hopeful", "bold"], bold: ["upbeat", "serious"], serious: ["calm", "bold"], beat: ["upbeat", "hopeful"] };
let list = null;
/** The songs that come with the editor: [{ id, title, by, mood, licence, page, file, len }] */
export async function builtIn() {
  if (!list) try {
    const res = await fetch(new URL("./music/songs.json", import.meta.url));
    if (!res.ok) throw new Error(`answer ${res.status}`);
    list = (await res.json()).songs;
  } catch (err) { console.warn(`No songs: ${err.message}`); return []; }
  return list;
}

const studied = new Map(), about = new Map(), fitted = new Map(), coming = new Map();
export const isSong = (g) => !!g?.song;
export const songInfo = (name) => about.get(name) || { title: SOUNDS[name]?.label || "Song", by: "", licence: "your own file", own: true };
export const songStudy = (name) => studied.get(name);

/** Learn where the beats of a sound are. */
async function study(name) {
  if (studied.has(name)) return;
  const buf = bufferOf(name), ac = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), n = ac.createBufferSource();
  n.buffer = buf;
  n.connect(ac.destination);
  n.start();
  studied.set(name, studySong((await ac.startRendering()).getChannelData(0)));
}
/** Get a song ready. name: "song-" and its id, or a file of the user. Gives false if it can't be had. */
export function loadSong(name) {
  if (studied.has(name)) return Promise.resolve(true);
  if (!coming.has(name)) coming.set(name, (async () => {
    try {
      if (name.startsWith("song-")) {
        const id = name.slice(5), here = (await builtIn()).find((s) => s.id === id), info = here || (await (await post("about", { id })).json()).song;
        about.set(name, info);
        if (!bufferOf(name)) {
          const res = here ? await fetch(new URL(`./music/${here.file}`, import.meta.url)) : await post("file", { id });
          if (!res.ok) throw new Error("The song could not be loaded.");
          const data = await res.arrayBuffer();
          if (!here) soundFiles.set(name, new File([data], `${info.title}.audio`)); // the chat keeps a copy
          keepSound(name, info.title, await audio().decodeAudioData(data));
        }
        SOUNDS[name] = { ...SOUNDS[name], label: info.title, song: true };
      }
      await study(name);
      return true;
    } catch (err) { console.error(err); coming.delete(name); loadSong.why = err.message; return false; }
  })());
  return coming.get(name);
}

async function post(what, body) {
  let res;
  try { res = await fetch(`/api/music/${what}`, { method: "POST", headers: { "X-Editor": "1" }, body: JSON.stringify(body) }); } catch { throw new Error("The desktop tool isn't running any more. Start it again, then try again."); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The desktop tool answered with an error (${res.status}).`);
  return res;
}
export const findSongs = async (words) => (await (await post("search", { words })).json()).songs;

const recent = () => { try { return JSON.parse(localStorage.getItem("ai-video-editor-songs")) || []; } catch { return []; } };
const remember = (name) => { try { localStorage.setItem("ai-video-editor-songs", JSON.stringify([name, ...recent().filter((n) => n !== name)].slice(0, 6))); } catch { /* it only makes the choice less varied */ } };
/** A song for a mood, not one of the last videos. not: names that don't come into question. */
export async function pickSong(mood, not = []) {
  const all = (await builtIn()).map((s) => ({ ...s, name: `song-${s.id}` })).filter((s) => !not.includes(s.name)), was = recent();
  const row = [mood, ...(NEAR[mood] || [])], place = (s) => row.indexOf(s.mood), fits = all.filter((s) => place(s) >= 0);
  const cost = (s) => place(s) * 2 + (was.includes(s.name) ? 5 - was.indexOf(s.name) * 0.5 : 0);
  const best = (fits.length ? fits : all).sort((a, b) => cost(a) - cost(b))[0];
  if (!best) return null;
  remember(best.name);
  return best.name;
}

/** The place in the song where a video of this length starts. moments: see startOf(). */
export const placeSong = (name, moments, total, hero) => startOf(studied.get(name), moments, total, hero);
const pieces = (name, from, len) => layOut(studied.get(name), from, len);
/** When its beats are heard: { bars, beats } */
export function gridOf(name, from, len) {
  const s = studied.get(name), p = pieces(name, from, len);
  return { bars: beatsIn(s, p), beats: beatsIn(s, p, true) };
}
/** The sound of a song on the timeline, cut to its length with a real ending. */
export function songBuffer(g) {
  const s = studied.get(g.sound), buf = bufferOf(g.sound), len = g.end - g.start, key = `${g.sound}|${g.song.from}|${len.toFixed(2)}`;
  if (!s || !buf) return null;
  if (!fitted.has(key)) {
    if (fitted.size > 3) fitted.delete(fitted.keys().next().value); // each one is some 20 MB
    const parts = writeSong(Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i)), buf.sampleRate, s, pieces(g.sound, g.song.from, len), len), out = new AudioBuffer({ numberOfChannels: parts.length, length: parts[0].length, sampleRate: buf.sampleRate });
    parts.forEach((p, i) => out.copyToChannel(p, i));
    fitted.set(key, out);
  }
  return fitted.get(key);
}

/** The line that belongs under the post. "" when nobody has to be named. */
export const creditLine = (i) => (i.credit ? `Music: "${i.title}" by ${i.by}, ${i.licence}${i.licencePage ? ` (${i.licencePage})` : ""}, ${i.page} (shortened)` : "");
/** What is kept beside the video, as proof. */
export function licenceText(names) {
  return names.map((n) => songInfo(n)).map((i) => [`Song: ${i.title}`, i.by && `By: ${i.by}`, `Licence: ${i.licence}`, i.licencePage && `Its text: ${i.licencePage}`, i.page && `Found at: ${i.page}`, i.taken && `Taken on: ${i.taken}`,
    creditLine(i) ? `Write this under your post: ${creditLine(i)}` : i.own ? "This is your own file. Keep the proof that you may use it." : "Nobody has to be named."].filter(Boolean).join("\n")).join("\n\n");
}
