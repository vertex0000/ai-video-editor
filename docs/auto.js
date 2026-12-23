// Auto edit: decides where transitions, big words and icon cards go. No DOM, so it can be tested in Node.
import { bare, chunkWords, isStrong, clipsLength, strongest } from "./core.js?v=8";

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

const UNITS = {
  percent: "%", "प्रतिशत": "%", thousand: "K", hazaar: " hazaar", hazar: " hazaar", "हजार": " हजार", lakh: " lakh", lakhs: " lakh", "लाख": " लाख",
  crore: " crore", crores: " crore", "करोड़": " करोड़", million: "M", billion: "B", x: "x", times: "x", guna: "x", "गुना": "x",
};
const MONEY = { rupees: "₹", rupaye: "₹", rupee: "₹", "रुपये": "₹", "रुपए": "₹", dollars: "$", dollar: "$" };
const low = (w) => bare(w.word).toLowerCase();

/** The numbers said in these words, exactly as said: [{ text, value, from, to }] (from..to are word positions). */
export function spokenNumbers(words) {
  const found = [];
  for (let i = 0; i < words.length; i++) {
    const m = words[i].word.match(/([₹$€£]?)(\d[\d,]*(?:\.\d+)?)\s?(%|[xX]|[kKmMbB]\b)?/);
    if (!m) continue;
    let sign = m[1], unit = m[3] || "", to = i;
    if (!unit && words[to + 1] && UNITS[low(words[to + 1])]) unit = UNITS[low(words[++to])];
    if (!sign && words[to + 1] && MONEY[low(words[to + 1])]) sign = MONEY[low(words[++to])];
    found.push({ text: sign + m[2] + unit, value: parseFloat(m[2].replaceAll(",", "")), sign, unit, from: i, to });
    i = to;
  }
  return found;
}
const isYear = (n) => !n.sign && !n.unit && /^(19|20)\d\d$/.test(n.text);

const ASKING = new Set("how why what when where who which can should kya kaise kyun kyu kab kahan kaun क्या कैसे क्यों कब कहाँ कौन".split(" "));

/** What the video is mostly about, from its icon words: picks the colours. */
export function topicOf(words) {
  const group = { banknote: "money", "trending-up": "money", "shopping-cart": "money", briefcase: "money", smartphone: "tech", globe: "tech", brain: "tech", rocket: "tech", play: "social", "message-circle": "social", heart: "life", dumbbell: "life", coffee: "life", home: "life", "book-open": "tech" };
  const n = {};
  for (const w of words) { const k = group[iconFor(w.word)]; if (k) n[k] = (n[k] || 0) + 1; }
  const [name, hits] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [];
  return hits >= 2 ? name : null; // one word is too little to go by
}
export const THEME_OF = { money: "green", tech: "blue", social: "purple", life: "light" };

/** Break a phrase into two or three short lines for big moving text. */
function inLines(list) {
  const text = list.map((w) => w.word), per = Math.ceil(text.length / (text.length > 4 ? 3 : 2)), lines = [];
  for (let i = 0; i < text.length; i += per) lines.push(text.slice(i, i + per).join(" "));
  return lines.join("\n");
}

/** Motion scenes that fit what is said. Every number and every line comes from the speaker's own words. */
export function planScenes({ words, total, loudness, energetic, person }) {
  const phrases = chunkWords(words, 9), options = [];
  phrases.forEach((p) => {
    const list = p.words, long = p.end - p.start, nums = spokenNumbers(list).filter((n) => !isYear(n));
    if (long < 0.9 || p.start < 1.2) return; // the first moments belong to the speaker
    const scene = (tpl, score, more) => options.push({ tpl, score, at: p.start, start: p.start, end: Math.min(total, p.start + Math.min(4, Math.max(1.6, long))), ...more });
    const range = nums.length === 2 && [nums[1].sign, ""].includes(nums[0].sign) && [nums[1].unit, ""].includes(nums[0].unit)
      && ["to", "se", "से"].includes(list.slice(nums[0].to + 1, nums[1].from).map(low).find((w) => ["to", "se", "से"].includes(w)));
    const best = nums.filter((n) => n.sign || n.unit || n.value >= 10).sort((a, b) => !!b.unit + !!b.sign - !!a.unit - !!a.sign || b.value - a.value)[0];
    const icons = [...new Set(list.map((w) => iconFor(w.word)).filter(Boolean))];
    if (range) scene("chart", 9, { text: list.filter((w, i) => i < nums[0].from && isStrong(w.word)).slice(-3).map((w) => bare(w.word)).join(" ") + (nums[1].sign || nums[1].unit ? ` (${(nums[1].sign || nums[1].unit).trim()})` : ""), values: nums.map((n) => n.value).join(", ") });
    else if (best) {
      const after = list.slice(best.to + 1, best.to + 5), before = list.slice(Math.max(0, best.from - 3), best.from);
      scene("stat", 8, { text: best.text, sub: (after.length > 1 || !before.length ? after : before).map((w) => bare(w.word)).join(" ") });
    } else if (/\?["')]*$/.test(list.at(-1).word) || ASKING.has(low(list[0]))) scene("search", 7, { text: list.map((w) => w.word).join(" ") });
    else if (icons.length >= 2) scene("orbit", 6, { text: "", icon: icons[0], icons: [...icons.slice(1), ...Object.keys(ICON_WORDS).filter((k) => !icons.includes(k) && ["star", "check", "users", "globe", "lightbulb"].includes(k))].slice(0, 5) });
    else if (list.length <= 7 && list.length >= 2) scene("kinetic", 2 + 3 * loudness(p.start, p.end), { text: inLines(list) });
  });
  const gap = energetic ? 4 : 7, kept = [];
  let covered = 0;
  for (const o of options.sort((a, b) => b.score - a.score)) {
    if (covered + o.end - o.start > total * 0.4) continue; // the speaker stays on screen most of the time
    if (kept.some((k) => o.start < k.end + gap && o.end > k.start - gap)) continue;
    kept.push(o);
    covered += o.end - o.start;
  }
  kept.sort((a, b) => a.start - b.start);
  let n = 0;
  for (const k of kept) if (k.tpl === "kinetic") k.behind = person && n++ % 2 === 0; // text behind the speaker, every other time
  return kept;
}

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

