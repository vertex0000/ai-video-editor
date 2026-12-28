// Hindi letters to Hinglish: Hindi the way people type it ("aaj hum baat karenge"), one word in, one word out.
// The same rules are in src/ai_video_editor/hinglish.py; change both together. The word list is shared.
import list from "./hinglish-words.js?v=24";

const HINDI = /[\u0900-\u097f]/;
const zip = (keys, values) => new Map([...keys].map((k, i) => [k, values.split(" ")[i]]));
const CONSONANTS = zip("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ",
  "k kh g gh n ch chh j jh n t th d dh n t th d dh n p f b bh m y r l v sh sh s h l");
const DOTTED = { "क": "q", "ज": "z" };
// capitals: long vowels, spelled by their place in the word. @: the "a" that is not written in Hindi
const VOWELS = zip("अआइईउऊऋएऐओऔऑऍऎऒ", "a A i I u U ri e ai o au o e e o");
const SIGNS = zip("ािीुूृेैोौॉॅॆॊ", "A i I u U ri e ai o au o e e o");
const LETTERS = {
  "ए": "A", "बी": "B", "सी": "C", "डी": "D", "ई": "E", "एफ": "F", "जी": "G", "एच": "H", "आई": "I", "आइ": "I", "जे": "J",
  "के": "K", "एल": "L", "एम": "M", "एन": "N", "ओ": "O", "पी": "P", "क्यू": "Q", "आर": "R", "एस": "S", "टी": "T", "यू": "U",
  "वी": "V", "डब्ल्यू": "W", "एक्स": "X", "वाई": "Y", "जेड": "Z",
};
const NAMES = `(?:${Object.keys(LETTERS).sort((a, b) => b.length - a.length).join("|")})(?![\\u093e-\\u094d])`;
const SPELLED = new RegExp(`^(?:${NAMES}){3,}$`);

const known = new Map();
for (const line of list.trim().split("\n")) {
  const [roman, ...spellings] = line.split(" ");
  for (const hindi of spellings) known.set(hindi, roman);
}

/** Spells a word that is not in the list by its letters. */
function sounds(word) {
  word = word.replaceAll("ज्ञ", "ग्य");
  const parts = []; // consonant, vowel, nasal
  [...word].forEach((ch, i) => {
    const part = parts[parts.length - 1];
    if (CONSONANTS.has(ch)) parts.push([(word[i + 1] === "\u093c" && DOTTED[ch]) || CONSONANTS.get(ch), "@", ""]);
    else if (VOWELS.has(ch)) parts.push(["", VOWELS.get(ch), ""]);
    else if (!part) return;
    else if (SIGNS.has(ch)) part[1] = SIGNS.get(ch);
    else if (ch === "्") part[1] = "";
    else if (ch === "ं" || ch === "ँ") part[2] = "n";
    else if (ch === "ः") part[2] = "h";
  });
  const n = parts.length, end = parts[n - 1], silent = (p) => p[1] === "@" && !p[2];
  // the unwritten "a" is silent at the end of a word, and in the middle between two sounded syllables
  if (n > 1 && silent(end)) {
    const before = parts[n - 2];
    const heard = !before[1] && (["y", "v"].includes(end[0]) || (end[0] === "r" && ["t", "k", "d", "sh", "g", "p"].includes(before[0])));
    end[1] = heard || (end[0] === "y" && before[1] === "I") ? "a" : "";
  }
  for (let i = n - 2; i > 0; i--) {
    const p = parts[i], before = parts[i - 1], after = parts[i + 1];
    if (silent(p) && p[0] && before[1] && after[0] && after[1] && !(after[0] === "r" && word.endsWith("ण"))) {
      p[1] = "";
      if (p[0] === "h" && before[1] === "@") before[1] = "e"; // pehle, kehte
    }
  }
  const short = parts.filter((p) => p[1]).length === 1;
  return parts.map(([sound, vowel, nasal], i) => {
    const last = i === n - 1, before = parts[i - 1] || ["", "", ""], after = parts[i + 1];
    const closing = i === n - 2 && !end[1]; // the last syllable, and one consonant ends it
    const written = vowel;
    if (vowel === "@") vowel = "a";
    else if (vowel === "A") vowel = (!i && !sound && !last) || (short && (closing || nasal)) ? "aa" : "a";
    else if (vowel === "I") vowel = closing ? "ee" : "i";
    else if (vowel === "U") vowel = closing ? "oo" : "u";
    if (!sound && written === "e" && ["i", "I", "A", "@"].includes(before[1])) sound = "y"; // gaye, liye
    else if (sound === "chh" && i) sound = "ch"; // kuch
    else if (sound === "v" && i && !before[1] && ["d", "s", "sh"].includes(before[0])) sound = "w"; // vishwas
    else if (sound === "ch" && !vowel && !last && ["ch", "chh"].includes(after[0])) sound = "c"; // sacchi
    if (nasal === "n" && !last && /^[pbm]/.test(after[0])) nasal = "m";
    return sound + vowel + nasal;
  }).join("");
}

function spell(hindi) {
  if (known.has(hindi)) return known.get(hindi);
  if (SPELLED.test(hindi)) return hindi.replace(new RegExp(NAMES, "g"), (x) => LETTERS[x]);
  for (const [ending, roman] of [["ों", "on"], ["्स", "s"], ["वाला", "wala"], ["वाले", "wale"], ["वाली", "wali"]]) {
    const stem = hindi.endsWith(ending) && hindi.slice(0, -ending.length);
    if (!stem) continue;
    if (known.has(stem)) return known.get(stem) + roman;
    if (roman[0] === "w") return sounds(stem) + roman;
  }
  return sounds(hindi);
}

/** Words in Hindi letters become Hinglish; everything else stays as it is. */
export function toHinglish(text) {
  if (!HINDI.test(text)) return text;
  return text.normalize("NFD").replace(/[\u200c\u200d]/g, "")
    .replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966).replace(/[।॥]/g, ".")
    .replace(/[\u0900-\u0963\u0970-\u097f]+/g, spell).normalize("NFC");
}

/** The same words with the same times, written in Hinglish. */
export const hinglishWords = (words) => words.map((w) => ({ ...w, word: toHinglish(w.word) })).filter((w) => w.word);
