"""종별 생명체 그림과 문명 장면 그림을 만든다. 시간이 오래 걸리지만 품질을 우선한다.

사용: tools/.venv/Scripts/python.exe tools/gen_art.py [species|scenes|all]
결과:
  assets/species/<종>_<번호>.png   (128px 투명 배경 픽셀 그림, 종당 2장)
  assets/species/index.json        (종 -> 그림 파일 목록)
  assets/scenes/<장면>_<a|b>.png   (256x160 장면 그림, 장면당 2프레임: 번갈아 보여 움직임을 준다)
  assets/scenes/index.json
"""
import os, sys, json, pathlib, time
import torch
from PIL import Image
from diffusers import StableDiffusionXLPipeline

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = ROOT / "tools" / "models" / "sdxl-base"
LORA = ROOT / "tools" / "models" / "pixel-art-xl"
SP_OUT = ROOT / "assets" / "species"
SC_OUT = ROOT / "assets" / "scenes"
STEPS, GUIDE = 30, 6.5

# 분류 이름 -> 종을 정확히 설명하는 영문 묘사 (이름과 모습이 어긋나지 않도록 한 종마다 구체적으로 쓴다)
SPECIES = {
    "고사리": "fern plant with feathery fronds, leafy green",
    "해조": "seaweed kelp with long swaying leaves, underwater plant",
    "점균": "slime mold, yellow amoeba-like blob spreading on a log",
    "미세조류": "green microalgae colony, tiny round cells in a cluster",
    "원생생물": "protist, single-celled creature with cilia and a visible nucleus",
    "이끼": "moss clump, low dense green cushion plant",
    "꽃풀": "small flowering herb with blossoms on thin stems",
    "갑각류": "crustacean, shrimp or crab with two claws and segmented shell",
    "나무": "tree with brown trunk and round green leafy crown",
    "어류": "fish with fins and a forked tail, swimming",
    "바다전갈": "sea scorpion, extinct eurypterid arthropod with big claws and a long tail",
    "곤충": "insect with six legs, antennae and a segmented body, beetle",
    "파충류": "lizard reptile with scaly skin and four legs and a long tail",
    "해파리": "jellyfish with a translucent bell and long trailing tentacles",
    "날벌레": "flying insect, dragonfly with two pairs of transparent wings",
    "산호": "coral colony, branching hard stony structure",
    "연체류": "soft-bodied mollusk, slug-like creature with a fleshy body",
    "익룡": "pterosaur, flying reptile with huge leathery wing membranes and a long toothed beak",
    "거미": "spider with eight legs and a round body",
    "양서류": "amphibian, frog with smooth skin and long hind legs",
    "문어": "octopus with a round head and eight curling tentacles",
    "조개": "bivalve clam with two hinged shells",
    "민달팽이": "slug, shell-less snail-like creature crawling",
    "고래": "whale with a streamlined body, flippers and a tail fluke",
    "물범": "seal with flippers and a round sleek body, lying on ice",
    "양서류2": "amphibian, newt with tail",
    "새": "bird with feathers, wings and a beak",
    "짐승": "furry mammal beast on four legs with a tail",
    "공룡": "dinosaur, large reptile with long tail and strong hind legs",
    "버섯": "mushroom with a round cap and a thick stem",
    "균류": "fungus, fuzzy mold mycelium patch",
    "꽃나무": "flowering tree with pink blossoms on a brown trunk",
    "문어2": "octopus with eight arms",
}
SPECIES.pop("양서류2"); SPECIES.pop("문어2")
SPECIES_NEG_EXTRA = {  # 다른 종으로 잘못 보이기 쉬운 것을 막는다 (버섯이 아닌 종에 버섯 모양이 나오지 않게)
    "버섯": "", "균류": "",
}

ORIG_SPECIES = dict(SPECIES)
SCENES = {
    "war": ("pixel art battle scene, two tribes with spears and shields fighting in a grassy field, dust and banners, dynamic", 2),
    "build": ("pixel art scene of villagers building stone houses and a wall with tools, bright daylight, busy workers", 2),
    "plague": ("pixel art scene of a sick village, people lying down, healers carrying herbs, dim muted colors", 2),
    "famine": ("pixel art scene of dry cracked farmland, wilted crops, hungry villagers, drought", 2),
    "festival": ("pixel art scene of villagers celebrating a harvest festival with lanterns, music and dancing", 2),
    "storm": ("pixel art scene of a village in a thunderstorm, lightning, strong wind bending trees", 2),
    "rain": ("pixel art scene of gentle rain falling on green fields and a small village, fresh and calm", 2),
    "snow": ("pixel art scene of snowfall on a village with houses and people wrapped in furs", 2),
    "life": ("pixel art scene of busy village life, houses, people farming and cooking by a fire, smoke rising", 2),
    "ruin": ("pixel art scene of abandoned ruins of a village overgrown with grass, broken stone walls", 2),
}
NEG_SPECIES = ("multiple creatures, group, sheet, grid, collage, text, watermark, background scene, landscape, "
               "blurry, photo, 3d render, cropped, cut off, extra limbs, two creatures")
NEG_SCENE = "text, watermark, border, blurry, photo, 3d render, empty, single object, plain background"


def species_prompt(kind):
    return (f"pixel art sprite of exactly one {SPECIES[kind]}, single subject only, side view, full body, centered, "
            "isolated object, no ground, no shadow, no floor, no pattern behind, plain solid white background, "
            "16-bit retro game style, detailed shading, clean dark outline")


def to_sprite(img):
    """1024px 그림을 128px 픽셀 그림으로 줄이고, 흰 배경을 투명하게 만들고, 가장 큰 덩어리만 남긴다."""
    PIX = 128
    small = img.convert("RGB").resize((PIX, PIX), Image.BOX)
    small = small.quantize(colors=32, method=Image.Quantize.MEDIANCUT).convert("RGBA")
    px = small.load()
    seen = set()
    stack = [(x, y) for x in range(PIX) for y in (0, PIX - 1)] + [(x, y) for y in range(PIX) for x in (0, PIX - 1)]
    while stack:
        x, y = stack.pop()
        if (x, y) in seen or not (0 <= x < PIX and 0 <= y < PIX):
            continue
        seen.add((x, y))
        r, g, b, _ = px[x, y]
        if min(r, g, b) > 110 and max(r, g, b) - min(r, g, b) < 32:
            px[x, y] = (r, g, b, 0)
            stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    seen, best = set(), []
    for y in range(PIX):
        for x in range(PIX):
            if (x, y) in seen or px[x, y][3] == 0:
                continue
            comp, st = [], [(x, y)]; seen.add((x, y))
            while st:
                cx, cy = st.pop(); comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < PIX and 0 <= ny < PIX and (nx, ny) not in seen and px[nx, ny][3] != 0:
                        seen.add((nx, ny)); st.append((nx, ny))
            if len(comp) > len(best):
                best = comp
    keep = set(best)
    for y in range(PIX):
        for x in range(PIX):
            if (x, y) not in keep:
                px[x, y] = (0, 0, 0, 0)
    return small


def load_pipe():
    pipe = StableDiffusionXLPipeline.from_pretrained(str(BASE), dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.load_lora_weights(str(LORA), weight_name="pixel-art-xl.safetensors")
    pipe.to("cuda"); pipe.enable_attention_slicing(); pipe.vae.enable_slicing()
    return pipe


def run_species(pipe):
    SP_OUT.mkdir(parents=True, exist_ok=True)
    idx_path = SP_OUT / "index.json"
    index = json.loads(idx_path.read_text(encoding="utf-8")) if idx_path.exists() else {}
    for kind in SPECIES:
        for v in (1, 2):
            fname = f"{kind}_{v}.png"
            if fname in sum(index.values(), []):
                continue
            t0 = time.time()
            gen = torch.Generator("cpu").manual_seed(v * 7919 + sum(map(ord, kind)) + 100003 * int(os.environ.get("GEN_ATTEMPT", "0")))
            img = pipe(prompt=species_prompt(kind), negative_prompt=NEG_SPECIES + (", mushroom, fungus" if kind not in ("버섯", "균류") else ""),
                       width=768, height=768, num_inference_steps=STEPS, guidance_scale=GUIDE, generator=gen).images[0]
            to_sprite(img).save(SP_OUT / fname)
            index.setdefault(kind, []).append(fname)
            idx_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"species {kind} {v} {time.time() - t0:.1f}s", flush=True)


def run_scenes(pipe):
    SC_OUT.mkdir(parents=True, exist_ok=True)
    idx_path = SC_OUT / "index.json"
    index = json.loads(idx_path.read_text(encoding="utf-8")) if idx_path.exists() else {}
    for key, (text, n) in SCENES.items():
        files = []
        for v, letter in enumerate("ab"):
            fname = f"{key}_{letter}.png"
            if (SC_OUT / fname).exists():
                files.append(fname); continue
            t0 = time.time()
            gen = torch.Generator("cpu").manual_seed(4242 + v * 31 + sum(map(ord, key)))
            img = pipe(prompt=text + ", 16-bit retro game style, detailed", negative_prompt=NEG_SCENE,
                       width=768, height=448, num_inference_steps=STEPS, guidance_scale=GUIDE, generator=gen).images[0]
            img.convert("RGB").resize((256, 160), Image.BOX).quantize(colors=48, method=Image.Quantize.MEDIANCUT).convert("RGB").save(SC_OUT / fname)
            files.append(fname)
            index[key] = files
            idx_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"scene {key} {letter} {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what == "redo":  # 지정한 종만 지우고 다시 만든다: redo 미세조류 곤충 ...
        redo = set(sys.argv[2:])
        idx_path = SP_OUT / "index.json"
        index = json.loads(idx_path.read_text(encoding="utf-8"))
        for k in redo:
            for f in index.pop(k, []):
                (SP_OUT / f).unlink(missing_ok=True)
        idx_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
        pipe = load_pipe()
        SPECIES.clear(); SPECIES.update({k: v for k, v in ORIG_SPECIES.items() if k in redo})
        run_species(pipe); print("ALLDONE", flush=True)
        raise SystemExit
    pipe = load_pipe()
    if what in ("species", "all"):
        run_species(pipe)
    if what in ("scenes", "all"):
        run_scenes(pipe)
    print("ALLDONE", flush=True)
