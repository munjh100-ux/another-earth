"""파스텔 톤 지형 텍스처 생성기.

외부 그림 자산 없이 코드만으로 만든다. 모든 텍스처는 가로세로로 이어지도록 주기 노이즈를 쓴다.
한 장이 6칸을 덮고 (terrain.js의 TILE_CELLS), 출력은 assets/terrain/tex/ 아래 다섯 장이다:
deep(깊은 바다), shallow(얕은 바다), grass(초원), forest(숲), desert(모래).

실행: python tools/gen_pastel_tex.py
"""
import os
import numpy as np
from PIL import Image, ImageFilter

SIZE = 192          # 한 장의 해상도 (6칸 → 칸당 32px)
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'terrain', 'tex')
rng = np.random.default_rng(20261229)


def periodic_noise(size, period, rs):
    """이어지는 값 노이즈. period는 가로·세로에 들어가는 격자 수."""
    grid = rs.random((period, period))
    xs = np.arange(size) * period / size
    x0 = np.floor(xs).astype(int) % period
    x1 = (x0 + 1) % period
    fx = xs - np.floor(xs)
    fx = fx * fx * (3 - 2 * fx)
    rowsy = np.zeros((size, size))
    for i in range(size):
        y = i * period / size
        y0 = int(np.floor(y)) % period
        y1 = (y0 + 1) % period
        t = y - np.floor(y)
        t = t * t * (3 - 2 * t)
        line0 = grid[y0][x0] * (1 - fx) + grid[y0][x1] * fx
        line1 = grid[y1][x0] * (1 - fx) + grid[y1][x1] * fx
        rowsy[i] = line0 * (1 - t) + line1 * t
    return rowsy


def fbm(size, rs, octaves=((4, .5), (8, .3), (16, .15), (32, .05))):
    acc = np.zeros((size, size))
    for period, amp in octaves:
        acc += periodic_noise(size, period, rs) * amp
    return (acc - acc.min()) / (acc.max() - acc.min() + 1e-9)


def brush(size, rs):
    """붓 결: 한 방향으로 길게 늘린 노이즈 (가로 결과 세로 결을 섞는다)."""
    n = Image.fromarray((rs.random((size, size)) * 255).astype(np.uint8))
    n = n.filter(ImageFilter.GaussianBlur(1.2))
    a = np.asarray(n).astype(float) / 255
    # 이어지게: 가로로 살짝 흐린 노이즈에 주기 노이즈를 곱해 결을 만든다
    stripe = periodic_noise(size, 24, rs)
    return (a * .6 + stripe * .4)


def paint(palette, mottle, grain, rs, dots=None):
    base = fbm(SIZE, rs)
    b = brush(SIZE, rs)
    h, w = base.shape
    img = np.zeros((h, w, 3))
    # 팔레트 두 색 사이를 노이즈로 오간다 (색 얼룩)
    c0, c1, c2 = [np.array(c, float) for c in palette]
    t = np.clip(base * 1.25 - .12, 0, 1)[..., None]
    img = c0 * (1 - t) + c1 * t
    img = img * (1 - .18 * mottle) + c2 * (.18 * mottle)
    # 붓 결과 잔 질감
    img = img * (1 + (b - .5)[..., None] * grain)
    if dots is not None:
        d = rs.random((h, w))
        m = d > (1 - dots)
        img[m] = img[m] * .9 + np.array([255, 255, 255]) * .1
    return np.clip(img, 0, 255).astype(np.uint8)


def save(name, arr):
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(arr, 'RGB').save(os.path.join(OUT, name + '.png'), optimize=True)
    print('wrote', name, arr.shape)


def main():
    rs = np.random.default_rng(7)
    # 깊은 바다: 민트빛 파랑, 깊어 보이는 남청
    save('deep', paint(((98, 170, 196), (120, 186, 206), (70, 140, 176)), .5, .10, rs))
    # 얕은 바다: 밝은 청록, 빛 그물
    save('shallow', paint(((168, 230, 220), (150, 218, 212), (196, 240, 232)), .35, .08, rs, dots=.012))
    # 초원: 연두와 민트 연두, 꽃처럼 밝은 점
    save('grass', paint(((190, 226, 160), (170, 214, 144), (214, 240, 186)), .45, .14, rs, dots=.006))
    # 숲: 조금 짙은 파스텔 녹색
    save('forest', paint(((138, 196, 146), (118, 182, 132), (168, 214, 160)), .5, .16, rs, dots=.004))
    # 모래: 크림과 베이지
    save('desert', paint(((242, 226, 180), (236, 214, 164), (250, 240, 206)), .4, .10, rs))


if __name__ == '__main__':
    main()
