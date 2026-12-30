/* 지형 렌더러 (v10 고해상도 보간 & 연속 수심 그라데이션):
   기존 sim.js/params.js 의 격자 크기(W, H)는 100% 그대로 유지하면서,
   시각적 해상도를 6× 서브샘플링(이선형 보간 + 유기적 해안선 노이즈)하여
   둥글고 자연스러운 해안선·연속 바다 수심 그라데이션·바둑판 느낌 없는 매크로 텍스처를 그린다. */
(function () {
'use strict';
const { W, H } = window.EvoSim;
const CELL = 40;              // 기준 칸 크기
const SUB = 6;                // 시각적 서브픽셀 분할 (6× 해상도)
const WS = W * CELL, HS = H * CELL;
const RW = W * SUB, RH = H * SUB;

const cv = document.createElement('canvas');
cv.width = WS; cv.height = HS;
const cx = cv.getContext('2d');

const hres = document.createElement('canvas');
hres.width = RW; hres.height = RH;
const hx = hres.getContext('2d');
const himg = hx.createImageData(RW, RH);

const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = cl((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// 결정적 해시 & 부드러운 밸류 노이즈
function h2(x, y, s) {
  let h = Math.imul((x | 0) + s * 31, 374761393) ^ Math.imul((y | 0) + s * 17 + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise2(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s);
  const c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
// 가로로 한 바퀴(W칸)를 돌면 같은 값으로 이어지는 노이즈 (지도 끝과 처음이 맞물리도록)
function noisePW(x, y, s, P) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % P) + P) % P, x1 = (((xi + 1) % P) + P) % P;
  const a = h2(x0, yi, s), b = h2(x1, yi, s), c = h2(x0, yi + 1, s), d = h2(x1, yi + 1, s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
// gx: 칸 단위 가로 좌표 (0 ~ W). 한 바퀴가 정확히 주기가 되도록 격자 길이를 정한다.
function nPW(gx, gy, s, f, ox = 0, oy = 0) {
  const P = Math.max(1, Math.round(W * f));
  return noisePW(gx * P / W + ox, gy * f + oy, s, P);
}
function fbmPW(gx, gy, s, f, ox = 0, oy = 0) {
  const oct = [[1, 0.58, 0, 0, 0], [2.13, 0.28, 19, 7.1, -3.7], [4.27, 0.14, 41, -2.3, 5.9]];
  let out = 0;
  for (const [m, a, ds, cx, cy] of oct) {
    const P = Math.max(1, Math.round(W * f * m));
    out += a * noisePW(gx * P / W + ox * m + cx, gy * f * m + oy * m + cy, s + ds, P);
  }
  return out;
}
function fbm2(x, y, s) {
  return noise2(x, y, s) * 0.58 + noise2(x * 2.13 + 7.1, y * 2.13 - 3.7, s + 19) * 0.28 + noise2(x * 4.27 - 2.3, y * 4.27 + 5.9, s + 41) * 0.14;
}

// 가로 주기 경계(구형 지구) 이선형 샘플링
function sampleBilinear(arr, gx, gy) {
  const x = gx - 0.5, y = gy - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const wx0 = ((x0 % W) + W) % W, wx1 = (wx0 + 1) % W;
  const wy0 = cl(y0, 0, H - 1), wy1 = cl(y0 + 1, 0, H - 1);
  const a = arr[wy0 * W + wx0], b = arr[wy0 * W + wx1];
  const c = arr[wy1 * W + wx0], d = arr[wy1 * W + wx1];
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

// 지형 종류 분류 (기존 규칙 유지)
function biomeAt(e, tc, m) {
  if (e < 0) return 'sea';
  if (tc < -8 || (e > 0.8 && tc < 0)) return 'ice';
  if (e > 0.8) return 'snowpeak';
  if (e > 0.6) return 'highland';
  if (e > 0.45) return 'mountain';
  if (tc < 0) return 'tundra';
  if (tc >= 18 && m >= 0.5) return 'tropical';
  if (tc >= 12 && m >= 0.28 && m < 0.52) return 'savanna';
  if (m < 0.33 && tc >= 6) return 'desert';
  if (m >= 0.55 && tc >= 4) return 'forest';
  return 'grass';
}

// 간략 지도 색 & 연속 블렌딩 팔레트
const BIOME_COLOR = {
  sea: [76, 178, 204],
  ice: [226, 239, 248],
  snowpeak: [242, 247, 252],
  highland: [164, 160, 154],
  mountain: [148, 140, 130],
  tundra: [158, 186, 174],
  tropical: [68, 158, 80],
  savanna: [198, 186, 98],
  forest: [82, 148, 70],
  grass: [126, 186, 88],
  desert: [226, 198, 132]
};

// 부드러운 연속 수심 바다 색상 (거품 -> 얕은 청록 -> 연안 틸블루 -> 깊은 사파이어)
const C_FOAM = [232, 250, 252];
const C_SHALLOW = [82, 204, 214];
const C_COAST = [46, 152, 196];
const C_MID = [30, 108, 168];
const C_DEEP = [17, 62, 118];
const C_ABYSS = [11, 42, 86];

function oceanColor(d, nMacro, nRip) {
  let c;
  if (d < 0.011) {
    c = mix3(C_FOAM, C_SHALLOW, smooth(0.002, 0.011, d));
  } else if (d < 0.052) {
    c = mix3(C_SHALLOW, C_COAST, smooth(0.011, 0.052, d));
  } else if (d < 0.13) {
    c = mix3(C_COAST, C_MID, smooth(0.052, 0.13, d));
  } else if (d < 0.25) {
    c = mix3(C_MID, C_DEEP, smooth(0.13, 0.25, d));
  } else {
    c = mix3(C_DEEP, C_ABYSS, smooth(0.25, 0.42, d));
  }
  // 미세한 해류·수면 명암 (바둑판 느낌 제거)
  const mod = (nMacro - 0.5) * 14 + (nRip - 0.5) * 8;
  return [cl(c[0] + mod, 0, 255), cl(c[1] + mod, 0, 255), cl(c[2] + mod * 1.1, 0, 255)];
}

// 부드러운 연속 육지 색상 (온도·습도·고도에 따라 경계 없이 자연스럽게 섞임)
const C_SAND = [230, 206, 146];
const C_DESERT = [224, 194, 128];
const C_SAVANNA = [196, 184, 98];
const C_GRASS = [128, 188, 92];
const C_FOREST = [86, 148, 72];
const C_TROPIC = [62, 146, 76];
const C_TUNDRA = [166, 190, 180];
const C_ICE = [228, 240, 248];
const C_ROCK = [148, 140, 130];
const C_HIGH = [170, 166, 162];
const C_SNOW = [242, 247, 252];

function landColor(e, tc, m, nMacro, nDetail) {
  // 기본 초원~사막~숲 습도 블렌딩
  let c = mix3(C_DESERT, C_SAVANNA, smooth(0.22, 0.42, m));
  c = mix3(c, C_GRASS, smooth(0.36, 0.56, m));
  c = mix3(c, C_FOREST, smooth(0.52, 0.72, m));
  // 열대 우림 기색
  const tropW = smooth(15, 22, tc) * smooth(0.46, 0.68, m);
  c = mix3(c, C_TROPIC, tropW * 0.65);
  // 툰드라·설원 온도 블렌딩
  const tunW = 1 - smooth(-4, 6, tc);
  c = mix3(c, C_TUNDRA, tunW);
  const iceW = 1 - smooth(-12, -4, tc);
  c = mix3(c, C_ICE, iceW);
  // 산지·고원·설산 고도 블렌딩
  const mtnW = smooth(0.36, 0.54, e);
  c = mix3(c, C_ROCK, mtnW);
  const hiW = smooth(0.56, 0.74, e);
  c = mix3(c, C_HIGH, hiW);
  const snW = smooth(0.74, 0.88, e);
  c = mix3(c, C_SNOW, snW);
  // 따뜻한 해안 모래사장 림 (추운 지역 제외)
  const warm = smooth(0, 8, tc);
  const beach = (1 - smooth(0.0, 0.032, e)) * warm * (1 - mtnW);
  c = mix3(c, C_SAND, beach * 0.92);
  // 매크로 햇빛·음영 및 미세 질감 변조 (바둑판 반복 느낌 제거)
  const sunPatch = (nMacro - 0.5) * 20;
  const micro = (nDetail - 0.5) * 9;
  return [
    cl(c[0] + sunPatch + micro, 0, 255),
    cl(c[1] + sunPatch * 0.95 + micro, 0, 255),
    cl(c[2] + sunPatch * 0.65 + micro * 0.8, 0, 255)
  ];
}

// 사전 계산 PNG 패턴 캐시 (바둑판 반복을 줄이도록 오프셋 블렌딩)
let patCache = null;
function getPatterns() {
  const S = window.Sprites;
  if (!S || !S.tile('grass')) return null;
  if (patCache) return patCache;
  const mk = (key, scale) => {
    const img = S.tile(key);
    if (!img) return null;
    const pcv = document.createElement('canvas');
    const sz = Math.round(scale);
    pcv.width = sz; pcv.height = sz;
    const pg = pcv.getContext('2d');
    pg.imageSmoothingEnabled = true;
    pg.drawImage(img, 0, 0, sz, sz);
    return cx.createPattern(pcv, 'repeat');
  };
  patCache = {
    grass: mk('grass', CELL * 1.45),
    desert: mk('desert', CELL * 1.55),
    snow: mk('snow', CELL * 1.6),
    ocean: mk('ocean_w', CELL * 1.9),
    deep: mk('deep', CELL * 2.2)
  };
  return patCache;
}

let lastSim = null, lastAt = -1e9;
function paint(sim, fast) {
  const now = performance.now();
  if (sim === lastSim && now - lastAt < (fast ? 1200 : 400)) return cv;
  lastSim = sim; lastAt = now;

  const E = sim.elev, T = sim.temp, M = sim.moist;
  const data = himg.data;

  // 1단계: 고해상도(SUB=6) 이선형 보간 높이장 & 유기적 노이즈 필드 생성
  const eField = new Float32Array(RW * RH);
  for (let py = 0; py < RH; py++) {
    const gy = (py + 0.5) / SUB;
    for (let px = 0; px < RW; px++) {
      const gx = (px + 0.5) / SUB;
      const baseE = sampleBilinear(E, gx, gy);
      // 해안선 근처에 부드러운 유기적 굴곡을 더해 격자 계단을 제거
      const warp = (fbmPW(gx, gy, 17, 0.72) - 0.5) * 0.055;
      const fine = (nPW(gx, gy, 53, 2.1, 3.1, -1.7) - 0.5) * 0.018;
      eField[py * RW + px] = baseE + (Math.abs(baseE) < 0.28 ? warp + fine : fine * 0.8);
    }
  }

  // 2단계: 픽셀별 연속 수심 바다 / 연속 바이옴 육지 / 북서쪽 햇빛 음영 계산
  for (let py = 0; py < RH; py++) {
    const gy = (py + 0.5) / SUB;
    const py0 = cl(py - 1, 0, RH - 1), py1 = cl(py + 1, 0, RH - 1);
    for (let px = 0; px < RW; px++) {
      const gx = (px + 0.5) / SUB;
      const idx = py * RW + px;
      const e = eField[idx];
      const tc = sampleBilinear(T, gx, gy);
      const m = sampleBilinear(M, gx, gy);
      const nMacro = fbmPW(gx, gy, 91, 0.28, 11.3, 4.7);
      const nDetail = nPW(gx, gy, 137, 1.85);

      let rgb;
      if (e < 0) {
        const nRip = Math.sin(gy * 3.4 + fbmPW(gx, gy, 77, 0.55) * 5.2) * 0.5 + 0.5;
        rgb = oceanColor(-e, nMacro, nRip);
        // 육지 근처 은은한 얕은 해안 하이라이트
        if (e > -0.022 && (py % 2 === 0 || px % 2 === 0)) {
          const foam = (1 - smooth(0.0, 0.022, -e)) * (0.28 + 0.22 * Math.sin(gx * 4.5 + gy * 3.8));
          rgb = mix3(rgb, C_FOAM, foam);
        }
      } else {
        rgb = landColor(e, tc, m, nMacro, nDetail);
        // v11 방향성 힐셰이드 (북서쪽 따뜻한 햇빛 / 남동쪽 차분한 그림자 & 산악 골짜기 입체감)
        const px0 = (px + RW - 1) % RW, px1 = (px + 1) % RW;
        const dx = eField[py * RW + px1] - eField[py * RW + px0];
        const dy = eField[py1 * RW + px] - eField[py0 * RW + px];
        const slope = Math.hypot(dx, dy);
        // 정규화된 북서 광원 내적 근사
        const lit = cl(-(dx * 0.78 + dy * 0.62) * 32, -0.44, 0.42);
        if (lit > 0.015) {
          rgb = mix3(rgb, [255, 248, 214], lit * 0.50);
        } else if (lit < -0.015) {
          rgb = mix3(rgb, [24, 34, 62], -lit * 0.54);
        }
        // 급경사·산악 골짜기 앰비언트 오클루전
        if (e > 0.35) {
          const ao = cl((e - 0.35) * 0.25 + slope * 1.4, 0, 0.18);
          rgb = mix3(rgb, [34, 42, 64], ao * 0.45);
        }
        // 따뜻한 파스텔 배경 조화 글레이즈
        rgb = mix3(rgb, [240, 234, 218], 0.08);
      }

      const o = idx * 4;
      data[o] = rgb[0] | 0;
      data[o + 1] = rgb[1] | 0;
      data[o + 2] = rgb[2] | 0;
      data[o + 3] = 255;
    }
  }
  hx.putImageData(himg, 0, 0);

  // 3단계: WS×HS 캔버스에 고품질 보간으로 출력
  cx.save();
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(hres, 0, 0, WS, HS);

  // 4단계: 실제 PNG 텍스처를 저채도·오프셋으로 은은하게 겹쳐 바둑판 반복 없는 라그나로크 질감 부여
  const pats = getPatterns();
  if (pats) {
    cx.globalCompositeOperation = 'soft-light';
    if (pats.ocean) {
      cx.globalAlpha = 0.16;
      cx.fillStyle = pats.ocean;
      cx.fillRect(0, 0, WS, HS);
    }
    if (pats.grass) {
      cx.globalAlpha = 0.14;
      cx.fillStyle = pats.grass;
      cx.fillRect(0, 0, WS, HS);
    }
    cx.globalCompositeOperation = 'source-over';
    cx.globalAlpha = 1;
  }

  // 5단계: 해안선 매크로 반사광 & 대륙 외곽 살짝 부드럽게 마감
  // 운석 자국 및 먼지
  for (let i = 0; i < W * H; i++) {
    if (sim.scar[i] > 0) {
      const sx = ((i % W) + 0.5) * CELL, sy = (((i / W) | 0) + 0.5) * CELL;
      const g = cx.createRadialGradient(sx, sy, CELL * 0.08, sx, sy, CELL * 0.72);
      g.addColorStop(0, `rgba(48,26,20,${(sim.scar[i] * 0.72).toFixed(3)})`);
      g.addColorStop(1, 'rgba(48,26,20,0)');
      cx.fillStyle = g;
      cx.beginPath(); cx.arc(sx, sy, CELL * 0.72, 0, Math.PI * 2); cx.fill();
    }
  }
  const dim = cl(sim.dim * 0.5);
  if (dim > 0) {
    cx.fillStyle = `rgba(36,30,32,${dim.toFixed(3)})`;
    cx.fillRect(0, 0, WS, HS);
  }
  cx.restore();
  return cv;
}

// 실시간 바다 반짝임과 부드러운 해안 파도 애니메이션 (미확대 화면에서도 자연스럽게)
function paintWaterAnim(ctx, sim, w, h, tSec) {
  const E = sim.elev, T = sim.temp, M = sim.moist;
  const cw = w / W;
  const dot = Math.max(1.2, cw / 15);
  ctx.save();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, e = E[i];
      const ph = h2(x, y, 211) * 6.2832;
      if (e < 0) {
        const pulse = Math.sin(tSec * 1.9 + ph);
        if (e > -0.065) {
          // 얕은 바다: 부드러운 잔물결 하이라이트
          if (pulse > 0.3) {
            const sx = (x + 0.22 + h2(x, y, 223) * 0.56) * cw;
            const sy = (y + 0.22 + h2(x, y, 229) * 0.56 + Math.sin(tSec * 1.4 + ph) * 0.05) * cw;
            ctx.fillStyle = `rgba(235,254,255,${((pulse - 0.3) * 0.55).toFixed(2)})`;
            ctx.beginPath();
            ctx.ellipse(sx, sy, cw * 0.24, dot * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // 깊은 바다: 은은한 십자 반짝임 & 잔잔한 너울선
          if (pulse > 0.86) {
            const sx = (x + 0.2 + h2(x, y, 239) * 0.6) * cw;
            const sy = (y + 0.2 + h2(x, y, 241) * 0.6) * cw;
            const a = ((pulse - 0.86) * 3.8).toFixed(2);
            ctx.fillStyle = `rgba(218,244,255,${a})`;
            ctx.fillRect(sx - dot * 1.2, sy - dot * 0.3, dot * 2.4, dot * 0.6);
            ctx.fillRect(sx - dot * 0.3, sy - dot * 1.2, dot * 0.6, dot * 2.4);
          }
        }
      } else {
        if (T[i] < -2 && h2(x, y, 263) > 0.74) {
          const sx = (x + ((tSec * 0.10 + h2(x, y, 269)) % 1)) * cw;
          const sy = (y + ((tSec * 0.20 + h2(x, y, 271)) % 1)) * cw;
          ctx.fillStyle = 'rgba(240,250,255,0.58)';
          ctx.beginPath(); ctx.arc(sx, sy, dot * 0.55, 0, Math.PI * 2); ctx.fill();
        } else if (M[i] < 0.3 && T[i] >= 12 && h2(x, y, 277) > 0.80) {
          const g = Math.sin(tSec * 1.8 + ph);
          if (g > 0.65) {
            const dx = (x + 0.25 + h2(x, y, 281) * 0.5) * cw;
            const dy = (y + 0.25 + h2(x, y, 283) * 0.5) * cw;
            ctx.fillStyle = `rgba(255,236,174,${((g - 0.65) * 1.8).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(dx, dy, dot * 0.6, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
  }
  ctx.restore();
}

// 나라의 표시 중심: 자기 영토 칸 중 영토 무게중심에 가장 가까운 칸 (수도 칸은 게임 로직에 그대로 둔다)
function nationAnchor(c, sim) {
  const cells = (c.cells || []).filter(i => sim.elev[i] > 0);
  if (!cells.length) return c.capital;
  let sx = 0, sy = 0;
  for (const i of cells) { sx += i % W; sy += (i / W) | 0; }
  const mx = sx / cells.length, my = sy / cells.length;
  let best = cells[0], bd = Infinity;
  for (const i of cells) {
    const dx = i % W - mx, dy = ((i / W) | 0) - my, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

window.Terrain = {
  paint,
  paintWaterAnim,
  nationAnchor,
  invalidate: () => { lastSim = null; patCache = null; },
  size: { w: WS, h: HS },
  biome: biomeAt,
  BIOME_COLOR,
  CELL,
  SUB
};
})();
