import {
  STYLES, outputSize, cropRect, detectSilences, silencesFromWords, keepSegments, chunkWords, captionAt, buildSrt,
  uid, clipsLength, clipStart, locate, splitAt, splitAtSource, cutRange, keepInClips, remapItems, timelineWords, retimeText, pickBigWords, zoomAt, skipIds,
} from "./core.js?v=34";
import { FONTS, loadFonts, drawCaption, drawSecond, drawBigWord, drawCard, loadPerson, loadThing, personReady, fineReady, cutOutPerson, findPerson, headTop, isLight } from "./draw.js?v=34";
import { TRANSITIONS, drawTransition } from "./transitions.js?v=34";
import { ICONS } from "./icons.js?v=34";
import { CAMERAS, FLIGHTS, KITS, MARKS, PACES, ROOMS, SHOTS, canCut, canDepth, depthOf, drawShot, kitFonts, cutFine, cutSubject, cutsOut, hasCut, isOwn, layersOf, markOf, nameOfLayer, standsOut, wordsOfLayer } from "./shots.js?v=34";
import { DEVICES, MATERIALS, MOVES3D, load3d, no3d, ready3d } from "./depth.js?v=34";
import { THEMES, TEMPLATES, BACKS, colours, drawScene } from "./scenes.js?v=34";
import { place as scenery } from "./place.js?v=34";
import { preparePhoto, previewOf } from "./photo.js?v=34";
import { drawTry } from "./tryout.js?v=34";
import { MOVES, drawMove } from "./moves.js?v=34";
import { buildEdit } from "./auto.js?v=34";
import { GRADES, grader, isActive, usesPerson } from "./grade.js?v=34";
import { colourPanel, gradeFrom, windowAt } from "./colour.js?v=34";
import { aiName, chooseAi, chosenAi, drawAiChoice, serveOthers } from "./ai.js?v=34";
import { chatId, goTo, hasFile, isOldChat, keepExport, keepWith, listChats, newFile, newFiles, openChat, openFile, saveSoon, showProject } from "./chats.js?v=34";
import { isRecording, record as recordVoice, stopRecording } from "./voice.js?v=34";
import { cleanSound, isLocal, hello, getEdit, openEdit, sendWords, editWithClaude, reviewEdit, judgeEdit, changeEdit, connectClaude, stopClaude, saveStockKey, askForLook, hearVoice } from "./claude.js?v=34";
import { hinglishWords } from "./hinglish.js?v=34";
import { liveScreen } from "./live.js?v=34";
import { JOBS } from "./templates.js?v=34";
import { closeSites, credit, drawPhotos, openSites, searchPhotos, sitePhoto, sitesLine } from "./photosites.js?v=34";
import { addRoll, addStock, hasRoll, isPhoto, rollFile, rollLength, rollPicture, rollAt, seekRoll, runRolls, stopRolls, drawRoll } from "./broll.js?v=34";
import { follow, levelAt, rise } from "./level.js?v=34";
import { momentsOf, shotsOf, sheetsOf } from "./stills.js?v=34";
import { review } from "./review.js?v=34";
import { shortsPanel } from "./shorts.js?v=34";
import { skillsBox } from "./skills.js?v=34";
import { likedBox, likedGrade, linkIn } from "./reference.js?v=34";
import { audio, loadMedia, once, seek, transcribe, hindiTip, PEAKS_PER_SEC } from "./media.js?v=34";

const $ = (id) => document.getElementById(id);
const view = $("view"), ctx = view.getContext("2d");
const scroller = $("scroller"), content = $("content");
const phone = matchMedia("(max-width: 760px)");

const pictures = new Map(); // id -> image for app screens and titles (never changes with undo)
const photoWays = new Map(); // the same id -> "cut", "whole" or "plain" (an app screen)
const photoFiles = new Map(); // id of a title's photo -> its file, to prepare it in another way
const photos = []; // what Claude may use: { name, id, preview }
const isWord = (g) => !g.icon && !g.tpl && !g.sound && !g.move && !g.roll;

import { allArt, artLabel, isPicture, loadArt } from "./art.js?v=34";
import { FILM_FPS, filmKind, makeFilm, soundSheet } from "./film.js?v=34";
import { MOODS, builtIn, creditLine, findSongs, gridOf, isSong, licenceText, loadSong, pickSong, placeSong, plainLoop, songBuffer, songInfo, songStudy } from "./music.js?v=34";
import { cutsOnBeat } from "./song.js?v=34";
import { SOUNDS, addMadeSound, loadSound, loadSounds, playSound, addSoundFile, soundFiles } from "./sounds.js?v=34";
import { KINDS, designed, mine, readRecipe, saveRecipe, dropRecipe, register, styleOf, promptFor, recipeFonts } from "./recipe.js?v=34";
import "./captions.js?v=34";
import { shared, offered, loadLibrary, signedInAs, signIn, signOut, shareRecipe, unshareRecipe } from "./library.js?v=34";
import { startPanels, openPanel, placePanels, menu, compSlot } from "./panels.js?v=34";
import { startLook, showFolder, zoomComp, panComp } from "./aelook.js?v=34";
import { startMenus, prefs } from "./menu.js?v=34";
import { brandForClaude, brandLook, drawLogo } from "./brand.js?v=34";
import { FPS, timecode, layerHead, groupHead, propHead, startNavigator } from "./layers.js?v=34";

import { BASE, dropKeys, hasKeys, keyNear, keysOf, moved, putKey, setNow, shiftKeys, slideKeys, stopKeys, valueAt } from "./keys.js?v=34";

// ---------- project ----------
/** The settings a caption style starts with; all of them can then be changed. */
function styleDefaults(name) {
  const st = STYLES[name];
  return { style: name, highlight: st.highlight, textColor: st.color, font: st.font, caps: st.upper, glow: st.glow, zoom: st.zoom, ...(st.y && { capX: 0.5, capY: st.y }) };
}
/** A caption style and sounds that Claude made for this video live in the project itself. Make them known again. */
function keepMade(from = P) {
  if (from.madeStyle && !STYLES[from.style] && /^made-\w+$/.test(from.style)) {
    const { recipe } = readRecipe(JSON.stringify(from.madeStyle), "caption");
    if (recipe) register(from.style, recipe);
  }
  for (const g of from.graphics) if (g.made && !SOUNDS[g.sound]) { addMadeSound(g.sound, g.made); loadSound(g.sound); }
  for (const g of from.graphics) if (isSong(g)) loadSong(g.sound).then((ok) => { if (ok) renderSongs(); else say(`The song could not be opened: ${loadSong.why}`, { bad: true }); });
}
/** The caption style that comes with a plan: { id, recipe }, or null. */
function captionOf(plan) {
  if (!plan?.caption) return null;
  const { recipe, problems } = readRecipe(JSON.stringify({ ...plan.caption, kind: "caption", zoom: 1, behind: false }), "caption");
  if (problems.length) console.warn("Caption style:", problems.join("; "));
  if (!recipe) return null;
  let n = 7;
  for (const c of JSON.stringify(recipe)) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const id = `made-${n.toString(36)}`;
  if (!STYLES[id]) register(id, recipe);
  return { id, recipe };
}
const media = new Map(); // id -> loaded video (never changes with undo)
let P = { // everything undo can bring back
  clips: [], graphics: [], words: {}, // graphics also holds the sounds; they move with the cuts in the same way
  edited: [], // captions changed by hand on the timeline: { id, start, end, words, at, size }; the times of their words go from 0 to 1
  gone: [], // what was deleted from Claude's edit, so that it stays away when Claude changes the edit
  ...styleDefaults("stack"), capSize: 1, capX: 0.5, capY: 0.72, maxWords: "",
  behind: false, behindY: 0.3, // stack captions behind the person, and how high
  frontX: 0.5, frontY: 0.66, // the words of those captions that stay in front
  trLen: 0.4, trColor: "#ffffff", trSound: "whoosh", // for every transition; its type sits on the clip it brings in
  grade: null, // the colours of every clip that has no grade of its own (clip.grade)
  levels: {}, evenVoice: true, // media id -> how loud its voice has to play, see level.js
  aspect: "original", focus: 0.5, // focus: what stays in view when a wide video is shown upright, from the left
  showCaptions: true, showGraphics: true, showSounds: true, sound: true,
  clean: false, // the noise is taken out of the videos' sound, see matchSound()
};
let undoStack = [], redoStack = [], lastKey = null, lastKeyAt = 0;
let lastCut = null; // lets "cut the pauses" run again with new settings from the uncut version
let total = 0, words = [], captions = [], look = null; // worked out from P
let selected = null; // { type: "clip" | "graphic", id } or { type: "caption", start, id }; only captions in P.edited have an id
let group = []; // everything that is selected together, the one in "selected" too. If that one isn't in here, only it is selected.
const picks = () => (group.includes(selected) ? group : selected ? [selected] : []);
let T = 0; // playhead, seconds
let busy = false, exporting = false;

function remember(key = null) {
  const now = Date.now();
  const same = key && key === lastKey && now - lastKeyAt < 1200; // one undo step per slider drag
  lastKey = key;
  lastKeyAt = now;
  if (same) return;
  undoStack.push(JSON.stringify(P));
  if (undoStack.length > 60) undoStack.shift();
  redoStack = [];
}
function change(fn, key) {
  stop();
  if (!busy) say("");
  remember(key);
  fn();
  refresh();
}
function setClips(clips) {
  P.graphics = remapItems(P.graphics, P.clips, clips);
  P.edited = remapItems(P.edited, P.clips, clips);
  P.clips = clips;
}
function timeTravel(from, to) {
  if (!from.length || busy) return;
  stop();
  say("");
  to.push(JSON.stringify(P));
  P = JSON.parse(from.pop());
  lastKey = null;
  refresh();
}

function findCaptions() {
  words = timelineWords(P.clips, P.words);
  if (P.edited.length) words = [...words, ...P.edited.flatMap(capWords)].sort((a, b) => a.start - b.start);
  captions = chunkWords(words, parseInt(P.maxWords, 10) || STYLES[P.style].maxWords);
}
function refresh() {
  if (renderSongs.last !== songNow()?.sound) renderSongs();
  saveSoon();
  matchSound();
  total = clipsLength(P.clips);
  findCaptions();
  keepMade();
  const st = STYLES[P.style];
  look = { ...st, font: P.font, color: P.textColor, highlight: P.highlight, upper: P.caps, glow: P.glow, scale: P.capSize, x: P.capX, y: P.capY, behindY: P.behindY, frontX: P.frontX, frontY: P.frontY };
  if (P.font !== st.font) look.keyFont = null; // a chosen font also applies to the big word
  T = Math.min(T, total);
  if (comp && !openGraphic()) closeComp();
  if (selected) {
    const left = picks().filter(resolve);
    if (!left.includes(selected)) selected = left[0] || null;
    group = left;
  }
  loadFonts(words.map((w) => w.word).join("") + P.graphics.map((g) => [g.text, g.sub, g.lines, ...(g.texts || [])].join("")).join("") || "Aa", [P.font, "inter", "hand", ...recipeFonts(STYLES[P.style].recipe), ...P.graphics.filter((g) => g.move).map((g) => g.font), ...P.graphics.flatMap((g) => [...recipeFonts(TEMPLATES[g.tpl]?.recipe), ...recipeFonts(g.recipe), ...(g.tpl === "shot" ? kitFonts(g) : []), ...(TEMPLATES[g.tpl]?.fonts || [])])]).then(repaint);
  loadLooks().then(repaint);
  if (needsPerson() && (!personReady() || (withCuts() && !fineReady()))) startPerson();
  sizeView();
  renderControls();
  renderTimeline();
  renderProps();
  show(T);
}

// ---------- noise taken out of the sound (see noise.py) ----------
let posing = false; // while the agents' pictures are taken, nothing may swap the video
let canClean = false, cleaning = null; // cleaning: a promise while something is on its way
/** Give every video the sound that P.clean asks for. The first time, the desktop tool has to make it. */
function matchSound() {
  $("cleanBtn").hidden = !canClean || !media.size;
  $("cleanBtn").setAttribute("aria-pressed", !!P.clean);
  if (!cleaning) $("cleanBtn").textContent = P.clean ? "Bring the noise back" : "Take the noise out";
  if (!canClean || cleaning || posing) return;
  const wrong = [...media.values()].filter((m) => !m.cannotClean && !!m.isClean !== !!P.clean);
  if (!wrong.length) return;
  cleaning = (async () => {
    for (const m of wrong) {
      try {
        if (P.clean && !m.cleanFile) m.cleanFile = await cleanSound(m.file, (k) => { $("cleanBtn").textContent = `Taking the noise out, ${Math.round(k * 100)}%`; });
        while (exporting || run) await new Promise((r) => setTimeout(r, 300)); // not in the middle of playing
        const clean = !!P.clean, was = m.video.src;
        await new Promise((done, fail) => {
          m.video.onloadeddata = done;
          m.video.onerror = () => fail(new Error("The cleaned video can't be opened."));
          m.video.src = URL.createObjectURL(clean ? m.cleanFile : m.file);
          m.video.load();
        });
        URL.revokeObjectURL(was);
        m.isClean = clean;
        m.twin = null; // it still plays the old file
      } catch (err) {
        console.error(err);
        m.cannotClean = true; // don't try again and again
        addMessage(`The noise in ${m.name} stays: ${err.message}`);
      }
      m.video.onloadeddata = m.video.onerror = null;
    }
  })().finally(() => { cleaning = null; sizeView(); matchSound(); saveSoon(); if (!run && !busy) show(T); });
}
$("cleanBtn").onclick = () => { if (!busy && !cleaning) change(() => { P.clean = !P.clean; }); };

const canGoBehind = () => ["stack", "custom"].includes(STYLES[P.style].layout);
const stackBehind = () => P.behind && canGoBehind();
const ownGrade = (clip) => clip?.grade || P.grade;
const darker = new WeakMap(), justDark = { nodes: [{ id: "dim", person: "out", exposure: -0.9, saturation: 0.75 }] };
/** The colours of a clip, with a darker background behind the person where the camera asks for it. */
function gradeOf(clip) {
  const g = ownGrade(clip);
  if (!clip?.dim) return g;
  if (!isActive(g)) return justDark;
  if (!darker.has(g.nodes)) darker.set(g.nodes, [...g.nodes, { ...justDark.nodes[0], ...(g.out && { from: g.out }) }]);
  return { ...g, nodes: darker.get(g.nodes), ...(g.out && { out: "dim" }) };
}
/** What the graphics of this video need before they can be drawn: coloured icons, and the 3D part. */
const loadLooks = () => Promise.all([loadArt(P.graphics), P.graphics.some((g) => TEMPLATES[g.tpl]?.real) && load3d()]);
/** The 3D camera has to know what stands in front. It looks at two moments of the shot, once; the answer stays with the shot. */
const depths = new Map();
async function findDepth() {
  const list = P.graphics.filter((g) => g.tpl === "shot" && CAMERAS[g.cam3d] && canDepth(g) && g.depth === undefined && !g.off);
  if (!list.length) return;
  try {
    await Promise.all([loadPerson(), list.some((g) => g.show) && loadThing()]);
    const found = new Map();
    for (const g of list) {
      const from = locate(P.clips, g.start + 0.05), key = `${from?.clip.mediaId}:${from?.src.toFixed(1)}:${(g.end - g.start).toFixed(1)}:${view.width}x${view.height}:${P.focus}:${g.show}`, frames = [];
      if (depths.has(key)) { found.set(g.id, depths.get(key)); continue; }
      for (const k of [0.3, 0.75]) { const at = locate(P.clips, g.start + (g.end - g.start) * k); if (at) frames.push(await frameAt(at.clip.mediaId, slowSrc(at.clip, at.src), 512)); }
      found.set(g.id, frames.length ? depthOf(frames, g.show) : null);
      depths.set(key, found.get(g.id));
    }
    for (const g of P.graphics) if (found.has(g.id)) g.depth = found.get(g.id);
    saveSoon();
  } catch (err) { console.warn("3D camera:", err); } // the shot then comes closer as a whole
}
/** The clip that lies under a shot, if its words are set into it. */
const clipIn = (g) => { const roll = rollAt(P.graphics, (g.start + g.end) / 2); return roll?.way ? roll : null; };
const setBehind = (g) => ["behind", "far"].includes(g.design) || !!g.layers?.some((o) => o.behind);
/** Words can stand behind what a clip shows, or keep clear of it, once it is known what that is. It is looked for at three moments, once; the answer stays with the clip. */
async function findSubjects() {
  const list = P.graphics.filter((g) => g.roll && g.way && !g.off && g.subject === undefined && hasRoll(g.roll) && P.graphics.some((o) => o.tpl === "shot" && !o.off && clipIn(o)?.id === g.id));
  if (!list.length) return;
  try {
    await Promise.all([loadPerson(true), loadThing()]);
    const found = new Map();
    for (const g of list) {
      const frames = [], W = view.width, H = view.height;
      for (const k of isPhoto(g.roll) ? [0.5] : [0.15, 0.5, 0.85]) {
        const t = g.start + (g.end - g.start) * k, c = document.createElement("canvas");
        c.width = W; c.height = H;
        await seekRoll(g, t);
        drawRoll(c.getContext("2d"), g, W, H, t);
        frames.push(c);
      }
      found.set(g.id, standsOut(frames, g.thing));
    }
    for (const g of P.graphics) if (found.has(g.id)) g.subject = found.get(g.id);
    saveSoon();
  } catch (err) { console.warn("Clip:", err); } // the words then stand in front
  repaint();
}
const withCuts = () => P.graphics.some((g) => (g.tpl === "shot" && cutsOut(g) && !g.off) || (g.roll && g.subject === "person"));
const needsPerson = () => stackBehind() || P.clips.some((c) => usesPerson(gradeOf(c))) || P.graphics.some((g) => (g.behind || (g.tpl === "shot" && cutsOut(g)) || (g.roll && g.subject === "person")) && !g.off);
function startPerson() {
  return loadPerson(withCuts()).then(repaint, (err) => {
    console.error(err);
    say("Couldn't load the AI that finds you in the video, so big words show in front. Check your internet and reload.", { bad: true });
  });
}

// ---------- painting ----------
function sizeView() {
  const first = P.clips[0] && media.get(P.clips[0].mediaId).video;
  view.hidden = !first;
  if (!first?.videoWidth) return; // a video that is just being swapped has no size for a moment, see matchSound()
  const [W, H] = outputSize(first.videoWidth, first.videoHeight, P.aspect);
  if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
}
/** mid: the point that stays where it is when the picture comes closer. */
function drawFrame(to, video, zoom = 1, mid = [0.5, 0.5]) {
  const W = view.width, H = view.height;
  const [cx, cy, cw, ch] = cropRect(video.videoWidth, video.videoHeight, W, H, P.focus);
  to.drawImage(video, cx + (cw - cw / zoom) * mid[0], cy + (ch - ch / zoom) * mid[1], cw / zoom, ch / zoom, 0, 0, W, H);
}
const personFor = (picture, g) => (usesPerson(g) && personReady() ? findPerson(picture) : null);
/** How far a slow camera move has come at a second of the original video. */
const pushed = ({ push: m } = {}, src) => (m ? m.from + (m.to - m.from) * Math.min(1, Math.max(0, (src - m.a) / Math.max(0.1, m.b - m.a))) : 1);
/** How close the picture is: the zoom on every other caption, the one that hides a jump cut, and the slow camera. */
const closeness = (clip, t, src) => zoomAt(captions, t, P.zoom) * (clip?.near || 1) * pushed(clip || {}, src);
/** Give the picture on a canvas the colours of its clip. */
function colourIn(to, clip, src, zoom, look = {}) {
  const g = gradeOf(clip), G = isActive(g) && grader("video");
  if (!G) return;
  to.drawImage(G.draw(to.canvas, g, { ...look, seed: Math.floor(src * 24), person: personFor(to.canvas, g), place: (w) => windowAt(w, { mediaId: clip.mediaId, src, zoom, mid: clip.mid }) }), 0, 0);
}

// the last picture of the clip before a transition
const still = document.createElement("canvas"), stillCtx = still.getContext("2d");
let stillKey = null;
const keyOf = (clip) => `${clip.mediaId}:${clip.e}:${clip.near || 1}:${JSON.stringify([clip.push, clip.mid])}:${view.width}x${view.height}:${P.zoom}:${P.focus}:${JSON.stringify(gradeOf(clip))}`;
function keepStill(clip, t) {
  if (still.width !== view.width || still.height !== view.height) { still.width = view.width; still.height = view.height; }
  const player = media.get(clip.mediaId).video, zoom = closeness(clip, t, player.currentTime), [video, second] = pictureOf(clip, player);
  drawFrame(stillCtx, video, zoom, clip.mid);
  colourIn(stillCtx, clip, second, zoom);
  stillKey = keyOf(clip);
}
/** The transition running at time t: { type, prev, start, p } or null. */
function transitionAt(t) {
  const at = locate(P.clips, t), type = at?.i > 0 && at.clip.tr;
  if (!type) return null;
  const p = (t - at.offset) / Math.min(P.trLen, (at.clip.e - at.clip.s) * 0.8);
  return p < 1 ? { type, prev: P.clips[at.i - 1], start: at.offset, p: Math.max(0, p) } : null;
}
async function fetchStill(t) {
  const tr = transitionAt(t);
  if (!tr || stillKey === keyOf(tr.prev)) return;
  const m = media.get(tr.prev.mediaId);
  await Promise.all([seek(m.video, Math.min(tr.prev.e, m.duration) - 0.03), seekSlow(tr.prev, tr.prev.e - 0.03)]);
  if (!run || run.video !== m.video || m.video.paused) keepStill(tr.prev, tr.start - 0.01);
}

/** The captions and graphics on screen at time t. */
function onScreen(t) {
  const cap = P.showCaptions ? captionAt(captions, t) : null;
  const on = P.showGraphics ? P.graphics.filter((o) => !o.off && t >= o.start && t < o.end) : [];
  // where big words overlap, the one that started last shows
  const front = (a, o) => (!P.ordered && a && a.start > o.start ? a : o); // once layers were put in order by hand, the upper one shows
  const word = on.filter(isWord).reduce(front, null);
  const scene = on.filter((o) => o.tpl && o.tpl !== "shot").reduce(front, null) || on.filter((o) => o.tpl === "shot").reduce(front, null); // a scene stands in for the shot under it
  const over = on.filter((o) => (o.icon && !o.tpl) || o.move);
  const shown = !word ? over : P.ordered ? on.filter((o) => o === word || over.includes(o)) : [word, ...over];
  const roll = scene && scene.tpl !== "shot" && !scene.recipe?.over ? null : rollAt(on, t); // a clip over the whole picture
  const own = cap?.chunk.words.find((w) => w.at)?.at; // [x, y, behind the person]
  const capBehind = cap && stackBehind() && !word && !scene && !roll && (!own || own[2]); // a big word or a scene already fills that place
  const room = view.height > view.width * 1.2; // only an upright video has space for a scene and captions
  return { cap: cap && (!scene || scene.recipe?.over || scene.captions || (room && TEMPLATES[scene.tpl].captions)) ? cap : null, capBehind, scene, roll, shown };
}

// something half clear is drawn by itself first, so that its parts don't shine through each other
const sheet = document.createElement("canvas"), sheetCtx = sheet.getContext("2d");
/** Draw a graphic the way its keyframes, rotation and opacity want it at time t. solid: opacity doesn't count, to find where it is. */
function pose(to, g, t, W, H, draw, solid = false) {
  const o = moved(g, t - g.start), a = solid ? 1 : o.opacity ?? 1;
  if (a <= 0) return;
  if (a < 1) {
    if (sheet.width !== W || sheet.height !== H) { sheet.width = W; sheet.height = H; } else sheetCtx.clearRect(0, 0, W, H);
  }
  const c = a < 1 ? sheetCtx : to;
  c.save();
  if (o.rotate && !o.tpl) { // a scene turns by itself, without its backdrop
    c.translate(W * o.x, H * o.y);
    c.rotate((o.rotate * Math.PI) / 180);
    c.translate(-W * o.x, -H * o.y);
  }
  draw(c, o);
  c.restore();
  if (a === 1) return;
  to.save();
  to.globalAlpha *= a;
  to.drawImage(sheet, 0, 0, W, H);
  to.restore();
}
const drawerOf = (g) => (g.move ? drawTitle : g.icon ? drawCard : drawBigWord);
/** Animated text on the video. still: at its place, to know where it can be dragged. */
function drawTitle(to, g, t, W, H) {
  const m = moveOf(g), f = FONTS[g.font], lines = g.text.split("\n");
  let size = Math.min(W, H) * 0.13 * g.size;
  to.save();
  to.font = `${f.italic ? "italic " : ""}${f.weight} 100px ${f.css}, Poppins, sans-serif`;
  size *= Math.min(1, (W * 0.94) / (Math.max(1, ...lines.map((l) => to.measureText(l).width)) * size / 100));
  to.restore();
  drawMove(to, g.still || g.anim ? { ...m, from: {}, loop: false } : m, { text: g.text, x: g.x, y: g.y, size, font: f.css, weight: f.weight, italic: f.italic, color: g.color, shadow: true }, t - g.start, W, H, g.end - g.start);
}
/** The movement of a text with the changes made in the editor. If its look is gone, it rises. */
function moveOf(g) {
  const m = MOVES[g.move] || MOVES.rise;
  return { ...m, by: g.by || m.by, dur: m.dur / g.speed, each: m.each / g.speed, out: g.out };
}
/** Next to a big word the captions stay small: one large thing at a time. */
const lookNow = (shown) => (canGoBehind() && shown.some((g) => isWord(g)) ? { ...look, quiet: true, y: P.behind ? P.frontY : look.y } : look);
const sized = (style, cap) => (cap.chunk.size ? { ...style, scale: style.scale * cap.chunk.size } : style);
/** Slow motion: the picture of a clip runs slower than its sound. A second, silent copy of the video shows it. */
const slowSrc = (clip, src) => (clip?.slow ? clip.slow.at + (src - clip.slow.at) * clip.slow.rate : src);
function twinOf(m) {
  if (!m.twin) {
    m.twin = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: m.video.currentSrc || m.video.src });
  }
  return m.twin;
}
/** Which video shows this clip now, and at which second of it. */
function pictureOf(clip, video) {
  const twin = clip?.slow && media.get(clip.mediaId)?.twin;
  return twin?.readyState >= 2 ? [twin, twin.currentTime] : [video, video.currentTime];
}
const seekSlow = (clip, src) => (clip?.slow ? seek(twinOf(media.get(clip.mediaId)), slowSrc(clip, src)).catch(() => {}) : null);
/** While playing: the copy runs along, and is ready before its clip begins. */
function runSlow(clip, src, next) {
  if (clip.slow) {
    const twin = twinOf(media.get(clip.mediaId)), want = slowSrc(clip, src);
    twin.playbackRate = clip.slow.rate;
    if (Math.abs(twin.currentTime - want) > 0.2 && !twin.seeking) twin.currentTime = want;
    if (twin.paused) twin.play().catch(() => {});
  } else if (next?.slow && clip.e - src < 1.5) {
    const twin = twinOf(media.get(next.mediaId));
    twin.pause();
    if (Math.abs(twin.currentTime - slowSrc(next, next.s)) > 0.04 && !twin.seeking) twin.currentTime = slowSrc(next, next.s);
  }
}
const restSlow = () => media.forEach((m) => m.twin?.pause());
function paint(player, t, clip) {
  const [video, second] = pictureOf(clip, player);
  const { cap, capBehind, scene, roll, shown } = onScreen(t), look = lookNow(shown), shot = scene?.tpl === "shot" ? scene : null; // a shot has its own camera
  const W = view.width, H = view.height, zoom = shot ? 1 : closeness(clip, t, player.currentTime);
  drawFrame(ctx, video, zoom, clip?.mid);
  colourIn(ctx, clip, second, zoom, colour.view());
  if (!exporting) colour.see(view, !!run);
  const tr = shot ? null : transitionAt(t);
  if (tr && stillKey === keyOf(tr.prev)) drawTransition(ctx, tr.type, still, tr.p, W, H, P.trColor, mine.get(tr.type) || shared.get(tr.type) || gone.get(tr.type));

  const far = roll && shot && roll.way === "room" && personReady() && ["stack", "behind", "far"].includes(shot.design); // the clip stands behind the person
  if (far) {
    if (farRoom.width !== W || farRoom.height !== H) { farRoom.width = W; farRoom.height = H; }
    farCtx.clearRect(0, 0, W, H);
    pose(farCtx, roll, t, W, H, (to, o) => drawRoll(to, o, W, H, t));
  } else if (roll) pose(ctx, roll, t, W, H, (to, o) => drawRoll(to, o, W, H, t));
  const draw = (g) => pose(ctx, g, t, W, H, (to, o) => drawerOf(o)(to, o, t, W, H));
  const person = (capBehind || scene?.behind || (!roll && shown.some((g) => g.behind))) && personReady() ? cutOutPerson(view, !!scene?.behind) : null;
  if (shot) paintShot(shot, t, far ? null : roll, far ? farRoom : null, clip, second);
  else if (scene) pose(ctx, scene, t, W, H, (to, o) => drawScene(to, P.graphics.some((g) => g.tpl === "shot") ? { ...o, cut: true } : o, t, W, H, pictures.get(o.image)));
  shown.filter((g) => g.behind).forEach(draw);
  if (capBehind) drawCaption(ctx, cap, spoken(sized(look, cap), cap), W, H, t, "back");
  if (person) ctx.drawImage(person, 0, 0);
  shown.filter((g) => !g.behind).forEach(draw);
  // white words would vanish on a light scene
  const on = scene && isLight(scene.bg) && look.layout !== "pill" ? { ...look, color: "#15161c", highlight: isLight(look.highlight) ? (isLight(scene.color) ? "#15161c" : scene.color) : look.highlight, glow: 0 } : look;
  if (cap) drawCaption(ctx, cap, spoken(sized(on, cap), cap), W, H, t, capBehind ? "front" : "all");
  secondLine(cap, on, t);
  drawLogo(ctx, P.logo, t, total, W, H);
  boxes = null;
  showPicked();
}

const SPEAKERS = { 2: "#8fd3ff", 3: "#ffb3c7", 4: "#b9f0a5" }; // the first one has the colour of the style
/** Everybody who speaks has a colour of their own. */
const DARK = { 2: "#1466c2", 3: "#c2255c", 4: "#2b8a3e" }; // for styles that write on white
const spoken = (style, cap) => { const who = cap.chunk.words[0].who; return who > 1 ? { ...style, color: P.speakers?.[who] || (style.layout === "pill" || !isLight(style.color) ? DARK : SPEAKERS)[who] || style.color } : style; };
const lowest = new Map(); // how far down a caption goes, so that the second line stands under it
function secondLine(cap, style, t) {
  const now = P.showCaptions && P.showSecond !== false && captionAt(captions, t), text = now && now.chunk.words[now.active].tl;
  if (!text) return;
  const W = view.width, H = view.height, gap = Math.min(W, H) * 0.05;
  if (!cap) return drawSecond(ctx, text, W, H, H * (H > W ? 0.86 : 0.92), 0.66); // a shot or a scene has the words
  const key = JSON.stringify([cap.chunk.start, cap.chunk.words.length, style.y, style.scale, style.font, P.style, W, H]);
  if (!lowest.has(key)) {
    if (lowest.size > 300) lowest.clear();
    lowest.set(key, boundsOf((c, w, h) => drawCaption(c, cap, sized(style, cap), w, h, cap.chunk.end, "all")) || [0, style.y, 1, style.y]);
  }
  const [, top, , low] = lowest.get(key), under = low * H + gap;
  drawSecond(ctx, text, W, H, under > H * 0.95 ? top * H - gap : under, 0.42);
}

const shotFrame = document.createElement("canvas"), shotCtx = shotFrame.getContext("2d");
/** A place in the picture of a video, as it stands in the shape of the edit. */
function inView(mediaId, [x, y]) {
  const { video } = media.get(mediaId) || {};
  if (!video?.videoWidth) return [x, y];
  const [cx, cy, cw, ch] = cropRect(video.videoWidth, video.videoHeight, view.width, view.height, P.focus), fit = (v) => Math.min(0.94, Math.max(0.06, v));
  return [fit((x * video.videoWidth - cx) / cw), fit((y * video.videoHeight - cy) / ch)];
}
const farRoom = document.createElement("canvas"), farCtx = farRoom.getContext("2d");
let shotNow = null; // what the shot on the canvas was made of, to find out where its layers are
/** A whole shot: what is on the canvas becomes a part of it. roll: the clip that is on it in place of the speaker. room: a clip behind the person. */
function paintShot(g, t, roll, room, clip, src) {
  if (shotFrame.width !== view.width || shotFrame.height !== view.height) { shotFrame.width = view.width; shotFrame.height = view.height; }
  shotCtx.drawImage(view, 0, 0);
  const before = P.graphics.find((o) => o.tpl === "shot" && !o.off && Math.abs(o.end - g.start) < 0.05) || null, one = !personReady() && cutsOut(g) ? { ...g, ...(cutsOut({ design: g.design }) && { design: "full" }), ...(g.layers && { layers: g.layers.map((o) => (o.type === "person" ? { type: "person", part: o.part, x: 0, y: 0, at: 0 } : { ...o, behind: false, ...(o.type === "flock" && o.behind && { off: true }) })) }) } : g; // until the AI is there
  const stands = !!roll?.way && !!roll.subject, key = stands && rollKey(roll, t);
  const parts = {
    frame: shotFrame, words: shotWords(g), before, plain: !!roll, inside: !!roll?.way, stands, clear: roll?.thing, room, size: [view.width, view.height],
    person: () => (personReady() ? cutFine(shotFrame, cutKey(clip, src), !!run, cutKey(clip, src, -1)) : null),
    subject: () => (stands && (roll.subject !== "person" || personReady()) ? cutSubject(shotFrame, roll.subject, key, !!run, rollKey(roll, t, -1)) : null),
  };
  shotNow = { id: g.id, t, one, parts };
  drawShot(ctx, one, t, parts);
}
const CUTS_A_SECOND = 25;
let grain = CUTS_A_SECOND; // how many moments of a second have a cut-out of their own; the film has one for each picture
/** Which moment of a clip this is, for its cut-out. by: so many pictures later. */
function rollKey(roll, t, by = 0) {
  const n = isPhoto(roll.roll) ? 0 : Math.round((t - roll.start) * grain), key = (i) => `${roll.roll}:${roll.skip || 0}:${grain}:${i}:${view.width}x${view.height}:${JSON.stringify([roll.focus, roll.x, roll.y, roll.scale, roll.rotate, roll.keys, roll.subject])}`;
  return (run && !by ? [0, -1, 1, -2, 2, -3, 3].map((d) => key(n + d)).find(hasCut) : "") || key(n + by);
}
/** The cut-out of a moment is kept, so that playing and exporting are smooth. */
function cutKey(clip, src, by = 0) {
  const n = Math.round(src * grain) + by, key = (i) => `${clip?.mediaId}:${grain}:${i}:${view.width}x${view.height}:${P.focus}`;
  return (run && !by ? [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6].map((d) => key(n + d)).find(hasCut) : "") || key(n);
}
/** Cut the person out of every picture that needs it, before the video is recorded in real time. */
async function cutAhead() {
  const covered = (g) => rollAt(P.graphics, (g.start + g.end) / 2), list = P.graphics.filter((g) => { const roll = g.tpl === "shot" && !g.off && covered(g); return g.tpl === "shot" && !g.off && (roll ? (roll.way === "room" && cutsOut(g)) || (roll.way && roll.subject) : cutsOut(g)); }), all = list.reduce((s, g) => s + g.end - g.start, 0);
  let done = 0;
  for (const g of list) {
    const once = covered(g) && covered(g).way !== "room" && !setBehind(g); // only to find a free place for the words
    for (let t = g.start; t < (once ? g.start + 0.01 : g.end); t += 1 / 25) {
      if (!$("exportDialog").open) return;
      const at = locate(P.clips, t), roll = rollAt(P.graphics, t);
      if (at && !hasCut(roll && roll.way !== "room" ? rollKey(roll, t) : cutKey(at.clip, slowSrc(at.clip, at.src)))) await show(t);
      $("exportBar").value = (done + t - g.start) / all;
    }
    done += g.end - g.start;
  }
  $("exportBar").value = 0;
}
const shotWords = (g) => words.filter((w) => w.start >= g.start - (g.lead || 0) - 0.05 && w.start < g.end - (g.tail || 0) - 0.05);

// ---------- moving things on the preview ----------
const probe = document.createElement("canvas"), probeCtx = probe.getContext("2d", { willReadFrequently: true });
/** Where something is drawn, as [left, top, right, bottom] from 0 to 1, or null if nothing shows. */
function boundsOf(draw) {
  const W = view.width, H = view.height, k = 240 / Math.max(W, H);
  probe.width = Math.ceil(W * k);
  probe.height = Math.ceil(H * k);
  probeCtx.scale(k, k);
  draw(probeCtx, W, H);
  const { data, width, height } = probeCtx.getImageData(0, 0, probe.width, probe.height);
  let l = width, t = height, r = -1, b = -1;
  for (let y = 0, i = 3; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    if (data[i] < 110) continue; // glow and shadow don't count
    if (x < l) l = x;
    if (x > r) r = x;
    if (y < t) t = y;
    b = y;
  }
  return r < 0 ? null : [l / width, t / height, (r + 1) / width, (b + 1) / height];
}

let boxes = null; // everything that can be moved in the picture now, topmost first
function movable() {
  if (boxes) return boxes;
  const { cap, capBehind, scene, shown } = onScreen(T), look = lookNow(shown), list = [];
  const add = (item, box) => box && list.push({ ...item, box });
  const caption = (part) => add({ cap, part }, boundsOf((c, W, H) => drawCaption(c, cap, sized(look, cap), W, H, cap.chunk.end, part)));
  const graphic = (g) => add({ g }, boundsOf((c, W, H) => pose(c, g, T, W, H, (to, o) => (o.move ? drawTitle(to, { ...o, still: true }, T, W, H) : drawerOf(o)(to, o, T, W, H)), true)));
  const place = (g, more) => boundsOf((c, W, H) => pose(c, g, T, W, H, (to, o) => drawScene(to, { ...o, ...more }, T, W, H, pictures.get(o.image), true), true));
  if (comp && scene?.id === comp && scene.tpl === "shot") {
    if (shotNow?.id === comp && shotNow.one.id === comp) layersOf(scene).forEach((o, i) => {
      if (o.off || nameOfLayer(scene, o, shotNow.parts.words) === "") return;
      add({ g: scene, i }, o.type === "room" ? [0, 0, 1, 1] : boundsOf((c, W, H) => drawShot(c, { ...shotNow.one, layers: [{ ...o, opacity: 1, ...(o.keys && { keys: { ...o.keys, opacity: [] } }) }, ...layersOf(scene).filter((q) => q !== o && isOwn(q)).map((q) => ({ ...q, off: true }))] }, shotNow.t, { ...shotNow.parts, bare: true, size: [W, H] })));
    });
    return (boxes = list.reverse());
  }
  if (comp) { // inside a motion graphic only its layers can be moved
    if (scene?.id === comp && itemsOf(scene)) itemsOf(scene).forEach((_, i) => add({ g: scene, i }, place(scene, { only: i })));
    return (boxes = list.reverse());
  }
  if (cap) caption(capBehind ? "front" : "all");
  shown.filter((g) => !g.behind).reverse().forEach(graphic);
  if (capBehind) caption("back");
  shown.filter((g) => g.behind).reverse().forEach(graphic);
  if (scene && scene.tpl !== "shot") add({ g: scene }, place(scene));
  return (boxes = list.filter((o) => (o.g ? !o.g.lock : !P.capLock)));
}
/** The picture's place on the page; the canvas element is larger than what it shows. */
function picture() {
  const r = view.getBoundingClientRect(), k = Math.min(r.width / view.width, r.height / view.height);
  const w = view.width * k, h = view.height * k;
  return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, w, h };
}
function under(e) {
  const p = picture(), x = (e.clientX - p.left) / p.w, y = (e.clientY - p.top) / p.h, near = (e.pointerType === "mouse" ? 6 : 14) / p.w;
  const hits = movable().filter(({ box: [l, t, r, b] }) => x > l - near && x < r + near && y > t - near && y < b + near);
  return hits.find(isPicked) || hits[0]; // what is already picked wins over what lies on top of it
}
const isPicked = (o) => (o.i !== undefined ? isOn("part", o.i) : o.g ? isOn("graphic", o.g.id) : isCap(o.cap.chunk));

function showPicked() {
  const frame = $("picked"), hit = !run && selected && selected.type !== "clip" && P.clips.length && movable().filter(isPicked);
  const o = hit && (hit.find((h) => h.part === pickedPart) || hit[0]);
  frame.hidden = !o;
  if (!o) return;
  const p = picture(), s = $("stage").getBoundingClientRect(), [l, t, r, b] = o.box;
  Object.assign(frame.style, { left: `${p.left - s.left + l * p.w - 6}px`, top: `${p.top - s.top + t * p.h - 6}px`, width: `${(r - l) * p.w + 12}px`, height: `${(b - t) * p.h + 12}px` });
}
let pickedPart = null; // captions behind the speaker come in two parts

/** Drag a layer of the open motion graphic. It is measured in the smaller side of the picture, from the middle of the graphic. */
function dragPartHere(e, i) {
  const g = openGraphic(), now = moved(g, T - g.start), { o, at } = ownerOf(`in:${i}`), from = { ...moved(o, at) }, p = picture(), u = Math.min(view.width, view.height) * now.size, a = (-(now.rotate || 0) * Math.PI) / 180;
  drag(e, (ev) => {
    if (!dragged) { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; remember(); dragged = true; }
    const dx = ((ev.clientX - e.clientX) / p.w) * view.width / u, dy = ((ev.clientY - e.clientY) / p.h) * view.height / u, inside = (v) => Math.max(-1.5, Math.min(1.5, v));
    ownerOf(`in:${i}`, true).put({ x: inside(from.x + dx * Math.cos(a) - dy * Math.sin(a)), y: inside(from.y + dx * Math.sin(a) + dy * Math.cos(a)) });
    refresh();
  }, () => view.classList.remove("moving"));
}
/** What a drag changes: the object, and the names of its left-right and up-down settings. */
function placeOf(o) {
  if (o.g) return [P.graphics.find((g) => g.id === o.g.id), "x", "y"];
  if (o.part === "front") return [P, "frontX", "frontY"];
  const w = o.cap.chunk.words.find((v) => v.at);
  if (w) return [w.cap ? P.edited.find((c) => c.id === w.cap).at : P.words[w.mediaId][w.index].at, 0, 1];
  return [P, "capX", o.part === "back" ? "behindY" : "capY"];
}
view.addEventListener("pointerdown", (e) => {
  if (e.button || busy || exporting || !P.clips.length) return;
  if (run) { stop(); return show(T); }
  if (colour.press(e)) return;
  const o = under(e);
  if (!o) { // twice on a shot opens its layers
    const { scene } = onScreen(T);
    if (!comp && scene?.tpl === "shot" && twice(scene.id)) return enter(scene);
    return select(null);
  }
  e.preventDefault();
  pickedPart = o.part ?? null;
  if (!isPicked(o)) select(o.i !== undefined ? { type: "part", id: o.i } : o.g ? { type: "graphic", id: o.g.id } : pickCap(o.cap.chunk));
  if (o.i !== undefined) { view.classList.add("moving"); return dragPartHere(e, o.i); }
  const [own, kx, ky] = placeOf(o), from = o.g ? moved(own, nowIn(own)) : own, x0 = from[kx], y0 = from[ky], p = picture();
  view.classList.add("moving");
  drag(e, (ev) => {
    if (!dragged) { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; remember(); dragged = true; }
    const [to] = placeOf(o), inside = (v) => Math.max(0.02, Math.min(0.98, v));
    const x = inside(x0 + (ev.clientX - e.clientX) / p.w), middle = Math.abs(x - 0.5) < 0.015;
    setNow(to, { [kx]: middle ? 0.5 : x, [ky]: inside(y0 + (ev.clientY - e.clientY) / p.h) }, o.g ? nowIn(to) : 0); // the middle is a little sticky
    if (o.g) to.auto = false;
    $("middle").hidden = !middle;
    if (middle) $("middle").style.left = `${p.left - $("stage").getBoundingClientRect().left + p.w / 2}px`;
    refresh();
  }, () => {
    view.classList.remove("moving");
    $("middle").hidden = true;
    if (!dragged && o.g && twice(o.g.id)) enter(o.g);
  });
  showPicked();
});
let hovering = false;
view.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || e.buttons || run || hovering || !P.clips.length) return;
  hovering = true;
  requestAnimationFrame(() => { hovering = false; if (!run) view.style.cursor = under(e) ? "grab" : ""; });
});

let showing = false, showAgain = false;
/** Move the playhead and show that frame. Fast scrubbing skips frames it can't keep up with. */
async function show(t) {
  T = comp ? Math.max(zero(), Math.min(zero() + span() - 1 / FPS, t)) : Math.max(0, Math.min(total, t));
  movePlayhead();
  if (showing) { showAgain = true; return; }
  showing = true;
  try { do {
    showAgain = false;
    const at = locate(P.clips, T);
    if (!at || run) break;
    const m = media.get(at.clip.mediaId);
    await fetchStill(T);
    const roll = P.showGraphics && rollAt(P.graphics, T);
    await Promise.all([seek(m.video, Math.min(at.src, m.duration - 0.03)), seekSlow(at.clip, at.src), roll && seekRoll(roll, T)]);
    if (!run) paint(m.video, T, at.clip);
  } while (showAgain); } finally { showing = false; }
  if (!run && hasKeys(selected && getSelected()) && !$("props").contains(document.activeElement)) { propsKey = null; renderProps(); } // its numbers are others here
}
const repaint = () => { if (!run) show(T); };

// ---------- playing (the preview and the export use the same loop) ----------
let run = null; // the playback in progress

/** Where the voice, the music and all other sounds come together. */
function mixer(ac) {
  const out = ac.createGain(), voice = ac.createGain(), music = ac.createGain(); // music goes down while somebody speaks
  out.connect(ac.destination);
  // catches the peaks when a quiet voice is brought to full loudness. The browser makes it louder by itself, which is taken back.
  const limit = ac.createDynamicsCompressor(), back = ac.createGain(), most = -4, ratio = 20;
  for (const [k, v] of Object.entries({ threshold: most, knee: 0, ratio, attack: 0.002, release: 0.12 })) limit[k].value = v;
  back.gain.value = 10 ** (((most - most / ratio) / 20) * 0.6);
  voice.connect(limit).connect(back).connect(out);
  music.connect(out);
  return { out, voice, music };
}
function connectSound() {
  const ac = audio();
  if (!connectSound.out) Object.assign(connectSound, mixer(ac));
  for (const m of media.values()) {
    if (m.node) continue;
    m.node = ac.createMediaElementSource(m.video);
    m.level = ac.createGain();
    m.node.connect(m.level).connect(connectSound.voice);
    // iPhone only lets a video play later if it was started once during a tap
    m.video.play().then(() => { if (!run || run.video !== m.video) m.video.pause(); }, () => {});
  }
  connectSound.voice.gain.value = P.sound ? 1 : 0;
  return Promise.all([ac.resume(), loadSounds(), ...P.graphics.filter(isSong).map((g) => loadSong(g.sound).then((ok) => ok && songBuffer(g)))]);
}

const ringing = new Map(); // id of a sound on the timeline -> what stops it
/** Start the sounds that belong to this moment, also in their middle after a jump. */
function ring(t) {
  if (!P.showSounds) return;
  for (const s of P.graphics) {
    if (!s.sound || s.off || ringing.has(s.id) || t < s.start || t >= s.end - 0.02) continue;
    const from = t - s.start < 0.08 ? 0 : t - s.start;
    ringing.set(s.id, ringOne(s, connectSound, from));
  }
}
const ringOne = (s, mix, from, at) => playSound(s.sound, s.duck ? mix.music : mix.out, { vol: s.vol, from, at, len: s.end - s.start - from, loop: !isSong(s) && !!(s.loop || SOUNDS[s.sound]?.loop), ...(isSong(s) && { buf: songBuffer(s) }) });
/** Music makes room for the voice, a little before it starts. */
function makeRoom(t) {
  const to = roomAt(t);
  connectSound.music.gain.setTargetAtTime(to, audio().currentTime, to < 1 ? 0.12 : 0.4);
}
function roomAt(t) {
  const speaks = words.some((w) => t > w.start - 0.3 && t < w.end + 0.45);
  const strong = P.graphics.some((g) => g.hero && !g.off && t > g.start - 0.2 && t < g.end); // the moment it is all about
  return speaks ? (strong ? 0.55 : 0.4) : 1;
}
function hush() {
  restSlow();
  stopRolls();
  ringing.forEach((end) => end());
  ringing.clear();
}

function cutSound(clip, mix = connectSound, at) {
  const name = clip.tr ? P.trSound : STYLES[P.style].whoosh && "whoosh";
  if (name) playSound(name, mix.out, { vol: 0.35, at });
}
/** Everything that is heard, from the first to the last second, without playing it: the same as playFrom() lets sound. */
async function wholeSound() {
  const ac = soundSheet(total), mix = mixer(ac), heard = new Map();
  mix.voice.gain.value = P.sound ? 1 : 0;
  for (const m of usedMedia()) heard.set(m.id, await ac.decodeAudioData(await (m.isClean ? m.cleanFile : m.file).arrayBuffer()).catch(() => null)); // null: a video without sound
  let at = 0;
  P.clips.forEach((c, i) => {
    const long = c.e - c.s, buf = heard.get(c.mediaId), before = P.clips[i - 1], after = P.clips[i + 1], level = P.evenVoice ? P.levels[c.mediaId] : null;
    const joins = (a, b) => a && b && a.mediaId === b.mediaId && Math.abs(a.e - b.s) < 0.02;
    if (i && (c.tr || !joins(before, c))) cutSound(c, mix, at);
    if (buf && c.s < buf.duration) {
      const n = ac.createBufferSource(), g = ac.createGain(), end = at + Math.min(long, buf.duration - c.s), fade = 0.012;
      n.buffer = buf;
      g.gain.setValueAtTime(joins(before, c) ? levelAt(level, c.s) : 0, at);
      g.gain.linearRampToValueAtTime(levelAt(level, c.s + fade), at + fade);
      for (const [t, v] of level || []) if (t > c.s + fade && t < c.e - fade) g.gain.linearRampToValueAtTime(v, at + t - c.s);
      g.gain.linearRampToValueAtTime(levelAt(level, c.e - fade), Math.max(at + fade, end - fade));
      if (!joins(c, after)) g.gain.linearRampToValueAtTime(0, end);
      n.connect(g).connect(mix.voice);
      n.start(at, c.s, long);
    }
    at += long;
  });
  if (P.showSounds) for (const s of P.graphics) if (s.sound && !s.off && s.start < total && s.end > 0.02) ringOne(s, mix, Math.max(0, -s.start), Math.max(0, s.start));
  let room = roomAt(0);
  mix.music.gain.setValueAtTime(room, 0);
  for (let t = 0; t < total; t += 1 / FILM_FPS) {
    const to = roomAt(t);
    if (to !== room) mix.music.gain.setTargetAtTime(to, t, to < 1 ? 0.12 : 0.4);
    room = to;
  }
  return ac.startRendering();
}
/** The exact picture of a moment, for the film. */
async function drawExactly(t) {
  const at = locate(P.clips, t), m = media.get(at.clip.mediaId), roll = P.showGraphics && rollAt(P.graphics, t);
  await fetchStill(t);
  await Promise.all([seek(m.video, Math.min(at.src, m.duration - 0.03)), seekSlow(at.clip, at.src), roll && seekRoll(roll, t)]);
  T = t;
  paint(m.video, t, at.clip);
  movePlayhead();
}
/** The film, made picture by picture. Undefined when this browser or this computer can't, so that it is recorded while it plays. */
async function filmExactly() {
  const long = usedMedia().some((m) => m.duration > 1800); // its whole sound wouldn't fit in memory
  const kind = !long && await filmKind(view.width, view.height).catch(() => null);
  if (!kind) return undefined;
  const began = performance.now(), name = $("exportTitle").textContent;
  try {
    grain = FILM_FPS;
    const sound = await wholeSound();
    while (showing) await new Promise((r) => setTimeout(r, 20));
    return await makeFilm({ canvas: view, seconds: total, kind, sound, draw: drawExactly, going: () => exporting, on: (part) => {
      $("exportBar").value = part;
      const left = ((performance.now() - began) / 1000 / part) * (1 - part);
      if (part > 0.04) $("exportTitle").textContent = `${name}, ${left > 75 ? `about ${Math.round(left / 60)} minutes` : "about a minute"} left`;
    } });
  } catch (err) {
    console.warn("The video is recorded while it plays instead:", err);
    return undefined;
  } finally {
    grain = CUTS_A_SECOND;
    $("exportTitle").textContent = name;
  }
}
async function playFrom(t, { onJump = () => {}, onRoll = () => {}, hold = false } = {}) {
  const me = (run = { video: null });
  const live = () => run === me;
  const from = locate(P.clips, t);
  let offset = from.offset, prev = null;
  await fetchStill(t);
  for (let i = from.i; i < P.clips.length && live(); i++) {
    const c = P.clips[i], { video: v, level: sound } = media.get(c.mediaId), volume = P.evenVoice ? P.levels[c.mediaId] : null, after = P.clips[i + 1];
    const goesOn = after && after.mediaId === c.mediaId && Math.abs(c.e - after.s) < 0.02;
    const smooth = prev && prev.mediaId === c.mediaId && Math.abs(prev.e - c.s) < 0.02 && !v.paused;
    if (!smooth) {
      hush(); // a jump takes a moment; what still sounds goes on after it
      if (me.video) { me.video.pause(); onJump(); }
      me.video = v;
      // a recording lets the next piece run up unheard, or the moment in which it starts would be a pause in the finished video
      const lead = hold && prev ? Math.min(0.3, c.s) : 0, begin = i === from.i ? t : offset, roll = P.showGraphics && rollAt(P.graphics, begin);
      await Promise.all([seek(v, i === from.i ? from.src : c.s - lead), seekSlow(c, i === from.i ? from.src : c.s), roll && seekRoll(roll, begin)]);
      if (!live()) break;
      if (lead) {
        await v.play();
        while (live() && !v.ended && v.currentTime < c.s - 0.01) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 40); });
        if (!live()) break;
      }
      paint(v, Math.max(offset, offset + v.currentTime - c.s), c);
      onRoll();
      if (prev) cutSound(c);
      if (sound) rise(sound, volume, v.currentTime);
      await v.play();
    } else if (c.tr) cutSound(c);
    await new Promise((done) => {
      const tick = async () => {
        if (!live()) return done();
        if (hold && document.hidden) { // browsers freeze hidden tabs: wait for the tab to come back
          v.pause(); hush(); onJump();
          while (document.hidden) await once(document, "visibilitychange");
          if (!live()) return done();
          onRoll(); await v.play();
        }
        const src = v.currentTime;
        T = Math.max(offset, Math.min(offset + c.e - c.s, offset + src - c.s));
        if (comp && !exporting && T > zero() + span() - 1.5 / FPS) { stop(); show(T); return done(); }
        runSlow(c, src, after);
        paint(v, T, c);
        // keep the last picture before the cut; by the time the cut is noticed, the next shot may already show
        if (P.clips[i + 1]?.tr && src > c.e - 0.3 && src < c.e - 0.02) keepStill(c, T);
        ring(T);
        makeRoom(T);
        if (sound) follow(sound, volume, src, goesOn ? Infinity : c.e - 0.02 - src);
        if (P.showGraphics) runRolls(P.graphics, T);
        movePlayhead(true);
        if (src >= c.e - 0.02 || v.ended) return done();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    offset += c.e - c.s;
    if (live() && P.clips[i + 1]?.tr && stillKey !== keyOf(c)) keepStill(c, offset - 0.01);
    prev = c;
  }
  me.video?.pause();
  const finished = live();
  if (finished || !run) hush();
  if (finished) { run = null; T = total; }
  return finished;
}

function stop() {
  if (!run || exporting) return;
  run.video?.pause();
  run = null;
  hush();
  playIcon();
}
async function togglePlay() {
  if (!P.clips.length || exporting) return;
  if (run) { stop(); show(T); return; }
  await connectSound();
  const playing = playFrom(T >= zero() + span() - 0.07 ? zero() : T);
  playIcon();
  try {
    if (await playing) { playIcon(); movePlayhead(); }
  } catch (err) {
    if (err.name === "AbortError") return; // paused while play() was starting
    stop();
    say(`Couldn't play the video: ${err.message}`, { bad: true });
  }
}
function playIcon() {
  $("playBtn").querySelector("use").setAttribute("href", run ? "#i-pause" : "#i-play");
  $("playBtn").setAttribute("aria-label", run ? "Pause" : "Play");
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

// ---------- timeline ----------
let scale = 40; // pixels per second
const x = (t) => t * scale;
/** Where the timeline starts and how long it is: the whole video, or the motion graphic that is open. */
const zero = () => openGraphic()?.start || 0, span = () => { const g = openGraphic(); return g ? g.end - g.start : total; };
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60 < 10 ? "0" : "") + (Math.floor((t % 60) * 10) / 10).toFixed(1)}`;

function movePlayhead(follow = false) {
  $("now").textContent = layered() ? timecode(T - zero()) : clock(T);
  $("frames").textContent = `${String(Math.round((T - zero()) * FPS)).padStart(5, "0")} (${FPS}.00 fps)`;
  colour.tick();
  const px = x(T - zero());
  showNumbers();
  $("playhead").style.transform = `translateX(${px}px)`;
  if (follow && (px > scroller.scrollLeft + scroller.clientWidth - 40 || px < scroller.scrollLeft)) scroller.scrollLeft = px - 60;
}

const fitScale = () => Math.max(0.5, (scroller.clientWidth - 24) / Math.max(1, span()));
const MAX_SCALE = 500;
/** at: the time that stays where it is on the screen. */
function setScale(s, at = T) {
  const anchor = x(at - zero()) - scroller.scrollLeft;
  scale = Math.min(MAX_SCALE, Math.max(Math.min(fitScale(), 40), s));
  renderTimeline();
  scroller.scrollLeft = x(at - zero()) - anchor;
}
function zoomRange() { return [Math.min(fitScale(), 40), MAX_SCALE]; }

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function place(node, start, end) {
  node.style.left = `${x(start - zero())}px`;
  node.style.width = `${Math.max(3, x(end - start) - 1)}px`;
  return node;
}
/** Edges to drag, unless the item is too short on screen to leave room for dragging the item itself. */
function grips(b, { start, end }) {
  const w = x(end - start);
  if (w >= 16) b.append(el("span", "grip l"), el("span", "grip r"));
  b.classList.toggle("tiny", w < 34);
  return b;
}
const isOn = (type, id) => selected?.type === type && selected.id === id;

// On a computer the timeline is a list of layers: captions, one row for each graphic (the upper one is in front), one for
// each sound, then the video, with a row for each of its clips. On a phone it stays four rows.
const layered = () => !phone.matches;
const unfolded = new Set(["clips"]); // "clips", "captions", and the ids of graphics that show their numbers
const nameOf = (g) => (g.sound ? soundName(g.sound) : g.text?.replace(/\s+/g, " ") || (g.icon ? artLabel(g.icon) : g.roll ? rollFile(g.roll)?.name || "Clip" : g.recipe?.name || (g.tpl === "shot" ? `${SHOTS[g.design]?.label}: ${shotWords(g).map((w) => w.word).join(" ")}` : TEMPLATES[g.tpl]?.label)) || "Graphic");
const iconOf = (g) => (g.sound ? "note" : g.roll ? "film" : g.tpl ? "motion" : g.icon ? "word" : "text");
const kindOf = (g) => (g.sound ? "snd" : g.tpl ? "scene" : g.roll ? "vid" : "gfx");

function captionItem(c, i) {
  const b = place(el("button", "item cap" + (isHot(pickCap(c)) ? " on" : ""), c.words.map((w) => w.word).join(" ")), c.start, c.end);
  b.dataset.caption = i;
  return grips(b, c);
}
function graphicItem(g) {
  const b = place(el("button", `item ${kindOf(g)}` + (g.tpl ? " scene" : "") + (g.off ? " dim" : "") + (isHot({ type: "graphic", id: g.id }) ? " on" : ""), nameOf(g)), g.start, g.end);
  b.dataset.graphic = g.id;
  return grips(b, g);
}
function clipItem(c, i, start, cls = "clip") {
  const b = place(el("button", cls + (isHot({ type: "clip", id: c.id }) ? " on" : "")), start, start + c.e - c.s);
  b.dataset.clip = c.id;
  if (i && c.tr) b.append(el("span", "join"));
  b.setAttribute("aria-label", `Clip ${i + 1}, ${(c.e - c.s).toFixed(1)} seconds`);
  b.append(el("span", "grip l"), el("span", "grip r"));
  return b;
}
const TURN = ["Rotation", [{ k: "rotate", by: 1, min: -3600, max: 3600, unit: "\u00b0" }]], CLEAR = ["Opacity", [{ k: "opacity", by: 100, min: 0, max: 1, unit: "%" }]];
/** The numbers under an unfolded layer: [name, [{ k, show, step, min, max, unit }]]. */
function numbersOf(g) {
  if (g.sound) return [["Audio Level", [{ k: "vol", by: 100, min: 0, max: 1, unit: "%" }]]];
  const out = [];
  if (typeof g.x === "number" && typeof g.y === "number") out.push(["Position", [{ k: "x", by: view.width, min: 0.02, max: 0.98 }, { k: "y", by: view.height, min: 0.02, max: 0.98 }]]);
  if (typeof g.size === "number") out.push(["Scale", [{ k: "size", by: 100, min: g.tpl ? 0.4 : 0.3, max: g.tpl ? 1.5 : 3, unit: "%" }]]);
  if (out.length) out.push(TURN);
  out.push(CLEAR);
  if (typeof g.tilt === "number") out.push(["3D Tilt", [{ k: "tilt", by: 100, min: -1, max: 1, unit: "%" }]]);
  return out;
}
/** Where a layer starts out, for the Reset next to its numbers. */
function startOf(g) {
  if (g.sound) return { vol: 0.5 };
  const o = g.tpl ? makeScene({ tpl: g.tpl }) : g.move ? { x: 0.5, y: 0.3, size: 1 } : g.icon ? makeCard({}) : { x: 0.5, y: 0.3, size: 1 };
  return { ...Object.fromEntries(["x", "y", "size", "tilt"].filter((k) => typeof g[k] === "number" && typeof o[k] === "number").map((k) => [k, o[k]])), ...(typeof g.x === "number" && { rotate: 0 }), opacity: 1 };
}
function renderLayers() {
  hotKeys = hotKeys.filter((h) => { const { o } = ownerOf(h.id); return o && keyNear(o, h.ks.split(",")[0], h.t); });
  const heads = { cap: [], gfx: [], vid: [] }, bars = { cap: [], gfx: [], vid: [] };
  const lane = (kind, cls, ...items) => { const d = el("div", `lane layer ${cls}`); d.append(...items); bars[kind].push(d); };
  /** The numbers of a layer, when its arrow is open, or only those with keyframes after U. */
  const numbersUnder = (id, title, numbers) => {
    if (!isOpen(id)) return;
    const own = ownerOf(id), few = brief.has(id), key = `${id}/folded`, shown = few || !unfolded.has(key);
    if (!few) { heads.gfx.push(groupHead(title, id, key, shown)); lane("gfx", "prop"); }
    if (shown) for (const [name, list] of numbers) {
      const on = keysOf(own.o, list[0].k).length > 0, ks = list.map((o) => o.k).join();
      if (few && !on) continue;
      heads.gfx.push(propHead(name, list.map((o) => ({ ...o, id, text: shownNumber(own, o.k, o.by) })), KEYFRAMES && !own.o.sound && { id, ks, on, here: !!keyNear(own.o, list[0].k, own.at) }));
      lane("gfx", "prop", ...keyMarks(own, id, ks));
    }
  };
  if (comp) {
    partsOf(openGraphic()).forEach((p, i) => {
      const ref = { type: "part", id: p.id }, hot = isHot(ref), id = `in:${p.id}`;
      heads.gfx.push(layerHead({ n: i + 1, name: p.name, icon: p.icon, kind: p.kind, hot, from: p.start - zero(), to: p.end - zero(), data: { part: p.id }, open: p.item ? isOpen(id) : null, ...(p.item && { eye: !p.item.off }) }));
      const b = place(el("button", `item ${p.kind}${p.item?.off ? " dim" : ""}${hot ? " on" : ""}`, p.name), p.start, p.end);
      b.dataset.part = p.id;
      lane("gfx", hot ? "hot" : "", p.item ? grips(b, p) : b);
      if (p.item) numbersUnder(id, "Transform", PART_NUMBERS);
    });
  }
  let n = 1;
  if (!comp && unfolded.has("captions")) captions.forEach((c, i) => {
    const hot = isHot(pickCap(c));
    heads.cap.push(layerHead({ n: ++n, name: c.words.map((w) => w.word).join(" "), icon: "text", kind: "cap", hot, inner: true, from: c.start, to: c.end, data: { caption: i } }));
    lane("cap", hot ? "hot" : "", captionItem(c, i));
  });
  if (!comp) for (const g of [...P.graphics.filter((o) => !o.sound).reverse(), ...P.graphics.filter((o) => o.sound)]) {
    const hot = isHot({ type: "graphic", id: g.id });
    heads.gfx.push(layerHead({
      n: ++n, name: nameOf(g), icon: iconOf(g), kind: kindOf(g), hot, from: g.start, to: g.end, data: { graphic: g.id },
      [g.sound ? "sound" : "eye"]: !g.off, lock: !!g.lock, open: isOpen(g.id), fx: !!g.move, ...(!g.sound && !g.roll && { behind: !!g.behind }), dim: g.sound ? !P.showSounds : !P.showGraphics,
    }));
    lane("gfx", (hot ? "hot" : "") + ((g.sound ? P.showSounds : P.showGraphics) ? "" : " dim"), graphicItem(g));
    numbersUnder(g.id, g.sound ? "Audio" : "Transform", numbersOf(g));
  }
  $("videoNumber").textContent = ++n;
  if (!comp && unfolded.has("clips")) {
    let at = 0;
    P.clips.forEach((c, i) => {
      const hot = isHot({ type: "clip", id: c.id }), len = c.e - c.s;
      heads.vid.push(layerHead({ n: ++n, name: media.get(c.mediaId).name, icon: "film", kind: "vid", hot, inner: true, lock: !!c.lock, fx: !!c.grade || !!c.tr, from: at, to: at + len, data: { clip: c.id } }));
      const b = clipItem(c, i, at, "item vid");
      b.prepend(media.get(c.mediaId).name);
      lane("vid", hot ? "hot" : "", b);
      at += len;
    });
  }
  for (const k of ["cap", "gfx", "vid"]) { $(`${k}Heads`).replaceChildren(...heads[k]); $(`${k}Rows`).replaceChildren(...bars[k]); }
  for (const [id, key] of [["foldCaptions", "captions"], ["foldClips", "clips"]]) $(id).setAttribute("aria-expanded", unfolded.has(key));
  $("capLock").classList.toggle("off", !P.capLock);
  $("capLock").setAttribute("aria-pressed", !!P.capLock);
  for (const b of document.querySelectorAll(".cols [data-for]")) b.classList.toggle("off", !P[b.dataset.for]);
}

function renderTimeline() {
  content.style.width = `${x(span()) + 24}px`;
  $("total").textContent = clock(span());
  const [lo, hi] = zoomRange();
  $("zoom").value = hi > lo ? Math.log(scale / lo) / Math.log(hi / lo) : 0;

  $("laneCaps").replaceChildren(...captions.map(captionItem));
  if (layered()) renderLayers();
  else {
    $("laneGfx").replaceChildren(...P.graphics.filter((g) => !g.sound).map(graphicItem));
    $("laneSnd").replaceChildren(...P.graphics.filter((g) => g.sound).map(graphicItem));
    for (const k of ["cap", "gfx", "vid"]) for (const part of ["Heads", "Rows"]) $(k + part).replaceChildren();
  }
  let offset = 0;
  $("clips").replaceChildren(...P.clips.map((c, i) => {
    const b = clipItem(c, i, offset);
    offset += c.e - c.s;
    return b;
  }));
  $("laneCaps").classList.toggle("dim", !P.showCaptions);
  $("laneGfx").classList.toggle("dim", !P.showGraphics);
  $("laneSnd").classList.toggle("dim", !P.showSounds);
  movePlayhead();
  drawStrips();
}

/** The ruler and the filmstrip are window-sized canvases redrawn on scroll, so long videos stay fast. */
function drawStrips() {
  const w = scroller.clientWidth, dpr = window.devicePixelRatio || 1, left = scroller.scrollLeft;
  const prep = (c, h) => {
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    }
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    return g;
  };
  const high = $("ruler").parentElement.clientHeight, low = layered() ? 14 : 0; // the bar that shows which part is in view lies over it
  const r = prep($("ruler"), high);
  const every = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * scale >= 64) || 600;
  r.font = '12px "Source Sans 3", sans-serif';
  r.textBaseline = "middle";
  if (total) for (let i = Math.floor(left / scale / every); x(i * every) < left + w; i++) {
    const t = i * every, px = x(t) - left;
    r.fillStyle = "#a6a6a6";
    const text = layered() && t < 60 ? (every < 1 && t % 1 ? `${String(Math.round((t % 1) * FPS)).padStart(2, "0")}f` : `${String(Math.floor(t)).padStart(2, "0")}s`) : every < 1 ? `${t}s` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    r.fillText(text, px + 4, low + 11);
    r.fillStyle = "#4d4d4d";
    r.fillRect(px, low + 5, 1, high);
    for (let k = 1; k < 5; k++) r.fillRect(px + (x(every) * k) / 5, high - 6, 1, 6);
  }

  const h = $("laneVid").clientHeight, film = prep($("film"), h);
  let offset = 0;
  if (h >= 30) for (const c of P.clips) { // a low row shows plain bars instead
    const a = x(offset) - left, b = a + x(c.e - c.s);
    offset += c.e - c.s;
    if (b < 0 || a > w) continue;
    const m = media.get(c.mediaId);
    film.save();
    film.beginPath();
    film.roundRect(a + 1, 4, Math.max(1, b - a - 3), h - 8, 1);
    film.clip();
    film.fillStyle = "#3b4a5c";
    film.fillRect(a, 0, b - a, h);
    const th = h - 26;
    if (m.thumbs.length) {
      const tw = (m.thumbs[0].width / m.thumbs[0].height) * th;
      for (let px = a + Math.max(0, Math.floor(-a / tw)) * tw; px < Math.min(b, w); px += tw) {
        const src = c.s + (px + tw / 2 - a) / scale;
        film.drawImage(m.thumbs[Math.max(0, Math.min(m.thumbs.length - 1, Math.floor(src / m.thumbEvery)))], px, 4, tw, th);
      }
    }
    if (m.peaks) {
      film.fillStyle = "#8fb4dc";
      for (let px = Math.max(a, 0); px < Math.min(b, w); px += 2) {
        const i = Math.floor((c.s + (px - a) / scale) * PEAKS_PER_SEC);
        const last = Math.max(i + 1, Math.floor((c.s + (px + 2 - a) / scale) * PEAKS_PER_SEC));
        let peak = 0;
        for (let k = i; k < last; k++) peak = Math.max(peak, m.peaks[k] || 0);
        const bar = Math.max(1, Math.min(1, peak * 1.3) * 16);
        film.fillRect(px, h - 5 - bar, 1.4, bar);
      }
    }
    film.restore();
  }
}
let stripsQueued = false;
function queueStrips() {
  if (stripsQueued) return;
  stripsQueued = true;
  requestAnimationFrame(() => { stripsQueued = false; drawStrips(); });
}
scroller.addEventListener("scroll", queueStrips);
new ResizeObserver(() => setScale(scale)).observe(scroller);
const heads = $("heads");
scroller.addEventListener("scroll", () => { heads.scrollTop = scroller.scrollTop; });
heads.addEventListener("scroll", () => { if (Math.abs(heads.scrollTop - scroller.scrollTop) > 1) scroller.scrollTop = heads.scrollTop; });
new ResizeObserver(() => { showPicked(); colour.showWindow(); }).observe($("stage"));

const timeAt = (e) => (e.clientX - content.getBoundingClientRect().left) / scale + zero();

/** Follow the pointer until it lifts. */
function drag(e, onMove, onEnd = () => {}) {
  const move = (ev) => { if (ev.pointerId === e.pointerId) onMove(ev); };
  const end = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", end);
    removeEventListener("pointercancel", end);
    onEnd();
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}

/** What lies there, as something to select. Nothing if it is locked. */
function refOf(target) {
  const part = target.closest?.("[data-part]"), o = target.closest?.("[data-graphic], [data-caption], [data-clip]");
  if (part) return { type: "part", id: partId(part.dataset.part) };
  const ref = !o ? null : o.dataset.graphic ? { type: "graphic", id: o.dataset.graphic } : o.dataset.clip ? { type: "clip", id: o.dataset.clip } : pickCap(captions[o.dataset.caption]);
  return ref && !isLocked(ref) ? ref : null;
}
const adding = (e) => e.ctrlKey || e.metaKey || e.shiftKey;

content.addEventListener("pointerdown", (e) => {
  if (e.button || !total || busy) return;
  const mouse = e.pointerType === "mouse"; // a finger first picks a thing, so that it can still scroll the timeline
  const ruler = e.target.closest(".ruler");
  if (tool !== "select" && !ruler && layered()) return useToolHere(e);
  if (ruler) {
    if (e.target.closest(".navigator")) return;
    stop();
    show(timeAt(e));
    return drag(e, (ev) => show(timeAt(ev)));
  }
  const mark = e.target.closest(".key");
  if (mark) return dragKeys(e, mark);
  const grip = e.target.closest(".grip"), ref = refOf(e.target);
  if (comp) return ref ? dragPart(e, ref, grip) : select(null);
  if (!ref) return mouse ? dragBox(e) : undefined;
  if (mouse && adding(e)) { toggle(ref); dragged = true; return; } // the click that follows changes nothing
  if (!grip && picks().length > 1 && isHot(ref)) return ref.type === "clip" ? dragClip(e, ref.id) : dragGroup(e, ref);
  if (ref.type === "graphic") return dragGraphic(e, ref.id, grip);
  if (!mouse && !isHot(ref)) return;
  if (ref.type === "caption") return dragCaption(e, captions[e.target.closest("[data-caption]").dataset.caption], grip);
  return grip ? trimClip(e, ref.id, grip.classList.contains("l")) : dragClip(e, ref.id);
});
content.addEventListener("click", (e) => { // a click, unlike pointerdown, is not fired when a finger scrolls
  if (!total || busy || comp || e.target.closest(".key")) return;
  if (e.target.closest("[data-graphic]")) { if (!e.detail && refOf(e.target)) select(refOf(e.target)); return; }
  if (e.target.closest(".ruler") || dragged || (tool !== "select" && layered())) return;
  stop();
  const ref = refOf(e.target);
  select(ref);
  if (ref?.type === "caption") show(getSelected().end - 0.03); // by then every word of it is on screen
  else if (e.detail) show(timeAt(e));
});

/** Draw a box; everything it touches is selected. With Ctrl or Shift it comes on top of what was selected. */
function dragBox(e) {
  const zero = content.getBoundingClientRect(), x0 = e.clientX - zero.left, y0 = e.clientY - zero.top;
  const had = adding(e) ? picks() : [], box = el("div", "marquee");
  let items = null, last = e, timer = 0;
  const all = () => [...content.querySelectorAll(".item, .clip")].flatMap((node) => {
    const r = node.getBoundingClientRect(), c = content.getBoundingClientRect(), ref = r.width && refOf(node);
    return ref ? [{ node, ref, l: r.left - c.left, r: r.right - c.left, t: r.top - c.top, b: r.bottom - c.top }] : [];
  });
  const draw = () => {
    const c = content.getBoundingClientRect(), x1 = Math.max(0, last.clientX - c.left), y1 = Math.max(0, last.clientY - c.top);
    const [l, r] = [Math.min(x0, x1), Math.max(x0, x1)], [t, b] = [Math.min(y0, y1), Math.max(y0, y1)];
    Object.assign(box.style, { left: `${l}px`, top: `${t}px`, width: `${r - l}px`, height: `${b - t}px` });
    for (const o of items) { o.in = o.l < r && o.r > l && o.t < b && o.b > t; o.node.classList.toggle("on", o.in || had.some((h) => sameRef(h, o.ref))); }
  };
  const slide = () => { // near an edge the timeline moves along
    const s = scroller.getBoundingClientRect(), by = (p, a, z) => (p < a ? p - a : p > z ? p - z : 0);
    const dx = by(last.clientX, s.left + 10, s.right - 10), dy = by(last.clientY, s.top + $("ruler").clientHeight, s.bottom - 10);
    if (dx || dy) { scroller.scrollLeft += Math.max(-14, Math.min(14, dx)); scroller.scrollTop += Math.max(-10, Math.min(10, dy)); draw(); }
    timer = requestAnimationFrame(slide);
  };
  drag(e, (ev) => {
    last = ev;
    if (!dragged) {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      dragged = true;
      stop();
      items = all();
      content.append(box);
      slide();
    }
    draw();
  }, () => {
    cancelAnimationFrame(timer);
    box.remove();
    if (!items) return;
    const list = [...had]; // a clip is there twice, in the film strip and in its own row
    for (const o of items) if (o.in && !list.some((h) => sameRef(h, o.ref))) list.push(o.ref);
    select(list.at(-1) || null, list);
  });
}

/** Move everything that is selected, except clips of the video: those only change places among each other. */
function dragGroup(e, ref) {
  e.preventDefault();
  stop();
  let from = null, lo, hi, hit, edges;
  drag(e, (ev) => {
    let d = (ev.clientX - e.clientX) / scale;
    if (!dragged) {
      if (Math.abs(ev.clientX - e.clientX) < 3) return;
      remember();
      dragged = true;
      from = picks().filter((r) => r.type !== "clip").map((r) => {
        const o = r.type === "graphic" ? resolve(r) : detach(resolve(r));
        return { type: r.type, id: o.id, start: o.start, end: o.end, hit: sameRef(r, ref) };
      });
      lo = Math.min(...from.map((o) => o.start));
      hi = Math.max(...from.map((o) => o.end));
      hit = from.find((o) => o.hit) || from[0];
      edges = edgesFor(...from);
    }
    d += snap(edges, lo + d, hi + d, hit.start + d, hit.end + d);
    d = Math.max(-lo, Math.min(total - hi, d));
    const now = new Map([...P.graphics, ...P.edited].map((o) => [o.id, o]));
    for (const o of from) Object.assign(now.get(o.id), { start: o.start + d, end: o.end + d }, o.type === "graphic" && { auto: false });
    refresh();
  }, () => {
    if (dragged) return;
    const o = resolve(ref); // just a click: from now on only this one
    select(ref);
    show(ref.type === "caption" ? o.end - 0.03 : timeAt(e));
  });
}

// ---------- the list of layers ----------
/** Change what a click on a switch means: all selected layers, if this one is among them. */
const along = (ref) => (isHot(ref) ? picks().filter((r) => r.type === "graphic") : [ref]).map((r) => P.graphics.find((g) => g.id === r.id));
heads.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]"), row = e.target.closest(".row");
  if (!b || busy) return;
  const own = b.dataset.ks && ownerOf(b.dataset.id), first = b.dataset.ks?.split(",")[0];
  const flip = (key) => { const list = along({ type: "graphic", id: row.dataset.graphic }), to = !list.find((g) => g.id === row.dataset.graphic)[key]; change(() => list.forEach((g) => { g[key] = to; })); };
  const fold = (key) => { if (unfolded.has(key)) unfolded.delete(key); else unfolded.add(key); brief.delete(key); renderTimeline(); };
  const act = {
    reset: () => change(() => { const it = ownerOf(b.dataset.id, true); it.put(it.part ? startOfPart(it) : startOf(it.o)); }),
    fold: () => fold(b.dataset.key || row.dataset.graphic || `in:${row.dataset.part}`),
    off: () => (row.dataset.part ? change(() => { const { o, g } = ownerOf(`in:${row.dataset.part}`, true); o.off = !o.off; g.auto = false; }) : flip("off")),
    watch: () => change(() => watch(b.dataset.id, b.dataset.ks.split(","))),
    keyhere: () => change(() => keyHere(b.dataset.id, b.dataset.ks.split(","))),
    keyback: () => { stop(); const key = keysOf(own.o, first).findLast((o) => o.t < own.at - 0.01); if (key) show(own.real(key.t)); },
    keynext: () => { stop(); const key = keysOf(own.o, first).find((o) => o.t > own.at + 0.01); if (key) show(own.real(key.t)); }, behind: () => flip("behind"),
    lock: () => change(() => {
      if (!row.dataset.graphic && !row.dataset.clip) P.capLock = !P.capLock;
      else { const o = [...P.graphics, ...P.clips].find((g) => g.id === (row.dataset.graphic || row.dataset.clip)); o.lock = !o.lock; }
      if (selected) { const left = picks().filter((r) => !isLocked(r)); selected = left.at(-1) || null; group = left; }
    }),
    all: () => $(b.dataset.for).click(),
  }[b.dataset.do];
  act();
});
heads.addEventListener("pointerdown", (e) => {
  if (e.button || !total || busy || e.target.closest("button")) return;
  const value = e.target.closest(".val");
  if (value) return scrub(e, value);
  const row = e.target.closest(".row"), ref = row && refOf(row);
  if (!ref) return;
  stop();
  if (comp) { select(ref); return drag(e, () => {}, () => { if (twice(`in:${ref.id}`)) toText(); }); }
  if (e.shiftKey && selected) { // from the selected one to this one
    const list = [...heads.querySelectorAll(".row:not(.gone)")].map(refOf).filter(Boolean), at = (r) => list.findIndex((o) => sameRef(o, r)), [a, b] = [at(selected), at(ref)];
    if (a < 0) return select(ref);
    return select(selected, list.slice(Math.min(a, b), Math.max(a, b) + 1).map((r) => (sameRef(r, selected) ? selected : r)));
  }
  if (adding(e)) return toggle(ref);
  const many = picks().length > 1 && isHot(ref);
  if (!many) select(ref);
  const g = ref.type === "graphic" && resolve(ref), sort = g && !g.sound && !$("layerFind").value && !P.graphics.some((o) => unfolded.has(o.id));
  // drag a name up or down: what is higher in the list lies in front in the picture
  const list = P.graphics.filter((o) => !o.sound).reverse(), moving = list.filter((o) => sameRef(ref, { type: "graphic", id: o.id }) || (many && isHot({ type: "graphic", id: o.id })));
  const others = list.filter((o) => !moving.includes(o)), first = list.indexOf(moving[0]), high = row.offsetHeight;
  let at = first, saved = false;
  drag(e, (ev) => {
    if (!sort || Math.abs(ev.clientY - e.clientY) < 5) return;
    dragged = true;
    const to = Math.max(0, Math.min(others.length, first + Math.round((ev.clientY - e.clientY) / high)));
    if (to === at) return;
    if (!saved) remember();
    saved = true;
    at = to;
    reorder(others.toSpliced(to, 0, ...moving));
    refresh();
  }, () => {
    if (many && !dragged) select(ref);
    if (!dragged && g && twice(g.id)) enter(g);
  });
});
/** list: all graphics that are seen, the front one first. */
function reorder(list) {
  const now = new Map(P.graphics.map((g) => [g.id, g]));
  P.graphics = [...list.map((g) => now.get(g.id)).reverse(), ...P.graphics.filter((g) => g.sound)];
  P.ordered = true;
}
/** Bring the selected graphics forward (1) or send them back (-1); far: all the way. */
function arrange(by, far) {
  const hot = picks().filter((r) => r.type === "graphic").map((r) => r.id), list = P.graphics.filter((g) => !g.sound).reverse();
  const moving = list.filter((g) => hot.includes(g.id)), others = list.filter((g) => !moving.includes(g));
  if (!moving.length || busy) return;
  const to = far ? (by > 0 ? 0 : others.length) : Math.max(0, Math.min(others.length, list.indexOf(moving[0]) - by));
  change(() => reorder(others.toSpliced(to, 0, ...moving)));
}
/** Drag a blue number, or click it to type. */
function scrub(e, node) {
  const { id, k, by, min, max } = node.dataset, own = ownerOf(id), from = valueAt(own.o, k, own.at), put = (v) => ownerOf(id, true).put({ [k]: Math.max(+min, Math.min(+max, v)) });
  e.preventDefault();
  drag(e, (ev) => {
    if (!dragged) { if (Math.abs(ev.clientX - e.clientX) < 3) return; stop(); remember(); dragged = true; }
    put(from + (ev.clientX - e.clientX) / by);
    refresh();
  }, () => {
    if (dragged) return;
    const field = el("input", "val");
    field.type = "text";
    field.value = Math.round(from * by * 10) / 10;
    field.onchange = () => { const v = parseFloat(field.value); if (Number.isFinite(v)) change(() => put(v / by)); };
    field.onblur = () => renderTimeline();
    field.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === "Escape") { if (ev.key === "Escape") field.onchange = null; field.blur(); } };
    node.replaceWith(field);
    field.select();
  });
}
const layerMenu = (e) => {
  const mark = e.target.closest(".key");
  if (mark && !busy) {
    e.preventDefault();
    if (!isKeyHot(mark.dataset.key, mark.dataset.ks, +mark.dataset.t)) pickKeys(mark, []);
    return menu({ x: e.clientX, y: e.clientY }, keyItems().slice(1));
  }
  const ref = refOf(e.target);
  if (!ref || busy || !layered()) return;
  e.preventDefault();
  if (!isHot(ref)) select(ref);
  menu({ x: e.clientX, y: e.clientY }, layerItems());
};
content.addEventListener("contextmenu", layerMenu);
heads.addEventListener("contextmenu", layerMenu);

// ---------- tools ----------
let tool = "select"; // select, hand, zoom, cut or text
function useTool(name) {
  tool = name;
  document.body.dataset.tool = name;
  for (const b of document.querySelectorAll("#toolbox [data-tool]")) { b.classList.toggle("on", b.dataset.tool === name); b.setAttribute("aria-pressed", b.dataset.tool === name); }
}
function useToolHere(e) { // on the timeline
  e.preventDefault();
  if (tool === "zoom") return setScale(scale * (e.altKey ? 1 / 1.5 : 1.5), timeAt(e));
  if (tool === "hand") {
    const { scrollLeft, scrollTop } = scroller;
    return drag(e, (ev) => { dragged = true; scroller.scrollLeft = scrollLeft - ev.clientX + e.clientX; scroller.scrollTop = scrollTop - ev.clientY + e.clientY; });
  }
  const ref = refOf(e.target);
  if (tool !== "cut" || !ref) return;
  const t = timeAt(e);
  stop();
  show(Math.abs(t - T) < 6 / scale ? T : t);
  select(ref);
  split();
}
$("stage").addEventListener("pointerdown", (e) => { // on the picture
  if (e.button || tool === "select" || !layered() || !P.clips.length || busy || !e.target.closest("#view, #stage") || e.target.closest(".comp, .start, .tab") || document.documentElement.classList.contains("colour-page")) return;
  e.stopPropagation();
  e.preventDefault();
  if (tool === "zoom") zoomComp(e.altKey ? -1 : 1);
  if (tool === "hand") { let last = e; drag(e, (ev) => { panComp(ev.clientX - last.clientX, ev.clientY - last.clientY); last = ev; }); }
  if (tool === "text") {
    const p = picture(), inside = (v) => Math.max(0.02, Math.min(0.98, v));
    addTitle("rise", { x: inside((e.clientX - p.left) / p.w), y: inside((e.clientY - p.top) / p.h) });
    useTool("select");
    setTimeout(() => $("props").querySelector("input[type=text], textarea")?.select());
  }
}, true);

let dragged = false; // so the click that ends a trim doesn't move the playhead
addEventListener("pointerdown", () => { dragged = false; }, true);

function trimClip(e, id, isLeft) {
  stop();
  const before = structuredClone({ clips: P.clips, graphics: P.graphics, edited: P.edited });
  const i = before.clips.findIndex((c) => c.id === id), c = before.clips[i];
  const start = clipStart(before.clips, i), max = media.get(c.mediaId).duration;
  drag(e, (ev) => {
    const d = (ev.clientX - e.clientX) / scale;
    if (!dragged) { if (Math.abs(ev.clientX - e.clientX) < 3) return; remember(); dragged = true; selected = { type: "clip", id }; }
    const next = isLeft
      ? { ...c, s: Math.max(0, Math.min(c.e - 0.1, c.s + d)) }
      : { ...c, e: Math.min(max, Math.max(c.s + 0.1, c.e + d)) };
    Object.assign(P, before);
    setClips(before.clips.with(i, next));
    refresh();
    show(isLeft ? start : start + next.e - next.s - 0.03);
  });
}

/** Drag a clip to another place in the order. */
function dragClip(e, id) {
  if (P.clips.length < 2) return;
  const before = structuredClone({ clips: P.clips, graphics: P.graphics, edited: P.edited });
  const many = picks().length > 1 && isHot({ type: "clip", id }), moving = before.clips.filter((c) => c.id === id || (many && isHot({ type: "clip", id: c.id })));
  const others = before.clips.filter((c) => !moving.includes(c));
  let at = before.clips.indexOf(moving[0]), saved = false;
  const start = clipStart(before.clips, at);
  drag(e, (ev) => {
    if (!dragged) { if (Math.abs(ev.clientX - e.clientX) < 5) return; stop(); dragged = true; content.classList.add("moving"); if (!many) select({ type: "clip", id }); }
    const left = start + (ev.clientX - e.clientX) / scale;
    const to = others.filter((c, i) => clipStart(others, i) + (c.e - c.s) / 2 < left).length;
    if (to === at) return;
    if (!saved) remember();
    saved = true;
    at = to;
    Object.assign(P, structuredClone(before));
    setClips(others.toSpliced(to, 0, ...moving));
    refresh();
  }, () => content.classList.remove("moving"));
}

/** Edges that a dragged thing sticks to: the playhead, the cuts, and the edges of the other things. */
function edgesFor(...own) {
  const list = [0, total, T, ...P.clips.map((_, i) => clipStart(P.clips, i))];
  for (const o of [...captions, ...P.graphics]) if (!own.some((n) => n === o || (n.id && n.id === o.id))) list.push(o.start, o.end);
  return list;
}
function snap(edges, ...times) {
  if (!prefs.snapping) return 0;
  let by = 0, near = 6 / scale;
  for (const t of times) for (const edge of edges) if (Math.abs(edge - t) < near) { near = Math.abs(edge - t); by = edge - t; }
  return by;
}

// ---------- captions changed by hand ----------
// A caption normally follows the spoken words of its video. Once it is moved, resized, split or pasted it is a thing of its own in P.edited.
const isCap = (c) => selected?.type === "caption" && (selected.id || c.id ? selected.id === c.id : Math.abs(selected.start - c.start) < 0.001);
const pickCap = (c) => ({ type: "caption", start: c.start, ...(c.id && { id: c.id }) });
const capWords = (c) => c.words.map((w, i) => ({
  ...(w.who && { who: w.who }), ...(w.tl && { tl: w.tl }),
  word: w.word, start: c.start + w.start * (c.end - c.start), end: c.start + w.end * (c.end - c.start), cap: c.id, capEnd: c.end,
  ...(w.key && { key: true }), ...(!i && c.at && { at: c.at }), ...(!i && c.size && { size: c.size }),
}));
/** Words with times on the timeline -> words with times from 0 to 1 in start..end. They stay with the speech if they fit, else they are squeezed. */
function fitWords(list, start, end) {
  const len = end - start, fits = list.every((w, i) => (!i || w.start >= start) && w.start < end - 0.05);
  const a = fits ? start : list[0].start, span = fits ? len : Math.max(0.05, list.at(-1).end - a), part = (t) => Math.max(0, Math.min(1, (t - a) / span));
  return list.map((w, i) => ({ word: w.word, start: i ? part(w.start) : 0, end: Math.max(part(w.end), part(w.start)), ...(w.key && { key: true }), ...(w.who && { who: w.who }), ...(w.tl && { tl: w.tl }) }));
}
/** The caption as a thing of its own. A video that is on the timeline twice shares its words, so its other captions with these words come along. */
function detach(cap) {
  if (cap.id) return P.edited.find((c) => c.id === cap.id);
  const keyOfWord = (w) => `${w.mediaId}:${w.index}`, taken = new Set(cap.words.map(keyOfWord));
  const made = [];
  let item, more = [cap];
  while (more.length) {
    for (const c of more) {
      c.words.forEach((w) => taken.add(keyOfWord(w)));
      const at = c.words.find((w) => w.at)?.at, o = { id: uid(), start: c.start, end: c.end, words: fitWords(c.words, c.start, c.end), ...(at && { at: [...at] }) };
      P.edited.push(o);
      made.push(o);
      if (c === cap) item = o;
      c.id = o.id;
    }
    more = captions.filter((c) => !c.id && c.words.some((w) => taken.has(keyOfWord(w))));
  }
  for (const id of new Set([...taken].map((k) => k.slice(0, k.lastIndexOf(":"))))) P.words[id] = P.words[id].filter((_, i) => !taken.has(`${id}:${i}`));
  findCaptions();
  for (const r of picks()) if (r.type === "caption" && !r.id) r.id = made.find((o) => Math.abs(o.start - r.start) < 0.001)?.id;
  return item;
}
const MIN_CAP = 0.2;
let lastTap = null;
function dragCaption(e, cap, grip) {
  e.preventDefault();
  stop();
  const i = captions.indexOf(cap), left = grip?.classList.contains("l");
  const near = grip && captions[left ? i - 1 : i + 1], edges = edgesFor(cap);
  const again = lastTap && Date.now() - lastTap.at < 400 && Math.abs(lastTap.start - cap.start) < 0.001;
  lastTap = again ? null : { at: Date.now(), start: cap.start };
  select(pickCap(cap));
  let item, side;
  const from = { start: cap.start, end: cap.end, words: cap.words }, sideFrom = near && { start: near.start, end: near.end, words: near.words };
  const shape = (o, was, start, end) => Object.assign(o, { start, end, words: fitWords(was.words, start, end) });
  drag(e, (ev) => {
    let d = (ev.clientX - e.clientX) / scale;
    if (!dragged) {
      if (Math.abs(ev.clientX - e.clientX) < 3) return;
      remember();
      dragged = true;
      lastTap = null;
      item = detach(cap);
    }
    if (!grip) {
      d += snap(edges, from.start + d, from.end + d);
      const start = Math.max(0, Math.min(total - (from.end - from.start), from.start + d));
      Object.assign(item, { start, end: start + from.end - from.start });
    } else {
      // an edge pushes the edge of the next caption along, until that one is as short as it can be
      d += snap(edges, (left ? from.start : from.end) + d);
      const stopAt = left ? (near ? near.start + Math.min(MIN_CAP, sideFrom.end - sideFrom.start) : 0) : near ? sideFrom.end - Math.min(MIN_CAP, sideFrom.end - sideFrom.start) : total;
      if (left) shape(item, from, Math.min(from.end - Math.min(MIN_CAP, from.end - from.start), Math.max(stopAt, from.start + d)), from.end);
      else shape(item, from, from.start, Math.max(from.start + Math.min(MIN_CAP, from.end - from.start), Math.min(stopAt, from.end + d)));
      const over = near && (left ? item.start < sideFrom.end : item.end > sideFrom.start);
      if (over || side) {
        side ||= detach(captions.find((c) => (near.id ? c.id === near.id : !c.id && Math.abs(c.start - near.start) < 0.001)));
        shape(side, sideFrom, left ? sideFrom.start : Math.max(sideFrom.start, item.end), left ? Math.min(sideFrom.end, item.start) : sideFrom.end);
      }
    }
    refresh();
  }, () => {
    if (dragged) return;
    show(cap.end - 0.03); // by then every word of it is on screen
    if (again) $("props").querySelector("textarea")?.focus();
  });
}

// ---------- keyframes and the inside of a motion graphic (see keys.js) ----------
// A motion graphic opens like a composition of its own: the timeline then shows its layers and starts at its first moment.
// A look that is made of items has a layer for each of them; in the others a layer is one of their texts or pictures.
// Whatever has numbers has an id: that of a graphic, or "in:3" for the third item of the graphic that is open.
const KEYFRAMES = true; // the stopwatches, U, F9 and the menu entries
let comp = null; // the id of the motion graphic that is open
const openGraphic = () => (comp ? P.graphics.find((g) => g.id === comp) : null);
const itemsOf = (g) => (g.tpl === "shot" ? layersOf(g) : (g.recipe || TEMPLATES[g.tpl]?.recipe)?.items);
const brief = new Set(); // ids of unfolded layers that show only what has keyframes
let hotKeys = []; // the selected keyframes: { id, ks: "x,y", t }

/** The time in a graphic, on a whole frame. */
const nowIn = (g) => Math.max(0, Math.min(g.end - g.start, Math.round(T * FPS) / FPS - g.start));
/** What has the numbers with this id. at: the time in it now. real: a time in it -> the time in the video. write: it is going to change. */
function ownerOf(id, write) {
  const inside = id.startsWith("in:"), g = inside ? openGraphic() : P.graphics.find((o) => o.id === id);
  if (!g) return {};
  if (!inside) return { o: g, g, at: nowIn(g), speed: 1, real: (t) => g.start + t, put: (o) => { setNow(g, o, nowIn(g)); g.auto = false; } };
  if (write && g.tpl === "shot") g.layers ||= structuredClone(layersOf(g));
  else if (write && !g.recipe) g.recipe = { ...structuredClone(TEMPLATES[g.tpl].recipe), items: TEMPLATES[g.tpl].recipe.items.map((o, n) => ({ ...structuredClone(o), n })) }; // from here on this graphic has its own
  const part = +id.slice(3), o = itemsOf(g)[part], speed = g.speed || 1, at = nowIn(g) * speed;
  const put = (next) => {
    const was = { x: o.x, y: o.y };
    setNow(o, next, at);
    if (o.type === "line") { o.x2 += o.x - was.x; o.y2 += o.y - was.y; } // its other end comes along
    g.auto = false;
  };
  return { o, g, part, at, speed, real: (t) => g.start + t / speed, put };
}
const isOpen = (id) => unfolded.has(id) && (!brief.has(id) || hasKeys(ownerOf(id).o));
const shownNumber = (own, k, by) => Math.round(valueAt(own.o, k, own.at) * by * 10) / 10;
/** While the playhead moves, the numbers with keyframes say what they are there. */
function showNumbers() {
  if (!layered()) return;
  for (const node of $("gfxHeads").querySelectorAll("span.val")) {
    const own = ownerOf(node.dataset.id);
    if (own.o && keysOf(own.o, node.dataset.k).length) node.textContent = shownNumber(own, node.dataset.k, node.dataset.by);
  }
  for (const node of $("gfxHeads").querySelectorAll(".kat")) {
    const own = ownerOf(node.dataset.id);
    if (own.o) node.classList.toggle("on", !!keyNear(own.o, node.dataset.ks.split(",")[0], own.at));
  }
}

const isKeyHot = (id, ks, t) => hotKeys.some((h) => h.id === id && h.ks === ks && Math.abs(h.t - t) < 1e-6);
/** The keyframes of a number as marks on the timeline. */
const keyMarks = (own, id, ks) => keysOf(own.o, ks.split(",")[0]).filter((key) => own.real(key.t) > own.g.start - 0.01).map((key) => {
  const b = el("button", `key${key.ease ? " ease" : ""}${isKeyHot(id, ks, key.t) ? " on" : ""}`);
  Object.assign(b.dataset, { key: id, ks, t: key.t });
  b.style.left = `${x(own.real(key.t) - zero())}px`;
  b.title = "Drag to move it in time. Right click for more";
  b.setAttribute("aria-label", `Keyframe at ${timecode(own.real(key.t) - zero())}`);
  return b;
});
const refOfId = (id) => (id.startsWith("in:") ? { type: "part", id: +id.slice(3) } : { type: "graphic", id });
function pickKeys({ dataset: { key: id, ks, t } }, more) {
  selected = refOfId(id);
  group = [selected];
  hotKeys = [...more, { id, ks, t: +t }];
  renderTimeline();
  renderProps();
  renderControls();
}
function dragKeys(e, mark) {
  const { key: id, ks } = mark.dataset, t = +mark.dataset.t;
  e.preventDefault();
  if (isLocked(refOfId(id))) return;
  stop();
  if (adding(e) && isKeyHot(id, ks, t)) { hotKeys = hotKeys.filter((h) => !(h.id === id && h.ks === ks && Math.abs(h.t - t) < 1e-6)); return renderTimeline(); }
  if (adding(e)) pickKeys(mark, hotKeys); else if (!isKeyHot(id, ks, t)) pickKeys(mark, []);
  const from = hotKeys.map((h) => { const own = ownerOf(h.id); return { ...h, speed: own.speed, lists: Object.fromEntries(h.ks.split(",").map((k) => [k, structuredClone(keysOf(own.o, k))])) }; });
  const first = Math.min(...from.map((h) => h.t / h.speed));
  drag(e, (ev) => {
    if (!dragged) { if (Math.abs(ev.clientX - e.clientX) < 3) return; remember(); dragged = true; }
    const d = Math.max(-first, Math.round(((ev.clientX - e.clientX) / scale) * FPS) / FPS);
    for (const h of from) {
      const own = ownerOf(h.id, true), times = from.filter((o) => o.id === h.id && o.ks === h.ks).map((o) => o.t);
      for (const [k, list] of Object.entries(h.lists)) own.o.keys = { ...own.o.keys, [k]: shiftKeys(list, times, d * h.speed) };
      own.g.auto = false;
    }
    hotKeys = from.map(({ id: i, ks: names, t: was, speed }) => ({ id: i, ks: names, t: was + d * speed }));
    refresh();
  }, () => { if (!dragged) show(ownerOf(id).real(t)); });
}
function watch(id, ks) {
  const own = ownerOf(id, true), on = keysOf(own.o, ks[0]).length > 0;
  for (const k of ks) if (on) stopKeys(own.o, k, own.at); else putKey(own.o, k, own.at, valueAt(own.o, k, own.at));
  own.g.auto = false;
}
function keyHere(id, ks) {
  const own = ownerOf(id, true), there = !!keyNear(own.o, ks[0], own.at);
  for (const k of ks) if (there) dropKeys(own.o, k, [own.at]); else putKey(own.o, k, own.at, valueAt(own.o, k, own.at));
  own.g.auto = false;
}
function removeKeys() {
  if (busy) return;
  const list = hotKeys;
  hotKeys = [];
  change(() => { for (const h of list) { const own = ownerOf(h.id, true); for (const k of h.ks.split(",")) dropKeys(own.o, k, [h.t]); own.g.auto = false; } });
}
const marked = () => hotKeys.flatMap((h) => h.ks.split(",").map((k) => keyNear(ownerOf(h.id).o, k, h.t))).filter(Boolean);
function easeKeys() {
  if (busy) return;
  if (!hotKeys.length) return say("Select a keyframe on the timeline first.");
  const to = !marked().every((key) => key.ease);
  change(() => { for (const h of hotKeys) { const own = ownerOf(h.id, true); own.g.auto = false; for (const k of h.ks.split(",")) keyNear(own.o, k, h.t).ease = to; } });
}
/** U: the selected layers, or all of them, show only what has keyframes. Again: nothing. */
function revealKeys() {
  if (busy || !total) return;
  const all = comp ? partsOf(openGraphic()).filter((p) => p.item).map((p) => `in:${p.id}`) : P.graphics.map((g) => g.id);
  const hot = picks().map((r) => (r.type === "part" ? `in:${r.id}` : r.id)), some = hot.length ? all.filter((id) => hot.includes(id)) : all, animated = some.filter((id) => hasKeys(ownerOf(id).o));
  if (some.some((id) => brief.has(id))) for (const id of some) { brief.delete(id); unfolded.delete(id); }
  else if (!animated.length) return say("No keyframes here yet. Open a layer with its arrow and press the stopwatch of a number.");
  else for (const id of animated) { brief.add(id); unfolded.add(id); }
  renderTimeline();
}
const keyItems = () => !KEYFRAMES ? [] : [
  { label: "Show Keyframes", key: "U", off: !total || busy, run: revealKeys },
  { label: "Easy Ease", key: "F9", on: hotKeys.length > 0 && marked().every((key) => key.ease), off: !hotKeys.length, run: easeKeys },
  { label: "Delete Keyframes", key: "Del", off: !hotKeys.length, run: removeKeys },
];

let lastPress = null;
/** Is this the second press on the same thing? */
function twice(id) {
  const yes = lastPress?.id === id && Date.now() - lastPress.at < 450;
  lastPress = yes ? null : { id, at: Date.now() };
  return yes;
}
function enter(g) {
  if (!g || !layered()) return;
  if (g.tpl) openComp(g.id); else if (g.text !== undefined) toText();
}
function toText() {
  openPanel("props");
  setTimeout(() => $("props").querySelector("textarea, input[type=text]")?.select());
}
function closeComp() {
  for (const set of [unfolded, brief]) for (const id of [...set]) if (id.startsWith("in:")) set.delete(id);
  comp = null;
  selected = null;
  group = [];
  hotKeys = [];
  propsKey = null;
  compSlot.replaceChildren();
  document.documentElement.classList.remove("inside");
}
/** Open a motion graphic in the timeline, or with null go back to the whole video. */
function openComp(id) {
  if (busy) return;
  stop();
  const was = openGraphic();
  closeComp();
  comp = id;
  const g = openGraphic();
  if (g) {
    const close = button("\u00d7", (e) => { e.stopPropagation(); openComp(null); }, "dock-x"), name = el("button", "dock-name on", nameOf(g));
    close.title = close.ariaLabel = "Close this motion graphic";
    compSlot.append(close, name);
    document.documentElement.classList.add("inside");
  }
  if (g) openPanel("props"); // its text and speed are there
  $("layerFind").value = "";
  scale = Math.min(MAX_SCALE, fitScale());
  scroller.scrollTop = 0;
  if (g) select(null); else select(was ? { type: "graphic", id: was.id } : null);
  scroller.scrollLeft = 0;
  show(T);
}
addEventListener("click", (e) => { if (comp && e.target.closest("[data-dock-tab=timeline]")) openComp(null); });
phone.addEventListener("change", () => { if (comp) openComp(null); });

// ---------- the layers inside ----------
const PART_NUMBERS = [
  ["Position", [{ k: "x", by: 100, min: -1.5, max: 1.5 }, { k: "y", by: 100, min: -1.5, max: 1.5 }]],
  ["Scale", [{ k: "scale", by: 100, min: 0, max: 6, unit: "%" }]], TURN, CLEAR,
];
const PART_NAMES = { picture: "Picture", path: "Drawing", cursor: "Cursor", box: "Box", circle: "Circle", line: "Line", icon: "Icon", image: "Picture", bar: "Bar", ring: "Ring", flock: "Flying things" };
const FIELD_NAMES = { text: "Text", sub: "Small text", lines: "Lines", values: "Numbers", icon: "Icon", icons: "Icons", image: "Picture", photo: "Photo", graph: "Graph", device: "Device" };
const partId = (id) => (/^\d+$/.test(id) ? +id : id);
/** Which of the texts an item shows. */
const textAt = (g, i) => itemsOf(g).slice(0, i).filter((o) => o.type === "text").length;
/** The layers of a motion graphic, the front one first: { id, name, icon, kind, start, end, item }. */
function partsOf(g) {
  const items = itemsOf(g), flat = (t) => String(t || "").replace(/\s+/g, " ").trim();
  if (!items) return (TEMPLATES[g.tpl]?.fields || []).map((k) => ({ id: k, name: (["text", "sub", "lines", "values"].includes(k) && flat(g[k])) || FIELD_NAMES[k] || k, icon: ["text", "sub", "lines", "values"].includes(k) ? "text" : k.startsWith("icon") ? "word" : "motion", kind: "gfx", start: g.start, end: g.end }));
  const speed = g.speed || 1, named = (o) => (g.tpl === "shot" ? nameOfLayer(g, o, shotWords(g)) : null);
  if (g.tpl === "shot") return items.map((o, i) => { const name = named(o); return { id: i, item: o, name: name ?? (o.type === "text" ? flat(o.text) || "Text" : PART_NAMES[o.type]), icon: ["words", "text"].includes(o.type) ? "text" : o.type === "person" || o.type === "room" ? "film" : "motion", kind: ["words", "text"].includes(o.type) ? "gfx" : o.type === "person" || o.type === "room" ? "vid" : "scene", start: Math.min(g.end - 0.05, g.start + (o.at || 0) / speed), end: Math.min(g.end, g.start + (o.until ?? Infinity) / speed) }; }).filter((p) => p.name).reverse();
  return items.map((o, i) => ({
    id: i, item: o, name: (o.type === "text" ? flat(g.texts?.[textAt(g, i)] ?? o.text) || "Text" : PART_NAMES[o.type]), icon: o.type === "text" ? "text" : o.type === "icon" ? "word" : "motion", kind: o.type === "text" ? "gfx" : "scene",
    start: Math.min(g.end - 0.05, g.start + o.at / speed), end: Math.min(g.end, g.start + (o.until ?? Infinity) / speed),
  })).reverse();
}
const startOfPart = ({ o, g }) => { const was = TEMPLATES[g.tpl]?.recipe?.items[o.n] || {}; return { x: was.x ?? 0, y: was.y ?? 0, rotate: was.rotate ?? 0, opacity: was.opacity ?? 1, scale: 1 }; };
/** Drag a layer to let it come in later, or its right edge to let it go earlier. */
function dragPart(e, ref, grip) {
  e.preventDefault();
  stop();
  select(ref);
  const p = resolve(ref), id = `in:${ref.id}`, right = grip?.classList.contains("r"), again = () => { if (dragged) return; show(timeAt(e)); if (twice(id)) toText(); };
  if (!p.item) return drag(e, () => {}, again);
  const speed = openGraphic().speed || 1, long = span() * speed, from = structuredClone(p.item), edges = [zero(), zero() + span(), T];
  drag(e, (ev) => {
    if (!dragged) { if (Math.abs(ev.clientX - e.clientX) < 3) return; remember(); dragged = true; }
    let d = (ev.clientX - e.clientX) / scale;
    d = (d + snap(edges, (right ? p.end : p.start) + d)) * speed;
    const { o, g } = ownerOf(id, true);
    if (right) {
      const until = Math.max(from.at + 0.1, Math.min(from.until ?? long, long) + d);
      if (until > long - 0.02) delete o.until; else o.until = until;
    } else {
      o.at = Math.max(0, Math.min((grip ? from.until ?? long : long) - 0.1, from.at + d));
      if (!grip) { // all of it moves, its keyframes too
        if (from.until !== undefined) o.until = from.until + o.at - from.at;
        if (from.keys) { o.keys = structuredClone(from.keys); slideKeys(o, o.at - from.at); }
      }
    }
    g.auto = false;
    refresh();
  }, again);
}
function removePart() {
  const p = getSelected();
  if (!p || busy) return;
  if (!p.item) return say("This part belongs to the template. Empty its text to hide it.");
  if (itemsOf(openGraphic()).length < 2) return say("This is the last layer. Delete the whole motion graphic instead.");
  change(() => {
    const { g } = ownerOf(`in:${p.id}`, true), nth = textAt(g, p.id);
    if (p.item.type === "text" && g.texts) g.texts = g.texts.toSpliced(nth, 1);
    itemsOf(g).splice(p.id, 1);
    g.auto = false;
    selected = null;
    for (const set of [unfolded, brief]) for (const id of [...set]) if (id.startsWith("in:")) set.delete(id); // the others have new numbers
  });
}
const COMES = { none: "Is there at once", fade: "Fades in", pop: "Pops in", rise: "Comes from below", drop: "Falls from above", left: "From the left", right: "From the right", grow: "Grows", type: "Is typed", count: "Counts up", spin: "Spins in" };
const STAYS = { none: "Stands still", float: "Floats", pulse: "Pulses", spin: "Turns", blink: "Blinks", drift: "Drifts" };
function renderPartProps() {
  const g = openGraphic(), p = selected && getSelected(), box = $("props"), key = JSON.stringify(["in", comp, selected?.id]);
  if (key === propsKey && box.contains(document.activeElement)) return;
  propsKey = key;
  const at = box.scrollTop, now = moved(g, nowIn(g));
  if (g.tpl === "shot" && p && ["room", "person", "words", "flock"].includes(p.item.type)) shotLayerProps(box, g, p);
  else if (!p?.item || p.item.type === "image") sceneProps(box, now, p ? (p.item ? "image" : p.id) : undefined);
  else {
    const id = `in:${p.id}`, o = moved(p.item, ownerOf(id).at), nth = textAt(g, p.id), th = colours(g), names = Object.fromEntries(Object.keys(ICONS).map((k) => [k, k[0].toUpperCase() + k.slice(1).replaceAll("-", " ")]));
    const put = (next, k) => change(() => ownerOf(id, true).put(next), `in${comp}${p.id}${k}`), redo = (next) => rebuild(() => ownerOf(id, true).put(next));
    const tokens = { main: g.tpl === "shot" ? g.accent || KITS[g.kit].accent : g.color, ink: th.ink, soft: th.soft, panel: th.panel, bg: th.base, on: th.on }, was = o.color || o.gradient?.[0] || { box: "panel", text: "ink", icon: "ink" }[o.type] || "main";
    const slide = (name, k, min, max, step) => slider(name, o[k] ?? BASE[k] ?? 0, (v) => put({ [k]: v }, k), min, max, step);
    box.replaceChildren(
      el("h2", "", p.name),
      effect({ id: "part", name: o.type === "text" ? "Text" : PART_NAMES[o.type], on: !o.off, toggle: (on) => redo({ off: !on }), remove: removePart, removes: "Delete layer" },
        ...(o.type === "text" ? [
          field("Text", input("textarea", g.texts?.[nth] ?? o.text, (v) => change(() => { const { g: to, o: own } = ownerOf(id, true); if (to.tpl === "shot") { own.text = v; to.auto = false; return; } to.texts = (to.texts || itemsOf(to).filter((i) => i.type === "text").map((i) => i.text)).with(nth, v); to.auto = false; }, `in${comp}text${nth}`))),
          field("Font", choice(listOf(FONTS), o.font, (v) => put({ font: v }, "font"))), slide("Letter size", "size", 0.02, 0.6)] : []),
        ...(o.type === "icon" ? [field("Icon", choice(names, o.icon, (v) => put({ icon: v }, "icon")))] : []),
        ...(["bar", "ring"].includes(o.type) ? [slide("How full", "value", 0, 1)] : []),
        field("Colour", input("color", tokens[was] || was, (v) => put({ color: v, gradient: undefined }, "color")), true)),
      effect({ id: "comes", name: "Animation" },
        field("Comes in", choice(COMES, o.enter, (v) => { put({ enter: v }, "enter"); playFrom(ownerOf(id).real(o.at)); })),
        slide("Takes (seconds)", "time", 0.05, 3, 0.05),
        field("Then", choice(STAYS, o.loop, (v) => put({ loop: v }, "loop")))),
      effect({ id: "place", name: "Transform", reset: () => redo(startOfPart(ownerOf(id))) },
        slide("Left to right", "x", -1, 1), slide("Up and down", "y", -1, 1), slide("Scale", "scale", 0.05, 4), slide("Rotation", "rotate", -180, 180), slide("Opacity", "opacity", 0, 1)),
    );
  }
  box.scrollTop = at;
}


// ---------- copy and paste ----------
let copied = null; // [{ type, data, on }]; on: the copied clip that lay under it, and how far into it
function copySelected() {
  if (!getSelected() || busy || comp) return false;
  const list = picks(), clips = P.clips.filter((c) => list.some((r) => r.type === "clip" && r.id === c.id));
  const under = (t) => { const at = locate(P.clips, t), i = at ? clips.indexOf(at.clip) : -1; return i < 0 ? null : { i, by: t - at.offset }; };
  copied = structuredClone([...clips.map((c) => ({ type: "clip", data: { ...c } })), ...list.filter((r) => r.type !== "clip").sort((a, b) => P.graphics.findIndex((g) => g.id === a.id) - P.graphics.findIndex((g) => g.id === b.id)).flatMap((r) => {
    const s = resolve(r), { start, end, size } = s, on = under(start);
    if (r.type === "graphic") return [{ type: "graphic", data: { ...s }, on }];
    if (on && !s.id) return []; // the words of a copied clip come with it
    const at = s.words.find((w) => w.at)?.at || s.at;
    return [{ type: "caption", data: { start, end, ...(size && { size }), ...(at && { at }), words: fitWords(s.words, start, end) }, on }];
  })]);
  renderControls();
  say(`${copied.length > 1 ? `${copied.length} layers copied` : "Copied"}. Ctrl+V puts ${copied.length > 1 ? "them" : "it"} at the playhead.`);
  return true;
}
/** Put what was copied at time t; clips go after the clip there, or before it at its first moment. */
function paste(t = T) {
  if (!copied || busy || !total || comp) return;
  const list = structuredClone(copied).map((o) => ({ ...o, data: { ...o.data, id: uid(), lock: false } }));
  const clips = list.filter((o) => o.type === "clip").map((o) => o.data), rest = list.filter((o) => o.type !== "clip");
  const at = locate(P.clips, t), to = t - at.offset < 0.02 ? at.i : at.i + 1, first = Math.min(...rest.map((o) => o.data.start));
  change(() => {
    if (clips.length) {
      setClips(P.clips.toSpliced(to, 0, ...clips));
      total = clipsLength(P.clips);
      t = clipStart(P.clips, to);
    }
    const far = Math.max(0, ...rest.filter((o) => !o.on).map((o) => o.data.end - first)), base = Math.max(0, Math.min(t, total - far)); // all of it fits before the end
    for (const { type, data, on } of rest) {
      const len = Math.min(total, data.end - data.start);
      data.start = Math.max(0, Math.min(total - len, on ? clipStart(P.clips, to + on.i) + on.by : base + data.start - first));
      data.end = data.start + len;
      delete data.from; // a copy isn't part of Claude's edit
      delete data.auto;
      (type === "caption" ? P.edited : P.graphics).push(data);
    }
    group = list.map(({ type, data }) => ({ type, id: data.id, ...(type === "caption" && { start: data.start }) }));
    selected = group.at(-1);
  });
  if (clips.length) show(t);
}
function duplicate() {
  const before = copied, list = picks();
  if (!copySelected()) return;
  const last = P.clips.findLastIndex((c) => list.some((r) => r.id === c.id)), only = list.filter((r) => r.type !== "clip").map(resolve);
  paste(last >= 0 ? clipStart(P.clips, last) + 0.03 : only.length > 1 ? Math.min(...only.map((o) => o.start)) : only[0].end);
  copied = before;
  renderControls();
}

function dragGraphic(e, id, grip) {
  e.preventDefault();
  stop();
  select({ type: "graphic", id });
  const g = { ...P.graphics.find((o) => o.id === id) }, edges = edgesFor(g), left = grip?.classList.contains("l");
  drag(e, (ev) => {
    let d = (ev.clientX - e.clientX) / scale;
    if (!dragged) { if (Math.abs(ev.clientX - e.clientX) < 3) return; remember(); dragged = true; }
    const o = P.graphics.find((n) => n.id === id);
    d += snap(edges, ...(grip ? [(left ? g.start : g.end) + d] : [g.start + d, g.end + d]));
    if (!grip) {
      o.start = Math.max(0, Math.min(total - (g.end - g.start), g.start + d));
      o.end = o.start + g.end - g.start;
    } else if (left) o.start = Math.max(0, Math.min(g.end - 0.2, g.start + d));
    else o.end = Math.min(total, Math.max(g.start + 0.2, g.end + d));
    refresh();
  }, () => {
    if (dragged) return;
    show(timeAt(e));
    if (twice(id)) enter(P.graphics.find((o) => o.id === id));
  });
}

// ---------- selection and its settings ----------
const sameRef = (a, b) => a.type === b.type && (a.type !== "caption" || a.id || b.id ? a.id === b.id : Math.abs(a.start - b.start) < 0.001);
/** The thing itself. */
function resolve(ref) {
  if (ref.type === "clip") return P.clips.find((c) => c.id === ref.id);
  if (ref.type === "graphic") return P.graphics.find((g) => g.id === ref.id);
  if (ref.type === "part") return comp && openGraphic() ? partsOf(openGraphic()).find((p) => p.id === ref.id) : undefined;
  return captions.find((c) => sameRef(ref, pickCap(c)));
}
const getSelected = () => (selected ? resolve(selected) : null);
const isHot = (ref) => picks().some((r) => sameRef(r, ref));
const isLocked = (ref) => (ref.type === "caption" ? !!P.capLock : !!resolve(ref)?.lock);
/** all: everything that is selected with it. */
function select(s, all = s ? [s] : []) {
  selected = s;
  group = all;
  hotKeys = [];
  showPicked();
  if (s && phone.matches) openTab("edit");
  renderTimeline();
  renderProps();
  renderControls();
}

/** Add it to what is selected, or take it out again. */
function toggle(ref) {
  const rest = picks().filter((r) => !sameRef(r, ref));
  if (rest.length < picks().length) select(rest.at(-1) || null, rest); else select(ref, [...rest, ref]);
}
function selectAll() {
  if (comp) return;
  const list = [...P.clips.map((c) => ({ type: "clip", id: c.id })), ...captions.map(pickCap), ...P.graphics.map((g) => ({ type: "graphic", id: g.id }))].filter((r) => !isLocked(r));
  select(list.at(-1) || null, list);
}

function button(label, onclick, cls = "btn") {
  const b = el("button", cls, label);
  b.onclick = onclick;
  return b;
}
function field(label, input, inline) {
  const l = el("label", inline ? "f inline" : "f", label);
  l.append(input);
  return l;
}
function input(type, value, oninput, attrs = {}) {
  const i = Object.assign(document.createElement(type === "textarea" ? type : "input"), type === "textarea" ? {} : { type }, attrs);
  i.value = value;
  i.oninput = () => oninput(i.value);
  return i;
}
function choice(options, value, onpick) {
  const s = el("select");
  for (const [v, label] of Object.entries(options)) s.append(new Option(label, v));
  s.value = value;
  s.onchange = () => onpick(s.value);
  return s;
}
const pair = (...nodes) => { const d = el("div", "pair"); d.append(...nodes); return d; };

let propsKey = null;
const folded = new Set(["place", "zoom"]); // effects that are folded in the panel
/** Changes an effect and draws the panel again, also when the change was made inside the panel. */
function rebuild(fn) {
  const at = document.activeElement?.dataset?.fx;
  propsKey = null;
  change(fn);
  if (at) $("props").querySelector(`[data-fx="${at}"]`)?.focus();
}
/**
 * One effect in Effect Controls: a name that folds, "fx" to switch it on and off, Reset, and a cross to remove it.
 * o: { id, name, note, on, toggle(on), reset(), remove(), removes: "Delete text" }; what is missing gets no button.
 */
function effect(o, ...parts) {
  const box = el("section", `effect${o.on === false ? " off" : ""}`), head = el("div", "effect-head"), body = el("div", "effect-body"), open = !folded.has(o.id);
  const fold = button(o.name, () => {
    if (folded.has(o.id)) folded.delete(o.id); else folded.add(o.id);
    body.hidden = folded.has(o.id);
    fold.setAttribute("aria-expanded", !body.hidden);
  }, "effect-name");
  fold.setAttribute("aria-expanded", open);
  body.hidden = !open;
  if (o.toggle) {
    const fx = button("fx", () => o.toggle(o.on === false), "effect-fx");
    fx.dataset.fx = `${o.id}-fx`;
    fx.title = o.on === false ? "Switch on" : "Switch off";
    fx.ariaLabel = `${o.name}: on`;
    fx.setAttribute("aria-pressed", o.on !== false);
    head.append(fx);
  }
  head.append(fold);
  if (o.reset) { const r = button("Reset", o.reset, "effect-reset"); r.dataset.fx = `${o.id}-reset`; r.ariaLabel = `Reset ${o.name}`; head.append(r); }
  if (o.remove) { const x = button("×", o.remove, "effect-x"); x.title = x.ariaLabel = o.removes || `Remove ${o.name}`; head.append(x); }
  if (o.note) body.append(el("p", "hint", o.note));
  body.append(...parts);
  box.append(head, body);
  return box;
}
function slider(name, value, set, min, max, step = 0.01) {
  const i = input("range", value, (v) => set(+v), { min, max, step });
  i.value = value; // again, now that min and max are set
  return field(name, i);
}
const tick = (name, value, set) => { const i = input("checkbox", "on", () => set(i.checked), { checked: !!value }); return field(name, i, true); };
const listOf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.label]));

// ---------- effects on the whole video ----------
function captionEffect() {
  const put = (k) => (v) => change(() => { P[k] = v; }, k), behind = stackBehind();
  return effect({
    id: "caption", name: `Caption style: ${STYLES[P.style].label}`, note: "For all captions.", on: P.showCaptions,
    toggle: (on) => rebuild(() => { P.showCaptions = on; }),
    reset: () => rebuild(() => Object.assign(P, { capX: 0.5, capY: 0.72 }, styleDefaults(P.style), { zoom: P.zoom, capSize: 1, maxWords: "" })),
  },
    field("Style", choice(listOf(Object.fromEntries(offered(STYLES))), P.style, (v) => { propsKey = null; useStyle(v); })),
    field("Key word colour", input("color", P.highlight, put("highlight")), true),
    field("Text colour", input("color", P.textColor, put("textColor")), true),
    field("Font", choice(listOf(FONTS), P.font, put("font"))),
    slider("Size", P.capSize, put("capSize"), 0.5, 1.6), slider("Glow", P.glow, put("glow"), 0, 1),
    tick("All capitals", P.caps, put("caps")),
    ...(words.some((w) => w.tl) ? [tick("Show the second language", P.showSecond !== false, put("showSecond"))] : []),
    slider("Left to right", P.capX, put("capX"), 0.02, 0.98), slider("Up and down", behind ? P.behindY : P.capY, put(behind ? "behindY" : "capY"), 0.02, 0.98));
}
let zoomWas = 1.08; // what the switch brings back
function zoomEffect() {
  const on = P.zoom > 1;
  if (on) zoomWas = P.zoom;
  return effect({
    id: "zoom", name: "Punch zoom", note: "The whole video comes closer on every other caption.", on,
    toggle: (v) => rebuild(() => { P.zoom = v ? zoomWas : 1; }),
    reset: () => rebuild(() => { P.zoom = STYLES[P.style].zoom; }),
  }, slider("Amount", P.zoom, (v) => change(() => { P.zoom = v; }, "zoom"), 1, 1.3));
}
/** Only when something was measured that isn't even. */
function voiceEffect() {
  if (!P.clips.some((c) => P.levels[c.mediaId]?.length)) return [];
  return [effect({ id: "voice", name: "Even voice", note: "Quiet sentences play louder and loud ones softer, and all of it as loud as other reels.", on: P.evenVoice, toggle: (v) => rebuild(() => { P.evenVoice = v; }) })];
}
function nearEffect(clip) {
  const set = (v) => { P.clips = P.clips.map((c) => (c.id === clip.id ? { ...c, near: v } : c)); };
  return effect({ id: "near", name: "Closer", note: "A clip that is a little closer than the one before hides a jump at the cut.", reset: () => rebuild(() => set(1)) },
    slider("Amount", clip.near || 1, (v) => change(() => set(v), "near"), 1, 1.4));
}
/** The clip in depth: a shot over it that keeps the captions. Its settings are in the shot. */
function add3dCamera(clip) {
  const start = clipStart(P.clips, P.clips.findIndex((c) => c.id === clip.id)), end = start + clip.e - clip.s;
  if (P.graphics.some((g) => TEMPLATES[g.tpl] && !g.off && g.start < end - 0.05 && g.end > start + 0.05)) return say("There is already a scene or a shot over this clip. Choose it on the timeline: a shot has its own 3D camera setting.", { bad: true });
  const g = makeScene({ tpl: "shot", kit: "studio", design: "full", side: "right", big: null, calm: true, captions: true, cam3d: "push", start, end });
  change(() => { P.graphics.push(g); P.showGraphics = true; });
  select({ type: "graphic", id: g.id });
  return task(async () => { await findDepth(); if (!P.graphics.find((o) => o.id === g.id)?.depth) say("Nothing stands out from the background in this clip, so the whole picture comes closer."); show(start + (end - start) * 0.8); });
}
/** The slow move that Claude gave a clip, or one of your own. */
function cameraEffect(clip) {
  const put = (o) => rebuild(() => { P.clips = P.clips.map((c) => (c.id === clip.id ? { ...c, ...o } : c)); }), m = clip.push, now = !m ? "" : m.to >= m.from ? "in" : "out";
  const move = (v) => put({ mid: clip.mid || [0.5, 0.4], push: v ? { a: clip.s, b: clip.e, from: v === "in" ? 1 : 1.1, to: v === "in" ? 1.1 : 1 } : null });
  return effect({ id: "camera", name: "Camera", reset: () => put({ push: null, dim: false, slow: null }) },
    field("Slow motion", choice({ "": "Off", 0.75: "A little", 0.5: "Half speed" }, String(clip.slow?.rate || ""), (v) => put({ slow: v ? { at: clip.slow?.at ?? clip.s, rate: +v } : null }))),
    field("Slow move", choice({ "": "None", in: "Closer", out: "Back" }, now, move)), button("3D camera on this clip", () => add3dCamera(clip), "btn block"), tick("Darker background behind the person", !!clip.dim, (v) => put({ dim: v })));
}
/** Which part of a wide video an upright picture shows. */
function frameEffect() {
  const { video } = media.get(P.clips[0].mediaId);
  if (video.videoWidth / video.videoHeight <= (view.width / view.height) * 1.01) return [];
  return [effect({ id: "frame", name: "Picture", note: "The video is wider than this shape. Choose the part that shows.", reset: () => rebuild(() => { P.focus = 0.5; }) },
    slider("Left to right", P.focus, (v) => change(() => { P.focus = v; }, "focus"), 0, 1))];
}
/** The grade itself is made in Colour; here it can be judged, made weaker, switched off or taken away. */
function colourEffect(clip) {
  const own = !!clip?.grade, g = ownGrade(clip), open = button("Open Colour", () => openTab("color"), "btn block");
  if (!g) return effect({ id: "colour", name: "Colour", note: "No colour look yet. Pick one in Effects & Presets, or make your own." }, open);
  const put = (fn, key) => (key ? change : rebuild)(() => {
    const next = fn(structuredClone(ownGrade(own ? P.clips.find((c) => c.id === clip.id) : null)));
    if (own) P.clips = P.clips.map((c) => (c.id === clip.id ? { ...c, grade: next } : c)); else P.grade = next;
  }, key);
  const look = GRADES[g.look];
  return effect({
    id: "colour", name: `Colour: ${look?.label || "your own grade"}`, note: own ? "For this clip only." : "For the whole video.", on: !g.off,
    toggle: (on) => put(({ off: _, ...q }) => (on ? q : { ...q, off: true })),
    reset: look && (() => put(() => gradeFrom(g.look))),
    remove: () => rebuild(() => { if (own) P.clips = P.clips.map(({ grade, ...c }) => (c.id === clip.id ? c : { ...c, ...(grade && { grade }) })); else P.grade = null; }),
  }, slider("Strength", g.strength ?? 1, (v) => put((q) => ({ ...q, strength: v }), "strength"), 0, 1), open);
}
function transitionEffect(clip, i) {
  const off = clip.trOff?.id === clip.id ? clip.trOff.type : "", type = clip.tr || off; // a split copies the clip, but not its id
  const put = (o) => rebuild(() => { P.clips = P.clips.map((c) => (c.id === clip.id ? { ...c, ...o } : c)); });
  const all = (k) => (v) => change(() => { P[k] = v; }, k);
  const pick = field("Type", choice({ "": "None", ...Object.fromEntries(offered(TRANSITIONS)), ...(type && { [type]: TRANSITIONS[type] || type }) }, type, (v) => { put({ tr: v, trOff: null }); if (v) preview(clipStart(P.clips, i)); }));
  if (!type) return effect({ id: "transition", name: "Transition into this clip" }, pick);
  return effect({
    id: "transition", name: `Transition: ${TRANSITIONS[type] || "gone"}`, on: !off,
    toggle: (on) => put(on ? { tr: type, trOff: null } : { tr: "", trOff: { id: clip.id, type } }),
    reset: () => rebuild(() => Object.assign(P, { trLen: 0.4, trColor: "#ffffff", trSound: "whoosh" })),
    remove: () => put({ tr: "", trOff: null }),
  }, pick, el("p", "hint", "Length, colour and sound are the same for every transition."),
    slider("Length", P.trLen, all("trLen"), 0.15, 1, 0.05), field("Flash and circle colour", input("color", P.trColor, all("trColor")), true),
    field("Sound", choice({ "": "None", ...listOf(SOUNDS) }, P.trSound, all("trSound"))));
}

// ---------- effects on one thing ----------
/** What every graphic's effects do to it. key: one step of undo for a whole drag. */
function putOn(id) {
  const put = (o) => { const g = P.graphics.find((n) => n.id === id); setNow(g, { ...o, auto: false }, nowIn(g)); };
  return { put: (o, key) => change(() => put(o), `g${id}${key}`), redo: (o) => rebuild(() => put(o)) };
}
function placeEffect(s, defaults, size = [0.3, 3], ...others) {
  const { put, redo } = putOn(s.id);
  return effect({ id: "place", name: "Position and size", note: "Or drag it on the video.", reset: () => redo({ ...defaults, rotate: 0, opacity: 1 }) },
    ...[["Left to right", "x", 0.02, 0.98], ["Up and down", "y", 0.02, 0.98], ["Size", "size", ...size], ["Rotation", "rotate", -180, 180], ["Opacity", "opacity", 0, 1], ...others].map(([name, k, min, max]) => slider(name, s[k] ?? BASE[k], (v) => put({ [k]: v }, k), min, max)),
    tick(s.tpl ? "Speaker stays in front" : "Behind the person", s.behind, (v) => put({ behind: v }, "behind")));
}
function renderProps() {
  if (comp) return renderPartProps();
  let s = getSelected();
  const whole = !s && P.clips.length > 0 && !phone.matches;
  const many = picks().length;
  const key = many > 1 ? `many${many}` : s ? JSON.stringify(selected.type === "caption" ? ["caption", s.start, s.words.map((w) => [w.word, !!w.at, w.who, w.tl])] : [selected, 0]) : whole ? "whole" : null;
  if (key === propsKey && (key === null || $("props").contains(document.activeElement))) return; // don't pull the field away while typing
  propsKey = key;
  if (selected?.type === "graphic") s = moved(s, nowIn(s));
  const box = $("props"), at = box.scrollTop;
  if (!s && !whole) return box.replaceChildren();

  if (many > 1) {
    const list = picks(), names = [["clip", "clip"], ["caption", "caption"], ["graphic", "layer"]].map(([type, name]) => [list.filter((r) => r.type === type).length, name]).filter(([n]) => n);
    box.replaceChildren(
      el("h2", "", `${many} selected`), el("p", "hint", `${names.map(([n, name]) => `${n} ${name}${n > 1 ? "s" : ""}`).join(", ")}. Drag one of them to move them together. Ctrl and a click adds one or takes it out.`),
      pair(button("Duplicate", duplicate), button("Delete all", removeSelected)), el("p"), pair(button("Split at the playhead", split), button("Select nothing", () => select(null))),
    );
  } else if (whole) {
    box.replaceChildren(el("h2", "", "Whole video"), captionEffect(), zoomEffect(), ...voiceEffect(), ...frameEffect(), colourEffect());
  } else if (selected.type === "clip") {
    const i = P.clips.indexOf(s);
    const swap = (to) => change(() => {
      const next = [...P.clips];
      next.splice(to, 0, ...next.splice(i, 1));
      setClips(next);
    });
    const earlier = button("Move earlier", () => swap(i - 1)), later = button("Move later", () => swap(i + 1));
    earlier.disabled = i === 0;
    later.disabled = i === P.clips.length - 1;
    box.replaceChildren(
      el("h2", "", `Clip ${i + 1} of ${P.clips.length}`),
      el("p", "hint", `${(s.e - s.s).toFixed(1)} s from ${media.get(s.mediaId).name}. Drag its edges to trim.`),
      pair(button("Split here", split), button("Delete", removeSelected)),
      el("p"), pair(earlier, later),
      ...(i ? [transitionEffect(s, i)] : []),
      nearEffect(s), cameraEffect(s), colourEffect(s), zoomEffect(),
    );
  } else if (s.roll) {
    rollProps(box, s);
  } else if (s.sound) {
    soundProps(box, s);
  } else if (s.tpl) {
    sceneProps(box, s);
  } else if (s.move) {
    titleProps(box, s);
  } else if (selected.type === "graphic") {
    const { put, redo } = putOn(s.id), card = !!s.icon;
    box.replaceChildren(
      el("h2", "", card ? "Icon card" : "Big word"),
      effect({ id: "main", name: card ? "Icon card" : "Big word", on: !s.off, toggle: (on) => redo({ off: !on }), reset: () => redo({ color: card ? P.highlight : "#ffffff", echo: false }), remove: removeSelected, removes: card ? "Delete card" : "Delete word" },
        field("Text", input("text", s.text, (v) => put({ text: v }, "text"))),
        ...(card ? [field("Icon: type a word, such as lion or Instagram", artField(s, put))] : [field("Handwritten above it", input("text", s.sub || "", (v) => put({ sub: v }, "sub"))), tick("Faded repeats below", s.echo, (v) => put({ echo: v }, "echo"))]),
        ...(isPicture(s.icon) ? [] : [field("Colour", input("color", s.color, (v) => put({ color: v }, "color")), true)])),
      placeEffect(s, card ? { x: 0.2, y: stackBehind() ? 0.5 : 0.22, size: 1, behind: false } : { x: 0.5, y: 0.3, size: 1, behind: true }, [0.3, 1.6]),
    );
  } else {
    const text = input("textarea", s.words.map((w) => w.word).join(" "), () => {});
    const alone = tick("Move only this caption", s.words.some((w) => w.at), (on) => change(() => {
      const o = detach(getSelected());
      if (on) o.at = [P.capX, stackBehind() ? P.behindY : P.capY, stackBehind()]; else delete o.at;
    }));
    box.replaceChildren(
      el("h2", "", "Caption"),
      field("Text", text),
      button("Save text", () => editCaption(getSelected(), text.value), "btn primary block"),
      el("p", "hint", "On the timeline, drag it to move it and drag its edges to make it shorter or longer. S splits it at the playhead, Ctrl+C and Ctrl+V copy it."),
      field("Who speaks", choice({ 1: "First person", 2: "Second person", 3: "Third person", 4: "Fourth person" }, String(s.words[0].who || 1), (v) => markWords(getSelected(), { who: +v }))),
      ...(s.words[0].who > 1 ? [field("Colour of this person", input("color", P.speakers?.[s.words[0].who] || SPEAKERS[s.words[0].who], (v) => change(() => { P.speakers = { ...P.speakers, [getSelected().words[0].who]: v }; }, "speaker")), true)] : []),
      field("Second line, for another language", own2(s)),
      slider("Size of this caption", s.size || 1, (v) => change(() => { detach(getSelected()).size = v; }, "capsize"), 0.4, 2.5),
      el("p", "hint", "Drag it on the video to move it. All captions move together."),
      alone,
      button("Remove caption, keep video", removeSelected, "btn block"),
      button("Cut these words from the video", () => { const c = getSelected(); selected = null; change(() => setClips(cutRange(P.clips, c.words[0].start, c.words.at(-1).end))); }, "btn block"),
      captionEffect(), zoomEffect(),
    );
  }
  box.scrollTop = at;
}

function own2(s) {
  const i = input("text", s.words[0].tl || "", () => {});
  i.onchange = () => markWords(getSelected(), { tl: i.value.trim() });
  return i;
}
function rollProps(box, s) {
  const { put, redo } = putOn(s.id);
  box.replaceChildren(
    el("h2", "", isPhoto(s.roll) ? "Photo over the video" : "Clip over the video"),
    effect({ id: "main", name: isPhoto(s.roll) ? "Photo" : "Clip", on: !s.off, toggle: (on) => redo({ off: !on }), remove: removeSelected, removes: "Delete clip" },
      ...(isPhoto(s.roll) ? [] : [slider("Starts at (seconds)", s.skip || 0, (v) => put({ skip: v }, "skip"), 0, Math.max(0.1, rollLength(s.roll) - 0.5), 0.1)]),
      slider("Left to right", s.focus ?? 0.5, (v) => put({ focus: v, ...(s.subject !== undefined && { subject: undefined }) }, "focus"), 0, 1),
      ...(P.graphics.some((g) => g.tpl === "shot") ? [field("Together with a shot", choice({ "": "Covers the picture", words: "The words are set into it", room: "Stands behind the person" }, s.way || "", (v) => { put({ way: v || undefined, auto: false }, "way"); findSubjects(); }))] : [])),
    el("p", "hint", "Drag it on the timeline to move it, and its edges to make it shorter or longer. The voice goes on under it."),
  );
  if (s.page && isPhoto(s.roll)) box.append(credit({ ...s, id: s.roll }));
  else if (s.page) {
    const a = el("a", "", `${s.by || "Somebody"} on ${s.page?.startsWith("https://pixabay.com/") ? "Pixabay" : "Pexels"}`), p = el("p", "hint", "Free clip by ");
    Object.assign(a, { href: s.page, target: "_blank", rel: "noopener" });
    p.append(a);
    box.append(p);
  }
}
const soundName = (k) => SOUNDS[k]?.label || "Sound";
function songProps(box, s) {
  const { put, redo } = putOn(s.id), i = songInfo(s.sound), study = songStudy(s.sound);
  box.replaceChildren(
    el("h2", "", "Music"),
    effect({ id: "main", name: i.title, on: !s.off, toggle: (on) => redo({ off: !on }), reset: () => redo({ vol: 0.5 }), remove: removeSelected, removes: "Delete the music" },
      el("p", "hint", [i.by && `By ${i.by}.`, `Licence: ${i.licence}.`, study && (study.pulse ? `${study.bpm} beats a minute.` : "No clear beat.")].filter(Boolean).join(" ")),
      slider("Volume", s.vol, (v) => put({ vol: v }, "vol"), 0.02, 1, 0.02),
      ...(study ? [slider("Starts at (second of the song)", s.song.from, (v) => put({ song: { ...s.song, from: v } }, "from"), 0, Math.max(0.5, Math.floor(study.end - 5)), 0.1)] : []),
      tick("Quieter while somebody speaks", !!s.duck, (v) => redo({ duck: v })),
      button("Try another song", () => anotherSong(), "btn block"),
      el("p", "hint", "It ends together with the video by itself, however long you make it.")),
  );
}
function soundProps(box, s) {
  if (isSong(s)) return songProps(box, s);
  const { put, redo } = putOn(s.id), now = () => P.graphics.find((g) => g.id === s.id);
  const vol = slider("Volume", s.vol, (v) => put({ vol: v }, "vol"), 0.02, 1, 0.02);
  vol.querySelector("input").onchange = () => tryOut(s.sound, now().vol);
  box.replaceChildren(
    el("h2", "", "Sound"),
    effect({ id: "main", name: `Sound: ${soundName(s.sound)}`, on: !s.off, toggle: (on) => redo({ off: !on }), reset: () => redo({ vol: 0.5 }), remove: removeSelected, removes: "Delete sound" },
      field("Sound", choice(listOf(SOUNDS), s.sound, (v) => {
        redo({ sound: v, end: Math.min(total, now().start + Math.max(0.2, SOUNDS[v].len)) });
        tryOut(v, now().vol);
      })),
      vol,
      tick("Quieter while somebody speaks", !!s.duck, (v) => redo({ duck: v })), tick("Start again when it ends", !!(s.loop || SOUNDS[s.sound]?.loop), (v) => redo({ loop: v })),
      el("p", "hint", "Drag it on the timeline to move it. Drag its edges to make it shorter."),
      button("Hear it", () => tryOut(now().sound, now().vol), "btn block")),
  );
}

/** Ready colours, and any other one through the last circle. */
function colourRow(title, colours, now, set) {
  const row = el("div", "swatches"), own = input("color", now, set), box = el("div", "f", title);
  own.title = own.ariaLabel = `${title}: any colour`;
  for (const c of colours) {
    const b = el("button");
    b.style.background = b.title = b.ariaLabel = c;
    b.onclick = () => { own.value = c; set(c); };
    row.append(b);
  }
  row.append(own);
  box.append(row);
  return box;
}

function titleProps(box, s) {
  const { put, redo } = putOn(s.id), anim = MOVES[s.move] || MOVES.rise;
  // off: it can be switched on again; none: it was removed, and the text just stands there
  const pick = field("Animation", choice({ ...(s.anim === "none" && { "": "None" }), ...listOf(Object.fromEntries(offered(MOVES))), [s.move]: anim.label }, s.anim === "none" ? "" : s.move, (v) => { redo({ move: v || s.move, by: null, anim: v ? null : "none" }); show(s.start); playFrom(s.start); }));
  box.replaceChildren(
    el("h2", "", "Animated text"),
    effect({ id: "main", name: "Text", on: !s.off, toggle: (on) => redo({ off: !on }), reset: () => redo({ font: "inter", color: "#ffffff" }), remove: removeSelected, removes: "Delete text" },
      field("Text", input("textarea", s.text, (v) => put({ text: v }, "text"))),
      field("Font", choice(listOf(FONTS), s.font, (v) => put({ font: v }, "font"))),
      field("Colour", input("color", s.color, (v) => put({ color: v }, "color")), true)),
    s.anim === "none" ? effect({ id: "anim", name: "Text animation" }, pick) : effect({
      id: "anim", name: `Text animation: ${anim.label}`, on: !s.anim,
      toggle: (on) => redo({ anim: on ? null : "off" }), reset: () => redo({ by: null, speed: 1, out: false }), remove: () => redo({ anim: "none" }),
    }, pick,
      field("Moves by", choice({ letters: "Letter", words: "Word", lines: "Line", all: "All at once" }, s.by || anim.by, (v) => put({ by: v }, "by"))),
      slider("Speed", s.speed, (v) => put({ speed: v }, "speed"), 0.4, 2.5),
      tick("Animate out at the end", s.out, (v) => put({ out: v }, "out")),
      button("Play it", () => { show(s.start); playFrom(s.start); }, "btn block")),
    placeEffect(s, { x: 0.5, y: 0.3, size: 1, behind: false }),
  );
}
/** Find a picture by its name. */
function artField(s, put) {
  if (!$("artNames")) {
    const list = el("datalist");
    list.id = "artNames";
    list.append(...Object.entries(allArt()).map(([k, label]) => new Option(k.startsWith("emoji:") ? "" : k.startsWith("logo:") ? "Logo" : "Line icon", label)));
    document.body.append(list);
  }
  const box = input("text", artLabel(s.icon), () => {}, { type: "search" });
  box.setAttribute("list", "artNames");
  box.onchange = () => {
    const want = box.value.trim().toLowerCase(), all = Object.entries(allArt()), hit = all.find(([, label]) => label.toLowerCase() === want) || all.find(([, label]) => want.length > 2 && label.toLowerCase().includes(want));
    if (!hit) return say("There is no picture with that name. Try another word.", { bad: true });
    put({ icon: hit[0], draw: undefined }, "icon");
    box.value = hit[1];
  };
  return box;
}
/** One layer of a shot: how it looks, when it is there, and where. */
function shotLayerProps(box, g, p) {
  const id = `in:${p.id}`, o = moved(p.item, ownerOf(id).at), long = Math.round((g.end - g.start) * 100) / 100, single = p.item.type === "words" && !isOwn(p.item) ? wordsOfLayer(g, p.item, shotWords(g)) : [];
  const put = (next, k) => change(() => ownerOf(id, true).put(next), `in${comp}${p.id}${k}`), redo = (next) => rebuild(() => ownerOf(id, true).put(next)), slide = (name, k, min, max, step) => slider(name, o[k] ?? BASE[k] ?? 0, (v) => put({ [k]: v }, k), min, max, step);
  const split = () => rebuild(() => { // every word gets a layer of its own, with what they had in common
    const { g: to, o: own, part } = ownerOf(id, true);
    to.layers.splice(part + 1, 0, ...single.map((w) => ({ ...structuredClone(own), part: w })));
    to.auto = false;
  });
  box.replaceChildren(
    el("h2", "", p.name),
    effect({ id: "part", name: p.item.type === "words" ? "Words" : p.name, on: !p.item.off, toggle: (on) => redo({ off: !on }), remove: removePart, removes: "Delete layer" },
      ...(p.item.type === "words" ? [
        field("Stands", choice({ "": "As the design has it", front: "In front of the person", back: "Behind the person" }, p.item.behind === undefined ? "" : p.item.behind ? "back" : "front", (v) => { put({ behind: v ? v === "back" : undefined }, "behind"); if (v === "back") { rollAt(P.graphics, T) && forgetSubject(rollAt(P.graphics, T)); findSubjects(); } })),
        ...(isOwn(p.item) ? [] : [field("Font", choice({ "": "As the look has it", ...listOf(FONTS) }, p.item.font || "", (v) => put({ font: v || undefined }, "font")))]),
        field("Colour", input("color", p.item.color || (p.item.part === "big" || wordsOfLayer(g, { type: "words", part: "big" }, shotWords(g)).includes(p.item.part) ? g.accent || KITS[g.kit].accent : KITS[g.kit].ink), (v) => put({ color: v }, "color")), true),
        ...(single.length > 1 ? [button("Split into single words", split, "btn block")] : [])] : []),
      ...(p.item.type === "flock" ? [
        field("What flies", artField(p.item, (v) => { if (!isPicture(v.icon)) return say("Only the coloured pictures and logos can fly.", { bad: true }); put(v, "icon"); loadLooks().then(() => show(T)); })),
        field("Direction", choice(FLIGHTS, p.item.way || "up", (v) => put({ way: v }, "way"))),
        field("Stands", choice({ back: "Behind the person", front: "In front of the person" }, p.item.behind ? "back" : "front", (v) => put({ behind: v === "back" }, "behind"))),
        slider("How many", p.item.count ?? 14, (v) => put({ count: Math.round(v) }, "count"), 1, 40, 1), slide("Size", "size", 0.04, 0.5, 0.01), slider("Speed", p.item.speed || 1, (v) => put({ speed: v }, "speed"), 0.3, 3, 0.05)] : [])),
    effect({ id: "when", name: "Timing" },
      slider("Comes after (seconds)", p.item.at || 0, (v) => put({ at: Math.min(v, (p.item.until ?? long) - 0.1) }, "at"), 0, long, 0.05),
      slider("Goes after (seconds)", p.item.until ?? long, (v) => put({ until: v > long - 0.02 ? undefined : Math.max(v, (p.item.at || 0) + 0.1) }, "until"), 0, long, 0.05)),
    effect({ id: "place", name: "Transform", reset: () => redo(startOfPart(ownerOf(id))) },
      slide("Left to right", "x", -1, 1), slide("Up and down", "y", -1, 1), slide("Scale", "scale", 0.05, 4), slide("Rotation", "rotate", -180, 180), slide("Opacity", "opacity", 0, 1)),
    ...(p.item.type === "words" ? [el("p", "hint", "The words are what is being said. Change them in the captions.")] : []),
  );
}
const forgetSubject = (roll) => { const own = P.graphics.find((g) => g.id === roll.id); if (own?.subject === null) delete own.subject; };
/** Put a circle, a line, a label or a number on a shot, as a layer of its own. */
function addMark(g, kind) {
  change(() => {
    const own = P.graphics.find((o) => o.id === g.id);
    own.layers = [...structuredClone(layersOf(own)), markOf(kind, { from: Math.round(nowIn(own) * 20) / 20, kit: own.kit }, view.width, view.height)];
    own.auto = false;
  });
  if (comp !== g.id) openComp(g.id);
  select({ type: "part", id: layersOf(openGraphic()).length - 1 });
  if (kind === "flock") loadLooks().then(() => show(T));
}
/** A whole shot: its design, its huge words, and the look that all shots share. */
function shotProps(box, s) {
  const { put, redo } = putOn(s.id), said = shotWords(s), at = (w) => w.start - s.start, chosen = said.filter((w) => s.big && at(w) >= s.big[0] - 0.03 && at(w) < s.big[1] - 0.03);
  const pick = (i, j) => put({ big: i < 0 ? null : [at(said[i]), at(said[Math.max(i, j)]) + 0.05], auto: false }, "big");
  const names = { "-1": "None", ...Object.fromEntries(said.map((w, i) => [i, w.word])) }, first = said.indexOf(chosen[0]), last = said.indexOf(chosen.at(-1));
  const all = (more) => change(() => P.graphics.forEach((g) => { if (g.tpl === "shot") Object.assign(g, more); }));
  box.replaceChildren(
    el("h2", "", "Shot"),
    effect({ id: "main", name: "This shot", on: !s.off, toggle: (on) => redo({ off: !on }), reset: () => redo({ design: "full", big: null }), remove: removeSelected, removes: "Delete shot" },
      field("Design", choice(Object.fromEntries(Object.entries(SHOTS).map(([k, o]) => [k, o.label])), s.design, (v) => put({ design: v, auto: false }, "design"))),
      ...(canDepth(s) ? [field("3D camera", choice({ "": "Off", ...Object.fromEntries(Object.entries(CAMERAS).map(([k, o]) => [k, o.label])) }, s.cam3d || "", async (v) => {
        put({ cam3d: v || null, depth: undefined, auto: false }, "cam3d");
        if (v) await task(findDepth);
        show(T);
      }))] : []),
      ...(canCut(s) ? [field("New angles", choice(PACES, String(s.pace || 0), (v) => put({ pace: +v || null, auto: false }, "pace")))] : []),
      field("Person stands", choice({ left: "Left", right: "Right" }, s.side, (v) => put({ side: v, auto: false }, "side"))),
      field("Behind the person", choice(Object.fromEntries(Object.entries(ROOMS).map(([k, o]) => [k, o.label])), s.room || "soft", (v) => put({ room: v, auto: false }, "room"))),
      field("Huge words from", choice(names, String(first), (v) => pick(+v, Math.max(+v, last)))),
      ...(chosen.length ? [field("to", choice(Object.fromEntries(said.slice(first, first + 4).map((w, i) => [first + i, w.word])), String(last), (v) => pick(first, +v)))] : [])),
    ...(layered() ? [effect({ id: "layers", name: "Layers", ...(s.layers && { reset: () => redo({ layers: undefined }) }) },
      ...(comp === s.id ? [] : [button("Open the layers of this shot", () => openComp(s.id), "btn block")]),
      field("Add on top", choice({ "": "Choose", ...MARKS }, "", (v) => v && addMark(s, v))))] : []),
    effect({ id: "colours", name: "Look of all shots", reset: () => all({ kit: "studio", accent: null }) },
      field("Look", choice(Object.fromEntries(Object.entries(KITS).map(([k, o]) => [k, o.label])), s.kit, (v) => all({ kit: v, accent: null }))),
      colourRow("Colour", ["#ffd21f", "#e9ff4a", "#ff4b2b", "#4f8dff", "#ffc9a3", "#3ddc97", "#c9a7ff"], s.accent || KITS[s.kit].accent, (v) => all({ accent: v }))),
  );
}
/** only: one of its fields, for a layer inside it. */
function sceneProps(box, s, only) {
  if (s.tpl === "shot") return shotProps(box, s);
  const { label, fields } = TEMPLATES[s.tpl];
  const { put, redo } = putOn(s.id);
  const names = Object.fromEntries(Object.keys(ICONS).map((k) => [k, k[0].toUpperCase() + k.slice(1).replaceAll("-", " ")]));
  const picture = input("file", "", async () => {
    const f = picture.files[0];
    if (!f) return;
    try {
      const id = uid();
      pictures.set(id, await createImageBitmap(f));
      photoFiles.set(id, f);
      photoWays.set(id, "plain");
      put({ image: id }, "image");
    } catch { say("Couldn't open that picture. Try a PNG or JPG.", { bad: true }); }
  }, { accept: "image/*" });
  const photo = input("file", "", () => photo.files[0] && task(async () => put({ image: await addPhoto(photo.files[0]) }, "image")), { accept: "image/*" });
  const makers = {
    photo: () => {
      const d = el("div"), file = photoFiles.get(s.image);
      d.append(field("Photo in front of the title", photo));
      if (file) d.append(field("Use", choice({ cut: "Cut-out", whole: "Whole photo" }, pictures.get(s.image).wide ? "whole" : "cut", (v) => task(async () => put({ image: await addPhoto(file, v === "whole") }, "image")))));
      if (s.image) {
        const size = input("range", s.photoSize, (v) => put({ photoSize: +v }, "photoSize"), { min: 0.4, max: 1.8, step: 0.01 });
        size.value = s.photoSize;
        d.append(field("Photo size", size), button("Remove photo", () => put({ image: null }, "image"), "btn block"));
      }
      return d;
    },
    texts: () => {
      const d = el("div");
      s.texts.forEach((t, i) => d.append(field(s.texts.length > 1 ? `Text ${i + 1}` : "Text", input(t.includes("\n") ? "textarea" : "text", t, (v) => put({ texts: P.graphics.find((g) => g.id === s.id).texts.with(i, v) }, `texts${i}`)))));
      return d;
    },
    text: () => field(s.tpl === "kinetic" ? "Text (the last line is coloured)" : { stat: "Number", ring: "Number", compare: "Two titles, with | between", swap: "Old line, then new line", highlight: "Text (the last line is marked)", quote: "Quote", title3d: "Title (the last line is yellow)", tiles: "Line under the tiles", ticket: "Big text", price: "Price", search: "What gets typed", phone: "Name in the chat", nodes: "Middle box" }[s.tpl] || "Title",
      input(["kinetic", "swap", "highlight", "quote", "title3d"].includes(s.tpl) ? "textarea" : "text", s.text, (v) => put({ text: v }, "text"))),
    sub: () => field({ search: "Hint before typing", stat: "Under the number", ring: "Under the ring", quote: "Who said it", title3d: "Small label above", ticket: "Small text above", paper: "Handwritten", ending: "What to do", phone: "Notification (leave empty for none)" }[s.tpl] || "Plan name", input("text", s.sub || "", (v) => put({ sub: v }, "sub"))),
    lines: () => field({ phone: "Messages, one per line. Start a reply with >", nodes: "Boxes, one per line", checklist: "Points, one per line", steps: "Steps, one per line", compare: "Left | right, one pair per line", alerts: "Title | message, one per line", tiles: "Small word | number, one tile per line" }[s.tpl] || "Features, one per line", input("textarea", s.lines || "", (v) => put({ lines: v }, "lines"))),
    values: () => field("Numbers, with commas between", input("text", s.values || "", (v) => put({ values: v }, "values"))),
    icon: () => field(s.tpl === "orbit" ? "Middle icon" : "Icon", choice(names, s.icon, (v) => put({ icon: v }, "icon"))),
    icons: () => {
      const d = el("div", "pair");
      s.icons.forEach((k, i) => d.append(field(`Icon ${i + 1}`, choice(names, k, (v) => {
        const now = P.graphics.find((g) => g.id === s.id).icons;
        put({ icons: now.with(i, v) }, "icons");
      }))));
      return d;
    },
    device: () => field("Device", choice(DEVICES, s.device, (v) => put({ device: v }, "device"))),
    graph: () => field("Graph", choice({ bars: "Bars", line: "Line" }, s.graph, (v) => put({ graph: v }, "graph"))),
    image: () => field(s.tpl === "orbit" ? "Your logo in the middle" : ["paper", "product", "card3d"].includes(s.tpl) ? "Photo" : s.tpl === "device3d" ? "Picture on the screen (without one it shows the video)" : s.tpl === "ending" ? "Your logo" : "Your screenshot", picture),
  };
  const { x, y, size, tilt, behind, photoSize, graph } = makeScene({ tpl: s.tpl });
  box.replaceChildren(
    el("h2", "", label),
    effect({ id: "main", name: `Motion: ${label}`, on: !s.off, toggle: (on) => redo({ off: !on }), reset: () => redo({ ...(photoSize && { photoSize }), ...(graph && { graph }), x, y, size, tilt, behind, bg2: null, ...TEMPLATES[s.tpl].look }), remove: removeSelected, removes: "Delete scene" },
      ...(only ? [only] : fields).map((f) => makers[f]()),
      ...(TEMPLATES[s.tpl].real && !only ? [
        ...(s.tpl === "device3d" ? [] : [field("Material", choice(MATERIALS, s.material, (v) => put({ material: v }, "material")))]),
        ...(s.tpl === "text3d" ? [field("Font", choice(Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, f.label])), s.font, (v) => put({ font: v }, "font")))] : []),
        field("Camera", choice(MOVES3D, s.cam3d, (v) => put({ cam3d: v }, "cam3d"))),
        ...(s.tpl === "device3d" ? [] : [tick("On top of the video", !!s.over, (v) => put({ over: v }, "over"))]),
      ] : []),
      ...(only ? [] : [slider("Speed", s.speed || 1, (v) => put({ speed: v }, "speed"), 0.25, 3, 0.05)]),
      ...(layered() && !comp ? [button("Open its layers", () => openComp(s.id), "btn block")] : [])),
    effect({ id: "colours", name: "Colours and backdrop", reset: () => redo({ bg2: null, ...TEMPLATES[s.tpl].look }) },
      colourRow("Main colour", ["#5b3df5", "#2463eb", "#12b76a", "#ffd93b", "#f0590c", "#e0457b"], s.color, (v) => put({ color: v }, "color")),
      colourRow("Background", ["#ffffff", "#f3f0ff", "#e9f1ff", "#fbf8f0", "#15171c", "#0a0f1f"], s.bg, (v) => put({ bg: v, bg2: null }, "bg")),
      field("Backdrop", choice(BACKS, s.back, (v) => put({ back: v }, "back"))),
      button("Use these colours in all scenes", () => change(() => {
        const { color, bg, bg2, back } = P.graphics.find((g) => g.id === s.id);
        P.graphics.forEach((g) => { if (g.tpl) Object.assign(g, { color, bg, bg2, back, auto: false }); });
      }), "btn block")),
    placeEffect(s, { x, y, size, tilt, behind }, [0.4, 1.5], ["3D tilt", "tilt", -1, 1]),
  );
}

/** Who says a caption, or its line in another language. */
function markWords(cap, patch) {
  change(() => {
    if (cap.id) { const o = P.edited.find((c) => c.id === cap.id); o.words = o.words.map((w) => ({ ...w, ...patch })); return; }
    for (const { mediaId, index } of cap.words) P.words[mediaId] = P.words[mediaId].map((w, i) => (i === index ? { ...w, ...patch } : w));
  });
}
function editCaption(cap, text) {
  change(() => {
    if (cap.id) {
      const o = P.edited.find((c) => c.id === cap.id);
      if (text.trim()) o.words = retimeText(o.words, text); else P.edited = P.edited.filter((c) => c !== o);
      return;
    }
    // a caption can hold words from two videos where clips meet; the text goes to the first
    const groups = Map.groupBy(cap.words, (w) => w.mediaId);
    let first = true;
    for (const [id, group] of groups) {
      const list = P.words[id], at = [...new Set(group.map((w) => w.index))].sort((a, b) => a - b);
      const old = at.map((i) => list[i]);
      const next = first && text.trim() ? retimeText(old, text) : [], spot = old.find((w) => w.at)?.at;
      if (spot && next.length) next[0] = { ...next[0], at: spot };
      P.words[id] = [...list.filter((_, i) => !at.includes(i)), ...next].sort((a, b) => a.start - b.start);
      first = false;
    }
  });
}

function removeSelected() {
  const s = getSelected();
  if (!s || busy) return;
  if (comp) return removePart();
  const list = picks(), { type } = selected;
  if (list.length === 1 && type === "caption") { selected = null; return editCaption(s, ""); } // the video stays
  change(() => {
    const caps = list.filter((r) => r.type === "caption").map((r) => detach(resolve(r)).id), of = (kind) => new Set(list.filter((r) => r.type === kind).map((r) => r.id));
    const graphics = of("graphic"), clips = of("clip");
    selected = null;
    P.edited = P.edited.filter((c) => !caps.includes(c.id));
    P.gone = [...P.gone, ...P.graphics.filter((g) => graphics.has(g.id) && g.from).map((g) => g.from)];
    P.graphics = P.graphics.filter((g) => !graphics.has(g.id));
    if (clips.size) setClips(P.clips.filter((c) => !clips.has(c.id)));
  });
}
const crosses = (s) => T > s.start + 0.1 && T < s.end - 0.1;
function split() {
  if (busy || comp) return;
  const things = picks().filter((r) => r.type !== "clip" && crosses(resolve(r)) && !resolve(r).sound);
  const cut = splitAt(P.clips, T), clip = !things.length || picks().some((r) => r.type === "clip" && r.id === locate(P.clips, T)?.clip.id);
  if (!things.length && picks().length === 1 && getSelected().sound && crosses(getSelected())) return say("A sound can't be split. Drag its edges to make it shorter.");
  if (!things.length && cut === P.clips) return;
  change(() => {
    const fresh = things.map(splitItem);
    if (clip) setClips(cut);
    if (fresh.length) { group = fresh; selected = fresh.at(-1); }
  });
}
/** Split a caption, text or graphic at the playhead, and give its second part. A caption's words go to the side where they are said. */
function splitItem(ref) {
  const s = resolve(ref);
  if (ref.type === "graphic") {
    const rest = { ...structuredClone(s), id: uid(), start: T, auto: false };
    if (s.roll) rest.skip = (s.skip || 0) + T - s.start;
    slideKeys(rest, s.start - T);
    for (const o of rest.layers || []) { o.at = Math.max(0, (o.at || 0) + s.start - T); if (o.until !== undefined) o.until = Math.max(0.05, o.until + s.start - T); slideKeys(o, s.start - T); }
    delete rest.from;
    Object.assign(s, { end: T, auto: false });
    P.graphics.splice(P.graphics.indexOf(s) + 1, 0, rest);
    return { type: "graphic", id: rest.id };
  }
  const side = [s.words.filter((w) => (w.start + w.end) / 2 < T), s.words.filter((w) => (w.start + w.end) / 2 >= T)];
  const [a, b] = side.every((l) => l.length) ? side : [s.words, s.words]; // one word: both parts show it
  const { end } = s, o = detach(s), rest = { ...structuredClone(o), id: uid(), start: T, end, words: fitWords(b, T, end) };
  Object.assign(o, { end: T, words: fitWords(a, o.start, T) });
  P.edited.push(rest);
  findCaptions();
  return { type: "caption", id: rest.id, start: T };
}
function jump(dir) {
  const edges = comp ? [zero(), zero() + span()] : [0];
  if (!comp) for (const c of P.clips) edges.push(edges.at(-1) + c.e - c.s);
  stop();
  show(dir > 0 ? edges.find((t) => t > T + 0.02) ?? total : edges.findLast((t) => t < T - 0.02) ?? 0);
}

// ---------- long tasks ----------
let sayTimer = 0;
function say(text, { value, bad, canStop } = {}) {
  $("stopBtn").hidden = !canStop;
  const box = $("status");
  clearTimeout(sayTimer);
  if (text && value === undefined && !bad) sayTimer = setTimeout(() => say(""), 9000); // on phones it covers the preview
  box.hidden = !text;
  box.classList.toggle("bad", !!bad);
  box.querySelector("p").textContent = text || "";
  const bar = box.querySelector("progress");
  bar.hidden = !!bad || value === undefined;
  if (value == null) bar.removeAttribute("value");
  else bar.value = value;
}
async function task(fn) {
  if (busy) return;
  stop();
  busy = true;
  renderControls();
  let message = "", bad = false, failed = false;
  try {
    message = (await fn()) || "";
  } catch (err) {
    console.error(err);
    message = err.message || String(err);
    bad = err.name !== "Stopped";
    failed = true;
  }
  busy = false;
  say(message, { bad });
  renderControls();
  goOn(failed);
}
const usedMedia = () => [...new Set(P.clips.map((c) => c.mediaId))].map((id) => media.get(id));

async function makeCaptions() {
  let n = 0, silent = 0;
  const found = {};
  for (const m of usedMedia()) {
    say("Reading the sound", { value: null });
    await m.sound;
    if (!m.samples) { silent++; continue; }
    say("Starting the speech AI", { value: null });
    found[m.id] = await transcribe(m, $("model").value, $("language").value, (text, value) => say(text, { value }));
    n += found[m.id].length;
  }
  if (silent && !Object.keys(found).length) throw new Error("Couldn't read any sound in this video. Try an MP4 file.");
  change(() => {
    P.edited = [];
    for (const [id, list] of Object.entries(found)) {
      media.get(id).words = list;
      P.words[id] = structuredClone(list);
    }
    P.showCaptions = true;
  });
  return n ? `Captions are ready: ${n} words. Tap one on the timeline to fix its text.${hindiTip}` : "The speech AI heard no words in this video.";
}

async function cutPauses() {
  say("Finding the pauses", { value: null });
  const minSilence = +$("minSilence").value, padding = +$("padding").value;
  const again = lastCut && JSON.stringify(P.clips) === lastCut.after;
  const base = again ? JSON.parse(lastCut.before) : P.clips;
  let clips = base, readable = 0;
  for (const m of usedMedia()) {
    await m.sound;
    if (!m.words && !m.samples) continue;
    readable++;
    const quiet = m.words?.length >= 3
      ? silencesFromWords(m.words, m.duration, minSilence)
      : detectSilences(m.samples, m.sampleRate, -35, minSilence);
    clips = keepInClips(clips, m.id, keepSegments(quiet, m.duration, padding));
  }
  if (!readable) throw new Error("Couldn't read any sound in this video. Try an MP4 file.");
  const saved = clipsLength(base) - clipsLength(clips);
  if (saved < 0.05) return "No pauses that long. Move the slider to cut shorter ones.";
  change(() => setClips(clips));
  lastCut = { before: JSON.stringify(base), after: JSON.stringify(clips) };
  setScale(fitScale());
  return `${saved.toFixed(1)} s of pauses cut. ${clock(total)} is left.`;
}

/** The current frame without captions or graphics. */
function cleanFrame(zoom = 1, mid) {
  const frame = document.createElement("canvas");
  frame.width = view.width;
  frame.height = view.height;
  drawFrame(frame.getContext("2d"), media.get(locate(P.clips, T).clip.mediaId).video, zoom, mid);
  return frame;
}
const wordHeight = (top) => Math.min(0.6, Math.max(0.14, top)); // the head covers the lower half of the word
async function autoHeight() {
  await show(T);
  const at = locate(P.clips, T), top = headTop(cleanFrame(closeness(at?.clip, T, at?.src), at?.clip.mid));
  return top === null ? 0.3 : wordHeight(top);
}
async function needPerson() {
  say("Loading the AI that finds you in the video", { value: null });
  await loadPerson(withCuts()).catch((err) => {
    console.error(err);
    throw new Error("Couldn't load the AI that finds you in the video. Check your internet and try again.");
  });
}
const makeWord = (y, o) => ({ id: uid(), size: 1, x: 0.5, echo: $("wordEcho").checked, color: $("wordColor").value, behind: true, y, ...o });
const makeCard = (o) => ({ id: uid(), size: 1, x: 0.2, y: stackBehind() ? 0.5 : 0.22, color: P.highlight, behind: false, ...o });
function addCard(icon) {
  const start = Math.min(T, Math.max(0, total - 0.5)), g = makeCard({ icon, text: "Label", start, end: Math.min(total, start + 2) });
  change(() => { P.graphics.push(g); P.showGraphics = true; });
  select({ type: "graphic", id: g.id });
  show(start + 0.5);
}
const makeScene = (o) => {
  const { theme, ...rest } = o, { look, start } = TEMPLATES[o.tpl];
  return { id: uid(), size: 1, tilt: 0, x: 0.5, y: o.behind ? 0.22 : 0.42, behind: false, ...look, ...(theme && THEMES[theme]), ...(rest.bg && { bg2: null }), ...start, ...rest };
};
const makeSound = (o) => ({ id: uid(), vol: 0.5, ...o });
function addSound(sound) {
  if (!P.clips.length || busy) return;
  if (soundFiles.has(sound) && SOUNDS[sound].len > 20) return void useSong(sound);
  const start = Math.min(T, Math.max(0, total - 0.3)), song = SOUNDS[sound].len > 15, g = makeSound({ sound, start, end: song ? total : Math.min(total, start + Math.max(0.2, SOUNDS[sound].len)), ...(song && { duck: true, loop: true, vol: 0.3 }) });
  change(() => { P.graphics.push(g); P.showSounds = true; });
  select({ type: "graphic", id: g.id });
  tryOut(sound, g.vol);
}
/** Play a sound by itself, outside the video. */
async function tryOut(sound, vol = 0.5) {
  tryOut.end?.();
  audio().resume();
  await loadSound(sound);
  tryOut.end = playSound(sound, audio().destination, { vol, len: 8 });
}
// ---------- music (see music.js) ----------
/** What in the video should fall on a main beat, and when the most important thing is shown. */
function beatPoints(clips, shots, others) {
  const at = [];
  let t = 0;
  for (const c of clips) { if (t) at.push({ t, w: 1 }); t += clipsLength([c]); }
  for (const g of shots) if (g.start > 0.2) at.push({ t: g.start, w: g.hero ? 1 : 0.7 });
  for (const g of others) if (g.start > 0.2) at.push({ t: g.start, w: 0.6 });
  const hero = shots.find((g) => g.hero && g.start > 1);
  return { moments: at.slice(0, 40), hero: hero ? hero.start : null, long: t };
}
/** The song for a new edit: the user's own if there is one, the one that is there already, or a new one for this mood. Null without one. */
async function songFor(built, mood, last) {
  const mine = P.graphics.find((g) => isSong(g) && !g.auto && !g.off), there = P.graphics.find((g) => isSong(g) && g.auto);
  if (!mine && (!mood || P.gone.includes("music") || P.graphics.some((g) => !g.auto && g.sound && g.end - g.start > 15))) return null;
  const { moments, hero, long } = beatPoints(built.flatMap((e) => e.clips), built.length === 1 ? built[0].beats : [], built.length === 1 ? [...built[0].big, ...built[0].scenes] : []);
  if (long < 4) return null;
  if (mine) return (await loadSong(mine.sound)) ? { name: mine.sound, from: mine.song.from, long, mine } : null;
  const same = last && there && there.song.mood === mood, name = same ? there.sound : await pickSong(mood);
  if (!name || !(await loadSong(name))) return null;
  return { name, from: same ? there.song.from : placeSong(name, moments, long, hero), long };
}
/** What appears comes in on a main beat when one is near. A shot moves only inside a pause, so no word changes its picture. */
function landOnBeats({ bars }) {
  if (!bars.length) return;
  const near = (t, most) => { const b = bars.reduce((a, v) => (Math.abs(v - t) < Math.abs(a - t) ? v : a), -9); return Math.abs(b - t) <= most ? b : null; };
  const said = words, edges = P.clips.reduce((a, c) => [...a, a.at(-1) + clipsLength([c])], [0]), moved = new Map(), times = new Map();
  for (const g of P.graphics) {
    if (!g.auto || g.song || g.start < 0.2) continue;
    const b = near(g.start, 0.14);
    if (b == null || b >= g.end - 0.5) continue;
    if (g.tpl === "shot") {
      const quiet = !said.some((w) => w.end > Math.min(b, g.start) + 0.02 && w.start < Math.max(b, g.start) - 0.02);
      if (quiet && !g.lead && !edges.some((e) => Math.abs(e - g.start) < 0.05)) times.set(g.start, b);
    } else if (!g.sound && !g.tpl) moved.set(g.id, b);
  }
  const old = new Map(P.graphics.map((g) => [g.id, g.start]));
  P.graphics = P.graphics.map((g) => {
    if (g.tpl === "shot") {
      const start = times.get(g.start) ?? g.start, end = times.get(g.end) ?? g.end, by = start - g.start;
      return start === g.start && end === g.end ? g : { ...g, start, end, ...(g.big && by && { big: g.big.map((v) => v - by) }) };
    }
    if (moved.has(g.id)) return { ...g, start: moved.get(g.id) };
    if (g.auto && g.sound && !g.song) { // its sound goes with it
      const with_ = [...moved].find(([id]) => Math.abs(old.get(id) - g.start) < 0.03);
      if (with_) return { ...g, start: with_[1], end: g.end + with_[1] - g.start };
    }
    return g;
  });
}
const songNow = () => P.graphics.find((g) => isSong(g));
/** Put a song under the whole video, instead of the one that is there. */
async function useSong(name, mood = "") {
  if (busy) return;
  if (!P.clips.length) return void say("Add a video first.", { bad: true });
  tryOut.end?.();
  say("Finding the beats of the song", { value: null });
  if (!(await loadSong(name))) return void say(`The song could not be opened: ${loadSong.why}`, { bad: true });
  const shots = P.graphics.filter((g) => g.tpl === "shot"), { moments, hero } = beatPoints(P.clips, shots, P.graphics.filter((g) => !g.sound && g.tpl !== "shot" && !g.move)), was = songNow(), s = songStudy(name);
  const g = makeSound({ sound: name, start: 0, end: total, duck: true, vol: was?.vol ?? 0.5, song: { from: placeSong(name, moments, total, hero), mood }, ...(mood && { auto: true, from: "music" }) });
  change(() => {
    P.graphics = [...P.graphics.filter((o) => !isSong(o) && !(o.sound && o.from === "music")), g];
    P.gone = P.gone.filter((k) => k !== "music");
    P.showSounds = true;
    landOnBeats(gridOf(name, g.song.from, total));
  });
  renderSongs();
  say(s.pulse ? `"${songInfo(name).title}" is under the video, ${s.bpm} beats a minute. It ends together with the video.` : `"${songInfo(name).title}" is under the video. It has no clear beat, so nothing was moved to one.`);
}
async function anotherSong() {
  const now = songNow(), mood = now?.song.mood || "calm";
  anotherSong.tried = [...(anotherSong.tried || []), ...(now ? [now.sound] : [])];
  let name = await pickSong(mood, anotherSong.tried);
  if (!name) { anotherSong.tried = now ? [now.sound] : []; name = await pickSong(mood, anotherSong.tried); }
  if (name) await useSong(name, mood); else say("There is no other song yet. Search for one, or add your own.", { bad: true });
}
/** Hear a song where it is strongest. */
async function hearSong(name) {
  tryOut.end?.();
  audio().resume();
  if (!(await loadSong(name))) return void say(`The song could not be opened: ${loadSong.why}`, { bad: true });
  const s = songStudy(name), top = s.loud.indexOf(Math.max(...s.loud)) / 2;
  tryOut.end = playSound(name, audio().destination, { vol: 0.4, from: Math.max(0, Math.min(top - 2, s.end - 12)), len: 12 });
}
const mins = (n) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;
function songRow(name, i) {
  const row = el("div", "sound song"), hear = el("button", "hear"), add = el("button", "round"), text = el("span", "");
  text.append(el("b", "", i.title), el("small", "", [i.by, i.licence, i.len && mins(i.len)].filter(Boolean).join(" · ")));
  hear.append(use("play"), text);
  hear.title = "Hear it";
  hear.onclick = () => hearSong(name);
  add.append(use("plus"));
  add.title = "Put it under the video";
  add.setAttribute("aria-label", `Put ${i.title} under the video`);
  add.onclick = () => useSong(name, i.mood || "");
  row.append(hear, add);
  return row;
}
async function renderSongs() {
  renderSongs.last = songNow()?.sound;
  const all = await builtIn(), now = songNow(), i = now && songInfo(now.sound), line = i && creditLine(i);
  $("songNow").hidden = !now;
  if (now) {
    const page = i.page && Object.assign(el("a", "", "Its page"), { href: i.page, target: "_blank", rel: "noopener" });
    $("songNow").replaceChildren(el("b", "", i.title), el("small", "", [i.by, i.licence, songStudy(now.sound)?.bpm && `${songStudy(now.sound).bpm} beats a minute`].filter(Boolean).join(" · ")), ...(page ? [page] : []),
      ...(line ? [button("Copy the line for your post", () => navigator.clipboard.writeText(line).then(() => say("Copied. Paste it under your post: this song's licence asks for it."), () => say(line)), "btn block")] : []));
  }
  $("nextSong").hidden = all.length < 2;
  const moods = Object.keys(MOODS).filter((m) => all.some((s) => s.mood === m));
  if (!moods.includes(renderSongs.mood)) renderSongs.mood = moods[0];
  $("songMoods").replaceChildren(...moods.map((m) => { const b = button(MOODS[m], () => { renderSongs.mood = m; renderSongs(); }, m === renderSongs.mood ? "on" : ""); b.setAttribute("aria-pressed", m === renderSongs.mood); return b; }));
  $("songs").replaceChildren(...all.filter((s) => s.mood === renderSongs.mood).map((s) => songRow(`song-${s.id}`, s)));
}
$("nextSong").onclick = () => anotherSong();
$("songForm").onsubmit = (e) => {
  e.preventDefault();
  const words_ = $("songWords").value.trim();
  if (words_) task(async () => {
    say("Looking for songs", { value: null });
    const found = await findSongs(words_);
    $("songsFound").replaceChildren(...found.map((s) => songRow(`song-${s.id}`, s)));
    return found.length ? `${found.length} free song${found.length > 1 ? "s" : ""} found. Listen first, then tap + to use one.` : "No song found. Try other words, in English.";
  });
};
function renderSounds() {
  $("sounds").replaceChildren(...Object.entries(SOUNDS).filter(([, o]) => !o.song).map(([k, o]) => {
    const row = el("div", "sound"), hear = el("button", "hear", o.label), add = el("button", "round");
    hear.prepend(use("play"));
    hear.title = "Hear it";
    hear.onclick = () => tryOut(k);
    add.append(use("plus"));
    add.title = "Add at the playhead";
    add.setAttribute("aria-label", `Add ${o.label}`);
    add.onclick = () => addSound(k);
    row.append(hear, add);
    return row;
  }));
  $("trSound").replaceChildren(new Option("None", ""), ...Object.entries(SOUNDS).filter(([, o]) => !o.song).map(([k, o]) => new Option(o.label, k)));
  $("trSound").value = P.trSound;
}
function use(name) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", `#i-${name}`);
  s.append(u);
  return s;
}
/** Get a photo ready for titles. Returns its id in pictures. */
async function addPhoto(file, whole = false) {
  say("Getting the photo ready", { value: null });
  let photo;
  try { photo = whole === "plain" ? await createImageBitmap(file) : await preparePhoto(file, whole); } catch (err) {
    console.error(err);
    throw new Error("Couldn't open that picture. Try a PNG or JPG.");
  }
  const id = uid();
  pictures.set(id, photo);
  photoFiles.set(id, file);
  photoWays.set(id, whole === "plain" ? "plain" : whole ? "whole" : "cut");
  return id;
}
/** Clips of the user's own that Claude may lay over the speech. It sees one picture of each. */
$("rollFile").onchange = () => {
  const files = [...$("rollFile").files].slice(0, 12 - photos.length);
  $("rollFile").value = "";
  if (files.length) task(async () => { for (const f of files) await offerClip(f); });
};
async function offerClip(f) {
  say(`Opening ${f.name}`, { value: null });
  const id = uid();
  await addRoll(id, f);
  const preview = await rollPicture(id);
  photos.push({ name: `clip-${++photoCount}`, id, preview, url: URL.createObjectURL(preview) });
  showPhotos();
}
async function offerPhoto(f) {
  const id = await addPhoto(f), preview = await previewOf(pictures.get(id));
  photos.push({ name: `photo-${++photoCount}`, id, preview, url: URL.createObjectURL(preview) });
  showPhotos();
}
let photoCount = 0;
function showPhotos() {
  $("photos").replaceChildren(...photos.map((p) => {
    const b = el("button"), img = el("img");
    b.type = "button";
    b.title = `Take out ${p.name}`;
    b.setAttribute("aria-label", b.title);
    img.src = p.url;
    img.alt = p.name;
    b.append(img);
    b.onclick = () => { photos.splice(photos.indexOf(p), 1); showPhotos(); };
    return b;
  }));
}
$("photoFile").onchange = () => {
  const files = [...$("photoFile").files].slice(0, 12 - photos.length);
  $("photoFile").value = "";
  if (files.length) task(async () => { for (const f of files) await offerPhoto(f); });
};

// ---------- the project folder (see projects.py) ----------
let hasProject = false; // only in the desktop version, and only for a chat
const taken = new Set(); // files from it that were opened or can't be
/** Bring in what was put into its B-Roll folder, and with ref also a video from its Ref folder. Runs inside a task. */
async function fromProject(ref = false) {
  if (!hasProject || !media.size) return;
  let files = [];
  try { files = await newFiles(); } catch (err) { console.error(err); return; }
  const keyOf = (o) => `${o.part}/${o.name}/${o.size}`, fresh = files.filter((o) => !taken.has(keyOf(o)));
  const liking = ref && !liked.id() && fresh.filter((o) => o.part === "Ref").pop(); // the newest one
  let count = 0;
  const failed = [];
  for (const o of [...fresh.filter((o) => o.part === "B-Roll").slice(0, Math.max(0, 12 - photos.length)), ...(liking ? [liking] : [])]) {
    try {
      const f = await newFile(o);
      if (o.part === "Ref") await liked.use(f);
      else await (o.video ? offerClip(f) : offerPhoto(f));
      count++;
    } catch (err) {
      if (err.name === "Stopped") throw err;
      console.error(err);
      failed.push(o.name);
    }
    taken.add(keyOf(o));
  }
  if (count) addMessage(`From your project folder: ${[count - (liking && !failed.includes(liking.name) ? 1 : 0) && "new B-Roll", liking && !failed.includes(liking.name) && `the style of ${liking.name}`].filter(Boolean).join(" and ")}.`);
  if (failed.length) addMessage(`I couldn't open ${failed.join(", ")} from your project folder. MP4 videos and PNG or JPG pictures work.`);
}
let looking = false;
window.addEventListener("focus", async () => {
  if (!hasProject || !media.size || busy || looking) return;
  looking = true;
  try {
    const files = await newFiles();
    if (!busy && photos.length < 12 && files.some((o) => o.part === "B-Roll" && !taken.has(`${o.part}/${o.name}/${o.size}`))) await task(() => fromProject());
  } catch (err) { console.error(err); } finally { looking = false; }
});
const openProject = async (e) => {
  e.target.disabled = true;
  try { await showProject(); } catch (err) { say(err.message, { bad: true }); $("resultNote").textContent = err.message; }
  e.target.disabled = false;
};
$("projectBtn").onclick = $("exportFolder").onclick = openProject;
/** Finished videos go into its Export folder by themselves. films: [{ blob, name }]. */
async function toProject(films) {
  $("exportFolder").hidden = !hasProject;
  if (!hasProject) return;
  const note = $("resultNote");
  note.textContent = "Saving to your project folder";
  try {
    let path = "";
    for (const { blob, name } of films) path = await keepExport(blob, name);
    note.textContent = `Saved: ${films.length > 1 ? path.replace(/[\\/][^\\/]*$/, "") : path}`;
  } catch (err) {
    console.error(err);
    note.textContent = `${err.message} Use the download button instead.`;
  }
}
function addScene(tpl) {
  if (!P.clips.length || busy) return;
  const start = Math.min(T, Math.max(0, total - 1)), g = makeScene({ tpl, start, end: Math.min(total, start + 3) });
  change(() => { P.graphics.push(g); P.showGraphics = true; });
  select({ type: "graphic", id: g.id });
  show(Math.min(g.end - 0.3, start + 1.8));
}
function addTitle(move, at = {}) {
  if (!P.clips.length || busy) return;
  const start = Math.min(T, Math.max(0, total - 1)), g = { id: uid(), move, by: null, speed: 1, out: false, text: "Your text", font: "inter", color: "#ffffff", size: 1, x: 0.5, y: 0.3, ...at, behind: false, start, end: Math.min(total, start + 3) };
  change(() => { P.graphics.push(g); P.showGraphics = true; });
  select({ type: "graphic", id: g.id });
  show(Math.min(g.end - 0.3, start + 1.8));
}
const views = new Map(); // the night view in each size it is needed in
const nightView = (w, h) => views.get(`${w}x${h}`) || views.set(`${w}x${h}`, scenery(true, w, h)).get(`${w}x${h}`);
function drawMoveCard(b, t = 0.42) {
  const c = b.querySelector("canvas"), g = c.getContext("2d");
  g.drawImage(nightView(c.width, c.height), 0, 0);
  drawMove(g, MOVES[b.dataset.move], { text: "Your\ntext", x: 0.5, y: 0.5, size: c.width * 0.22 }, t, c.width, c.height, 2.8);
}
/** A small picture of a template, drawn by the same code that draws it in the video. */
function drawTemplate(b, t = 2.8) {
  const c = b.querySelector("canvas"), { tpl } = b.dataset;
  const ctx = c.getContext("2d"), g = makeScene({ tpl, start: 0, end: 4, y: 0.5, ...TEMPLATES[tpl].thumb });
  ctx.drawImage(nightView(c.width, c.height), 0, 0); // the same picture behind every look, here and in the After Effects panel
  ctx.fillStyle = g.bg;
  ctx.globalAlpha = isLight(g.bg) ? 0.72 : 0.4;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalAlpha = 1;
  drawScene(ctx, g, t, c.width, c.height, null, true);
  if (TEMPLATES[tpl].real && !ready3d()) { // the 3D part is fetched when somebody looks at the 3D scenes
    ctx.fillStyle = isLight(g.bg) ? "#15161c" : "#ffffff";
    ctx.font = "800 64px Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("3D", c.width / 2, c.height / 2 + 22);
  }
}
/** Under the mouse it moves, as it will in the video. */
function playTemplate(b, draw = drawTemplate) {
  const from = performance.now();
  const step = () => {
    const t = (performance.now() - from) / 1000, on = b.matches(":hover, .play") && t < 3.6;
    draw(b, on ? t : undefined);
    if (on) requestAnimationFrame(step);
  };
  step();
}

async function bigWords(fromSpeech) {
  if (fromSpeech && !words.length) {
    const message = await makeCaptions();
    if (!words.length) return message;
  }
  await needPerson();
  const y = await autoHeight();
  const make = (o) => makeWord(y, o);
  if (!fromSpeech) {
    const start = Math.min(T, Math.max(0, total - 0.5));
    const g = make({ text: "Word", start, end: Math.min(total, start + 2) });
    change(() => { P.graphics.push(g); P.showGraphics = true; });
    select({ type: "graphic", id: g.id });
    show(start + 0.3);
    return "Word added. Change its text in the settings.";
  }
  const picks = pickBigWords(words).map((o) => make({ ...o, end: Math.min(o.end, total), auto: true }));
  if (!picks.length) return "Couldn't find a strong word in the speech. Add one yourself.";
  change(() => {
    P.graphics = [...P.graphics.filter((g) => !g.auto || !isWord(g)), ...picks].sort((a, b) => a.start - b.start);
    P.showGraphics = true;
  });
  show(picks[0].start + 0.3);
  return `${picks.length} big words added. Tap one on the timeline to change it.`;
}

// ---------- transitions ----------
/** Play a moment around a cut so the transition can be judged. */
async function preview(at) {
  stop();
  await connectSound();
  const playing = playFrom(Math.max(0, at - 0.6)), mine = run;
  playIcon();
  setTimeout(() => { if (run === mine) { stop(); show(at + P.trLen + 0.1); } }, 1300 + P.trLen * 1000);
  playing.then(playIcon, () => {});
}
function setAllTransitions(pick) {
  if (P.clips.length < 2) return say("Transitions sit between clips. Cut the pauses or split the video first.");
  change(() => { P.clips = P.clips.map((c, i) => ({ ...c, tr: i ? pick(i) : "" })); });
  if (pick(1)) preview(clipStart(P.clips, 1));
}

// ---------- chat ----------
const messages = []; // { text, mine }: what was said in this chat, without the greeting
let greeting = false;
function addMessage(text, mine = false) {
  if (!greeting) { messages.push({ text, mine }); saveSoon(); }
  const b = el("p", mine ? "bubble mine" : "bubble", text);
  $("talk").append(b);
  b.scrollIntoView({ block: "nearest" });
}
new ResizeObserver(() => { $("talk").scrollTop = $("talk").scrollHeight; }).observe($("talk")); // the newest stays in view
function greet() {
  if (messages.length) return;
  greeting = true;
  greetings();
  greeting = false;
}
/** An empty chat stays empty; it only speaks when the AI still has to be connected. */
function greetings() {
  $("talk").replaceChildren();
  if (canAskClaude || !isLocal) return;
  if (chosenAi() === "gemini") {
    addMessage("To let Gemini edit your videos, add your free key once in AI settings.");
    const b = el("button", "btn primary", "Open AI settings");
    b.onclick = () => openPanel("auto", showFolder);
    $("talk").append(b);
    return;
  }
  addMessage("To let Claude edit your videos, connect your Claude account once. You need a Claude plan (Pro or higher). Google Gemini is free, with a daily limit.");
  const b = el("button", "btn primary", "Connect Claude");
  b.onclick = connect;
  const free = el("button", "btn", "Use Gemini for free");
  free.onclick = () => { chooseAi("gemini"); openPanel("auto", showFolder); lookForClaude().catch(console.error); };
  $("talk").append(b, free);
}

// ---------- Claude's edit (see claude.js) ----------
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const made = new Map(); // media id -> { id, plan }: the last edit Claude made for each video
const photoIds = new Map(); // "photo-1" -> its id in pictures; stays when the photo is taken out of the list

const PARTS = { cuts: "Cuts and transitions", beats: "Shots", scenes: "Motion scenes", big_words: "Big words", broll: "Clips over the video", icons: "Icons", sounds: "Sounds" };
/** Is so much new that it's worth a look first? */
function isBig(edits, old) {
  return edits.some(({ m, plan }) => {
    const was = old.get(m.id)?.plan;
    if (!was || was.look.style !== plan.look.style) return true;
    let n = 0;
    for (const k of [...Object.keys(PARTS), "transitions"]) {
      const [a, b] = [was, plan].map((p) => new Set((p[k] || []).map((o) => JSON.stringify(o))));
      n += [...a].filter((o) => !b.has(o)).length + [...b].filter((o) => !a.has(o)).length;
    }
    return n >= 6;
  });
}
const take = () => ({ project: JSON.stringify(P), made: [...made] });
function give({ project, made: list }) {
  stop();
  P = JSON.parse(project);
  selected = null;
  made.clear();
  for (const [k, v] of list) made.set(k, v);
  undoStack = [];
  redoStack = [];
  lastKey = null;
  refresh();
  setScale(fitScale());
}

/**
 * Put edits made by Claude on the timeline (see putEdits) and say in the chat what is there now. aspect: the shape of the video.
 * look: show a preview first when the edit is big. fresh: it takes the place of the edits before it.
 * Gives false when the user didn't want it; then everything is as it was.
 */
/** Another opening of the same video: the strongest line comes first, then everything from its beginning. */
function secondOpening() {
  const [[mediaId, { plan }]] = made, h = plan.hook, from = P.clips.find((c) => c.mediaId === mediaId && h.start < c.e && h.end > c.s), len = h.end - h.start, long = total;
  const later = (o) => (o.sound && o.start < 0.1 && o.end - o.start > long * 0.6 ? { ...o, end: o.end + len } : { ...o, start: o.start + len, end: o.end + len }); // music runs through
  P.graphics = P.graphics.map(later);
  P.edited = P.edited.map(later);
  P.clips = [{ ...from, id: uid(), s: h.start, e: h.end, tr: "", slow: null, push: null, hook: true, near: Math.max(1.06, from?.near || 1) }, ...P.clips.map((c, i) => (i ? c : { ...c, tr: "blur" }))];
}
function firstOpening() {
  const [first, ...rest] = P.clips, len = first.e - first.s, long = total;
  const earlier = (o) => (o.sound && o.start < 0.1 && o.end - o.start > long * 0.6 ? { ...o, end: o.end - len } : { ...o, start: Math.max(0, o.start - len), end: o.end - len });
  P.graphics = P.graphics.map(earlier).filter((o) => o.end - o.start > 0.1);
  P.edited = P.edited.map(earlier).filter((o) => o.end - o.start > 0.1);
  P.clips = rest.map((c, i) => (i ? c : { ...c, tr: "" }));
  total = clipsLength(P.clips);
}
async function applyEdits(edits, { look = false, fresh = false, aspect } = {}) {
  const was = take(), undo = [...undoStack], redo = [...redoStack], old = new Map(made), first = JSON.parse(was.project);
  const back = () => { give(was); undoStack = [...undo]; redoStack = [...redo]; };
  const run = (off) => { if (fresh) made.clear(); return putEdits(edits, { off, aspect }); };
  let tell = await run(new Set());
  if (look && $("autoReview").checked && isBig(edits, fresh ? new Map() : old)) {
    say("");
    const count = (p) => [p.clips.length, p.graphics.filter((g) => !g.sound).length, p.graphics.filter((g) => g.sound).length];
    const facts = () => {
      const [a, b] = [first, P].map((p) => [clock(clipsLength(p.clips)), ...count(p).map(String)]);
      return ["Length", "Pieces", "Graphics and clips", "Sounds"].map((name, i) => [name, a[i], b[i]]);
    };
    let done = take(), shown = true;
    const kept = await review({
      facts: facts(),
      parts: Object.entries(PARTS).filter(([k]) => edits.some(({ plan }) => plan[k]?.length || (k === "cuts" && plan.transitions.length))).map(([key, label]) => ({ key, label })),
      onPlay: () => togglePlay(),
      async onSide(after) {
        stop();
        if (after !== shown) { shown = after; give(after ? done : was); }
        await show(0);
      },
      async onParts(off) {
        back();
        tell = await run(off);
        done = take();
        return facts();
      },
    });
    stop();
    const all = [...undo, was.project].slice(-60);
    if (!kept) {
      back();
      show(0);
      addMessage("I left everything as it was. Tell me what should be different and I'll make it again.");
      return false;
    }
    undoStack = all;
    renderControls();
  }
  tell();
  return true;
}
/** Can this colour be read on black? */
const bright = (c) => /^#[0-9a-f]{6}$/i.test(c || "") && [0.21, 0.72, 0.07].reduce((s, k, i) => s + k * (parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) / 255) ** 2.2, 0) > 0.16;
const filmed = new Map(); // pictures out of the video -> their id in pictures
/**
 * Put edits on the timeline, one after the other. edits: [{ m, id, plan, words }]. One undo takes it all back. off: parts to leave out.
 * When Claude changes an edit it made before, whatever it left the same keeps the changes made by hand.
 * Gives a function that tells the user what is on the timeline.
 */
async function putEdits(edits, { off = new Set(), aspect } = {}) {
  const lost = await fetchRolls(edits);
  const before = JSON.stringify(P), depth = undoStack.length;
  const last = edits.length === 1 && usedMedia().length === 1 && made.get(edits[0].m.id)?.plan;
  const kept = (...keys) => last && keys.every((k) => same(last[k], edits[0].plan[k]));
  const keepWords = kept("fixes", "key", "speakers", "second"), keepClips = kept("cuts", "transitions", "camera", "slow") || (last && off.has("cuts"));
  const hooked = P.clips[0]?.hook;
  if (hooked) firstOpening();
  const { grade: colours, music, set, accent, ...given } = edits[0].plan.look, own = captionOf(edits[0].plan), wasOwn = last && captionOf(last);
  const look = { ...given, maxWords: String(edits[0].plan.look.maxWords || "") };
  const build = (cuts = null) => edits.map(({ m, plan, words: heard, jumps, levels }) => ({ m, heard, levels, ...buildEdit(off.has("cuts") ? { ...plan, cuts: [], transitions: [] } : cuts ? { ...plan, cuts } : plan, heard, m.id, m.duration, keepClips && P.clips, jumps) }));
  let built = build();
  const song = off.has("sounds") ? null : await songFor(built, music, last);
  if (song && edits.length === 1 && !keepClips && !off.has("cuts") && edits[0].plan.cuts?.length) built = build(cutsOnBeat(edits[0].plan.cuts, edits[0].words || [], gridOf(song.name, song.from, song.long)));
  look.style = own?.id || look.style;
  const newStyle = !last || (wasOwn?.id || last.look.style) !== look.style;
  for (const { plan } of edits) for (const s of plan.sounds || []) if (s.made) addMadeSound(s.sound, s.made);
  let offset = 0;
  const items = { beats: [], scenes: [], big: [], broll: [], icons: [], sounds: [] }, leftOut = [];
  for (const e of built) {
    for (const k of Object.keys(items)) items[k].push(...e[k].map((o) => ({ ...o, film: e.m.id, start: o.start + offset, end: o.end + offset, auto: true })));
    offset += clipsLength(e.clips);
  }
  for (const [k, list] of Object.entries({ beats: "beats", scenes: "scenes", big: "big_words", broll: "broll", icons: "icons", sounds: "sounds" })) if (off.has(list)) {
    leftOut.push(...items[k].map((o) => o.from)); // so that it stays away when Claude changes the edit
    items[k] = [];
  }
  const all = Object.values(items).flat(), mine = P.graphics.filter((g) => !g.auto && (!g.from || all.some((o) => o.from === g.from)));
  const wanted = (o) => !P.gone.includes(o.from) && !mine.some((g) => g.from === o.from);
  change(() => {
    P.graphics = mine;
    P.gone = [...P.gone, ...leftOut];
    if (!last) P.focus = 0.5;
    if (aspect) P.aspect = aspect;
    if (!keepClips) setClips(built.flatMap((e) => e.clips));
    for (const e of built) {
      e.m.words = e.heard.map(({ word, start, end }) => ({ word, start, end }));
      if (e.levels) P.levels = { ...P.levels, [e.m.id]: e.levels };
      if (!keepWords) P.words[e.m.id] = e.words;
    }
    if (!keepWords) P.edited = [];
    if (newStyle) Object.assign(P, styleDefaults(look.style), { madeStyle: own?.recipe || null });
    for (const [k, v] of Object.entries(look)) if (newStyle || !same(last.look[k], edits[0].plan.look[k])) P[k] = v;
    if ((!P.grade || P.grade.auto) && (!last || last.look.grade !== colours)) P.grade = GRADES[`colour-${colours}`] ? { ...gradeFrom(`colour-${colours}`), strength: 0.7, auto: true } : null;
    if (!last) { const { font, logo } = brandLook(); if (font) P.font = font; P.logo = logo || ""; }
    P.showCaptions = P.showGraphics = P.showSounds = true;
  });

  // the photo on a paper page is a picture from the video
  for (const g of items.scenes) if (["paper", "product", "card3d"].includes(g.tpl) && !g.photo && media.get(g.film)?.video.videoWidth) {
    const key = `${g.film}:${g.at}:${view.width}x${view.height}:${P.focus}`;
    try {
      if (!filmed.has(key)) {
        const c = await frameAt(g.film, g.at ?? 0, 1000), blob = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.9));
        filmed.set(key, await addPhoto(new File([blob], "from-the-video.jpg", { type: "image/jpeg" }), "plain"));
      }
      g.image = filmed.get(key);
    } catch (err) { console.error(err); }
  }
  // words behind the speaker sit at head height, looked up in the video where Claude gave no height
  let y = P.behindY;
  if (P.behind || [...items.big, ...items.scenes].some((g) => g.behind)) {
    try {
      await needPerson();
      for (const g of [...items.big, ...items.scenes, { start: total / 2, behind: P.behind }].filter((o) => o.behind && o.y == null)) {
        await show(Math.min(g.start + 0.3, total - 0.05));
        const at = locate(P.clips, T), top = headTop(cleanFrame(closeness(at?.clip, T, at?.src), at?.clip.mid));
        if (top !== null) g.y = y = wordHeight(top);
      }
    } catch (err) { console.error(err); }
  }
  // an edit like another video: its colours, and what the plan has no word for
  const { like } = edits.at(-1), likeNew = like && !same(like, last && made.get(edits[0].m.id)?.like);
  let grade = null, gradeNew = likeNew && (!P.grade || P.grade.liked);
  if (gradeNew) {
    try {
      const frames = [], spots = P.clips.length > 11 ? P.clips.filter((_, i) => i % Math.ceil(P.clips.length / 12) === 0).map((c) => [c.mediaId, (c.s + c.e) / 2])
        : P.clips.flatMap((c) => [0.2, 0.5, 0.8].map((k) => [c.mediaId, c.s + (c.e - c.s) * k]));
      for (const [id, src] of spots) frames.push(await frameAt(id, src, 160));
      grade = await likedGrade(like, frames);
    } catch (err) { console.error(err); gradeNew = false; }
  }
  const color = P.highlight;
  change(() => {
    if (gradeNew) P.grade = grade;
    if (likeNew && like.caps != null) P.caps = like.caps;
    if (likeNew && like.glow != null) P.glow = like.glow;
    if (P.behind) P.behindY = y;
    P.graphics = [
      ...P.graphics,
      ...items.big.filter(wanted).map(({ y: at = y, film: _f, ...o }) => makeWord(at, { color: "#ffffff", echo: false, ...o })),
      ...items.broll.filter(wanted).map(({ film: _f, search, clip, stock, picture, photo: _p, ...o }) => ({ id: uid(), text: search || "Your clip", ...(items.beats.length && { way: "words" }), roll: picture || (stock ? `stock-${stock}` : photoIds.get(clip)), ...o })).filter((g) => hasRoll(g.roll))
        .map((g) => ({ ...g, end: Math.min(g.end, g.start + Math.max(1, rollLength(g.roll) - 0.05)) })),
      ...items.icons.filter(wanted).map(({ film: _f, ...o }) => makeCard({ color, ...o })),
      ...items.scenes.filter(wanted).map((o) => (o.tpl === "design" ? designed(o) : o)).filter(Boolean).map(({ photo, film: _f, at: _at, said: _s, ...o }) => makeScene({ ...(o.tpl === "text3d" && FONTS[KITS[set]?.big.font] && { font: KITS[set].big.font }), ...o, ...(photo && { image: photoIds.get(photo) }) })), // the letters of the video's own look
      ...items.beats.filter(wanted).map(({ film: _f, marks, flying, ...o }) => makeScene({ tpl: "shot", room: "real", kit: KITS[set] ? set : "studio", ...((marks?.length || flying) && { layers: [...structuredClone(layersOf({})), ...(flying ? [{ ...markOf("flock", { from: flying.from }, view.width, view.height), icon: flying.icon, way: flying.way }] : []), ...(marks || []).filter((k) => !items.broll.some((r) => r.start <= o.start + k.from && r.end > o.start + k.from)).map((k) => markOf(k.type, { ...k, at: inView(locate(P.clips, o.start + k.from)?.clip.mediaId, k.at), kit: set }, view.width, view.height))] }), accent: [accent, given.highlight].find(bright) || null, ...(brandLook().font && { font: brandLook().font }), ...o })),
      ...items.sounds.filter(wanted).map(({ film: _f, ...o }) => makeSound({ ...o, end: Math.min(total, o.start + Math.max(0.2, SOUNDS[o.sound].len)) })),
      ...(music && !off.has("sounds") && !song?.mine && !P.gone.includes("music") && !P.graphics.some((g) => g.sound && g.end - g.start > 15) ? [makeSound({ start: 0, end: total, duck: true, auto: true, from: "music", ...(song ? { sound: song.name, song: { from: song.from, mood: music }, vol: 0.5 } : { sound: plainLoop(music), vol: 0.12 }) })] : []),
    ].sort((a, b) => a.start - b.start);
    if (song) P.graphics = P.graphics.map((g) => (g === song.mine || g.id === song.mine?.id ? { ...g, end: total } : g));
    if (song) landOnBeats(gridOf(song.name, song.from, total));
  });
  await loadLooks();
  await findDepth();
  await findSubjects();
  undoStack.length = Math.min(depth, undoStack.length);
  undoStack.push(before);
  for (const { m, id, plan, like } of edits) made.set(m.id, { id, plan, like });
  setScale(fitScale());
  show(0);

  const found = [], count = (n, one) => { if (n) found.push(`${n} ${n === 1 ? one : `${one}s`}`); };
  count(captions.length, "caption");
  count(P.clips.filter((c) => c.tr).length, "transition");
  count(items.beats.length, "shot");
  count(items.scenes.length, "motion scene");
  count(items.big.length, "big word");
  count(P.graphics.filter((g) => g.roll).length, "clip");
  count(items.icons.length, "icon");
  count(items.sounds.length, "sound");
  return () => {
    if (lost) addMessage(lost);
    const notes = edits.flatMap(({ team }) => (team?.length ? [team.map((a) => `${a.who}: ${a.note}`).join("\n")] : []));
    if (edits.some((e) => e.reply)) return notes.forEach((t) => addMessage(t)); // the answer comes after the looks
    addMessage(edits.map((e) => e.plan.about).join("\n\n"));
    notes.forEach((t) => addMessage(t));
    if (likeNew) addMessage([`Like the video you chose: ${like.same}`, like.different && `Not the same: ${like.different}`, grade && "Its colours are matched too. Colour has a strength for them."].filter(Boolean).join("\n\n"));
    if (found.length) addMessage(`On the timeline now: ${found.join(", ")}. Press play. Tap anything to change it${canAskClaude ? ", or tell me what to change" : ""}.`);
  };
}
/** Open the free clips of these edits. Says which ones are missing. */
async function fetchRolls(edits) {
  let bad = 0;
  for (const { plan } of edits) for (const { stock, picture } of plan.broll || []) if (stock || picture) {
    try { if (stock) await addStock(stock); else if (!hasRoll(picture)) await addRoll(picture, await sitePhoto(picture)); } catch (err) { console.error(err); bad++; }
  }
  return bad ? `${bad} free clip${bad > 1 ? "s" : ""} or photo${bad > 1 ? "s" : ""} could not be opened, so ${bad > 1 ? "they are" : "it is"} not in the video.` : "";
}

const teamOn = () => $("autoTeam").checked && chosenAi() === "claude";
/** What Claude gets to know about a video for a new edit. */
const forClaude = (m, more = {}) => ({
  model: $("model").value, language: $("language").value, wish: asked.filter(Boolean).join("\n"), ai: chosenAi(), team: teamOn(), agentsOff: prefs.agentsOff, photos, speech: $("autoSpeech").checked, liked: liked.id(), skill: skills.id(), chat: hasProject ? chatId : "", clips: $("autoClips").checked, shape: P.aspect, ready: readyLooks(), brand: brandForClaude(),
  words: P.words[m.id]?.map(({ word, start, end }) => ({ word, start, end })), ...more,
});
/** Run one request with the live screen. ask(status, events) gives the id of the edit, or several. */
async function watchClaude(m, status, ask) {
  const live = liveScreen({ file: m.file, photoOf: (name) => pictures.get(photoIds.get(name)), onStop: stopClaude });
  try {
    const id = await ask((text, value) => { status(text, value); live.status(text); }, live.events);
    await live.finish();
    return id;
  } finally { live.close(); }
}
const sayStop = (text, value = null) => say(text, { value, canStop: true });

/** Is the agent that checks the finished edit switched on? */
const reviewerOn = () => !prefs.agentsOff.includes("Reviewer");
/** Before a new edit of the team is done, the motion agent looks at its shots and the reviewer at the whole. Gives the id to go on with. */
async function reviewed(m, id, aspect, status, events) {
  if (!prefs.agentsOff.includes("Motion")) id = await lookedAt(m, id, aspect, status, events, true);
  return reviewerOn() ? lookedAt(m, id, aspect, status, events, false) : id;
}
/** Put the edit on the timeline for a moment, take pictures of it, and let an agent put it right. own: the motion agent. */
async function lookedAt(m, id, aspect, status, events, own) {
  const edit = await getEdit(id);
  if (!edit.review || (own && !edit.plan.beats?.length)) return id;
  let sheets;
  const was = take(), undo = [...undoStack], redo = [...redoStack];
  while (cleaning) await cleaning;
  posing = true;
  try {
    status(own ? "Motion: taking pictures of its shots" : "Reviewer: taking pictures of the finished edit");
    made.clear();
    P.graphics = [];
    P.gone = [];
    await putEdits([{ m, id, ...edit }], { aspect });
    if (needsPerson()) await loadPerson(withCuts()).catch(() => {});
    await rested();
    sheets = await sheetsOf(own ? shotsOf(P, edit.plan.beats) : momentsOf(P, captions, edit.jumps || []), view, async (t) => { await show(Math.min(t, total - 0.05)); await rested(); }, (t) => locate(P.clips, t)?.src ?? 0);
  } catch (err) { // the edit is good without it
    console.error(err);
  } finally {
    posing = false;
    give(was);
    undoStack = undo;
    redoStack = redo;
  }
  return sheets?.length ? reviewEdit(id, sheets, status, events, own) : id;
}
/** The picture that was asked for last is on the canvas. */
const rested = async () => { while (showing) await new Promise((r) => setTimeout(r, 10)); };

/** Let Claude edit every video on the timeline, or change the edits it made. fresh: make them anew. aspect: the shape they get. */
async function claudeEdit(wish = "", { fresh = false, aspect } = {}) {
  if (!canAskClaude) { openTab("auto"); return; }
  if (!layered()) $("likedBox").open = $("skillsBox").open = false; // the room is for the chat
  const list = usedMedia(), again = !fresh && wish && list.every((m) => made.has(m.id));
  await fromProject(!again);
  for (const p of photos) photoIds.set(p.name, p.id);
  if (!again && wish && !asked.includes(wish)) asked.push(wish);
  stopClaude(false);
  const status = sayStop, edits = [];
  for (const m of list) {
    const id = await watchClaude(m, status, (both, events) => (again
      ? changeEdit(made.get(m.id).id, { wish, ai: chosenAi(), team: teamOn(), agentsOff: prefs.agentsOff, skill: skills.id(), ready: readyLooks(), talk: messages.slice(-11, -1).map(({ text, mine }) => ({ text: text.slice(0, 1500), mine })) }, both, events)
      : editWithClaude(m.file, forClaude(m, aspect && { shape: aspect }), both, events).then((made) => reviewed(m, made, aspect, both, events))));
    edits.push({ m, id, ...(await getEdit(id)) });
  }
  if (edits.every((e) => e.same)) for (const { m, id, plan, like } of edits) made.set(m.id, { id, plan, like });
  else if (!(await applyEdits(edits, { look: true, fresh: !again, aspect }))) return;
  for (const e of edits) {
    for (const o of e.looks || []) await useLook(o, e.m, status);
    if (e.reply) addMessage(e.reply);
    if (e.skill && e.skill !== lastSkill && skills.id() === "auto") addMessage(`I followed the skill "${e.skill}". To use another one, name it here or choose it under Skills.`);
    lastSkill = e.skill;
    skills.used(e.skill);
  }
}
let lastSkill = ""; // so that the chat names it only when it is a new one

/** A template: a new edit from a request that is ready. What stands in the message box goes with it. */
function useJob(name) {
  if (busy) return;
  const job = JOBS[name], more = $("wish").value.trim(), wish = [job.wish, more && `The user adds: ${more}`].filter(Boolean).join("\n");
  $("wish").value = "";
  sizeWish();
  asked.length = 0;
  asked.push(wish);
  addMessage(more ? `${job.name}: ${more}` : job.name, true);
  if (P.clips.length) return task(() => claudeEdit(wish, { fresh: true, aspect: job.aspect }));
  waiting = { fresh: true, aspect: job.aspect };
  addMessage("Got it. Now add the video.");
  $("file").click();
}
let waiting = null; // how to edit the video that was asked for with a template
/** The ready requests, for the Composition menu. */
function jobItems() {
  if (!canAskClaude) return [];
  const none = !P.clips.length, one = shorts.isOpen(); // a template is for the whole video, not for one Short
  const inChat = (run) => () => { openPanel("chat", showFolder); run(); };
  return [
    { label: `Edit with ${aiName()}` },
    { label: "The Way It Thinks Is Best", off: none || busy || one, run: inChat(() => task(() => claudeEdit())) },
    ...Object.entries(JOBS).map(([k, job]) => ({ label: job.name, off: busy || one, run: inChat(() => useJob(k)) })),
    { label: "Many Shorts\u2026", off: none || busy, run: inChat(shorts.ask) },
    null,
  ];
}

// ---------- a long video into Shorts (see shorts.js) ----------
const shorts = shortsPanel({
  task, take, give,
  busy: () => busy || exporting,
  say: (text) => addMessage(text),
  async make(count, most) {
    const m = P.clips.length ? media.get((selected?.type === "clip" ? getSelected() : P.clips[0]).mediaId) : null;
    if (!m) throw new Error("Add the long video first.");
    for (const p of photos) photoIds.set(p.name, p.id);
    stopClaude(false);
    const wish = $("wish").value.trim();
    $("wish").value = "";
    sizeWish();
    addMessage(`Make ${count} Shorts, up to ${most} seconds each${wish ? `: ${wish}` : ""}`, true);
    const ids = await watchClaude(m, sayStop, (both, events) => editWithClaude(m.file, forClaude(m, { wish, team: false, shape: "9:16", shorts: count, most }), both, events));
    const edits = [];
    for (const id of ids) {
      const { words: heard, ...edit } = await getEdit(id);
      m.words = heard;
      edits.push({ ...edit, id });
    }
    return { m, edits };
  },
  /** Open a Short for the first time: an edit of its own, from the whole video. */
  async put(mediaId, edit) {
    const m = media.get(mediaId), { grade } = P;
    give({ project: JSON.stringify({ ...P, clips: [{ id: uid(), mediaId, s: 0, e: m.duration }], graphics: [], edited: [], gone: [], words: {}, grade }), made: [] });
    await putEdits([{ m, ...edit, words: m.words }], { aspect: "9:16" });
    undoStack = [];
    renderControls();
  },
  film: (title) => film(title),
  show: (films) => (films.length ? showFilms(films) : $("exportDialog").close()),
});

/** The looks Claude may choose by name in the chat: { kind: { id: label } }. */
function readyLooks() {
  const names = (o) => Object.fromEntries(offered(o).filter(([k]) => !gone.has(k)).map(([k, v]) => [k, v.label || v]));
  return { caption: names(STYLES), text: names(MOVES), scene: Object.fromEntries(offered(TEMPLATES).filter(([, o]) => !o.hidden).filter(([, t]) => t.recipe).map(([k, t]) => [k, t.label])), transition: names(TRANSITIONS), grade: names(GRADES) };
}
/** Put a look on the video that Claude chose, or first let it write a new one. */
async function useLook(o, m, status) {
  let id = o.use;
  if (o.make) {
    const prompt = `${promptFor(o.kind)}\n\nThere is no picture this time. This is what the user wants, in words: ${o.make}`;
    let answer = await askForLook(prompt, chosenAi(), status), got = readRecipe(answer, o.kind);
    if (!got.recipe) {
      answer = await askForLook(`${prompt}\n\nYour last answer was:\n${answer}\n\nIt can't be used: ${got.problems.slice(0, 12).join("; ")}. Answer with the whole corrected JSON.`, chosenAi(), status);
      got = readRecipe(answer, o.kind);
    }
    if (!got.recipe) return addMessage(`The new ${KINDS[o.kind].toLowerCase()} look didn't work out, so it is not in the video. Describe it in another way and I'll try again.`);
    id = saveRecipe(got.recipe).id;
    renderLooks();
    addMessage(`New look: ${got.recipe.name}. You can use it again from Effects & Presets.`);
  }
  const at = (t) => { // seconds in the original video -> on the timeline
    let from = 0;
    for (const c of P.clips) {
      if (c.mediaId === m.id && t < c.e) return from + Math.max(0, t - c.s);
      from += c.e - c.s;
    }
    return from;
  };
  const start = Math.min(at(o.start || 0), Math.max(0, total - 0.5)), end = Math.min(total, Math.max(start + 0.5, at(o.end || 0))), text = String(o.text || "").slice(0, 200);
  change(() => {
    if (o.kind === "caption") Object.assign(P, styleDefaults(id), { showCaptions: true });
    else if (o.kind === "grade") P.grade = gradeFrom(id);
    else if (o.kind === "transition") P.clips = P.clips.map((c, i) => ({ ...c, tr: i ? id : "" }));
    else {
      P.showGraphics = true;
      if (o.kind === "scene") {
        const g = makeScene({ tpl: id, start, end });
        if (text && g.texts?.length) g.texts = [text, ...g.texts.slice(1)];
        P.graphics.push(g);
      } else P.graphics.push({ id: uid(), move: id, by: null, speed: 1, out: false, text: text || "Your text", font: "inter", color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#ffffff", size: 1, x: o.x ?? 0.5, y: o.y ?? 0.3, behind: false, start, end });
    }
  });
}

// ---------- the chat is kept, with its edit (see chats.js) ----------
function everything() {
  if (!messages.length && !media.size) return null;
  const files = new Map([...media.values()].flatMap((m) => [[m.id, m.file], ...(m.cleanFile ? [[`${m.id}-clean`, m.cleanFile]] : [])])), used = new Set(P.graphics.map((g) => g.image));
  for (const [id, f] of photoFiles) files.set(id, f);
  for (const p of photos) used.add(p.id);
  const kept = shorts.keep(), text = kept ? JSON.stringify(kept) : ""; // a Short that isn't open uses files too
  for (const id of photoFiles.keys()) if (text.includes(`"${id}"`) || text.includes(`\\"${id}\\"`)) used.add(id);
  const rolls = [...photos.filter((p) => hasRoll(p.id)).map((p) => p.id), ...P.graphics.filter((g) => g.roll).map((g) => g.roll)].filter((id) => hasRoll(id) && !id.startsWith("stock-"));
  for (const id of photoIds.values()) if (hasRoll(id) && text.includes(id)) rolls.push(id);
  for (const id of rolls) files.set(id, rollFile(id));
  for (const id of [...files.keys()]) if (photoFiles.has(id) && !used.has(id)) files.delete(id);
  const sounds = [...soundFiles].filter(([k]) => P.graphics.some((g) => g.sound === k));
  for (const [k, f] of sounds) files.set(k, f);
  const title = messages.find((o) => o.mine)?.text || [...media.values()][0]?.name || "Chat";
  return { files, lost: lostFiles, chat: {
    title: title.slice(0, 80), messages, project: P, asked, edits: [...[...made.values()].map((e) => e.id), ...shorts.ids()], shorts: kept, rolls: [...new Set(rolls)].map((id) => ({ id, name: rollFile(id).name, type: rollFile(id).type })), made: [...made],
    media: [...media.values()].map((m) => ({ id: m.id, name: m.name, type: m.file.type, words: m.words, clean: !!m.cleanFile })),
    pictures: [...photoFiles].filter(([id]) => files.has(id)).map(([id, f]) => ({ id, name: f.name, type: f.type, how: photoWays.get(id) || "cut" })),
    photos: photos.map(({ name, id }) => ({ name, id })), photoIds: [...photoIds], liked: liked.id(), skill: skills.id(), sounds: sounds.map(([id, f]) => ({ id, name: f.name, type: f.type })),
  } };
}
const lostFiles = []; // of this chat; they stay on the computer, in case they open next time
let opened = false;
async function openKept() {
  say("Opening the chat", { value: null });
  const c = await openChat(), file = async (o) => { hasFile(o.id); return new File([await openFile(o.id)], o.name, { type: o.type }); };
  skipIds(JSON.stringify(c));
  for (const { text, mine } of c.messages) addMessage(text, mine);
  if (!c.messages.length) $("talk").replaceChildren();
  const lost = [];
  for (const o of c.media) {
    try {
      const m = await loadMedia(await file(o), $("sources"), () => { queueStrips(); renderMedia(); });
      Object.assign(m, { id: o.id, words: o.words });
      if (o.clean) try { m.cleanFile = await openFile(`${o.id}-clean`); hasFile(`${o.id}-clean`); } catch (err) { console.warn(err.message); } // it can be made again
      media.set(m.id, m);
    } catch (err) { console.error(err); lost.push(o.name); lostFiles.push(o.id); }
  }
  for (const o of c.pictures) {
    try {
      const f = await file(o);
      pictures.set(o.id, o.how === "plain" ? await createImageBitmap(f) : await preparePhoto(f, o.how === "whole"));
      photoFiles.set(o.id, f);
      photoWays.set(o.id, o.how);
    } catch (err) { console.error(err); lost.push(o.name); lostFiles.push(o.id); }
  }
  for (const o of c.sounds) try { await addSoundFile(await file(o), o.id); } catch (err) { console.error(err); lost.push(o.name); lostFiles.push(o.id); }
  for (const o of c.rolls || []) try { await addRoll(o.id, await file(o)); } catch (err) { console.error(err); lost.push(o.name); lostFiles.push(o.id); }
  const stocks = new Set(JSON.stringify([c.project, c.shorts]).match(/stock-(?:pixabay-)?\d+/g));
  for (const id of stocks) try { await addStock(id.slice(6)); } catch (err) { console.error(err); lost.push("a free clip"); }
  for (const o of c.photos) if (pictures.has(o.id) || hasRoll(o.id)) {
    const preview = hasRoll(o.id) ? await rollPicture(o.id) : await previewOf(pictures.get(o.id));
    photos.push({ ...o, preview, url: URL.createObjectURL(preview) });
    photoCount = Math.max(photoCount, +o.name.split("-")[1]);
  }
  showPhotos();
  for (const [k, v] of c.photoIds) photoIds.set(k, v);
  for (const [k, v] of c.made) made.set(k, v);
  asked.push(...c.asked);
  if (c.liked) await liked.restore(c.liked);
  if (c.skill !== undefined) skills.choose(c.skill);
  shorts.bring(c.shorts);
  Object.assign(P, c.project);
  for (const k of ["clips"]) P[k] = P[k].filter((o) => media.has(o.mediaId)); // a video that didn't arrive
  keepMade();
  if (!STYLES[P.style]) Object.assign(P, styleDefaults("clean")); // a look that was deleted since
  refresh();
  setScale(fitScale());
  renderMedia();
  renderSounds();
  show(0);
  opened = true;
  return lost.length ? `Could not be opened: ${lost.join(", ")}` : "";
}
function startChats() {
  hasProject = true;
  renderMedia();
  $("chatBar").hidden = false;
  $("newChat").onclick = () => { if (!busy) goTo(""); };
  $("chatsBtn").onclick = () => {
    const box = $("chats");
    box.hidden = !box.hidden;
    if (!box.hidden) listChats(box.firstElementChild).catch((err) => say(err.message, { bad: true }));
  };
  $("chatSettings").onclick = () => openPanel("auto", showFolder);
  $("micBtn").onclick = async () => {
    if (isRecording()) return stopRecording();
    if (busy) return say("Wait until this is done, then speak.");
    try {
      const { done } = await recordVoice();
      $("micBtn").classList.add("on");
      $("wish").placeholder = "Listening. Tap the microphone again when you are done";
      const sound = await done;
      $("micBtn").classList.remove("on");
      await task(async () => {
        stopClaude(false);
        const text = await hearVoice(sound, (t, value = null) => say(t, { value, canStop: true }));
        if (!text) return "I didn't hear any words. Try again, closer to the microphone.";
        $("wish").value = `${$("wish").value} ${text}`.trim();
        sizeWish();
        $("wish").focus();
        return "Check the text, then send it.";
      });
    } catch (err) { say(err.message, { bad: true }); }
  };
}

$("stopBtn").onclick = () => { stopClaude(); $("stopBtn").hidden = true; };

/** The edit from zero, in the manner of the video in the "liked" box. */
const editLike = () => {
  if (P.clips.length) return claudeEdit("", { fresh: true });
  addMessage("I know how that video is edited now. Now add your own video.");
};
const skills = skillsBox($("skillsBox"), { changed: saveSoon });
const liked = likedBox($("likedBox"), { chat: chatId, task, say, begin: () => stopClaude(false), edit: editLike, ready: () => P.clips.length > 0 });
/** Do what was written. A link to a video in it means: edit mine like that one. */
async function todo(text) {
  const [link, rest] = linkIn(text);
  if (!link) return claudeEdit(text);
  if (shorts.isOpen()) return addMessage("Go back to the whole video first. Then I can edit it like another one.");
  try { await liked.use(link); } catch (err) {
    if (err.name === "Stopped") throw err;
    console.error(err);
    return addMessage(err.message);
  }
  if (P.clips.length) return claudeEdit(rest, { fresh: true });
  if (rest) asked.push(rest);
  return editLike();
}
let canAskClaude = false;
const asked = []; // what was typed before there was a video
function send() {
  const text = $("wish").value.trim();
  if (!text) return;
  $("wish").value = "";
  sizeWish();
  order(text);
}
const next = []; // what was asked while something else was running
/** Something to do for Claude. Without a video it waits for one. */
function order(text) {
  if (text) addMessage(text, true);
  if (busy) {
    next.push(text);
    return addMessage("Got it. I'll do that right after this.");
  }
  if (P.clips.length || (canAskClaude && linkIn(text)[0])) return task(() => todo(text));
  asked.push(text);
  addMessage("Got it. Now add the video.");
}
/** After a task: go on with what was asked meanwhile, or put it back in the box when the task was stopped or failed. */
function goOn(failed) {
  const text = next.splice(0).filter(Boolean).join("\n");
  if (!text) return;
  if (!failed && P.clips.length) return task(() => todo(text));
  $("wish").value = text;
  sizeWish();
}
function sizeWish() {
  $("wish").style.height = "auto";
  $("wish").style.height = `${Math.min(140, $("wish").scrollHeight)}px`;
}

function showKey(there) {
  $("clipKeyState").textContent = there ? "Your Pexels key is saved on this computer." : "Without a key Claude uses only your own clips.";
  $("clipKeySave").textContent = there ? "Take the key away" : "Save the key";
  $("clipKey").hidden = there;
}
$("clipKeySave").onclick = () => task(async () => {
  const key = $("clipKey").hidden ? "" : $("clipKey").value.trim();
  if (!key && !$("clipKey").hidden) return "Paste your key from Pexels first.";
  say("Trying the key", { value: null });
  const there = await saveStockKey(key);
  $("clipKey").value = "";
  showKey(there);
  return there ? "The key works. Claude can use free clips now." : "The key is gone from this computer.";
});
// ---------- photos from the web (see photosites.js) ----------
function showSites(sites) {
  $("siteForm").hidden = !sites.length;
  $("siteLogin").hidden = !!sites.length;
  if (sites.length) sitesLine($("siteState"), sites);
  else {
    $("siteState").textContent = signedInAs() ? "There are no keys for the photo sites in your library yet." : "Sign in as the owner once on this computer, then you can search here and Claude can use photos too.";
    $("sitePhotos").replaceChildren();
  }
}
$("siteLogin").onclick = () => task(async () => {
  if (!signedInAs() && !(await askLogin())) return "";
  say("Opening the photo sites", { value: null });
  const sites = await openSites();
  showSites(sites);
  return sites.length ? "You can search for photos now." : "There are no keys for the photo sites in your library yet.";
});
$("siteForm").onsubmit = (e) => {
  e.preventDefault();
  const words = $("siteWords").value.trim();
  if (words) task(async () => {
    say("Looking for photos", { value: null });
    const { photos: found, trouble } = await searchPhotos(words, view.height > view.width);
    drawPhotos($("sitePhotos"), found, (o) => task(async () => {
      if (!P.clips.length) return "Add a video first.";
      say("Getting the photo", { value: null });
      if (!hasRoll(o.id)) await addRoll(o.id, await sitePhoto(o.id));
      const start = Math.min(T, Math.max(0, total - 1)), id = uid();
      change(() => { P.graphics.push({ id, text: words, roll: o.id, by: o.by, byPage: o.byPage, page: o.page, start, end: Math.min(total, start + 3) }); P.showGraphics = true; });
      return "The photo is on the timeline for 3 seconds. Drag its edges to change that.";
    }));
    return [found.length ? `${found.length} photo${found.length > 1 ? "s" : ""} found. Tap one to put it over the video.` : "No photo found. Try other words, in English.", trouble].filter(Boolean).join(" ");
  });
};
async function lookForClaude() {
  const connected = await hello(), claude = chosenAi() === "claude";
  canClean = !!connected.noise;
  $("songForm").hidden = false; // only the desktop version can ask the site
  matchSound();
  canAskClaude = !!connected[chosenAi()]; // or Gemini, when that is chosen (see ai.js)
  showKey(connected.stock);
  showSites(connected.sites || []);
  if (signedInAs() && !connected.sites?.length) openSites().then(showSites, (err) => { console.warn(err.message); $("siteState").textContent = err.message; });
  drawAiChoice($("aiChoice"), connected, () => lookForClaude().catch(console.error));
  $("teamRow").hidden = $("teamHint").hidden = $("agentList").hidden = !claude;
  $("autoPrivacy").textContent = `Still pictures from the video and the words said in it go to ${claude ? "Claude, through your own Claude account, and count towards your plan" : "Google, with your own Gemini key"}. The video file stays on this computer. The language and quality of the speech AI are set in Captions.`;
  $("autoLocal").hidden = !canAskClaude;
  $("autoWeb").hidden = canAskClaude || !claude;
  greet();
  renderControls();
}
// ---------- edits from other AI programs, such as Antigravity (see ai.js) ----------
let given = null; // the video that such a program looks at
async function giveVideo() {
  if (busy) throw new Error("The editor is busy with something else. Try again in a minute.");
  const list = usedMedia();
  if (!list.length) throw new Error("No video is open in the AI Video Editor. Ask the user to add one there.");
  if (list.length > 1) throw new Error("There are several videos on the timeline. Ask the user to leave only the one to edit.");
  const [m] = list;
  given = m;
  addMessage(`Another AI program is looking at ${m.file.name}. Its edit will appear on the timeline.`);
  return { file: m.file, params: { name: m.file.name, model: $("model").value, language: $("language").value, speech: $("autoSpeech").checked ? "1" : "0", words: await sendWords(P.words[m.id]) } };
}
async function takeEdit(id) {
  while (busy) await new Promise((r) => setTimeout(r, 500));
  await task(async () => {
    const m = given, list = usedMedia();
    if (!m || list.length !== 1 || list[0] !== m) throw new Error("An edit from another AI program arrived, but its video isn't the only one on the timeline any more, so it was left out.");
    await applyEdits([{ m, id, ...(await getEdit(id)) }]);
  });
}

const connect = () => task(async () => {
  stopClaude(false);
  await connectClaude((text) => say(text, { value: null, canStop: true }));
  await lookForClaude();
  return "Claude is connected.";
});

async function startLocal() {
  const id = new URLSearchParams(location.search).get("edit");
  $("promo").hidden = true;
  $("autoSetup").hidden = true;
  const sizes = { auto: "Automatic (480 MB download, once)", tiny: "Fast (150 MB)", base: "Better (480 MB)", small: "Good, slow (1.5 GB)", large: "Best for Hindi, slow (1.6 GB)" };
  for (const o of $("model").options) o.textContent = sizes[o.value]; // Claude's edit listens with larger ones than the browser
  $("connectBtn").hidden = false;
  $("connectBtn").onclick = connect;
  $("autoWhy").textContent = "Connect your Claude account once. Claude can then edit the videos you add, and answer in the chat. If Claude Code is missing on this computer, it is installed first.";
  await lookForClaude();
  serveOthers({ give: giveVideo, take: takeEdit });
  if (!id) {
    startChats();
    await skills.load().catch(console.error);
    if (isOldChat) await task(openKept);
    if (!isOldChat || opened) keepWith(() => (busy && !media.size ? null : everything())); // never over a chat that didn't open
    return;
  }
  $("talk").replaceChildren();
  await task(async () => {
    say("Opening Claude's edit", { value: null });
    const { edit, file } = await openEdit(id);
    await applyEdits([{ m: await addVideo(file), id, ...edit }]);
  });
}

// ---------- library ----------
async function addFiles(files) {
  const videos = [...files].filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name));
  if (!videos.length) return;
  const fresh = !P.clips.length;
  if (fresh && canAskClaude) openPanel("chat", showFolder);
  await task(async () => {
    for (const f of videos) await addVideo(f);
    const how = waiting || {};
    waiting = null;
    return fresh && canAskClaude && ($("autoStart").checked || asked.length || liked.id()) ? claudeEdit("", how) : "";
  });
}
async function addVideo(file) {
  say(`Opening ${file.name}`, { value: null });
  const m = await loadMedia(file, $("sources"), () => { queueStrips(); renderMedia(); });
  media.set(m.id, m);
  const first = !P.clips.length;
  change(() => setClips([...P.clips, { id: uid(), mediaId: m.id, s: 0, e: m.duration }]));
  if (first) { // undo should not go back to an empty project
    undoStack = [];
    renderControls();
  }
  setScale(fitScale());
  renderMedia();
  return m;
}
function renderMedia() {
  $("media").replaceChildren(...[...media.values()].map((m) => {
    const b = el("button"), thumb = el("span", "thumb");
    if (m.poster) thumb.append(m.poster);
    b.append(thumb, el("span", "name", m.name), el("span", "type", "Video"), el("span", "size", `${(m.file.size / 1e6).toFixed(1)} MB`), el("small", "", clock(m.duration)));
    b.dataset.shape = `${m.video.videoWidth} x ${m.video.videoHeight}`;
    b.title = "Add to the end of the timeline";
    b.onclick = () => { if (!busy) change(() => setClips([...P.clips, { id: uid(), mediaId: m.id, s: 0, e: m.duration }])); };
    return b;
  }));
  $("projectBtn").hidden = !hasProject || !media.size;
  $("libraryHint").textContent = media.size && hasProject
    ? "Tap a video to add it to the end of the timeline again. The project folder has Raw, Ref, B-Roll and Export: clips and photos you put into B-Roll come in here by themselves, and a video or pictures in Ref show Claude the style for a new edit."
    : media.size
    ? "Tap a video to add it to the end of the timeline again."
    : "Videos you add show up here. They stay on this device.";
}

// ---------- export ----------
function pickMime() {
  const c = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

async function record() {
  const ac = audio(), out = connectSound.out;
  const dest = ac.createMediaStreamDestination();
  out.disconnect();
  out.connect(dest);
  const picture = view.captureStream(30);
  const mime = pickMime();
  const rec = new MediaRecorder(new MediaStream([...picture.getVideoTracks(), ...dest.stream.getAudioTracks()]), {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: view.width * view.height > 1.5e6 ? 12e6 : 6e6,
    audioBitsPerSecond: 192000,
  });
  const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = once(rec, "stop");
  const bar = setInterval(() => { $("exportBar").value = T / total; }, 200);
  try {
    const finished = await playFrom(0, {
      hold: true,
      onJump: () => rec.pause(),
      onRoll: () => (rec.state === "inactive" ? rec.start(1000) : rec.resume()),
    });
    if (rec.state !== "inactive") { rec.stop(); await stopped; }
    return finished ? new Blob(parts, { type: (rec.mimeType || mime || "video/webm").split(";")[0] }) : null;
  } finally {
    clearInterval(bar);
    out.disconnect();
    out.connect(ac.destination);
    picture.getTracks().forEach((t) => t.stop());
  }
}

let resultUrls = [];
async function exportVideo() {
  const blob = await film("Making your video");
  if (blob) showResult(blob);
  else if ($("exportDialog").open) $("exportDialog").close();
}
/** Record what is on the timeline. Gives null if it was cancelled or went wrong. */
async function film(title) {
  if (!P.clips.length || busy || exporting) return null;
  stop();
  selected = null;
  const sound = connectSound(); // must start during the tap
  exporting = true;
  $("exportWork").hidden = false;
  $("exportDone").hidden = true;
  $("exportTitle").textContent = title;
  $("exportBar").value = 0;
  if (!$("exportDialog").open) $("exportDialog").showModal();
  let blob = null;
  try {
    sizeView();
    if (cleaning) $("exportTitle").textContent = "Taking the noise out first";
    exporting = false; // the clean sound may only go in while nothing records
    while (cleaning) await cleaning;
    exporting = $("exportDialog").open;
    $("exportTitle").textContent = title;
    await sound;
    if (needsPerson()) await loadPerson(withCuts());
    await loadLooks();
    exporting = $("exportDialog").open;
    if (exporting) blob = await filmExactly();
    const played = blob === undefined; // the older way
    if (played) blob = null;
    if (played && exporting && withCuts()) {
      $("exportTitle").textContent = "Cutting you out of the picture";
      await cutAhead();
      $("exportTitle").textContent = title;
    }
    exporting = $("exportDialog").open;
    if (played && exporting) blob = await record();
  } catch (err) {
    console.error(err);
    say(`Export stopped: ${err.message || err}`, { bad: true });
  }
  if (run) { run.video?.pause(); run = null; }
  exporting = false;
  refresh();
  show(0);
  return blob;
}
function cancelExport() {
  if (!exporting) return;
  exporting = false;
  if (run) { run.video?.pause(); run = null; }
}

/** A download for the export window. */
function link(data, name, label, main) {
  const a = el("a", main ? "btn primary" : "btn", label);
  a.href = URL.createObjectURL(data);
  a.download = name;
  resultUrls.push(a.href);
  return a;
}
const extOf = (blob) => (blob.type.includes("mp4") ? "mp4" : "webm");
function newResult() {
  resultUrls.forEach((u) => URL.revokeObjectURL(u));
  resultUrls = [];
}
function showResult(blob) {
  newResult();
  const base = media.get(P.clips[0].mediaId).name.replace(/\.[^.]+$/, "");
  const ext = extOf(blob);
  const links = [link(blob, `${base}_edited.${ext}`, `Download video (${(blob.size / 1e6).toFixed(1)} MB)`, true)];
  if (words.length) links.push(link(new Blob([buildSrt(words)], { type: "text/plain" }), `${base}_edited.srt`, "Captions file (.srt)"));
  for (const m of usedMedia()) {
    if (!P.words[m.id]?.length) continue;
    const data = { language: $("language").value || "auto", duration: m.duration, words: P.words[m.id] };
    links.push(link(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `${m.name.replace(/\.[^.]+$/, "")}.transcript.json`, "Transcript (.json)"));
  }
  showLinks(links, "Your video is ready", ext);
  const songs = [...new Set(P.graphics.filter((g) => isSong(g) && !g.off).map((g) => g.sound))], proof = songs.length && new Blob([licenceText(songs)], { type: "text/plain" });
  if (proof) $("downloads").append(link(proof, `${base}_music-licence.txt`, "Licence of the music (.txt)"));
  toProject([{ blob, name: `${base}_edited.${ext}` }, ...(proof ? [{ blob: proof, name: `${base}_music-licence.txt` }] : [])]);
}
/** Several finished Shorts: [{ title, blob }]. */
function showFilms(films) {
  newResult();
  const name = (t) => t.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "short", files = films.map(({ title, blob }, i) => ({ blob, name: `${i + 1}-${name(title)}.${extOf(blob)}` }));
  showLinks(films.map(({ title, blob }, i) => link(blob, files[i].name, `Download ${i + 1}: ${title} (${(blob.size / 1e6).toFixed(1)} MB)`, true)), `${films.length} Short${films.length > 1 ? "s are" : " is"} ready`, extOf(films[0].blob));
  toProject(files);
}
function showLinks(links, title, ext) {
  $("downloads").replaceChildren(...links);
  $("result").src = resultUrls[0];
  $("exportTitle").textContent = title;
  $("resultNote").textContent = ext === "mp4" ? "" : "Your browser saved WebM. For MP4, use the latest Chrome or Safari.";
  $("exportWork").hidden = true;
  $("exportDone").hidden = false;
}

// ---------- looks made from pasted code (see recipe.js) ----------
const script = { kind: "caption", id: null, recipe: null };
function openScript(kind, id = null, code = "") {
  Object.assign(script, { kind, id, recipe: null });
  $("code").value = id ? JSON.stringify(mine.get(id) || shared.get(id), null, 1) : code;
  $("copyPrompt").textContent = "Copy the prompt";
  $("shareNote").textContent = "The library shows your looks in every browser.";
  $("shareNote").classList.remove("bad");
  readScript();
  if (!$("scriptDialog").open) { stop(); $("scriptDialog").showModal(); playScript(); }
}
function readScript() {
  const answer = $("code").value.trim();
  const { recipe, problems } = answer ? readRecipe(answer, script.kind) : { recipe: null, problems: [] };
  script.recipe = recipe;
  if (recipe) {
    script.kind = recipe.kind;
    loadFonts("Aa₹", recipeFonts(recipe));
  }
  for (const b of $("scriptKinds").children) b.classList.toggle("on", b.dataset.kind === script.kind);
  $("scriptTip").textContent = {
    caption: "Send it to Claude, ChatGPT or another AI with a picture of the captions you like.",
    scene: "Send it to Claude, ChatGPT or another AI with a picture of the graphic you like.",
    grade: "Send it to Claude, ChatGPT or another AI with a picture whose colours you like. Add a screenshot of your own video as the second picture and it fits better.",
    text: "Send it to Claude, ChatGPT or another AI with a few screenshots of the text animation in order, or say in a line how it moves.",
    transition: "Send it to Claude, ChatGPT or another AI with 3 or 4 screenshots of the transition in order, or say in a line how it moves.",
  }[script.kind];
  $("problems").replaceChildren(...problems.slice(0, 6).map((p) => el("li", "", p)));
  $("problemBox").hidden = !problems.length;
  $("problemTitle").textContent = recipe ? "It works, but this was left out:" : "This can't be used yet:";
  $("scriptSave").disabled = !recipe;
  const inLibrary = shared.has(script.id);
  $("scriptSave").textContent = script.id ? "Save the changes" : "Save and use";
  $("scriptSave").hidden = inLibrary;
  $("scriptShare").disabled = !recipe || sharing;
  $("scriptShare").textContent = inLibrary ? "Save the changes in the library" : "Save to library";
  $("tryView").hidden = !recipe;
  const saved = [...mine].filter(([, r]) => r.kind === script.kind);
  $("savedTitle").hidden = !saved.length;
  $("saved").replaceChildren(...saved.map(([id, r]) => {
    const row = el("div", "saved"), name = el("span", "", r.name);
    row.append(name, button("To library", () => share(r, id)), button("Edit", () => openScript(r.kind, id)), button("Delete", () => {
      gone.set(id, r);
      dropRecipe(id);
      if (script.id === id) script.id = null;
      renderLooks();
      renderControls();
      readScript();
    }));
    return row;
  }));
  const inShared = signedInAs() ? offered(Object.fromEntries(shared)).filter(([, r]) => r.kind === script.kind) : [];
  $("sharedTitle").hidden = !inShared.length;
  $("shared").replaceChildren(...inShared.map(([id, r]) => {
    const row = el("div", "saved");
    row.append(el("span", "", r.name), button("Edit", () => openScript(r.kind, id)), button("Delete", () => changeLibrary(async () => {
      await unshareRecipe(id);
      if (script.id === id) script.id = null;
      return `${r.name} is out of the library.`;
    })));
    return row;
  }));
  for (const b of document.querySelectorAll("#saved button, #shared button")) b.disabled = sharing;
  $("loginRow").hidden = !signedInAs();
  $("loginName").textContent = `Signed in as ${signedInAs()}.`;
}
let sharing = false;
/** Do something with the library, after signing in if needed. fn returns what to say when it is done. */
async function changeLibrary(fn) {
  if (sharing) return;
  sharing = true;
  readScript();
  const note = (text, bad = false) => { $("shareNote").textContent = text; $("shareNote").classList.toggle("bad", bad); };
  try {
    for (;;) {
      if (!signedInAs() && !(await askLogin())) { note("Not saved in the library: you are not signed in."); break; }
      note("Talking to the library…");
      try { note(await fn()); break; } catch (err) { if (!err.signIn) throw err; } // the login ran out: ask again
    }
  } catch (err) { note(err.message, true); }
  sharing = false;
  renderLooks();
  renderControls();
  readScript();
}
/** id: where it is now, in this browser or in the library; empty for a new look. */
const share = (recipe, id) => changeLibrary(async () => {
  const from = mine.has(id), now = await shareRecipe(recipe, shared.get(id)?.kind === recipe.kind ? id : undefined);
  if (from) { gone.set(id, mine.get(id)); dropRecipe(id); } // it moved; a video that uses it keeps it
  if (script.id === id) script.id = now;
  return `${recipe.name} is in the library. You will see it in every browser.`;
});
/** Resolves to true once signed in, or false if the person closes the window. */
function askLogin() {
  const d = $("loginDialog");
  $("loginError").textContent = "";
  d.showModal();
  return new Promise((done) => {
    d.onclose = () => { $("loginPassword").value = ""; done(!!signedInAs()); };
  });
}
$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  $("loginError").textContent = "";
  $("loginBtn").disabled = true;
  try {
    await signIn($("loginEmail").value.trim(), $("loginPassword").value);
    $("loginDialog").close();
  } catch (err) { $("loginError").textContent = err.message; }
  $("loginBtn").disabled = false;
};
$("loginCancel").onclick = () => $("loginDialog").close();
$("signOut").onclick = () => { signOut(); readScript(); if (isLocal) closeSites().then(() => showSites([]), console.error); };
$("scriptShare").onclick = () => share(script.recipe, script.id);
/** The look in motion, over and over, while the window is open. */
function playScript() {
  const c = $("tryView"), g = c.getContext("2d"), W = c.width, H = c.height, from = performance.now();
  const a = scenery(true, W, H), b = scenery(false, W, H);
  const step = () => {
    if (!$("scriptDialog").open) return;
    requestAnimationFrame(step);
    const r = script.recipe, t = (performance.now() - from) / 1000;
    if (r) drawTry(g, r, t, W, H, a, b);
  };
  step();
}
$("code").oninput = readScript;
$("copyPrompt").onclick = async () => {
  await navigator.clipboard.writeText(promptFor(script.kind)).then(() => { $("copyPrompt").textContent = "Copied"; }, () => {
    $("code").value = promptFor(script.kind); // no clipboard allowed: show it, to copy by hand
    $("code").select();
  });
};
$("copyProblems").onclick = () => navigator.clipboard.writeText(`Please correct the JSON. The editor says:\n${[...$("problems").children].map((l) => `- ${l.textContent}`).join("\n")}`).catch(() => {});
$("scriptSave").onclick = () => {
  const { recipe, id: old } = script;
  const { id, kept } = saveRecipe(recipe, old || undefined);
  renderLooks();
  $("scriptDialog").close();
  openTab({ caption: "captions", scene: "motion", transition: "pauses", text: "text", grade: "color" }[recipe.kind]);
  if (recipe.kind === "caption") useStyle(id);
  else if (recipe.kind === "grade") { if (P.clips.length && !busy) colour.use(id); }
  else if (recipe.kind === "scene" && !old) addScene(id);
  else if (recipe.kind === "text" && !old) addTitle(id);
  else if (recipe.kind === "transition" && !old && P.clips.length > 1 && !busy) setAllTransitions(() => id);
  else refresh();
  if (!kept) say("It works now, but this browser doesn't let the page save it. Keep the code to paste it again.", { bad: true });
};
$("scriptClose").onclick = () => $("scriptDialog").close();
for (const [kind, label] of Object.entries(KINDS)) {
  const b = el("button", "", label);
  b.dataset.kind = kind;
  b.onclick = () => openScript(kind);
  $("scriptKinds").append(b);
}
const gone = new Map(); // looks taken off the shelf that this video may still use
/** One picture of a video, small and without a grade. */
async function frameAt(id, src, size) {
  const { video, duration } = media.get(id), c = document.createElement("canvas"), k = size / Math.max(view.width, view.height), [cx, cy, cw, ch] = cropRect(video.videoWidth, video.videoHeight, view.width, view.height, P.focus);
  c.width = Math.round(view.width * k);
  c.height = Math.round(view.height * k);
  await seek(video, Math.max(0, Math.min(src, duration - 0.03)));
  c.getContext("2d", { willReadFrequently: true }).drawImage(video, cx, cy, cw, ch, 0, 0, c.width, c.height);
  return c;
}
const colour = colourPanel($("colour"), {
  P: () => P, change, input, choice, button, field, say, task, repaint, picture, view, drag, offered, gone,
  busy: () => busy, exporting: () => exporting, free: () => { busy = false; }, // a task hands over to a change that can be undone
  clip: () => locate(P.clips, T)?.clip,
  moment: () => { const at = locate(P.clips, T); return at && { mediaId: at.clip.mediaId, src: at.src, zoom: closeness(at.clip, T, at.src), mid: at.clip.mid }; },
  plain: () => { const at = locate(P.clips, T); return cleanFrame(closeness(at?.clip, T, at?.src), at?.clip.mid); },
  time: () => ({ t: T, total, text: `${clock(T)} / ${clock(total)}` }),
  seek: (t) => { stop(); show(t); },
  toClip: (id) => { stop(); show(clipStart(P.clips, P.clips.findIndex((c) => c.id === id)) + 0.01).then(() => colour.render(true)); },
  /** A small picture from the middle of a clip. */
  thumb: (c) => { const m = media.get(c.mediaId); return m.thumbs[Math.min(m.thumbs.length - 1, Math.floor((c.s + c.e) / 2 / m.thumbEvery))]; },
  leave: () => { closeColour(); openTab("library"); },
  mask: personFor, person: () => { if (!personReady()) startPerson(); },
  frameAt,
  back: () => show(T),
  saveLook: (code) => openScript("grade", null, code),
});
document.querySelectorAll("[data-script]").forEach((b) => { b.onclick = () => openScript(b.dataset.script); });

// ---------- controls ----------
/** Inputs that simply show and change one project setting. */
const BOUND = [
  ["aspect", "aspect"], ["maxWords", "maxWords"], ["highlight", "highlight"], ["textColor", "textColor"], ["font", "font"], ["caps", "caps"],
  ["glow", "glow"], ["capSize", "capSize"], ["capX", "capX"], ["capY", "capY"], ["zoomAmount", "zoom"], ["trLen", "trLen"], ["trColor", "trColor"], ["trSound", "trSound"],
];
/** On a computer the Colour page lies over the panels; its class on the page is all there is to it. */
function closeColour() {
  document.documentElement.classList.remove("colour-page");
  placePanels();
}
function openTab(tab) {
  if (tab !== "color") closeColour();
  document.body.dataset.tab = tab;
  for (const b of $("rail").children) b.classList.toggle("on", b.dataset.tab === tab);
  if (tab === "color") colour.enter(); else openPanel(tab === "auto" && isLocal ? "chat" : tab, showFolder);
}
function renderControls() {
  const none = !P.clips.length;
  document.querySelectorAll("[data-task]").forEach((b) => { b.disabled = none || busy; });
  for (const id of ["exportBtn", "splitBtn", "playBtn", "prevBtn", "nextBtn"]) $(id).disabled = none || busy;
  $("undoBtn").disabled = busy || !undoStack.length;
  $("redoBtn").disabled = busy || !redoStack.length;
  $("deleteBtn").disabled = $("copyBtn").disabled = busy || !selected;
  $("stage").dataset.name = none ? "(none)" : media.get(P.clips[0].mediaId).name.replace(/\.[^.]+$/, "");
  $("frameBtn").disabled = none || busy;
  $("pasteBtn").disabled = none || busy || !copied;
  document.body.classList.toggle("home", none);
  $("empty").hidden = !none && canAskClaude;
  $("ask").hidden = !canAskClaude;
  $("quick").hidden = none || canAskClaude;
  $("skillsBox").hidden = !canAskClaude;
  $("likedBox").hidden = !canAskClaude || shorts.isOpen();
  const one = made.size === 1 && !shorts.isOpen() && !none && [...made.values()][0];
  $("goodBtn").hidden = $("badBtn").hidden = !one || judged.has(one.id);
  $("hookBtn").hidden = !one?.plan?.hook;
  $("hookBtn").textContent = P.clips[0]?.hook ? "Back to the first opening" : "Try the second opening";
  $("againBtn").hidden = !made.size || shorts.isOpen(); // that would put the whole video in place of the Short
  for (const b of $("shorts").children) b.disabled = busy;
  $("wish").placeholder = `Tell ${aiName()} what ${made.size && !none ? "to change" : "you want"}`;
  $("facts").hidden = none;
  const facts = [[clock(total), "long"], [P.clips.length, P.clips.length === 1 ? "clip" : "clips"], [captions.length, captions.length === 1 ? "caption" : "captions"], [P.graphics.filter((g) => !g.sound).length, P.graphics.filter((g) => !g.sound).length === 1 ? "graphic" : "graphics"]];
  $("facts").replaceChildren(...facts.map(([n, name]) => { const f = el("span", "", ` ${name}`); f.prepend(el("b", "", n)); return f; }));
  for (const [id, key] of BOUND) $(id)[$(id).type === "checkbox" ? "checked" : "value"] = P[key];
  [...$("styles").children].forEach((b) => b.classList.toggle("on", b.dataset.style === P.style));
  colour.render();
  $("behind").checked = P.behind;
  $("behind").disabled = none || busy;
  $("behindRow").hidden = !canGoBehind();
  $("capY").disabled = stackBehind();
  $("captionBtn").textContent = words.length ? "Make captions again" : "Make captions";
  if (words.length) $("speech").append($("captionBtn")); else $("captionTop").append($("captionBtn")); // on top until there are captions
  for (const [id, on, icon] of [["showCaptions", P.showCaptions, "eye"], ["showGraphics", P.showGraphics, "eye"], ["showSounds", P.showSounds, "sound"], ["soundBtn", P.sound, "sound"]]) {
    $(id).classList.toggle("off", !on);
    $(id).setAttribute("aria-pressed", on);
    $(id).querySelector("use").setAttribute("href", `#i-${on ? icon : { eye: "eye-off", sound: "mute" }[icon]}`);
  }
}

function useStyle(name) {
  change(() => Object.assign(P, styleDefaults(name)));
  if (STYLES[name].recipe?.behind && !P.behind && P.clips.length) $("behind").click();
}
/** The pickers of caption styles, transitions and templates; drawn again when the person adds or removes a look. */
function renderLooks() {
  $("styles").replaceChildren();
  $("transitions").replaceChildren();
  $("templates").replaceChildren();
  $("moves").replaceChildren(...offered(MOVES).filter(([k]) => !gone.has(k)).map(([k, m]) => {
    const b = el("button"), c = el("canvas");
    c.width = c.height = 260;
    b.dataset.move = k;
    b.append(c, el("span", "", m.label));
    b.onclick = () => addTitle(k);
    b.onpointerenter = (e) => { if (e.pointerType === "mouse") playTemplate(b, drawMoveCard); };
    return b;
  }));
  for (const [name, st] of offered(STYLES)) {
    if (gone.has(name)) continue;
    const b = el("button", name), label = el("span", "", st.upper || st.keyUpper ? st.label.toUpperCase() : st.label);
    b.dataset.style = name;
    b.style.setProperty("--key", isLight(st.highlight) || !st.recipe ? st.highlight : "#ffffff");
    b.append(label);
    if (st.recipe) { b.style.font = `${FONTS[st.font].weight} 15px ${FONTS[st.font].css}, Poppins, sans-serif`; b.title = st.label; }
    b.onclick = () => useStyle(name);
    $("styles").append(b);
  }
  for (const [k, label] of [["", "None"], ...offered(TRANSITIONS)]) {
    if (gone.has(k)) continue;
    const b = el("button", "", label);
    b.onclick = () => { if (!busy) setAllTransitions(() => k); };
    $("transitions").append(b);
  }
  colour.renderLooks();
  $("groups").replaceChildren();
  const groups = ["All", ...new Set(offered(TEMPLATES).filter(([, o]) => !o.hidden).filter(([k]) => !gone.has(k)).map(([, t]) => t.group))];
  for (const name of groups) {
    const b = el("button", name === "All" ? "on" : "", name);
    b.onclick = () => {
      for (const o of $("groups").children) o.classList.toggle("on", o === b);
      if (name === "3D" && !ready3d()) load3d().then(() => { if (no3d()) say("3D doesn't work on this computer's graphics card.", { bad: true }); [...$("templates").children].filter((o) => TEMPLATES[o.dataset.tpl].real).forEach((o) => drawTemplate(o)); });
      for (const o of $("templates").children) o.hidden = name !== "All" && TEMPLATES[o.dataset.tpl].group !== name;
    };
    $("groups").append(b);
  }
  for (const [k, tpl] of offered(TEMPLATES).filter(([, o]) => !o.hidden)) {
    if (gone.has(k)) continue;
    const b = el("button"), c = el("canvas");
    c.width = c.height = 260;
    b.dataset.tpl = k;
    b.dataset.group = tpl.group;
    b.append(c, el("span", "", tpl.label));
    b.onclick = () => addScene(k);
    b.onpointerenter = (e) => { if (e.pointerType === "mouse") playTemplate(b); };
    $("templates").append(b);
  }
  const added = [...mine.values(), ...shared.values()].flatMap(recipeFonts);
  loadFonts("Aa₹", ["inter", "montserrat", ...added]).then(() => { [...$("templates").children].forEach((b) => drawTemplate(b)); [...$("moves").children].forEach((b) => drawMoveCard(b)); });
}
renderLooks();
loadLibrary().then(() => {
  if (!P.clips.length && !undoStack.length) Object.assign(P, styleDefaults(P.style)); // nothing chosen yet: begin with the library's settings
  renderLooks();
  renderControls();
}).catch((err) => console.warn(err));
renderSounds();
loadSounds();
renderSongs();
for (const [k, f] of Object.entries(FONTS)) $("font").append(new Option(f.label, k));
$("mixBtn").onclick = () => setAllTransitions((i) => Object.keys(TRANSITIONS)[(i * 3) % 7]);
for (const name of ["star", "heart", "flame", "banknote", "clock", "phone", "circle-check", "circle-x", "lightbulb", "rocket", "trending-up", "camera"]) {
  const b = el("button");
  b.title = name.replaceAll("-", " ");
  b.setAttribute("aria-label", `Add ${b.title}`);
  b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name].map((d) => `<path d="${d}"/>`).join("")}</svg>`;
  b.onclick = () => { if (P.clips.length && !busy) addCard(name); };
  $("cards").append(b);
}

for (const b of $("rail").children) b.onclick = () => openTab(b.dataset.tab);
for (const [id, key] of BOUND) $(id).oninput = ({ target: i }) => {
  const v = i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value;
  change(() => { P[key] = v; }, key);
};
for (const [id, key] of [["showCaptions", "showCaptions"], ["showGraphics", "showGraphics"], ["showSounds", "showSounds"], ["soundBtn", "sound"]]) $(id).onclick = () => change(() => { P[key] = !P[key]; });
const sliders = () => {
  $("minSilVal").textContent = `${$("minSilence").value} s`;
  $("padVal").textContent = `${$("padding").value} s`;
};
$("soundFile").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const name = await addSoundFile(f);
    renderSounds();
    addSound(name);
  } catch (err) { console.error(err); say("Couldn't open that sound. Try an MP3, WAV or M4A.", { bad: true }); }
};
$("minSilence").oninput = $("padding").oninput = sliders;

$("file").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
$("captionBtn").onclick = $("quickCaptions").onclick = () => task(makeCaptions);
$("cutBtn").onclick = $("quickCut").onclick = () => task(cutPauses);
const judged = new Set(); // edits that were liked or not
for (const good of [true, false]) $(good ? "goodBtn" : "badBtn").onclick = async () => {
  const { id } = [...made.values()][0];
  try { await judgeEdit(id, good); } catch (err) { return say(err.message, { bad: true }); }
  judged.add(id);
  renderControls();
  addMessage(good ? "Good. I'll remember what this edit looks like and lean towards it, without making the same video twice." : "Noted, I'll stay away from this look in the next edits. Tell me what you didn't like and I'll change it here too.");
};
$("hookBtn").onclick = () => {
  if (busy) return;
  stop();
  change(P.clips[0]?.hook ? firstOpening : secondOpening);
  show(0);
};
$("againBtn").onclick = () => task(() => claudeEdit("", { fresh: true }));
$("composer").onsubmit = (e) => { e.preventDefault(); send(); };
$("wish").oninput = sizeWish;
$("wish").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };
$("wordFillBtn").onclick = $("quickWord").onclick = () => task(() => bigWords(true));
$("wordAddBtn").onclick = () => task(() => bigWords(false));
$("wordColor").oninput = (e) => { if (P.graphics.length) change(() => P.graphics.forEach((g) => { if (isWord(g)) g.color = e.target.value; }), "wordColor"); };
$("wordEcho").onchange = (e) => { if (P.graphics.length) change(() => P.graphics.forEach((g) => { if (isWord(g)) g.echo = e.target.checked; })); };
$("behind").onchange = (e) => {
  if (!e.target.checked) return change(() => { P.behind = false; });
  task(async () => {
    if (P.clips.length) {
      await needPerson();
      const y = await autoHeight();
      change(() => { P.behind = true; P.behindY = y; });
    }
  });
};
for (const [name, color] of [["Lime", "#d4f53c"], ["Yellow", "#f2e30c"], ["Red", "#ff2a2a"], ["Green", "#2fe07a"], ["Light grey", "#d5d7da"]]) {
  const b = el("button");
  b.style.background = color;
  b.title = name;
  b.setAttribute("aria-label", name);
  b.onclick = () => change(() => { P.highlight = color; });
  $("swatches").insertBefore(b, $("highlight"));
}
$("restoreBtn").onclick = () => {
  change(() => setClips(usedMedia().map((m) => ({ id: uid(), mediaId: m.id, s: 0, e: m.duration }))));
  setScale(fitScale());
  say("The full video is back.");
};
/** The spoken words with their times after the cuts, for the After Effects panel. */
$("wordsBtn").onclick = () => {
  if (!words.length) return say("Make captions first, then save the words.");
  const a = document.createElement("a"), data = { words: words.map(({ word, start, end, key }) => ({ word, start: +start.toFixed(3), end: +end.toFixed(3), ...(key && { key }) })) };
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = "words-for-after-effects.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("transcriptFile").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  const m = P.clips.length && media.get((selected?.type === "clip" ? getSelected() : P.clips[0]).mediaId);
  if (!f || !m) return f && say("Add the video first, then its transcript.", { bad: true });
  await task(async () => {
    let data;
    try { data = JSON.parse(await f.text()); } catch { data = {}; }
    const ok = Array.isArray(data.words) && data.words.every((w) => typeof w.word === "string" && w.end >= w.start);
    if (!ok) throw new Error("That file isn't a transcript from this tool.");
    m.words = hinglishWords(data.words.map(({ word, start, end }) => ({ word: word.trim(), start, end })));
    change(() => { P.words[m.id] = structuredClone(m.words); P.edited = []; });
    return `Captions loaded: ${m.words.length} words.`;
  });
};

$("playBtn").onclick = togglePlay;
$("prevBtn").onclick = () => jump(-1);
$("nextBtn").onclick = () => jump(1);
$("splitBtn").onclick = split;
$("deleteBtn").onclick = removeSelected;
$("copyBtn").onclick = copySelected;
$("pasteBtn").onclick = () => paste();
$("undoBtn").onclick = () => timeTravel(undoStack, redoStack);
$("redoBtn").onclick = () => timeTravel(redoStack, undoStack);
$("fitBtn").onclick = () => setScale(fitScale());
$("zoomIn").onclick = () => setScale(scale * 1.5);
$("zoomOut").onclick = () => setScale(scale / 1.5);
$("zoom").oninput = (e) => { const [lo, hi] = zoomRange(); setScale(lo * (hi / lo) ** +e.target.value); };
scroller.addEventListener("wheel", (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  setScale(scale * Math.exp(-e.deltaY / 300));
}, { passive: false });

$("exportBtn").onclick = exportVideo;
$("exportCancel").onclick = cancelExport;
$("exportClose").onclick = () => $("exportDialog").close();
$("exportDialog").addEventListener("cancel", (e) => { if (exporting) { e.preventDefault(); cancelExport(); } });
$("exportDialog").addEventListener("close", () => $("result").pause());

const TOOL_KEYS = { v: "select", h: "hand", z: "zoom", c: "cut", t: "text" };
addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]") || e.target.matches("input:not([type=range],[type=checkbox],[type=color],[type=file]), textarea, select")) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (document.body.classList.contains("reviewing") && ![" ", "arrowleft", "arrowright"].includes(k)) return; // only looking
  const act = mod && k === "z" ? () => (e.shiftKey ? $("redoBtn") : $("undoBtn")).click()
    : mod && k === "y" ? () => $("redoBtn").click()
    : mod && k === "c" && selected && !String(getSelection()) ? copySelected
    : mod && k === "x" && selected ? () => { if (copySelected()) removeSelected(); }
    : mod && k === "v" && copied ? () => paste()
    : mod && e.shiftKey && k === "d" ? split
    : mod && k === "d" && selected ? duplicate
    : mod && e.shiftKey && k === "a" ? () => select(null)
    : mod && k === "a" ? selectAll
    : mod && k === "i" && layered() ? () => $("file").click()
    : mod && k === "m" && layered() ? () => $("exportBtn").click()
    : mod && (e.code === "BracketLeft" || e.code === "BracketRight") ? () => arrange(e.code === "BracketRight" ? 1 : -1, e.shiftKey)
    : mod || e.altKey ? null
    : k === " " ? togglePlay
    : k === "s" ? split
    : layered() && TOOL_KEYS[k] ? () => useTool(TOOL_KEYS[k])
    : layered() && (k === "=" || k === "-") ? () => setScale(scale * (k === "=" ? 1.5 : 1 / 1.5))
    : KEYFRAMES && layered() && k === "u" ? revealKeys
    : KEYFRAMES && k === "f9" ? easeKeys
    : k === "delete" || k === "backspace" ? () => (hotKeys.length ? removeKeys() : removeSelected())
    : k === "arrowleft" && e.target.type !== "range" ? () => { stop(); show(T - 1 / 30); }
    : k === "arrowright" && e.target.type !== "range" ? () => { stop(); show(T + 1 / 30); }
    : k === "escape" ? () => (comp && !selected && !hotKeys.length ? openComp(null) : select(null))
    : null;
  if (act) { e.preventDefault(); act(); }
});
addEventListener("keyup", (e) => { // Space plays; don't let it also press the focused button
  if (e.key === " " && e.target.matches("button")) e.preventDefault();
});
for (const type of ["dragover", "dragleave", "drop"]) addEventListener(type, (e) => {
  e.preventDefault();
  document.body.classList.toggle("dropping", type === "dragover");
  if (type === "drop") addFiles(e.dataTransfer.files);
});
addEventListener("beforeunload", (e) => { if (undoStack.length && !isLocal) e.preventDefault(); }); // the app keeps it with the chat

sliders();
renderMedia();
openTab("library");
greet();
refresh();
startLook(() => { showPicked(); colour.showWindow(); });
startPanels();
useTool("select");
for (const b of document.querySelectorAll("#toolbox [data-tool]")) b.onclick = () => useTool(b.dataset.tool);
startNavigator(scroller, () => scale, (s, left) => { scale = Math.min(MAX_SCALE, Math.max(Math.min(fitScale(), 40), s)); renderTimeline(); scroller.scrollLeft = left * scale; });

for (const b of document.querySelectorAll("[data-align]")) b.onclick = () => {
  const [k, v] = b.dataset.align.split(" "), list = picks().filter((r) => r.type === "graphic").map((r) => r.id);
  if (!P.clips.length || busy) return;
  if (!list.length) return change(() => { P[k === "x" ? "capX" : stackBehind() ? "behindY" : "capY"] = +v; });
  change(() => { for (const g of P.graphics) if (list.includes(g.id) && typeof g[k] === "number") setNow(g, { [k]: +v, auto: false }, nowIn(g)); });
};

// ---------- the menus ----------
const some = () => !!selected && !busy, video = () => P.clips.length > 0 && !busy, off = (ok) => !ok;
/** What can be done with the selected layers; also the menu of the right mouse button. */
function layerItems() {
  if (comp) return [{ label: "Hide Layer", on: !!getSelected()?.item?.off, off: !getSelected()?.item, run: () => change(() => { const it = ownerOf(`in:${selected.id}`, true); it.o.off = !it.o.off; it.g.auto = false; }) }, { label: "Delete", key: "Del", off: !getSelected()?.item, run: removeSelected }, null, { label: "Close Motion Graphic", run: () => openComp(null) }];
  const list = picks().filter((r) => r.type === "graphic").map(resolve), seen = list.filter((g) => !g.sound), hidden = list.length > 0 && list.every((g) => g.off);
  return [
    ...(list.length === 1 && list[0].tpl && list[0].tpl !== "shot" ? [{ label: "Open Motion Graphic", key: "Double-click", run: () => openComp(list[0].id) }] : []),
    { label: "Cut", key: "Ctrl+X", off: off(some()), run: () => { if (copySelected()) removeSelected(); } },
    { label: "Copy", key: "Ctrl+C", off: off(some()), run: copySelected },
    { label: "Paste", key: "Ctrl+V", off: !copied || off(video()), run: () => paste() },
    { label: "Duplicate", key: "Ctrl+D", off: off(some()), run: duplicate },
    { label: "Split Layer", key: "Ctrl+Shift+D", off: off(video()), run: split },
    { label: "Delete", key: "Del", off: off(some()), run: removeSelected },
    null,
    { label: "Bring Layer to Front", key: "Ctrl+Shift+]", off: !seen.length, run: () => arrange(1, true) },
    { label: "Bring Layer Forward", key: "Ctrl+]", off: !seen.length, run: () => arrange(1) },
    { label: "Send Layer Backward", key: "Ctrl+[", off: !seen.length, run: () => arrange(-1) },
    { label: "Send Layer to Back", key: "Ctrl+Shift+[", off: !seen.length, run: () => arrange(-1, true) },
    null,
    { label: "Hide Layer", on: hidden, off: !list.length, run: () => change(() => list.forEach((g) => { g.off = !hidden; })) },
    { label: "Behind the Person", on: seen.length > 0 && seen.every((g) => g.behind), off: !seen.some((g) => !g.roll), run: () => { const to = !seen.every((g) => g.behind); change(() => seen.forEach((g) => { if (!g.roll) g.behind = to; })); } },
  ];
}
async function saveFrame() {
  stop();
  await show(T);
  view.toBlob((blob) => {
    const a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${$("stage").dataset.name} ${timecode(T).replaceAll(":", "-")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
}
$("frameBtn").onclick = saveFrame;
startMenus({
  redraw: renderTimeline, jobItems, keyItems, layerItems, selectAll, saveFrame, openTab, addTitle: () => addTitle("rise"), selectNone: () => select(null), video, busy: () => busy,
  zoom: (by) => setScale(scale * by), fit: () => setScale(fitScale()), zoomComp, say,
  useBrand: () => {
    const { font, highlight, logo } = brandLook(true);
    if (!video()) return;
    change(() => {
      Object.assign(P, { ...(highlight && { highlight }), ...(font && { font }), logo: logo || "" });
      for (const g of P.graphics) if (g.tpl === "shot") Object.assign(g, { ...(highlight && { accent: highlight }), ...(font && { font }) });
    });
  },
  shape: (v) => { if (v === undefined) return P.aspect; change(() => { P.aspect = v; }); },
  hasProject: () => hasProject && media.size > 0, newProject: () => (isLocal ? goTo("") : location.reload()), chats: () => { openPanel("chat"); $("chatsBtn").click(); }, showProject, hasChats: () => hasProject,
});
if (isLocal) startLocal().catch((err) => say(err.message, { bad: true }));

$("pluginBtn").onclick = () => { stop(); $("pluginDialog").showModal(); };
$("pluginClose").onclick = () => $("pluginDialog").close();
