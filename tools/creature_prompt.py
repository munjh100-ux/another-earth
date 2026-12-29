"""종의 형질 값을 그림 생성 프롬프트로 바꾼다. 같은 형질이면 같은 키가 나와서 그림을 재사용한다."""
import hashlib, math

PLAN_WORDS = {
    "soft": "soft-bodied mollusk-like creature",
    "arthro": "jointed arthropod with segmented body and legs",
    "verte": "vertebrate animal with a backbone and limbs",
    "radial": "radially symmetric creature",
}
SLOT_WORDS = {0: "chemosynthetic", 1: "photosynthetic", 2: "plant", 3: "decomposer", 4: "microbe", 5: "grazing", 6: "predator"}


def shape_of(sp):
    """형질 -> 생물 모습 설명. 게임의 분류 이름(kind)은 참고용으로만 덧붙인다."""
    if sp["level"] == 1:
        return "single-celled microbe, tiny round blob"
    if sp["level"] == 2:
        return "single-celled protist with a visible nucleus"
    if sp["slot"] == 2:  # 식물
        if sp.get("flower"):
            return "flowering plant"
        if sp.get("vascular"):
            return "tree-like plant" if sp["size"] > .5 else "fern-like plant"
        return "moss-like plant" if sp["hab"] > .33 else "seaweed"
    return PLAN_WORDS.get(sp["plan"], "multicellular creature")


def traits_of(sp):
    words = []
    words.append("tiny" if sp["size"] < .3 else "huge" if sp["size"] > .7 else "medium-sized")
    if sp["armor"] > .5:
        words.append("hard shell or plates")
    if sp["brain"] > .6:
        words.append("large clever eyes")
    if sp.get("warm"):
        words.append("furry")
    if sp.get("fly"):
        words.append("with wings")
    words.append("on land" if sp["hab"] > .66 else "in the sea" if sp["hab"] < .33 else "at the shore")
    return ", ".join(words)


def key_of(sp):
    sig = (sp["level"], sp["slot"], sp["plan"], round(sp["size"], 1), round(sp["armor"], 1), round(sp["brain"], 1),
           bool(sp.get("warm")), bool(sp.get("fly")), round(sp["hab"] * 3) / 3, bool(sp.get("flower")), bool(sp.get("vascular")))
    return hashlib.sha1(repr(sig).encode("utf-8")).hexdigest()[:12]


def prompt_of(sp):
    text = (f"pixel art sprite of a {shape_of(sp)}, {traits_of(sp)}, {SLOT_WORDS.get(sp['slot'], '')} lifestyle, "
            "single creature, one subject only, side view, centered, full body, simple shading, 16-bit retro game style, solid pure white background")
    negative = ("blurry, photo, realistic, 3d render, text, watermark, multiple creatures, scene, background, "
                "multiple creatures, group, many, collage, sprite sheet, grid, repeated pattern, stripes, lines, landscape, human, low contrast, checkerboard, transparency pattern, gray background, two creatures")
    return text, negative


def sig_of(sp):
    """브라우저의 A.sigOf와 같은 규칙의 형질 문자열. 색인(index.json)의 키로 쓴다."""
    b = lambda x: math.floor(x * 10 + 0.5)
    vals = [sp["level"], sp["slot"], sp["plan"], b(sp["size"]), b(sp["armor"]), b(sp["brain"]),
            int(bool(sp.get("warm"))), int(bool(sp.get("fly"))), math.floor(sp["hab"] * 3 + 0.5),
            int(bool(sp.get("flower"))), int(bool(sp.get("vascular")))]
    return "|".join(str(v) for v in vals)
