"""오프라인 일괄 생성: 시뮬레이션이 낸 종의 형질로 픽셀 아트 생명체 그림을 만든다.

사용 (한 번 돌려서 species.json 만들기 -> 그림 생성):
  node tools/bridge.js '' 1000 > data/run_1000.json
  tools/.venv/Scripts/python.exe tools/gen_creatures.py data/run_1000.json
결과: assets/generated/<키>.png (투명 배경, 64px) 와 assets/generated/index.json
"""
import sys, json, pathlib, time
import torch
from PIL import Image
from diffusers import StableDiffusionXLPipeline
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from creature_prompt import key_of, sig_of, prompt_of

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = ROOT / "tools" / "models" / "sdxl-base"
LORA = ROOT / "tools" / "models" / "pixel-art-xl" / "pixel-art-xl.safetensors"
OUT = ROOT / "assets" / "generated"
SIZE, PIX = 64, 64          # 생성 해상도 -> 픽셀 해상도
STEPS, GUIDE = 25, 7.0


def to_sprite(img):
    """768px 그림을 64px 픽셀 그림으로 줄이고, 바깥쪽 흰 배경을 투명하게 만든다."""
    small = img.convert("RGB").resize((PIX, PIX), Image.BOX)
    small = small.quantize(colors=16, method=Image.Quantize.MEDIANCUT).convert("RGBA")
    px = small.load()
    seen, stack = set(), [(x, y) for x in range(PIX) for y in (0, PIX - 1)] + [(x, y) for y in range(PIX) for x in (0, PIX - 1)]
    while stack:
        x, y = stack.pop()
        if (x, y) in seen or not (0 <= x < PIX and 0 <= y < PIX):
            continue
        seen.add((x, y))
        r, g, b, _ = px[x, y]
        if min(r, g, b) > 110 and max(r, g, b) - min(r, g, b) < 32:   # 밝고 무채색인 배경(흰색·회색 체크무늬)만 지운다
            px[x, y] = (r, g, b, 0)
            stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return keep_largest(small)


def keep_largest(img):
    """불투명 픽셀 덩어리 중 가장 큰 하나만 남긴다. 격자로 여러 마리가 그려진 경우 한 마리만 남는다."""
    px = img.load()
    seen, best = set(), []
    for y in range(PIX):
        for x in range(PIX):
            if (x, y) in seen or px[x, y][3] == 0:
                continue
            comp, stack = [], [(x, y)]
            seen.add((x, y))
            while stack:
                cx, cy = stack.pop(); comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < PIX and 0 <= ny < PIX and (nx, ny) not in seen and px[nx, ny][3] != 0:
                        seen.add((nx, ny)); stack.append((nx, ny))
            if len(comp) > len(best):
                best = comp
    keep = set(best)
    for y in range(PIX):
        for x in range(PIX):
            if (x, y) not in keep:
                px[x, y] = (0, 0, 0, 0)
    return img


def main():
    src = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))["species"]
    # 기본: 원생생물 이상(level 2+)이고 번성한 종만 그린다. 미생물은 게임에서 점으로 보여 주면 된다.
    min_level = int(sys.argv[2]) if len(sys.argv) > 2 else 2
    min_peak = float(sys.argv[3]) if len(sys.argv) > 3 else 20.0
    src = [sp for sp in src if sp["level"] >= min_level and sp["peak"] >= min_peak]
    uniq = {}
    for sp in src:
        uniq.setdefault(sig_of(sp), sp)   # 색인 키 = 형질 문자열
    OUT.mkdir(parents=True, exist_ok=True)
    index_path = OUT / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {}
    todo = [(k, sp) for k, sp in uniq.items() if k not in index]
    print(f"종 {len(src)}개 -> 고유 형질 {len(uniq)}개, 새로 만들 그림 {len(todo)}장", flush=True)
    if not todo:
        return
    pipe = StableDiffusionXLPipeline.from_pretrained(str(BASE), dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.load_lora_weights(str(LORA.parent), weight_name=LORA.name)
    pipe.to("cuda")                 # 8GB VRAM에 올린다 (CPU 오프로드는 이 PC에서 비정상 종료가 나서 쓰지 않는다)
    pipe.enable_attention_slicing()
    pipe.vae.enable_slicing()
    for n, (key, sp) in enumerate(todo, 1):
        t0 = time.time()
        text, neg = prompt_of(sp)
        gen = torch.Generator("cpu").manual_seed(int(key_of(sp), 16) % (2 ** 31))
        img = pipe(prompt=text, negative_prompt=neg, width=768, height=768, num_inference_steps=STEPS,
                   guidance_scale=GUIDE, generator=gen).images[0]
        fname = f"{key_of(sp)}.png"
        to_sprite(img).save(OUT / fname)
        index[key] = {"file": fname, "kind": sp["kind"], "prompt": text}
        index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[{n}/{len(todo)}] {key} {sp['kind']} {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
