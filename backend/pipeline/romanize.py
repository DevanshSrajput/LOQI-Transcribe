"""Devanagari-to-Roman transliteration preserving Latin tokens unchanged."""

from __future__ import annotations

import re
from typing import Protocol


class Transliterator(Protocol):
    """Adapter contract for Devanagari-to-Roman transliteration engines."""

    def transliterate(self, text: str) -> str: ...


_DEVANAGARI_WORD_RE = re.compile(r"[\u0900-\u097F]+")

_INDEPENDENT_VOWELS: dict[str, str] = {
    "\u0905": "a",    # अ
    "\u0906": "aa",   # आ
    "\u0907": "i",    # इ
    "\u0908": "ee",   # ई
    "\u0909": "u",    # उ
    "\u090A": "oo",   # ऊ
    "\u090B": "ri",   # ऋ
    "\u090F": "e",    # ए
    "\u0910": "ai",   # ऐ
    "\u0913": "o",    # ओ
    "\u0914": "au",   # औ
    "\u090D": "ae",   # ऐं/ॲ
    "\u0911": "o",    # ऑ
}

_MATRAS: dict[str, str] = {
    "\u093E": "aa",   # ा
    "\u093F": "i",    # ि
    "\u0940": "i",    # ी
    "\u0941": "u",    # ु
    "\u0942": "oo",   # ू
    "\u0943": "ri",   # ृ
    "\u0945": "e",    # ॅ
    "\u0947": "e",    # े
    "\u0948": "ai",   # ै
    "\u0949": "o",    # ॉ
    "\u094B": "o",    # ो
    "\u094C": "au",   # ौ
}

_BASE_CONSONANTS: dict[str, str] = {
    "\u0915": "k",    # क
    "\u0916": "kh",   # ख
    "\u0917": "g",    # ग
    "\u0918": "gh",   # घ
    "\u0919": "ng",   # ङ
    "\u091A": "ch",   # च
    "\u091B": "chh",  # छ
    "\u091C": "j",    # ज
    "\u091D": "jh",   # झ
    "\u091E": "ny",   # ञ
    "\u091F": "t",    # ट
    "\u0920": "th",   # ठ
    "\u0921": "d",    # ड
    "\u0922": "dh",   # ढ
    "\u0923": "n",    # ण
    "\u0924": "t",    # त
    "\u0925": "th",   # थ
    "\u0926": "d",    # द
    "\u0927": "dh",   # ध
    "\u0928": "n",    # न
    "\u0929": "n",    # ऩ
    "\u092A": "p",    # प
    "\u092B": "ph",   # फ
    "\u092C": "b",    # ब
    "\u092D": "bh",   # भ
    "\u092E": "m",    # म
    "\u092F": "y",    # य
    "\u0930": "r",    # र
    "\u0931": "r",    # ऱ
    "\u0932": "l",    # ल
    "\u0933": "l",    # ळ
    "\u0935": "v",    # व
    "\u0936": "sh",   # श
    "\u0937": "sh",   # ष
    "\u0938": "s",    # स
    "\u0939": "h",    # ह
}

_NUKTA_CONSONANTS: dict[str, str] = {
    "\u0958": "q",    # क़
    "\u0959": "kh",   # ख़
    "\u095A": "gh",   # ग़
    "\u095B": "z",    # ज़
    "\u095C": "r",    # ड़
    "\u095D": "rh",   # ढ़
    "\u095E": "f",    # फ़
    "\u095F": "y",    # य़
    "\u0915\u093C": "q",
    "\u0916\u093C": "kh",
    "\u0917\u093C": "gh",
    "\u091C\u093C": "z",
    "\u0921\u093C": "r",
    "\u0922\u093C": "rh",
    "\u092B\u093C": "f",
    "\u092F\u093C": "y",
}

_DIGITS: dict[str, str] = {
    chr(0x0966 + i): str(i) for i in range(10)
}

_SPECIAL_CONJUNCTS: dict[str, str] = {
    "\u0915\u094D\u0937": "ksh",  # क्ष
    "\u0924\u094D\u0930": "tr",   # त्र
    "\u091C\u094D\u091E": "gy",   # ज्ञ
    "\u0936\u094D\u0930": "shr",  # श्र
}

_COMMON_WORD_OVERRIDES: dict[str, str] = {
    "हाँ": "haan",
    "हां": "haan",
    "हूँ": "hoon",
    "हूं": "hoon",
    "है": "hai",
    "हैं": "hain",
    "हों": "hon",
    "नहीं": "nahi",
    "नही": "nahi",
    "मैं": "main",
    "में": "mein",
    "मेरा": "mera",
    "मेरी": "meri",
    "मेरे": "mere",
    "तेरा": "tera",
    "तुम्हारा": "tumhara",
    "हमारा": "hamara",
    "आपका": "aapka",
    "और": "aur",
    "या": "ya",
    "पर": "par",
    "लेकिन": "lekin",
    "मगर": "magar",
    "क्योंकि": "kyunki",
    "क्या": "kya",
    "कैसे": "kaise",
    "कहाँ": "kahan",
    "कहां": "kahan",
    "कब": "kab",
    "कौन": "kaun",
    "कुछ": "kuch",
    "बहुत": "bahut",
    "ठीक": "theek",
    "अच्छा": "achha",
    "हो": "ho",
    "हुआ": "hua",
    "हुई": "hui",
    "हुए": "hue",
    "गया": "gaya",
    "गयी": "gayi",
    "गई": "gayi",
    "गए": "gaye",
    "कर": "kar",
    "करना": "karna",
    "करने": "karne",
    "करनी": "karni",
    "करो": "karo",
    "करें": "karen",
    "किया": "kiya",
    "रहा": "raha",
    "रही": "rahi",
    "रहे": "rahe",
    "सकता": "sakta",
    "सकती": "sakti",
    "सकते": "sakte",
    "चाहिए": "chahiye",
    "बाकी": "baaki",
    "वाला": "wala",
    "वाली": "wali",
    "वाले": "wale",
    "अभी": "abhi",
    "आज": "aaj",
    "कल": "kal",
    "अब": "ab",
    "यहाँ": "yahan",
    "यहां": "yahan",
    "वहाँ": "wahan",
    "वहां": "wahan",
    "वह": "woh",
    "यह": "yeh",
    "ये": "ye",
    "वो": "wo",
    "हम": "hum",
    "तुम": "tum",
    "आप": "aap",
    "उस": "us",
    "इस": "is",
    "उन": "un",
    "इन": "in",
    "को": "ko",
    "से": "se",
    "ने": "ne",
    "का": "ka",
    "की": "ki",
    "के": "ke",
    "तो": "to",
    "ही": "hi",
    "भी": "bhi",
    "तक": "tak",
    "साथ": "saath",
    "पास": "paas",
    "बाद": "baad",
    "पहले": "pehle",
    "लिए": "liye",
    "बारे": "baare",
    "दिया": "diya",
    "लिया": "liya",
    "दे": "de",
    "दो": "do",
    "ले": "le",
    "लो": "lo",
    "कोई": "koi",
    "सब": "sab",
    "सभी": "sabhi",
    "लोग": "log",
    "बात": "baat",
    "काम": "kaam",
    "समझ": "samajh",
    "बताओ": "batao",
    "बताइए": "bataiye",
    "देखो": "dekho",
    "बोलो": "bolo",
    "सुनो": "suno",
    "चलो": "chalo",
    "भेजो": "bhejo",
    "मिला": "mila",
    "मिलेगा": "milega",
    "लगता": "lagta",
    "जाना": "jaana",
    "आना": "aana",
    "आया": "aaya",
    "आए": "aaye",
    "जी": "ji",
}

_HALANT = "\u094D"
_ANUSVARA = "\u0902"
_CHANDRABINDU = "\u0901"
_VISARGA = "\u0903"
_NUKTA = "\u093C"
_DANDA = "\u0964"
_DOUBLE_DANDA = "\u0965"


def _tokenize_consonant_units(word: str) -> list[tuple[str, str, bool]]:
    """Parse a Devanagari word into (kind, roman_base, has_inherent_schwa) units."""
    units: list[tuple[str, str, bool]] = []
    i = 0
    n = len(word)
    while i < n:
        ch = word[i]
        if ch in (_DANDA, _DOUBLE_DANDA):
            units.append(("punct", ".", False))
            i += 1
            continue
        if ch in _DIGITS:
            units.append(("digit", _DIGITS[ch], False))
            i += 1
            continue
        if ch in _INDEPENDENT_VOWELS:
            units.append(("vowel", _INDEPENDENT_VOWELS[ch], False))
            i += 1
            continue
        if ch == _ANUSVARA:
            units.append(("nasal", "n", False))
            i += 1
            continue
        if ch == _CHANDRABINDU:
            units.append(("nasal", "n", False))
            i += 1
            continue
        if ch == _VISARGA:
            units.append(("visarga", "h", False))
            i += 1
            continue

        # Special conjuncts (3 chars)
        matched_conj = None
        if i + 3 <= n and word[i : i + 3] in _SPECIAL_CONJUNCTS:
            matched_conj = _SPECIAL_CONJUNCTS[word[i : i + 3]]
            i += 3
        elif i + 2 <= n and word[i : i + 2] in _NUKTA_CONSONANTS:
            matched_conj = _NUKTA_CONSONANTS[word[i : i + 2]]
            i += 2
        elif ch in _NUKTA_CONSONANTS:
            matched_conj = _NUKTA_CONSONANTS[ch]
            i += 1
        elif ch in _BASE_CONSONANTS:
            matched_conj = _BASE_CONSONANTS[ch]
            i += 1

        if matched_conj is not None:
            if i < n and word[i] == _NUKTA:
                i += 1
            if i < n and word[i] == _HALANT:
                i += 1
                units.append(("cons", matched_conj, False))
            elif i < n and word[i] in _MATRAS:
                matra = _MATRAS[word[i]]
                i += 1
                units.append(("cons_v", matched_conj + matra, False))
            else:
                units.append(("cons", matched_conj, True))
            continue

        if ch in _MATRAS:
            units.append(("vowel", _MATRAS[ch], False))
        elif ch not in (_HALANT, _NUKTA):
            units.append(("other", ch, False))
        i += 1
    return units


def _transliterate_devanagari_word(word: str) -> str:
    """Transliterate a single Devanagari word with Hindi schwa deletion heuristics."""
    if word in _COMMON_WORD_OVERRIDES:
        return _COMMON_WORD_OVERRIDES[word]

    units = _tokenize_consonant_units(word)
    if not units:
        return word

    out: list[str] = []
    total = len(units)
    for idx, (kind, base, has_schwa) in enumerate(units):
        if kind != "cons" or not has_schwa:
            # Handle nasal before bilabial (p, ph, b, bh, m) -> m
            if (
                kind == "nasal"
                and idx + 1 < total
                and units[idx + 1][1].startswith(("p", "b", "m"))
            ):
                out.append("m")
            else:
                out.append(base)
            continue

        # Decide whether inherent 'a' schwa should be retained or deleted
        is_last = idx == total - 1
        next_kind = units[idx + 1][0] if idx + 1 < total else None
        prev_kind = units[idx - 1][0] if idx > 0 else None

        # Keep schwa on single-consonant words, before conjuncts, or if preceded by halant cluster
        keep_schwa = False
        if total == 1:
            keep_schwa = True
        elif is_last:
            # Word-final schwa is deleted in Hindi unless preceded by dead consonant cluster
            keep_schwa = prev_kind == "cons" and not units[idx - 1][2]
        else:
            # Medial schwa deleted in VC_CV pattern (prev has vowel, next has vowel)
            next_has_vowel = next_kind == "cons_v" or (
                idx + 2 < total and next_kind == "cons" and units[idx + 1][2]
            )
            prev_had_vowel = prev_kind in ("vowel", "cons_v") or (
                prev_kind == "cons" and units[idx - 1][2]
            )
            if idx == 0:
                keep_schwa = True
            elif prev_had_vowel and next_kind == "cons_v":
                keep_schwa = False
            elif prev_had_vowel and next_has_vowel and idx + 1 < total - 1:
                keep_schwa = False
            else:
                keep_schwa = True

        out.append(base + ("a" if keep_schwa else ""))

    return "".join(out)


class RuleBasedHindiTransliterator:
    """Offline, zero-dependency Devanagari-to-Roman transliterator."""

    def transliterate(self, text: str) -> str:
        return romanize_text(text)


def romanize_text(text: str) -> str:
    """Convert Devanagari tokens to Roman while preserving Latin words and punctuation."""
    if not text:
        return ""
    return _DEVANAGARI_WORD_RE.sub(
        lambda m: _transliterate_devanagari_word(m.group(0)),
        text,
    )
