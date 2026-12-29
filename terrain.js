/* 지형 렌더러: 칸마다 지형 종류에 맞는 그림 타일을 격자로 배치한다.
   칸 하나는 CELL 픽셀로 그려서 확대해도 선명하다. 고도 차이로 빛과 그늘을 입히고,
   고산은 산 타일 위에 얼음을 얹어 설산처럼 보이게 한다. */
(function () {
'use strict';
const { W, H } = window.EvoSim;
const CELL = 40, WS = W * CELL, HS = H * CELL;   // 칸 하나 = 40x40 픽셀
const cv = document.createElement('canvas'); cv.width = WS; cv.height = HS;
const cx = cv.getContext('2d');
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

// 지형 종류 → 타일 파일 (assets/map, tools/gen_map_art.py가 만든다)
const TEX_FILES = { deep: 'sea', shallow: 'shallow', grass: 'grass', forest: 'forest', desert: 'sand', mountain: 'mountain', ice: 'ice', tropical: 'tropical', savanna: 'savanna', tundra: 'tundra' };
const TEX = {};
function loadTex(name) {
  return new Promise(res => {
    const i = new Image();
    i.onload = () => { TEX[name] = i; res(); };
    i.onerror = () => res();
    i.src = 'assets/map/' + TEX_FILES[name] + '.png?v=grid1';
  });
}
Promise.all(Object.keys(TEX_FILES).map(loadTex)).then(() => { lastSim = null; });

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
// 지형 종류 → 그릴 타일 (가장 아래 한 장, 위에 얹는 한 장과 그 세기)
const TILE_OF = { sea: ['deep'], shallow: ['shallow'], ice: ['ice'], snowpeak: ['mountain', 'ice', .85], highland: ['mountain', 'ice', .35], mountain: ['mountain'], tundra: ['tundra'], tropical: ['tropical'], savanna: ['savanna'], desert: ['desert'], forest: ['forest'], grass: ['grass'] };

// 칸 (x, y)에 타일의 한 조각을 그린다. 원본 타일을 4x4로 나눠 칸마다 다른 조각을 쓴다.
function drawCell(x, y, name, alpha) {
  const img = TEX[name], X = x * CELL, Y = y * CELL;
  if (!img) return false;
  // 원본의 큰 덩어리를 칸에 넓게 펼쳐서(한 칸이 타일의 1/2 조각) 잔무늬가 덜 튀게 한다
  const q = img.width / 2, h = (x * 73 + y * 151) >>> 0;
  const sx = (h % 2) * q, sy = ((h >> 3) % 2) * q;
  cx.globalAlpha = alpha === undefined ? 1 : alpha;
  cx.drawImage(img, sx, sy, q, q, X, Y, CELL, CELL);
  cx.globalAlpha = 1;
  return true;
}
function fillCell(x, y, c) { cx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; cx.fillRect(x * CELL, y * CELL, CELL, CELL); }

let lastSim = null, lastAt = -1e9;
// 지형은 0.3초마다만 새로 그린다(재생 중 프레임 부담을 줄이기 위함). 빨리 돌릴 때는 더 드물게 그린다.
function paint(sim, fast) {
  const now = performance.now();
  if (sim === lastSim && now - lastAt < (fast ? 1200 : 300)) return cv;
  lastSim = sim; lastAt = now;
  const E = sim.elev, T = sim.temp, M = sim.moist;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, e = E[i], tc = T[i], m = M[i];
    let kind = biomeAt(e, tc, m);
    if (kind === 'sea' && e > -.05) kind = 'shallow';          // 해안 가까운 바다는 얕은 물
    const spec = TILE_OF[kind], sea = e < 0;
    if (sea) {
      // 바다는 바탕색 위에 무늬를 옅게 얹는다 (무늬가 진하면 칸마다 번잡해 보인다)
      fillCell(x, y, kind === 'shallow' ? [128, 200, 214] : BIOME_COLOR.sea);
      drawCell(x, y, spec[0], kind === 'shallow' ? .4 : .3);
    } else {
      if (!spec || !drawCell(x, y, spec[0])) fillCell(x, y, BIOME_COLOR[kind] || BIOME_COLOR.grass);
      if (spec && spec[1]) drawCell(x, y, spec[1], spec[2]);    // 고산의 얼음 얹기
      // 칸마다 색을 아주 조금 달리해 단조로움을 줄인다
      const jit = ((x * 37 + y * 91) % 17) / 17 - .5;
      cx.fillStyle = jit > 0 ? `rgba(255,255,240,${jit * .05})` : `rgba(30,50,20,${-jit * .05})`;
      cx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
    // 빛과 그늘: 북서쪽에서 빛이 오고, 경사면은 밝거나 어둡게 입힌다
    if (!sea) {
      const xl = (x + W - 1) % W, xr = (x + 1) % W;
      const dx = E[y * W + xr] - E[y * W + xl], dy = (y < H - 1 ? E[(y + 1) * W + x] : e) - (y > 0 ? E[(y - 1) * W + x] : e);
      const lit = cl(-(dx + dy) * 9, -.45, .45);
      if (lit > 0) { cx.fillStyle = `rgba(255,250,236,${lit * .55})`; cx.fillRect(x * CELL, y * CELL, CELL, CELL); }
      else if (lit < 0) { cx.fillStyle = `rgba(20,24,44,${-lit * .6})`; cx.fillRect(x * CELL, y * CELL, CELL, CELL); }
    }
    // 칸 경계의 얇은 선: 격자로 배치된 느낌을 준다
    if (!sea) { cx.strokeStyle = 'rgba(30,40,50,.08)'; cx.lineWidth = 1; cx.strokeRect(x * CELL + .5, y * CELL + .5, CELL - 1, CELL - 1); }
  }
  // 운석 자국과 먼지
  for (let i = 0; i < W * H; i++) if (sim.scar[i] > 0) { cx.fillStyle = `rgba(42,24,20,${sim.scar[i] * .7})`; cx.fillRect((i % W) * CELL, ((i / W) | 0) * CELL, CELL, CELL); }
  const dim = cl(sim.dim * .5);
  if (dim > 0) { cx.fillStyle = `rgba(40,34,32,${dim})`; cx.fillRect(0, 0, WS, HS); }
  return cv;
}

window.Terrain = { paint, size: { w: WS, h: HS }, biome: biomeAt, BIOME_COLOR, CELL };
})();
