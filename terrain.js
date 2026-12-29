/* 지형 렌더러: 칸 격자 데이터를 4배 해상도로 부드럽게 보간하고, 기후별 바이옴, 얕은 물과 깊은 물, 해안 포말, 지형 명암을 입힌다. */
(function () {
'use strict';
const { W, H } = window.EvoSim;
const S = 6, WS = W * S, HS = H * S;  // 지형 해상도: 칸 하나당 6x6 픽셀로 그려 확대해도 선명하다
const cv = document.createElement('canvas'); cv.width = WS; cv.height = HS;
const cx = cv.getContext('2d'), im = cx.createImageData(WS, HS);
const lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smooth = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// 값 노이즈 (격자 해시를 부드럽게 보간). x는 W에서 이어지고, 같은 입력이면 항상 같은 값이다.
function hash2(ix, iy) { let h = (ix * 374761393 + iy * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(u, v) {
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const wx = i => ((i % W) + W) % W;
  const a = hash2(wx(x0), y0), b = hash2(wx(x0 + 1), y0), cc = hash2(wx(x0), y0 + 1), d = hash2(wx(x0 + 1), y0 + 1);
  return lerp(lerp(a, b, sx), lerp(cc, d, sx), sy);
}
// 세 겹 노이즈: 큰 얼룩, 중간 결, 잔 질감 (0~1)
function fbm(u, v) { return vnoise(u * .09, v * .09) * .55 + vnoise(u * .23 + 7, v * .23 + 3) * .3 + vnoise(u * .57 + 11, v * .57 + 5) * .15; }

// 칸 좌표(u, v)에서 값을 이어서 읽는다. x는 지구처럼 이어지고, y는 극지에서 멈춘다.
function bil(a, u, v) {
  let x0 = Math.floor(u); const fx = u - x0; x0 = ((x0 % W) + W) % W; const x1 = (x0 + 1) % W;
  let y0 = Math.floor(v); const fy = v - y0; y0 = cl(y0, 0, H - 1); const y1 = cl(y0 + 1, 0, H - 1);
  return lerp(lerp(a[y0 * W + x0], a[y0 * W + x1], fx), lerp(a[y1 * W + x0], a[y1 * W + x1], fx), fy);
}

// 지형 텍스처(assets/terrain, 생성 이미지). 모두 읽히기 전에는 기존 색으로 그린다.
const TEX = { ready: false, t: {} }, TILE_CELLS = 6;   // 텍스처 한 장이 덮는 칸 수 (W, H는 3의 배수라서 이음새가 없다)
// 지형 종류 → 타일 파일 (assets/map, tools/gen_map_art.py가 만든다)
const TEX_FILES = { deep: 'sea', shallow: 'shallow', grass: 'grass', forest: 'forest', desert: 'sand', mountain: 'mountain', ice: 'ice', tropical: 'tropical', savanna: 'savanna', tundra: 'tundra' };
const HAS = n => !!TEX.t[n];
function loadTex(name) {
  return new Promise(res => {
    const i = new Image();
    i.onload = () => { try { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); TEX.t[name] = { w: i.width, h: i.height, d: g.getImageData(0, 0, i.width, i.height).data }; } catch (e) { /* 파일로 열면 읽을 수 없다: 기존 색으로 그린다 */ } res(); };
    i.onerror = () => res();
    i.src = 'assets/map/' + TEX_FILES[name] + '.png?v=map1';
  });
}
const TEX_ENABLED = true;  // 바탕 텍스처 (tools/gen_terrain_tex.py, 타일이 이어지도록 가장자리를 섞어 만든 것)
if (TEX_ENABLED) Promise.all(Object.keys(TEX_FILES).map(loadTex)).then(() => { TEX.ready = HAS('grass') && HAS('deep'); lastSim = null; });
// 칸 좌표에서 텍스처 색을 읽는다 (가로·세로로 반복된다)
function texC(name, u, v) {
  const T = TEX.t[name], fx = (((u % TILE_CELLS) + TILE_CELLS) % TILE_CELLS) / TILE_CELLS, fy = (((v % TILE_CELLS) + TILE_CELLS) % TILE_CELLS) / TILE_CELLS;
  const o = (Math.floor(fy * T.h) * T.w + Math.floor(fx * T.w)) * 4;
  return [T.d[o], T.d[o + 1], T.d[o + 2]];
}

let lastSim = null, lastAt = -1e9;
// 지형은 0.3초마다만 새로 그린다(재생 중 프레임 부담을 줄이기 위함)
function paint(sim, fast) {
  const now = performance.now();
  // 빨리 돌릴 때는 지형을 더 드물게 다시 그린다 (한 번에 수십 ms가 걸려 화면이 끊기는 것을 막는다)
  if (sim === lastSim && now - lastAt < (fast ? 1200 : 300)) return cv;
  lastSim = sim; lastAt = now;
  const d = im.data, E = sim.elev, T = sim.temp, M = sim.moist, P = sim.bio[2], C = sim.scar, t = sim.t;
  const anoxic = sim.o2 < .6 ? 1 - sim.o2 / .6 : 0, dim = cl(sim.dim * .5);
  const stp = fast ? 2 : 1;  // 빠르게 돌릴 때는 2x2 칸을 한 번만 계산해 그린다 (비용 약 1/4)
  for (let py = 0; py < HS; py += stp) {
    const v = (py + .5) / S - .5;
    for (let px = 0; px < WS; px += stp) {
      const u = (px + .5) / S - .5;
      const e = bil(E, u, v), tc = bil(T, u, v), m = bil(M, u, v), pl = bil(P, u, v), sc = bil(C, u, v);
      // 기울기: 빛은 북서쪽에서 오고, 가파른 곳은 바위처럼 보인다
      const ex = bil(E, u + .6, v) - bil(E, u - .6, v), ey = bil(E, u, v + .6) - bil(E, u, v - .6);
      let nx = -ex * 7, ny = -ey * 7, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const shade = cl(-nx * .55 - ny * .55 + nz * .62, 0, 1);
      const slope = Math.hypot(ex, ey);
      let c;
      if (e < 0) {
        // 바다: 얕은 청록에서 깊은 남색으로, 등고선 같은 깊이 띠와 물결 결을 넣는다
        const depth = cl(-e * 1.4), sd = Math.sqrt(depth);
        c = TEX.ready ? mix(texC('shallow', u, v), texC('deep', u, v), sd) : mix([128, 214, 204], [16, 56, 96], sd);
        const band = .5 + .5 * Math.cos(-e * 46);
        c = mix(c, [14, 46, 84], band * .07 * (1 - depth * .6));
        const wave = Math.sin(px * .55 + py * .33 + t * .18 + Math.sin(py * .5) * 1.6) * .5 + .5;
        c = mix(c, [210, 240, 236], wave * .09 * (1 - depth * .7));
        c = mix(c, [170, 232, 222], (1 - smooth(-.06, 0, e)) * .45);  // 해안 가까운 밝은 물
        const nz = fbm(u, v);
        c = mix(c, [40, 118, 136], (nz - .5) * .35 * (1 - depth * .5) + .03);  // 깊이 얼룩
        const caus = Math.abs(Math.sin((u * 1.3 + v * .7) * 3.1 + nz * 6 + t * .05));  // 얕은 물의 빛 그물
        c = mix(c, [208, 240, 236], Math.pow(caus, 10) * .16 * (1 - depth));
        c = mix(c, [246, 252, 250], (1 - smooth(0, .012, Math.abs(e + .008 + (nz - .5) * .02))) * .85);  // 해안 포말 띠
        c = mix(c, [226, 240, 244], cl((-6 - tc) / 4) * .9);  // 바다 얼음
        c = mix(c, [120, 166, 96], anoxic * .4);
      } else {
        // 기후에 따른 바이옴
        const wTrop = cl((tc - 18) / 4) * cl((m - .5) * 5);
        const wSav = cl((tc - 12) / 4) * cl((.52 - m) * 6) * cl((m - .28) * 6) * (1 - wTrop);
        const wForest = cl((m - .55) * 4) * cl((tc - 4) / 6) * (1 - wTrop), wDesert = cl((.33 - m) * 5) * cl((tc - 6) / 6), wCold = cl((2 - tc) / 5);
        const tx = (n, fb) => HAS(n) ? texC(n, u, v) : fb;  // 타일이 없으면 색으로 그린다
        let base = tx('grass', [112, 152, 76]);
        base = mix(base, tx('forest', [46, 102, 56]), wForest);
        base = mix(base, tx('tropical', [60, 130, 80]), wTrop);
        base = mix(base, tx('savanna', [196, 184, 110]), wSav);
        base = mix(base, tx('desert', [204, 178, 122]), wDesert);
        base = mix(base, tx('tundra', [138, 150, 124]), wCold);
        // 큰 얼룩으로 초원 색을 살짝 흔든다
        const patch = Math.sin(u * 1.7 + v * .9) * Math.cos(v * 2.3 - u * .4) * .5 + .5;
        const nz = fbm(u, v), fine = vnoise(u * 2.1, v * 2.1);
        base = base.map(x => x * (.9 + .1 * patch + .14 * (nz - .5)) * (.94 + .12 * fine));
        // 식생이 많을수록 흙색을 덮는다
        c = mix([156, 130, 96], base, cl(pl * 1.5 + .15));
        // 가파른 비탈은 바위로
        const rockC = mix(mix([132, 122, 112], [94, 88, 88], cl(e * 1.2)), [72, 68, 72], cl((vnoise(u * 3.3, v * 3.3) - .4) * 1.6) * .5);
        const rock = HAS('mountain') ? mix(texC('mountain', u, v), rockC, .3) : rockC;
        c = mix(c, rock, smooth(.05, .12, slope) * smooth(.22, .42, e));
        c = mix(c, rock, smooth(.42, .7, e));
        c = mix(c, [242, 246, 250], smooth(.7, .95, e + (nz - .5) * .08) * cl(-tc / 8 + .6));  // 높은 산 눈
        // 해변 모래와 해안선 그림자
        c = mix(c, [236, 218, 162], smooth(.035, .0, e) * .85);
        c = mix(c, [44, 74, 62], smooth(.025, 0, e) * .18);
        c = mix(c, [226, 236, 240], cl((-6 - tc) / 4) * .92);  // 얼음 대지
        c = c.map(x => x * (.66 + .6 * shade));  // 북서쪽 빛, 그림자는 짙게
      }
      if (sc > 0) c = mix(c, [42, 24, 20], cl(sc) * .8);
      if (dim > 0) c = mix(c, [40, 34, 32], dim);
      const grain = ((((px * 73856093) ^ (py * 19349663)) >>> 0) % 13) / 12 * 6 - 3;  // 얇은 결 질감
      for (let dy = 0; dy < stp; dy++) for (let dx = 0; dx < stp; dx++) { const o = ((py + dy) * WS + px + dx) * 4; d[o] = c[0] + grain; d[o + 1] = c[1] + grain; d[o + 2] = c[2] + grain; d[o + 3] = 255; }
    }
  }
  cx.putImageData(im, 0, 0);
  return cv;
}
// 지형 종류 분류: 바다는 따로 다루고, 육지는 고도와 기후(기온 °C, 습도 0~1)로 나눈다
function biomeAt(e, tc, m) {
  if (e < 0) return 'sea';
  if (tc < -8 || (e > .8 && tc < 0)) return 'ice';
  if (e > .8) return 'snowpeak';
  if (e > .6) return 'highland';
  if (e > .45) return 'mountain';
  if (tc < 0) return 'tundra';
  if (tc >= 18 && m >= .5) return 'tropical';
  if (tc >= 12 && m >= .28 && m < .52) return 'savanna';
  if (m < .33 && tc >= 6) return 'desert';
  if (m >= .55 && tc >= 4) return 'forest';
  return 'grass';
}
// 간략 지도 색 (지형 종류별)
const BIOME_COLOR = { sea: [120, 186, 200], ice: [236, 242, 246], snowpeak: [246, 246, 250], highland: [196, 192, 206], mountain: [176, 170, 190], tundra: [208, 218, 210], tropical: [96, 176, 116], savanna: [214, 206, 130], forest: [132, 190, 140], grass: [184, 222, 156], desert: [236, 220, 170] };
window.Terrain = { paint, size: { w: WS, h: HS }, biome: biomeAt, BIOME_COLOR };
})();
