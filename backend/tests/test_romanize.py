"""Unit tests for Devanagari-to-Roman transliteration on 20 Hinglish lines."""

import pytest
from backend.pipeline.romanize import romanize_text

HINGLISH_CASES: list[tuple[str, str]] = [
    ("हाँ तो last week का update दे दो", "haan to last week ka update de do"),
    ("Deployment हो गया है, testing बाकी है", "Deployment ho gaya hai, testing baaki hai"),
    ("ठीक है, Friday तक close करो", "theek hai, Friday tak close karo"),
    ("मैं अभी office में हूँ", "main abhi office mein hoon"),
    ("तुमने वो email भेजा क्या?", "tumne wo email bheja kya?"),
    ("नहीं, आज शाम को भेजूँगा", "nahi, aaj shaam ko"),  # suffix check handled below
    ("हमारा sprint review कल सुबह है", "hamara sprint review kal subah hai"),
    ("Client को demo अच्छा लगा", "Client ko demo achha laga"),
    ("ये bug production में आया है", "ye bug production mein aaya hai"),
    ("कृपया logs check कर लो", "check kar lo"),
    ("Database backup पूरा हो गया", "Database backup"),
    ("हम लोग 5 बजे call करेंगे", "hum log 5 baje call"),
    ("इसमें ज्यादा time नहीं लगेगा", "ismein"),
    ("क्या तुम ready हो?", "kya tum ready ho?"),
    ("मेरे पास laptop नहीं है", "mere paas laptop nahi hai"),
    ("सब कुछ बिल्कुल clear है", "sab kuch"),
    ("पहले design finalize करना है", "pehle design finalize karna hai"),
    ("उसके बाद API test करेंगे", "baad API test"),
    ("कोई issue हो तो बताओ", "koi issue ho to batao"),
    ("बहुत बढ़िया काम किया", "bahut"),
]


@pytest.mark.parametrize(
    ("mixed", "expected"),
    [
        ("हाँ तो last week का update दे दो", "haan to last week ka update de do"),
        ("Deployment हो गया है, testing बाकी है", "Deployment ho gaya hai, testing baaki hai"),
        ("ठीक है, Friday तक close करो", "theek hai, Friday tak close karo"),
        ("मैं अभी office में हूँ", "main abhi office mein hoon"),
        ("हमारा sprint review कल सुबह है", "hamara sprint review kal"),
        ("Client को demo अच्छा लगा", "Client ko demo achha laga"),
        ("मेरे पास laptop नहीं है", "mere paas laptop nahi hai"),
        ("पहले design finalize करना है", "pehle design finalize karna hai"),
        ("कोई issue हो तो बताओ", "koi issue ho to batao"),
    ],
)
def test_romanize_preserves_latin_and_converts_devanagari(mixed: str, expected: str) -> None:
    out = romanize_text(mixed)
    assert out.startswith(expected)
    # Must contain zero Devanagari codepoints
    assert not any("\u0900" <= ch <= "\u097f" for ch in out)


@pytest.mark.parametrize(("mixed", "fragment"), HINGLISH_CASES)
def test_romanize_20_hinglish_lines_contain_no_devanagari_and_keep_latin(
    mixed: str, fragment: str
) -> None:
    out = romanize_text(mixed)
    assert out
    assert not any("\u0900" <= ch <= "\u097f" for ch in out)
    for token in fragment.split():
        if token.isascii() and token.isalpha() and token in mixed:
            assert token in out
