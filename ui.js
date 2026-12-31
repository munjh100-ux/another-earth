(function () {
'use strict';
const { Sim, W, H, N, cellDist, josa } = window.EvoSim;
if (window.Sprites) window.Sprites.setOnReady(() => { if (window.Terrain && Terrain.invalidate) Terrain.invalidate(); propsAt = -1e9; dirty = true; });
const $ = id => document.getElementById(id);
// 외부 그림 자산을 쓰지 않는다. 모든 그림은 코드로 그리고, 자산 요청은 '그림 없음'을 돌려준다.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 속도 단계 (숫자는 초당 진행하는 햇수). 기본은 1년씩.
const SPEEDS = [[0, '멈춤'], [0.25, '느리게 (4초에 1년)'], [1, '1년씩'], [5, '5년씩'], [10, '10년씩']];  // 값은 초당 흐르는 햇수
// 시나리오 속도: 값은 초당 흐르는 달 수 (12달 = 1년). 1개월씩은 누를 때마다 한 달을 넘기는 수동 버튼
const SCN_SPEEDS = [[0, '멈춤'], [0.25, '느리게 (4초에 1개월)'], [1, '1초에 1개월']];
const scnActive = () => !!(sim && sim.scenario && sim.civ);
function buildSpeedButtons() {
  const list = scnActive() ? SCN_SPEEDS : SPEEDS;
  $('speed').innerHTML = list.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('') +
    (scnActive() ? '<button data-step="1" title="누를 때마다 한 달씩 넘깁니다">1개월씩</button>' : '');
}
const YEAR_SPEEDS = [0.25, 1, 5, 10];  // 연도 속도: 문명 단계에서 초당 0.25·1·5·10년씩 흐른다 (사건은 10년마다 계산된다)
let sim, speed = 1, lastSpeed = 1, layer = 'land', view = 'art', tab = 'log', aim = null, slowUntil = 0, acc = 0, last = 0, seenLog = 0, dirty = true, paneAt = 0, ended = '', hoverCell = -1, treeHits = [];

// 문명 단계는 기원전·서기 연도로 표시한다
const yearLabel = y => y < 0 ? `기원전 ${-y}년` : `서기 ${y}년`;
// 문명 단계 지도: 영토, 국경선, 집과 수도, 이름표
function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
// 나라가 많을수록 깃발과 집을 작게 그린다 (여덟 나라까지는 그대로)
// 시대별(석기·농경·청동기·철기·중세·산업·우주) + 인구 규모에 따른 9단계 귀여운 도트 도시 스프라이트
// 불가사의 미니 도트 랜드마크 스프라이트 (civ.js의 WONDERS 6종 대응)
const WONDER_SPRITES = {};
function getWonderSprite(kind) {
  if (WONDER_SPRITES[kind]) return WONDER_SPRITES[kind];
  const sp = mkPixelSprite(14, 14, px => {
    px(2, 11, 'rgba(18,16,12,0.34)', 10, 2);
    if (kind === 'wall') {
      // 긴 성벽: 돌 성벽과 탑
      px(1, 7, '#6b6762', 12, 4); px(2, 6, '#b8b2a6', 10, 4);
      px(2, 4, '#6b6762', 3, 7); px(9, 4, '#6b6762', 3, 7);
      px(2, 4, '#d1ccc0', 1, 1); px(4, 4, '#d1ccc0', 1, 1); px(9, 4, '#d1ccc0', 1, 1); px(11, 4, '#d1ccc0', 1, 1);
    } else if (kind === 'library') {
      // 대도서관: 둥근 상아색 돔 + 기둥
      px(2, 10, '#857d70', 10, 2); px(3, 6, '#f2ead8', 8, 4);
      px(4, 7, '#8f8472', 1, 3); px(7, 7, '#8f8472', 1, 3); px(9, 7, '#8f8472', 1, 3);
      px(3, 4, '#c7a04a', 8, 2); px(5, 3, '#f2cf72', 4, 2);
    } else if (kind === 'cathedral') {
      // 대성당: 높은 첨탑과 황금 십자가
      px(3, 7, '#5c606e', 8, 5); px(4, 8, '#cfd4de', 6, 4);
      px(5, 3, '#5c606e', 4, 5); px(6, 4, '#e3e8f0', 2, 4);
      px(6, 0, '#f2cf72', 1, 3); px(5, 1, '#f2cf72', 3, 1);
    } else if (kind === 'observatory') {
      // 천문대: 남색 & 황동 천체 돔
      px(3, 8, '#283952', 8, 4); px(4, 9, '#d9b55d', 6, 2);
      px(3, 4, '#3b5880', 8, 4); px(5, 3, '#6d99cc', 4, 2);
      px(8, 2, '#f5e2ad', 3, 2); // 망원경
    } else if (kind === 'station') {
      // 우주 정거장: 빛나는 시안 스파이어
      px(6, 1, '#6ce6f5', 2, 10); px(2, 5, '#c7f8ff', 10, 2);
      px(4, 4, '#30859e', 6, 4); px(5, 5, '#e6fdff', 4, 2);
    } else {
      // 거대한 신전 (피라미드)
      px(1, 9, '#7a5926', 12, 3); px(2, 9, '#e0b85a', 10, 2);
      px(3, 6, '#7a5926', 8, 3); px(4, 6, '#ecc970', 6, 3);
      px(5, 3, '#f7df8f', 4, 3); px(6, 1, '#fff5cc', 2, 2);
    }
  });
  WONDER_SPRITES[kind] = sp;
  return sp;
}

const CITY_SPRITES = {};
function getCitySprite(tier) {
  if (CITY_SPRITES[tier]) return CITY_SPRITES[tier];
  const s = mkPixelSprite(20, 18, px => {
    px(3, 15, 'rgba(12,18,24,0.34)', 14, 2); // 그림자
    if (tier === 0) {
      // 0: 석기 - 모닥불과 작은 천막
      px(3, 10, '#4f3a26', 7, 5); px(4, 9, '#8c6642', 5, 6); px(5, 8, '#c79b69', 3, 2);
      px(5, 12, '#2d1f14', 2, 3);
      // 모닥불
      px(12, 13, '#5c3c24', 5, 2); px(13, 11, '#ff7d29', 3, 3); px(14, 10, '#ffe159', 1, 2);
    } else if (tier === 1) {
      // 1: 신석기 움막 마을
      px(2, 9, '#4c3824', 7, 6); px(3, 8, '#c99f57', 5, 3); px(3, 11, '#e0c692', 5, 4); px(5, 13, '#4a2e19', 2, 2);
      px(10, 8, '#4c3824', 8, 7); px(11, 7, '#d4ab62', 6, 3); px(11, 10, '#e8d09e', 6, 5); px(13, 12, '#4a2e19', 2, 3);
    } else if (tier === 2) {
      // 2: 농경 마을 (초가집 + 황금 밭)
      px(2, 12, '#b89432', 6, 3); px(3, 12, '#ebd165', 4, 1); px(3, 14, '#ebd165', 4, 1);
      px(8, 7, '#4c3824', 9, 8); px(7, 8, '#cfa24e', 11, 2); px(8, 6, '#e0b865', 9, 2);
      px(9, 10, '#f0e2c2', 7, 5); px(11, 12, '#5e3c22', 2, 3); px(14, 11, '#ffe58f', 1, 2);
    } else if (tier === 3) {
      // 3: 청동기 목책 요새 + 청동 지붕 회관
      px(2, 10, '#4f351e', 16, 5); px(2, 9, '#8c5d32', 2, 6); px(16, 9, '#8c5d32', 2, 6);
      px(4, 10, '#a67444', 12, 5); px(8, 12, '#3d2815', 4, 3);
      px(5, 5, '#3b574d', 10, 5); px(6, 4, '#5fb09b', 8, 2); px(7, 6, '#e8dcc0', 6, 3);
    } else if (tier === 4) {
      // 4: 철기 고전 석조 신전/도시
      px(3, 13, '#6e6a64', 14, 2);
      px(4, 7, '#dbd6ce', 12, 6);
      px(5, 8, '#87837d', 2, 5); px(9, 8, '#87837d', 2, 5); px(13, 8, '#87837d', 2, 5);
      px(3, 6, '#b84f3b', 14, 2); px(5, 4, '#d96b52', 10, 2); px(8, 3, '#e88b70', 4, 1);
      px(9, 10, '#3a2b22', 2, 3);
    } else if (tier === 5) {
      // 5: 중세 석조 성채 + 탑 + 깃발
      px(2, 6, '#383f4d', 4, 9); px(14, 6, '#383f4d', 4, 9);
      px(3, 7, '#a8b0bd', 2, 8); px(15, 7, '#a8b0bd', 2, 8);
      px(2, 5, '#c4ccd6', 1, 1); px(4, 5, '#c4ccd6', 1, 1); px(14, 5, '#c4ccd6', 1, 1); px(16, 5, '#c4ccd6', 1, 1);
      px(5, 8, '#8e97a6', 10, 7); px(6, 7, '#b5bec9', 8, 3);
      px(8, 11, '#2b241d', 4, 4); px(9, 12, '#42362b', 2, 3); // 성문
      // 가운데 높은 탑 & 금빛 깃발
      px(7, 3, '#383f4d', 6, 6); px(8, 4, '#d1d8e0', 4, 4);
      px(9, 0, '#6e5220', 1, 4); px(10, 1, '#f2cf72', 3, 2);
    } else if (tier === 6) {
      // 6: 산업화 붉은 벽돌 공장 + 굴뚝 + 시계탑
      px(13, 2, '#403c3a', 3, 13); px(14, 2, '#69625e', 1, 13); // 굴뚝
      px(14, 0, '#d8dde0', 3, 2); px(16, 1, '#eef2f5', 2, 1); // 연기
      px(2, 8, '#6e342c', 12, 7); px(3, 9, '#a64d3e', 10, 6);
      px(3, 7, '#4f5a66', 4, 2); px(8, 7, '#4f5a66', 4, 2); // 톱니 지붕
      px(4, 11, '#ffe184', 2, 2); px(7, 11, '#ffe184', 2, 2); px(10, 11, '#ffe184', 2, 2);
      px(6, 4, '#474340', 4, 5); px(7, 5, '#f2ede1', 2, 2); // 시계탑
    } else if (tier === 7) {
      // 7: 현대 유리 마천루 스카이라인
      px(2, 6, '#233b52', 5, 9); px(3, 7, '#4982ad', 3, 7);
      px(7, 2, '#1d3247', 6, 13); px(8, 3, '#5da3d6', 4, 11);
      px(13, 5, '#233b52', 5, 10); px(14, 6, '#4c8ebf', 3, 8);
      // 창문 불빛
      for (let y = 4; y <= 12; y += 2) { px(9, y, '#fff3b8', 1, 1); px(11, y, '#b8e8ff', 1, 1); }
      px(4, 8, '#fff3b8', 1, 1); px(4, 11, '#fff3b8', 1, 1); px(15, 8, '#fff3b8', 1, 1); px(15, 11, '#b8e8ff', 1, 1);
      px(9, 0, '#9bd7ff', 2, 2); // 안테나
    } else {
      // 8: 우주/미래 에코 돔 & 빛나는 스파이어
      px(9, 0, '#78f0ff', 2, 6); px(8, 2, '#c7fbff', 4, 1);
      px(3, 8, '#29485e', 14, 7); px(4, 7, '#3fa8bf', 12, 8);
      px(5, 6, '#6ce2f0', 10, 4); px(7, 5, '#b8faff', 6, 2);
      px(6, 11, '#ffe699', 8, 2); // 따뜻한 황금 도시 불빛
      px(3, 13, '#4fc98a', 4, 2); px(13, 13, '#4fc98a', 4, 2); // 에코 녹지
    }
  });
  CITY_SPRITES[tier] = s;
  return s;
}

function cityTierOf(c) {
  const t = c.tech || 0, pop = c.pop || 0;
  if (t <= 0) return pop >= 55 ? 1 : 0;
  if (t === 1) return 2;
  if (t === 2) return 3;
  if (t === 3) return 4;
  if (t === 4) return 5;
  if (t === 5) return pop >= 420 ? 7 : 6;
  return 8;
}

// 국가별 고유 문장(크레스트) 깃발: 8가지 기하학 도트 문장
const CREST_CACHE = {};
function getNationCrest(c) {
  const bHue = Math.round(((c.hue || 0) % 360) / 15) * 15;
  const emb = (c.id || 0) % 8;
  const key = bHue + '_' + emb;
  if (CREST_CACHE[key]) return CREST_CACHE[key];
  const sp = mkPixelSprite(9, 13, px => {
    px(1, 0, '#5e4621', 1, 13); px(1, 0, '#f2cf72', 1, 2); // 깃대 + 금빛 꼭지
    px(2, 1, '#1b1408', 7, 7); // 외곽선
    px(2, 2, `hsl(${bHue}, 74%, 52%)`, 6, 5); // 나라 색 깃발
    px(6, 7, `hsl(${bHue}, 74%, 52%)`, 1, 1); // 제비꼬리/포인트
    const ic = '#fff5d4';
    if (emb === 0) { px(4, 3, ic, 2, 2); px(4, 2, ic, 2, 1); px(3, 4, ic, 4, 1); } // 별
    else if (emb === 1) { px(4, 3, ic, 2, 3); px(3, 4, ic, 4, 1); } // 십자/태양
    else if (emb === 2) { px(4, 2, ic, 2, 1); px(3, 3, ic, 4, 3); px(4, 6, ic, 2, 1); } // 다이아
    else if (emb === 3) { px(3, 3, ic, 4, 3); px(4, 5, '#1b1408', 2, 1); } // 방패
    else if (emb === 4) { px(3, 5, ic, 4, 1); px(3, 3, ic, 1, 2); px(6, 3, ic, 1, 2); px(4, 4, ic, 2, 1); } // 왕관
    else if (emb === 5) { px(3, 5, ic, 2, 1); px(5, 3, ic, 2, 1); px(4, 4, ic, 2, 1); } // 파도
    else if (emb === 6) { px(4, 2, ic, 2, 4); px(5, 3, ic, 2, 2); } // 잎사귀
    else { px(3, 2, ic, 1, 1); px(6, 2, ic, 1, 1); px(4, 4, ic, 2, 2); } // 갈매기/날개
  });
  CREST_CACHE[key] = sp;
  return sp;
}

// 수도 위 귀여운 도트 감정/상태 말풍선
function drawStatusBubble(x, y, cw, c) {
  let kind = null;
  if (c.blight > 0) kind = 'sweat';
  else if (c.golden > 0) kind = 'heart';
  else if (sim.civ && sim.civ.list.some(o => o.alive && o.id !== c.id && sim.civ.border(c, o.id).length > 0)) kind = 'sword';
  else if ((c.stab || 0) >= 76) kind = 'star';
  if (!kind) return;
  // 멀리서 볼 때는 주요 상태(황금기·가뭄)만 남겨 깔끔하게 유지 (LOD)
  if (vz < 1.15 && kind === 'star') return;

  const bob = Math.sin(performance.now() / 360 + (c.id || 0) * 1.3) * Math.max(1.5, cw * 0.08);
  const bw = Math.min(28, Math.max(11, Math.round(cw * 0.42))), bh = Math.min(24, Math.max(10, Math.round(cw * 0.36)));
  const bx = Math.round(x - bw / 2), by = Math.round(y - cw * 1.15 - bh * 0.65 + bob);

  mx.save();
  mx.imageSmoothingEnabled = false;
  mx.fillStyle = 'rgba(255, 250, 236, 0.94)';
  mx.strokeStyle = '#3a2d18';
  mx.lineWidth = Math.max(1, cw * 0.045);
  mx.fillRect(bx, by, bw, bh);
  mx.strokeRect(bx, by, bw, bh);
  // 꼬리
  mx.fillStyle = 'rgba(255, 250, 236, 0.94)';
  mx.fillRect(Math.round(x - 1.5), by + bh - 1, 3, 3);

  const cx0 = Math.round(x), cy0 = Math.round(by + bh / 2);
  const u = Math.max(1, Math.round(bw / 6));
  if (kind === 'heart') {
    mx.fillStyle = '#e85d75';
    mx.fillRect(cx0 - u, cy0 - u, u, u); mx.fillRect(cx0 + 1, cy0 - u, u, u);
    mx.fillRect(cx0 - u, cy0, u * 2 + 1, u); mx.fillRect(cx0, cy0 + u, u, u);
  } else if (kind === 'sweat') {
    mx.fillStyle = '#5bb5eb';
    mx.fillRect(cx0, cy0 - u, u, u * 2); mx.fillRect(cx0 - u * 0.5, cy0, u * 2, u);
  } else if (kind === 'sword') {
    mx.fillStyle = '#e05344';
    mx.fillRect(cx0 - u, cy0 - u, u, u); mx.fillRect(cx0, cy0, u, u); mx.fillRect(cx0 + u, cy0 + u, u, u);
    mx.fillRect(cx0 + u, cy0 - u, u, u); mx.fillRect(cx0 - u, cy0 + u, u, u);
  } else {
    mx.fillStyle = '#e6b83c';
    mx.fillRect(cx0 - u, cy0, u * 3, u); mx.fillRect(cx0, cy0 - u, u, u * 3);
  }
  mx.restore();
}

// v7 확대 시 살아 숨 쉬는 도시 주민 · 차량 · 호버 드론 (뷰포트 컬링 적용)
// v8 도시 외곽 생활권: 농장/울타리(농경~), 회전 풍차(중세~), 부두와 작은 고깃배/부표(해안)
// v17 건조한 육지 판정 & 안전 앵커 탐색 (바다·호수·강 위에 도시/불가사의/농장/풍차가 절대 올라가지 않도록 방지)
function isDryLand(i) {
  if (i == null || i < 0 || i >= N || !sim || !sim.elev) return false;
  if (sim.elev[i] < 0) return false;
  if (sim.water && sim.water[i]) return false;
  if (sim.lake && sim.lake[i]) return false;
  if (sim.lakes && sim.lakes[i]) return false;
  if (sim.river && sim.river[i] > 0.35) return false;
  if (sim.rivers && sim.rivers[i] > 0.35) return false;
  return true;
}
function findDryLandAnchor(cell, nationId, maxR = 6) {
  if (cell == null || cell < 0) return 0;
  if (isDryLand(cell)) return cell;
  const cx0 = cell % W, cy0 = (cell / W) | 0;
  let fallback = -1;
  const own = sim.civ && sim.civ.owner;
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      const ny = cy0 + dy;
      if (ny < 0 || ny >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = (cx0 + dx + W) % W;
        const ni = ny * W + nx;
        if (!isDryLand(ni)) continue;
        if (own && nationId != null && own[ni] === nationId) return ni;
        if (fallback < 0) fallback = ni;
      }
    }
    if (fallback >= 0) return fallback;
  }
  return cell;
}
function findDryWonderCell(capCell, nationId) {
  const cx0 = capCell % W, cy0 = (capCell / W) | 0;
  const prefs = [[1, -1], [1, 0], [0, -1], [-1, -1], [-1, 0], [1, 1], [0, 1], [-1, 1]];
  const own = sim.civ && sim.civ.owner;
  let fallback = -1;
  for (const [dx, dy] of prefs) {
    const ny = cy0 + dy;
    if (ny < 0 || ny >= H) continue;
    const nx = (cx0 + dx + W) % W;
    const ni = ny * W + nx;
    if (!isDryLand(ni)) continue;
    if (own && own[ni] === nationId) return ni;
    if (fallback < 0) fallback = ni;
  }
  return fallback >= 0 ? fallback : capCell;
}

// 불가사의를 나라 영토 안에 배치: 나라 중심(nationAnchor)에서 가까운 자기 영토의 육지 칸부터, 서로 3칸 이상 떨어지게 고른다
function placeWonderCells(c, count) {
  const own = sim.civ && sim.civ.owner;
  const anchor = (window.Terrain && Terrain.nationAnchor) ? Terrain.nationAnchor(c, sim) : c.capital;
  const ax = anchor % W, ay = (anchor / W) | 0;
  const cand = [];
  if (own) for (let i = 0; i < N; i++) {
    if (own[i] !== c.id || !isDryLand(i)) continue;
    const x = i % W, y = (i / W) | 0;
    const ddx = Math.min(Math.abs(x - ax), W - Math.abs(x - ax)), ddy = y - ay;
    cand.push([ddx * ddx + ddy * ddy, i]);
  }
  // 영토에 육지 칸이 없으면 수도 주변의 아무 육지 칸을 쓴다 (같은 칸에 겹치지 않도록)
  if (!cand.length) for (let i = 0; i < N; i++) {
    if (!isDryLand(i)) continue;
    const x = i % W, y = (i / W) | 0;
    const ddx = Math.min(Math.abs(x - ax), W - Math.abs(x - ax)), ddy = y - ay;
    cand.push([ddx * ddx + ddy * ddy, i]);
  }
  // 불가사의는 수도 도시 그림을 가리지 않도록, 수도에서 약 3.5칸 떨어진 고리 위의 칸을 먼저 고른다 (수도 바로 위 2.5칸 안은 피한다)
  const ring = d2 => Math.abs(Math.sqrt(d2) - 3.5) + (d2 < 6.25 ? 10 : 0);
  cand.sort((a, b) => ring(a[0]) - ring(b[0]));
  const picked = [];
  for (const [, i] of cand) {
    if (picked.length >= count) break;
    const x = i % W, y = (i / W) | 0;
    const clash = picked.some(p => Math.abs((p % W) - x) < 3 && Math.abs(((p / W) | 0) - y) < 3);
    if (!clash) picked.push(i);
  }
  while (picked.length < count) picked.push(c.capital);
  return picked;
}

function drawCityOutskirts(x, y, cw, c) {
  if (vz < 1.1) return;
  const alpha = Math.min(1, (vz - 1.1) / 0.35);
  const tech = c.tech || 0, t = performance.now() / 1000;
  const safeCap = findDryLandAnchor(c.capital, c.id, 6);
  const cx0 = safeCap % W, cy0 = (safeCap / W) | 0;
  const px = Math.max(1.5, Math.round(cw * 0.085));
  const E = sim.elev;

  mx.save();
  mx.imageSmoothingEnabled = false;
  mx.globalAlpha = alpha;

  // 인접 4방향 칸 검사
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let farmPlaced = false, millPlaced = false, dockPlaced = false;
  for (let d = 0; d < dirs.length; d++) {
    const nx = (cx0 + dirs[d][0] + W) % W, ny = cy0 + dirs[d][1];
    if (ny < 0 || ny >= H) continue;
    const ni = ny * W + nx;
    const tx = (nx + 0.5) * cw, ty = (ny + 0.5) * cw;

    if (isDryLand(ni)) {
      // 농경 시대 이상: 황금 밀밭 + 나무 울타리
      if (!farmPlaced && tech >= 1 && sim.temp[ni] >= 2) {
        farmPlaced = true;
        const fw = Math.round(cw * 0.62), fh = Math.round(cw * 0.42);
        const fx = Math.round(tx - fw / 2), fy = Math.round(ty - fh / 2);
        mx.fillStyle = 'rgba(20,18,10,0.22)'; mx.fillRect(fx + 1, fy + fh, fw, px);
        mx.fillStyle = '#8c6230'; mx.fillRect(fx, fy, fw, fh); // 밭고랑 테두리
        for (let row = 0; row < 3; row++) {
          mx.fillStyle = row % 2 ? '#e6c25a' : '#f2d974';
          mx.fillRect(fx + px, fy + px + row * Math.round(fh / 3.4), fw - px * 2, Math.max(1, Math.round(fh / 5)));
        }
        // 작은 나무 울타리 말뚝
        mx.fillStyle = '#5c3c20';
        mx.fillRect(fx, fy, px, fh); mx.fillRect(fx + fw - px, fy, px, fh);
      } else if (!millPlaced && tech >= 4 && (c.pop || 0) >= 120 && sim.temp[ni] >= 0) {
        // 중세 이상 중·대도시: 회전하는 미니 도트 풍차
        millPlaced = true;
        const mx0 = Math.round(tx), my0 = Math.round(ty);
        mx.fillStyle = 'rgba(18,22,28,0.25)'; mx.fillRect(mx0 - px * 2, my0 + px * 2, px * 4, px);
        mx.fillStyle = '#e8dfd1'; mx.fillRect(mx0 - px * 1.4, my0 - px * 2.2, px * 2.8, px * 4.4);
        mx.fillStyle = '#9c523b'; mx.fillRect(mx0 - px * 1.6, my0 - px * 3, px * 3.2, px * 1.2);
        // 회전하는 날개 4개
        const ang = t * 1.6 + (c.id || 0);
        mx.strokeStyle = '#fff5e0'; mx.lineWidth = Math.max(1.4, px * 0.7);
        const r = px * 3.2;
        mx.beginPath();
        for (let b = 0; b < 4; b++) {
          const a = ang + b * (Math.PI / 2);
          mx.moveTo(mx0, my0 - px * 1.6);
          mx.lineTo(mx0 + Math.cos(a) * r, my0 - px * 1.6 + Math.sin(a) * r);
        }
        mx.stroke();
      }
    } else if (!dockPlaced && tech >= 3) {
      // 해안 수도: 작은 나무 부두 + 둥실둥실 고깃배 (우주 시대는 항구 부표등)
      dockPlaced = true;
      const dx = Math.round(tx), dy = Math.round(ty);
      if (tech >= 6) {
        // 우주/미래: 빛나는 해상 부표 & 소형 항구등
        mx.fillStyle = '#234a63'; mx.fillRect(dx - px * 2, dy - px, px * 4, px * 2);
        mx.fillStyle = Math.sin(t * 4 + c.id) > 0 ? '#78f4ff' : '#3fb5cc';
        mx.fillRect(dx - px * 0.8, dy - px * 1.8, px * 1.6, px * 1.6);
      } else {
        // 나무 부두
        mx.fillStyle = '#6e4929'; mx.fillRect(dx - px * 2.6, dy - px * 0.8, px * 3.4, px * 1.6);
        mx.fillStyle = '#9c6e44'; mx.fillRect(dx - px * 2.6, dy - px * 0.8, px * 3.4, px * 0.8);
        // 흔들리는 미니 고깃배
        const bob = Math.sin(t * 2.6 + (c.id || 0)) * px * 0.6;
        mx.fillStyle = '#52341c'; mx.fillRect(dx + px, Math.round(dy - px * 0.2 + bob), px * 2.6, px * 1.2);
        mx.fillStyle = '#fff5e0'; mx.fillRect(dx + px * 1.8, Math.round(dy - px * 2.2 + bob), px * 1.4, px * 1.8);
      }
    }
  }
  mx.restore();
}

function drawCityLife(x, y, cw, c) {
  if (vz < 1.35) return;
  const alpha = Math.min(1, (vz - 1.35) / 0.45);
  const t = performance.now() / 1000;
  const tech = c.tech || 0, pop = c.pop || 0;
  const baseCount = Math.min(9, Math.max(3, 3 + Math.floor(pop / 65) + Math.min(3, Math.floor(tech / 2))));
  const count = c.blight > 0 ? Math.max(2, Math.floor(baseCount * 0.6)) : baseCount;
  const pace = c.golden > 0 ? 1.45 : c.blight > 0 ? 0.55 : 1.0;
  const atTension = sim.civ && sim.civ.list.some(o => o.alive && o.id !== c.id && sim.civ.border(c, o.id).length > 0);
  const px = Math.max(1.5, Math.round(cw * 0.085));

  mx.save();
  mx.imageSmoothingEnabled = false;
  mx.globalAlpha = alpha;

  // 산업시대 굴뚝 옆 작은 증기 뭉게
  if (tech === 5) {
    const q = (t * 0.55 + (c.id || 0) * 0.2) % 1;
    mx.fillStyle = `rgba(232,238,242,${((1 - q) * 0.55).toFixed(2)})`;
    mx.fillRect(Math.round(x + cw * 0.36 + q * cw * 0.22), Math.round(y - cw * 0.72 - q * cw * 0.45), Math.round(px * (1.2 + q)), Math.round(px * (1.1 + q * 0.6)));
  }

  for (let k = 0; k < count; k++) {
    const seed = (c.id || 1) * 19 + k * 7;
    const isGuard = atTension && k >= count - 2 && tech >= 2 && tech <= 5;
    const radX = cw * (0.42 + (k % 3) * 0.24 + (isGuard ? 0.25 : 0));
    const radY = cw * (0.28 + (k % 3) * 0.14 + (isGuard ? 0.18 : 0));
    const ang = t * pace * (0.45 + (k % 4) * 0.18) * (k % 2 ? 1 : -1) + seed;
    const ux = Math.round(x + Math.cos(ang) * radX);
    const uy = Math.round(y + cw * 0.18 + Math.sin(ang) * radY);
    const bob = tech >= 6 && k % 2 === 0 ? Math.sin(t * 6 + k) * px * 1.1 : Math.abs(Math.sin(t * 9 * pace + k)) * px * 0.5;

    // 작은 타원형 접지 그림자
    mx.fillStyle = 'rgba(10,16,24,0.28)';
    mx.fillRect(Math.round(ux - px * 0.9), Math.round(uy + px * 1.1), Math.round(px * 2.4), Math.max(1, Math.round(px * 0.7)));

    if (tech >= 6 && k % 2 === 0) {
      // 미래/우주: 빛나는 미니 호버 드론
      mx.fillStyle = '#224c63'; mx.fillRect(ux - px, Math.round(uy - px - bob), px * 3, px * 1.6);
      mx.fillStyle = k % 4 === 0 ? '#78f4ff' : '#f2cf72'; mx.fillRect(ux - px * 0.5, Math.round(uy - px * 0.6 - bob), px * 2, px);
    } else if (tech >= 5 && k % 3 === 0) {
      // 산업/현대/미래: 소형 컬러 차량 / 글라이더
      const carCol = k % 2 ? '#e6b85c' : '#63b8e8';
      mx.fillStyle = '#1e2736'; mx.fillRect(ux - px * 1.2, Math.round(uy - px * 0.4), px * 3.2, px * 1.6);
      mx.fillStyle = carCol; mx.fillRect(ux - px, Math.round(uy - px * 0.8), px * 2.8, px * 1.2);
    } else if (isGuard) {
      // 긴장 국경 순찰 병사 (망토/투구)
      mx.fillStyle = `hsl(${c.hue | 0}, 82%, 58%)`; mx.fillRect(ux - px * 0.7, Math.round(uy - px * 0.9 - bob), px * 1.6, px * 2);
      mx.fillStyle = '#f2d2b0'; mx.fillRect(ux - px * 0.5, Math.round(uy - px * 1.7 - bob), px * 1.3, px);
      mx.fillStyle = '#e8edf2'; mx.fillRect(ux + px, Math.round(uy - px * 1.8 - bob), Math.max(1, px * 0.5), px * 2.4);
    } else {
      // 시대별 귀여운 작은 주민 도트
      const cloth = tech <= 1 ? '#b88a56' : tech <= 4 ? (k % 2 ? '#e8d7b8' : '#7ea8cc') : '#384b63';
      mx.fillStyle = cloth; mx.fillRect(ux - px * 0.6, Math.round(uy - px * 0.7 - bob), px * 1.5, px * 1.8);
      mx.fillStyle = '#f5d7b8'; mx.fillRect(ux - px * 0.5, Math.round(uy - px * 1.5 - bob), px * 1.3, px);
    }

    // 황금기 반짝이 미세 입자
    if (c.golden > 0 && k < 2 && Math.sin(t * 5 + k * 2) > 0.4) {
      mx.fillStyle = '#fff5bd';
      mx.fillRect(ux, Math.round(uy - px * 2.8 - bob), px, px);
    }
  }
  mx.restore();
}

function drawCapital(x, y, cw, c, placed) {
  // 시대별 진화하는 귀여운 도트 수도 스프라이트
  const cTier = visualTierOf(c);
  const pngCity = window.Sprites && Sprites.city(cTier);
  const sp = pngCity || getCitySprite(cityTierOf(c));
  // v17: 순수 건물 미니어처에 맞춘 아담한 비율 + 자연스러운 접지 그림자
  const sz = Math.max(16, cw * (pngCity ? (1.14 + Math.min(0.28, (c.tech || 0) * 0.045)) : (0.98 + Math.min(0.24, (c.tech || 0) * 0.04))));
  const sw = Math.round(sz * sp.width / sp.height);
  const sh = Math.round(sz);
  mx.save();
  // 건물 밑바닥에 밀착된 부드러운 타원형 접지 그림자
  const rx = sw * 0.36, ry = Math.max(2, sh * 0.11), gy = y + sh * 0.18;
  mx.fillStyle = 'rgba(18, 20, 14, 0.28)';
  mx.beginPath(); mx.ellipse(x, gy, rx, ry, 0, 0, Math.PI * 2); mx.fill();
  mx.imageSmoothingEnabled = !!pngCity;
  if (pngCity) mx.imageSmoothingQuality = 'high';
  mx.drawImage(sp, Math.round(x - sw / 2), Math.round(y - sh * 0.5), sw, sh);  // 도시 이미지 중심을 칸 중앙에 맞춘다
  mx.restore();
  // 귀여운 상태 말풍선 (확대 배율에서 선명하게 표시)
  if (vz >= 1.35) drawStatusBubble(x, y, cw, c);

  // v11 지도 LOD 이름표: 축소(vz < 1.35)에서는 지도에 새긴 세리프(아틀라스 스타일), 확대 시 남색/골드 명패
  const dpr = Math.min(2, devicePixelRatio || 1);
  // 노선 아이콘: 이름표 오른쪽 끝에 붙는다 (전쟁·평화·교역·확장·건설)
  const stanceImg = n => window.Sprites && Sprites.icon ? Sprites.icon({ expand: 'stance_expand', build: 'stance_build', war: 'mil', peace: 'peace', trade: 'coin' }[n.stance] || 'stance_build') : null;
  if (vz < 1.35) {
    const landScale = Math.min(1.38, Math.max(0.88, Math.sqrt((c.cells || []).length || 1) / 5.2));
    const fs = (10.5 * landScale) * dpr / vz;
    mx.save();
    mx.font = `700 ${fs.toFixed(1)}px "Noto Serif KR", "Batang", serif`;
    if ('letterSpacing' in mx) mx.letterSpacing = '0.09em';
    mx.textAlign = 'center'; mx.textBaseline = 'top';
    let ly = y + cw * 0.62;
    const tw = mx.measureText(c.name).width, h = fs + 4;
    const cr = window.Sprites && Sprites.crest ? Sprites.crest(c.id) : null, pad = cr ? h : 0;
    const st = stanceImg(c), pad2 = st ? h : 0;
    let box = [x - (tw + 8 + pad + pad2) / 2, ly, tw + 8 + pad + pad2, h];
    const tx = box[0] + pad + 4 + tw / 2;
    const hit = b => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3];
    if (placed) {
      for (let k = 0; k < 10 && placed.some(hit); k++) { ly += h + 2; box = [box[0], ly, box[2], h]; }
      placed.push(box);
    }
    if (cr || st) {  // 문장·노선 아이콘: 글자 뒤에 어두운 바탕을 깔아 지형 위에서도 보이게 한다
      mx.fillStyle = 'rgba(14, 18, 28, 0.6)'; mx.fillRect(box[0], ly, box[2], box[3]);
    }
    if (cr) mx.drawImage(cr, box[0] + 2, ly + 1, h - 2, h - 2);
    if (st) mx.drawImage(st, box[0] + box[2] - h + 1, ly + 1, h - 2, h - 2);
    mx.lineJoin = 'round';
    mx.lineWidth = Math.max(2.6, 3.2 * dpr / vz);
    mx.strokeStyle = 'rgba(14, 18, 28, 0.82)';
    mx.strokeText(c.name, tx, ly);
    mx.fillStyle = c.id === nationSel ? '#fff8dc' : '#f4e4b8';
    mx.fillText(c.name, tx, ly);
    mx.restore();
  } else {
    const fs = (vz < 2 ? 9.5 : 8.5) * dpr / vz;
    mx.font = `bold ${fs}px "Noto Sans KR", "Malgun Gothic", sans-serif`;
    const tw = mx.measureText(c.name).width, h = fs + 5;
    const cr = window.Sprites && Sprites.crest ? Sprites.crest(c.id) : null, pad = cr ? h : 0;
    const st = stanceImg(c), pad2 = st ? h : 0;
    let ly = y + cw * (vz >= 1.45 ? 0.92 : 0.72), box = [x - (tw + 10 + pad + pad2) / 2, ly, tw + 10 + pad + pad2, h];
    const tx = box[0] + pad + 5 + tw / 2;
    const hit = b => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3];
    if (placed) {
      for (let k = 0; k < 12 && placed.some(hit); k++) { ly += h + 2; box = [box[0], ly, box[2], h]; }
      placed.push(box);
    }
    mx.save();
    mx.fillStyle = 'rgba(11,18,30,.93)';
    mx.strokeStyle = c.id === nationSel ? '#ffffff' : 'rgba(232,199,114,.9)';
    mx.lineWidth = Math.max(1, 1.15 * dpr / vz);
    mx.fillRect(box[0], ly, box[2], box[3]);
    mx.strokeRect(box[0], ly, box[2], box[3]);
    if (cr) mx.drawImage(cr, box[0] + 2, ly + 1, h - 2, h - 2);  // 나라 문장
    if (st) mx.drawImage(st, box[0] + box[2] - h + 1, ly + 1, h - 2, h - 2);  // 노선 아이콘
    mx.fillStyle = '#f7e6b7'; mx.textAlign = 'center'; mx.textBaseline = 'top';
    mx.fillText(c.name, tx, ly + 2);
    mx.restore();
  }
  mx.textAlign = 'start'; mx.textBaseline = 'alphabetic';
}
// 외교 색: 국경이 맞닿은 칸은 붉게 맥박 치고(긴장), 교역로가 없는데 과거에 싸운 쌍은 붉은 점선으로 잇는다. 오른쪽 아래에 범례를 단다.
// v16 Tier 1: 시대별 5단계 전투 VFX (석기·청동기 / 철기·중세 / 르네상스·초기화약 / 산업·현대 / 우주·미래)
function drawEraClashVfx(domTier, spA, bx0, by0, axPos, bxPos, cw, t) {
  const cy = by0 - cw * 0.16;
  if (domTier <= 2) {
    // 1. 석기–청동기: 황토 먼지 퍼프 + 작은 조약돌/나무 조각 파편
    mx.fillStyle = `rgba(196, 158, 108, ${(spA * 0.78).toFixed(2)})`;
    for (let p = 0; p < 4; p++) {
      const ang = p * 1.57 + t * 1.9;
      const dP = cw * (0.08 + (1 - spA) * 0.22);
      mx.beginPath();
      mx.arc(bx0 + Math.cos(ang) * dP, by0 + cw * 0.04 + Math.sin(ang) * dP * 0.48, Math.max(1.8, cw * 0.085), 0, Math.PI * 2);
      mx.fill();
    }
    mx.fillStyle = `rgba(122, 92, 62, ${(spA * 0.85).toFixed(2)})`;
    for (let p = 0; p < 3; p++) {
      const ang = -2.2 + p * 0.9 + Math.sin(t * 4) * 0.2;
      const dP = cw * (0.12 + (1 - spA) * 0.26);
      mx.fillRect(bx0 + Math.cos(ang) * dP, cy + Math.sin(ang) * dP, Math.max(1.5, cw * 0.055), Math.max(1.5, cw * 0.045));
    }
  } else if (domTier <= 4) {
    // 2. 철기–중세: 은백색 검 교차 스파크 + 짧은 금/적 방패 섬광
    const sr = cw * (0.15 + 0.16 * spA);
    mx.globalAlpha = spA * 0.92;
    const sg = mx.createRadialGradient(bx0, cy, 0, bx0, cy, sr * 1.2);
    sg.addColorStop(0, 'rgba(255, 240, 178, 0.85)');
    sg.addColorStop(0.55, 'rgba(232, 92, 68, 0.42)');
    sg.addColorStop(1, 'rgba(232, 92, 68, 0)');
    mx.fillStyle = sg;
    mx.beginPath(); mx.arc(bx0, cy, sr * 1.2, 0, Math.PI * 2); mx.fill();
    mx.strokeStyle = '#f8fbff';
    mx.lineWidth = Math.max(1.4, cw * 0.06);
    mx.beginPath();
    mx.moveTo(bx0 - sr, cy - sr * 0.72); mx.lineTo(bx0 + sr, cy + sr * 0.72);
    mx.moveTo(bx0 + sr, cy - sr * 0.72); mx.lineTo(bx0 - sr, cy + sr * 0.72);
    mx.stroke();
    mx.globalAlpha = 1;
  } else if (domTier === 5) {
    // 3. 르네상스–초기 화약: 주황빛 머즐 플래시 + 뭉게뭉게 흰 화약 연기
    const gM = mx.createRadialGradient(axPos + cw * 0.16, cy, 0, axPos + cw * 0.16, cy, cw * 0.24);
    gM.addColorStop(0, `rgba(255, 234, 152, ${(spA * 0.95).toFixed(2)})`);
    gM.addColorStop(0.45, `rgba(255, 136, 46, ${(spA * 0.78).toFixed(2)})`);
    gM.addColorStop(1, 'rgba(255, 100, 20, 0)');
    mx.fillStyle = gM;
    mx.beginPath(); mx.arc(axPos + cw * 0.16, cy, cw * 0.24, 0, Math.PI * 2); mx.fill();
    mx.fillStyle = `rgba(248, 250, 252, ${(spA * 0.76).toFixed(2)})`;
    for (let p = 0; p < 4; p++) {
      const ox = (p - 1.5) * cw * 0.09;
      const oy = -(1 - spA) * cw * (0.14 + p * 0.05);
      mx.beginPath();
      mx.arc(bx0 + ox, cy + oy, Math.max(2.0, cw * (0.09 + (1 - spA) * 0.06)), 0, Math.PI * 2);
      mx.fill();
    }
  } else if (domTier <= 7) {
    // 4. 산업–현대: 짧은 포탄 예광탄 궤적 + 호박빛 충격파 폭발 링 + 검은 연기 가닥
    const arcY = cy - cw * 0.34;
    mx.strokeStyle = `rgba(255, 212, 112, ${(spA * 0.85).toFixed(2)})`;
    mx.lineWidth = Math.max(1.2, cw * 0.045);
    mx.beginPath();
    mx.moveTo(axPos + cw * 0.12, cy);
    mx.quadraticCurveTo(bx0, arcY, bxPos - cw * 0.08, cy + cw * 0.04);
    mx.stroke();
    // 충격파 링
    const er = cw * (0.12 + (1 - spA) * 0.30);
    mx.strokeStyle = `rgba(255, 152, 56, ${(spA * 0.88).toFixed(2)})`;
    mx.lineWidth = Math.max(1.3, cw * 0.055 * spA);
    mx.beginPath(); mx.arc(bx0, cy, er, 0, Math.PI * 2); mx.stroke();
    // 중심 불꽃 + 떠오르는 검은 연기
    mx.fillStyle = `rgba(255, 214, 122, ${(spA * 0.82).toFixed(2)})`;
    mx.beginPath(); mx.arc(bx0, cy, cw * 0.12 * spA, 0, Math.PI * 2); mx.fill();
    mx.fillStyle = `rgba(54, 48, 46, ${(spA * 0.45).toFixed(2)})`;
    mx.beginPath(); mx.arc(bx0 + cw * 0.05, cy - cw * (0.14 + (1 - spA) * 0.22), Math.max(2, cw * 0.10), 0, Math.PI * 2); mx.fill();
  } else {
    // 5. 우주–미래: 시안/마젠타 플라즈마 레이저 빔 + 육각/원형 에너지 실드 파동
    const lx0 = axPos + cw * 0.14, rx0 = bxPos - cw * 0.14;
    mx.save();
    mx.globalCompositeOperation = 'screen';
    // 시안 빔
    mx.strokeStyle = `rgba(92, 240, 255, ${(spA * 0.92).toFixed(2)})`;
    mx.lineWidth = Math.max(1.8, cw * 0.08);
    mx.beginPath(); mx.moveTo(lx0, cy - cw * 0.03); mx.lineTo(rx0, cy - cw * 0.01); mx.stroke();
    // 마젠타 반격 빔
    mx.strokeStyle = `rgba(255, 102, 214, ${(spA * 0.82).toFixed(2)})`;
    mx.lineWidth = Math.max(1.3, cw * 0.055);
    mx.beginPath(); mx.moveTo(rx0, cy + cw * 0.04); mx.lineTo(lx0, cy + cw * 0.02); mx.stroke();
    // 에너지 실드 파동 (육각형 링)
    const hr = cw * (0.14 + (1 - spA) * 0.24);
    mx.strokeStyle = `rgba(128, 244, 255, ${(spA * 0.78).toFixed(2)})`;
    mx.lineWidth = Math.max(1.1, cw * 0.045);
    mx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = k * Math.PI / 3;
      const px = bx0 + Math.cos(ang) * hr, py = cy + Math.sin(ang) * hr;
      if (k === 0) mx.moveTo(px, py); else mx.lineTo(px, py);
    }
    mx.closePath();
    mx.stroke();
    mx.restore();
  }
}

function drawDiplomacy(L, cw, dpr) {
  const c0 = sim.civ, P = c0.pairs || {}, R = c0.routes || [], t = performance.now() / 1000;
  const pulse = .5 + .22 * Math.sin(t * 2.2);
  const key = (a, b) => [a, b].sort().join('-');
  const linked = (A, B) => R.some(r => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));
  mx.save();
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hovN = (hoverCell >= 0 && sim.civ && sim.civ.owner[hoverCell]) ? sim.civ.owner[hoverCell] : null;
  const touching = [];
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const A = L[a], B = L[b], cells = c0.border(A, B.id);
    if (!cells.length) continue;
    touching.push([A, B]);
    const pkAB = key(A.id, B.id);
    const isAllied = !!(c0.allies && c0.allies[pkAB] !== undefined);
    const prAB = P[pkAB];
    const isHeavyWar = !isAllied && !!(prAB && (prAB.wars > 0 || prAB.atWar || prAB.activeWar));
    if (isAllied) continue;
    const active = A.id === nationSel || B.id === nationSel || A.id === hovN || B.id === hovN;
    // v16 Tier 2: 국경 긴장(차분한 맥박) vs 전면전/교전(선명한 붉은 맥박) 위계 분리
    const warmPulse = reduceMotion
      ? (isHeavyWar ? 0.28 : 0.15)
      : isHeavyWar
        ? (active ? 0.40 + 0.18 * Math.sin(t * 3.1 + a) : 0.24 + 0.12 * Math.sin(t * 2.6 + a))
        : (active ? 0.24 + 0.10 * Math.sin(t * 2.0 + a) : 0.13 + 0.06 * Math.sin(t * 1.7 + a));
    mx.fillStyle = isHeavyWar
      ? `rgba(228, 62, 48, ${warmPulse.toFixed(3)})`
      : `rgba(224, 118, 76, ${warmPulse.toFixed(3)})`;
    for (const i of cells) mx.fillRect((i % W) * cw, ((i / W) | 0) * cw, cw, cw);
    for (const i of c0.border(B, A.id)) mx.fillRect((i % W) * cw, ((i / W) | 0) * cw, cw, cw);

    // v17: 평화로운 국경 긴장에서는 병사 스프라이트/충돌 연출을 절대 그리지 않고, 실제 전쟁 중에만 표시!
    if (!isHeavyWar) continue;
    const mid = cells[Math.floor(cells.length / 2)];
    if (mid !== undefined) {
      const bx0 = ((mid % W) + 0.5) * cw, by0 = (((mid / W) | 0) + 0.5) * cw;
      const tierA = visualTierOf(A), tierB = visualTierOf(B);
      const domTier = Math.max(tierA, tierB);
      mx.save();
      if (vz < 1.25) {
        // 축소 화면: 긴장은 은은한 주황-금색, 전쟁은 선명한 붉은색 + 시대 포인트 컬러
        const mr = Math.max(2.6, cw * (isHeavyWar ? 0.26 : 0.19));
        const mg = mx.createRadialGradient(bx0, by0, 0, bx0, by0, mr * 2.2);
        if (isHeavyWar) {
          mg.addColorStop(0, active ? 'rgba(255,98,74,0.82)' : 'rgba(236,78,60,0.60)');
        } else {
          mg.addColorStop(0, active ? 'rgba(244,182,102,0.58)' : 'rgba(228,156,88,0.34)');
        }
        mg.addColorStop(1, 'rgba(240,92,72,0)');
        mx.fillStyle = mg;
        mx.beginPath(); mx.arc(bx0, by0, mr * 2.2, 0, Math.PI * 2); mx.fill();
        mx.strokeStyle = isHeavyWar ? (domTier >= 8 ? '#86f2ff' : '#ffe9a8') : 'rgba(255,232,176,0.72)';
        mx.lineWidth = Math.max(1.0, cw * (isHeavyWar ? 0.065 : 0.045));
        mx.beginPath();
        mx.moveTo(bx0 - mr * 0.62, by0 - mr * 0.62); mx.lineTo(bx0 + mr * 0.62, by0 + mr * 0.62);
        mx.moveTo(bx0 + mr * 0.62, by0 - mr * 0.62); mx.lineTo(bx0 - mr * 0.62, by0 + mr * 0.62);
        mx.stroke();
      } else {
        // 확대 화면: 긴장은 차분한 대치, 전쟁은 활발한 전진→충돌→반동 루프
        const cadence = isHeavyWar ? 1.05 : 0.58;
        const phase = reduceMotion ? 0.45 : ((t * cadence + (a * 0.37 + b * 0.19)) % 1);
        const clashWave = phase < 0.48
          ? Math.pow(phase / 0.48, 1.8)
          : phase < 0.62 ? 1.0 - (phase - 0.48) * 0.6
          : Math.max(0, 1.0 - (phase - 0.62) / 0.38);
        const lunge = clashWave * cw * (isHeavyWar ? 0.22 : 0.11);
        const hopA = reduceMotion ? 0 : Math.abs(Math.sin(t * (isHeavyWar ? 6.2 : 3.6) + a)) * cw * (isHeavyWar ? 0.045 : 0.022);
        const hopB = reduceMotion ? 0 : Math.abs(Math.sin(t * (isHeavyWar ? 6.2 : 3.6) + b + 1.1)) * cw * (isHeavyWar ? 0.045 : 0.022);

        // 전면전 전선 깃발(페넌트): 충돌 지점 뒤쪽에 작고 선명하게 나부낌
        if (isHeavyWar) {
          const fx0 = bx0, fy0 = by0 - cw * 0.56;
          const flutter = reduceMotion ? 0 : Math.sin(t * 7.5 + a * 1.7) * cw * 0.06;
          mx.strokeStyle = 'rgba(232,199,114,0.88)';
          mx.lineWidth = Math.max(1.1, cw * 0.04);
          mx.beginPath();
          mx.moveTo(fx0, by0 - cw * 0.08);
          mx.lineTo(fx0, fy0);
          mx.stroke();
          mx.fillStyle = `hsl(${A.hue | 0}, 76%, 56%)`;
          mx.beginPath();
          mx.moveTo(fx0, fy0);
          mx.lineTo(fx0 + cw * 0.28, fy0 + cw * 0.07 + flutter);
          mx.lineTo(fx0, fy0 + cw * 0.16);
          mx.closePath();
          mx.fill();
        }

        const wA = window.Sprites && Sprites.war(tierA);
        const wB = window.Sprites && Sprites.war(tierB);
        const sA = wA || getBattleSprite(tierA, A.hue);
        const sB = wB || getBattleSprite(tierB, B.hue);
        const bSz = Math.max(17, cw * (wA ? 1.08 : 0.72));
        const axPos = bx0 - cw * 0.44 + lunge;
        const bxPos = bx0 + cw * 0.44 - lunge;

        // 발 밑 그림자: 그림의 발 높이(by0 + 0.34·bSz)에 고정하고, 뛸수록 작아져 바닥에 붙어 보이게 한다
        const shA = 1 - hopA / (cw * 0.06) * 0.25, shB = 1 - hopB / (cw * 0.06) * 0.25;
        mx.fillStyle = 'rgba(14, 18, 24, 0.5)';
        mx.beginPath(); mx.ellipse(axPos, by0 + bSz * 0.34, bSz * 0.32 * shA, bSz * 0.11 * shA, 0, 0, Math.PI * 2); mx.fill();
        mx.beginPath(); mx.ellipse(bxPos, by0 + bSz * 0.34, bSz * 0.32 * shB, bSz * 0.11 * shB, 0, 0, Math.PI * 2); mx.fill();

        mx.imageSmoothingEnabled = !!(wA || wB);
        // 어두운 번짐 테두리로 배경 색과 구분한다
        mx.shadowColor = 'rgba(12, 18, 26, 0.6)'; mx.shadowBlur = Math.max(2, cw * 0.14);
        // 왼쪽 유닛 (오른쪽을 향함)
        mx.drawImage(sA, Math.round(axPos - bSz / 2), Math.round(by0 - bSz * 0.66 - hopA), Math.round(bSz), Math.round(bSz));
        // 오른쪽 유닛 (수평 반전으로 왼쪽을 향함)
        mx.save();
        mx.translate(Math.round(bxPos), Math.round(by0 - bSz * 0.16 - hopB));
        mx.scale(-1, 1);
        mx.drawImage(sB, Math.round(-bSz / 2), Math.round(-bSz * 0.5), Math.round(bSz), Math.round(bSz));
        mx.restore();
        mx.shadowBlur = 0; mx.shadowColor = 'transparent';

        // 충돌 정점 이펙트: 긴장은 소박한 먼지, 전면전은 시대별 5단계 전투 VFX
        if (!reduceMotion && clashWave > (isHeavyWar ? 0.64 : 0.78)) {
          const thr = isHeavyWar ? 0.64 : 0.78;
          const spA = Math.min(1, (clashWave - thr) / (1 - thr));
          if (!isHeavyWar) {
            // 국경 긴장: 아주 작은 황토 먼지와 옅은 경고 링
            mx.fillStyle = `rgba(244, 226, 188, ${(spA * 0.52).toFixed(2)})`;
            for (let p = 0; p < 2; p++) {
              const ang = p * 3.1 + t * 1.4;
              const dP = cw * (0.08 + (1 - spA) * 0.10);
              mx.beginPath();
              mx.arc(bx0 + Math.cos(ang) * dP, by0 + cw * 0.05, Math.max(1.4, cw * 0.055), 0, Math.PI * 2);
              mx.fill();
            }
          } else {
            drawEraClashVfx(domTier, spA, bx0, by0, axPos, bxPos, cw, t);
          }
          mx.globalAlpha = 1;
        }
      }
      mx.restore();
    }
  }
  // 과거 전쟁: 지금은 떨어져 있고 교역도 없는 쌍
  mx.strokeStyle = 'rgba(255,74,58,.8)'; mx.lineWidth = Math.max(1.2, 1.2 * dpr); mx.setLineDash([cw * .35, cw * .3]); mx.beginPath();
  let anyWar = false;
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const A = L[a], B = L[b], pr = P[key(A.id, B.id)];
    if (!pr || !pr.wars || linked(A, B) || touching.some(([x, y]) => x === A && y === B)) continue;
    const ax = A.capital % W + .5, ay = (A.capital / W | 0) + .5, bx = B.capital % W + .5, by = (B.capital / W | 0) + .5;
    const HH = N / W, dx = ((bx - ax + W + W / 2) % W) - W / 2, dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
    mx.moveTo(ax * cw, ay * cw); mx.lineTo((ax + dx) * cw, (ay + dy) * cw); anyWar = true;
  }
  if (anyWar) mx.stroke();
  // 동맹: 초록 점선으로 잇는다 (연합은 세 나라가 서로 이어진 것으로 보인다)
  mx.strokeStyle = 'rgba(120,230,140,.95)'; mx.lineWidth = Math.max(2.2, 2.2 * dpr); mx.setLineDash([cw * .5, cw * .4]); mx.beginPath();
  let anyAlly = false;
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const A = L[a], B = L[b];
    if (!c0.allies || c0.allies[key(A.id, B.id)] === undefined) continue;
    const ax = A.capital % W + .5, ay = (A.capital / W | 0) + .5, bx = B.capital % W + .5, by = (B.capital / W | 0) + .5;
    const HH = N / W, dx = ((bx - ax + W + W / 2) % W) - W / 2, dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
    mx.moveTo(ax * cw, ay * cw); mx.lineTo((ax + dx) * cw, (ay + dy) * cw); anyAlly = true;
  }
  if (anyAlly) mx.stroke();
  mx.setLineDash([]);
  // 고른 나라와의 관계만 강조: 고른 나라 수도에서 관계가 있는 나라 수도까지 굵은 선을 긋고 그 수도에 고리를 단다
  const hovId = (hoverCell >= 0 && sim.civ && sim.civ.owner[hoverCell]) ? sim.civ.owner[hoverCell] : null;
  const S = L.find(x => x.id === nationSel) || (hovId ? L.find(x => x.id === hovId) : null);
  if (S) {
    for (const O of L) {
      if (O === S) continue;
      const trade = linked(S, O), touch = c0.border(S, O.id).length > 0, pr = P[key(S.id, O.id)], war = !!(pr && pr.wars);
      if (!trade && !touch && !war) continue;
      const col = trade ? '#ffd86b' : touch ? '#ff4a3a' : '#ff8a7a';
      const ax = S.capital % W + .5, ay = (S.capital / W | 0) + .5, bx = O.capital % W + .5, by = (O.capital / W | 0) + .5;
      const HH = N / W, dx = ((bx - ax + W + W / 2) % W) - W / 2, dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
      const ox = (ax + dx) * cw, oy = (ay + dy) * cw;
      const label = trade ? '교역' : touch ? '긴장' : '전쟁 ' + pr.wars + '회';
      mx.save(); mx.strokeStyle = col; mx.shadowColor = col; mx.shadowBlur = 12 * dpr; mx.lineWidth = Math.max(4, cw * .32);
      mx.setLineDash(trade ? [cw * .6, cw * .4] : touch ? [] : [cw * .45, cw * .35]);
      mx.beginPath(); mx.moveTo(ax * cw, ay * cw); mx.lineTo(ox, oy); mx.stroke();
      mx.setLineDash([]); mx.lineWidth = Math.max(3, 3 * dpr); mx.beginPath(); mx.arc(ox, oy, cw * 2, 0, Math.PI * 2); mx.stroke();
      mx.shadowBlur = 0; mx.fillStyle = col; mx.font = `bold ${Math.max(11, cw * 1.1)}px sans-serif`; mx.textAlign = 'left'; mx.textBaseline = 'middle';
      mx.fillText(label, ox + cw * 2.4, oy - cw * 1.6);
      mx.restore();
    }
  }
  mx.restore();
}
// 교역로 위를 오가는 상인 행렬:두 수도 사이를 금빛 점이 왕복한다 (지도 안에서 교역이 살아 있음을 보여 준다)
// 시대(tech 0~6) + 인구/발전도에 따른 10단계 시각 티어 (0:구석기 ~ 9:미래)
function visualTierOf(c) {
  const t = c ? (c.tech || 0) : 0, pop = c ? (c.pop || 0) : 0;
  const yr = (sim && sim.civ && sim.civ.year != null) ? sim.civ.year : -6000;
  if (t <= 0) return pop >= 50 ? 1 : 0;      // 0: 구석기, 1: 신석기
  if (t === 1) return 2;                     // 2: 청동기/농경
  if (t === 2) return 3;                     // 3: 고대
  if (t === 3) return pop >= 220 ? 5 : 4;    // 4: 중세, 5: 르네상스
  if (t === 4) return 5;                     // 5: 중세/르네상스
  if (t === 5) return pop >= 420 ? 7 : 6;    // 6: 산업화, 7: 근현대
  return yr >= 2040 || pop >= 900 ? 9 : 8;   // 8: 현대, 9: 미래
}

const UNIT_SPRITES = {};
function getTradeSprite(tier, onSea) {
  const key = (onSea ? 's' : 'l') + tier;
  if (UNIT_SPRITES[key]) return UNIT_SPRITES[key];
  const sp = mkPixelSprite(14, 12, px => {
    if (onSea) {
      if (tier <= 1) {
        // 0~1: 통나무 뗏목 / 카누
        px(2, 7, '#5c3c22', 10, 3); px(3, 6, '#8f6239', 8, 2); px(6, 4, '#c79b69', 2, 3);
      } else if (tier <= 3) {
        // 2~3: 고대 갤리선 / 삼각돛
        px(1, 7, '#4f321c', 12, 3); px(2, 7, '#875730', 10, 2);
        px(6, 2, '#694426', 1, 5); px(7, 2, '#f5ebd1', 4, 4); px(4, 3, '#e6d8b8', 2, 3);
      } else if (tier <= 5) {
        // 4~5: 중세 코그선 / 르네상스 캐러벨
        px(1, 7, '#472c18', 12, 3); px(2, 6, '#9c6838', 10, 3);
        px(5, 1, '#59391e', 1, 6); px(9, 2, '#59391e', 1, 5);
        px(6, 1, '#fff9eb', 3, 4); px(10, 2, '#f2ebd9', 3, 3); px(4, 1, '#f2cf72', 2, 1);
      } else if (tier <= 7) {
        // 6~7: 산업 증기선 / 철갑선
        px(1, 7, '#2c3d4f', 12, 3); px(2, 7, '#4d6782', 10, 2);
        px(4, 3, '#d9534f', 2, 4); px(7, 5, '#e8eef5', 4, 2); px(3, 1, '#e1e8ed', 2, 2);
      } else if (tier === 8) {
        // 8: 현대 컨테이너 화물선
        px(1, 7, '#1f364d', 12, 3); px(2, 7, '#c94a38', 10, 1);
        px(3, 5, '#4da1e0', 3, 2); px(6, 5, '#e8b84a', 3, 2); px(9, 4, '#f0f5f7', 2, 3);
      } else {
        // 9: 미래 호버 해상 드론
        px(2, 6, '#26536b', 10, 3); px(3, 5, '#6ce6f5', 8, 2); px(5, 4, '#e6fdff', 4, 1);
        px(2, 9, '#78f4ff', 10, 1);
      }
    } else {
      if (tier === 0) {
        // 0: 구석기 채집꾼 / 썰매
        px(4, 8, '#6e4929', 6, 2); px(5, 5, '#c99768', 4, 3); px(6, 3, '#f0d3b1', 2, 2);
      } else if (tier === 1) {
        // 1: 신석기 짐꾼 / 바구니
        px(3, 7, '#8c6137', 8, 3); px(4, 5, '#d4aa6a', 5, 3); px(9, 4, '#f0d3b1', 2, 2);
      } else if (tier <= 3) {
        // 2~3: 청동기·고대 황소 수레 / 대상
        px(2, 4, '#5e3c20', 8, 5); px(3, 4, '#e8c474', 6, 4);
        px(10, 6, '#8c5f3b', 3, 3); px(3, 9, '#3d2815', 2, 2); px(7, 9, '#3d2815', 2, 2);
      } else if (tier <= 5) {
        // 4~5: 중세·르네상스 덮개 마차
        px(2, 4, '#5e3c20', 9, 5); px(3, 3, '#fff3c4', 7, 4); px(4, 2, '#ffe58f', 5, 1);
        px(3, 9, '#3d2815', 2, 2); px(8, 9, '#3d2815', 2, 2);
      } else if (tier === 6) {
        // 6: 산업 증기 기관차
        px(2, 4, '#363b42', 10, 5); px(9, 2, '#525a66', 2, 3); px(10, 0, '#dce2e6', 2, 2);
        px(3, 5, '#d9534f', 4, 3); px(3, 9, '#1f2329', 2, 2); px(6, 9, '#1f2329', 2, 2); px(9, 9, '#1f2329', 2, 2);
      } else if (tier <= 8) {
        // 7~8: 근현대·현대 화물 트럭
        px(1, 5, '#3b4f66', 11, 4); px(2, 4, tier === 7 ? '#d9a441' : '#f2cf72', 7, 4);
        px(9, 6, '#8fd0f5', 2, 2); px(2, 9, '#1a222b', 2, 2); px(9, 9, '#1a222b', 2, 2);
      } else {
        // 9: 미래 호버 포드
        px(2, 4, '#244b61', 10, 4); px(3, 3, '#6ce6f5', 8, 3); px(5, 4, '#e6fdff', 4, 1);
        px(3, 9, '#78f4ff', 3, 1); px(8, 9, '#78f4ff', 3, 1);
      }
    }
  });
  UNIT_SPRITES[key] = sp;
  return sp;
}

function getBattleSprite(tier, hue) {
  const bHue = Math.round((hue || 0) / 30) * 30;
  const key = 'b' + tier + '_' + bHue;
  if (UNIT_SPRITES[key]) return UNIT_SPRITES[key];
  const col = `hsl(${bHue}, 86%, 62%)`;
  const sp = mkPixelSprite(12, 12, px => {
    if (tier <= 1) {
      // 0~1: 구석기·신석기 몽둥이/창 전사
      px(4, 3, '#f2d2b0', 4, 3); px(4, 6, col, 4, 4); px(9, 2, '#6e4c2e', 1, 7); px(9, 1, '#dce2e8', 1, 2);
    } else if (tier <= 3) {
      // 2~3: 청동기·고대 방패병
      px(4, 2, '#d4a84f', 4, 2); px(4, 4, '#f2d2b0', 4, 2); px(4, 6, col, 4, 4);
      px(2, 5, '#d4a84f', 2, 5); px(9, 3, '#c8d2dc', 1, 6);
    } else if (tier <= 5) {
      // 4~5: 중세 기사 / 르네상스 머스킷
      px(4, 2, '#b0b9c4', 4, 3); px(5, 3, '#2d3540', 2, 1); px(4, 5, col, 4, 5);
      px(9, 2, '#eef3f7', 1, 6); px(8, 7, '#d4a84f', 3, 1);
    } else if (tier <= 6) {
      // 6: 산업 대포
      px(2, 5, '#3b424d', 8, 3); px(8, 4, '#586373', 3, 2);
      px(3, 8, '#5c3c20', 3, 3); px(7, 8, '#5c3c20', 3, 3);
    } else if (tier <= 8) {
      // 7~8: 근현대·현대 탱크
      px(1, 6, '#2d382e', 10, 4); px(2, 5, col, 8, 2); px(4, 3, '#526152', 4, 2); px(8, 4, '#364236', 4, 1);
    } else {
      // 9: 미래 메카 / 드론
      px(3, 2, '#244b61', 6, 6); px(4, 3, '#6ce6f5', 4, 2); px(4, 6, col, 4, 3);
      px(1, 4, '#6ce6f5', 2, 3); px(9, 4, '#6ce6f5', 2, 3); px(3, 9, '#91f7ff', 2, 2); px(7, 9, '#91f7ff', 2, 2);
    }
  });
  UNIT_SPRITES[key] = sp;
  return sp;
}

// v12 교역 곡선 헬퍼: 쌍마다 반대 방향으로 살짝 휘는 2차 베지어 아크
function tradeArc(A, B, k) {
  const ax = A.capital % W + 0.5, ay = (A.capital / W | 0) + 0.5;
  const bx = B.capital % W + 0.5, by = (B.capital / W | 0) + 0.5;
  const HH = N / W;
  const dx = ((bx - ax + W + W / 2) % W) - W / 2;
  const dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist, ny = dx / dist;
  const bend = (k % 2 ? 1 : -1) * Math.min(2.6, Math.max(0.65, dist * 0.16));
  const cx1 = ax + dx * 0.5 + nx * bend;
  const cy1 = ay + dy * 0.5 + ny * bend;
  const ex = ax + dx, ey = ay + dy;
  return { ax, ay, cx1, cy1, ex, ey };
}
function evalQuad(arc, p) {
  const q = 1 - p;
  const gx = q * q * arc.ax + 2 * q * p * arc.cx1 + p * p * arc.ex;
  const gy = q * q * arc.ay + 2 * q * p * arc.cy1 + p * p * arc.ey;
  const tx = 2 * q * (arc.cx1 - arc.ax) + 2 * p * (arc.ex - arc.cx1);
  const ty = 2 * q * (arc.cy1 - arc.ay) + 2 * p * (arc.ey - arc.cy1);
  return { gx, gy, tx, ty };
}
function drawCaravans(trade, L, cw) {
  const t = performance.now() / 1000;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  mx.save();
  trade.forEach((r, k) => {
    const A = L.find(c => c.id === r.a), B = L.find(c => c.id === r.b); if (!A || !B) return;
    const arc = tradeArc(A, B, k);
    const tier = Math.max(visualTierOf(A), visualTierOf(B));
    for (let j = 0; j < 2; j++) {
      const s = reduceMotion ? (0.3 + j * 0.4) : ((t / 5.8 + k * 0.31 + j * 0.5) % 1);
      const p = j ? 1 - s : s;
      const { gx, gy, tx, ty } = evalQuad(arc, p);
      const dir = (j ? -tx : tx) < 0 ? -1 : 1;
      const cx0 = ((Math.floor(gx) % W) + W) % W, cy0 = Math.max(0, Math.min(H - 1, Math.floor(gy)));
      const onSea = sim.elev[cy0 * W + cx0] < 0;
      const trPng = window.Sprites && Sprites.trade(tier, onSea);
      const sp = trPng || getTradeSprite(tier, onSea);
      const bob = reduceMotion ? 0 : (onSea ? Math.sin(t * 2.8 + k + j * 2) * cw * 0.045 : Math.abs(Math.sin(t * 5.8 + k + j * 2)) * -cw * 0.03);  // 걸음은 살짝만 튀어서 바닥에 붙어 보이게 한다
      const tilt = reduceMotion ? 0 : (onSea ? Math.sin(t * 2.2 + k + j * 2) * 0.075 : Math.sin(t * 5.8 + k + j * 2) * 0.035);
      const sz = Math.max(15, cw * (trPng ? (vz < 1.25 ? 0.88 : 1.06) : 0.78));

      // 해상 선박 뒤 은은한 물보라(항적) 트레일
      if (onSea && !reduceMotion) {
        const wakeDir = j ? 1 : -1;
        for (let wIdx = 1; wIdx <= 3; wIdx++) {
          const wp = Math.max(0, Math.min(1, p + wakeDir * wIdx * 0.032));
          const wPos = evalQuad(arc, wp);
          mx.fillStyle = `rgba(232, 250, 255, ${(0.42 - wIdx * 0.11).toFixed(2)})`;
          mx.beginPath();
          mx.ellipse(wPos.gx * cw, wPos.gy * cw + sz * 0.10, sz * (0.20 + wIdx * 0.05), sz * 0.055, 0, 0, Math.PI * 2);
          mx.fill();
        }
      }

      // 접지 그림자
      // 그림의 발 높이에 그림자를 둔다 (그림 아래쪽 끝 = gy*cw + sz*0.26)
      mx.fillStyle = 'rgba(10, 16, 24, 0.38)';
      mx.beginPath();
      mx.ellipse(gx * cw, gy * cw + sz * 0.26, sz * 0.30, sz * 0.10, 0, 0, Math.PI * 2);
      mx.fill();

      // 이동 방향 반전 + 자연스러운 걸음/파도 흔들림
      mx.save();
      mx.translate(Math.round(gx * cw), Math.round(gy * cw - sz * 0.24 + bob));
      mx.rotate(tilt);
      mx.scale(dir, 1);
      mx.imageSmoothingEnabled = !!trPng;
      // 어두운 은은한 테두리(그림자 번짐)로 초록·파랑 배경과 구분되게 한다
      mx.shadowColor = 'rgba(16, 24, 36, 0.6)'; mx.shadowBlur = Math.max(2, cw * 0.14);
      mx.drawImage(sp, Math.round(-sz / 2), Math.round(-sz * 0.50), Math.round(sz), Math.round(sz));
      mx.restore();

      // 도착 시 귀여운 금빛 반짝임 / 동전 글린트
      if (!reduceMotion && (s < 0.09 || s > 0.91)) {
        const edge = s < 0.09 ? 1 - s / 0.09 : (s - 0.91) / 0.09;
        const gx0 = (j ? arc.ax : arc.ex) * cw;
        const gy0 = (j ? arc.ay : arc.ey) * cw - cw * 0.35 - edge * cw * 0.35;
        mx.fillStyle = `rgba(255, 232, 132, ${(Math.sin(edge * Math.PI) * 0.92).toFixed(2)})`;
        const sr = Math.max(2, cw * 0.10);
        mx.fillRect(gx0 - sr * 1.4, gy0 - sr * 0.35, sr * 2.8, sr * 0.7);
        mx.fillRect(gx0 - sr * 0.35, gy0 - sr * 1.4, sr * 0.7, sr * 2.8);
      }
    }
  });
  mx.restore();
}

// v11 아틀라스 지리 라벨: 축소 시 큰 대양·산맥에 은은한 세리프 지명을 새긴다
let atlasCache = null, atlasSeed = -1;
function getAtlasLabels() {
  if (!sim || !sim.elev) return [];
  if (atlasCache && atlasSeed === sim.seed) return atlasCache;
  atlasSeed = sim.seed;
  const E = sim.elev, out = [];
  const seaNames = ['푸른 대양', '새벽의 바다', '별빛 해협', '남방 해역', '황혼의 바다'];
  const mtnNames = ['백설 산맥', '은빛 봉우리', '거인의 등뼈', '바람 고원'];
  // 가장 넓은 바다 권역 후보 2곳
  const seaCands = [];
  for (let y = 4; y < H - 4; y += 5) for (let x = 5; x < W - 5; x += 7) {
    let deep = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
      if (E[(y + dy) * W + ((x + dx + W) % W)] < -0.06) deep++;
    }
    if (deep >= 26) seaCands.push({ x, y, s: deep });
  }
  seaCands.sort((a, b) => b.s - a.s);
  const used = [];
  const far = (x, y, d) => used.every(u => Math.hypot(u.x - x, u.y - y) > d);
  let si = 0;
  for (const sc of seaCands) {
    if (used.length >= 2) break;
    if (far(sc.x, sc.y, W * 0.28)) {
      used.push(sc);
      out.push({ x: sc.x, y: sc.y, text: seaNames[(sim.seed + si++) % seaNames.length], kind: 'sea' });
    }
  }
  // 가장 높은 산맥 중심 1곳
  let bestM = null;
  for (let y = 4; y < H - 4; y += 3) for (let x = 4; x < W - 4; x += 3) {
    let hi = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (E[(y + dy) * W + ((x + dx + W) % W)] > 0.42) hi++;
    }
    if (hi >= 4 && (!bestM || hi > bestM.s) && far(x, y, W * 0.14)) bestM = { x, y, s: hi };
  }
  if (bestM) out.push({ x: bestM.x, y: bestM.y, text: mtnNames[sim.seed % mtnNames.length], kind: 'mtn' });
  atlasCache = out;
  return out;
}
function drawAtlasLabels(w, h) {
  if (vz >= 1.85 || view !== 'art' || layer !== 'land') return;
  const labels = getAtlasLabels();
  if (!labels.length) return;
  const cw = w / W, dpr = Math.min(2, devicePixelRatio || 1);
  const alpha = Math.max(0, Math.min(1, (1.85 - vz) / 0.75));
  mx.save();
  mx.textAlign = 'center'; mx.textBaseline = 'middle';
  for (const lb of labels) {
    const px = lb.x * cw, py = lb.y * cw;
    const fs = (lb.kind === 'sea' ? 12.5 : 9.5) * dpr / vz;
    mx.font = `italic 600 ${fs.toFixed(1)}px "Noto Serif KR", "Batang", serif`;
    if ('letterSpacing' in mx) mx.letterSpacing = lb.kind === 'sea' ? '0.24em' : '0.14em';
    mx.globalAlpha = (lb.kind === 'sea' ? 0.34 : 0.42) * alpha;
    mx.lineWidth = Math.max(1.5, 2 * dpr / vz);
    mx.strokeStyle = lb.kind === 'sea' ? 'rgba(8, 28, 56, 0.55)' : 'rgba(20, 18, 16, 0.55)';
    mx.strokeText(lb.text, px, py);
    mx.fillStyle = lb.kind === 'sea' ? '#cdeeff' : '#efe2c0';
    mx.fillText(lb.text, px, py);
  }
  mx.restore();
}
function drawCivs(w) {
  const cw = w / W, dpr = Math.min(2, devicePixelRatio || 1), own = sim.civ.owner, L = sim.civ.list.filter(c => c.alive);
  const hovOwner = (hoverCell >= 0 && sim.civ && sim.civ.owner[hoverCell]) ? sim.civ.owner[hoverCell] : null;
  for (const c of L) {  // v13 부드러운 영토 내부 틴트 (지형이 또렷이 비치도록 절제)
    const active = c.id === nationSel || c.id === hovOwner;
    mx.fillStyle = `hsla(${c.hue | 0}, 62%, 52%, ${active ? 0.24 : 0.17})`;
    for (const i of c.cells) mx.fillRect((i % W) * cw, ((i / W) | 0) * cw, cw + 0.5, cw + 0.5);
  }
  // v13 문명 VI 스타일 이중 베벨 리본 국경선
  for (const c of L) {
    const on = c.id === nationSel;
    const hov = c.id === hovOwner;
    const active = on || hov;
    const edges = () => {
      mx.beginPath();
      for (const i of c.cells) {
        const x = (i % W) * cw, y = ((i / W) | 0) * cw;
        const up = i >= W ? i - W : -1, dn = i < N - W ? i + W : -1, lf = i % W ? i - 1 : i + W - 1, rt = i % W === W - 1 ? i - W + 1 : i + 1;
        if (up < 0 || own[up] !== c.id) { mx.moveTo(x, y); mx.lineTo(x + cw, y); }
        if (dn < 0 || own[dn] !== c.id) { mx.moveTo(x, y + cw); mx.lineTo(x + cw, y + cw); }
        if (own[lf] !== c.id) { mx.moveTo(x, y); mx.lineTo(x, y + cw); }
        if (own[rt] !== c.id) { mx.moveTo(x + cw, y); mx.lineTo(x + cw, y + cw); }
      }
    };
    const eraBoost = Math.min(1.38, 0.90 + (c.tech || 0) * 0.08);
    mx.save();
    mx.lineJoin = 'round';
    mx.lineCap = 'round';
    // 1) 얇고 따뜻한 암색 외곽 윤곽 (바다·초원 위 뚜렷한 분리)
    mx.strokeStyle = 'rgba(14, 16, 24, 0.88)';
    mx.lineWidth = (active ? 5.6 : 4.2 * eraBoost) * dpr / Math.max(1, vz * 0.55);
    edges(); mx.stroke();
    // 2) 국가 고유색 리본 밴드
    mx.strokeStyle = `hsla(${c.hue | 0}, 78%, ${active ? 60 : 52}%, ${active ? 0.95 : 0.82})`;
    mx.lineWidth = (active ? 3.4 : 2.3 * eraBoost) * dpr / Math.max(1, vz * 0.55);
    edges(); mx.stroke();
    // 3) 이중 베벨 안쪽 하이라이트(광택 실선)
    if (on || hov || (c.tech || 0) >= 3) {
      mx.shadowColor = on ? '#ffea9f' : `hsla(${c.hue | 0}, 95%, 68%, 0.7)`;
      mx.shadowBlur = (on ? 9 : hov ? 6 : 4) * dpr;
    }
    mx.strokeStyle = on ? '#fff9e0' : `hsla(${c.hue | 0}, 92%, 78%, ${hov ? 0.95 : 0.78})`;
    mx.lineWidth = (active ? 1.35 : 0.95) * dpr / Math.max(1, vz * 0.55);
    edges(); mx.stroke();
    mx.restore();
  }
  mx.lineWidth = Math.max(1.6, 1.8 * dpr);
  // v12 교역로: 부드럽게 휘어진 샴페인 골드 베지어 곡선 + 흐르는 점선 애니메이션
  const trade = sim.civ.routes || [];
  if (trade.length) {
    const tFlow = performance.now() / 1000;
    const redMot = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hovId = (hoverCell >= 0 && sim.civ && sim.civ.owner[hoverCell]) ? sim.civ.owner[hoverCell] : null;
    mx.save();
    mx.setLineDash([cw * 0.42, cw * 0.32]);
    if (!redMot) mx.lineDashOffset = -(tFlow * cw * 0.65);
    trade.forEach((r, k) => {
      const A = L.find(c => c.id === r.a), B = L.find(c => c.id === r.b); if (!A || !B) return;
      const arc = tradeArc(A, B, k);
      const focus = A.id === nationSel || B.id === nationSel || A.id === hovId || B.id === hovId;
      mx.strokeStyle = focus ? 'rgba(255, 228, 134, 0.94)' : 'rgba(242, 212, 136, 0.52)';
      mx.lineWidth = Math.max(1.2, (focus ? 2.1 : 1.35) * dpr);
      mx.beginPath();
      mx.moveTo(arc.ax * cw, arc.ay * cw);
      mx.quadraticCurveTo(arc.cx1 * cw, arc.cy1 * cw, arc.ex * cw, arc.ey * cw);
      mx.stroke();
    });
    mx.restore();
    drawCaravans(trade, L, cw);
  }
  drawDiplomacy(L, cw, dpr);
  const nowS = performance.now() / 1000;
  const wb = sim.civ.wonderBuilt || {};
  for (const c of L) {
    const cx0 = (c.capital % W + 0.5) * cw, cy0 = ((c.capital / W | 0) + 0.5) * cw;
    // 황금기 (c.golden > 0): 반짝이는 황금 오라 고리와 떠오르는 별
    if (c.golden > 0) {
      const pulse = 0.72 + 0.28 * Math.sin(nowS * 3.8 + c.id);
      const rad = cw * (1.25 + 0.2 * pulse);
      mx.save();
      const g = mx.createRadialGradient(cx0, cy0, cw * 0.2, cx0, cy0, rad * 1.4);
      g.addColorStop(0, 'rgba(255,226,118,0.42)'); g.addColorStop(1, 'rgba(255,210,80,0)');
      mx.fillStyle = g; mx.beginPath(); mx.arc(cx0, cy0, rad * 1.4, 0, Math.PI * 2); mx.fill();
      mx.strokeStyle = `rgba(255,232,140,${(0.65 * pulse).toFixed(2)})`; mx.lineWidth = Math.max(1.2, 1.4 * dpr);
      mx.beginPath(); mx.ellipse(cx0, cy0, rad, rad * 0.62, 0, 0, Math.PI * 2); mx.stroke();
      const sd = Math.max(2, cw * 0.14);
      for (let j = 0; j < 3; j++) {
        const q = (nowS * 0.65 + j * 0.33 + c.id * 0.17) % 1;
        const sx = Math.round(cx0 + Math.cos(j * 2.1 + nowS * 1.4) * cw * 1.05);
        const sy = Math.round(cy0 + cw * 0.3 - q * cw * 1.6);
        mx.fillStyle = `rgba(255,248,200,${(1 - q).toFixed(2)})`;
        mx.fillRect(sx - sd, sy, sd * 3, sd); mx.fillRect(sx, sy - sd, sd, sd * 3);
      }
      mx.restore();
    }
    // 가뭄 / 기근 (c.blight > 0): 갈라진 마른 땅 링과 모래 먼지
    if (c.blight > 0) {
      const pulse = 0.6 + 0.3 * Math.sin(nowS * 3 + c.id);
      mx.save();
      mx.strokeStyle = `rgba(218,148,72,${(0.7 * pulse).toFixed(2)})`; mx.lineWidth = Math.max(1.2, 1.3 * dpr);
      mx.setLineDash([cw * 0.25, cw * 0.18]);
      mx.beginPath(); mx.ellipse(cx0, cy0 + cw * 0.15, cw * 1.15, cw * 0.68, 0, 0, Math.PI * 2); mx.stroke();
      mx.setLineDash([]);
      mx.fillStyle = 'rgba(214,174,112,0.72)';
      const dd = Math.max(1.5, cw * 0.12);
      for (let j = 0; j < 4; j++) {
        const dx = Math.round(cx0 + ((nowS * 14 + j * 11 + c.id * 5) % (cw * 2)) - cw);
        const dy = Math.round(cy0 + Math.sin(nowS * 2.5 + j * 1.7) * cw * 0.45);
        mx.fillRect(dx, dy, dd * 1.6, dd);
      }
      mx.restore();
    }
    // 불가사의: 수도 옆 실제 투명 PNG 랜드마크 + 접지 그림자 + 금빛 반짝임 + 청동 개수 배지
    if (c.wonders) {
      const mine = Object.keys(wb).filter(k => wb[k] && wb[k].by === c.id);
      const wCells = placeWonderCells(c, Math.max(1, mine.length));
      mine.forEach((wk, wi) => {
      const wPng = window.Sprites && Sprites.wonder ? Sprites.wonder(wk) : null;
      const wsp = wPng || getWonderSprite(wk);
      const wCell = wCells[wi];
      const wx = (wCell % W + 0.5) * cw, wy = ((wCell / W | 0) + 0.5) * cw;
      const wsz = Math.max(14, cw * (wPng ? 0.92 * 2.3 : 0.68));
      mx.save();
      // 부드러운 타원 접지 그림자
      mx.fillStyle = 'rgba(18, 16, 12, 0.30)';
      mx.beginPath();
      mx.ellipse(wx, wy + wsz * 0.26, wsz * 0.38, wsz * 0.13, 0, 0, Math.PI * 2);
      mx.fill();
      mx.imageSmoothingEnabled = !!wPng;
      if (wPng) mx.imageSmoothingQuality = 'high';
      mx.drawImage(wsp, Math.round(wx - wsz / 2), Math.round(wy - wsz * 0.62), Math.round(wsz), Math.round(wsz));
      // 반짝이는 금빛 십자 스파클
      if (Math.sin(nowS * 4.2 + c.id) > 0.25) {
        const spA = Math.min(1, (Math.sin(nowS * 4.2 + c.id) - 0.25) / 0.75);
        const sd = Math.max(1.5, cw * 0.11);
        const sx = Math.round(wx + wsz * 0.28), sy = Math.round(wy - wsz * 0.42);
        mx.fillStyle = `rgba(255, 245, 189, ${(0.55 + spA * 0.45).toFixed(2)})`;
        mx.fillRect(sx - sd * 1.4, sy - sd * 0.4, sd * 2.8, sd * 0.8);
        mx.fillRect(sx - sd * 0.4, sy - sd * 1.4, sd * 0.8, sd * 2.8);
      }
      // 청동 개수 배지 (2개 이상)
      if (wi === 0 && c.wonders > 1) {
        const bx = wx + wsz * 0.34, by = wy + wsz * 0.16;
        const br = Math.max(5.5, cw * 0.28);
        mx.fillStyle = '#a46f38'; mx.strokeStyle = '#f5d98e'; mx.lineWidth = 1.2;
        mx.beginPath(); mx.arc(bx, by, br, 0, Math.PI * 2); mx.fill(); mx.stroke();
        mx.fillStyle = '#fff5dc'; mx.font = `bold ${Math.max(8, cw * 0.36)}px sans-serif`; mx.textAlign = 'center'; mx.textBaseline = 'middle';
        mx.fillText(String(c.wonders), bx, by + 0.5);
        mx.textAlign = 'left'; mx.textBaseline = 'alphabetic';
      }
      mx.restore();
      });
    }
  }
  const placed = [], order = [...L].sort((a, b) => b.pop - a.pop);  // 큰 나라부터 이름표를 놓는다
  // 멀리서 보면 큰 나라 여덟 곳만 이름을 붙여 글자가 몰리지 않게 하고, 확대하면 모든 나라의 이름을 보인다
  const shown = vz < 1.5 ? order.slice(0, 8) : order;
  for (const c of shown) { const dc = Terrain.nationAnchor(c, sim); drawCapital((dc % W + .5) * cw, ((dc / W | 0) + .5) * cw, cw, c, placed); }  // 영토 무게중심에 가장 가까운 자기 영토 칸 중앙
  for (const b of collectBattles()) drawBattle(b, cw, dpr);
  drawSpeech(cw, dpr);
  for (const b of sim._heroBirths || []) drawHeroBirth(b, cw, dpr);
}
// 전투: 새로 생긴 전투 로그를 모아 7초 동안 보여 준다 (칸 표시, 확대하면 현장을 크게 잘라 보여 준다)
// 말풍선: 상황에 맞는 대사를 나라의 수도 위에 띄운다. 새 대사는 6.5초 동안 보이고, 동시에 최대 3개까지 보인다.
let speechSeen = 0, speechSim = null, speechShow = [];
function wrapBubble(ctx, text, maxW, maxLines) {
  const out = []; let line = '';
  for (const ch of text) {
    const t2 = line + ch;
    if (ctx.measureText(t2).width > maxW && line) { out.push(line); line = ch; if (out.length === maxLines) break; }
    else line = t2;
  }
  if (out.length < maxLines && line) out.push(line);
  if (out.join('').length < text.length && out.length) out[out.length - 1] = out[out.length - 1].slice(0, -1) + '…';
  return out;
}
let bubbleOn = true;
$('bubbleToggle').onclick = () => { bubbleOn = !bubbleOn; $('bubbleToggle').textContent = bubbleOn ? '말풍선 끄기' : '말풍선 켜기'; if (!bubbleOn) speechShow = []; };
function drawSpeech(cw, dpr) {
  const C = sim.civ; if (!C || !C.speech || !C.speech.length) return;
  const now = performance.now();
  if (speechSim !== sim) { speechSim = sim; speechSeen = 0; speechShow = []; }
  // 10년씩 빠르게 진행할 때는 말풍선을 그리지 않는다. 그동안 생긴 말은 건너뛰어 속도를 낮춰도 한꺼번에 쏟아지지 않는다.
  if (!bubbleOn || speed >= 10) { speechSeen = C.speechSeq || speechSeen; speechShow = []; return; }
  for (const s of C.speech) if (s.id > speechSeen) { speechShow.push({ ...s, until: now + 6500 }); speechSeen = s.id; }
  speechShow = speechShow.filter(s => s.until > now).slice(-3);
  if (!speechShow.length) return;
  const cwid = mx.canvas.width, chei = mx.canvas.height, fam = '"Noto Sans KR", sans-serif';
  speechShow.forEach((s, idx) => {
    const x = (s.cell % W + 0.5) * cw, y = ((s.cell / W | 0) + 0.5) * cw;
    if (x < -120 || y < -120 || x > cwid + 120 || y > chei + 120) return;
    const alpha = Math.min(1, (s.until - now) / 1200), fs = Math.round(12 * dpr), pad = Math.round(6 * dpr), maxW = 190 * dpr;
    mx.save(); mx.globalAlpha = alpha;
    mx.font = `${fs}px ${fam}`;
    const lines = wrapBubble(mx, s.text, maxW - pad * 2, 2);
    mx.font = `bold ${fs}px ${fam}`;
    const headW = mx.measureText(s.nation).width;
    mx.font = `${fs}px ${fam}`;
    const bodyW = Math.max(headW, ...lines.map(l => mx.measureText(l).width));
    const bw = Math.min(maxW, bodyW + pad * 2), lh = Math.round(fs * 1.35), bh = pad * 2 + lh * (lines.length + 1);
    const tip = y - cw * 0.3, bottom = tip - Math.max(5 * dpr, cw * 0.25) - idx * 0;
    const bx = Math.min(cwid - bw - 4, Math.max(4, x - bw / 2)), by = bottom - bh;
    const r = 7 * dpr;
    mx.beginPath();
    mx.moveTo(bx + r, by); mx.arcTo(bx + bw, by, bx + bw, by + bh, r); mx.arcTo(bx + bw, by + bh, bx, by + bh, r);
    mx.arcTo(bx, by + bh, bx, by, r); mx.arcTo(bx, by, bx + bw, by, r); mx.closePath();
    mx.fillStyle = 'rgba(255, 250, 236, 0.96)'; mx.fill();
    mx.strokeStyle = 'rgba(120, 86, 30, 0.9)'; mx.lineWidth = Math.max(1, dpr); mx.stroke();
    mx.beginPath(); mx.moveTo(x - 5 * dpr, bottom); mx.lineTo(x + 5 * dpr, bottom); mx.lineTo(x, tip); mx.closePath();
    mx.fillStyle = 'rgba(255, 250, 236, 0.96)'; mx.fill(); mx.stroke();
    mx.textBaseline = 'top'; mx.textAlign = 'left';
    mx.font = `bold ${fs}px ${fam}`; mx.fillStyle = '#8a5a16'; mx.fillText(s.nation, bx + pad, by + pad);
    mx.font = `${fs}px ${fam}`; mx.fillStyle = '#2a2118';
    lines.forEach((l, i) => mx.fillText(l, bx + pad, by + pad + lh * (i + 1)));
    mx.restore();
  });
}
function collectBattles() {
  if (sim._bs === undefined) sim._bs = 0;
  if (!sim._battles) sim._battles = [];
  const now = performance.now();
  if (!sim._heroBirths) sim._heroBirths = [];
  for (let i = sim._bs; i < sim.log.length; i++) { const e = sim.log[i]; if (e.fx === 'war' && e.cell >= 0) sim._battles.push({ cell: e.cell, title: e.title, born: now }); if (e.fx === 'hidden' && e.cell >= 0) sim._heroBirths.push({ cell: e.cell, born: now }); }
  sim._heroBirths = sim._heroBirths.filter(b => now - b.born < 9000);
  sim._bs = sim.log.length;
  sim._battles = sim._battles.filter(b => now - b.born < 7000).slice(-4);
  return sim._battles;
}
function drawBattle(b, cw, dpr) {
  const x = vox + ((b.cell % W + .5) * cw) * vz, y = voy + ((b.cell / W | 0) + .5) * cw * vz, now = performance.now();
  const a = Math.min(1, (1 - (now - b.born) / 7000) * 4), pulse = .5 + .5 * Math.sin(now / 120);
  mx.save(); mx.setTransform(1, 0, 0, 1, 0, 0); mx.globalAlpha = a;
  mx.strokeStyle = '#ff6a50'; mx.lineWidth = 2 * dpr; mx.beginPath(); mx.arc(x, y, (12 + 6 * pulse) * dpr, 0, 7); mx.stroke();
  mx.restore();
}
// 히든 영웅 탄생: 도시 둘레에 금빛 고리와 파란 바깥 고리, 빙글도는 별 여섯 개를 9초 동안 보여 준다
function drawHeroBirth(b, cw, dpr) {
  const x = vox + ((b.cell % W + .5) * cw) * vz, y = voy + ((b.cell / W | 0) + .5) * cw * vz, now = performance.now();
  const t = Math.min(1, (now - b.born) / 9000), a = Math.min(1, (1 - t) * 3), pulse = .5 + .5 * Math.sin(now / 200);
  mx.save(); mx.setTransform(1, 0, 0, 1, 0, 0); mx.globalAlpha = a;
  mx.strokeStyle = '#f6df9a'; mx.lineWidth = 2.5 * dpr; mx.beginPath(); mx.arc(x, y, (16 + 8 * t + 3 * pulse) * dpr, 0, 7); mx.stroke();
  mx.strokeStyle = '#8fd8ff'; mx.lineWidth = 1.2 * dpr; mx.beginPath(); mx.arc(x, y, (25 + 10 * t + 3 * pulse) * dpr, 0, 7); mx.stroke();
  mx.fillStyle = '#fff3c4';
  for (let k = 0; k < 6; k++) { const ang = now / 900 + k * Math.PI / 3, r = (22 + 10 * t) * dpr, sx = x + Math.cos(ang) * r, sy = y + Math.sin(ang) * r; mx.beginPath(); mx.arc(sx, sy, 1.8 * dpr, 0, 7); mx.fill(); }
  mx.restore();
}
// 나라의 최근 사건으로 장면 종류를 고른다 (사건 목록은 sim.log, 날씨는 로그의 fx 값)
const SCENE_NAME = { war: '전쟁', build: '건설', plague: '전염병', famine: '가뭄', festival: '축제', storm: '뇌우', rain: '비', snow: '눈', life: '생활', ruin: '폐허' };
function sceneOf(c) {
  const now = performance.now();
  if (c.sc && now - c.scAt < 1500) return c.sc;
  const recent = sim.log.slice(-80);
  let k = 'life';
  const has = w => recent.some(e => e.title && e.title.includes(c.name) && e.title.includes(w));
  const wx = recent.slice(-30).reverse().find(e => e.fx && ['rain', 'snow', 'storm', 'typhoon'].includes(e.fx) && e.cell >= 0 && c.cells.includes(e.cell));
  if (has('전쟁')) k = 'war';
  else if (has('전염병')) k = 'plague';
  else if (has('가뭄')) k = 'famine';
  else if (has('황금기')) k = 'festival';
  else if (has('시대에 들어섰')) k = 'build';
  else if (wx) k = wx.fx === 'typhoon' ? 'storm' : wx.fx;
  else if (c.pop < c.peak * .4) k = 'ruin';
  c.sc = k; c.scAt = now;
  return k;
}
// 실제 지구의 같은 나이(지구 나이 45.4억 년 기준)

/* ---------- 시작 ---------- */
function start(seed, scId) {
  sim = new Sim(seed, scId && window.Scenarios ? window.Scenarios.byId(scId) : null); $('seed').value = sim.seed; seenLog = 0; ended = ''; slowUntil = 0; acc = 0; aim = null; dirty = true;
  replay = null; setReplayTag('');  // 새로 시작하면 다시 보기는 끝난다
  if (!speed) speed = lastSpeed; $('end').close && $('end').open && $('end').close(); buildSpeedButtons(); renderControls();
}
const newSeed = () => 1 + Math.floor(Math.random() * 999999);

/* ---------- 지도 ---------- */
const map = $('map'), mx = map.getContext('2d'), buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bx = buf.getContext('2d'), img = bx.createImageData(W, H);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = x => x < 0 ? 0 : x > 1 ? 1 : x;
const BLUE = [57, 135, 229], GRAY = [75, 80, 82], RED = [230, 103, 103];
// 간략 지도: 텍스처 없이 칸마다 한 가지 색 (바다 깊이, 얼음, 산, 숲, 풀, 사막)
function flatColor(i) {
  const e = sim.elev[i];
  if (e < 0) return mix([110, 178, 222], [24, 64, 120], cl(-e * 1.4));  // 바다는 깊이에 따라 짙어진다
  return Terrain.BIOME_COLOR[Terrain.biome(e, sim.temp[i], sim.moist[i])];
}
function cellColor(i) {
  const e = sim.elev[i], t = sim.temp[i], sea = e < 0;
  let c;
  if (sea) c = mix([72, 134, 150], [22, 52, 74], cl(-e * 1.6));
  else { c = mix([146, 118, 90], [104, 92, 84], cl(e * 1.3)); const g = cl(sim.veg[i] * 1.7); c = mix(c, sim.moist[i] > .5 ? [62, 112, 62] : [128, 134, 70], g); }
  if (t < -6) c = mix(c, [226, 236, 238], cl((-6 - t) / 5) * .92);
  if (sim.scar[i] > 0) c = mix(c, [42, 24, 20], sim.scar[i] * .8);
  if (sim.dim > 0) c = mix(c, [40, 34, 32], cl(sim.dim * .5));
  return c;
}
let shown = [];
function drawMap() {
  const r = map.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.width / 2 * dpr);
  if (map.width !== w || map.height !== h) { map.width = w; map.height = h; }
  const d = img.data;
  clampView(); updateScale();
  const sdx = shakeAmt > 0.08 ? (Math.random() * 2 - 1) * shakeAmt : 0;
  const sdy = shakeAmt > 0.08 ? (Math.random() * 2 - 1) * shakeAmt : 0;
  shakeAmt *= 0.86; if (shakeAmt < 0.08) shakeAmt = 0;
  // 가로는 지도 끝이 이어지므로 한 바퀴 길이만큼 옆에도 그린다 (세로는 끝에서 멈춘다)
  const trueVox = vox, worldW = w * vz;
  const wrapBase = ((vox % worldW) + worldW) % worldW - worldW;
  const passes = [-1, 0, 1].map(k => wrapBase + k * worldW).filter(ox => ox < w && ox + worldW > 0);
  const terr = (layer === 'land' && view === 'art') ? Terrain.paint(sim, speed > 0 && !sim.over) : null;
  shown = [];
  const drawWorld = ox => {
    vox = ox;
    mx.setTransform(vz, 0, 0, vz, vox + sdx, voy + sdy);  // 이후 모든 그림은 칸 좌표를 따라 확대된다
    if (layer === 'land' && view === 'art') { mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'high'; mx.drawImage(terr, 0, 0, w, h); if (Terrain.paintWaterAnim) Terrain.paintWaterAnim(mx, sim, w, h, performance.now() / 1000); drawClouds(w, h); mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'high'; mx.drawImage(propsLayer(w, h), 0, 0); drawMountainMist(w, h); drawLivingAccents(w, h); drawAmbientWildlife(w, h); drawAtlasLabels(w, h); if (sim.civ) drawCivs(w); drawSunbeams(w, h); mx.save(); mx.fillStyle = 'rgba(255,244,222,0.04)'; mx.fillRect(0, 0, w, h); mx.restore(); }
    else if (layer === 'land') { for (let i = 0; i < N; i++) { const c = flatColor(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } bx.putImageData(img, 0, 0); mx.imageSmoothingEnabled = true; mx.drawImage(buf, 0, 0, w, h); if (sim.civ) drawCivs(w); }
    else { for (let i = 0; i < N; i++) { const c = cellColor(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } bx.putImageData(img, 0, 0); mx.imageSmoothingEnabled = true; mx.drawImage(buf, 0, 0, w, h); }
    const cw = w / W, mark = (cell, rad, col) => { mx.strokeStyle = col; mx.lineWidth = 2 * dpr; mx.beginPath(); mx.arc((cell % W + .5) * cw, ((cell / W | 0) + .5) * cw, rad * cw, 0, 7); mx.stroke(); };
    drawAftermath(w);
    drawFx(w);
    if (aim && hoverCell >= 0) {
      const AIM_COLORS = {
        rain: '#6ec5ff', snow: '#dff4ff', storm: '#ffe159', typhoon: '#7bd6f0',
        heat: '#ff8a3d', cold: '#78d5ff', patron: '#f2cf72', innov: '#6ce6f5',
        rivalry: '#ff7e6b', impact: '#ff6b2b', volcano: '#ff5521'
      };
      const col = AIM_COLORS[aim] || '#f5d273';
      const rad = (Sim.POWERS[aim].range || 1) * cw;
      const tx = (hoverCell % W + 0.5) * cw, ty = ((hoverCell / W | 0) + 0.5) * cw;
      const t = performance.now() / 1000;
      mx.save();
      mx.fillStyle = col; mx.globalAlpha = 0.14 + 0.05 * Math.sin(t * 5);
      mx.beginPath(); mx.arc(tx, ty, rad, 0, Math.PI * 2); mx.fill();
      mx.globalAlpha = 0.95; mx.strokeStyle = col; mx.lineWidth = Math.max(1.8, 2 * dpr / vz);
      mx.setLineDash([Math.max(4, cw * 0.45), Math.max(3, cw * 0.3)]);
      mx.lineDashOffset = -t * 14;
      mx.beginPath(); mx.arc(tx, ty, rad, 0, Math.PI * 2); mx.stroke();
      mx.setLineDash([]);
      // 중앙 조준 십자
      const cr = Math.max(4, cw * 0.35);
      mx.beginPath(); mx.moveTo(tx - cr, ty); mx.lineTo(tx + cr, ty); mx.moveTo(tx, ty - cr); mx.lineTo(tx, ty + cr); mx.stroke();
      mx.restore();
    }
    mx.setTransform(1, 0, 0, 1, 0, 0);
  };
  for (const ox of passes) drawWorld(ox);
  vox = trueVox;
  // v5 시대 분위기 색조 (은은한 비파괴 틴트)
  if (sim.civ && sim.civ.list) {
    const alive = sim.civ.list.filter(c => c.alive);
    const topEra = alive.length ? Math.max(0, ...alive.map(c => c.tech || 0)) : 0;
    const tint = topEra <= 3 ? 'rgba(255,224,158,0.045)' : topEra <= 5 ? 'rgba(235,190,120,0.055)' : 'rgba(155,235,230,0.045)';
    mx.fillStyle = tint; mx.fillRect(0, 0, w, h);
  }
  // v5 고전 지도 앤틱 비네트 (안쪽 그림자)
  const vg = mx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,12,22,0.28)');
  mx.fillStyle = vg; mx.fillRect(0, 0, w, h);
  // v5 재해 짧은 플래시
  if (flashAlpha > 0.01) {
    mx.fillStyle = flashColor; mx.globalAlpha = flashAlpha; mx.fillRect(0, 0, w, h);
    mx.globalAlpha = 1; flashAlpha *= 0.8; if (flashAlpha < 0.01) flashAlpha = 0;
  }
}
/* ---------- 연출: 나무·바위, 구름 그림자, 이펙트 ---------- */
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
// 바깥 테두리(외곽선)를 붙인다
function outlined(src, P, col) {
  const S = src.width, o = document.createElement('canvas'); o.width = o.height = S + P * 2;
  const g = o.getContext('2d');
  for (let a = 0; a < 16; a++) { const r = P * (a % 2 ? .65 : 1), t = a / 16 * 6.2832; g.drawImage(src, P + Math.cos(t) * r, P + Math.sin(t) * r); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, o.width, o.height);
  g.globalCompositeOperation = 'source-over'; g.drawImage(src, P, P);
  return o;
}
function paint64(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(32, 56, 17, 4.5, 0, 0, 7); g.fill();
  draw(g); return outlined(c, 4, 'rgba(8,16,12,.85)');
}
function tierTree(g, cx, tiers, dark, light) {
  for (const [b, hw, apex] of tiers) {
    g.fillStyle = dark; g.beginPath(); g.moveTo(cx, apex); g.lineTo(cx + hw, b); g.lineTo(cx, b); g.fill();
    g.fillStyle = light; g.beginPath(); g.moveTo(cx, apex); g.lineTo(cx - hw, b); g.lineTo(cx, b); g.fill();
  }
}
function blob(g, list, dark, light) {
  for (const [x, y, r] of list) { g.fillStyle = dark; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  for (const [x, y, r] of list) { g.fillStyle = light; g.beginPath(); g.arc(x - r * .28, y - r * .3, r * .6, 0, 7); g.fill(); }
}
const PROPS = {
  // 파스텔 톤: 나무 줄기는 따뜻한 갈색, 잎은 민트와 세이지 녹색, 바위는 연보라 회색
  conifer: paint64(g => { g.fillStyle = '#c9a08a'; g.fillRect(29, 46, 6, 10); tierTree(g, 32, [[54, 19, 12], [42, 15, 20], [32, 11, 8]], 'hsl(158 34% 58%)', 'hsl(146 42% 78%)'); }),
  broad: paint64(g => { g.fillStyle = '#c9a08a'; g.fillRect(29, 42, 6, 14); blob(g, [[32, 26, 17], [20, 34, 11], [44, 34, 11], [32, 16, 11]], 'hsl(120 30% 60%)', 'hsl(104 44% 82%)'); }),
  bush: paint64(g => { blob(g, [[22, 46, 9], [34, 42, 11], [45, 47, 8]], 'hsl(112 30% 62%)', 'hsl(98 46% 84%)'); }),
  rock: paint64(g => { g.fillStyle = '#9d98b4'; g.beginPath(); g.moveTo(14, 54); g.lineTo(22, 26); g.lineTo(38, 18); g.lineTo(50, 30); g.lineTo(52, 54); g.fill(); g.fillStyle = '#dcd8ea'; g.beginPath(); g.moveTo(14, 54); g.lineTo(22, 26); g.lineTo(38, 18); g.lineTo(30, 36); g.fill(); })
};
let propsCv = null, propsAt = -1e9;
// 라그나로크 스타일 귀여운 2D 도트 스프라이트 (정수 픽셀 격자 -> 선명한 스케일링)
function mkPixelSprite(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const px = (x, y, col, rw = 1, rh = 1) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, rw | 0, rh | 0); };
  fn(px);
  return c;
}
const PIX_SPRITES = {
  broad: mkPixelSprite(16, 18, px => {
    px(4, 15, 'rgba(20,40,18,0.28)', 8, 2); // 그림자
    px(6, 11, '#5a3a22', 4, 5); px(7, 11, '#8c5c36', 2, 5); // 줄기
    // 외곽선
    px(4, 2, '#244a26', 8, 1); px(2, 3, '#244a26', 12, 8); px(3, 11, '#244a26', 10, 1);
    // 둥근 수관
    px(4, 3, '#4c9e44', 8, 8); px(3, 4, '#4c9e44', 10, 6);
    px(4, 3, '#6cc456', 6, 6); px(3, 5, '#6cc456', 8, 4);
    px(5, 3, '#94df6e', 5, 3); px(4, 4, '#94df6e', 3, 3); // 햇빛 하이라이트
    px(5, 9, '#397b35', 6, 2); // 아랫부분 그늘
  }),
  conifer: mkPixelSprite(14, 18, px => {
    px(3, 15, 'rgba(18,36,24,0.28)', 8, 2);
    px(6, 13, '#5a3a22', 2, 3); px(6, 13, '#7d512f', 1, 3);
    // 맨 위 층
    px(6, 1, '#1e4230', 2, 2); px(5, 3, '#1e4230', 4, 2); px(4, 5, '#1e4230', 6, 2);
    px(6, 2, '#53b874', 1, 2); px(5, 4, '#53b874', 2, 2); px(7, 3, '#2e7d52', 2, 3);
    // 중간 층
    px(3, 7, '#1e4230', 8, 3); px(4, 7, '#4aa869', 3, 2); px(7, 7, '#2a724b', 3, 2);
    // 아래 층
    px(2, 10, '#1e4230', 10, 3); px(3, 10, '#3e965d', 4, 2); px(7, 10, '#256643', 4, 2);
    px(5, 3, '#7ee091', 1, 1); px(4, 7, '#7ee091', 1, 1);
  }),
  snowpine: mkPixelSprite(14, 18, px => {
    px(3, 15, 'rgba(20,38,52,0.24)', 8, 2);
    px(6, 13, '#5a3a22', 2, 3);
    px(6, 1, '#264352', 2, 2); px(5, 3, '#264352', 4, 2); px(4, 5, '#264352', 6, 2);
    px(6, 2, '#f2f9ff', 2, 2); px(5, 4, '#dcecf7', 4, 1);
    px(3, 7, '#264352', 8, 3); px(4, 7, '#f2f9ff', 6, 1); px(4, 8, '#6ca49a', 6, 1);
    px(2, 10, '#264352', 10, 3); px(3, 10, '#eef7fd', 8, 1); px(3, 11, '#4b807a', 8, 1);
  }),
  palm: mkPixelSprite(14, 18, px => {
    px(4, 15, 'rgba(60,44,18,0.25)', 7, 2);
    px(7, 11, '#8c6137', 2, 5); px(6, 8, '#8c6137', 2, 4); px(5, 5, '#a87846', 2, 4);
    px(2, 3, '#2c6b34', 10, 2); px(1, 5, '#2c6b34', 4, 2); px(9, 5, '#2c6b34', 4, 2);
    px(4, 2, '#62c459', 6, 2); px(2, 4, '#4ca846', 3, 2); px(9, 4, '#4ca846', 3, 2);
    px(5, 5, '#6b4726', 1, 1); px(7, 5, '#6b4726', 1, 1); // 코코넛
  }),
  bush: mkPixelSprite(12, 10, px => {
    px(2, 7, 'rgba(20,40,18,0.24)', 8, 2);
    px(2, 3, '#244a26', 8, 4); px(3, 2, '#244a26', 6, 1);
    px(3, 3, '#4c9e44', 6, 3); px(4, 2, '#78cf5f', 4, 2);
    px(4, 4, '#ff99bd', 1, 1); px(7, 3, '#ffe56b', 1, 1); px(6, 5, '#fffbe6', 1, 1); // 꽃봉오리
  }),
  rock: mkPixelSprite(12, 10, px => {
    px(2, 7, 'rgba(24,22,28,0.25)', 8, 2);
    px(2, 4, '#4b4744', 8, 4); px(3, 2, '#4b4744', 6, 2);
    px(3, 4, '#9b958b', 6, 3); px(4, 3, '#c7c1b6', 4, 2); px(7, 4, '#7a756d', 2, 3);
    px(3, 4, '#6aa84f', 2, 1); // 이끼 포인트
  }),
  cactus: mkPixelSprite(10, 14, px => {
    px(3, 12, 'rgba(60,44,18,0.22)', 5, 2);
    px(4, 2, '#25522c', 3, 11); px(1, 5, '#25522c', 3, 4); px(7, 4, '#25522c', 2, 4);
    px(5, 3, '#57b85d', 1, 9); px(2, 6, '#57b85d', 1, 2); px(7, 5, '#419649', 1, 2);
    px(5, 2, '#ff8eb3', 1, 1); // 선인장 꽃
  }),
  peak: mkPixelSprite(24, 20, px => {
    px(2, 17, 'rgba(20,24,38,0.28)', 20, 2);
    // 외곽선 (둥글고 포근한 라그나로크 설산)
    for (let y = 2; y <= 17; y++) {
      const half = Math.round(2 + (y - 2) * 0.62);
      px(12 - half, y, '#3e4252', half * 2, 1);
    }
    // 바위 몸통 (왼쪽 햇빛 / 오른쪽 서늘한 그늘)
    for (let y = 8; y <= 16; y++) {
      const half = Math.round(1 + (y - 2) * 0.56);
      px(12 - half, y, '#9b968e', half, 1);
      px(12, y, '#6f7386', half, 1);
      if (y % 3 === 0) px(12 - half + 2, y, '#b8b2a8', 2, 1);
    }
    // 포근한 만년설 모자
    for (let y = 3; y <= 9; y++) {
      const half = Math.round(1 + (y - 2) * 0.56);
      const wave = (y === 9) ? 1 : 0;
      px(12 - half, y, '#f4f9fd', half + wave, 1);
      px(12, y, '#cfe0ee', Math.max(1, half - wave), 1);
    }
    px(11, 2, '#ffffff', 2, 1);
  })
};

function propsLayer(w, h) {
  const now = performance.now();
  if (propsCv && propsCv.width === w && propsCv.height === h && now - propsAt < 650) return propsCv;
  propsAt = now;
  if (!propsCv || propsCv.width !== w || propsCv.height !== h) { propsCv = document.createElement('canvas'); propsCv.width = w; propsCv.height = h; }
  const g = propsCv.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = !!(window.Sprites && Sprites.prop('broad'));
  const cw = w / W;
  const ks = vz < 1.5 ? 0.86 : 1;
  const items = [];
  const add = (im, x, y, sz) => { if (im) items.push({ im, x, y, sz }); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, e = sim.elev[i];
    if (e <= 0) continue;
    const kind = Terrain.biome(e, sim.temp[i], sim.moist[i]), veg = sim.veg[i], tc = sim.temp[i], wet = sim.moist[i];
    const r = (k, s) => hash(x * 7 + k, y * 13 + s);
    if (kind === 'mountain' || kind === 'highland' || kind === 'snowpeak') {
      const n = kind === 'mountain' ? 1 : 2;
      for (let k = 0; k < n; k++) add((window.Sprites && Sprites.prop('peak')) || PIX_SPRITES.peak, (x + 0.25 + r(k, 1) * 0.5) * cw, (y + 0.45 + r(k, 2) * 0.42) * cw, cw * (0.9 + r(k, 3) * 0.28) * ks);
      if (r(9, 4) < 0.72) add((window.Sprites && Sprites.prop('rock')) || PIX_SPRITES.rock, (x + 0.2 + r(20, 5) * 0.6) * cw, (y + 0.52 + r(20, 6) * 0.38) * cw, cw * (0.36 + r(1, 7) * 0.14) * ks);
      continue;
    }
    if (kind === 'ice') {
      if (r(2, 13) < 0.28) add((window.Sprites && Sprites.prop('snowpine')) || PIX_SPRITES.snowpine, (x + 0.28 + r(3, 14) * 0.44) * cw, (y + 0.42 + r(4, 15) * 0.42) * cw, cw * (0.58 + r(5, 16) * 0.18) * ks);
      continue;
    }
    if (kind === 'desert') {
      if (r(3, 8) < 0.24) add((window.Sprites && Sprites.prop('cactus')) || PIX_SPRITES.cactus, (x + 0.3 + r(4, 9) * 0.4) * cw, (y + 0.45 + r(5, 9) * 0.4) * cw, cw * 0.44 * ks);
      else if (r(6, 8) < 0.22) add((window.Sprites && Sprites.prop('rock')) || PIX_SPRITES.rock, (x + 0.3 + r(7, 9) * 0.4) * cw, (y + 0.48 + r(8, 9) * 0.38) * cw, cw * 0.32 * ks);
      continue;
    }
    const xl = (x + W - 1) % W, xr = (x + 1) % W;
    const coastal = sim.elev[y * W + xl] < 0 || sim.elev[y * W + xr] < 0 || (y > 0 && sim.elev[(y - 1) * W + x] < 0) || (y < H - 1 && sim.elev[(y + 1) * W + x] < 0);
    if (coastal && tc >= 16 && r(1, 19) < 0.42) {
      add((window.Sprites && Sprites.prop('palm')) || PIX_SPRITES.palm, (x + 0.28 + r(2, 20) * 0.44) * cw, (y + 0.4 + r(3, 21) * 0.44) * cw, cw * 0.62 * ks);
      continue;
    }
    const n = Math.floor(veg * (vz < 1.5 ? 2.1 : 3.4));
    for (let k = 0; k < n; k++) {
      let pick = tc < 6 ? (tc < 0 ? 'snowpine' : 'conifer') : (kind === 'tropical' || wet > 0.5) ? 'broad' : 'bush';
      if (kind === 'grass' && r(k + 50, 12) < 0.55) pick = 'bush';
      const sz = pick === 'bush' ? 0.36 : pick === 'broad' ? 0.66 : 0.62;
      const pName = pick === 'conifer' ? 'pine' : (pick === 'broad' && r(k + 77, 3) < 0.25 ? 'fruit' : pick);
      const pPng = window.Sprites && Sprites.prop(pName);
      add(pPng || PIX_SPRITES[pick], (x + 0.16 + r(k + 30, 10) * 0.68) * cw, (y + 0.28 + r(k + 30, 11) * 0.6) * cw, cw * (sz + r(k + 30, 12) * 0.16) * (pPng ? 1.18 : 1) * ks);
    }
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    const hh = Math.round(it.sz), ww = Math.round(hh * it.im.width / it.im.height);
    // v11 접지 그림자 데칼 (나무·산·선인장이 지형 위에 자연스럽게 안착)
    const srx = ww * 0.36, sry = Math.max(2, hh * 0.12);
    g.fillStyle = 'rgba(20, 26, 18, 0.24)';
    g.beginPath();
    g.ellipse(it.x, it.y + hh * 0.05, srx, sry, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(it.im, Math.round(it.x - ww / 2), Math.round(it.y - hh * 0.85), ww, hh);
  }
  return propsCv;
}
// 떠다니는 구름 그림자

// v13 대기 원근감: 북서쪽 대각선 햇살(선빔) & 고산지대 파스텔 안개
function drawSunbeams(w, h) {
  const redMot = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t = redMot ? 0 : performance.now() / 1000;
  const drift = Math.sin(t * 0.14) * w * 0.03;
  mx.save();
  mx.globalCompositeOperation = 'screen';
  // 은은한 북서쪽 햇빛 글로우
  const g0 = mx.createRadialGradient(w * 0.08 + drift, h * 0.04, 0, w * 0.12 + drift, h * 0.08, w * 0.55);
  g0.addColorStop(0, 'rgba(255, 240, 198, 0.085)');
  g0.addColorStop(0.45, 'rgba(255, 232, 182, 0.032)');
  g0.addColorStop(1, 'rgba(255, 232, 182, 0)');
  mx.fillStyle = g0;
  mx.fillRect(0, 0, w, h);
  // 대각선 빛줄기 2가닥 (아주 은은하게)
  for (let k = 0; k < 2; k++) {
    const sx = w * (0.06 + k * 0.16) + drift * (k ? 1.2 : 0.7);
    const beam = mx.createLinearGradient(sx, 0, sx + w * 0.28, h * 0.65);
    beam.addColorStop(0, 'rgba(255, 244, 210, 0.055)');
    beam.addColorStop(0.5, 'rgba(255, 238, 196, 0.02)');
    beam.addColorStop(1, 'rgba(255, 238, 196, 0)');
    mx.fillStyle = beam;
    mx.beginPath();
    mx.moveTo(sx, 0);
    mx.lineTo(sx + w * 0.09, 0);
    mx.lineTo(sx + w * 0.38, h * 0.70);
    mx.lineTo(sx + w * 0.20, h * 0.70);
    mx.closePath();
    mx.fill();
  }
  mx.restore();
}

let mistPeaks = null, mistSeed = -1;
function drawMountainMist(w, h) {
  if (!sim || !sim.elev) return;
  if (!mistPeaks || mistSeed !== sim.seed) {
    mistSeed = sim.seed;
    mistPeaks = [];
    for (let y = 2; y < H - 2; y += 2) {
      for (let x = 2; x < W - 2; x += 3) {
        if (sim.elev[y * W + x] > 0.44) {
          mistPeaks.push({ x: x + 0.5, y: y + 0.5, p: hash(x, y) * 6.28 });
          if (mistPeaks.length >= 10) break;
        }
      }
      if (mistPeaks.length >= 10) break;
    }
  }
  if (!mistPeaks.length) return;
  const redMot = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t = redMot ? 0 : performance.now() / 1000;
  const cw = w / W;
  mx.save();
  for (const m of mistPeaks) {
    const ox = Math.sin(t * 0.22 + m.p) * cw * 0.65;
    const oy = Math.cos(t * 0.16 + m.p) * cw * 0.15;
    const px = m.x * cw + ox, py = m.y * cw + oy;
    const rx = cw * 1.65, ry = cw * 0.62;
    const mg = mx.createRadialGradient(px, py, 0, px, py, rx);
    mg.addColorStop(0, 'rgba(238, 246, 255, 0.16)');
    mg.addColorStop(0.55, 'rgba(226, 238, 248, 0.06)');
    mg.addColorStop(1, 'rgba(226, 238, 248, 0)');
    mx.fillStyle = mg;
    mx.beginPath();
    mx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    mx.fill();
  }
  mx.restore();
}
function drawClouds(w, h) {
  const t = performance.now() / 1000;
  mx.save();
  mx.imageSmoothingEnabled = false;
  for (let k = 0; k < 5; k++) {
    const spd = 0.008 + (k % 3) * 0.004;
    const u = ((t * spd + k * 0.23) % 1.35) - 0.18;
    const x = Math.round(u * w);
    const y = Math.round(h * (0.14 + ((k * 0.19) % 0.68)));
    const sc = Math.max(6, Math.round(w / (k % 2 ? 120 : 95)));
    // 부드럽고 반투명한 도트 구름 그림자
    mx.fillStyle = 'rgba(12, 22, 36, 0.09)';
    mx.fillRect(x - sc * 4, y, sc * 8, sc * 2);
    mx.fillRect(x - sc * 3, y - sc, sc * 6, sc);
    mx.fillRect(x - sc, y - sc * 2, sc * 3, sc);
    // 아주 옅은 흰 구름 하이라이트
    mx.fillStyle = 'rgba(240, 248, 255, 0.08)';
    mx.fillRect(x - sc * 4, y - sc * 3, sc * 7, sc * 2);
    mx.fillRect(x - sc * 2, y - sc * 4, sc * 4, sc);
  }
  mx.restore();
}
// 이펙트: 충돌은 충격파와 먼지, 화산은 연기
const fx = [];
let shakeAmt = 0, flashAlpha = 0, flashColor = '#fff6dc';
function triggerJuice(amt, fAlpha, fCol) {
  if (amt > shakeAmt) shakeAmt = Math.min(8, amt);
  if (fAlpha > flashAlpha) { flashAlpha = Math.min(0.28, fAlpha); flashColor = fCol || '#fff6dc'; }
}
const FX_LIFE = { impact: 3.0, volcano: 5.6, era: 3.4, war: 2.0, rain: 5.2, snow: 6.2, storm: 4.8, typhoon: 6.2, heat: 5.2, cold: 5.2, patron: 4.0, innov: 4.0, rivalry: 4.0, plague: 4.5, golden: 4.5, famine: 4.6, peace: 3.8 };
const aftermath = [];
function addAftermath(cell, kind) {
  if (cell == null || cell < 0) return;
  aftermath.push({ x: (cell % W) + 0.5, y: ((cell / W) | 0) + 0.5, kind: kind || 'smoke', born: performance.now(), life: kind === 'scorch' ? 12 : 9.5 });
  if (aftermath.length > 18) aftermath.splice(0, aftermath.length - 18);
}
function addFx(cell, kind, label) {
  const x = cell % W + .5, y = (cell / W | 0) + .5, now = performance.now();
  // 시대 글자는 가까이 있는 것이 이미 떠 있으면 겹치지 않게 건너뛴다 (한 번에 여러 나라가 올라서면 글자가 포개진다)
  if (kind === 'era' && fx.some(f => f.kind === 'era' && now - f.born < FX_LIFE.era * 1000 && Math.hypot(f.x - x, f.y - y) < 9)) return;
  fx.push({ x, y, kind, label, born: now }); if (fx.length > 20) fx.splice(0, fx.length - 20);
  if (kind === 'impact') triggerJuice(5.5, 0.24, '#ffe8b0');
  else if (kind === 'volcano') triggerJuice(3.5, 0.14, '#ffb27a');
  else if (kind === 'storm') triggerJuice(2.2, 0.12, '#fff8c7');
}
function pickLand() { for (let k = 0; k < 300; k++) { const i = Math.floor(Math.random() * N); if (sim.elev[i] > 0) return i; } return 0; }
// 귀여운 도트 구름 그리기 헬퍼
function drawPixelCloud(cx0, cy0, sc, dark, mid, hi) {
  const px = (dx, dy, col, w = 1, h = 1) => { mx.fillStyle = col; mx.fillRect(Math.round(cx0 + dx * sc), Math.round(cy0 + dy * sc), Math.max(1, Math.round(w * sc)), Math.max(1, Math.round(h * sc))); };
  px(-6, 0, dark, 12, 3); px(-5, -2, dark, 10, 2); px(-2, -4, dark, 5, 2);
  px(-5, -1, mid, 10, 3); px(-4, -2, mid, 8, 2); px(-1, -3, mid, 4, 2);
  px(-3, -2, hi, 4, 1); px(-1, -3, hi, 3, 1);
}

function drawCivFx(f, p, X, Y, cw) {
  const R = cw * 5.8, r = k => hash01(k + f.x * 17 + f.y * 31);
  const fade = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : Math.min(1, p * 5);
  const dot = Math.max(2, Math.round(cw * 0.22));
  mx.imageSmoothingEnabled = false;

  if (f.kind === 'rain' || f.kind === 'storm') {
    const storm = f.kind === 'storm';
    // 둥둥 떠다니는 도트 비구름 / 먹구름
    mx.globalAlpha = fade * (storm ? 0.94 : 0.88);
    drawPixelCloud(X + Math.sin(p * 4) * cw * 0.6, Y - R * 0.62, Math.max(2, cw * 0.48),
      storm ? '#1e2738' : '#3a4f6b', storm ? '#344259' : '#6580a1', storm ? '#556985' : '#9ab4cf');
    drawPixelCloud(X - cw * 1.9 + Math.cos(p * 3) * cw * 0.4, Y - R * 0.46, Math.max(1.6, cw * 0.36),
      storm ? '#1a2230' : '#344761', storm ? '#2e3a4f' : '#566f8f', storm ? '#4c5e78' : '#8aa5c2');

    // 대각선 도트 빗줄기
    mx.fillStyle = storm ? '#a8d6ff' : '#8cd0ff';
    mx.globalAlpha = fade * 0.88;
    for (let j = 0; j < 42; j++) {
      const rx = X + (r(j) * 2 - 1) * R * 0.92;
      const q = (r(j + 99) + p * 3.6) % 1;
      const ry = Y - R * 0.45 + q * R * 1.15;
      mx.fillRect(Math.round(rx - q * cw * 0.5), Math.round(ry), Math.max(1.5, dot * 0.6), Math.max(4, cw * 0.55));
      // 바닥 물방울 파문 도트
      if (q > 0.88) {
        mx.fillStyle = 'rgba(220,248,255,0.75)';
        mx.fillRect(Math.round(rx - dot * 1.2), Math.round(ry + cw * 0.35), dot * 2.4, Math.max(1, dot * 0.5));
        mx.fillStyle = storm ? '#a8d6ff' : '#8cd0ff';
      }
    }
    // 뇌우: 찌릿찌릿 황백색 도트 낙뢰 + 섬광
    if (storm && (Math.floor(p * 16) % 4 === 0)) {
      mx.globalAlpha = 0.28; mx.fillStyle = '#fff5bd';
      mx.beginPath(); mx.arc(X, Y + cw * 0.2, R * 0.95, 0, Math.PI * 2); mx.fill();
      mx.globalAlpha = 1; mx.strokeStyle = '#ffdf4d'; mx.lineWidth = Math.max(3, cw * 0.32); mx.beginPath();
      let lx = X + (r(Math.floor(p * 8)) - 0.5) * cw * 2, ly = Y - R * 0.58;
      mx.moveTo(lx, ly);
      const pts = [];
      for (let s = 1; s <= 5; s++) {
        lx += (r(s + Math.floor(p * 10)) - 0.5) * cw * 1.9;
        ly += R * 0.2;
        mx.lineTo(lx, ly); pts.push([lx, ly]);
      }
      mx.stroke();
      mx.strokeStyle = '#ffffff'; mx.lineWidth = Math.max(1.4, cw * 0.14); mx.stroke();
      // 잔가지 번개
      if (pts[2]) { mx.beginPath(); mx.moveTo(pts[2][0], pts[2][1]); mx.lineTo(pts[2][0] + cw * 1.1, pts[2][1] + cw * 1.0); mx.stroke(); }
    }
  } else if (f.kind === 'snow') {
    mx.globalAlpha = fade * 0.88;
    drawPixelCloud(X + Math.sin(p * 2.5) * cw * 0.5, Y - R * 0.62, Math.max(2, cw * 0.45), '#7a95b3', '#b8cde0', '#f0f7fc');
    // 부드럽게 흔들리는 십자 도트 눈송이
    for (let j = 0; j < 44; j++) {
      const q = (r(j + 50) + p * 1.45) % 1;
      const sx = Math.round(X + (r(j) * 2 - 1) * R * 0.95 + Math.sin(p * 5 + j) * cw * 0.55);
      const sy = Math.round(Y - R * 0.55 + q * R * 1.3);
      mx.globalAlpha = fade * (0.65 + r(j + 7) * 0.35);
      mx.fillStyle = j % 3 === 0 ? '#d8f0ff' : '#ffffff';
      const sz = Math.max(2, Math.round(cw * 0.18));
      mx.fillRect(sx, sy, sz, sz);
      if (j % 4 === 0) {
        mx.fillRect(sx - sz, sy, sz * 3, Math.max(1, sz * 0.7));
        mx.fillRect(sx, sy - sz, Math.max(1, sz * 0.7), sz * 3);
      }
    }
    // 바닥 서리 반짝임
    mx.globalAlpha = fade * 0.25; mx.fillStyle = '#e8f6ff';
    mx.beginPath(); mx.ellipse(X, Y + cw * 0.4, R * 0.72, R * 0.42, 0, 0, Math.PI * 2); mx.fill();
  } else if (f.kind === 'typhoon') {
    // 회전하는 다중 소용돌이 도트 태풍
    mx.globalAlpha = fade * 0.92;
    for (let a = 0; a < 4; a++) {
      for (let j = 0; j < 20; j++) {
        const t = j / 20;
        const ang = t * 6.5 + a * (Math.PI / 2) + p * 13;
        const rad = cw * (0.7 + t * 5.8);
        const tx = Math.round(X + Math.cos(ang) * rad);
        const ty = Math.round(Y + Math.sin(ang) * rad * 0.62);
        const sz = Math.max(2, Math.round(cw * (0.22 + t * 0.28)));
        mx.fillStyle = j < 5 ? '#ffffff' : j < 13 ? '#d4edf5' : '#8ac6de';
        mx.fillRect(tx - sz / 2, ty - sz / 2, sz, sz);
      }
    }
    // 태풍의 눈
    mx.fillStyle = 'rgba(20,42,64,0.45)';
    mx.beginPath(); mx.ellipse(X, Y, cw * 0.7, cw * 0.45, 0, 0, Math.PI * 2); mx.fill();
  } else if (f.kind === 'heat') {
    // 국지 가열: 황금 햇살 기둥 + 붉은 열기 파동 + 올라가는 불티
    const g = mx.createRadialGradient(X, Y, 0, X, Y, R * 1.15);
    g.addColorStop(0, 'rgba(255,130,45,0.52)'); g.addColorStop(0.55, 'rgba(255,80,30,0.22)'); g.addColorStop(1, 'rgba(255,60,20,0)');
    mx.globalAlpha = fade * (0.8 + 0.2 * Math.sin(p * 18)); mx.fillStyle = g;
    mx.beginPath(); mx.arc(X, Y, R * 1.15, 0, Math.PI * 2); mx.fill();
    for (let j = 0; j < 18; j++) {
      const q = (r(j + 11) + p * 2.2) % 1;
      const ex = Math.round(X + (r(j) * 2 - 1) * R * 0.75 + Math.sin(p * 8 + j) * cw * 0.3);
      const ey = Math.round(Y + R * 0.4 - q * R * 1.1);
      mx.globalAlpha = fade * (1 - q);
      mx.fillStyle = j % 2 ? '#ffe16b' : '#ff7b33';
      mx.fillRect(ex, ey, dot, dot);
    }
  } else if (f.kind === 'cold') {
    // 국지 냉각: 차가운 청록 냉기 파동 + 다이아몬드 얼음 결정
    const g = mx.createRadialGradient(X, Y, 0, X, Y, R * 1.15);
    g.addColorStop(0, 'rgba(110,210,255,0.5)'); g.addColorStop(0.55, 'rgba(65,165,245,0.22)'); g.addColorStop(1, 'rgba(50,130,220,0)');
    mx.globalAlpha = fade * (0.8 + 0.2 * Math.sin(p * 14)); mx.fillStyle = g;
    mx.beginPath(); mx.arc(X, Y, R * 1.15, 0, Math.PI * 2); mx.fill();
    for (let j = 0; j < 14; j++) {
      const a = j / 14 * Math.PI * 2 + p * 0.8;
      const rad = R * (0.18 + 0.65 * Math.min(1, p * 1.5)) * (0.65 + r(j) * 0.4);
      const cx0 = Math.round(X + Math.cos(a) * rad), cy0 = Math.round(Y + Math.sin(a) * rad * 0.65);
      mx.globalAlpha = fade * (0.7 + 0.3 * Math.sin(p * 16 + j));
      mx.fillStyle = j % 2 ? '#e6f9ff' : '#78d5ff';
      mx.fillRect(cx0 - dot, cy0, dot * 3, dot);
      mx.fillRect(cx0, cy0 - dot, dot, dot * 3);
    }
  } else if (f.kind === 'patron' || f.kind === 'innov' || f.kind === 'rivalry') {
    // 신탁 · 영웅 후원 황금/시안/크림슨 도트 오라
    const isInnov = f.kind === 'innov', isRiv = f.kind === 'rivalry';
    const col = isInnov ? '#6ce6f5' : isRiv ? '#ff6b5a' : '#f7d56a';
    mx.globalAlpha = fade * 0.32;
    const g = mx.createRadialGradient(X, Y, 0, X, Y, cw * 5.2);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    mx.fillStyle = g; mx.beginPath(); mx.arc(X, Y, cw * 5.2, 0, Math.PI * 2); mx.fill();
    mx.globalAlpha = fade * 0.9; mx.strokeStyle = col; mx.lineWidth = Math.max(1.5, cw * 0.14);
    mx.beginPath(); mx.ellipse(X, Y, cw * (1 + p * 4.5), cw * (0.6 + p * 2.7), 0, 0, Math.PI * 2); mx.stroke();
    for (let j = 0; j < 14; j++) {
      const q = (r(j) + p * 1.8) % 1;
      const sx = Math.round(X + (r(j + 15) * 2 - 1) * cw * 3.5);
      const sy = Math.round(Y + cw - q * cw * 5.5);
      mx.fillStyle = j % 2 ? '#ffffff' : col;
      mx.fillRect(sx - dot * 0.8, sy, dot * 2.2, dot * 0.8);
      mx.fillRect(sx, sy - dot * 0.8, dot * 0.8, dot * 2.2);
    }
  } else if (f.kind === 'plague') {
    // 전염병: 보라-초록빛 독기 구름과 흩날리는 포자 도트
    const g = mx.createRadialGradient(X, Y, 0, X, Y, R * 0.9);
    g.addColorStop(0, 'rgba(132,78,168,0.48)'); g.addColorStop(0.55, 'rgba(72,148,86,0.28)'); g.addColorStop(1, 'rgba(60,40,80,0)');
    mx.globalAlpha = fade * (0.75 + 0.25 * Math.sin(p * 12)); mx.fillStyle = g;
    mx.beginPath(); mx.arc(X, Y, R * 0.9, 0, Math.PI * 2); mx.fill();
    for (let j = 0; j < 18; j++) {
      const ang = j * 0.7 + p * 5.2;
      const rad = R * (0.15 + 0.65 * r(j));
      const sx = Math.round(X + Math.cos(ang) * rad);
      const sy = Math.round(Y + Math.sin(ang) * rad * 0.6 - ((p * 2 + r(j + 9)) % 1) * cw * 1.4);
      mx.globalAlpha = fade * 0.85;
      mx.fillStyle = j % 2 ? '#98f06e' : '#c07bff';
      mx.fillRect(sx, sy, dot, dot);
    }
  } else if (f.kind === 'famine') {
    // 가뭄/기근: 메마른 황토빛 파동과 흩날리는 마른 먼지
    const g = mx.createRadialGradient(X, Y, 0, X, Y, R * 0.95);
    g.addColorStop(0, 'rgba(218,154,74,0.45)'); g.addColorStop(1, 'rgba(180,120,50,0)');
    mx.globalAlpha = fade * 0.85; mx.fillStyle = g;
    mx.beginPath(); mx.arc(X, Y, R * 0.95, 0, Math.PI * 2); mx.fill();
    for (let j = 0; j < 14; j++) {
      const dx = Math.round(X + (r(j) * 2 - 1) * R * 0.8 + p * cw * 2.5);
      const dy = Math.round(Y + (r(j + 20) * 2 - 1) * R * 0.5);
      mx.fillStyle = j % 2 ? '#e8c488' : '#b88852';
      mx.fillRect(dx, dy, dot * 1.4, Math.max(1, dot * 0.7));
    }
  } else if (f.kind === 'golden') {
    // 황금기 이벤트: 눈부신 황금 광채 고리와 솟아오르는 별빛
    mx.globalAlpha = fade * 0.92; mx.strokeStyle = '#ffe58f'; mx.lineWidth = Math.max(2, cw * 0.16);
    mx.beginPath(); mx.ellipse(X, Y, cw * (1.2 + p * 5.2), cw * (0.75 + p * 3.1), 0, 0, Math.PI * 2); mx.stroke();
    for (let j = 0; j < 16; j++) {
      const q = (r(j) + p * 1.6) % 1;
      const sx = Math.round(X + (r(j + 14) * 2 - 1) * cw * 3.8);
      const sy = Math.round(Y + cw - q * cw * 5.8);
      mx.fillStyle = j % 2 ? '#fff9db' : '#f2cf72';
      mx.fillRect(sx - dot * 0.8, sy, dot * 2.2, dot * 0.8);
      mx.fillRect(sx, sy - dot * 0.8, dot * 0.8, dot * 2.2);
    }
  } else if (f.kind === 'era') {
    // 시대 전환: 금빛 고리가 퍼지고 시대 이름이 떠오른다
    const q = Math.min(1, p * 3);
    mx.globalAlpha = (1 - p) * 0.92; mx.strokeStyle = '#f5d273'; mx.lineWidth = 2 + 2 * (1 - p);
    mx.beginPath(); mx.arc(X, Y, cw * (1.8 + 8.5 * q), 0, Math.PI * 2); mx.stroke();
    mx.globalAlpha = Math.min(1, (1 - p) * 1.6); mx.font = `bold ${cw * 1.45}px "Noto Serif KR", "Malgun Gothic", serif`; mx.textAlign = 'center';
    mx.lineJoin = 'round'; mx.strokeStyle = 'rgba(8,12,20,.9)'; mx.lineWidth = cw * 0.32;
    const ty = Y - cw * (1.8 + 1.2 * p);
    if (vz >= 2) { mx.strokeText(f.label || '', X, ty); mx.fillStyle = '#fff1c2'; mx.fillText(f.label || '', X, ty); }
    mx.textAlign = 'left';
  } else if (f.kind === 'war') {
    // 전투 불꽃 도트 스파크
    mx.globalAlpha = 1 - p;
    for (let j = 0; j < 14; j++) {
      const a = j * (Math.PI * 2 / 14), rad = cw * (0.8 + p * 4.5);
      mx.fillStyle = j % 2 ? '#ffe58f' : '#ff6b5a';
      mx.fillRect(Math.round(X + Math.cos(a) * rad), Math.round(Y + Math.sin(a) * rad), dot * 1.3, dot * 1.3);
    }
  }
}

function puff(x, y, r, rgb, a) {
  const g = mx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.5, `rgba(${rgb},${a * 0.6})`); g.addColorStop(1, `rgba(${rgb},0)`);
  mx.fillStyle = g; mx.beginPath(); mx.arc(x, y, r, 0, Math.PI * 2); mx.fill();
}

// 유성 충돌: 도트 혜성 꼬리 -> 눈부신 섬광 -> 타원형 충격파 -> 튀어 오르는 용암 파편 -> 먼지 구름
function drawImpact(f, age, life, X, Y, cw) {
  const FALL = 0.55, r = k => hash01(k + f.x * 17 + f.y * 31), fade = age > life * 0.72 ? Math.max(0, 1 - (age - life * 0.72) / (life * 0.28)) : 1;
  const dot = Math.max(2, Math.round(cw * 0.28));
  mx.imageSmoothingEnabled = false;
  if (age < FALL) {
    const q = age / FALL, hx = X - cw * 9.5 * (1 - q), hy = Y - cw * 16.5 * (1 - q);
    const g = mx.createLinearGradient(hx - cw * 7, hy - cw * 12, hx, hy);
    g.addColorStop(0, 'rgba(255,110,30,0)'); g.addColorStop(0.55, 'rgba(255,175,65,0.72)'); g.addColorStop(1, 'rgba(255,248,220,0.98)');
    mx.strokeStyle = g; mx.lineWidth = Math.max(4, cw * 1.3); mx.lineCap = 'round';
    mx.beginPath(); mx.moveTo(hx - cw * 7, hy - cw * 12); mx.lineTo(hx, hy); mx.stroke();
    for (let j = 0; j < 10; j++) {
      const s = (j + 1) / 11;
      mx.globalAlpha = (1 - s) * 0.95; mx.fillStyle = j % 2 ? '#ffe169' : '#ff6b2b';
      mx.fillRect(Math.round(hx - cw * 7 * s + (r(j) - 0.5) * cw * 1.6), Math.round(hy - cw * 12 * s + (r(j + 9) - 0.5) * cw), dot, dot);
    }
    mx.globalAlpha = 1; mx.fillStyle = '#ff9233'; mx.fillRect(Math.round(hx - cw * 0.8), Math.round(hy - cw * 0.8), Math.round(cw * 1.6), Math.round(cw * 1.6));
    mx.fillStyle = '#fff9e6'; mx.fillRect(Math.round(hx - cw * 0.5), Math.round(hy - cw * 0.5), Math.round(cw), Math.round(cw));
    return;
  }
  const ip = Math.min(1, (age - FALL) / (life - FALL)), T = age - FALL;
  const flash = Math.max(0, 1 - T / 0.32);
  if (flash > 0) {
    mx.globalAlpha = flash * fade;
    const g = mx.createRadialGradient(X, Y, 0, X, Y, cw * 10);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffe7a8'); g.addColorStop(1, 'rgba(255,140,40,0)');
    mx.fillStyle = g; mx.beginPath(); mx.arc(X, Y, cw * 10, 0, Math.PI * 2); mx.fill();
  }
  // 충격파 두 겹
  for (let k = 0; k < 2; k++) {
    const kp = Math.min(1, Math.max(0, (T - k * 0.14) / (life - FALL)));
    if (kp <= 0) continue;
    mx.globalAlpha = (1 - kp) * 0.92 * fade;
    mx.strokeStyle = k ? '#ffcf6b' : '#fff5d6'; mx.lineWidth = Math.max(1.5, (1.5 + 2.5 * (1 - kp)));
    mx.beginPath(); mx.ellipse(X, Y, cw * (1 + 8.5 * kp), cw * (1 + 8.5 * kp) * 0.56, 0, 0, Math.PI * 2); mx.stroke();
  }
  // 분화구 붉은 열기 & 도트 파편
  mx.globalAlpha = (1 - ip * 0.45) * fade;
  mx.fillStyle = '#47261c'; mx.beginPath(); mx.ellipse(X, Y, cw * 1.4, cw * 0.85, 0, 0, Math.PI * 2); mx.fill();
  mx.fillStyle = '#ff7b29'; mx.beginPath(); mx.ellipse(X, Y, cw * 0.85, cw * 0.5, 0, 0, Math.PI * 2); mx.fill();
  for (let j = 0; j < 22; j++) {
    const tt = Math.min(T, 1.3), vx = (r(j) * 2 - 1) * cw * 7.2, vy = -(r(j + 40) * 0.7 + 0.5) * cw * 11, gr = cw * 30;
    const x = X + vx * tt, y = Y + vy * tt + 0.5 * gr * tt * tt;
    if (y > Y + cw * 0.4) continue;
    mx.globalAlpha = Math.max(0, 1 - T / 1.3) * fade;
    mx.fillStyle = j % 3 === 0 ? '#ffd059' : j % 3 === 1 ? '#ff6a2a' : '#85705c';
    mx.fillRect(Math.round(x), Math.round(y), dot, dot);
  }
  for (let j = 0; j < 12; j++) {
    const a = j / 12 * Math.PI * 2 + r(j + 60) * 0.5, rr = cw * (1.4 + 3.8 * ip) * (0.6 + r(j + 70) * 0.6);
    mx.globalAlpha = (1 - ip * 0.82) * 0.78 * fade;
    puff(X + Math.cos(a) * rr * 0.9, Y - cw * (1.8 + 8.5 * ip) + Math.sin(a) * rr * 0.35, cw * (1.3 + 2.4 * ip), j % 2 ? '222,206,172' : '180,160,130', 1);
  }
  mx.globalAlpha = 1;
}

// 화산 폭발: 용암 분화구, 포물선 용암탄, 뭉게뭉게 도트 연기, 흩날리는 화산재
function drawVolcano(f, age, life, X, Y, cw) {
  const p = age / life, r = k => hash01(k + f.x * 17 + f.y * 31), fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
  const dot = Math.max(2, Math.round(cw * 0.28));
  mx.imageSmoothingEnabled = false;
  // 분화구 용암 빛
  const pulse = 0.76 + 0.24 * Math.sin(age * 7);
  const g = mx.createRadialGradient(X, Y, 0, X, Y, cw * 5.2);
  g.addColorStop(0, 'rgba(255,180,65,0.85)'); g.addColorStop(0.5, 'rgba(255,95,35,0.28)'); g.addColorStop(1, 'rgba(255,70,25,0)');
  mx.globalAlpha = Math.min(1, age * 2) * pulse * fade; mx.fillStyle = g;
  mx.beginPath(); mx.arc(X, Y, cw * 5.2, 0, Math.PI * 2); mx.fill();
  // 작은 도트 화산 분화구 베이스
  mx.globalAlpha = Math.min(1, age * 3) * fade;
  mx.fillStyle = '#473632'; mx.fillRect(Math.round(X - cw * 1.1), Math.round(Y - cw * 0.4), Math.round(cw * 2.2), Math.round(cw * 0.9));
  mx.fillStyle = '#ff7b29'; mx.fillRect(Math.round(X - cw * 0.6), Math.round(Y - cw * 0.35), Math.round(cw * 1.2), Math.round(cw * 0.45));
  mx.fillStyle = '#ffe580'; mx.fillRect(Math.round(X - cw * 0.3), Math.round(Y - cw * 0.3), Math.round(cw * 0.6), Math.round(cw * 0.28));
  // 연기 기둥
  for (let j = 0; j < 14; j++) {
    const q = (age * 0.25 + j / 14) % 1, rad = cw * (0.8 + q * 2.5);
    mx.globalAlpha = (1 - q) * 0.8 * fade * Math.min(1, age);
    puff(X + Math.sin(j * 2.1 + age * 0.9) * cw * (0.9 + q * 1.6), Y - q * cw * 9.5 - cw * 1.2, rad * 1.5, q < 0.3 ? '148,105,82' : '72,66,64', 1);
  }
  // 도트 용암탄
  for (let j = 0; j < 14; j++) {
    const period = 1.0 + r(j) * 0.65, q = ((age + r(j + 3) * period) % period) / period;
    const vx = (r(j + 11) * 2 - 1) * cw * 3.2, h = cw * (2.6 + r(j + 21) * 3.2);
    const x = X + vx * q, y = Y - 4 * h * q * (1 - q);
    mx.globalAlpha = (1 - q * 0.2) * fade * Math.min(1, age * 2);
    mx.fillStyle = q < 0.45 ? '#ffe56b' : q < 0.8 ? '#ff9d3b' : '#ff5521';
    mx.fillRect(Math.round(x - dot / 2), Math.round(y - dot / 2), dot, dot);
  }
  // 화산재
  for (let j = 0; j < 12; j++) {
    const q = (age * 0.32 + r(j + 50)) % 1, x = X + (r(j + 60) * 2 - 1) * cw * 8.5, y = Y - cw * 6.5 * (1 - q) + cw * 1.2;
    mx.globalAlpha = (q < 0.8 ? 0.78 : 0.78 * (1 - (q - 0.8) / 0.2)) * fade;
    mx.fillStyle = '#3b3330'; mx.fillRect(Math.round(x), Math.round(y), Math.max(2, dot * 0.8), Math.max(2, dot * 0.8));
  }
  mx.globalAlpha = 1;
}

// v16 Tier 2: 전쟁·재난 직후 남는 옅은 연기·그을음 잔향
function drawAftermath(w) {
  if (!aftermath.length) return;
  const redMot = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cw = w / W, now = performance.now();
  mx.save();
  for (let k = aftermath.length - 1; k >= 0; k--) {
    const a = aftermath[k], age = (now - a.born) / 1000;
    if (age > a.life) { aftermath.splice(k, 1); continue; }
    const p = age / a.life, fade = p > 0.6 ? Math.max(0, 1 - (p - 0.6) / 0.4) : Math.min(1, p * 5);
    const px = a.x * cw, py = a.y * cw;
    // 지면 옅은 그을음
    mx.fillStyle = `rgba(38, 32, 28, ${(fade * (a.kind === 'scorch' ? 0.28 : 0.16)).toFixed(3)})`;
    mx.beginPath(); mx.ellipse(px, py + cw * 0.08, cw * 0.36, cw * 0.16, 0, 0, Math.PI * 2); mx.fill();
    // 천천히 피어오르는 연기 가닥 2개
    for (let s = 0; s < 2; s++) {
      const drift = redMot ? 0 : Math.sin(age * 0.9 + s * 2.1 + k) * cw * 0.12;
      const lift = (age * 0.08 + s * 0.22) * cw * 0.9;
      mx.fillStyle = `rgba(110, 108, 106, ${(fade * (0.24 - s * 0.07)).toFixed(3)})`;
      mx.beginPath();
      mx.arc(px + drift, py - lift, Math.max(1.8, cw * (0.12 + s * 0.06 + p * 0.10)), 0, Math.PI * 2);
      mx.fill();
    }
  }
  mx.restore();
}

// v16 Tier 3: 확대 시에만 은은하게 살아 숨 쉬는 환경 디테일 (숲 반딧불/꽃잎 · 얕은 바다 햇빛 윤슬 · 먼 화산/고산 연기)
let accentPeaks = null, accentSeed = -1;
function drawLivingAccents(w, h) {
  if (!sim || !sim.elev || vz < 1.0) return;
  const redMot = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t = redMot ? 0 : performance.now() / 1000;
  const cw = w / W;
  const x0 = Math.max(0, Math.floor(-vox / vz / cw) - 1);
  const x1 = Math.min(W - 1, Math.ceil((w - vox) / vz / cw) + 1);
  const y0 = Math.max(0, Math.floor(-voy / vz / cw) - 1);
  const y1 = Math.min(H - 1, Math.ceil((h - voy) / vz / cw) + 1);
  const E = sim.elev, V = sim.veg, T = sim.temp;

  mx.save();
  // 1) 얕은 바다 햇빛 윤슬 (vz >= 1.0, 최대 24개)
  let glintCount = 0;
  for (let y = y0; y <= y1 && glintCount < 24; y += 2) {
    for (let x = x0; x <= x1 && glintCount < 24; x += 2) {
      const i = y * W + x;
      if (E[i] >= 0 || E[i] < -0.09) continue;
      if (hash(x * 11, y * 17) > 0.36) continue;
      const sh = redMot ? 0.5 : (0.5 + 0.5 * Math.sin(t * 2.1 + x * 1.3 + y * 0.9));
      if (sh < 0.35) continue;
      const gx = (x + 0.5) * cw, gy = (y + 0.5) * cw;
      mx.fillStyle = `rgba(218, 250, 255, ${((sh - 0.35) * 0.52).toFixed(3)})`;
      mx.beginPath();
      mx.ellipse(gx, gy, Math.max(1.8, cw * 0.22 * sh), Math.max(0.8, cw * 0.055), 0, 0, Math.PI * 2);
      mx.fill();
      glintCount++;
    }
  }

  // 2) 숲 타일 반딧불 / 파스텔 꽃잎 (vz >= 1.25, 최대 20개)
  if (vz >= 1.25) {
    const fAlpha = Math.min(1, (vz - 1.25) / 0.5);
    let moteCount = 0;
    for (let y = y0; y <= y1 && moteCount < 20; y += 2) {
      for (let x = x0; x <= x1 && moteCount < 20; x += 2) {
        const i = y * W + x;
        if (E[i] <= 0 || V[i] < 0.46) continue;
        const h0 = hash(x * 19, y * 23);
        if (h0 > 0.30) continue;
        const ox = redMot ? 0 : Math.sin(t * 0.7 + h0 * 18) * cw * 0.26;
        const oy = redMot ? 0 : Math.cos(t * 0.55 + h0 * 13) * cw * 0.20;
        const px = (x + 0.5) * cw + ox, py = (y + 0.45) * cw + oy;
        const glow = redMot ? 0.65 : (0.35 + 0.65 * Math.abs(Math.sin(t * 1.9 + h0 * 24)));
        const isPetal = T[i] > 18 && h0 < 0.14;
        mx.fillStyle = isPetal
          ? `rgba(255, 224, 232, ${(glow * 0.62 * fAlpha).toFixed(3)})`
          : `rgba(255, 240, 152, ${(glow * 0.68 * fAlpha).toFixed(3)})`;
        mx.beginPath();
        mx.arc(px, py, Math.max(1.2, cw * (isPetal ? 0.05 : 0.042)), 0, Math.PI * 2);
        mx.fill();
        moteCount++;
      }
    }
  }

  // 3) 먼 고산/화산 능선 1~2곳에서 천천히 피어오르는 옅은 파스텔 연기 (vz >= 1.0)
  if (!accentPeaks || accentSeed !== sim.seed) {
    accentSeed = sim.seed;
    const cands = [];
    for (let y = 3; y < H - 3; y++) {
      for (let x = 3; x < W - 3; x++) {
        const e = E[y * W + x];
        if (e > 0.50) cands.push({ x: x + 0.5, y: y + 0.5, e, p: hash(x, y) * 6.28 });
      }
    }
    cands.sort((a, b) => b.e - a.e);
    accentPeaks = [];
    for (const c of cands) {
      if (accentPeaks.every(q => Math.hypot(q.x - c.x, q.y - c.y) > 14)) {
        accentPeaks.push(c);
        if (accentPeaks.length >= 2) break;
      }
    }
  }
  for (const pk of accentPeaks) {
    if (pk.x < x0 - 2 || pk.x > x1 + 2 || pk.y < y0 - 2 || pk.y > y1 + 2) continue;
    for (let s = 0; s < 3; s++) {
      const cyc = redMot ? s / 3 : ((t * 0.14 + s / 3 + pk.p) % 1);
      const sx = pk.x * cw + Math.sin(cyc * 4.5 + pk.p) * cw * 0.28 + cyc * cw * 0.4;
      const sy = (pk.y - 0.15) * cw - cyc * cw * 1.15;
      const sa = Math.sin(cyc * Math.PI) * 0.18;
      mx.fillStyle = `rgba(232, 236, 244, ${sa.toFixed(3)})`;
      mx.beginPath();
      mx.arc(sx, sy, cw * (0.14 + cyc * 0.26), 0, Math.PI * 2);
      mx.fill();
    }
  }
  mx.restore();
}
// v9 생태 환경 생명체: 바다 속 작은 물고기 실루엣 & 해안/초원 위 활공하는 미니 도트 새
function drawAmbientWildlife(w, h) {
  if (vz < 0.9 || layer !== 'land' || view !== 'art') return;
  const t = performance.now() / 1000;
  const cw = w / W;
  const E = sim.elev, T = sim.temp;
  const px = Math.max(1.5, Math.round(cw * 0.08));
  mx.save();
  mx.imageSmoothingEnabled = false;

  // 바다 물고기 (희소하고 천천히 유영)
  for (let k = 0; k < 10; k++) {
    const sx = Math.floor(hash(k * 13, 31) * W), sy = Math.floor(hash(k * 19, 47) * H);
    const i = sy * W + sx;
    if (E[i] >= 0) continue;
    const fx = Math.round(((sx + 0.5) + Math.sin(t * 0.35 + k * 1.9) * 0.9) * cw);
    const fy = Math.round(((sy + 0.5) + Math.cos(t * 0.28 + k * 2.3) * 0.45) * cw);
    const dir = Math.cos(t * 0.35 + k * 1.9) >= 0 ? 1 : -1;
    mx.fillStyle = E[i] > -0.055 ? 'rgba(22,82,102,0.45)' : 'rgba(12,42,74,0.42)';
    mx.fillRect(fx - px, fy, px * 2.5, px);
    mx.fillRect(fx - dir * px * 1.8, fy - px * 0.4, px, px * 1.6); // 꼬리
    if (Math.sin(t * 2.2 + k) > 0.72) {
      mx.fillStyle = 'rgba(232,252,255,0.55)';
      mx.fillRect(fx - px * 2, fy + px * 1.2, px * 4, Math.max(1, px * 0.4));
    }
  }

  // 확대 시 따뜻한 육지/해안 위를 떠다니는 작은 도트 새 (V자)
  if (vz >= 1.2) {
    const bAlpha = Math.min(0.78, (vz - 1.2) / 0.45 * 0.78);
    mx.fillStyle = `rgba(34, 42, 54, ${bAlpha.toFixed(2)})`;
    for (let k = 0; k < 7; k++) {
      const lx = Math.floor(hash(k * 23, 71) * W), ly = Math.floor(hash(k * 29, 83) * H);
      if (E[ly * W + lx] < 0 || T[ly * W + lx] < 2) continue;
      const bx = Math.round(((lx + ((t * 0.22 + k * 0.17) % 1) * 4) % W) * cw);
      const by = Math.round(((ly + Math.sin(t * 0.9 + k * 1.4) * 0.5 + H) % H) * cw);
      const flap = Math.sin(t * 7 + k * 2) > 0 ? 1 : 0;
      mx.fillRect(bx, by, px, px);
      mx.fillRect(bx - px, by - px * flap, px, px);
      mx.fillRect(bx + px, by - px * flap, px, px);
    }
  }
  mx.restore();
}

function drawFx(w) {
  const cw = w / W, now = performance.now();
  for (let k = fx.length - 1; k >= 0; k--) {
    const f = fx[k], age = (now - f.born) / 1000, life = FX_LIFE[f.kind] || 3;
    if (age > life) { fx.splice(k, 1); continue; }
    const p = age / life, X = f.x * cw, Y = f.y * cw;
    mx.save();
    const vPng = window.Sprites && Sprites.vfx(f.kind);
    if (vPng) {
      const fadeV = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : Math.min(1, p * 4.5);
      const pulseV = 1 + 0.08 * Math.sin(age * (f.kind === 'typhoon' ? 10 : 5));
      const bobV = f.kind === 'rain' || f.kind === 'snow' || f.kind === 'storm' ? Math.sin(age * 3) * cw * 0.2 : 0;
      const vsz = cw * (f.kind === 'volcano' || f.kind === 'impact' || f.kind === 'typhoon' ? 4.4 : 3.8) * pulseV;
      mx.globalAlpha = fadeV * 0.96;
      mx.imageSmoothingEnabled = true;
      mx.drawImage(vPng, X - vsz / 2, Y - vsz * 0.62 + bobV, vsz, vsz);
      mx.globalAlpha = 1;
    } else if (f.kind === 'peace') {
      const pIc = window.Sprites && Sprites.icon('peace');
      const fadeP = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : Math.min(1, p * 4.5);
      const rise = p * cw * 1.35;
      const szP = Math.max(16, cw * 1.35);
      mx.globalAlpha = fadeP * 0.95;
      // 은은한 청록-황금 평화 링
      mx.strokeStyle = 'rgba(134, 238, 198, 0.78)';
      mx.lineWidth = Math.max(1.2, cw * 0.06);
      mx.beginPath(); mx.arc(X, Y - rise, szP * (0.58 + p * 0.35), 0, Math.PI * 2); mx.stroke();
      if (pIc) {
        mx.imageSmoothingEnabled = true;
        mx.drawImage(pIc, X - szP / 2, Y - rise - szP / 2, szP, szP);
      } else {
        mx.fillStyle = '#bff5df';
        mx.beginPath(); mx.arc(X, Y - rise, szP * 0.28, 0, Math.PI * 2); mx.fill();
      }
      mx.globalAlpha = 1;
    } else if (f.kind === 'impact') drawImpact(f, age, life, X, Y, cw);
    else if (f.kind === 'volcano') drawVolcano(f, age, life, X, Y, cw);
    else drawCivFx(f, p, X, Y, cw);

    mx.restore();
  }
}
function free(i) { const y = i / W | 0; if (y < 2 || y > H - 3) return false; for (const q of shown) if (cellDist(q.cell, i) < 4.6) return false; return true; }
/* ---------- 지도 확대·이동 ---------- */
const VMAX = 12;
let vz = 1, vox = 0, voy = 0, dragging = null, suppressClick = false;
// 시나리오: 당시 대륙(땅 상자)이 화면 너비를 채우는 배율이 가장 작은 배율이다. 그 아래로는 줄이지 않는다
function scenarioFitZoom() {
  if (!sim || !sim.scenario || !sim.scenario.landBox) return 1;
  const lb = sim.scenario.landBox;
  // 가로(360°)와 세로(180°)에 둘 다 들어가는 배율: 중국의 위아래 끝이 잘리지 않도록 세로도 본다
  return Math.min(VMAX, Math.max(1, 0.98 * Math.min(360 / (lb[3] - lb[2]), 180 / (lb[1] - lb[0]))));
}
// 시나리오 중심 보기: 땅 상자의 가운데를 화면 가운데로 맞춘다
function resetViewToScenario() {
  const z = scenarioFitZoom();
  if (!sim || !sim.scenario || !sim.scenario.landBox) { vz = 1; vox = 0; voy = 0; dirty = true; return; }
  const lb = sim.scenario.landBox, fx = ((lb[2] + lb[3]) / 2 + 180) / 360, fy = (90 - (lb[0] + lb[1]) / 2) / 180;
  // 캔버스 크기는 그릴 때 정해지므로, 처음 시작할 때도 화면 크기로 계산한다 (drawMap과 같은 식)
  const r = map.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(r.width * dpr), ch = Math.round(r.width / 2 * dpr);
  vz = z; vox = cw / 2 - fx * cw * vz; voy = ch / 2 - fy * ch * vz; clampView(); dirty = true;
}
function clampView() {
  const w = map.width, h = map.height, worldW = w * vz;
  vz = Math.min(VMAX, Math.max(scenarioFitZoom(), vz));
  vox = ((vox % worldW) + worldW) % worldW - worldW;  // 가로: 끝이 이어지므로 제한하지 않는다
  voy = Math.min(0, Math.max(h - h * vz, voy));  // 세로: 끝에서 멈춘다
  if (vz === 1) voy = 0;
}
function zoomAt(px, py, f) {
  const wx = (px - vox) / vz, wy = (py - voy) / vz;
  vz = Math.min(VMAX, Math.max(scenarioFitZoom(), vz * f)); vox = px - wx * vz; voy = py - wy * vz;
  clampView(); dirty = true; updateScale(); map.classList.add('pan');
}
function zoomCenter(f) { zoomAt(map.width / 2, map.height / 2, f); }
$('zin').onclick = () => zoomCenter(1.5);
$('zout').onclick = () => zoomCenter(1 / 1.5);
$('zreset').onclick = () => { resetViewToScenario(); updateScale(); };
// 축적: 지구 둘레 40,075km를 가로 72칸에 나눈다. 막대 길이는 화면에서 보기 좋은 거리로 고르고 실제 거리를 적는다.
const KM_CELL = 40075 / W;
let scaleKey = '';
function updateScale() {
  const r = map.getBoundingClientRect(), cellCss = r.width / W * vz, cands = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  let km = cands[0]; for (const k of cands) if (k / KM_CELL * cellCss <= 120) km = k;
  const key = vz.toFixed(2) + '|' + km + '|' + Math.round(cellCss);
  if (key === scaleKey) return; scaleKey = key;
  $('zlabel').textContent = vz.toFixed(1) + '×';
  $('scbar').style.width = Math.round(km / KM_CELL * cellCss) + 'px';
  $('sctext').textContent = km >= 1000 ? (km / 1000) + '천 km' : km + ' km';
}
map.addEventListener('wheel', ev => {
  ev.preventDefault(); const r = map.getBoundingClientRect();
  zoomAt((ev.clientX - r.left) / r.width * map.width, (ev.clientY - r.top) / r.height * map.height, ev.deltaY < 0 ? 1.25 : 1 / 1.25);
}, { passive: false });
map.addEventListener('pointerdown', ev => {
  if (ev.button !== 0) return;
  dragging = { x: ev.clientX, y: ev.clientY, ox: vox, oy: voy, moved: false }; map.setPointerCapture(ev.pointerId);
});
map.addEventListener('pointermove', ev => {
  if (!dragging) return;
  const r = map.getBoundingClientRect(), dx = ev.clientX - dragging.x, dy = ev.clientY - dragging.y;
  if (!dragging.moved && Math.hypot(dx, dy) < 4) return;
  dragging.moved = true; map.classList.add('drag');
  vox = dragging.ox + dx / r.width * map.width; voy = dragging.oy + dy / r.height * map.height; clampView(); dirty = true;
});
map.addEventListener('pointerup', () => { if (dragging && dragging.moved) suppressClick = true; dragging = null; map.classList.remove('drag'); });
// 화면 좌표 -> 칸 번호 (확대·이동을 반영)
function cellAt(ev) {
  const r = map.getBoundingClientRect();
  const px = (ev.clientX - r.left) / r.width * map.width, py = (ev.clientY - r.top) / r.height * map.height;
  const wx = ((((px - vox) / vz) % map.width) + map.width) % map.width, wy = (py - voy) / vz, cw = map.width / W;
  const x = Math.floor(wx / cw), y = Math.floor(wy / cw);
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
}
map.addEventListener('pointermove', ev => {
  const c = hoverCell = cellAt(ev); if (c < 0) return; const tip = $('tip'), r = map.getBoundingClientRect(), e = sim.elev[c];
  const own = sim.civ && sim.civ.owner[c] ? sim.civ.list.find(q => q.id === sim.civ.owner[c] && q.alive) : null;  // 나라 땅 위에서는 나라 이름, 인구, 시대, 민심을 함께 보여 준다
  const road = !aim ? routeAt(c) : null;  // 교역로 위에서는 두 나라 이름을 보여 준다 (길은 나라 땅 위로도 지나간다)
  const land = `${e < 0 ? (e < -.5 ? '깊은 바다' : '얕은 바다') : sim.moist[c] < .3 ? '메마른 땅' : '습한 땅'}, ${sim.temp[c].toFixed(0)}°C`;
  if (aim) {
    tip.textContent = `${Sim.POWERS[aim].name}: 클릭해서 위치 선택 (Esc 취소)${aimNations(c, Sim.POWERS[aim].range || 1)}\n비용 ${Sim.POWERS[aim].cost} · 개입력 ${Math.floor(sim.energy)}${sim.energy < Sim.POWERS[aim].cost ? ' (부족)' : ''}`;
  } else if (own) {
    const maxPop = Math.max(100, ...(sim.civ.list.filter(q => q.alive).map(q => q.pop || 0)));
    const popPct = Math.min(100, Math.round((own.pop || 0) / maxPop * 100));
    const stabPct = Math.min(100, Math.max(0, Math.round(own.stab || 0)));
    const badges = (own.golden > 0 ? '<span class="tip-tag gold">황금기</span>' : '') + (own.blight > 0 ? '<span class="tip-tag warn">가뭄</span>' : '') + (own.wonders ? `<span class="tip-tag gold">불가사의 ${own.wonders}</span>` : '');
    tip.innerHTML = `<div class="tip-card">
      <div class="tip-hd">${window.Sprites && Sprites.crestUrl ? `<img class="tip-crest-img" src="${Sprites.crestUrl(own.id)}" alt="" aria-hidden="true">` : `<i class="tip-crest" style="background:hsl(${own.hue | 0},74%,54%)"></i>`}<b>${esc(own.name)}</b><span class="tip-era">${Civs.ERAS[own.tech]} 시대 · ${iconImg('type_' + own.type, 'tb-ic')}${Civs.TYPE_LABEL(own.type)}</span></div>
      ${badges ? `<div class="tip-tags">${badges}</div>` : ''}
      <div class="tip-bars">
        <span>인구 ${Math.round(own.pop).toLocaleString()}</span><div><i style="width:${popPct}%;background:#5bc4b8"></i></div>
        <span>민심 ${stabPct}점</span><div><i style="width:${stabPct}%;background:#ecc974"></i></div>
      </div>
      <div class="tip-foot">${esc(land)}${road ? ` · 교역: ${esc(road.a.name)} ↔ ${esc(road.b.name)}` : ''}</div>
      <div class="tip-foot">노선: ${iconImg(({ expand: 'stance_expand', build: 'stance_build', war: 'mil', peace: 'peace', trade: 'coin' })[own.stance] || 'stance_build', 'tb-ic')}${Civs.STANCE_LABEL(own.stance)}${(() => { const foe = sim.civ.list.filter(q => q.alive && q.id !== own.id && sim.civ.border(own, q.id).length).map(q => [q, sim.civ.relOf(own, q)]).sort((a, b) => a[1] - b[1])[0]; return foe && foe[1] < -20 ? ` · 가장 원한이 깊은 이웃: ${esc(foe[0].name)} (${Math.round(foe[1])})` : ''; })()}</div>
    </div>`;
  } else if (road) {
    tip.innerHTML = `<div class="tip-card"><div class="tip-hd"><span class="tip-era">교역로</span><b>${esc(road.a.name)} ↔ ${esc(road.b.name)}</b></div><div class="tip-foot">${esc(land)}</div></div>`;
  } else {
    tip.textContent = land;
  }
  tip.hidden = false; const x = ev.clientX - r.left, y = ev.clientY - r.top; tip.style.left = (x > r.width - 200 ? x - tip.offsetWidth - 12 : x + 14) + 'px'; tip.style.top = Math.min(y + 14, r.height - tip.offsetHeight) + 'px'; dirty = true;
});
map.addEventListener('pointerleave', () => { $('tip').hidden = true; hoverCell = -1; dirty = true; });
// 개입 원 안에 땅을 가진 나라를 이름으로 알려 준다 (많으면 몇 곳인지만)
function aimNations(c, R) {
  if (!sim.civ) return '';
  const hit = new Map();
  for (let i = 0; i < N; i++) { const o = sim.civ.owner[i]; if (o && cellDist(i, c) < R && !hit.has(o)) { const q = sim.civ.list.find(x => x.id === o && x.alive); if (q) hit.set(o, q.name); } }
  if (!hit.size) return '\n원 안에 나라가 없습니다';
  const names = [...hit.values()];
  return `\n원 안의 나라: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` 외 ${names.length - 3}곳` : ''}`;
}
// 교역로 선 가까이(0.7칸 이내)에 있으면 그 길을 찾는다. drawCivs와 같은 방식으로 지구가 둥글게 이어지는 길이를 쓴다.
function routeAt(c) {
  const R = sim.civ && sim.civ.routes || [], L = sim.civ ? sim.civ.list.filter(q => q.alive) : [];
  const hx = c % W + .5, hy = (c / W | 0) + .5, HH = N / W;
  for (const r of R) {
    const A = L.find(q => q.id === r.a), B = L.find(q => q.id === r.b); if (!A || !B) continue;
    const ax = A.capital % W + .5, ay = (A.capital / W | 0) + .5, bx = B.capital % W + .5, by = (B.capital / W | 0) + .5;
    const dx = ((bx - ax + W + W / 2) % W) - W / 2, dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
    const ex = ax + dx, ey = ay + dy, vx = ex - ax, vy = ey - ay, L2 = vx * vx + vy * vy || 1;
    let k = ((hx - ax) * vx + (hy - ay) * vy) / L2; k = Math.max(0, Math.min(1, k));
    const px = ax + vx * k - hx, py = ay + vy * k - hy;
    if (px * px + py * py < 1) return { a: A, b: B };  // 선에서 1칸 안이면 그 길로 본다
  }
  return null;
}
map.addEventListener('click', ev => {
  if (suppressClick) { suppressClick = false; return; }
  const c = cellAt(ev); if (c < 0) return;
  if (aim) { sim.intervene(aim, c); aim = null; dirty = true; renderControls(); pumpLog(); return; }
  const cap = sim.civ && sim.civ.list.find(x => x.alive && cellDist(x.capital, c) < 1.2);  // 수도를 누르면 그 나라를 연다
  // 선택한 나라를 한 번 더 누르면 선택을 푼다
  if (cap) { nationSel = nationSel === cap.id ? 0 : cap.id; tab = 'civ'; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === 'civ'); $('pane').scrollTop = 0; renderPane(); return; }
});

/* ---------- 조작 ---------- */
function setSpeed(v) { speed = v; if (v) lastSpeed = v; slowUntil = 0; yearMode = !scnActive() && YEAR_SPEEDS.includes(v); renderControls(); }
let yearMode = false;
buildSpeedButtons();
$('speed').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.step) { if (scnActive()) { stepMonth(); dirty = true; } return; }
  if (b.dataset.v !== undefined) setSpeed(+b.dataset.v);
};
function iconImg(name, cls = 'ic-badge') {
  const src = window.Sprites && Sprites.iconUrl ? Sprites.iconUrl(name) : `assets/sprites/icons/${name}.png`;
  return `<img class="${cls}" src="${src}" alt="" aria-hidden="true" draggable="false">`;
}
const POWER_ICONS = {
  rain: iconImg('rain', 'pic'),
  snow: iconImg('snow', 'pic'),
  storm: iconImg('storm', 'pic'),
  typhoon: iconImg('typhoon', 'pic'),
  cure: iconImg('cure', 'pic'),
  caravan: iconImg('caravan', 'pic'),
  prophecy: iconImg('prophecy', 'pic'),
  patron: iconImg('patron', 'pic'),
  innov: iconImg('innov', 'pic'),
  rivalry: iconImg('rivalry', 'pic'),
  impact: iconImg('impact', 'pic'),
  volcano: iconImg('volcano', 'pic')
};
$('powers').innerHTML = `<div class="energy"><small id="en"></small><div><i id="enbar"></i></div></div>` + Object.entries(Sim.POWERS).map(([k, p]) => `<button data-p="${k}" title="${esc(p.desc)}">${POWER_ICONS[k] || ''}${p.name} <small>${p.cost}</small></button>`).join('');
$('powers').onclick = e => { if (replay) return; const b = e.target.closest('[data-p]'); if (!b) return; const k = b.dataset.p; if (Sim.POWERS[k].target) aim = aim === k ? null : k; else { sim.intervene(k); if (['patron', 'innov', 'rivalry'].includes(k)) { const c0 = sim.civ && sim.civ.list.find(x => x.alive); addFx(c0 ? c0.capital : pickLand(), k); } pumpLog(); } dirty = true; renderControls(); };
function renderControls() {
  for (const b of $('speed').children) b.classList.toggle('on', +b.dataset.v === speed);
  const C = sim.civ, alive = C ? (C.heroes || []).filter(h => h.alive && C.list.some(c => c.id === h.nation && c.alive)) : [];
  const noHero = !alive.length, noPair = !alive.some(a => alive.some(b => b.nation !== a.nation && a.rival == null && b.rival == null));
  const why = { patron: noHero ? '살아 있는 영웅이 없습니다' : '', rivalry: noHero ? '살아 있는 영웅이 없습니다' : noPair ? '서로 다른 나라에 맞설 영웅이 없습니다' : '' };
  for (const b of $('powers').querySelectorAll('[data-p]')) { const p = Sim.POWERS[b.dataset.p]; b.style.display = (p.civ && !sim.civ) || (p.evo && sim.civ) ? 'none' : ''; const blocked = why[b.dataset.p] || ''; b.disabled = sim.energy < p.cost || sim.over || !!blocked; b.title = blocked || p.desc || ''; /* 막힌 이유가 있으면 그것을, 없으면 효과 설명을 보여 준다 */ b.classList.toggle('on', aim === b.dataset.p); }
  $('en').textContent = `개입력 ${Math.floor(sim.energy)} / 100`; $('enbar').style.width = sim.energy + '%'; $('enbar').closest('.energy').classList.toggle('high', sim.energy >= 80); map.classList.toggle('aim', !!aim);
}
function setView(v) {
  view = v; for (const b of $('views').children) b.classList.toggle('on', b.dataset.v === v);
  const mw = document.querySelector('.mapwrap');
  mw.hidden = v === 'text';  // 글만 보기는 지도를 가리고 기록만 본다
  if (v !== 'text') {
    mw.classList.remove('mode-fade');
    void mw.offsetWidth;
    mw.classList.add('mode-fade');
  }
  dirty = true;
}
$('views').onclick = e => { const v = e.target.dataset.v; if (v) setView(v); };
// 지도 크게 보기: 같은 2:1 비율로 화면 가운데에 키워서 본다 (Esc나 닫기로 돌아온다)
function toggleBig(force) {
  const mw = document.querySelector('.mapwrap'), on = force ?? !mw.classList.contains('map-big');
  mw.classList.toggle('map-big', on); document.body.classList.toggle('map-big-on', on);
  $('bigmap').textContent = on ? '닫기' : '지도 크게 보기'; dirty = true;
}
$('bigmap').onclick = () => toggleBig();
// 오른쪽 패널 접기: 접으면 지도가 그 폭만큼 넓어진다 (선택은 기억한다)
function setPanel(off) {
  document.querySelector('main').classList.toggle('panel-off', off);
  $('panelToggle').textContent = off ? '패널 펼치기' : '패널 접기';
  try { localStorage.setItem('panelOff', off ? '1' : '0'); } catch (e) {}
  dirty = true;
}
$('panelToggle').onclick = () => setPanel(!document.querySelector('main').classList.contains('panel-off'));
try { if (localStorage.getItem('panelOff') === '1') setPanel(true); } catch (e) {}
document.addEventListener('click', e => {  // 큰 지도 바깥(어두운 배경)을 누르면 닫는다
  const mw = document.querySelector('.mapwrap.map-big');
  if (mw && !mw.contains(e.target) && e.target.id !== 'bigmap') toggleBig(false);
});
function setLayer(l) {
  layer = l; dirty = true;
  $('legend').innerHTML = '';
}
$('again').onclick = () => start(sim.seed, sim.scenario ? sim.scenario.id : undefined); $('fresh').onclick = () => start(newSeed());
$('seed').onchange = () => start(parseInt($('seed').value, 10) || newSeed());
addEventListener('keydown', e => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || $('end').open) return;
  if (e.key === 'Escape') {
    const hd = $('history-dlg');
    if (hd && hd.open) { hd.close(); return; }
    if (document.querySelector('.mapwrap.map-big')) { toggleBig(false); return; }
    aim = null; dirty = true; renderControls(); return;
  }
  if (e.code === 'Space') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); setSpeed(speed ? 0 : lastSpeed); return; }
  if (e.key >= '1' && e.key <= String(SPEEDS.length)) { setSpeed(SPEEDS[e.key - 1][0]); return; }
  if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomCenter(1.25); return; }
  if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomCenter(1 / 1.25); return; }
});
map.addEventListener('contextmenu', e => {
  if (aim) { e.preventDefault(); aim = null; dirty = true; renderControls(); }
});

/* ---------- 연대기 ---------- */
let toastTimer;
function pumpLog() {
  let top = null; for (; seenLog < sim.log.length; seenLog++) { const e = sim.log[seenLog]; const et = (e.title || '') + (e.text || ''); if (e.type === 'impact' || e.type === 'volcano') { const ec = e.cell >= 0 ? e.cell : pickLand(); addFx(ec, e.type); addAftermath(ec, 'scorch'); } else if (e.fx) addFx(e.cell >= 0 ? e.cell : pickLand(), e.fx); else if (e.type === 'civ' && e.cell >= 0) { if (/시대에 들어섰/.test(e.title)) addFx(e.cell, 'era', (e.title.match(/([가-힣]+ 시대)/) || [, ''])[1]); else if (/전염병|역병/.test(et)) addFx(e.cell, 'plague'); else if (/가뭄|기근|흉년/.test(et)) addFx(e.cell, 'famine'); else if (/황금기|번성/.test(et)) addFx(e.cell, 'golden'); else if (/평화|화해|휴전|동맹/.test(et)) addFx(e.cell, 'peace'); else if (/전쟁|정복|전투|내전/.test(et)) addAftermath(e.cell, 'smoke'); } if (e.level >= 2 && (!top || e.level >= top.level)) top = e; }
  if (!top) return; if (tab === 'log') paneAt = 0;
  const tText = (top.title || '') + (top.text || '');
  const mIcon = /불가사의|신전|성벽|도서관|대성당|천문대|우주 정거장/.test(tText) ? iconImg('wonders', 'toast-ic')
    : /황금기|번성/.test(tText) ? iconImg('golden', 'toast-ic')
    : /전염병|역병/.test(tText) ? iconImg('plague', 'toast-ic')
    : /가뭄|기근|흉년/.test(tText) ? iconImg('famine', 'toast-ic')
    : /화산/.test(tText) ? iconImg('volcano', 'toast-ic')
    : /유성/.test(tText) ? iconImg('impact', 'toast-ic')
    : /전쟁|정복|전투/.test(tText) ? iconImg('mil', 'toast-ic')
    : /영웅|후원|가르침/.test(tText) ? iconImg('patron', 'toast-ic')
    : /혁신|발견|발명|연구/.test(tText) ? iconImg('innov', 'toast-ic')
    : /교역|시장/.test(tText) ? iconImg('coin', 'toast-ic')
    : /시대/.test(tText) ? iconImg('culture', 'toast-ic')
    : iconImg('peace', 'toast-ic');
  const isMajor = /시대|불가사의|영웅|황금기/.test(tText) || top.level >= 3;
  $('toast').classList.toggle('milestone', isMajor);
  $('toast').innerHTML = `${mIcon}<div class="toast-body"><b>${esc(top.title)}</b><span>${esc(top.text)}</span></div>`;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), top.level > 2 ? 4800 : 2800);
  if ($('auto').checked && top.level >= 4) slowUntil = performance.now() + 3500;
}
// 연대기 탭의 종류 필터: 제목에 맞는 기록만 보여 준다
let logFilter = 'all';
const LOG_FILTERS = { oracle: /신탁/, war: /전쟁|병합|멸망|내전|정복|침공|조약/, hero: /영웅|세상을 떠났|태어났|맞수|후원|개혁/, era: /시대|기술|불가사의|백년 연감/ };
function renderPane() {
  const p = $('pane'), top = p.scrollTop;
  if (tab === 'log') {
    const LG = logFilter === 'all' ? sim.log : sim.log.filter(e => LOG_FILTERS[logFilter].test(e.title || ''));
    const evIcon = e => {
      const s = (e.title || '') + (e.text || '');
      if (e.type === 'impact') return iconImg('impact', 'ev-ic');
      if (e.type === 'volcano') return iconImg('volcano', 'ev-ic');
      // 큰 사건은 장면 아이콘(events/)을 쓰고, 나머지는 기존 배지를 쓴다
      const evImg = n => `<img class="ev-ic" src="${Sprites.eventUrl(n)}" alt="" aria-hidden="true" draggable="false">`;
      if (e.type === 'death' || /세상을 떠났습니다/.test(e.title || '')) return evImg('event_hero_fallen');
      if (/전염병|역병/.test(s)) return evImg('event_plague');
      if (/가뭄|기근|흉년/.test(s)) return evImg('event_famine');
      if (/불가사의|신전|성벽|도서관|대성당|천문대|우주 정거장/.test(s)) return evImg('event_wonder');
      if (/황금기|번성/.test(s)) return evImg('event_golden');
      if (/전쟁|정복|내전|전투/.test(s)) return evImg('event_war');
      if (/맞수/.test(s)) return iconImg('rivalry', 'ev-ic');
      if (/영웅|후원|가르침/.test(s)) return iconImg('patron', 'ev-ic');
      if (/혁신|발견|발명|연구|과학/.test(s)) return iconImg('sci', 'ev-ic');
      if (/교역|시장|상인/.test(s)) return iconImg('coin', 'ev-ic');
      if (/배신|종전 조약을 깼/.test(s)) return iconImg('betrayal', 'ev-ic');
      if (/종전 조약/.test(s)) return iconImg('treaty', 'ev-ic');
      if (/동맹을 맺/.test(s)) return iconImg('alliance', 'ev-ic');
      if (/동맹|평화|화해/.test(s)) return iconImg('peace', 'ev-ic');
      if (/시대|신탁/.test(s)) return iconImg('culture', 'ev-ic');
      return iconImg('food', 'ev-ic');
    };
    const chips = [['all', '전체'], ['war', '전쟁'], ['hero', '영웅'], ['era', '시대·불가사의'], ['oracle', '신탁']];
    p.innerHTML = `<div class="lf-row" role="group" aria-label="연대기 종류">${chips.map(([k, l]) => `<button class="card-btn${logFilter === k ? ' on' : ''}" data-lf="${k}">${l}</button>`).join('')}</div>` + (LG.length ? LG.slice(-250).reverse().map(e => `<button class="ev l${e.level} ${e.type}"><time>${e.year != null ? yearLabel(e.year) : age(e.t)}</time><div><b>${evIcon(e)}${esc(e.title)}</b>${e.level > 1 || e.type === 'death' ? `<p>${esc(e.text)}</p>` : ''}</div></button>`).join('') : '<p class="empty">이 종류의 기록은 아직 없습니다.</p>');
  } else if (tab === 'news') {
    // 국제뉴스: 나라 사이의 일을 한 줄씩 최신순으로 보여 준다
    const NEWS = /동맹|연합|진영|독립|빈 땅|제재|평화회의|교역|전쟁|식민지|병합|건국|세워졌|탄생|멸망|내전|분열|갈라|우주|시대|신탁|\[미래|태어났습니다|정복|세상을 떠났|개혁|가르침|시장을 열|제국/;
    const list = sim.log.filter(e => e.type === 'civ' && e.year != null && NEWS.test(e.title) && !/^\[미래 \d+\]/.test(e.title));  // 미래 정책 한 줄은 연대기에만 남긴다
    p.innerHTML = list.length ? list.slice(-300).reverse().map(e => `<div class="news l${e.level}"><time>${yearLabel(e.year)}</time> ${esc(e.title)}</div>`).join('') : '<p class="empty">아직 국제 소식이 없습니다.</p>';
  } else if (tab === 'hero') {
    // 영웅 목록: 살아 있는 인물과 떠난 인물을 나라, 원형, 업적과 함께 보여 준다
    const HS = (sim.civ && sim.civ.heroes) || [];
    if (!HS.length) { p.innerHTML = '<p class="empty">아직 역사적 인물이 태어나지 않았습니다.</p>'; }
    else p.innerHTML = `<p class="hsum"><small>살아 있는 영웅 ${HS.filter(h => h.alive).length}명 · 맞수가 있는 영웅 ${HS.filter(h => h.alive && h.rival != null).length}명 · 후원 중 ${HS.filter(h => h.alive && h.patron > 0).length}명</small></p>` + `<button class="card-btn" data-aliveonly="1">${heroAliveOnly ? '전체 보기' : '살아 있는 영웅만 보기'}</button>` + [...HS].reverse().filter(h => !heroAliveOnly || h.alive).map(h => {
      const host = sim.civ.list.find(c => c.id === h.nation);
      const where = host ? esc(host.name) : '사라진 나라';
      const span = h.alive ? `${yearLabel(h.born)} 탄생 · 살아 있음` : `${yearLabel(h.born)} ~ ${yearLabel(h.died ?? h.born)}`;
      const foe = h.rival != null ? HS.find(f => f.id === h.rival) : null;
      const rStr = (h.role || '') + (h.trait || '');
      const pUrl = window.Sprites && Sprites.portraitUrl ? Sprites.portraitUrl(h.arcId) : null;
      const hIc = pUrl ? `<img class="hport-img" src="${pUrl}" alt="" aria-hidden="true" draggable="false">`
        : /장군|전사|정복|무장|장수/.test(rStr) ? iconImg('mil', 'hero-ic')
        : /학자|발명|현자|철학|과학|개혁/.test(rStr) ? iconImg('sci', 'hero-ic')
        : /상인|부호|경제|교역/.test(rStr) ? iconImg('coin', 'hero-ic')
        : /건축|장인|예술/.test(rStr) ? iconImg('prod', 'hero-ic')
        : iconImg('patron', 'hero-ic');
      return `<div class="hero ${h.alive ? 'alive' : 'gone'}${h.id === heroSel ? ' on' : ''}" data-hid="${h.id}"><div class="hd"><span class="hport${h.hidden ? ' hport-hidden' : ''}">${hIc}</span><b>${esc(h.name)}</b> <span class="role">${h.founder ? '건국 영웅 · ' : ''}${esc(h.role || '')}</span></div>` +
        `<small>${where} · ${esc(h.trait)} · ${span}</small>` +
        `<p>${esc(h.note || '')}${foe ? ` <small>맞수: ${esc(foe.name)}</small>` : ''}</p>` +
        `<small>행동 ${h.deeds}회 · 정복 ${h.conquests}회${h.empire ? ' · 제국 건설' : ''}${h.mark != null ? ` · 남긴 자취 ${h.mark}` : ''}</small></div>`;
    }).join('');
    // 고른 영웅의 일생: 연대기에서 그 이름이 나오는 기록을 최근 순으로 모은다
    const hs = HS.find(h => h.id === heroSel);
    if (hs) p.insertAdjacentHTML('afterbegin', heroLifeHtml(hs));
  } else renderCivs(p);
  p.scrollTop = top;
}
// 문명 탭: 나라 목록. 지도에서 수도를 누르거나 목록을 누르면 그 나라가 골라진다.
let heroSel = null, heroAliveOnly = false;  // 영웅 탭: 살아 있는 영웅만 보기  // 영웅 탭에서 고른 영웅 (일생 기록을 보여 준다)
let nationSel = 0, compareId = null;  // compareId: Shift+클릭으로 고른 비교 대상 나라
// 기록 카드: 나라 한 장 요약을 캔버스에 그려 PNG로 저장한다
function recordCard(n) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), W2 = 720, H2 = 420, hue = n.hue | 0;
  cv.width = W2; cv.height = H2;
  const bg = g.createLinearGradient(0, 0, 0, H2); bg.addColorStop(0, `hsl(${hue},35%,18%)`); bg.addColorStop(1, `hsl(${hue},45%,7%)`);
  g.fillStyle = bg; g.fillRect(0, 0, W2, H2);
  g.strokeStyle = `hsl(${hue},70%,60%)`; g.lineWidth = 4; g.strokeRect(14, 14, W2 - 28, H2 - 28);
  const end = n.alive ? (sim.civ ? sim.civ.year : n.born) : n.died;
  g.fillStyle = '#fff1c2'; g.font = 'bold 46px "Malgun Gothic", sans-serif'; g.fillText(n.name, 48, 92);
  g.fillStyle = '#c9d6dc'; g.font = '20px "Malgun Gothic", sans-serif';
  g.fillText(`${yearLabel(n.born)} 건국 · ${n.alive ? '지금도 살아 있음' : yearLabel(end) + ' 멸망'}`, 48, 130);
  const rows = [['최대 인구', Math.round(n.peak).toLocaleString() + '명'], ['최고 시대', Civs.ERAS[n.tech]], ['존속 기간', (end - n.born).toLocaleString() + '년'], ['전쟁', (n.wars || 0) + '번'], ['영토', n.alive ? n.cells.length + '칸' : '—']];
  rows.forEach(([k, v], i) => { g.fillStyle = '#8fa3ab'; g.font = '18px "Malgun Gothic", sans-serif'; g.fillText(k, 48, 186 + i * 40); g.fillStyle = '#fff'; g.font = 'bold 20px "Malgun Gothic", sans-serif'; g.fillText(v, 190, 186 + i * 40); });
  const h = n.hist || [];
  if (h.length > 1) {  // 인구 변화 선
    const x0 = 420, x1 = 672, y0 = 190, y1 = 340, top = Math.max(1, ...h);
    g.strokeStyle = `hsl(${hue},75%,65%)`; g.lineWidth = 3; g.beginPath();
    h.forEach((v, i) => { const x = x0 + (i / (h.length - 1)) * (x1 - x0), y = y1 - (v / top) * (y1 - y0); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    g.fillStyle = '#8fa3ab'; g.font = '16px "Malgun Gothic", sans-serif'; g.fillText('인구 변화', x0, y0 - 14);
  }
  g.fillStyle = '#6f8590'; g.font = '14px "Malgun Gothic", sans-serif'; g.fillText('세기 · 문명 기록 카드', 48, H2 - 34);
  return cv;
}
function saveCard(id) {
  const n = sim.civ && sim.civ.list.find(x => x.id === id); if (!n) return;
  const a = document.createElement('a'); a.href = recordCard(n).toDataURL('image/png'); a.download = `${n.name}_기록카드.png`; a.click();
}
// 흥망 연표: 나라마다 건국부터 멸망(또는 현재)까지의 막대
function timeline(c) {
  const L = c.list; if (!L.length) return '';
  const t0 = Math.min(...L.map(x => x.born)), t1 = Math.max(c.year, ...L.map(x => x.died || x.born)), span = Math.max(1, t1 - t0);
  const rows = L.slice().sort((a, b) => a.born - b.born).map(x => {
    const l = (x.born - t0) / span * 100, r = ((x.alive ? t1 : x.died) - t0) / span * 100;
    return `<div class="tl-row"><span>${esc(x.name)}</span><div class="tl-track"><i style="left:${l.toFixed(2)}%;width:${Math.max(1.5, r - l).toFixed(2)}%;background:hsl(${x.hue | 0},70%,55%)${x.alive ? '' : ';opacity:.55'}"></i></div><small>${yearLabel(x.born)} ~ ${x.alive ? '현재' : yearLabel(x.died)}</small></div>`;
  }).join('');
  return `<div class="tl"><h3>흥망 연표</h3>${rows}</div>`;
}
// 나라의 인구 변화를 작은 선 그래프로 그린다 (100년마다 기록된 값)
function spark(n) {
  const h = n.hist || [];
  if (h.length < 2) return '';
  const w = 300, ht = 46, top = Math.max(1, ...h), pts = h.map((v, i) => `${(i / (h.length - 1) * w).toFixed(1)},${(ht - 2 - v / top * (ht - 6)).toFixed(1)}`).join(' ');
  const last = h[h.length - 1];
  return `<div class="spark"><div><b>인구 변화</b><small>최대 ${top.toLocaleString()} · 현재 ${last.toLocaleString()}</small></div><svg viewBox="0 0 ${w} ${ht}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${`hsl(${n.hue | 0},70%,62%)`}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>`;
}
// 두 나라의 인구 변화를 같은 연도 축에 겹쳐 그린다 (Shift+클릭으로 고른 나라)
function compareHtml(a, b) {
  const ha = a.hist || [], hb = b.hist || [], ya = a.histY || [], yb = b.histY || [];
  if (ha.length < 2 || hb.length < 2) return '<p class="empty">비교할 기록이 아직 부족합니다.</p>';
  const y0 = Math.min(ya[0], yb[0]), y1 = Math.max(ya[ya.length - 1], yb[yb.length - 1]), span = Math.max(1, y1 - y0);
  const top = Math.max(1, ...ha, ...hb), w = 300, ht = 70;
  const line = (h, ys, n) => `<polyline points="${h.map((v, i) => `${((ys[i] - y0) / span * w).toFixed(1)},${(ht - 2 - v / top * (ht - 6)).toFixed(1)}`).join(' ')}" fill="none" stroke="hsl(${n.hue | 0},70%,62%)" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  const row = n => `<div class="cmprow"><i style="background:hsl(${n.hue | 0},70%,55%)"></i><b>${esc(n.name)}</b><small>${n.alive ? Civs.ERAS[n.tech] + ' 시대' : '멸망'} · 최대 인구 ${Math.round(n.peak || 0).toLocaleString()} · 전쟁 ${n.wars}회</small></div>`;
  return `<div class="spark cmp"><div><b>나라 비교: 인구 변화</b><small>${yearLabel(y0)} ~ ${yearLabel(y1)}</small></div><svg viewBox="0 0 ${w} ${ht}" preserveAspectRatio="none">${line(ha, ya, a)}${line(hb, yb, b)}</svg>${row(a)}${row(b)}</div>`;
}
function renderCivs(p) {
  const c = sim.civ;
  if (!c) { p.innerHTML = '<p class="empty">아직 문명이 없습니다. 지성 생명체가 나타나면 여기에 나라가 생깁니다.</p>'; return; }
  const L = c.list.slice().sort((a, b) => b.alive - a.alive || b.pop - a.pop);
  const top = Math.max(0, ...L.map(x => x.tech)), alive = L.filter(x => x.alive).length;
  // 비교 차트는 목록 위에 둬서 스크롤하지 않아도 보이게 한다
  const selN = L.find(x => x.id === nationSel), cmpN = selN && compareId != null && compareId !== selN.id ? L.find(x => x.id === compareId) : null;
  const cmpBlock = cmpN ? compareHtml(selN, cmpN) + `<button class="card-btn" data-cmpoff="1">비교 끄기</button>` : '';
  const liveL = L.filter(x => x.alive);
  const maxLand = liveL.length ? Math.max(...liveL.map(x => (x.cells || []).length)) : 0;
  const maxPopN = liveL.length ? Math.max(...liveL.map(x => x.pop || 0)) : 0;
  const maxTechN = liveL.length ? Math.max(...liveL.map(x => x.tech || 0)) : 0;
  const oldestBorn = liveL.length ? Math.min(...liveL.map(x => x.born ?? 99999)) : 99999;
  const titlesOf = n => {
    if (!n.alive) return '';
    const ts = [];
    if ((n.cells || []).length === maxLand && maxLand > 0) ts.push(['mil', '최대 영토']);
    if ((n.pop || 0) === maxPopN && maxPopN > 0) ts.push(['food', '최다 인구']);
    if ((n.tech || 0) === maxTechN && maxTechN > 0) ts.push(['sci', '최고 기술']);
    if (n.born === oldestBorn && liveL.length > 1) ts.push(['peace', '최장수']);
    if (n.wonders > 0) ts.push(['wonders', `불가사의 ${n.wonders}`]);
    if (n.golden > 0) ts.push(['golden', '황금기']);
    if (n.plague > 0) ts.push(['plague', '전염병']);
    if (n.blight > 0) ts.push(['famine', '가뭄']);
    return ts.length ? `<span class="nat-titles">${ts.map(([ic, t]) => `<em class="tbadge">${iconImg(ic, 'tb-ic')}${t}</em>`).join('')}</span>` : '';
  };
  // 인구 추세: 100년마다 기록한 인구의 지난 기록과 비교해 ▲/▼ 를 붙인다
  const trendOf = n => {
    const h = n.hist || []; if (h.length < 2 || !h[h.length - 2]) return '';
    const d = Math.round((h[h.length - 1] - h[h.length - 2]) / h[h.length - 2] * 100);
    return d === 0 ? ' · 보합' : ` <span style="color:${d > 0 ? '#8fd38a' : '#f09a8a'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}%</span>`;
  };
  p.innerHTML = `<p class="civsum">${yearLabel(c.year)} · 살아 있는 나라 ${alive}개 · 가장 앞선 시대 ${Civs.ERAS[top]} · Shift+클릭으로 두 나라 비교</p>` + cmpBlock + (L.length ? L.map(n => `<button class="nat${n.id === nationSel ? ' on' : ''}${n.alive ? '' : ' dead'}" data-nid="${n.id}"><i style="background:hsl(${n.hue | 0},70%,55%)"></i><div><b>${esc(n.name)}</b>${titlesOf(n)}<small>${n.alive ? `${Civs.ERAS[n.tech]} 시대${n.tech < 6 ? ` · 다음 시대까지 ${Math.min(99, Math.floor(n.research / window.CivTHRESH[n.tech] * 100))}%` : ''} · 인구 ${Math.round(n.pop).toLocaleString()}${trendOf(n)} · 안정 ${Math.round(n.stab)} · 전쟁 ${n.wars}회` : `${yearLabel(n.born)}에 건국, ${n.died != null ? yearLabel(n.died) + "에 " : ""}멸망`}</small></div></button>`).join('') : '<p class="empty">아직 나라가 없습니다.</p>');
  p.insertAdjacentHTML('beforeend', wonderHtml() + tradeHtml() + diplomacyHtml());
  const sel = L.find(x => x.id === nationSel);
  if (sel) {  // 고른 나라의 역사: 건국, 시대 변화, 전쟁, 멸망 기록을 최근 순으로 보여 준다
    const hist = sim.log.filter(e => e.type === 'civ' && e.title && e.title.includes(sel.name)).slice(-14).reverse();
    p.insertAdjacentHTML('beforeend', spark(sel) + `<button class="card-btn" data-card="${sel.id}">기록 카드 저장 (PNG)</button>` + `<div class="grp">${esc(sel.name)}의 역사</div>` + (hist.length ? hist.map(e => `<div class="hist"><time>${e.year != null ? yearLabel(e.year) : ''}</time><div><b>${esc(e.title)}</b><p>${esc(e.text)}</p></div></div>`).join('') : '<p class="empty">아직 기록이 없습니다.</p>'));
    if (sel.alive) p.querySelector(`[data-nid="${sel.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
}
// 영웅의 일생: 이름이 나오는 연대기 기록을 모은다
function heroLifeHtml(h) {
  const ev = sim.log.filter(e => (e.title || '').includes(h.name) || (e.text || '').includes(h.name)).slice(-30).reverse();
  const host = sim.civ && sim.civ.list.find(c => c.id === h.nation);
  const goto = host ? `<button class="card-btn" data-goto="${host.id}">${esc(host.name)} 문명 보기</button>` : '';
  return goto + `<div class="grp">${esc(h.name)}의 일생</div>` + (ev.length ? ev.map(e => `<div class="hist"><time>${e.year != null ? yearLabel(e.year) : ''}</time><div><b>${esc(e.title)}</b><p>${esc(e.text)}</p></div></div>`).join('') : '<p class="empty">아직 기록이 없습니다.</p>');
}
$('pane').onclick = e => {
  if (e.target.closest('[data-aliveonly]')) { heroAliveOnly = !heroAliveOnly; renderPane(); return; }
  const gt = e.target.closest('[data-goto]'); if (gt) { nationSel = +gt.dataset.goto; tab = 'civ'; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === 'civ'); $('pane').scrollTop = 0; renderPane(); return; }
  const hc = e.target.closest('[data-hid]'); if (hc) { const id = +hc.dataset.hid; heroSel = heroSel === id ? null : id; renderPane(); return; }
  const cd = e.target.closest('[data-card]'); if (cd) { saveCard(+cd.dataset.card); return; }
  const lf = e.target.closest('[data-lf]'); if (lf) { logFilter = lf.dataset.lf; $('pane').scrollTop = 0; renderPane(); return; }
  const dp = e.target.closest('[data-dip]'); if (dp) { sim.civ.oracle(dp.dataset.dip, +dp.dataset.a, +dp.dataset.b); pumpLog(); renderPane(); return; }
  if (e.target.closest('[data-cmpoff]')) { compareId = null; renderPane(); return; }
  const nb = e.target.closest('[data-nid]'); if (nb) { const id = +nb.dataset.nid; if (e.shiftKey && nationSel !== id) compareId = id; else { nationSel = nationSel === id ? 0 : id; if (compareId === id) compareId = null; } renderPane(); return; }  // 같은 나라를 한 번 더 누르면 선택을 푼다
};
// 영웅 초상 위에 마우스를 올리면 큰 일러스트와 영웅 정보 창이 뜬다
const hpop = document.createElement('div'); hpop.id = 'hpop'; hpop.hidden = true; document.body.appendChild(hpop);
function heroPopHtml(h) {
  const host = sim.civ && sim.civ.list.find(c => c.id === h.nation);
  const foe = h.rival != null && sim.civ ? sim.civ.heroes.find(f => f.id === h.rival) : null;
  const pUrl = window.Sprites && Sprites.portraitUrl ? Sprites.portraitUrl(h.arcId) : null;
  const born = h.arc && h.arc.born ? h.arc.born(h.name, host ? host.name : '') : '';
  const fxs = window.HeroFx && h.arc ? [window.HeroFx[h.arc.id], ...((window.HeroFx2 && window.HeroFx2[h.arc.id]) || [])].filter(Boolean) : [];
  const span = h.alive ? `${yearLabel(h.born)} 탄생 · 살아 있음` : `${yearLabel(h.born)} ~ ${yearLabel(h.died ?? h.born)}`;
  const items = [`행동 ${h.deeds}회`, `정복 ${h.conquests}회`, h.empire ? '제국 건설' : '', h.patron > 0 ? '후원 중' : '', foe ? `맞수: ${esc(foe.name)}` : '', h.mark != null ? `남긴 자취 ${h.mark}` : ''].filter(Boolean);
  return (pUrl ? `<img class="${h.hidden ? 'hp-hidden' : ''}" src="${pUrl}" alt="${esc(h.name)} 일러스트">` : '') +
    `<h4>${esc(h.name)}</h4>` +
    `<p class="hp-role">${h.hidden ? '★ 히든 · ' : ''}${h.founder ? '건국 영웅 · ' : ''}${esc(h.role || '')} · ${esc(h.trait || '')}</p>` +
    `<small>${host ? esc(host.name) : '사라진 나라'} · ${span}</small>` +
    (born ? `<p class="hp-born">${esc(born)}</p>` : '') +
    (h.note ? `<p class="hp-note">${esc(h.note)}</p>` : '') +
    fxs.map(fx => `<p class="hp-note"><b>${esc(fx.name)}</b> · ${esc(fx.text)}</p>`).join('') +
    `<ul class="hp-list">${items.map(t => `<li>${t}</li>`).join('')}</ul>`;
}
function placeHpop(x, y) {
  const w = hpop.offsetWidth, hh = hpop.offsetHeight;
  hpop.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 18)) + 'px';
  hpop.style.top = Math.max(8, Math.min(innerHeight - hh - 8, y + 12)) + 'px';
}
$('pane').addEventListener('pointerover', e => {
  const hp = e.target.closest('.hport'); if (!hp) return;
  const row = hp.closest('[data-hid]'); const h = row && sim.civ && sim.civ.heroes.find(x => x.id === +row.dataset.hid);
  if (!h) return;
  hpop.innerHTML = heroPopHtml(h); hpop.hidden = false; placeHpop(e.clientX, e.clientY);
});
$('pane').addEventListener('pointermove', e => { if (!hpop.hidden) placeHpop(e.clientX, e.clientY); });
$('pane').addEventListener('pointerout', e => {
  if (e.target.closest('.hport') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.hport'))) hpop.hidden = true;
});
$('tabs').onclick = e => { const t = e.target.dataset.t; if (!t) return; tab = t; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === t); const pn = $('pane'); pn.scrollTop = 0; pn.classList.remove('pane-in'); void pn.offsetWidth; pn.classList.add('pane-in'); renderPane(); };

/* ---------- 추이 그래프 ---------- */
const CH = [['pop', '총인구', v => v.toLocaleString() + '명'], ['nations', '나라 수', v => v + '개'], ['tech', '평균 기술', v => v.toFixed(1)], ['stab', '큰 나라 민심', v => Math.round(v) + '점']];  // 문명 추이 그래프 (civ.series)
$('charts').innerHTML = CH.map(([k, n]) => `<figure><figcaption>${n}<b id="cv_${k}"></b></figcaption><canvas data-k="${k}"></canvas></figure>`).join('');
let hoverX = -1; $('charts').addEventListener('pointermove', e => { if (e.target.dataset.k) { const r = e.target.getBoundingClientRect(); hoverX = (e.clientX - r.left) / r.width; dirty = true; } }); $('charts').addEventListener('pointerleave', () => { hoverX = -1; dirty = true; });
function drawCharts() {
  const hs = (sim.civ && sim.civ.series) || []; for (const c of $('charts').querySelectorAll('canvas')) {
    const [k, , f] = CH.find(q => q[0] === c.dataset.k), r = c.getBoundingClientRect(), dpr = devicePixelRatio || 1; if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height); if (!hs.length) { $('cv_' + k).textContent = ''; continue; }
    let lo = 0, hi = 1; for (const q of hs) { if (q[k] > hi) hi = q[k]; } if (hi - lo < 2) hi = lo + 2;
    const X = i => hs.length < 2 ? 0 : i / (hs.length - 1) * (r.width - 6), Y = v => r.height - 6 - (v - lo) / (hi - lo) * (r.height - 14);
    g.fillStyle = '#2b3940'; g.fillRect(0, r.height - 2, r.width, 1); g.strokeStyle = '#5fb3a8'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); const st = Math.max(1, Math.floor(hs.length / r.width)); for (let i = 0; i < hs.length; i += st) g.lineTo(X(i), Y(hs[i][k])); g.stroke();
    const i = hoverX >= 0 ? Math.min(hs.length - 1, Math.round(hoverX * (hs.length - 1))) : hs.length - 1; if (hoverX >= 0) { g.fillStyle = '#9db0ae'; g.fillRect(X(i), 0, 1, r.height); } g.fillStyle = '#5fb3a8'; g.beginPath(); g.arc(X(i), Y(hs[i][k]), 4, 0, 7); g.fill();
    $('cv_' + k).textContent = (hoverX >= 0 ? yearLabel(hs[i].y) + ': ' : '') + f(hs[i][k]);
  }
}

/* ---------- 결말 ---------- */
// 교역로 목록: 지금 열려 있는 길과 두 나라
function tradeHtml() {
  // 고른 나라의 교역로만 보여 준다 (신탁이나 상인단으로 길이 열린 나라)
  const R = ((sim.civ && sim.civ.routes) || []).filter(r => r.a === nationSel || r.b === nationSel);
  if (!R.length) return '';
  const name = id => { const c = sim.civ.list.find(x => x.id === id); return c ? esc(c.name) : '?'; };
  const sel = sim.civ.list.find(x => x.id === nationSel);
  return `<div class="ach-head">${iconImg('coin', 'sec-ic')}${sel ? esc(sel.name) + '의 ' : ''}교역로 ${R.length}개</div><p style="font-size:12px;opacity:.75;margin:4px 0 8px">길이 살아 있는 동안 양쪽 나라가 10년마다 연구 +0.8, 식량 +0.5를 얻습니다.</p><div class="ach">${R.map(r => `<div><b>${name(r.a)} ↔ ${name(r.b)}</b><small>${yearLabel(r.year)}부터 열림 · 연구 +0.8 · 식량 +0.5 / 10년</small></div>`).join('')}</div>`;
}
// 외교: 살아 있는 나라 쌍마다 지금의 관계(교역 중, 국경 맞댐)와 지난 전쟁 횟수를 보여 준다. 관계가 없는 쌍은 숨긴다.
function diplomacyHtml() {
  // 고른 나라와의 관계만 보여 준다. 교역 중이거나, 국경이 맞닿았거나, 전쟁을 치른 나라만 목록에 남기고,
  // 교역 신탁을 내릴 수 있는 나라는 아래 한 줄에 모은다.
  const c = sim.civ; if (!c) return '';
  const sel = c.list.find(x => x.id === nationSel && x.alive);
  if (!sel) return `<div class="ach-head">${iconImg('peace', 'sec-ic')}외교</div><p class="empty">나라를 고르면 그 나라의 외교와 교역이 보입니다.</p>`;
  const L = c.list.filter(x => x.alive && x.id !== sel.id), P = c.pairs || {}, R = c.routes || [], rows = [], chips = [];
  for (const B of L) {
    const pr = P[[sel.id, B.id].sort().join('-')], wars = pr ? pr.wars : 0;
    const trade = R.some(r => (r.a === sel.id && r.b === B.id) || (r.a === B.id && r.b === sel.id));
    const touch = c.border(sel, B.id).length > 0;
    // 신탁 단추: 교역은 관계가 없는 쌍에, 화해는 국경이 맞닿거나 전쟁 이력이 있는 쌍에 쓸 수 있다
    const canTrade = !trade && !touch && R.filter(r => r.a === sel.id || r.b === sel.id).length < 2 && R.filter(r => r.a === B.id || r.b === B.id).length < 2;
    const canTruce = (touch || wars > 0) && !c.truced(sel, B);
    const btn = (kind, ok) => ok ? `<button class="dip" data-dip="${kind}" data-a="${sel.id}" data-b="${B.id}"${sim.energy < Civs.DIPLO[kind].cost ? ' disabled title="개입력이 부족합니다"' : ''}>${Civs.DIPLO[kind].name} <small>${Civs.DIPLO[kind].cost}</small></button>` : '';
    if (canTrade) chips.push(`<button class="dip" data-dip="trade" data-a="${sel.id}" data-b="${B.id}"${sim.energy < Civs.DIPLO.trade.cost ? ' disabled title="개입력이 부족합니다"' : ''}>${esc(B.name)} · ${Civs.DIPLO.trade.name} <small>${Civs.DIPLO.trade.cost}</small></button>`);
    if (!trade && !touch && wars === 0) continue;  // 관계가 없는 쌍은 목록에 남기지 않는다
    const [state, col] = trade ? ['교역 중', '#ffd86b'] : touch ? ['국경 맞댐 · 긴장', '#ff9a7a'] : ['전쟁 이력', '#9aa6a8'];
    const last = pr && pr.year != null ? ` · 마지막 전쟁 ${yearLabel(pr.year)}` : '';
    rows.push(`<div><b>${esc(sel.name)} ↔ ${esc(B.name)}</b><small><span style="color:${col}">${state}</span> · 전쟁 ${wars}회${last}</small><div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">${btn('truce', canTruce)}</div></div>`);
  }
  const os = c.ostat || { ok: 0, no: 0, peace: 0 }, tot = os.ok + os.no;
  const oracleLine = tot ? `<p style="font-size:12px;margin:4px 0 8px">신탁 ${tot}번: 따름 ${os.ok}번 (화해 ${os.peace}번), 무시 ${os.no}번 · 따를 확률 ${Math.round(os.ok / tot * 100)}%</p>` : '';
  const chipHtml = chips.length ? `<p style="font-size:12px;opacity:.75;margin:8px 0 4px">${esc(sel.name)}과 교역 신탁을 맺을 수 있는 나라</p><div style="display:flex;gap:6px;flex-wrap:wrap">${chips.join('')}</div>` : '';
  return `<div class="ach-head">${iconImg('peace', 'sec-ic')}${esc(sel.name)}의 외교 ${rows.length}쌍</div>${oracleLine}` + (rows.length ? `<div class="ach">${rows.join('')}</div>` : '<p class="empty">아직 교역이나 충돌이 있었던 나라가 없습니다.</p>') + chipHtml;
}
// 세계 불가사의 목록: 완성된 것은 누가 세웠는지와 연도를, 아직이면 필요한 조건을 보여 준다
function wonderHtml() {
  const wb = (sim.civ && sim.civ.wonderBuilt) || {}, built = Civs.WONDERS.filter(w => wb[w.k]).length;
  const rows = Civs.WONDERS.map(w => { const b = wb[w.k]; return `<div class="${b ? '' : 'off'}"><b>${b ? '✓ ' : ''}${w.name}</b><small>${b ? esc(b.name) + ' · ' + yearLabel(b.year) : Civs.ERAS[w.tech] + ' 시대 · 인구 ' + w.pop + '명 이상'}</small></div>`; }).join('');
  return `<div class="ach-head">${iconImg('wonders', 'sec-ic')}세계 불가사의 ${built} / ${Civs.WONDERS.length}</div><div class="ach">${rows}</div>`;
}
// 업적: 이번 지구의 기록(연대기와 문명 상태)으로 달성 여부를 정한다
function achievements() {
  const c = sim.civ, has = t => sim.log.some(e => e.title && e.title.includes(t));
  const peak = c ? Math.max(0, ...c.list.map(x => x.peak || 0)) : 0;
  return [
    ['첫 불', '지성을 가진 문명이 생겨났다', !!c],
    ['농경의 시작', '한 나라가 농경 시대에 들어섰다', has('농경 시대에 들어섰')],
    ['청동의 빛', '한 나라가 청동기 시대에 들어섰다', has('청동기 시대에 들어섰')],
    ['철의 시대', '한 나라가 철기 시대에 들어섰다', has('철기 시대에 들어섰')],
    ['성벽 너머', '한 나라가 중세 시대에 들어섰다', has('중세 시대에 들어섰')],
    ['굴뚝 연기', '한 나라가 산업 시대에 들어섰다', has('산업 시대에 들어섰')],
    ['별을 향해', '한 나라가 우주로 나아갔다', has('우주로 나아갔')],
    ['지구 밖의 목소리', '우주에서 신호를 받았다', has('우주에서 신호가')],
    ['여러 나라', '동시에 다섯 나라 이상이 태어났다', !!c && c.list.length >= 5],
    ['대제국', '한 나라의 인구가 1,000명을 넘었다', peak >= 1000],
    ['손을 떼고', '개입 없이 문명이 생겨났다', !!c && sim.interventions === 0],
    ['살아남은 나라', '멸망하지 않고 살아 있는 나라가 있다', !!c && c.list.some(x => x.alive)],
    ['길이 열리다', '두 나라 사이에 교역로가 처음 열렸다', !!c && (c.tradeFormed || 0) > 0],
    ['불가사의를 세우다', '세계 불가사의를 하나 이상 완성했다', !!c && Object.keys(c.wonderBuilt || {}).length >= 1],
    ['불가사의의 시대', '세계 불가사의를 여섯 개 모두 완성했다', !!c && Object.keys(c.wonderBuilt || {}).length >= 6],
    ['신탁을 받들다', '나라 하나가 당신의 신탁을 따랐다', !!c && !!c.ostat && c.ostat.ok > 0],
    ['평화의 중재자', '화해의 신탁이 두 나라의 싸움을 가라앉혔다', !!c && !!c.ostat && c.ostat.peace > 0],
    ['신을 무시하다', '신탁을 무시한 나라가 있었다', !!c && !!c.ostat && c.ostat.no > 0],
    ['신탁의 달인', '신탁을 열 번 내렸다', !!c && !!c.ostat && c.ostat.ok + c.ostat.no >= 10],
  ].map(([name, desc, ok]) => ({ name, desc, ok }));
}
function achHtml() {
  const list = achievements(), n = list.filter(a => a.ok).length;
  return `<div class="ach-head">업적 ${n} / ${list.length}</div><div class="ach">${list.map(a => `<div class="${a.ok ? '' : 'off'}"><b>${a.ok ? '✓ ' : ''}${a.name}</b><small>${a.desc}</small></div>`).join('')}</div>`;
}
// 미래 시나리오 요약: 어떤 결말이었고, 봇들이 어떤 정책을 얼마나 골랐는지
function futureHtml() {
  const f = sim.civ && sim.civ.bot; if (!f || !f.ending) return '';
  const E = Civs.ENDINGS[f.ending], rows = Object.entries(f.tally).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div><b>${Civs.FUTURE_ACTIONS[k].name}</b><small>${n}번 선택</small></div>`).join('');
  return `<div class="ach-head">미래 시나리오 · ${esc(E.title)}</div><p style="font-size:12px;margin:4px 0 8px">${esc(E.text)} 정책 결정 ${Object.values(f.tally).reduce((a, b) => a + b, 0)}번.</p><div class="ach">${rows}</div>`;
}
// 영웅 기록: 가장 많이 움직인 영웅, 가장 많이 정복한 영웅, 가장 오래 맞선 맞수 쌍
function heroHtml() {
  const C = sim.civ, HS = (C && C.heroes) || []; if (!HS.length) return '';
  const by = (f) => HS.slice().sort((a, b) => f(b) - f(a))[0];
  const deeds = by(h => h.deeds), conq = by(h => h.conquests);
  const pairs = HS.filter(h => h.rival != null && h.rivalAt != null && h.id < h.rival).map(h => { const f = HS.find(x => x.id === h.rival); return { h, f, len: (h.died ?? C.year) - h.rivalAt }; }).filter(p => p.f).sort((a, b) => b.len - a.len);
  const rows = [];
  if (deeds && deeds.deeds > 0) rows.push(`<div><b>${esc(deeds.name)}</b><small>가장 많이 움직인 영웅 · 행동 ${deeds.deeds}회</small></div>`);
  if (conq && conq.conquests > 0) rows.push(`<div><b>${esc(conq.name)}</b><small>가장 많이 정복한 영웅 · 정복 ${conq.conquests}회</small></div>`);
  if (pairs.length) { const p = pairs[0]; rows.push(`<div><b>${esc(p.h.name)} vs ${esc(p.f.name)}</b><small>가장 오래 맞선 맞수 · ${Math.max(0, p.len)}년</small></div>`); }
  return `<div class="ach-head">영웅 기록 · 살아 있는 영웅 ${HS.filter(h => h.alive).length}명, 떠난 영웅 ${HS.filter(h => !h.alive).length}명</div>` + (rows.length ? `<div class="ach">${rows.join('')}</div>` : '<p style="font-size:12px;margin:4px 0 8px">아직 기록할 만한 영웅 활동이 없었습니다.</p>');
}
function showEnd(kind) {
  ended = kind; const d = $('end');
  const c = sim.civ, top = c ? Math.max(0, ...c.list.map(x => x.tech)) : 0; const best = c && c.list.length ? c.list.slice().sort((a, b) => b.peak - a.peak)[0] : null, future = sim.log.filter(e => e.title && e.title.startsWith('[이후]')).length; const civLine = c ? `<p>${yearLabel(c.year)}까지 ${c.list.length}개 문명이 태어났고, 가장 높은 시대는 ${Civs.ERAS[top]}입니다.</p>` + (best ? `<p>가장 번성한 나라는 ${esc(best.name)}(최대 인구 ${Math.round(best.peak).toLocaleString()}명)입니다.</p>` : '') + (future ? `<p>서기 2000년 이후에도 ${future}개의 사건이 이어졌습니다.</p>` : '') : ''; d.innerHTML = `<h2>${esc(sim.log[sim.log.length - 1].title)}</h2><p>${esc(sim.sapient.name)}의 후손이 문명을 이뤘습니다.</p>${civLine}${scenarioHtml()}${c ? timeline(c) : ''}${c ? futureHtml() + heroHtml() + wonderHtml() + achHtml() : ''}<div class="btns"><button class="go" data-a="new">새 지구 시작</button><button data-a="on">기록 둘러보기</button></div>`;
  d.showModal();
}
$('end').onclick = e => {
  const a = e.target.dataset.a;
  if (a === 'new') start(newSeed());
  if (a === 'on') $('end').close();
};

/* ---------- 반복 ---------- */
function renderStats() {
  if (sim.civ) {
    const L = sim.civ.list.filter(c => c.alive), pop = Math.round(L.reduce((a, c) => a + c.pop, 0)), top = Math.max(0, ...L.map(c => c.tech));
    const ERA_ICONS = [
      iconImg('prod', 'era-ic'),
      iconImg('food', 'era-ic'),
      iconImg('mil', 'era-ic'),
      iconImg('mil', 'era-ic'),
      iconImg('culture', 'era-ic'),
      iconImg('prod', 'era-ic'),
      iconImg('sci', 'era-ic')
    ];
    $('age').textContent = yearLabel(sim.civ.year) + (scnActive() ? ` ${(sim.civ.mon || 0) + 1}월` : ''); $('era').innerHTML = `${ERA_ICONS[Math.min(6, top)]}문명 ${L.length}개 · ${Civs.ERAS[top]} 시대`;
    const v = [['인구', pop.toLocaleString(), 'food'], ['나라', L.length, 'culture'], ['최고 시대', Civs.ERAS[top], 'wonders'], ['개입력', Math.floor(sim.energy), 'innov']];
    const prev = window.__prevStats || [];
    $('stats').innerHTML = v.map(([a, b, ic], idx) => {
      const chg = prev[idx] !== undefined && prev[idx] !== String(b);
      return `<div><dt>${iconImg(ic, 'stat-ic')}${a}</dt><dd${chg ? ' class="num-tick"' : ''}>${b}</dd></div>`;
    }).join('');
    window.__prevStats = v.map(([, b]) => String(b));
    return;
  }
}
/* ---------- 저장 · 불러오기 · 멀티버스 ----------
   판은 시드와 플레이어 개입 기록(연도, 종류, 칸)만 담는다. 같은 시드에 같은 개입을 같은 연도에 주면 똑같이 되살아나므로
   지도 스냅샷 없이 수 KB면 충분하다. 다시 보기는 항상 1년 단위로 진행해 속도를 바꿔도 어긋나지 않는다. */
let replay = null;  // { a: 개입 기록, i: 다음 기록 위치, end: 저장 당시 연도 }
const MV_KEY = 'sejigi.multiverse.v1';
function runRecord(title) {
  const c = sim.civ, A = c.list.filter(x => x.alive), big = A.length ? A.reduce((m, x) => x.pop > m.pop ? x : m, A[0]) : null;
  return { v: 1, seed: sim.seed, scenario: sim.scenario ? sim.scenario.id : undefined, year: c.year, actions: sim.record.slice(), savedAt: new Date().toISOString(),
    title: title || `${yearLabel(c.year)} · ${big ? big.name : '무너진 세계'} (${A.length}개 나라)` };
}
function validRecord(d) {
  return !!d && typeof d === 'object' && Number.isFinite(d.seed) && Number.isFinite(d.year) && Array.isArray(d.actions) && (d.scenario === undefined || typeof d.scenario === 'string') &&
    d.actions.every(a => Array.isArray(a) && a.length === 3 && Number.isFinite(a[0]) && typeof a[1] === 'string' &&
      Object.prototype.hasOwnProperty.call(Sim.POWERS, a[1]) && (a[2] === null || Number.isFinite(a[2])));
}
// 다시 보기 중에는 버튼이 '재생 중'으로 바뀐다 (헤더에 줄을 더하지 않으려고 따로 표시하지 않는다)
function setReplayTag(text) { const b = $('memory'); if (!b) return; b.textContent = text ? '재생 중…' : '기억 다시보기'; b.classList.toggle('on', !!text); b.title = text || '남긴 기억을 다시 보고, 지금 판을 기억으로 남깁니다'; }
function startReplay(d, label) {
  start(d.seed, d.scenario);
  replay = { a: d.actions.slice(), i: 0, end: d.year };
  if (!speed) speed = lastSpeed;
  setReplayTag(`다시 보기 · ${label || ''}`); renderControls(); dirty = true;
}
// 다시 보기 한 걸음: 저장된 연도가 되면 그 연도의 개입을 넣고 1년을 진행한다. 저장 시점을 지나면 다시 보기가 끝나고 이어서 플레이한다.
function replayStep() {
  const c = sim.civ, a = replay.a;
  while (replay.i < a.length && a[replay.i][0] < c.year) replay.i++;
  while (replay.i < a.length && a[replay.i][0] === c.year) { const r = a[replay.i++]; sim.intervene(r[1], r[2] === null ? undefined : r[2]); }
  c.stepYear();
  if (sim.over || c.year > replay.end) { replay = null; setReplayTag(''); }
}
function advance() {
  if (replay) { replayStep(); return checkScenarioEnd(); }
  if (scnActive()) return stepMonth();
  if (yearMode && sim.civ) sim.civ.stepYear(); else sim.step();
  checkScenarioEnd();
}
// 시나리오 한 달 진행: 열두 달이 지나면 한 해가 흐른다 (사건 계산은 해 단위로 그대로)
function stepMonth() {
  const C = sim.civ; if (!C || sim.over) return;
  C.mon = (C.mon || 0) + 1;
  if (C.mon >= 12) { C.mon = 0; C.stepYear(); }
  checkScenarioEnd();
}
// 시나리오는 판정 연도에 끝난다
function checkScenarioEnd() {
  if (sim.scenario && sim.civ && !sim.over && sim.civ.year >= sim.scenario.judgeYear) { sim.over = true; sim.endReason = 'scenario'; }
}
function startScenario(id) {
  const sc = window.Scenarios.byId(id); if (!sc) return;
  start(sc.seed, id);
  setSpeed(0.25);   // 시나리오는 느리게(4초에 1개월)부터 시작한다
  resetViewToScenario();   // 시작 화면: 당시 중국 대륙이 화면 가운데 크게 보인다
  flash(`${sc.title} · ${yearLabel(sc.startYear)}에서 시작합니다. ${yearLabel(sc.judgeYear)}에 판정합니다`);
}
// 판정: 남은 나라가 하나면 통일, 둘 이상이면 분열. 개입 횟수로 등급을 매긴다
function scenarioHtml() {
  if (!sim || !sim.scenario || !sim.civ || !sim.geo) return '';
  const sc = sim.scenario, c = sim.civ, keys = new Set(), cnt = { other: 0 };
  const names = Object.fromEntries(sc.nations.map(n => [n.key, n.name])), label = Object.fromEntries(sc.nations.map(n => [n.key, 0]));
  for (const i of sim.geo.region) { const id = c.owner[i]; if (!id) continue; const n = c.list.find(x => x.id === id); const k = n && n.scenarioKey ? n.scenarioKey : 'other'; keys.add(k); label[k] = (label[k] || 0) + 1; }
  names.other = '새 나라';
  let verdict;
  if (keys.size === 1) { const k = [...keys][0]; verdict = k === 'other' ? '새로 일어난 나라가 천하를 차지했습니다.' : `${names[k]}이(가) 천하를 통일했습니다.`; }
  else verdict = `여러 나라가 나뉜 채 ${yearLabel(sc.judgeYear)}을 맞았습니다.`;
  const hist = sc.history;
  const same = !!hist && keys.size === 1 && [...keys][0] === hist.outcome;
  const n = sim.record.length, grade = n <= 1 ? '최소 개입' : n <= 4 ? '적당한 개입' : '많은 개입';
  const land = Object.keys(label).filter(k => label[k]).map(k => `${names[k]} ${label[k]}칸`).join(' · ') || '땅 없음';
  const cell = 'padding:6px 8px;border-top:1px solid rgba(255,255,255,.12);vertical-align:top';
  return `<p><b>${esc(sc.title)}</b> · ${same ? '역사와 일치' : '역사와 다름'} · 개입 ${n}회 (${grade})</p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr><th style="${cell};text-align:left;width:22%"></th><th style="${cell};text-align:left">역사</th><th style="${cell};text-align:left">내 판</th></tr>` +
    `<tr><td style="${cell}">결말</td><td style="${cell}">${esc(hist ? hist.text : '')}</td><td style="${cell}">${esc(verdict)}</td></tr>` +
    `<tr><td style="${cell}">${yearLabel(sc.judgeYear)} 땅</td><td style="${cell}">—</td><td style="${cell}">${esc(land)}</td></tr></table>`;
}
function saveFile() {
  const r = runRecord(), blob = new Blob([JSON.stringify(r)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `세기-시드${r.seed}-${r.year < 0 ? '기원전' + -r.year : r.year}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function mvList() { try { const v = JSON.parse(localStorage.getItem(MV_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function mvStore(list) { try { localStorage.setItem(MV_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
function mvAdd() {
  const r = runRecord(); r.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (!mvStore([r, ...mvList()].slice(0, 60))) alert('브라우저 저장 공간이 부족합니다. 남긴 판을 몇 개 지운 뒤 다시 해 보세요.');
}
// 공유 코드: 판을 코드로 바꿔 복사하거나, 받은 코드로 바로 다시 본다 (#r= 링크도 같은 방식으로 연다)
let flashTimer;
function flash(text) { const t = $('toast'); if (!t) return; t.textContent = text; t.classList.add('show'); clearTimeout(flashTimer); flashTimer = setTimeout(() => t.classList.remove('show'), 2800); }
// 코드는 클립보드에 복사하고, 창 안에도 보여 준다. 클립보드가 막혀도 칸을 눌러 직접 복사할 수 있다.
async function copyShareCode(r) {
  let code = '';
  try { code = await Share.encode(r); } catch (e) { return alert('공유 코드를 만들지 못했습니다.'); }
  let copied = false;
  try { await navigator.clipboard.writeText(code); copied = true; } catch (e) { copied = false; }
  showShareCode(code, copied);
}
function showShareCode(code, copied) {
  const d = $('multi'); if (!d) return;
  let box = d.querySelector('.mv-code-out');
  if (!box) {
    box = document.createElement('div'); box.className = 'mv-tools mv-code-out';
    const share = d.querySelector('.mv-share'); if (share) share.before(box); else d.querySelector('.btns').before(box);
  }
  box.innerHTML = '<input id="sharecodeout" type="text" readonly spellcheck="false"><button type="button" data-mv="selectcode">칸 선택</button>';
  box.querySelector('input').value = code;
  flash(copied ? '공유 코드를 복사했습니다' : '공유 코드를 아래 칸에 표시했습니다. 칸을 눌러 직접 복사하세요');
  if (!d.open) d.showModal();
}
async function loadShared(text) {
  let res;
  try { res = await Share.decode(text); } catch (e) { return alert('공유 코드를 읽을 수 없습니다: ' + e.message); }
  if (!validRecord(res.record)) return alert('이 코드의 기록이 맞지 않습니다.');
  const d = $('multi'); if (d && d.open) d.close();
  if (!res.sameBuild) flash('게임 버전이 달라 결과가 다를 수 있습니다');
  startReplay(res.record, '공유된 판');
}
// 저장 슬롯 (5칸): 저장하면 덮어쓰고, 불러오면 저장 시점에서 멈추지 않고 이어서 진행한다. 다시 보기와 달리 재생하지 않는다.
const SLOT_KEY = 'sejigi.slots.v1', SLOT_N = 5;
function slotsGet() {
  try {
    const v = JSON.parse(localStorage.getItem(SLOT_KEY) || '[]'); const a = Array.isArray(v) ? v : [];
    return Array.from({ length: SLOT_N }, (_, i) => (a[i] && validRecord(a[i]) ? a[i] : null));
  } catch (e) { return Array(SLOT_N).fill(null); }
}
function slotsPut(arr) { try { localStorage.setItem(SLOT_KEY, JSON.stringify(arr)); return true; } catch (e) { return false; } }
// 저장 시점까지 조용히 되감아 같은 상태를 만든 뒤, 거기서부터 이어서 진행한다
function resumeRecord(rec, label) {
  start(rec.seed, rec.scenario);
  const c = sim.civ, a = rec.actions.slice().sort((p, q) => p[0] - q[0]);
  let i = 0;
  const applyAt = y => {
    while (i < a.length && a[i][0] < y) i++;
    while (i < a.length && a[i][0] === y) { const r = a[i++]; sim.intervene(r[1], r[2] === null ? undefined : r[2]); }
  };
  while (c.year < rec.year && !sim.over) { applyAt(c.year); c.stepYear(); }
  applyAt(rec.year);
  replay = null; setReplayTag('');
  if (!speed) speed = lastSpeed || 1;
  renderControls(); pumpLog(); dirty = true;
  flash(`${label}을(를) 불러왔습니다. ${yearLabel(c.year)}부터 이어서 진행합니다`);
}
function saveSlot(i) {
  if (replay) return flash('다시 보기 중에는 저장할 수 없습니다');
  const slots = slotsGet();
  if (slots[i] && !confirm(`슬롯 ${i + 1}의 저장 내용을 덮어쓸까요?`)) return;
  slots[i] = runRecord();
  if (slotsPut(slots)) flash(`슬롯 ${i + 1}에 저장했습니다`);
  else alert('브라우저 저장 공간이 부족합니다. 다른 슬롯이나 멀티버스 기록을 지운 뒤 다시 해 보세요.');
  mvOpen();
}
function loadSlot(i) {
  const r = slotsGet()[i]; if (!r) return;
  if (!confirm(`슬롯 ${i + 1}(${r.title})에서 이어서 할까요? 지금 판을 저장하지 않았다면 사라집니다.`)) return;
  $('multi').close();
  resumeRecord(r, `슬롯 ${i + 1}`);
}
function deleteSlot(i) {
  const slots = slotsGet(); if (!slots[i]) return;
  if (!confirm(`슬롯 ${i + 1}의 저장을 지울까요?`)) return;
  slots[i] = null; slotsPut(slots); mvOpen();
}
function mvOpen() {
  const d = $('multi'), list = mvList();
  d.innerHTML = `<h2>멀티버스</h2><p class="mv-note">남긴 판은 시드와 개입 기록만 담아 수 KB입니다. "다시 보기"는 같은 시드에 같은 개입을 같은 연도에 되풀이합니다.</p>` +
    (list.length ? `<ul class="mv-list">${list.map(r => `<li><div><b>${esc(r.title)}</b><small>시드 ${esc(r.seed)} · 개입 ${r.actions.length}회 · ${esc(new Date(r.savedAt).toLocaleString('ko-KR'))}</small></div><span><button data-mv="play" data-id="${esc(r.id)}" class="go">다시 보기</button> <button data-mv="code" data-id="${esc(r.id)}">코드 복사</button> <button data-mv="del" data-id="${esc(r.id)}">삭제</button></span></li>`).join('')}</ul>` : '<p>아직 남긴 판이 없습니다. "멀티버스 남기기"로 지금 판을 남겨 보세요.</p>') +
    `<h3 class="slot-title">저장 슬롯</h3><ul class="mv-list slot-list">${slotsGet().map((r, i) => `<li><div><b>슬롯 ${i + 1}</b><small>${r ? `${esc(r.title)} · 개입 ${r.actions.length}회` : '비어 있음'}</small></div><span><button data-slot="save" data-i="${i}">저장</button> <button data-slot="load" data-i="${i}" class="go"${r ? '' : ' disabled'}>불러오기</button> <button data-slot="del" data-i="${i}"${r ? '' : ' disabled'}>삭제</button></span></li>`).join('')}</ul>` +
    `<div class="mv-tools"><button data-mv="addmem">역사로 남기기</button><button data-mv="savefile">현재까지 진행 저장</button><button data-mv="openfile">저장 불러오기</button><button data-mv="menu">메인 메뉴로</button></div>` +
    `<div class="mv-tools mv-share"><input id="sharecode" type="text" placeholder="세기:로 시작하는 공유 코드" autocomplete="off" spellcheck="false"><button data-mv="pastecode">코드로 불러오기</button></div>` +
    `<div class="btns"><button data-mv="close" class="btn-gold">닫기</button></div>`;
  if (!d.open) d.showModal();
}
$('multi').onclick = e => {
  const sb = e.target.closest('[data-slot]');
  if (sb) { const i = +sb.dataset.i, k = sb.dataset.slot; if (k === 'save') saveSlot(i); else if (k === 'load') loadSlot(i); else if (k === 'del') deleteSlot(i); return; }
  const b = e.target.closest('[data-mv]'); if (!b) return; const k = b.dataset.mv, d = $('multi');
  if (k === 'close') return d.close();
  if (k === 'addmem') { mvAdd(); return mvOpen(); }
  if (k === 'menu') { d.close(); return openMainMenu(); }
  if (k === 'savefile') return saveFile();
  if (k === 'openfile') return $('loadfile').click();
  if (k === 'pastecode') return loadShared(($('sharecode') || {}).value || '');
  if (k === 'selectcode') { const i = $('sharecodeout'); if (i) { i.focus(); i.select(); } return; }
  const list = mvList(), r = list.find(x => x.id === b.dataset.id); if (!r) return;
  if (k === 'code') return copyShareCode(r);
  if (k === 'play') { d.close(); if (validRecord(r)) startReplay(r, r.title); }
  if (k === 'del' && confirm(`"${r.title}"을(를) 멀티버스에서 지울까요?`)) { mvStore(list.filter(x => x.id !== r.id)); mvOpen(); }
};
// 메인 메뉴: 판을 멈추고 시작 화면을 다시 연다. '이어서 하기'는 멈춘 판을 그대로 잇는다 (판을 버리지 않는다)
function openMainMenu() {
  setSpeed(0);
  const sp = $('splash'); sp.classList.remove('hide'); sp.hidden = false;
  scnReset();
  $('splash-go').textContent = sim && sim.civ ? '이어서 하기' : '시작하기';
}
// 시작 화면의 시나리오 하위 메뉴를 접고 기본 버튼을 되돌린다
function scnReset() {
  $('scn-pick').hidden = true; $('splash-scn').hidden = false; $('splash-go').hidden = false;
  $('splash-scn').setAttribute('aria-expanded', 'false');
}
function closeSplash() {
  const sp = $('splash'); sp.classList.add('hide'); setTimeout(() => { sp.hidden = true; }, 380);
}
$('memory').onclick = mvOpen;
$('loadfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d = null; try { d = JSON.parse(await f.text()); } catch (err) { d = null; }
  if (!validRecord(d)) return alert('세기 저장 파일이 아니거나 내용이 맞지 않습니다.');
  resumeRecord(d, f.name.replace(/\.json$/i, ''));
};

let animAt = 0;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  if (speed && !sim.over && !$('end').open) {
    const slow = now < slowUntil;
    // 선사 시대(나라가 없을 때)는 느린 속도도 최소 초당 1단계로 흐른다 (0.25는 연도 단위 속도)
    let v = slow ? Math.min(speed, 4) : speed;
    if (!(yearMode && sim.civ) && !scnActive()) v = Math.max(v, 1);
    acc = Math.min(acc + v * dt, slow ? 2 : 400); const t0 = performance.now();
    while (acc >= 1 && performance.now() - t0 < 26) {
      advance();
      acc--; dirty = true; pumpLog();
      if (sim.over) { showEnd('end'); break; }
      if (!slow && slowUntil > now) { acc = 0; break; }
    }
  }
  if (fx.length || layer === 'land') dirty = true;
  if (dirty) { try { drawMap(); } catch (e) { console.error(e); } renderStats(); drawCharts(); renderControls(); dirty = false; }
  else if (now - animAt > 60) { animAt = now; try { drawMap(); } catch (e) { console.error(e); } }  // 생명체·장면을 움직이려고 지도만 계속 다시 그린다
  if (now - paneAt > (tab === 'log' ? 900 : 2200) && (speed || !paneAt) && !sim.over || !paneAt) { paneAt = now; if (!$('pane').matches(':active')) renderPane(); }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => dirty = true);
start(newSeed()); requestAnimationFrame(frame);
// 디버깅용: 긴 시뮬레이션을 한 번에 돌리면 탭이 멈추므로, 시간 예산(ms) 안에서만 나눠 돌린다. 끝나면 { steps, done }을 돌려준다.
function runFor(ms, until) {
  const t0 = performance.now(); let steps = 0;
  while (!sim.over && performance.now() - t0 < ms && !(until && until(sim))) { sim.step(); steps++; }
  return { steps, done: !!(until && until(sim)) || sim.over, year: sim.civ ? sim.civ.year : null };
}
window.__game = { get sim() { return sim; }, setSpeed, drawMap, drawCharts, renderPane, runFor };  // 디버깅용

/* ---------- v14 시작 스플래시 · 미니 가이드 · 역사 결산 카드 ---------- */
(function initV14() {
  // 1) 시작/로딩 스플래시
  const sp = $('splash'), bar = $('splash-bar'), msg = $('splash-msg'), go = $('splash-go');
  if (sp && bar && go) {
    const tickSplash = () => {
      const p = window.Sprites && Sprites.progress ? Math.min(1, Sprites.progress()) : 1;
      bar.style.width = Math.round(p * 100) + '%';
      if (msg) msg.textContent = p >= 1 ? '준비 완료 · 역사를 시작할 수 있습니다' : `스프라이트 불러오는 중… ${Math.round(p * 100)}%`;
      if (p < 1 && !sp.classList.contains('hide')) setTimeout(tickSplash, 120);
    };
    tickSplash();
    go.onclick = () => {
      if (!speed) setSpeed(lastSpeed || 1);   // 메인 메뉴에서 멈췄던 판은 이어서 흐른다
      closeSplash();
    };
    // 시나리오 모드 → 삼국지 / 춘추전국시대
    const scn = $('splash-scn'), pick = $('scn-pick');
    scn.onclick = () => { pick.hidden = false; scn.hidden = true; go.hidden = true; scn.setAttribute('aria-expanded', 'true'); };
    $('splash-scn-back').onclick = scnReset;
    for (const [bid, sid] of [['splash-sg', 'sanguo218'], ['splash-cq', 'warring300']]) {
      const b = $(bid);
      if (b) b.onclick = () => { scnReset(); startScenario(sid); closeSplash(); };
    }
  }

  // 2) 첫 실행 3단계 미니 컨트롤 가이드
  const gc = $('guide-chip');
  const GUIDE_KEY = 'other_earth_hide_guide';
  if (gc) {
    let hidden = false;
    try { hidden = localStorage.getItem(GUIDE_KEY) === '1'; } catch (_) {}
    if (!hidden) gc.hidden = false;
    const ok = $('guide-ok'), nv = $('guide-never');
    if (ok) ok.onclick = () => { gc.hidden = true; };
    if (nv) nv.onclick = () => {
      gc.hidden = true;
      try { localStorage.setItem(GUIDE_KEY, '1'); } catch (_) {}
    };
  }

  // 3) 지구 역사 결산 카드 모달
  const sumBtn = $('summary'), hd = $('history-dlg'), hb = $('history-body'), hc = $('history-close');
  function buildSummaryHtml() {
    const c = sim && sim.civ;
    if (!c) return '<div class="hc-head"><h2>지구 역사 결산</h2><p>아직 문명이 탄생하지 않았습니다.</p></div>';
    const all = c.list || [];
    const alive = all.filter(n => n.alive);
    const extinct = all.length - alive.length;
    const curPop = Math.round(alive.reduce((a, n) => a + (n.pop || 0), 0));
    const peakPop = Math.max(curPop, ...((c.series || []).map(s => s.pop || 0)));
    const earliest = all.length ? Math.min(...all.map(n => n.born ?? c.year)) : c.year;
    const elapsed = Math.max(0, c.year - earliest);
    const longest = all.slice().sort((a, b) => (((b.alive ? c.year : b.died) ?? c.year) - (b.born ?? c.year)) - (((a.alive ? c.year : a.died) ?? c.year) - (a.born ?? c.year)))[0];
    const largest = all.slice().sort((a, b) => (b.cells || []).length - (a.cells || []).length)[0];
    const topTech = all.slice().sort((a, b) => (b.tech || 0) - (a.tech || 0) || (b.research || 0) - (a.research || 0))[0];
    const wb = c.wonderBuilt || {};
    const wonderCount = Object.keys(wb).length;
    const maxEra = all.length ? Math.max(...all.map(n => n.tech || 0)) : 0;
    const eras = Civs.ERAS.slice(0, maxEra + 1);
    const longSpan = longest ? Math.max(0, ((longest.alive ? c.year : longest.died) ?? c.year) - (longest.born ?? c.year)) : 0;
    const totalWars = all.reduce((a, n) => a + (n.wars || 0), 0);
    const totalDisasters = (sim.log || []).filter(e => e.type === 'volcano' || e.type === 'impact').length;
    const endTitle = maxEra >= 6
      ? (peakPop >= 1200 ? ['별을 향한 대제국', '인류의 깃발이 행성의 경계를 넘어 은하의 문턱에 닿았습니다.']
                         : ['궤도 위의 새벽', '작은 푸른 별에서 시작된 지혜가 우주 정거장에 불을 밝혔습니다.'])
      : (wonderCount >= 3 && totalWars <= 4)
      ? ['황금의 평화로운 낙원', '불가사의와 교역의 황금기가 대륙의 번영을 오래도록 지켰습니다.']
      : (totalDisasters >= 4 || totalWars >= 12)
      ? ['불과 재의 연대기', '격변과 전란 속에서도 문명들은 끈질기게 다시 일어섰습니다.']
      : maxEra >= 4
      ? ['오랜 지혜의 문명권', '학문의 등불과 교역로가 바다 건너 대륙을 하나로 이었습니다.']
      : ['새벽의 첫 발자취', '작은 마을의 모닥불이 장대한 역사의 첫 장을 열고 있습니다.'];
    return `
      <div class="hc-head">
        <span class="hc-kicker">${yearLabel(c.year)} · 지구 역사 결산</span>
        <h2>${endTitle[0]}</h2>
        <p class="hc-epithet">${endTitle[1]}</p>
      </div>
      <div class="hc-grid">
        <div class="hc-stat"><small>흐른 시간</small><b>${elapsed.toLocaleString()}년</b></div>
        <div class="hc-stat"><small>현재 / 최대 인구</small><b>${curPop.toLocaleString()} / ${peakPop.toLocaleString()}명</b></div>
        <div class="hc-stat"><small>존속 / 멸망 국가</small><b>${alive.length} / ${extinct}개</b></div>
        <div class="hc-stat"><small>세계 불가사의</small><b>${wonderCount} / ${Civs.WONDERS.length}개</b></div>
      </div>
      <div class="hc-records">
        ${longest ? `<div><span>최장수 문명</span><b>${esc(longest.name)}</b><small>${longSpan.toLocaleString()}년</small></div>` : ''}
        ${largest ? `<div><span>최대 영토</span><b>${esc(largest.name)}</b><small>${(largest.cells || []).length}칸</small></div>` : ''}
        ${topTech ? `<div><span>최고 기술</span><b>${esc(topTech.name)}</b><small>${Civs.ERAS[topTech.tech || 0]} 시대</small></div>` : ''}
      </div>
      <div class="hc-eras"><small>도달한 시대</small><div>${eras.map(e => `<span>${e}</span>`).join('')}</div></div>
    `;
  }
  if (sumBtn && hd && hb) {
    sumBtn.onclick = () => { hb.innerHTML = buildSummaryHtml(); hd.showModal(); };
  }
  if (hc && hd) hc.onclick = () => hd.close();
})();

// 공유 코드로 열기: 주소에 #r=세기:... 가 있으면 그 판을 바로 다시 본다
if (location.hash.startsWith('#r=')) {
  const code = location.hash.slice(3);  // 브라우저가 퍼센트 인코딩할 수 있어 Share.decode에서 풀어 준다
  history.replaceState(null, '', location.pathname + location.search);
  loadShared(code);
}
})();
