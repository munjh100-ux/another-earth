"""지형 텍스처(바다·초원·숲·사막)를 SDXL로 만든다. 가장자리가 이어지도록(타일 반복용) 합성곱 패딩을 원형으로 바꾼다.

사용: tools/.venv/Scripts/python.exe tools/gen_terrain.py
결과: assets/terrain/<이름>.png (128x128, 픽셀 아트 질감)
"""
import pathlib, time
import torch
from PIL import Image
from diffusers import StableDiffusionXLPipeline

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = ROOT / "tools" / "models" / "sdxl-base"
LORA = ROOT / "tools" / "models" / "pixel-art-xl"
OUT = ROOT / "assets" / "terrain"
TEX = 128
NEG = ("white background, empty background, single object, sprite, icon, isolated object, border, frame, text, "
       "perspective, horizon, blurry, photo, 3d render, vignette, dark corners, grid lines")
PROMPTS = {
    "deep": "top-down view of deep blue ocean water filling the entire frame, dark navy and teal, gentle wave texture, seamless repeating pattern, pixel art",
    "shallow": "top-down view of clear turquoise shallow sea water filling the entire frame, sandy seabed visible, light ripples, seamless repeating pattern, pixel art",
    "grass": "top-down view of lush green grass meadow filling the entire frame, many grass blades, seamless repeating pattern, pixel art",
    "forest": "top-down view of dense green forest canopy filling the entire frame, many round tree crowns touching each other, seamless repeating pattern, pixel art",
    "desert": "top-down view of golden sand dunes filling the entire frame, wind ripples, beige and ochre, seamless repeating pattern, pixel art",
}


def to_tile(img):
    small = img.convert("RGB").resize((TEX, TEX), Image.BOX)
    return small.quantize(colors=24, method=Image.Quantize.MEDIANCUT).convert("RGB")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    pipe = StableDiffusionXLPipeline.from_pretrained(str(BASE), dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.to("cuda"); pipe.enable_attention_slicing(); pipe.vae.enable_slicing()  # 질감은 LoRA 없이 기본 모델로 만든다 (LoRA는 흰 배경 사물을 만들기 쉬움)
    for m in list(pipe.unet.modules()) + list(pipe.vae.modules()):   # 원형 패딩: 왼쪽과 오른쪽, 위와 아래가 이어진다
        if isinstance(m, torch.nn.Conv2d):
            m.padding_mode = "circular"
    for name, text in PROMPTS.items():
        t0 = time.time()
        gen = torch.Generator("cpu").manual_seed(sum(map(ord, name)))
        img = pipe(prompt=text, negative_prompt=NEG, width=768, height=768, num_inference_steps=25,
                   guidance_scale=7.0, generator=gen).images[0]
        to_tile(img).save(OUT / f"{name}.png")
        print(f"{name} {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
