"""지형 장식 그림(나무, 산, 언덕, 바위, 빙산, 선인장, 화산)을 로컬 SDXL 픽셀 모델로 만든다.

사용: tools/.venv/Scripts/python.exe tools/gen_terrain_sprites.py [all|redo 이름...]
결과: assets/terrain/<이름>_<번호>.png (128px 투명 배경), assets/terrain/index.json (이름 -> 파일 목록)
gen_art.py와 같은 모델과 같은 흰 배경 제거 방식을 쓴다.
"""
import os, sys, json, pathlib, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import gen_art as G

OUT = G.ROOT / "assets" / "terrain"
VARIANTS = 3

# 이름 -> (영문 묘사, 장수). 지도에서 기후에 맞춰 골라 쓴다.
TERRAIN = {
    "침엽수": ("pine tree, conifer with layered dark green triangular foliage and a brown trunk", 6),
    "활엽수": ("leafy broadleaf tree with a round lush green crown and a thick brown trunk", 6),
    "야자수": ("palm tree with a curved trunk and big green fronds at the top", 2),
    "관목": ("low round green shrub bush with small berries", 2),
    "산": ("one tall grey rocky mountain with a jagged snowy peak, side view mountain silhouette, rocky slopes", 6),
    "언덕": ("single grassy hill with a rocky top, rounded green slope", 2),
    "바위": ("cluster of grey boulder rocks, mossy stones", 2),
    "빙산": ("blue glacier ice spire, pale translucent ice crystal formation, frosty", 3),
    "선인장": ("green saguaro cactus with two arms planted on sand, spiky, no pot", 2),
    "농장": ("small farm with a wooden barn, haystack and wheat field plot, rustic", 2),
    "지구라트": ("ancient stepped stone ziggurat temple with a small shrine on top, sandy stone", 2),
    "망루": ("wooden watchtower with a pointed roof on stilts, medieval village lookout", 2),
    "성": ("medieval stone castle with towers and flags, single castle building", 2),
    "공장": ("industrial brick factory with tall smoking chimneys, single building", 2),
    "로켓": ("rocket standing on a launch pad with smoke and flame, single rocket", 2),
    "화산": ("single erupting volcano cone with dark rock, orange lava glow and grey smoke plume", 2),
}
NEG = "pot, planter, vase, container, multiple objects, group, collage, text, watermark, background scene, landscape, blurry, photo, 3d render, cropped, cut off"


def prompt(name):
    return (f"pixel art sprite of exactly one {TERRAIN[name][0]}, single object only, side view, centered, "
            "isolated object, no ground, no shadow, no floor, plain solid white background, "
            "16-bit retro game style, detailed shading, clean dark outline")


def run(pipe, names):
    OUT.mkdir(parents=True, exist_ok=True)
    idx_path = OUT / "index.json"
    index = json.loads(idx_path.read_text(encoding="utf-8")) if idx_path.exists() else {}
    for name in names:
        n = TERRAIN[name][1]
        for v in range(1, n + 1):
            fname = f"{name}_{v}.png"
            if fname in index.get(name, []):
                continue
            t0 = time.time()
            import torch
            gen = torch.Generator("cpu").manual_seed(v * 7919 + sum(map(ord, name)) + 100003 * int(os.environ.get("GEN_ATTEMPT", "0")) + 555)
            img = pipe(prompt=prompt(name), negative_prompt=G.NEG_SPECIES + ", " + NEG, width=768, height=768,
                       num_inference_steps=G.STEPS, guidance_scale=G.GUIDE, generator=gen).images[0]
            G.to_sprite(img).save(OUT / fname)
            index.setdefault(name, []).append(fname)
            idx_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"terrain {name} {v} {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["redo"]:
        names = [a for a in args[1:]]
        idx_path = OUT / "index.json"
        index = json.loads(idx_path.read_text(encoding="utf-8")) if idx_path.exists() else {}
        for k in names:
            for f in index.pop(k, []):
                (OUT / f).unlink(missing_ok=True)
        OUT.mkdir(parents=True, exist_ok=True)
        idx_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
    elif args:
        names = args  # 지정한 이름만 더 만든다 (이미 있는 번호는 건너뛴다)
    else:
        names = list(TERRAIN)
    pipe = G.load_pipe()
    run(pipe, names)
    print("ALLDONE", flush=True)
