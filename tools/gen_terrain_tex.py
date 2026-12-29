"""지형 바탕 텍스처(바다, 풀밭, 숲, 모래)를 SDXL 기본 모델로 만든다. LoRA는 쓰지 않는다 (흰 배경 사물이 생기기 쉬워서).

이어지는 타일을 만드는 방법: 가장자리를 반대편 가장자리와 섞어(크로스페이드) 왼쪽·오른쪽, 위·아래가 자연스럽게 이어지게 한다.

사용: tools/.venv/Scripts/python.exe tools/gen_terrain_tex.py [이름 ...]
결과: assets/terrain/tex/<이름>.png (256x256, 타일 반복용)  -- 시험 결과는 tools/terrain_trials/ 에 같이 둔다
"""
import sys, pathlib, time
import numpy as np
import torch
from PIL import Image
from diffusers import StableDiffusionXLPipeline

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = ROOT / "tools" / "models" / "sdxl-base"
OUT = ROOT / "assets" / "terrain" / "tex"
TRIAL = ROOT / "tools" / "terrain_trials" / "v2"
SIZE = 768
OUT_SIZE = 256
NEG = ("white background, empty background, single object, sprite, icon, isolated object, border, frame, text, "
       "perspective, horizon, sky, blurry, photo, 3d render, vignette, dark corners, grid lines, people, animals, buildings")
PROMPTS = {
    "deep": "seamless top-down texture of deep blue ocean water, dark navy and teal, soft wave pattern, painted game texture",
    "shallow": "seamless top-down texture of clear turquoise shallow sea water, subtle caustic light lines, small sandy patches, painted game texture",
    "grass": "seamless top-down texture of lush green grass meadow, short grass blades, small flowers, painted game texture",
    "forest": "seamless top-down texture of dense green forest floor with moss and fallen leaves, painted game texture",
    "desert": "seamless top-down texture of golden sand dunes with wind ripples, beige and ochre, painted game texture",
}


def make_seamless(a, bw):
    """a: HxWx3 float 배열. 가장자리 bw 칸을 반대편과 섞어 타일 경계를 없앤다."""
    h, w, _ = a.shape
    # 가로: 오른쪽 띠를 왼쪽 띠와 섞는다
    tw = w - bw
    t = a[:, :tw].copy()
    alpha = (np.arange(bw) / max(1, bw - 1))[None, :, None]
    t[:, :bw] = (1 - alpha) * a[:, tw:tw + bw] + alpha * a[:, :bw]
    # 세로: 아래 띠를 위 띠와 섞는다
    th = h - bw
    u = t[:th].copy()
    alpha_y = (np.arange(bw) / max(1, bw - 1))[:, None, None]
    u[:bw] = (1 - alpha_y) * t[th:th + bw] + alpha_y * t[:bw]
    return u


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    TRIAL.mkdir(parents=True, exist_ok=True)
    pipe = StableDiffusionXLPipeline.from_pretrained(str(BASE), dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.to("cuda"); pipe.enable_attention_slicing(); pipe.vae.enable_slicing()
    for name in names:
        t0 = time.time()
        gen = torch.Generator("cpu").manual_seed(sum(map(ord, name)) + 7)
        img = pipe(prompt=PROMPTS[name], negative_prompt=NEG, width=SIZE, height=SIZE,
                   num_inference_steps=25, guidance_scale=7.0, generator=gen).images[0].convert("RGB")
        img.save(TRIAL / f"{name}_raw.png")
        a = np.asarray(img).astype(np.float32)
        tile = make_seamless(a, SIZE // 6)
        out = Image.fromarray(np.clip(tile, 0, 255).astype(np.uint8)).resize((OUT_SIZE, OUT_SIZE), Image.LANCZOS)
        out.save(TRIAL / f"{name}_tile.png")
        out.save(OUT / f"{name}.png")
        print(f"tex {name} {time.time() - t0:.1f}s", flush=True)
    print("ALLDONE", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:] or list(PROMPTS))
