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

STYLE = ('painterly 3D strategy game terrain, hand-painted rich texture, natural warm lighting, '
         'detailed ground and vegetation, soft ambient occlusion, high detail, seamless top-down texture, no text, no perspective')
NEG = 'photo, text, watermark, blurry, flat vector, cartoon, cute, anime, pink, purple, sky, horizon, people, buildings, perspective, border, frame'

# 지도 바탕 타일 (위에서 본 모습, 이음새가 이어지도록 거울 대칭으로 만든다)
TILES = {
    'sea': 'top-down view of open deep navy blue ocean, dark blue water with subtle painted wave ripples and faint white foam lines, no land, no islands, no green',
    'shallow': 'top-down view of clear medium blue coastal sea water over pale sand, soft light blue caustic patterns, no land, no green, no islands',
    'grass': 'top-down view of lush green meadow grass with small wildflowers',
    'forest': 'top-down view of dense temperate forest canopy, varied green tree crowns packed together',
    'mountain': 'top-down orthographic view of lavender grey rocky mountain ridges with white snow patches',
    'sand': 'top-down orthographic view of cream desert sand with soft dune ripples',
    'ice': 'top-down orthographic view of pale blue ice sheet with soft cracks and white snow',
    'tropical': 'top-down orthographic view of lush jungle canopy, dense emerald and mint green palm and broadleaf trees',
    'savanna': 'top-down orthographic view of golden savanna grassland with scattered acacia trees',
    'tundra': 'top-down orthographic view of sage and moss tundra with small rocks and frosted lichen',
}


def load_pipe():
    pipe = StableDiffusionXLPipeline.from_pretrained(MODEL, torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config)
    pipe.enable_model_cpu_offload()
    pipe.enable_attention_slicing()
    return pipe


# 나무 그림 (낱개): 선명한 마젠타 배경에 그린 뒤, 마젠타를 투명으로 바꾼다
TREES = {
    'conifer': 'one lone sage green pine tree, tiered triangular conifer shape, small brown trunk, cute flat illustration, centered, single tree only, no circle, no frame, no border',
    'broad': 'a single mint green round broadleaf tree with a brown trunk, cute flat illustration, centered, single object, no circle, no frame, no border',
    'rock': 'a single small grey lilac boulder rock only, no shadow, no ground, no puddle, painterly 3D game art, detailed shading, centered, single object, no circle, no frame, no border',
    'peak': 'a single snowy rocky mountain peak only, grey rock with white snow cap, no trees, no shadow, no ground, painterly 3D game art, centered, single object, no circle, no frame, no border',
    'bush': 'a single round leafy green shrub bush on bare ground, no pot, no planter, no vase, painterly game art, centered, single object, no circle, no frame, no border',
}
TREE_STYLE = 'solid bright magenta background, painterly 3D game art, detailed shading, isolated object, no ground shadow'


def key_background(img, tol=40):
    """가장자리에서 배경색을 찾아 마젠타로 채운다. 나무 안쪽의 같은 색은 건드리지 않는다."""
    from PIL import ImageDraw
    im = img.convert('RGB').copy()
    w, h = im.size
    pts = [(x, 0) for x in range(0, w, 16)] + [(x, h - 1) for x in range(0, w, 16)] + [(0, y) for y in range(0, h, 16)] + [(w - 1, y) for y in range(0, h, 16)]
    # 바깥 가장자리와, 원형 바탕 안쪽의 빈 자리(나무 옆)를 시작점으로 삼는다
    inner = [(int(w * fx), int(h * fy)) for fx, fy in ((.12, .5), (.88, .5), (.2, .25), (.8, .25), (.2, .75), (.8, .75), (.5, .9))]
    for p in pts + inner:
        if im.getpixel(p) != (255, 0, 255):
            ImageDraw.floodfill(im, p, (255, 0, 255), thresh=tol)
    return im


def largest_piece(img):
    """불투명한 덩어리 중 가장 큰 하나만 남긴다 (여러 그루가 섞여 나온 그림을 한 그루로 줄인다)."""
    from collections import deque
    a = np.asarray(img.convert('RGBA')).copy()
    mask = a[..., 3] > 16
    h, w = mask.shape
    seen = np.zeros_like(mask)
    best, best_n = None, 0
    for sy in range(0, h, 4):
        for sx in range(0, w, 4):
            if not mask[sy, sx] or seen[sy, sx]:
                continue
            comp = []
            q = deque([(sy, sx)]); seen[sy, sx] = True
            while q:
                y, x = q.popleft(); comp.append((y, x))
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; q.append((ny, nx))
            if len(comp) > best_n:
                best_n, best = len(comp), comp
    keep = np.zeros_like(mask)
    if best:
        ys, xs = zip(*best); keep[list(ys), list(xs)] = True
    a[..., 3] = np.where(keep, a[..., 3], 0)
    return Image.fromarray(a, 'RGBA')


def magenta_to_alpha(img):
    a = np.asarray(img.convert('RGB')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    magenta = np.minimum(r, b) - g                 # 마젠타일수록 크다
    alpha = 1 - np.clip((magenta - 60) / 60, 0, 1)
    out = np.dstack([a, alpha * 255]).astype(np.uint8)
    im = Image.fromarray(out, 'RGBA')
    bb = im.getbbox()
    return im.crop(bb) if bb else im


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
    names = sys.argv[1:] or list(TILES) + list(TREES)
    os.makedirs(OUT, exist_ok=True)
    pipe = load_pipe()
    for name in names:
        if name in TREES:
            t0 = time.time()
            img = pipe(prompt=TREES[name] + ', ' + TREE_STYLE, negative_prompt=NEG + ', white background, cream background, grove, forest, multiple trees, many trees, pattern, grove, pink, circle, badge, emblem, icon, frame, border, sticker',
                       width=1024, height=1024, num_inference_steps=28, guidance_scale=6.5).images[0]
            out = largest_piece(magenta_to_alpha(key_background(img.resize((512, 512), Image.LANCZOS))))
            os.makedirs(os.path.join(OUT, 'trees'), exist_ok=True)
            out.save(os.path.join(OUT, 'trees', name + '.png'), optimize=True)
            print(f'{name}: {time.time() - t0:.1f}s', flush=True)
            continue
        prompt = TILES[name] + ', ' + STYLE
        t0 = time.time()
        img = pipe(prompt=prompt, negative_prompt=NEG, width=1024, height=1024,
                   num_inference_steps=28, guidance_scale=6.5).images[0]
        img = seamless(img.resize((512, 512), Image.LANCZOS)).convert('RGB')
        img.save(os.path.join(OUT, name + '.png'), optimize=True)
        print(f'{name}: {time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    main()
