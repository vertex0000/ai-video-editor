"""Hindi letters to Hinglish: Hindi the way people type it ("aaj hum baat karenge"), one word in, one word out.

The same rules are in docs/hinglish.js; change both together. The word list is shared: docs/hinglish-words.js.
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

from .plan import WEB

HINDI = re.compile("[\u0900-\u097f]")
CONSONANTS = dict(zip(
    "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ",
    "k kh g gh n ch chh j jh n t th d dh n t th d dh n p f b bh m y r l v sh sh s h l".split(),
))
DOTTED = {"क": "q", "ज": "z"}
# capitals: long vowels, spelled by their place in the word. @: the "a" that is not written in Hindi
VOWELS = dict(zip("अआइईउऊऋएऐओऔऑऍऎऒ", "a A i I u U ri e ai o au o e e o".split()))
SIGNS = dict(zip("ािीुूृेैोौॉॅॆॊ", "A i I u U ri e ai o au o e e o".split()))
LETTERS = {
    "ए": "A", "बी": "B", "सी": "C", "डी": "D", "ई": "E", "एफ": "F", "जी": "G", "एच": "H", "आई": "I", "आइ": "I", "जे": "J",
    "के": "K", "एल": "L", "एम": "M", "एन": "N", "ओ": "O", "पी": "P", "क्यू": "Q", "आर": "R", "एस": "S", "टी": "T", "यू": "U",
    "वी": "V", "डब्ल्यू": "W", "एक्स": "X", "वाई": "Y", "जेड": "Z",
}
NAMES = "(?:%s)(?![\u093e-\u094d])" % "|".join(sorted(LETTERS, key=len, reverse=True))
SPELLED = re.compile("(?:%s){3,}" % NAMES)  # a.i.i. and the like


@lru_cache(maxsize=1)
def _known() -> dict[str, str]:
    lines = (WEB / "hinglish-words.js").read_text(encoding="utf-8").split("`")[1].split("\n")
    return {hindi: roman for roman, *spellings in (line.split(" ") for line in lines if line) for hindi in spellings}


def _sounds(word: str) -> str:
    """Spells a word that is not in the list by its letters."""
    word = word.replace("ज्ञ", "ग्य")
    parts: list[list[str]] = []  # consonant, vowel, nasal
    for i, ch in enumerate(word):
        if ch in CONSONANTS:
            dotted = word[i + 1 : i + 2] == "\u093c"
            parts.append([DOTTED.get(ch, CONSONANTS[ch]) if dotted else CONSONANTS[ch], "@", ""])
        elif ch in VOWELS:
            parts.append(["", VOWELS[ch], ""])
        elif not parts:
            continue
        elif ch in SIGNS:
            parts[-1][1] = SIGNS[ch]
        elif ch == "्":
            parts[-1][1] = ""
        elif ch in "ंँ":
            parts[-1][2] = "n"
        elif ch == "ः":
            parts[-1][2] = "h"
    n = len(parts)
    # the unwritten "a" is silent at the end of a word, and in the middle between two sounded syllables
    if n > 1 and parts[-1][1:] == ["@", ""]:
        before, end = parts[-2], parts[-1][0]
        heard = before[1] == "" and (end in ("y", "v") or end == "r" and before[0] in ("t", "k", "d", "sh", "g", "p"))
        parts[-1][1] = "a" if heard or end == "y" and before[1] == "I" else ""
    for i in range(n - 2, 0, -1):
        after = parts[i + 1]
        if parts[i][1:] == ["@", ""] and parts[i][0] and parts[i - 1][1] and after[0] and after[1] and not (after[0] == "r" and word[-1] == "ण"):
            parts[i][1] = ""
            if parts[i][0] == "h" and parts[i - 1][1] == "@":
                parts[i - 1][1] = "e"  # pehle, kehte
    short = sum(1 for p in parts if p[1]) == 1
    out = ""
    for i, (sound, vowel, nasal) in enumerate(parts):
        last = i == n - 1
        before = parts[i - 1] if i else ["", "", ""]
        closing = i == n - 2 and not parts[-1][1]  # the last syllable, and one consonant ends it
        if vowel == "@":
            vowel = "a"
        elif vowel == "A":
            vowel = "aa" if i == 0 and not sound and not last or short and (closing or nasal) else "a"
        elif vowel == "I":
            vowel = "ee" if closing else "i"
        elif vowel == "U":
            vowel = "oo" if closing else "u"
        if not sound and vowel == "e" and before[1] in ("i", "I", "A", "@"):
            sound = "y"  # gaye, liye
        elif sound == "chh" and i:
            sound = "ch"  # kuch
        elif sound == "v" and i and before[1] == "" and before[0] in ("d", "s", "sh"):
            sound = "w"  # vishwas
        elif sound == "ch" and not vowel and not last and parts[i + 1][0] in ("ch", "chh"):
            sound = "c"  # sacchi
        if nasal == "n" and not last and parts[i + 1][0][:1] in ("p", "b", "m"):
            nasal = "m"
        out += sound + vowel + nasal
    return out


def _word(hindi: str) -> str:
    known = _known()
    if hindi in known:
        return known[hindi]
    if SPELLED.fullmatch(hindi):
        return "".join(LETTERS[x] for x in re.findall(NAMES, hindi))
    for ending, roman in (("ों", "on"), ("्स", "s"), ("वाला", "wala"), ("वाले", "wale"), ("वाली", "wali")):
        if hindi.endswith(ending) and (stem := hindi[: -len(ending)]):
            if stem in known:
                return known[stem] + roman
            if roman[0] == "w":
                return _sounds(stem) + roman
    return _sounds(hindi)


def to_hinglish(text: str) -> str:
    """Words in Hindi letters become Hinglish; everything else stays as it is."""
    if not HINDI.search(text):
        return text
    text = unicodedata.normalize("NFD", text)
    text = re.sub("[\u200c\u200d]", "", text)
    text = re.sub("[०-९]", lambda m: str(ord(m[0]) - 0x966), text).replace("।", ".").replace("॥", ".")
    text = re.sub("[\u0900-\u0963\u0970-\u097f]+", lambda m: _word(m[0]), text)
    return unicodedata.normalize("NFC", text)


def hinglish_words(words: list[dict]) -> list[dict]:
    """The same words with the same times, written in Hinglish."""
    return [{**w, "word": word} for w in words if (word := to_hinglish(w["word"]))]
