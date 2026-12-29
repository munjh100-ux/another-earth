(function () {
'use strict';
const { Sim, W, H, N, cellDist, josa } = window.EvoSim;
const $ = id => document.getElementById(id);
// 외부 그림 자산을 쓰지 않는다. 모든 그림은 코드로 그리고, 자산 요청은 '그림 없음'을 돌려준다.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 속도 단계 (숫자는 초당 진행하는 햇수). 기본은 1년씩.
const SPEEDS = [[0, '멈춤'], [1, '1년씩'], [5, '5년씩'], [10, '10년씩']];  // 값은 초당 흐르는 햇수
const YEAR_SPEEDS = [1, 5, 10];  // 연도 속도: 문명 단계에서 초당 1·5·10년씩 흐른다 (사건은 10년마다 계산된다)
let sim, speed = 1, lastSpeed = 1, layer = 'land', view = 'art', tab = 'log', aim = null, slowUntil = 0, acc = 0, last = 0, seenLog = 0, dirty = true, paneAt = 0, ended = '', hoverCell = -1, treeHits = [];

// 문명 단계는 기원전·서기 연도로 표시한다
const yearLabel = y => y < 0 ? `기원전 ${-y}년` : `서기 ${y}년`;
// 문명 단계 지도: 영토, 국경선, 집과 수도, 이름표
function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
// 나라가 많을수록 깃발과 집을 작게 그린다 (여덟 나라까지는 그대로)
function drawCapital(x, y, cw, c, placed) {  // 나라는 집 대신 국경선과 이름표로 모두 표시한다
  const fs = (vz < 2 ? 9.5 : 8.5) * Math.min(2, devicePixelRatio || 1) / vz; mx.font = `bold ${fs}px "Malgun Gothic", sans-serif`;
  const tw = mx.measureText(c.name).width, h = fs + 5;
  let ly = y + cw * 1.05, box = [x - tw / 2 - 4, ly, tw + 8, h];
  // 이름표가 이미 그려진 것과 겹치면 아래로 밀어 쌓는다 (이름을 숨기지 않는다). placed는 큰 나라부터 채워진다.
  const hit = b => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3];
  if (placed) {
    for (let k = 0; k < 12 && placed.some(hit); k++) { ly += h + 1; box = [box[0], ly, box[2], h]; }
    placed.push(box);
  }
  mx.fillStyle = 'rgba(12,16,18,.8)'; mx.fillRect(box[0], ly, box[2], box[3]);
  mx.fillStyle = '#fbeed0'; mx.textAlign = 'center'; mx.textBaseline = 'top'; mx.fillText(c.name, x, ly + 2); mx.textAlign = 'start'; mx.textBaseline = 'alphabetic';
}
// 외교 색: 국경이 맞닿은 칸은 붉게 맥박 치고(긴장), 교역로가 없는데 과거에 싸운 쌍은 붉은 점선으로 잇는다. 오른쪽 아래에 범례를 단다.
function drawDiplomacy(L, cw, dpr) {
  const c0 = sim.civ, P = c0.pairs || {}, R = c0.routes || [], t = performance.now() / 1000;
  const pulse = .5 + .22 * Math.sin(t * 2.2);
  const key = (a, b) => [a, b].sort().join('-');
  const linked = (A, B) => R.some(r => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));
  mx.save();
  mx.fillStyle = `rgba(255,74,58,${pulse})`;
  const touching = [];
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const A = L[a], B = L[b], cells = c0.border(A, B.id);
    if (!cells.length) continue;
    touching.push([A, B]);
    for (const i of cells) mx.fillRect((i % W) * cw, ((i / W) | 0) * cw, cw, cw);
    for (const i of c0.border(B, A.id)) mx.fillRect((i % W) * cw, ((i / W) | 0) * cw, cw, cw);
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
  const S = L.find(x => x.id === nationSel);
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
function drawCaravans(trade, L, cw) {
  const t = performance.now() / 1000;
  mx.save(); mx.fillStyle = '#ffe9a8'; mx.strokeStyle = 'rgba(40,24,6,.7)'; mx.lineWidth = Math.max(.8, cw * .06);
  trade.forEach((r, k) => {
    const A = L.find(c => c.id === r.a), B = L.find(c => c.id === r.b); if (!A || !B) return;
    const ax = A.capital % W + .5, ay = (A.capital / W | 0) + .5, bx = B.capital % W + .5, by = (B.capital / W | 0) + .5;
    const HH = N / W, dx = ((bx - ax + W + W / 2) % W) - W / 2, dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
    for (let j = 0; j < 2; j++) {  // 두 상인: 한 명은 A→B, 한 명은 B→A
      const s = ((t / 4.5 + k * .31 + j * .5) % 1), p = j ? 1 - s : s;
      const x = (ax + dx * p) * cw, y = (ay + dy * p) * cw;
      mx.beginPath(); mx.arc(x, y, Math.max(3, cw * .5), 0, Math.PI * 2); mx.fill(); mx.stroke();
    }
  });
  mx.restore();
}
function drawCivs(w) {
  const cw = w / W, dpr = Math.min(2, devicePixelRatio || 1), own = sim.civ.owner, L = sim.civ.list.filter(c => c.alive);
  for (const c of L) {  // 영토 색
    mx.fillStyle = `hsla(${c.hue | 0}, 60%, 50%, .4)`;
    for (const i of c.cells) mx.fillRect((i % W) * cw, ((i / W) | 0) * cw, cw + .6, cw + .6);
  }
  mx.lineWidth = Math.max(1.6, 1.8 * dpr);  // 국경선: 다른 나라나 바다와 닿은 변만
  for (const c of L) {
    const on = c.id === nationSel;  // 문명 탭에서 고른 나라는 국경을 굵게 그린다
    const edges = () => {  // 다른 나라나 바다와 닿은 변만 그린다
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
    // 두 겹: 어두운 바탕선 위에 밝은 나라 색 선을 올려, 바다·숲·산 어디서든 잘 보인다
    mx.strokeStyle = 'rgba(8,10,14,.92)'; mx.lineWidth = (on ? 5 : 3.8) * dpr; edges(); mx.stroke();
    mx.strokeStyle = on ? '#ffffff' : `hsl(${c.hue | 0}, 100%, 74%)`; mx.lineWidth = (on ? 2.8 : 1.9) * dpr; edges(); mx.stroke();
  }
  mx.lineWidth = Math.max(1.6, 1.8 * dpr);
  // 교역로: 두 수도를 잇는 금색 점선 (지구가 둥글어 가장 가까운 쪽으로 잇는다)
  const trade = sim.civ.routes || [];
  if (trade.length) {
    mx.save(); mx.strokeStyle = 'rgba(255,216,107,.85)'; mx.lineWidth = Math.max(1.4, 1.4 * dpr); mx.setLineDash([cw * .5, cw * .35]); mx.beginPath();
    for (const r of trade) {
      const A = L.find(c => c.id === r.a), B = L.find(c => c.id === r.b); if (!A || !B) continue;
      const ax = A.capital % W + .5, ay = (A.capital / W | 0) + .5, bx = B.capital % W + .5, by = (B.capital / W | 0) + .5;
      const HH = N / W, dx = ((bx - ax + W + W / 2) % W) - W / 2, dy = ((by - ay + HH + HH / 2) % HH) - HH / 2;
      mx.moveTo(ax * cw, ay * cw); mx.lineTo((ax + dx) * cw, (ay + dy) * cw);
    }
    mx.stroke(); mx.restore(); drawCaravans(trade, L, cw);
  }
  drawDiplomacy(L, cw, dpr); for (const c of L) if (c.wonders) {  // 불가사의를 세운 수도에는 금빛 표식과 개수를 단다
    const x = (c.capital % W + 1) * cw, y = ((c.capital / W | 0) + .5) * cw - cw * .9;
    mx.fillStyle = '#ffd86b'; mx.beginPath(); mx.arc(x, y, cw * .5, 0, 7); mx.fill();
    mx.fillStyle = '#2a1d05'; mx.font = `bold ${cw * .7}px sans-serif`; mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillText(String(c.wonders), x, y); mx.textAlign = 'left'; mx.textBaseline = 'alphabetic';
  }
  const placed = [], order = [...L].sort((a, b) => b.pop - a.pop);  // 큰 나라부터 이름표를 놓는다
  // 멀리서 보면 큰 나라 여덟 곳만 이름을 붙여 글자가 몰리지 않게 하고, 확대하면 모든 나라의 이름을 보인다
  const shown = vz < 1.5 ? order.slice(0, 8) : order;
  for (const c of shown) drawCapital((c.capital % W + .5) * cw, ((c.capital / W | 0) + .5) * cw, cw, c, placed);
  for (const b of collectBattles()) drawBattle(b, cw, dpr);
}
// 전투: 새로 생긴 전투 로그를 모아 7초 동안 보여 준다 (칸 표시, 확대하면 현장을 크게 잘라 보여 준다)
function collectBattles() {
  if (sim._bs === undefined) sim._bs = 0;
  if (!sim._battles) sim._battles = [];
  const now = performance.now();
  for (let i = sim._bs; i < sim.log.length; i++) { const e = sim.log[i]; if (e.fx === 'war' && e.cell >= 0) sim._battles.push({ cell: e.cell, title: e.title, born: now }); }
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
function start(seed) {
  sim = new Sim(seed); $('seed').value = sim.seed; seenLog = 0; ended = ''; slowUntil = 0; acc = 0; aim = null; dirty = true;
  if (!speed) speed = lastSpeed; $('end').close && $('end').open && $('end').close(); renderControls();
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
  clampView(); updateScale(); mx.setTransform(vz, 0, 0, vz, vox, voy);  // 이후 모든 그림은 칸 좌표를 따라 확대된다
  if (layer === 'land' && view === 'art') { mx.imageSmoothingEnabled = true; mx.drawImage(Terrain.paint(sim, speed > 0 && !sim.over), 0, 0, w, h);  drawClouds(w, h); mx.drawImage(propsLayer(w, h), 0, 0); if (sim.civ) drawCivs(w); }
  else if (layer === 'land') { for (let i = 0; i < N; i++) { const c = flatColor(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } bx.putImageData(img, 0, 0); mx.imageSmoothingEnabled = true; mx.drawImage(buf, 0, 0, w, h); if (sim.civ) drawCivs(w); }
  else { for (let i = 0; i < N; i++) { const c = cellColor(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } bx.putImageData(img, 0, 0); mx.imageSmoothingEnabled = true; mx.drawImage(buf, 0, 0, w, h); }
  const cw = w / W, mark = (cell, rad, col) => { mx.strokeStyle = col; mx.lineWidth = 2 * dpr; mx.beginPath(); mx.arc((cell % W + .5) * cw, ((cell / W | 0) + .5) * cw, rad * cw, 0, 7); mx.stroke(); };
  shown = [];
  drawFx(w);
  if (aim && hoverCell >= 0) mark(hoverCell, Sim.POWERS[aim].range || 1, '#fff');  // 원은 실제 효과 범위와 같은 크기
  mx.setTransform(1, 0, 0, 1, 0, 0);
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
// 생성한 나무·바위·봉우리 그림 (tools/gen_map_art.py). 칸마다 작게 여러 개를 겹쳐 놓는다.
const TREE_IMG = {}, ICON_IMG = {};
for (const n of ['conifer', 'broad', 'bush']) { const im = new Image(); im.onload = () => { TREE_IMG[n] = im; propsAt = -1e9; dirty = true; }; im.src = 'assets/map/trees/' + n + '.png?v=art2'; }
for (const n of ['rock', 'peak']) { const im = new Image(); im.onload = () => { ICON_IMG[n] = im; propsAt = -1e9; dirty = true; }; im.src = 'assets/map/trees/' + n + '.png?v=icon1'; }
function propsLayer(w, h) {
  const now = performance.now();
  if (propsCv && propsCv.width === w && propsCv.height === h && now - propsAt < 500) return propsCv;
  propsAt = now;
  if (!propsCv || propsCv.width !== w || propsCv.height !== h) { propsCv = document.createElement('canvas'); propsCv.width = w; propsCv.height = h; }
  const g = propsCv.getContext('2d'); g.clearRect(0, 0, w, h); const cw = w / W;
  const ks = vz < 1.5 ? .8 : 1;  // 멀리서 볼 때는 산과 바위를 조금 작게 그려 덜 복잡하게 한다
  const items = [];  // 그릴 그림을 모아 아래쪽(y가 큰 것)부터 그려 겹침이 자연스럽게 한다
  const add = (im, x, y, sz) => { if (im) items.push({ im, x, y, sz }); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, e = sim.elev[i];
    if (e <= 0) continue;
    const kind = Terrain.biome(e, sim.temp[i], sim.moist[i]), veg = sim.veg[i], tc = sim.temp[i], wet = sim.moist[i];
    const r = (k, s) => hash(x * 7 + k, y * 13 + s);  // 칸마다 같은 자리에 같은 모양이 나오도록
    if (kind === 'mountain' || kind === 'highland' || kind === 'snowpeak') {
      const n = kind === 'mountain' ? 2 : 3;
      for (let k = 0; k < n; k++) add(ICON_IMG.peak, (x + .15 + r(k, 1) * .7) * cw, (y + .3 + r(k, 2) * .55) * cw, cw * (.7 + r(k, 3) * .35) * ks);
      if (r(9, 4) < .8) for (let k = 0; k < 2; k++) add(ICON_IMG.rock, (x + .1 + r(k + 20, 5) * .8) * cw, (y + .35 + r(k + 20, 6) * .55) * cw, cw * (.32 + r(k, 7) * .18) * ks);
      continue;
    }
    if (kind === 'ice') continue;
    if (kind === 'desert' && r(3, 8) < .35) add(ICON_IMG.rock, (x + .3 + r(4, 9) * .4) * cw, (y + .4 + r(5, 9) * .4) * cw, cw * (.3 + r(6, 9) * .12) * ks);
    // 식생: 칸마다 0~4그루, 크기와 자리가 달라 겹쳐 보인다
    const n = Math.floor(veg * (vz < 1.5 ? 2.6 : 4.4));  // 멀리서 보면 나무를 줄여 덜 복잡하게 보인다
    for (let k = 0; k < n; k++) {
      const pick = tc < 6 ? 'conifer' : (kind === 'tropical' || wet > .5) ? 'broad' : 'bush';
      add(TREE_IMG[pick], (x + .12 + r(k + 30, 10) * .76) * cw, (y + .2 + r(k + 30, 11) * .7) * cw, cw * (.5 + r(k + 30, 12) * .3) * (pick === 'bush' ? .8 : 1));
    }
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    const hh = it.sz, ww = hh * it.im.width / it.im.height;
    g.drawImage(it.im, it.x - ww / 2, it.y - hh * .85, ww, hh);  // 그림의 아래쪽이 칸의 바닥에 닿는다
  }
  return propsCv;
}
// 떠다니는 구름 그림자
function drawClouds(w, h) {
  const t = sim.t * .0009; mx.save();
  for (let k = 0; k < 4; k++) {
    const u = ((t * (1 + k * .3) + k * .27) % 1.4) - .2, x = u * w, y = h * (.2 + ((k * .37) % .6)), r = w * (.13 + .03 * (k % 2));
    const gr = mx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(8,14,20,.22)'); gr.addColorStop(1, 'rgba(8,14,20,0)');
    mx.fillStyle = gr; mx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  mx.restore();
}
// 이펙트: 충돌은 충격파와 먼지, 화산은 연기
const fx = [];
const FX_LIFE = { impact: 2.6, volcano: 5.2, era: 3.2, war: 1.6, rain: 5, snow: 6, storm: 4.5, typhoon: 6, heat: 5, cold: 5 };
function addFx(cell, kind, label) {
  const x = cell % W + .5, y = (cell / W | 0) + .5, now = performance.now();
  // 시대 글자는 가까이 있는 것이 이미 떠 있으면 겹치지 않게 건너뛴다 (한 번에 여러 나라가 올라서면 글자가 포개진다)
  if (kind === 'era' && fx.some(f => f.kind === 'era' && now - f.born < FX_LIFE.era * 1000 && Math.hypot(f.x - x, f.y - y) < 9)) return;
  fx.push({ x, y, kind, label, born: now }); if (fx.length > 24) fx.shift();
}
function pickLand() { for (let k = 0; k < 300; k++) { const i = Math.floor(Math.random() * N); if (sim.elev[i] > 0) return i; } return 0; }
function drawCivFx(f, p, X, Y, cw) {
  const R = cw * 6, r = k => hash01(k + f.x * 17 + f.y * 31);
  if (f.kind === 'rain' || f.kind === 'storm') {
    mx.strokeStyle = 'rgba(170,215,255,.8)'; mx.lineWidth = 1.3; mx.globalAlpha = (1 - p * .6) * .9; mx.beginPath();
    for (let j = 0; j < 50; j++) { const x = X + (r(j) * 2 - 1) * R, y = Y - R + ((r(j + 99) + p * 3.3) % 1) * 2 * R; mx.moveTo(x, y); mx.lineTo(x - cw * .3, y + cw * .9); }
    mx.stroke();
    if (f.kind === 'storm' && Math.floor(p * 14) % 3 === 0) {  // 번개
      mx.globalAlpha = 1; mx.strokeStyle = '#fff3a0'; mx.lineWidth = 2.2; mx.beginPath();
      mx.moveTo(X + cw * .6, Y - R * 1.3);
      for (let s = 1; s <= 5; s++) { const t = s / 5; mx.lineTo(X + (1 - t) * cw * .6 + (r(s) - .5) * cw * 1.8, Y - R * 1.3 + t * R * 1.3); }
      mx.stroke();
    }
  } else if (f.kind === 'snow') {
    mx.fillStyle = '#ffffff'; mx.globalAlpha = (1 - p * .5) * .95;
    for (let j = 0; j < 46; j++) { const x = X + (r(j) * 2 - 1) * R + Math.sin(p * 6 + j) * cw * .4, y = Y - R + ((r(j + 50) + p * 1.6) % 1) * 2 * R; mx.beginPath(); mx.arc(x, y, cw * .22 + .6, 0, 7); mx.fill(); }
  } else if (f.kind === 'typhoon') {
    mx.fillStyle = 'rgba(236,246,250,.92)'; mx.globalAlpha = (1 - p * .5) * .8;
    for (let a = 0; a < 3; a++) for (let j = 0; j < 26; j++) { const t = j / 26, ang = t * 9 + a * 2.09 + p * 14, rad = cw * (1 + t * 9); mx.beginPath(); mx.arc(X + Math.cos(ang) * rad, Y + Math.sin(ang) * rad * .7, cw * (.25 + t * .3), 0, 7); mx.fill(); }
  } else if (f.kind === 'heat' || f.kind === 'cold') {  // 국지 기온: 색이 번지는 원
    const col = f.kind === 'heat' ? '255,120,60' : '90,170,255', g = mx.createRadialGradient(X, Y, 0, X, Y, R * 1.5);
    g.addColorStop(0, `rgba(${col},.5)`); g.addColorStop(1, `rgba(${col},0)`);
    mx.globalAlpha = (1 - p * .5) * (.8 + .2 * Math.sin(p * 20)); mx.fillStyle = g; mx.beginPath(); mx.arc(X, Y, R * 1.5, 0, 7); mx.fill();
  } else if (f.kind === 'era') {  // 시대 전환: 금빛 고리가 퍼지고 시대 이름이 떠오른다
    const q = Math.min(1, p * 3);
    mx.globalAlpha = (1 - p) * .9; mx.strokeStyle = '#ffd86b'; mx.lineWidth = 2 + 2 * (1 - p);
    mx.beginPath(); mx.arc(X, Y, cw * (2 + 9 * q), 0, 7); mx.stroke();
    mx.globalAlpha = Math.min(1, (1 - p) * 1.6); mx.font = `bold ${cw * 1.5}px "Malgun Gothic", sans-serif`; mx.textAlign = 'center';
    mx.lineJoin = 'round'; mx.strokeStyle = 'rgba(8,12,14,.85)'; mx.lineWidth = cw * .35; const ty = Y - cw * (1.8 + 1.2 * p);  // 글자는 폭발 지점 근처에서 조금만 떠오른다
    if (vz >= 2) { mx.strokeText(f.label || '', X, ty); mx.fillStyle = '#fff1c2'; mx.fillText(f.label || '', X, ty); }  // 시대 글자는 확대했을 때만 쓴다. 기본 배율에서는 고리만 보인다.
    mx.textAlign = 'left';  // 다른 효과가 기본 정렬을 쓰도록 되돌린다
  } else if (f.kind === 'war') {  // 전투 불꽃
    mx.fillStyle = '#ff6b5a'; mx.globalAlpha = 1 - p;
    for (let j = 0; j < 12; j++) { const a = j * .52, rad = cw * (1 + p * 5); mx.beginPath(); mx.arc(X + Math.cos(a) * rad, Y + Math.sin(a) * rad, cw * .35, 0, 7); mx.fill(); }
  }
}
// 부드러운 연기 덩이: 가운데가 진하고 가장자리로 갈수록 투명해진다
function puff(x, y, r, rgb, a) {
  const g = mx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(.5, `rgba(${rgb},${a * .6})`); g.addColorStop(1, `rgba(${rgb},0)`);
  mx.fillStyle = g; mx.beginPath(); mx.arc(x, y, r, 0, 7); mx.fill();
}
// 운석 충돌: 하늘에서 떨어지는 불덩이 꼬리 -> 충돌 섬광 -> 충격파 고리 -> 튀는 파편 -> 먼지 기둥
function drawImpact(f, age, life, X, Y, cw) {
  const FALL = .55, r = k => hash01(k + f.x * 17 + f.y * 31), fade = age > life * .7 ? Math.max(0, 1 - (age - life * .7) / (life * .3)) : 1;
  mx.lineCap = 'round';
  if (age < FALL) {  // 낙하: 대각선으로 떨어지는 불덩이와 꼬리
    const q = age / FALL, hx = X - cw * 9 * (1 - q), hy = Y - cw * 16 * (1 - q);
    mx.globalAlpha = .95;
    const g = mx.createLinearGradient(hx - cw * 7, hy - cw * 12, hx, hy);
    g.addColorStop(0, 'rgba(255,120,40,0)'); g.addColorStop(1, 'rgba(255,236,190,.95)');
    mx.strokeStyle = g; mx.lineWidth = cw * 1.5; mx.beginPath(); mx.moveTo(hx - cw * 7, hy - cw * 12); mx.lineTo(hx, hy); mx.stroke();
    for (let j = 0; j < 8; j++) {  // 불티
      const s = (j + 1) / 9, sx = hx - cw * 7 * s + (r(j) - .5) * cw * 2, sy = hy - cw * 12 * s + (r(j + 9) - .5) * cw;
      mx.globalAlpha = (1 - s) * .9; mx.fillStyle = j % 2 ? '#ffb347' : '#ff7a2e';
      mx.beginPath(); mx.arc(sx, sy, cw * (.35 + .3 * (1 - s)), 0, 7); mx.fill();
    }
    mx.globalAlpha = 1; mx.fillStyle = '#fff8e6'; mx.beginPath(); mx.arc(hx, hy, cw * 1.2, 0, 7); mx.fill();
    return;
  }
  const ip = Math.min(1, (age - FALL) / (life - FALL)), T = age - FALL;
  mx.globalAlpha = fade;
  // 충돌 섬광
  const flash = Math.max(0, 1 - T / .3);
  if (flash > 0) {
    mx.globalAlpha = flash * fade;
    const g = mx.createRadialGradient(X, Y, 0, X, Y, cw * 11);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#ffe7a8'); g.addColorStop(1, 'rgba(255,150,60,0)');
    mx.fillStyle = g; mx.beginPath(); mx.arc(X, Y, cw * 11, 0, 7); mx.fill();
  }
  // 충격파 고리 (두 겹, 타원으로 눌려 지표면에 퍼진다)
  for (let k = 0; k < 2; k++) {
    const kp = Math.min(1, Math.max(0, (T - k * .12) / (life - FALL)));
    if (kp <= 0) continue;
    mx.globalAlpha = (1 - kp) * .9 * fade;
    mx.strokeStyle = k ? '#ffd27a' : '#fff3d0'; mx.lineWidth = 1.5 + 2.5 * (1 - kp);
    mx.beginPath(); mx.ellipse(X, Y, cw * (1 + 8 * kp), cw * (1 + 8 * kp) * .55, 0, 0, 7); mx.stroke();
  }
  // 튀는 파편: 포물선을 그리며 튀어 올랐다가 떨어진다
  for (let j = 0; j < 24; j++) {
    const tt = Math.min(T, 1.3), vx = (r(j) * 2 - 1) * cw * 7, vy = -(r(j + 40) * .7 + .5) * cw * 11, gr = cw * 30;
    const x = X + vx * tt, y = Y + vy * tt + .5 * gr * tt * tt;
    if (y > Y + cw * .4) continue;
    mx.globalAlpha = Math.max(0, 1 - T / 1.3) * fade;
    mx.fillStyle = j % 3 === 0 ? '#ffb347' : j % 3 === 1 ? '#7a6654' : '#d9c8a4';
    mx.beginPath(); mx.arc(x, y, cw * (.45 + r(j + 7) * .5), 0, 7); mx.fill();
  }
  // 먼지 기둥: 천천히 부풀며 떠오르고 흩어진다
  for (let j = 0; j < 16; j++) {
    const a = j / 16 * 6.283 + r(j + 60) * .6, rr = cw * (1.5 + 4 * ip) * (.6 + r(j + 70) * .6);
    mx.globalAlpha = (1 - ip * .8) * .8 * fade;
    puff(X + Math.cos(a) * rr * .9, Y - cw * (2 + 9 * ip) + Math.sin(a) * rr * .35, cw * (1.4 + 2.6 * ip), j % 2 ? '222,206,172' : '190,172,142', 1);
  }
  mx.globalAlpha = 1;
}
// 화산 분출: 맥동하는 용암 빛, 포물선으로 솟는 용암탄, 위로 부풀며 흩어지는 연기 기둥, 떨어지는 화산재
function drawVolcano(f, age, life, X, Y, cw) {
  const p = age / life, r = k => hash01(k + f.x * 17 + f.y * 31), fade = p > .7 ? Math.max(0, 1 - (p - .7) / .3) : 1;
  mx.lineCap = 'round';
  // 분화구 빛
  const pulse = .75 + .25 * Math.sin(age * 6);
  const g = mx.createRadialGradient(X, Y, 0, X, Y, cw * 5);
  g.addColorStop(0, 'rgba(255,170,70,.8)'); g.addColorStop(.5, 'rgba(255,100,40,.25)'); g.addColorStop(1, 'rgba(255,80,30,0)');
  mx.globalAlpha = Math.min(1, age * 2) * pulse * fade; mx.fillStyle = g; mx.beginPath(); mx.arc(X, Y, cw * 5, 0, 7); mx.fill();
  // 연기 기둥: 위로 부풀며 흩어진다
  for (let j = 0; j < 14; j++) {
    const q = (age * .24 + j / 14) % 1, rad = cw * (.8 + q * 2.4);
    mx.globalAlpha = (1 - q) * .75 * fade * Math.min(1, age);
    puff(X + Math.sin(j * 2.1 + age * .8) * cw * (1 + q * 1.6), Y - q * cw * 9 - cw * 1.5, rad * 1.6, q < .3 ? '138,106,88' : '74,68,66', 1);
  }
  // 용암탄: 포물선으로 솟았다 떨어진다 (주기마다 다시 나온다)
  for (let j = 0; j < 12; j++) {
    const period = 1.1 + r(j) * .7, q = ((age + r(j + 3) * period) % period) / period;
    const vx = (r(j + 11) * 2 - 1) * cw * 3, h = cw * (2.5 + r(j + 21) * 3);
    const x = X + vx * q, y = Y - 4 * h * q * (1 - q);
    mx.globalAlpha = (1 - q * .25) * fade * Math.min(1, age * 2);
    mx.fillStyle = q < .85 ? '#ffb24a' : '#ff6a2a';
    mx.beginPath(); mx.arc(x, y, cw * (.4 + r(j + 31) * .35), 0, 7); mx.fill();
    mx.globalAlpha *= .5; mx.fillStyle = '#ff8a3a'; mx.beginPath(); mx.arc(x - vx * .05, y + cw * .8, cw * .35, 0, 7); mx.fill();
  }
  // 화산재: 천천히 떨어지는 어두운 점
  mx.fillStyle = '#3a3230';
  for (let j = 0; j < 12; j++) {
    const q = (age * .3 + r(j + 50)) % 1, x = X + (r(j + 60) * 2 - 1) * cw * 9, y = Y - cw * 7 * (1 - q) + cw * 1.5;
    mx.globalAlpha = (q < .8 ? .8 : .8 * (1 - (q - .8) / .2)) * fade; puff(x, y, cw * .7, '58,50,48', 1);
  }
  mx.globalAlpha = 1;
}
function drawFx(w) {
  const cw = w / W, now = performance.now();
  for (let k = fx.length - 1; k >= 0; k--) {
    const f = fx[k], age = (now - f.born) / 1000, life = FX_LIFE[f.kind] || 3;
    if (age > life) { fx.splice(k, 1); continue; }
    const p = age / life, X = f.x * cw, Y = f.y * cw;
    mx.save();
    if (f.kind === 'impact') drawImpact(f, age, life, X, Y, cw);
    else if (f.kind === 'volcano') drawVolcano(f, age, life, X, Y, cw);
    else drawCivFx(f, p, X, Y, cw);

    mx.restore();
  }
}
function free(i) { const y = i / W | 0; if (y < 2 || y > H - 3) return false; for (const q of shown) if (cellDist(q.cell, i) < 4.6) return false; return true; }
/* ---------- 지도 확대·이동 ---------- */
const VMAX = 12;
let vz = 1, vox = 0, voy = 0, dragging = null, suppressClick = false;
function clampView() {
  const w = map.width, h = map.height;
  vz = Math.min(VMAX, Math.max(1, vz));
  vox = Math.min(0, Math.max(w - w * vz, vox)); voy = Math.min(0, Math.max(h - h * vz, voy));
  if (vz === 1) { vox = 0; voy = 0; }
}
function zoomAt(px, py, f) {
  const wx = (px - vox) / vz, wy = (py - voy) / vz;
  vz = Math.min(VMAX, Math.max(1, vz * f)); vox = px - wx * vz; voy = py - wy * vz;
  clampView(); dirty = true; updateScale(); map.classList.toggle('pan', vz > 1);
}
function zoomCenter(f) { zoomAt(map.width / 2, map.height / 2, f); }
$('zin').onclick = () => zoomCenter(1.5);
$('zout').onclick = () => zoomCenter(1 / 1.5);
$('zreset').onclick = () => { vz = 1; vox = 0; voy = 0; dirty = true; updateScale(); map.classList.remove('pan'); };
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
  if (vz <= 1 || ev.button !== 0) return;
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
  const wx = (px - vox) / vz, wy = (py - voy) / vz, cw = map.width / W;
  const x = Math.floor(wx / cw), y = Math.floor(wy / cw);
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
}
map.addEventListener('pointermove', ev => {
  const c = hoverCell = cellAt(ev); if (c < 0) return; const tip = $('tip'), r = map.getBoundingClientRect(), e = sim.elev[c];
  const own = sim.civ && sim.civ.owner[c] ? sim.civ.list.find(q => q.id === sim.civ.owner[c] && q.alive) : null;  // 나라 땅 위에서는 나라 이름, 인구, 시대, 민심을 함께 보여 준다
  const road = !aim ? routeAt(c) : null;  // 교역로 위에서는 두 나라 이름을 보여 준다 (길은 나라 땅 위로도 지나간다)
  const land = `${e < 0 ? (e < -.5 ? '깊은 바다' : '얕은 바다') : sim.moist[c] < .3 ? '메마른 땅' : '습한 땅'}, ${sim.temp[c].toFixed(0)}°C`;
  tip.textContent = aim ? `${Sim.POWERS[aim].name}: 클릭해서 위치 선택 (Esc 취소)${aimNations(c, Sim.POWERS[aim].range || 1)}\n비용 ${Sim.POWERS[aim].cost} · 개입력 ${Math.floor(sim.energy)}${sim.energy < Sim.POWERS[aim].cost ? ' (부족)' : ''}`
    : road ? `${land}\n교역로: ${road.a.name} ↔ ${road.b.name}`
    : own ? `${land}\n${own.name} · 인구 ${Math.round(own.pop)}명\n${Civs.ERAS[own.tech]} 시대 · 민심 ${Math.round(own.stab)}점`
    : land;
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
  if (cap) { nationSel = cap.id; tab = 'civ'; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === 'civ'); $('pane').scrollTop = 0; renderPane(); return; }
});

/* ---------- 조작 ---------- */
function setSpeed(v) { speed = v; if (v) lastSpeed = v; slowUntil = 0; yearMode = YEAR_SPEEDS.includes(v); renderControls(); }
let yearMode = false;
$('speed').innerHTML = SPEEDS.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
$('speed').onclick = e => { const v = e.target.dataset.v; if (v !== undefined) setSpeed(+v); };
$('powers').innerHTML = `<div class="energy"><small id="en"></small><div><i id="enbar"></i></div></div>` + Object.entries(Sim.POWERS).map(([k, p]) => `<button data-p="${k}" title="${esc(p.desc)}">${p.name} <small>${p.cost}</small></button>`).join('');
$('powers').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const k = b.dataset.p; if (Sim.POWERS[k].target) aim = aim === k ? null : k; else { sim.intervene(k); pumpLog(); } dirty = true; renderControls(); };
function renderControls() {
  for (const b of $('speed').children) b.classList.toggle('on', +b.dataset.v === speed);
  const C = sim.civ, alive = C ? (C.heroes || []).filter(h => h.alive && C.list.some(c => c.id === h.nation && c.alive)) : [];
  const noHero = !alive.length, noPair = !alive.some(a => alive.some(b => b.nation !== a.nation && a.rival == null && b.rival == null));
  const why = { patron: noHero ? '살아 있는 영웅이 없습니다' : '', rivalry: noHero ? '살아 있는 영웅이 없습니다' : noPair ? '서로 다른 나라에 맞설 영웅이 없습니다' : '' };
  for (const b of $('powers').querySelectorAll('[data-p]')) { const p = Sim.POWERS[b.dataset.p]; b.style.display = (p.civ && !sim.civ) || (p.evo && sim.civ) ? 'none' : ''; const blocked = why[b.dataset.p] || ''; b.disabled = sim.energy < p.cost || sim.over || !!blocked; b.title = blocked; b.classList.toggle('on', aim === b.dataset.p); }
  $('en').textContent = `개입력 ${Math.floor(sim.energy)} / 100`; $('enbar').style.width = sim.energy + '%'; map.classList.toggle('aim', !!aim);
}
function setView(v) {
  view = v; for (const b of $('views').children) b.classList.toggle('on', b.dataset.v === v);
  document.querySelector('.mapwrap').hidden = v === 'text';  // 글만 보기는 지도를 가리고 기록만 본다
  dirty = true;
}
$('views').onclick = e => { const v = e.target.dataset.v; if (v) setView(v); };
function setLayer(l) {
  layer = l; dirty = true;
  $('legend').innerHTML = '';
}
$('again').onclick = () => start(sim.seed); $('fresh').onclick = () => start(newSeed());
$('seed').onchange = () => start(parseInt($('seed').value, 10) || newSeed());
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || $('end').open) return;
  if (e.key === 'Escape') { aim = null; dirty = true; renderControls(); }
  if (e.code === 'Space') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); setSpeed(speed ? 0 : lastSpeed); }
  if (e.key >= '1' && e.key <= String(SPEEDS.length)) setSpeed(SPEEDS[e.key - 1][0]);
});

/* ---------- 연대기 ---------- */
let toastTimer;
function pumpLog() {
  let top = null; for (; seenLog < sim.log.length; seenLog++) { const e = sim.log[seenLog]; if (e.type === 'impact' || e.type === 'volcano') addFx(e.cell >= 0 ? e.cell : pickLand(), e.type); else if (e.fx) addFx(e.cell >= 0 ? e.cell : pickLand(), e.fx); else if (e.type === 'civ' && e.cell >= 0 && /시대에 들어섰/.test(e.title)) addFx(e.cell, 'era', (e.title.match(/([가-힣]+ 시대)/) || [, ''])[1]); if (e.level >= 2 && (!top || e.level >= top.level)) top = e; }
  if (!top) return; if (tab === 'log') paneAt = 0;
  $('toast').innerHTML = `<b>${esc(top.title)}</b>${esc(top.text)}`; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), top.level > 2 ? 4500 : 2600);
  if ($('auto').checked && top.level >= 4) slowUntil = performance.now() + 3500;
}
let logOracle = false;  // 연대기 탭에서 신탁 기록만 보기
function renderPane() {
  const p = $('pane'), top = p.scrollTop;
  if (tab === 'log') {
    const LG = logOracle ? sim.log.filter(e => e.title && e.title.includes('신탁')) : sim.log;
    p.innerHTML = `<button class="card-btn" data-oracle="1">${logOracle ? '전체 기록 보기' : '신탁 기록만 보기'}</button>` + (LG.length ? LG.slice(-250).reverse().map(e => `<button class="ev l${e.level} ${e.type}"><time>${e.year != null ? yearLabel(e.year) : age(e.t)}</time><div><b>${esc(e.title)}</b>${e.level > 1 || e.type === 'death' ? `<p>${esc(e.text)}</p>` : ''}</div></button>`).join('') : '<p class="empty">아직 신탁 기록이 없습니다.</p>');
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
      return `<div class="hero ${h.alive ? 'alive' : 'gone'}${h.id === heroSel ? ' on' : ''}" data-hid="${h.id}"><div class="hd"><b>${esc(h.name)}</b> <span class="role">${h.founder ? '건국 영웅 · ' : ''}${esc(h.role || '')}</span></div>` +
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
  g.fillStyle = '#6f8590'; g.font = '14px "Malgun Gothic", sans-serif'; g.fillText('다른 지구 · 문명 기록 카드', 48, H2 - 34);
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
  p.innerHTML = `<p class="civsum">${yearLabel(c.year)} · 살아 있는 나라 ${alive}개 · 가장 앞선 시대 ${Civs.ERAS[top]} · Shift+클릭으로 두 나라 비교</p>` + cmpBlock + (L.length ? L.map(n => `<button class="nat${n.id === nationSel ? ' on' : ''}${n.alive ? '' : ' dead'}" data-nid="${n.id}"><i style="background:hsl(${n.hue | 0},70%,55%)"></i><div><b>${esc(n.name)}</b><small>${n.alive ? `${Civs.ERAS[n.tech]} 시대${n.tech < 6 ? ` · 다음 시대까지 ${Math.min(99, Math.floor(n.research / window.CivTHRESH[n.tech] * 100))}%` : ''} · 인구 ${Math.round(n.pop).toLocaleString()} · 안정 ${Math.round(n.stab)} · 전쟁 ${n.wars}회` : `${yearLabel(n.born)}에 건국, ${n.died != null ? yearLabel(n.died) + "에 " : ""}멸망`}</small></div></button>`).join('') : '<p class="empty">아직 나라가 없습니다.</p>');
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
  if (e.target.closest('[data-oracle]')) { logOracle = !logOracle; $('pane').scrollTop = 0; renderPane(); return; }
  const dp = e.target.closest('[data-dip]'); if (dp) { sim.civ.oracle(dp.dataset.dip, +dp.dataset.a, +dp.dataset.b); pumpLog(); renderPane(); return; }
  if (e.target.closest('[data-cmpoff]')) { compareId = null; renderPane(); return; }
  const nb = e.target.closest('[data-nid]'); if (nb) { const id = +nb.dataset.nid; if (e.shiftKey && nationSel !== id) compareId = id; else { nationSel = id; if (compareId === id) compareId = null; } renderPane(); return; }
};
$('tabs').onclick = e => { const t = e.target.dataset.t; if (!t) return; tab = t; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === t); $('pane').scrollTop = 0; renderPane(); };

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
  const R = (sim.civ && sim.civ.routes) || [];
  if (!R.length) return '';
  const name = id => { const c = sim.civ.list.find(x => x.id === id); return c ? esc(c.name) : '?'; };
  const nations = new Set(R.flatMap(r => [r.a, r.b])).size;  // 교역 효과: 길이 살아 있는 동안 양쪽 나라가 10년마다 얻는 것
  return `<div class="ach-head">교역로 ${R.length}개 · 교역 중인 나라 ${nations}곳</div><p style="font-size:12px;opacity:.75;margin:4px 0 8px">길이 살아 있는 동안 양쪽 나라가 10년마다 연구 +0.8, 식량 +0.5를 얻습니다.</p><div class="ach">${R.map(r => `<div><b>${name(r.a)} ↔ ${name(r.b)}</b><small>${yearLabel(r.year)}부터 열림 · 연구 +0.8 · 식량 +0.5 / 10년</small></div>`).join('')}</div>`;
}
// 외교: 살아 있는 나라 쌍마다 지금의 관계(교역 중, 국경 맞댐)와 지난 전쟁 횟수를 보여 준다. 관계가 없는 쌍은 숨긴다.
function diplomacyHtml() {
  const c = sim.civ; if (!c) return '';
  const L = c.list.filter(x => x.alive), P = c.pairs || {}, R = c.routes || [], rows = [];
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const A = L[a], B = L[b], pr = P[[A.id, B.id].sort().join('-')], wars = pr ? pr.wars : 0;
    const trade = R.some(r => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));
    const touch = c.border(A, B.id).length > 0;
    // 신탁 단추: 교역은 관계가 없는 쌍에, 화해는 국경이 맞닿거나 전쟁 이력이 있는 쌍에 쓸 수 있다
    const canTrade = !trade && !touch && R.filter(r => r.a === A.id || r.b === A.id).length < 2 && R.filter(r => r.a === B.id || r.b === B.id).length < 2;
    const canTruce = (touch || wars > 0) && !c.truced(A, B);
    const btn = (kind, ok) => ok ? `<button class="dip" data-dip="${kind}" data-a="${A.id}" data-b="${B.id}"${sim.energy < Civs.DIPLO[kind].cost ? ' disabled title="개입력이 부족합니다"' : ''}>${Civs.DIPLO[kind].name} <small>${Civs.DIPLO[kind].cost}</small></button>` : '';
    const [state, col] = trade ? ['교역 중', '#ffd86b'] : touch ? ['국경 맞댐 · 긴장', '#ff9a7a'] : ['교류 없음', '#9aa6a8'];
    const last = pr && pr.year != null ? ` · 마지막 전쟁 ${yearLabel(pr.year)}` : '';
    rows.push(`<div><b>${esc(A.name)} ↔ ${esc(B.name)}</b><small><span style="color:${col}">${state}</span> · 전쟁 ${wars}회${last}</small><div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">${btn('trade', canTrade)}${btn('truce', canTruce)}</div></div>`);
  }
  if (!rows.length) return '';
  const os = c.ostat || { ok: 0, no: 0, peace: 0 }, tot = os.ok + os.no;
  const oracleLine = tot ? `<p style="font-size:12px;margin:4px 0 8px">신탁 ${tot}번: 따름 ${os.ok}번 (화해 ${os.peace}번), 무시 ${os.no}번 · 따를 확률 ${Math.round(os.ok / tot * 100)}%</p>` : '';
  return `<div class="ach-head">외교 ${rows.length}쌍</div>${oracleLine}<p style="font-size:12px;opacity:.75;margin:4px 0 8px">신탁으로 나라 관계에 손을 씁니다. 나라는 민심이 높을수록 신탁을 더 잘 따릅니다(약 50~80%). 국경이 맞닿은 나라끼리 전쟁이 일어나고, 교역로가 있으면 국경이 맞닿을 수 없습니다.</p><div class="ach">${rows.join('')}</div>`;
}
// 세계 불가사의 목록: 완성된 것은 누가 세웠는지와 연도를, 아직이면 필요한 조건을 보여 준다
function wonderHtml() {
  const wb = (sim.civ && sim.civ.wonderBuilt) || {}, built = Civs.WONDERS.filter(w => wb[w.k]).length;
  const rows = Civs.WONDERS.map(w => { const b = wb[w.k]; return `<div class="${b ? '' : 'off'}"><b>${b ? '✓ ' : ''}${w.name}</b><small>${b ? esc(b.name) + ' · ' + yearLabel(b.year) : Civs.ERAS[w.tech] + ' 시대 · 인구 ' + w.pop + '명 이상'}</small></div>`; }).join('');
  return `<div class="ach-head">세계 불가사의 ${built} / ${Civs.WONDERS.length}</div><div class="ach">${rows}</div>`;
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
  const c = sim.civ, top = c ? Math.max(0, ...c.list.map(x => x.tech)) : 0; const best = c && c.list.length ? c.list.slice().sort((a, b) => b.peak - a.peak)[0] : null, future = sim.log.filter(e => e.title && e.title.startsWith('[이후]')).length; const civLine = c ? `<p>${yearLabel(c.year)}까지 ${c.list.length}개 문명이 태어났고, 가장 높은 시대는 ${Civs.ERAS[top]}입니다.</p>` + (best ? `<p>가장 번성한 나라는 ${esc(best.name)}(최대 인구 ${Math.round(best.peak).toLocaleString()}명)입니다.</p>` : '') + (future ? `<p>서기 2000년 이후에도 ${future}개의 사건이 이어졌습니다.</p>` : '') : ''; d.innerHTML = `<h2>${esc(sim.log[sim.log.length - 1].title)}</h2><p>${esc(sim.sapient.name)}의 후손이 문명을 이뤘습니다.</p>${civLine}${c ? timeline(c) : ''}${c ? futureHtml() + heroHtml() + wonderHtml() + achHtml() : ''}<div class="btns"><button class="go" data-a="new">새 지구 시작</button><button data-a="on">기록 둘러보기</button></div>`;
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
    $('age').textContent = yearLabel(sim.civ.year); $('era').textContent = `문명 ${L.length}개 · ${Civs.ERAS[top]} 시대`;
    const v = [['인구', pop.toLocaleString()], ['나라', L.length], ['최고 시대', Civs.ERAS[top]], ['개입력', Math.floor(sim.energy)]];
    $('stats').innerHTML = v.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); return;
  }
}
let animAt = 0;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  if (speed && !sim.over && !$('end').open) {
    const slow = now < slowUntil, v = slow ? Math.min(speed, 4) : speed; acc = Math.min(acc + v * dt, slow ? 2 : 400); const t0 = performance.now();
    while (acc >= 1 && performance.now() - t0 < 26) {
      if (yearMode && sim.civ) sim.civ.stepYear(); else sim.step();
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
$('credits').onclick = () => $('credits-dlg').showModal(); $('credits-close').onclick = () => $('credits-dlg').close();
start(newSeed()); requestAnimationFrame(frame);
// 디버깅용: 긴 시뮬레이션을 한 번에 돌리면 탭이 멈추므로, 시간 예산(ms) 안에서만 나눠 돌린다. 끝나면 { steps, done }을 돌려준다.
function runFor(ms, until) {
  const t0 = performance.now(); let steps = 0;
  while (!sim.over && performance.now() - t0 < ms && !(until && until(sim))) { sim.step(); steps++; }
  return { steps, done: !!(until && until(sim)) || sim.over, year: sim.civ ? sim.civ.year : null };
}
window.__game = { get sim() { return sim; }, setSpeed, drawMap, drawCharts, renderPane, runFor };  // 디버깅용
})();
