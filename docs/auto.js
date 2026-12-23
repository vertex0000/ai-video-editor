// Auto edit: decides where transitions, big words and icon cards go. No DOM, so it can be tested in Node.
import { bare, chunkWords, clipsLength, strongest } from "./core.js?v=7";

/** Spoken words that call for an icon. English, Roman Hinglish and Hindi. */
const ICON_WORDS = {
  banknote: "money cash income salary rupees rupaye paisa paise kamai price profit पैसा पैसे कमाई रुपये",
  clock: "time hour hours minute minutes daily late samay waqt ghante समय वक्त घंटे",
  lightbulb: "idea ideas tip tips trick secret tarika आइडिया तरीका",
  heart: "love heart pyaar pyar dil प्यार दिल",
  smartphone: "phone mobile app apps instagram reel reels फोन मोबाइल",
  mail: "email mail emails inbox ईमेल",
  play: "video videos youtube watch वीडियो",
  "trending-up": "growth grow growing sales sell sells increase badhao badhega viral बिक्री",
  users: "people team customers customer clients client followers audience log logon लोग ग्राहक",
  star: "best quality star favourite favorite sabse बेस्ट",
  flame: "fire hot trend trending discipline motivation",
  check: "done right correct sahi complete सही",
  "triangle-alert": "mistake mistakes wrong warning problem problems galti galat dikkat गलती गलत समस्या",
  "book-open": "book books learn learning study read padhai seekho सीखो किताब पढ़ाई",
  "shopping-cart": "buy order shop shopping kharido product products खरीदो",
  camera: "camera photo photos shoot कैमरा फोटो",
  "message-circle": "comment comments message messages reply whatsapp कमेंट मैसेज",
  "map-pin": "location place address city jagah जगह शहर",
  target: "goal goals target focus lakshya लक्ष्य",
  rocket: "launch start startup shuru शुरू",
  globe: "website internet online world duniya दुनिया",
  brain: "brain mind think thinking dimaag soch दिमाग सोच",
  home: "home house ghar घर",
  briefcase: "business work office job kaam बिजनेस काम",
  coffee: "coffee chai morning subah चाय सुबह",
  dumbbell: "gym workout fitness exercise body जिम",
};
const ICON_OF = new Map(Object.entries(ICON_WORDS).flatMap(([icon, list]) => list.split(" ").map((w) => [w, icon])));
export const iconFor = (word) => ICON_OF.get(bare(word).toLowerCase()) || null;

/** Words per second while speaking. */
export const pace = (words) => (words.length > 1 ? words.length / Math.max(1, words.reduce((n, w) => n + w.end - w.start, 0)) : 0);

/**
 * clips and words are on the timeline. loudness(a, b) gives how loud that stretch is.
 * scenes: ids of clips that begin at a scene change. person: is someone in the picture.
 * Returns { transitions: { clipId: type }, big: [{text,start,end}], cards: [{icon,text,start,end,x}] }.
 */
export function planAuto({ clips, words, loudness, scenes, person, energetic }) {
  const total = clipsLength(clips);

  // Cuts worth marking: a new scene or video first, then long pauses and ends of sentences.
  const joins = [];
  let offset = 0;
  clips.forEach((c, i) => {
    const prev = clips[i - 1], at = offset;
    offset += c.e - c.s;
    if (!prev || c.e - c.s < 0.6) return;
    const jump = prev.mediaId !== c.mediaId, scene = scenes.has(c.id), gap = jump ? 0 : c.s - prev.e;
    const said = words.findLast((w) => w.end <= at + 0.05);
    const ended = said && /[.?!।]["')]*$/.test(said.word.trim());
    const score = (jump || scene ? 4 : 0) + (gap >= 0.6 ? 2 : 0) + (gap > 0.05 && ended ? 1 : 0);
    if (score) joins.push({ id: c.id, at, score, scene: jump || scene });
  });
  const spaced = (list, gap) => { // best first, leaving room around each
    const kept = [];
    for (const o of [...list].sort((a, b) => b.score - a.score)) if (kept.every((k) => Math.abs(k.at - o.at) >= gap)) kept.push(o);
    return kept.sort((a, b) => a.at - b.at);
  };
  const sceneTypes = energetic ? ["whip", "glitch"] : ["fade", "slide"], talkTypes = energetic ? ["zoom", "flash"] : ["zoom", "fade"];
  const transitions = {};
  let s = 0, k = 0;
  for (const j of spaced(joins, energetic ? 2.5 : 5)) transitions[j.id] = j.scene ? sceneTypes[s++ % 2] : talkTypes[k++ % 2];

  // Big words on the loudest phrases, only when there is somebody to put them behind.
  const phrases = chunkWords(words, 7).filter((p) => strongest(p.words) >= 0 && p.end - p.start >= 0.6);
  const big = !person ? [] : spaced(phrases.map((p) => ({ p, at: p.start, score: loudness(p.start, p.end) })), energetic ? 5 : 9)
    .map(({ p }) => ({ text: bare(p.words[strongest(p.words)].word), start: p.start, end: Math.min(p.end, p.start + 2.5) }));

  // Icon cards where a word has a clear picture, clear of the big words.
  const cards = [];
  for (const w of words) {
    const icon = iconFor(w.word), start = Math.max(0, w.start - 0.1), end = Math.min(total, start + 1.8);
    if (!icon || end - start < 0.8 || big.some((b) => start < b.end && end > b.start)) continue;
    if (cards.length && start - cards.at(-1).start < 3) continue;
    const text = bare(w.word);
    cards.push({ icon, text: text[0].toUpperCase() + text.slice(1), start, end, x: cards.length % 2 ? 0.8 : 0.2 });
  }
  return { transitions, big, cards };
}

