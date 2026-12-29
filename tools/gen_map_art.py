"""지도 이미지 생성기 (로컬 SDXL). 산, 숲, 강, 바다, 풀, 모래 그림을 파스텔 톤으로 만든다.

- 모델: tools/models/sdxl-base (diffusers 형식). 필요한 패키지는 tools/.venv 에 있다.
- 모든 그림은 위에서 본 타일이다. 가장자리가 이어지도록 거울 대칭으로 이어 붙인다.

실행: tools\\.venv\\Scripts\\python.exe tools\\gen_map_art.py [이름 ...]
이름을 주지 않으면 전부 만든다 (sea, shallow, grass, forest, mountain, sand, ice, tropical, savanna, tundra). 결과는 assets/map/ 에 저장된다.
"""
import os
import sys
import time
import numpy as np
import torch
from PIL import Image
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MODEL = os.path.join(ROOT, 'tools', 'models', 'sdxl-base')
OUT = os.path.join(ROOT, 'assets', 'map')

STYLE = ('pastel colors, soft cute flat illustration, clean shapes, gentle shading, '
         'commercial mobile game map art, high detail, no text, no perspective')
NEG = 'pink, red, purple, photo, realistic, text, watermark, blurry, dark, noisy, perspective, horizon, sky, people, buildings'

# 지도 바탕 타일 (위에서 본 모습, 이음새가 이어지도록 거울 대칭으로 만든다)
TILES = {
    'sea': 'top-down orthographic view of calm pastel teal ocean water, soft wave lines, tiny light sparkles',
    'shallow': 'top-down orthographic view of pastel aqua shallow sea water with light caustic patterns over sand',
    'grass': 'top-down orthographic view of soft pastel light green meadow, tiny white and pink flowers',
    'forest': 'top-down orthographic view of pastel green forest canopy, round green tree crowns packed together',
    'mountain': 'top-down orthographic view of pastel lavender grey rocky mountain ridges with white snow patches',
    'sand': 'top-down orthographic view of pastel cream desert sand with soft dune ripples',
    'ice': 'top-down orthographic view of pale blue pastel ice sheet with soft cracks and white snow',
    'tropical': 'top-down orthographic view of lush pastel jungle canopy, dense emerald and mint green palm and broadleaf trees',
    'savanna': 'top-down orthographic view of pastel golden savanna grassland with scattered acacia trees',
    'tundra': 'top-down orthographic view of pastel sage and moss tundra with small rocks and frosted lichen',
}


def load_pipe():
    pipe = StableDiffusionXLPipeline.from_pretrained(MODEL, torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config)
    pipe.enable_model_cpu_offload()
    pipe.enable_attention_slicing()
    return pipe


def seamless(img, feather=96):
    """가장자리를 안쪽과 섞어 이음새를 지운다 (거울 대칭보다 자연스럽다)."""
    a = np.asarray(img.convert('RGB')).astype(float)
    h, w = a.shape[:2]
    # 가로: 오른쪽 가장자리를 왼쪽 가장자리와 섞는다
    ramp = np.linspace(0, 1, feather)[None, :, None]
    left = a[:, :feather].copy(); right = a[:, -feather:].copy()
    a[:, :feather] = left * ramp + right[:, ::-1] * (1 - ramp) if False else left * ramp + right * (1 - ramp)
    a[:, -feather:] = right * (1 - ramp) + left * ramp
    # 세로: 같은 방식
    rampv = np.linspace(0, 1, feather)[:, None, None]
    top = a[:feather].copy(); bot = a[-feather:].copy()
    a[:feather] = top * rampv + bot * (1 - rampv)
    a[-feather:] = bot * (1 - rampv) + top * rampv
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def main():
    names = sys.argv[1:] or list(TILES)
    os.makedirs(OUT, exist_ok=True)
    pipe = load_pipe()
    for name in names:
        prompt = TILES[name] + ', ' + STYLE
        t0 = time.time()
        img = pipe(prompt=prompt, negative_prompt=NEG, width=1024, height=1024,
                   num_inference_steps=28, guidance_scale=6.5).images[0]
        img = seamless(img.resize((512, 512), Image.LANCZOS)).convert('RGB')
        img.save(os.path.join(OUT, name + '.png'), optimize=True)
        print(f'{name}: {time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    main()
