(function () {
'use strict';
const { Sim, W, H, N, START, END, SLOT, SLOT_NAMES, fmtYears, cellDist, josa } = window.EvoSim;
const $ = id => document.getElementById(id);
// 외부 그림 자산을 쓰지 않는다. 모든 그림은 코드로 그리고, 자산 요청은 '그림 없음'을 돌려준다.
const Assets = { load() {}, onload: null, terrainImg: () => null, sceneFrames: () => null, speciesFrames: () => null, creatureFor: () => null };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 속도 단계 (숫자는 초당 진행하는 햇수). 기본은 1년씩.
const SPEEDS = [[0, '멈춤'], [1, '1년씩'], [5, '5년씩'], [10, '10년씩']];  // 값은 초당 흐르는 햇수
const YEAR_SPEEDS = [1, 5, 10];  // 연도 속도: 문명 단계에서 초당 1·5·10년씩 흐른다 (사건은 10년마다 계산된다)
let sim, speed = 1, lastSpeed = 1, layer = 'land', tab = 'log', selected = 0, aim = null, slowUntil = 0, acc = 0, last = 0, seenLog = 0, dirty = true, paneAt = 0, ended = '', hoverCell = -1, treeHits = [];
let byId = new Map(), byIdN = 0;
const sp = id => { for (; byIdN < sim.all.length; byIdN++) byId.set(sim.all[byIdN].id, sim.all[byIdN]); return byId.get(id); };

const age = t => { const e = t / 100; return e.toFixed(1) + '억'; };
// 문명 단계는 기원전·서기 연도로 표시한다
const yearLabel = y => y < 0 ? `기원전 ${-y}년` : `서기 ${y}년`;
// 문명 단계 지도: 영토, 국경선, 집과 수도, 이름표
function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function drawHouse(x, y, s, hue, tier) {
  mx.fillStyle = 'rgba(12,16,18,.3)'; mx.fillRect(x - s * .5, y + s * .4, s, s * .14);
  mx.fillStyle = tier >= 4 ? '#e9ddd0' : '#fff1dc'; mx.fillRect(x - s * .42, y - s * .05, s * .84, s * .5);
  mx.strokeStyle = 'rgba(255,255,255,.85)'; mx.lineWidth = Math.max(1, s * .04); mx.strokeRect(x - s * .42, y - s * .05, s * .84, s * .5);
  mx.fillStyle = `hsl(${hue | 0}, 58%, ${tier >= 3 ? 66 : 74}%)`; mx.beginPath(); mx.moveTo(x - s * .56, y), mx.lineTo(x, y - s * .6); mx.lineTo(x + s * .56, y); mx.closePath(); mx.fill();
  mx.fillStyle = '#d9b59c'; mx.fillRect(x - s * .1, y + s * .17, s * .2, s * .27);
}
// 나라가 많을수록 깃발과 집을 작게 그린다 (여덟 나라까지는 그대로)
function capScale(L) { return L > 8 ? Math.max(.6, 8 / L) : 1; }
let curScale = 1;
// 시대별 수도 건물 (파스텔 톤). 0 석기: 움막, 1 농경: 헛간, 2 청동기: 돌집, 3 철기: 망루, 4 중세: 성, 5 산업: 공장, 6 우주: 발사대
function drawEra(x, y, s, hue, tech) {
  const P = { cream: '#fff1dc', peach: '#f6cdb4', sand: '#e9d3a8', stone: '#d9d2e6', wood: '#d9b59c', roof: `hsl(${hue | 0}, 58%, 70%)`, roofD: `hsl(${hue | 0}, 52%, 62%)`, door: '#b58b73', line: 'rgba(255,255,255,.85)' };
  mx.fillStyle = 'rgba(12,16,18,.25)'; mx.beginPath(); mx.ellipse(x, y + s * .45, s * .62, s * .14, 0, 0, 7); mx.fill();
  const box = (bx, by, bw, bh, col) => { mx.fillStyle = col; mx.fillRect(bx, by, bw, bh); mx.strokeStyle = P.line; mx.lineWidth = Math.max(1, s * .04); mx.strokeRect(bx, by, bw, bh); };
  const roof = (rx, ry, rw, rh, col) => { mx.fillStyle = col; mx.beginPath(); mx.moveTo(rx, ry + rh); mx.lineTo(rx + rw / 2, ry); mx.lineTo(rx + rw, ry + rh); mx.closePath(); mx.fill(); };
  const flag = (fx, fy, fh) => { mx.strokeStyle = '#8c7560'; mx.lineWidth = Math.max(1, s * .04); mx.beginPath(); mx.moveTo(fx, fy); mx.lineTo(fx, fy - fh); mx.stroke(); mx.fillStyle = `hsl(${hue | 0}, 62%, 72%)`; mx.beginPath(); mx.moveTo(fx, fy - fh); mx.lineTo(fx + s * .3, fy - fh * .86); mx.lineTo(fx, fy - fh * .72); mx.closePath(); mx.fill(); };
  if (tech <= 0) {  // 움막: 둥근 지붕과 짚 결
    mx.fillStyle = P.sand; mx.beginPath(); mx.ellipse(x, y + s * .15, s * .5, s * .36, 0, Math.PI, 0); mx.fill();
    mx.fillStyle = P.roofD; mx.beginPath(); mx.ellipse(x, y + s * .15, s * .5, s * .22, 0, Math.PI, 0); mx.fill();
    mx.fillStyle = P.door; mx.beginPath(); mx.ellipse(x, y + s * .3, s * .12, s * .16, 0, Math.PI, 0); mx.fill();
  } else if (tech === 1) {  // 헛간: 긴 지붕과 창
    box(x - s * .5, y - s * .05, s, s * .5, P.cream); roof(x - s * .6, y - s * .55, s * 1.2, s * .5, P.roof);
    box(x - s * .14, y + s * .14, s * .28, s * .31, P.door);
  } else if (tech === 2) {  // 돌집: 회보라 돌벽과 기둥
    box(x - s * .45, y - s * .1, s * .9, s * .55, P.stone); roof(x - s * .55, y - s * .6, s * 1.1, s * .5, P.roofD);
    mx.fillStyle = P.cream; for (const dx of [-.3, .3]) mx.fillRect(x + dx * s - s * .04, y + s * .1, s * .08, s * .35);
    box(x - s * .1, y + s * .17, s * .2, s * .28, P.door);
  } else if (tech === 3) {  // 망루: 좁은 탑과 작은 지붕, 깃발
    box(x - s * .25, y - s * .7, s * .5, s * 1.1, P.wood); roof(x - s * .35, y - s * 1.05, s * .7, s * .4, P.roof);
    mx.fillStyle = P.cream; mx.fillRect(x - s * .05, y - s * .35, s * .1, s * .14);
    box(x - s * .09, y + s * .1, s * .18, s * .3, P.door);
    flag(x + s * .3, y - s * 1.05, s * .5);
  } else if (tech === 4) {  // 성: 양쪽 탑과 가운데 문, 붉지 않은 파스텔 깃발
    box(x - s * .6, y - s * .2, s * 1.2, s * .65, P.stone);
    for (const tx of [-.6, .6]) { box(x + tx * s - s * .14, y - s * .75, s * .28, s * 1.2, P.stone); roof(x + tx * s - s * .2, y - s * 1.05, s * .4, s * .35, P.roofD); }
    box(x - s * .15, y + s * .2, s * .3, s * .25, P.door);
    flag(x, y - s * .75, s * .6);
  } else if (tech === 5) {  // 공장: 톱니 지붕과 굴뚝, 파스텔 연기
    box(x - s * .6, y - s * .1, s * 1.2, s * .6, P.cream);
    box(x + s * .25, y - s * .85, s * .2, s * .9, P.wood);
    mx.fillStyle = 'rgba(255,255,255,.7)'; mx.beginPath(); mx.arc(x + s * .35, y - s * 1.05, s * .14, 0, 7); mx.arc(x + s * .5, y - s * 1.2, s * .1, 0, 7); mx.fill();
    for (const sx of [-.4, -.1]) { mx.fillStyle = P.roof; mx.fillRect(x + sx * s, y - s * .35, s * .2, s * .2); }
    box(x - s * .45, y + s * .2, s * .15, s * .3, P.door);
  } else {  // 우주 발사대: 흰 로켓과 파스텔 발사대
    box(x - s * .6, y + s * .28, s * 1.2, s * .12, P.stone);
    mx.fillStyle = '#fbfcff'; mx.beginPath(); mx.moveTo(x - s * .18, y + s * .3); mx.lineTo(x - s * .18, y - s * .9); mx.lineTo(x, y - s * 1.3); mx.lineTo(x + s * .18, y - s * .9); mx.lineTo(x + s * .18, y + s * .3); mx.closePath(); mx.fill();
    mx.strokeStyle = P.line; mx.lineWidth = Math.max(1, s * .04); mx.stroke();
    mx.fillStyle = `hsl(${hue | 0}, 62%, 72%)`; mx.beginPath(); mx.arc(x, y - s * .45, s * .07, 0, 7); mx.fill();
    mx.fillStyle = '#f6b8a8'; mx.beginPath(); mx.moveTo(x - s * .18, y + .1 * s); mx.lineTo(x - s * .4, y + s * .3); mx.lineTo(x - s * .18, y + s * .3); mx.fill(); mx.beginPath(); mx.moveTo(x + s * .18, y + .1 * s); mx.lineTo(x + s * .4, y + s * .3); mx.lineTo(x + s * .18, y + s * .3); mx.fill();
  }
}
function drawCapital(x, y, cw, c, placed, big) {
  const s = cw * 1.5 * curScale;
  drawEra(x, y, s * 1.25, c.hue, c.tech);
  mx.strokeStyle = '#3a2a1a'; mx.lineWidth = 1.3; mx.beginPath(); mx.moveTo(x + s * .75, y - s * .9); mx.lineTo(x + s * .75, y - s * 2); mx.stroke();
  mx.fillStyle = `hsl(${c.hue | 0}, 80%, 56%)`; mx.beginPath(); mx.moveTo(x + s * .75, y - s * 2); mx.lineTo(x + s * 1.6, y - s * 1.7); mx.lineTo(x + s * .75, y - s * 1.4); mx.closePath(); mx.fill();
  if (vz < 2 && !big) return;  // 멀리서 보면 큰 나라 몇 개만 이름을 보이고, 나머지는 확대해야 이름이 나타난다.
  const fs = (vz < 2 ? 9.5 : 8.5) * Math.min(2, devicePixelRatio || 1) / vz; mx.font = `bold ${fs}px "Malgun Gothic", sans-serif`;
  const tw = mx.measureText(c.name).width, ly = y + cw * 1.05;
  // 이름표가 이미 그려진 것과 겹치면 숨긴다 (집과 깃발은 그대로 둔다). placed는 큰 나라부터 채워진다.
  const box = [x - tw / 2 - 4, ly, tw + 8, fs + 5];
  if (placed) {
    if (placed.some(b => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3])) return;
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
  // 범례: 지도 왼쪽 위, 지도 모드 단추 아래 (교역로 색은 금색 점선)
  const fs = Math.round(11 * dpr), x0 = 10 * dpr, y0 = 64 * dpr, lh = 18 * dpr;
  mx.fillStyle = 'rgba(12,16,18,.78)'; mx.fillRect(x0 - 6 * dpr, y0 - 14 * dpr, 150 * dpr, 4 * lh + 8 * dpr);
  mx.font = `${fs}px sans-serif`; mx.textBaseline = 'middle';
  const rows = [['rgba(255,74,58,.9)', '국경 맞댐 · 긴장', 'box'], ['rgba(255,216,107,.9)', '교역로', 'dash'], ['rgba(255,74,58,.9)', '과거 전쟁', 'dash']];
  rows.forEach(([col, label, kind], k) => {
    const y = y0 + k * lh, sx = x0 + 4 * dpr;
    mx.strokeStyle = col; mx.fillStyle = col; mx.lineWidth = 2 * dpr;
    if (kind === 'box') mx.fillRect(sx, y - 4 * dpr, 12 * dpr, 8 * dpr);
    else { mx.setLineDash([4 * dpr, 3 * dpr]); mx.beginPath(); mx.moveTo(sx, y); mx.lineTo(sx + 12 * dpr, y); mx.stroke(); mx.setLineDash([]); }
    mx.fillStyle = '#fbeed0'; mx.fillText(label, sx + 18 * dpr, y);
  });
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
    const on = c.id === nationSel;  // 문명 탭에서 고른 나라는 국경을 굵게, 밝게 그린다
    mx.strokeStyle = on ? `hsl(${c.hue | 0}, 90%, 62%)` : `hsl(${c.hue | 0}, 70%, 30%)`; mx.lineWidth = on ? Math.max(3, 3.2 * dpr) : Math.max(1.6, 1.8 * dpr); mx.beginPath();
    for (const i of c.cells) {
      const x = (i % W) * cw, y = ((i / W) | 0) * cw;
      const up = i >= W ? i - W : -1, dn = i < N - W ? i + W : -1, lf = i % W ? i - 1 : i + W - 1, rt = i % W === W - 1 ? i - W + 1 : i + 1;
      if (up < 0 || own[up] !== c.id) { mx.moveTo(x, y); mx.lineTo(x + cw, y); }
      if (dn < 0 || own[dn] !== c.id) { mx.moveTo(x, y + cw); mx.lineTo(x + cw, y + cw); }
      if (own[lf] !== c.id) { mx.moveTo(x, y); mx.lineTo(x, y + cw); }
      if (own[rt] !== c.id) { mx.moveTo(x + cw, y); mx.lineTo(x + cw, y + cw); }
    }
    mx.stroke();
  }
  mx.lineWidth = Math.max(1.6, 1.8 * dpr);
  for (const c of L) {  // 집: 인구가 많을수록 빽빽하고, 시대가 오를수록 큰 집
    c.cells.forEach(i => {
      if (i === c.capital) return;
      if (hash01(i * 7 + c.id * 131) > .25 + Math.min(.6, c.pop / 1500)) return;
      drawHouse((i % W + .5 + (hash01(i + 3) - .5) * .4) * cw, ((i / W | 0) + .5 + (hash01(i + 9) - .5) * .3) * cw, cw * (.55 + c.tech * .05) * curScale, c.hue, c.tech);
    });
  }
  for (const c of L) drawLandmark(c, cw);  // 수도 자리에 그 나라의 가장 높은 시대를 상징하는 건물을 세운다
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
  curScale = capScale(L.length);
  const placed = [], order = [...L].sort((a, b) => b.pop - a.pop), bigIds = new Set(order.slice(0, 3).map(c => c.id));  // 가장 큰 세 나라는 멀리서도 이름을 보인다
  for (const c of order) drawCapital((c.capital % W + .5) * cw, ((c.capital / W | 0) + .5) * cw, cw, c, placed, bigIds.has(c.id));
  if (vz >= 3) for (const c of L) drawScene(c, cw, dpr);  // 확대하면 나라마다 지금 벌어지는 장면을 보여 준다
  for (const b of collectBattles()) drawBattle(b, cw, dpr);
}
// 랜드마크: 시대(기술 단계)마다 수도에 세우는 건물. 시대가 오르면 더 큰 건물로 바뀐다.
const LANDMARK = [null, '농장', '지구라트', '망루', '성', '공장', '로켓'];
function drawLandmark(c, cw) {
  const kind = LANDMARK[c.tech];
  if (!kind) return;
  const im = Assets.terrainImg(kind, hash01(c.id * 17 + 3));
  if (!im) return;
  const H = cw * (c.tech === 6 ? 3.6 : 2.6), w = H * im.width / im.height;
  const x = (c.capital % W + .5) * cw, y = ((c.capital / W | 0) + .5) * cw;
  mx.drawImage(im, x - w / 2, y + cw * .4 - H, w, H);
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
  if (vz >= 3 && x > 0 && y > 0 && x < map.width && y < map.height) {  // 전투 칸이 화면 안에 있을 때만 현장 패널을 띄운다
    const fr = Assets.sceneFrames('war'), pw = 220 * dpr, ph = 140 * dpr;
    let by = y - ph - 26 * dpr; if (by < 6 * dpr) by = y + 26 * dpr;
    const bx = Math.min(Math.max(x - pw / 2, 6 * dpr), map.width - pw - 6 * dpr);
    mx.fillStyle = 'rgba(12,8,8,.92)'; mx.fillRect(bx - 4 * dpr, by - 4 * dpr, pw + 8 * dpr, ph + 30 * dpr);
    mx.strokeStyle = '#e0604a'; mx.lineWidth = 2 * dpr; mx.strokeRect(bx - 4 * dpr, by - 4 * dpr, pw + 8 * dpr, ph + 30 * dpr);
    if (fr) {  // 가운데를 크게 잘라 현장을 가까이 보여 준다
      const f = fr[Math.floor(now / 450 + b.cell) % 2];
      mx.imageSmoothingEnabled = false; mx.drawImage(f, f.width * .25, f.height * .25, f.width * .5, f.height * .5, bx, by, pw, ph);
      for (let k = 0; k < 4; k++) { const ang = k * 1.57 + now / 200, sx = bx + pw / 2 + Math.cos(ang) * pw * .14 * pulse, sy = by + ph / 2 + Math.sin(ang) * ph * .14 * pulse; mx.fillStyle = '#ffd36a'; mx.fillRect(sx - 2 * dpr, sy - 2 * dpr, 4 * dpr, 4 * dpr); }
    }
    mx.fillStyle = '#fbeed0'; mx.font = `bold ${12 * dpr}px "Malgun Gothic", sans-serif`; mx.textBaseline = 'middle';
    mx.fillText('전투 · ' + b.title, bx + 6 * dpr, by + ph + 14 * dpr);
  }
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
function drawScene(c, cw, dpr) {
  const key = sceneOf(c), fr = Assets.sceneFrames(key);
  const x = vox + ((c.capital % W + .5) * cw) * vz, y = voy + ((c.capital / W | 0) + .5) * cw * vz;  // 화면 좌표
  if (x < -200 || y < -200 || x > map.width + 200 || y > map.height + 200) return;
  const pw = 176 * dpr, ph = 104 * dpr;
  let by = y - pw / 2 - ph - 14 * dpr; if (by < 6 * dpr) by = y + 22 * dpr;  // 위에 자리가 없으면 수도 아래에 띄운다
  const bx = Math.min(Math.max(x - pw / 2, 6 * dpr), map.width - pw - 6 * dpr);
  mx.save(); mx.setTransform(1, 0, 0, 1, 0, 0);
  mx.fillStyle = 'rgba(10,14,16,.85)'; mx.strokeStyle = `hsl(${c.hue | 0}, 70%, 55%)`; mx.lineWidth = 2 * dpr;
  mx.beginPath(); mx.roundRect ? mx.roundRect(bx - 4 * dpr, by - 4 * dpr, pw + 8 * dpr, ph + 30 * dpr, 8 * dpr) : mx.rect(bx - 4 * dpr, by - 4 * dpr, pw + 8 * dpr, ph + 30 * dpr); mx.fill(); mx.stroke();
  if (fr) {
    const f = fr[Math.floor(performance.now() / 700 + c.id) % 2];
    mx.imageSmoothingEnabled = false; mx.drawImage(f, bx, by, pw, ph);
  }
  mx.fillStyle = '#fbeed0'; mx.font = `bold ${12 * dpr}px "Malgun Gothic", sans-serif`; mx.textBaseline = 'middle';
  mx.fillText(`${c.name} · ${SCENE_NAME[key] || ''}`, bx + 6 * dpr, by + ph + 14 * dpr);
  mx.restore();
}
// 실제 지구의 같은 나이(지구 나이 45.4억 년 기준)
function realEra(t) { const a = 4540 - t; return a < 0 ? '실제 지구로는 미래' : '실제 지구로는 ' + (a > 4000 ? '명왕누대' : a > 2500 ? '시생누대' : a > 539 ? '원생누대' : a > 252 ? '고생대' : a > 66 ? '중생대' : '신생대'); }

/* ---------- 시작 ---------- */
function start(seed) {
  sim = new Sim(seed); $('seed').value = sim.seed; selected = 0; seenLog = 0; ended = ''; slowUntil = 0; acc = 0; aim = null; byId = new Map(); byIdN = 0; dirty = true; sprites.clear();
  if (!speed) speed = lastSpeed; $('end').close && $('end').open && $('end').close(); showDetail(); renderControls();
}
const newSeed = () => 1 + Math.floor(Math.random() * 999999);

/* ---------- 지도 ---------- */
const map = $('map'), mx = map.getContext('2d'), buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bx = buf.getContext('2d'), img = bx.createImageData(W, H);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = x => x < 0 ? 0 : x > 1 ? 1 : x;
const BLUE = [57, 135, 229], GRAY = [75, 80, 82], RED = [230, 103, 103];
function cellColor(i, s) {
  const e = sim.elev[i], t = sim.temp[i], sea = e < 0;
  if (layer === 'temp') { const v = (t - 14) / 34; return v < 0 ? mix(GRAY, BLUE, cl(-v)) : mix(GRAY, RED, cl(v)); }
  let c;
  if (sea) { c = mix([72, 134, 150], [22, 52, 74], cl(-e * 1.6)); if (sim.o2 < .6) c = mix(c, [62, 98, 74], .4 * Math.max(0, 1 - sim.o2 / .6)); }
  else { c = mix([146, 118, 90], [104, 92, 84], cl(e * 1.3)); const g = cl(sim.bio[2][i] * 1.7); c = mix(c, sim.moist[i] > .5 ? [62, 112, 62] : [128, 134, 70], g); }
  if (t < -6) c = mix(c, [226, 236, 238], cl((-6 - t) / 5) * .92);
  if (sim.scar[i] > 0) c = mix(c, [42, 24, 20], sim.scar[i] * .8);
  if (layer === 'life') { let b = 0; for (let k = 0; k < 7; k++) b += sim.bio[k][i]; return mix([24, 34, 39], [120, 214, 200], Math.sqrt(cl(b / 1.8))); }
  if (layer === 'sp' && s) { const d = [c[0] * .4, c[1] * .4, c[2] * .4]; return s.pop && s.pop[i] > 0 ? mix(d, [240, 185, 90], .35 + .65 * cl(s.pop[i] * 5)) : d; }
  if (sim.dim > 0) c = mix(c, [40, 34, 32], cl(sim.dim * .5));
  return c;
}
const sprites = new Map();
const SP = 160, PAD = 10;
function sprite(s) {
  let c = sprites.get(s.id);
  if (!c) {
    if (sprites.size > 300) sprites.clear();
    const fr = Assets.speciesFrames(s);  // 종에 맞는 그림이 있으면 우선 쓴다
    if (fr) { c = document.createElement('canvas'); c.width = c.height = SP + PAD * 2; const gg = c.getContext('2d'); gg.imageSmoothingEnabled = true; gg.drawImage(fr[0], PAD, PAD, SP, SP); sprites.set(s.id, c); return c; }
    const tile = s.level === 3 ? Assets.creatureFor(s.kind, s.id) : null;
    if (tile) { c = document.createElement('canvas'); c.width = c.height = SP + PAD * 2; const tg = c.getContext('2d'); tg.imageSmoothingEnabled = false; tg.drawImage(tile, PAD, PAD, SP, SP); sprites.set(s.id, c); return c; }
    const raw = document.createElement('canvas'); raw.width = raw.height = SP; drawCreature(raw.getContext('2d'), s, SP);
    c = outlined(raw, PAD, 'rgba(8,12,14,.9)');
    const g = c.getContext('2d'); g.save(); g.globalCompositeOperation = 'source-atop';
    const gr = g.createLinearGradient(PAD, PAD, PAD + SP * .3, PAD + SP); gr.addColorStop(0, 'rgba(255,250,235,.28)'); gr.addColorStop(.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.38)');
    g.fillStyle = gr; g.fillRect(PAD, PAD, SP, SP); g.restore();
    sprites.set(s.id, c);
  }
  return c;
}
let shown = [];
// 식물처럼 흔들리는 종과, 동물처럼 몸을 들썩이는 종
const PLANT_KINDS = new Set(['고사리', '나무', '이끼', '해조', '꽃풀', '꽃나무', '미세조류', '산호', '점균', '균류', '버섯']);
// 두 장을 번갈아 보이고, 종류에 맞게 흔들거나 들썩여서 살아 있는 것처럼 그린다
function drawAlive(fr, q, x, y, S) {
  const t = performance.now() / 1000, ph = q.id * 1.37, k = Math.floor((t + ph * .3) / .85) % 2;
  mx.save(); mx.translate(x, y);
  if (PLANT_KINDS.has(q.kind)) mx.rotate(Math.sin(t * 1.3 + ph) * .07);
  else { const b = Math.sin(t * 2.6 + ph); mx.translate(0, -Math.max(0, b) * S * .06); mx.scale(1 - .03 * b, 1 + .03 * b); }
  mx.drawImage(fr[k], -S / 2, -S / 2, S, S); mx.restore();
}
function drawMap() {
  const r = map.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.width / 2 * dpr);
  if (map.width !== w || map.height !== h) { map.width = w; map.height = h; }
  const s = selected ? sp(selected) : null, d = img.data;
  clampView(); updateScale(); mx.setTransform(vz, 0, 0, vz, vox, voy);  // 이후 모든 그림은 칸 좌표를 따라 확대된다
  if (layer === 'land') { mx.imageSmoothingEnabled = true; mx.drawImage(Terrain.paint(sim, speed > 0 && !sim.over), 0, 0, w, h); drawWaves(w, h); drawClouds(w, h); mx.drawImage(propsLayer(w, h), 0, 0); if (sim.civ) drawCivs(w); }
  else { for (let i = 0; i < N; i++) { const c = cellColor(i, s); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } bx.putImageData(img, 0, 0); mx.imageSmoothingEnabled = true; mx.drawImage(buf, 0, 0, w, h); }
  const cw = w / W, mark = (cell, rad, col) => { mx.strokeStyle = col; mx.lineWidth = 2 * dpr; mx.beginPath(); mx.arc((cell % W + .5) * cw, ((cell / W | 0) + .5) * cw, rad * cw, 0, 7); mx.stroke(); };
  for (const q of sim.refuges) mark(q.cell, 5.5, '#9fe0d4'); for (const q of sim.boosts) mark(q.cell, 9, '#e0a8e8');
  shown = [];
  if (layer !== 'temp') {
    const list = sim.species.slice().sort((a, b) => (b.id === selected) - (a.id === selected) || b.level - a.level || b.total * (1 + b.size + b.brain * 2) - a.total * (1 + a.size + a.brain * 2));
    for (const q of list) {
      if (shown.length >= 26) break; if (layer === 'sp' && q.id !== selected) continue;
      // 겹치지 않는 자리 중 밀도가 높은 곳에 초상을 놓는다
      let at = -1, best = 0; if (q.spot >= 0 && q.pop[q.spot] > 0 && free(q.spot)) at = q.spot; else for (let i = (q.id * 7) % 5; i < N; i += 5) if (q.pop[i] > best && free(i)) { best = q.pop[i]; at = i; }
      if (at < 0) continue; q.spot = at; shown.push({ id: q.id, cell: at });
      const z = (q.level === 3 ? 1.9 + q.size * .8 : 1.6) * cw, x = (at % W + .5) * cw, y = ((at / W | 0) + .5) * cw;
      if (q.id === selected) mark(at, 2.6, '#f0b95a');
      mx.fillStyle = 'rgba(8,12,14,.32)'; mx.beginPath(); mx.ellipse(x, y + z * .34, z * .33, z * .11, 0, 0, 7); mx.fill();
      const fr = Assets.speciesFrames(q); mx.imageSmoothingEnabled = true;
      if (fr) drawAlive(fr, q, x, y, z * 1.125);
      else { const f = sprite(q), zw = z * f.width / SP; mx.drawImage(f, x - zw / 2, y - zw / 2, zw, zw); }
    }
  }
  drawFx(w);
  if (aim && hoverCell >= 0) mark(hoverCell, aim === 'refuge' ? 5.5 : aim === 'mutate' ? 9 : 5, '#fff');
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
// 나무와 바위는 0.5초마다 한 번만 새로 배치한다(칸 순서대로 그려서 앞뒤가 자연스럽다)
function propsLayer(w, h) {
  const now = performance.now();
  if (propsCv && propsCv.width === w && propsCv.height === h && now - propsAt < 500) return propsCv;
  propsAt = now;
  if (!propsCv || propsCv.width !== w || propsCv.height !== h) { propsCv = document.createElement('canvas'); propsCv.width = w; propsCv.height = h; }
  const g = propsCv.getContext('2d'); g.clearRect(0, 0, w, h); const cw = w / W;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, e = sim.elev[i], tc = sim.temp[i];
    if (e <= 0) continue;
    const r1 = hash(x, y), r2 = hash(x + 91, y + 17), r3 = hash(x * 3 + 5, y * 7 + 2);
    const px = (x + .5 + (r2 - .5) * .8) * cw, py = (y + .5 + (r3 - .5) * .8) * cw, pd = Math.min(1, sim.bio[2][i] * 2.4), wet = sim.moist[i];
    const h1 = hash(x + 3, y + 9);
    // 생성한 지형 그림을 그린다 (없으면 false를 돌려 기본 그림으로 넘어간다)
    const spr = (kind, k, dy) => { const im = Assets.terrainImg(kind, h1); if (!im) return false; const w = cw * k, h = w * im.height / im.width; g.drawImage(im, px - w / 2, py + cw * dy - h, w, h); return true; };
    if (e > .44 && r1 < .3 + e * .4 && spr('산', 1.5 + r2 * .6, .1)) continue;
    if (tc < -5 && r1 < .3 && spr('빙산', 1.1 + r2 * .5, .2)) continue;
    if (e > .5 && r1 < .3) { if (!spr('바위', .9 + r2 * .5, .2)) { const z = cw * (1.5 + r2 * .8); g.drawImage(PROPS.rock, px - z / 2, py - z * .8, z, z); } continue; }
    if (e > .08 && e < .44 && r1 < .2 && spr('언덕', 1.1 + r2 * .4, .2)) continue;
    if (pd > .08 && tc > -3 && r1 < pd * .55) {
      if (spr(tc < 8 ? '침엽수' : '활엽수', 1.2 + r1 * .5, .15)) continue;
      const k = tc < 6 && wet > .45 ? PROPS.conifer : wet > .5 ? PROPS.broad : PROPS.bush;
      const z = cw * (2.4 + r1 * .9) * (k === PROPS.bush ? .7 : 1);
      g.drawImage(k, px - z / 2, py - z * .8, z, z);
    }
  }
  return propsCv;
}
// 바다 물결: 바다 칸마다 흰 곡선이 밝아졌다 어두워지며 천천히 흐른다(실시간)
function drawWaves(w, h) {
  const cw = w / W, now = performance.now() / 1000;
  mx.save(); mx.lineCap = 'round'; mx.strokeStyle = '#eaf9f5';
  for (let y = 1; y < H - 1; y += 2) for (let x = 0; x < W; x += 2) {
    const i = y * W + x;
    if (sim.elev[i] >= 0 || sim.temp[i] < -6) continue;
    const r = hash(x, y), ph = now * (.7 + r * .7) + r * 6.28, a = Math.sin(ph) * .5 + .5;
    if (a < .45) continue;
    const px = (x + .5 + (r - .5) * 1.2) * cw, py = (y + .5) * cw, L = cw * (1.1 + r * .8), bend = cw * (.18 + .12 * Math.sin(ph * .5));
    mx.globalAlpha = (a - .45) * 1.1 * (1 - Math.min(1, -sim.elev[i] * 1.5) * .5);
    mx.lineWidth = Math.max(1, cw * .16);
    mx.beginPath(); mx.moveTo(px - L / 2, py); mx.quadraticCurveTo(px, py - bend, px + L / 2, py); mx.stroke();
  }
  mx.restore();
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
function near(c) { let b = null, bd = 2.6; for (const q of shown) { const d = cellDist(q.cell, c); if (d < bd) { bd = d; b = q; } } return b; }
map.addEventListener('pointermove', ev => {
  const c = hoverCell = cellAt(ev); if (c < 0) return; const tip = $('tip'), r = map.getBoundingClientRect(), n = near(c), e = sim.elev[c];
  const here = sim.species.filter(s => s.pop[c] > 0).sort((a, b) => b.pop[c] - a.pop[c]);
  tip.textContent = aim ? `${Sim.POWERS[aim].name}: 클릭해서 위치 선택 (Esc 취소)` : (n ? sp(n.id).name + '\n' : '') + `${e < 0 ? (e < -.5 ? '깊은 바다' : '얕은 바다') : sim.moist[c] < .3 ? '메마른 땅' : '습한 땅'}, ${sim.temp[c].toFixed(0)}°C` + '';
  tip.hidden = false; const x = ev.clientX - r.left, y = ev.clientY - r.top; tip.style.left = (x > r.width - 200 ? x - tip.offsetWidth - 12 : x + 14) + 'px'; tip.style.top = Math.min(y + 14, r.height - tip.offsetHeight) + 'px'; dirty = true;
});
map.addEventListener('pointerleave', () => { $('tip').hidden = true; hoverCell = -1; dirty = true; });
map.addEventListener('click', ev => {
  if (suppressClick) { suppressClick = false; return; }
  const c = cellAt(ev); if (c < 0) return;
  if (aim) { sim.intervene(aim, c); aim = null; dirty = true; renderControls(); pumpLog(); return; }
  const cap = sim.civ && sim.civ.list.find(x => x.alive && cellDist(x.capital, c) < 1.2);  // 수도를 누르면 그 나라를 연다
  if (cap) { nationSel = cap.id; tab = 'civ'; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === 'civ'); $('pane').scrollTop = 0; renderPane(); return; }
  const n = near(c); if (n) return select(n.id);
  const here = sim.species.filter(s => s.pop[c] > 0).sort((a, b) => b.level - a.level || b.pop[c] - a.pop[c]); if (here[0]) select(here[0].id);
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
  $('tab-news').hidden = !(sim.civ && sim.civ.list.some(c => c.tech >= 5));  // 산업 시대가 되면 국제뉴스 탭이 열린다
  const C = sim.civ, alive = C ? (C.heroes || []).filter(h => h.alive && C.list.some(c => c.id === h.nation && c.alive)) : [];
  const noHero = !alive.length, noPair = !alive.some(a => alive.some(b => b.nation !== a.nation && a.rival == null && b.rival == null));
  const why = { patron: noHero ? '살아 있는 영웅이 없습니다' : '', rivalry: noHero ? '살아 있는 영웅이 없습니다' : noPair ? '서로 다른 나라에 맞설 영웅이 없습니다' : '' };
  for (const b of $('powers').querySelectorAll('[data-p]')) { const p = Sim.POWERS[b.dataset.p]; b.style.display = (p.civ && !sim.civ) || (p.evo && sim.civ) ? 'none' : ''; const blocked = why[b.dataset.p] || ''; b.disabled = sim.energy < p.cost || sim.over || !!blocked; b.title = blocked; b.classList.toggle('on', aim === b.dataset.p); }
  $('en').textContent = `개입력 ${Math.floor(sim.energy)} / 100`; $('enbar').style.width = sim.energy + '%'; map.classList.toggle('aim', !!aim);
}
$('layers').onclick = e => { const l = e.target.dataset.l; if (l) setLayer(l); };
function setLayer(l) {
  layer = l; for (const b of $('layers').children) b.classList.toggle('on', b.dataset.l === l); dirty = true;
  $('legend').innerHTML = l === 'temp' ? '-20°C<i style="background:linear-gradient(90deg,#3987e5,#4b5052,#e66767)"></i>48°C' : l === 'life' ? '적음<i style="background:linear-gradient(90deg,#182227,#78d6c8)"></i>많음' : l === 'sp' && !selected ? '생물을 먼저 고르세요' : '';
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
const canv = (s, z) => { const c = document.createElement('canvas'); c.width = c.height = z; drawCreature(c.getContext('2d'), s, z); return c; };
let logOracle = false;  // 연대기 탭에서 신탁 기록만 보기
function renderPane() {
  const p = $('pane'), top = p.scrollTop;
  $('tab-news').hidden = !(sim.civ && sim.civ.list.some(c => c.tech >= 5));  // 산업 시대가 되면 국제뉴스 탭이 열린다
  $('tab-hero').hidden = !(sim.civ && (sim.civ.heroes || []).length);  // 영웅이 한 명이라도 태어나면 영웅 탭이 열린다
  if (tab === 'log') {
    const LG = logOracle ? sim.log.filter(e => e.title && e.title.includes('신탁')) : sim.log;
    p.innerHTML = `<button class="card-btn" data-oracle="1">${logOracle ? '전체 기록 보기' : '신탁 기록만 보기'}</button>` + (LG.length ? LG.slice(-250).reverse().map(e => `<button class="ev l${e.level} ${e.type}" data-id="${e.sp}"><time>${e.year != null ? yearLabel(e.year) : age(e.t)}</time><div><b>${esc(e.title)}</b>${e.level > 1 || e.type === 'death' ? `<p>${esc(e.text)}</p>` : ''}</div></button>`).join('') : '<p class="empty">아직 신탁 기록이 없습니다.</p>');
  } else if (tab === 'species') {
    p.innerHTML = ''; if (!sim.species.length) p.innerHTML = '<p class="empty">아직 살아 있는 생물이 없습니다.</p>';
    for (const k of [6, 5, 2, 3, 4, 1, 0]) {
      const l = sim.species.filter(s => s.slot === k).sort((a, b) => b.total - a.total); if (!l.length) continue;
      const h = document.createElement('div'); h.className = 'grp'; h.textContent = `${SLOT_NAMES[k]} ${l.length}종`; p.append(h);
      for (const s of l) { const b = document.createElement('button'); b.className = 'sp' + (s.id === selected ? ' on' : ''); b.dataset.id = s.id; const c = document.createElement('canvas'); c.width = c.height = 76; c.getContext('2d').drawImage(sprite(s), 0, 0, 76, 76); b.append(c); const t = document.createElement('span'); t.textContent = s.name; const m = document.createElement('small'); m.textContent = `분포 ${Math.max(1, Math.round(s.range / N * 100))}%`; b.append(t, m); p.append(b); }
    }
  } else if (tab === 'news') {
    // 국제뉴스: 나라 사이의 일을 한 줄씩 최신순으로 보여 준다
    const NEWS = /동맹|연합|진영|독립|빈 땅|제재|평화회의|교역|전쟁|식민지|병합|건국|세워졌|탄생|멸망|내전|분열|갈라|우주|시대|신탁|\[미래|태어났습니다|정복|세상을 떠났|개혁|가르침|시장을 열|제국/;
    const list = sim.log.filter(e => e.type === 'civ' && e.year != null && NEWS.test(e.title) && !/^\[미래 \d+\]/.test(e.title));  // 미래 정책 한 줄은 연대기에만 남긴다
    p.innerHTML = list.length ? list.slice(-300).reverse().map(e => `<div class="news l${e.level}"><time>${yearLabel(e.year)}</time> ${esc(e.title)}</div>`).join('') : '<p class="empty">아직 국제 소식이 없습니다.</p>';
  } else if (tab === 'hero') {
    // 영웅 목록: 살아 있는 인물과 떠난 인물을 나라, 원형, 업적과 함께 보여 준다
    const HS = (sim.civ && sim.civ.heroes) || [];
    if (!HS.length) { p.innerHTML = '<p class="empty">아직 역사적 인물이 태어나지 않았습니다.</p>'; }
    else p.innerHTML = `<p class="hsum"><small>살아 있는 영웅 ${HS.filter(h => h.alive).length}명 · 맞수가 있는 영웅 ${HS.filter(h => h.alive && h.rival != null).length}명 · 후원 중 ${HS.filter(h => h.alive && h.patron > 0).length}명</small></p>` + [...HS].reverse().map(h => {
      const host = sim.civ.list.find(c => c.id === h.nation);
      const where = host ? esc(host.name) : '사라진 나라';
      const span = h.alive ? `${yearLabel(h.born)} 탄생 · 살아 있음` : `${yearLabel(h.born)} ~ ${yearLabel(h.died ?? h.born)}`;
      const foe = h.rival != null ? HS.find(f => f.id === h.rival) : null;
      return `<div class="hero ${h.alive ? 'alive' : 'gone'}"><div class="hd"><b>${esc(h.name)}</b> <span class="role">${esc(h.role || '')}</span></div>` +
        `<small>${where} · ${esc(h.trait)} · ${span}</small>` +
        `<p>${esc(h.note || '')}${foe ? ` <small>맞수: ${esc(foe.name)}</small>` : ''}</p>` +
        `<small>행동 ${h.deeds}회 · 정복 ${h.conquests}회${h.empire ? ' · 제국 건설' : ''}${h.mark != null ? ` · 남긴 자취 ${h.mark}` : ''}</small></div>`;
    }).join('');
  } else if (tab === 'civ') renderCivs(p);
  else renderTree(p);
  p.scrollTop = top;
}
// 문명 탭: 나라 목록. 지도에서 수도를 누르거나 목록을 누르면 그 나라가 골라진다.
let nationSel = 0;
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
function renderCivs(p) {
  const c = sim.civ;
  if (!c) { p.innerHTML = '<p class="empty">아직 문명이 없습니다. 지성 생명체가 나타나면 여기에 나라가 생깁니다.</p>'; return; }
  const L = c.list.slice().sort((a, b) => b.alive - a.alive || b.pop - a.pop);
  const top = Math.max(0, ...L.map(x => x.tech)), alive = L.filter(x => x.alive).length;
  p.innerHTML = `<p class="civsum">${yearLabel(c.year)} · 살아 있는 나라 ${alive}개 · 가장 앞선 시대 ${Civs.ERAS[top]}</p>` + (L.length ? L.map(n => `<button class="nat${n.id === nationSel ? ' on' : ''}${n.alive ? '' : ' dead'}" data-nid="${n.id}"><i style="background:hsl(${n.hue | 0},70%,55%)"></i><div><b>${esc(n.name)}</b><small>${n.alive ? `${Civs.ERAS[n.tech]} 시대 · 인구 ${Math.round(n.pop).toLocaleString()} · 안정 ${Math.round(n.stab)} · 전쟁 ${n.wars}회` : `${yearLabel(n.born)}에 건국, ${n.died != null ? yearLabel(n.died) + "에 " : ""}멸망`}</small></div></button>`).join('') : '<p class="empty">아직 나라가 없습니다.</p>');
  p.insertAdjacentHTML('beforeend', wonderHtml() + tradeHtml() + diplomacyHtml());
  const sel = L.find(x => x.id === nationSel);
  if (sel) {  // 고른 나라의 역사: 건국, 시대 변화, 전쟁, 멸망 기록을 최근 순으로 보여 준다
    const hist = sim.log.filter(e => e.type === 'civ' && e.title && e.title.includes(sel.name)).slice(-14).reverse();
    p.insertAdjacentHTML('beforeend', spark(sel) + `<button class="card-btn" data-card="${sel.id}">기록 카드 저장 (PNG)</button>` + `<div class="grp">${esc(sel.name)}의 역사</div>` + (hist.length ? hist.map(e => `<div class="hist"><time>${e.year != null ? yearLabel(e.year) : ''}</time><div><b>${esc(e.title)}</b><p>${esc(e.text)}</p></div></div>`).join('') : '<p class="empty">아직 기록이 없습니다.</p>'));
    if (sel.alive) p.querySelector(`[data-nid="${sel.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
}
$('pane').onclick = e => {
  const cd = e.target.closest('[data-card]'); if (cd) { saveCard(+cd.dataset.card); return; }
  if (e.target.closest('[data-oracle]')) { logOracle = !logOracle; $('pane').scrollTop = 0; renderPane(); return; }
  const dp = e.target.closest('[data-dip]'); if (dp) { sim.civ.oracle(dp.dataset.dip, +dp.dataset.a, +dp.dataset.b); pumpLog(); renderPane(); return; }
  const nb = e.target.closest('[data-nid]'); if (nb) { nationSel = +nb.dataset.nid; renderPane(); return; }
  if (e.target.id === 'tree') { const r = e.target.getBoundingClientRect(), y = e.clientY - r.top; let b = null, bd = 9; for (const q of treeHits) { const d = Math.abs(q.y - y); if (d < bd && e.clientX - r.left >= q.x - 6) { bd = d; b = q; } } if (b) select(b.id); return; }
  const b = e.target.closest('[data-id]'); if (b && +b.dataset.id) select(+b.dataset.id);
};
$('tabs').onclick = e => { const t = e.target.dataset.t; if (!t) return; tab = t; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === t); $('pane').scrollTop = 0; renderPane(); };

/* ---------- 계통수: 살아 있는 종, 크게 번성했던 종과 그 조상만 ---------- */
function renderTree(p) {
  if (!sim.all.length) { p.innerHTML = '<p class="empty">첫 생명이 나타나면 여기에서 가지가 뻗기 시작합니다.</p>'; return; }
  const keep = new Set(), tips = sim.species.slice().sort((a, b) => b.level - a.level || b.total - a.total).slice(0, 60).concat(sim.all.filter(s => s.died && s.level === 3).sort((a, b) => b.peak - a.peak).slice(0, 25));
  if (selected) tips.push(sp(selected));
  for (let s of tips) while (s && !keep.has(s.id)) { keep.add(s.id); s = s.parent ? sp(s.parent) : null; }
  const kids = new Map(); let roots = []; for (const s of sim.all) if (keep.has(s.id)) { if (s.parent) { if (!kids.has(s.parent)) kids.set(s.parent, []); kids.get(s.parent).push(s); } else roots.push(s); }
  const line = new Set(); for (let s = selected ? sp(selected) : null; s; s = s.parent ? sp(s.parent) : null) line.add(s.id);
  // 한 줄에 "혈통" 하나: 부모가 끝난 뒤 이어진 자식은 새 줄을 쓰지 않는다
  const rows = [], y = new Map(); let free = [];
  const place = (s, want) => { let r = -1; for (let i = want; i < rows.length && i < want + 40; i++) if (rows[i] <= s.born) { r = i; break; } if (r < 0) { r = rows.length; rows.push(0); } rows[r] = (s.died || sim.t) + 25; y.set(s.id, r); };
  const order = sim.all.filter(s => keep.has(s.id)); for (const s of order) place(s, s.parent && y.has(s.parent) ? y.get(s.parent) : 0);
  const RH = 13, w = $('pane').clientWidth, h = rows.length * RH + 34, dpr = devicePixelRatio || 1;
  p.innerHTML = '<p class="treenote">가로는 시간, 왼쪽이 과거입니다. 밝은 선은 현존하는 종, 주황색은 고른 종의 조상입니다. 선을 클릭하면 자세히 볼 수 있습니다.</p>';
  const c = document.createElement('canvas'); c.id = 'tree'; c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px'; p.append(c);
  const g = c.getContext('2d'); g.scale(dpr, dpr); const t0 = roots[0].born - 20, X = t => 10 + Math.pow((t - t0) / (sim.t - t0 + 1), 1.6) * (w - 24), Y = s => 26 + y.get(s.id) * RH; treeHits = [];
  g.font = '11px "Malgun Gothic", sans-serif'; g.fillStyle = '#9db0ae'; for (let q = Math.ceil(t0 / 1000) * 1000; q < sim.t; q += 1000) { g.fillText(age(q), X(q) + 3, 12); g.fillStyle = '#2b3940'; g.fillRect(X(q), 0, 1, h); g.fillStyle = '#9db0ae'; }
  for (const pass of [0, 1]) for (const s of order) { const on = line.has(s.id); if (on !== !!pass) continue; const yy = Y(s), x1 = X(s.born), x2 = X(s.died || sim.t);
    g.strokeStyle = on ? '#f0b95a' : s.died ? '#52666b' : '#a9d8cf'; g.lineWidth = on ? 3 : 2; g.beginPath(); if (s.parent) g.moveTo(x1, Y(sp(s.parent))); else g.moveTo(x1, yy); g.lineTo(x1, yy); g.lineTo(Math.max(x2, x1 + 2), yy); g.stroke(); treeHits.push({ id: s.id, x: x1, y: yy }); }
}

/* ---------- 생물 상세 ---------- */
function ancestry(s) { const a = []; for (; s; s = s.parent ? sp(s.parent) : null) a.push(s); return a.reverse(); }
function select(id) { selected = id; dirty = true; showDetail(); setLayer(layer); renderPane(); }
function showDetail() {
  const d = $('detail'), s = selected ? sp(selected) : null; d.hidden = !s; if (!s) return;
  const line = ancestry(s), key = line.filter(a => a.gained.length || !a.parent);
  const food = SLOT_NAMES[s.slot], hab = s.hab > .66 ? '육지' : s.hab > .33 ? '물가' : '바다';
  d.innerHTML = `<div class="top"><div><h2>${esc(s.name)}</h2><p>${food}, ${hab}</p><p id="life"></p></div><button class="x" aria-label="닫기">닫기</button></div>
    ${s.level === 3 ? `<div class="bars">${[['크기', s.size], s.slot >= 5 && ['방어', s.armor], s.slot >= 5 && ['지능', s.brain]].filter(Boolean).map(([n, v]) => `<span>${n}</span><i style="width:${Math.min(100, v * 100)}%"></i>`).join('')}</div>` : ''}
    <p>살기 좋은 기온 ${(s.tOpt - s.tol).toFixed(0)}~${(s.tOpt + s.tol).toFixed(0)}°C, ${line.length}번째 세대의 종, 갈라져 나간 종 ${s.kids}</p>
    <ul class="path">${key.map(a => `<li>${age(a.born)} <button data-id="${a.id}">${esc(a.name)}</button><small>${esc(a.gained.join(', ') || '공통 조상')}</small></li>`).join('')}</ul>`;
  d.querySelector('.top').prepend(canv(s, 184)); updateLife();
}
function updateLife() { const s = selected ? sp(selected) : null, e = $('life'); if (s && e) e.textContent = s.died ? `${fmtYears(s.died - s.born)} 동안 살다 멸종. 원인: ${s.why}` : `${fmtYears(sim.t - s.born)}째 생존, 지구의 ${Math.max(1, Math.round(s.range / N * 100))}%에 분포`; }
$('detail').onclick = e => { if (e.target.closest('.x')) { selected = 0; dirty = true; showDetail(); setLayer(layer); renderPane(); } else { const b = e.target.closest('[data-id]'); if (b) select(+b.dataset.id); } };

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
  ended = kind; const d = $('end'), s = sim.sapient, done = sim.over;
  const big = sim.log.filter(e => e.type === 'mass').length, common = `<p>${sim.all.length.toLocaleString()}종이 태어나 ${sim.extinctCount.toLocaleString()}종이 사라졌습니다. 대멸종은 ${big}번, 당신의 개입은 ${sim.interventions}번이었습니다.</p>`;
  if (kind === 'sapient') {
    const line = ancestry(s), items = line.filter(a => a.gained.length || !a.parent).map(a => ({ t: a.born, x: a.parent ? `${a.name}이(가) ${a.gained.join(', ')}을(를) 얻음` : `공통 조상 ${a.name} 탄생` })).concat(sim.log.filter(e => e.type === 'mass').map(e => ({ t: e.t, x: `${e.title}에서 살아남음 (${(e.text.match(/원인: ([^.]+)/) || [])[1]})` }))).sort((a, b) => a.t - b.t);
    d.innerHTML = `<h2>이번 지구의 주인은 ${esc(s.kind)}</h2><p>지구 나이 ${age(s.born)} 년에 태어난 <b>${esc(josa(s.name + '이(가)'))}</b> 불을 피웠습니다.</p><ol>${items.map(i => `<li>${age(i.t)} 년: ${esc(josa(i.x))}</li>`).join('')}</ol>${common}<p>문명은 다음 단계에서 이어집니다.</p><div class="btns"><button class="go" data-a="new">새 지구 시작</button><button data-a="on">계속 지켜보기</button></div>`; d.prepend(canv(s, 260));
  } else { const c = sim.civ, top = c ? Math.max(0, ...c.list.map(x => x.tech)) : 0; const best = c && c.list.length ? c.list.slice().sort((a, b) => b.peak - a.peak)[0] : null, future = sim.log.filter(e => e.title && e.title.startsWith('[이후]')).length; const civLine = c ? `<p>${yearLabel(c.year)}까지 ${c.list.length}개 문명이 태어났고, 가장 높은 시대는 ${Civs.ERAS[top]}입니다.</p>` + (best ? `<p>가장 번성한 나라는 ${esc(best.name)}(최대 인구 ${Math.round(best.peak).toLocaleString()}명)입니다.</p>` : '') + (future ? `<p>서기 2000년 이후에도 ${future}개의 사건이 이어졌습니다.</p>` : '') : ''; d.innerHTML = `<h2>${esc(sim.log[sim.log.length - 1].title)}</h2><p>${s ? `${esc(s.name)}의 후손이 문명을 이뤘습니다.` : '이번 지구에서는 끝내 지성이 나타나지 않았습니다.'}</p>${civLine}${c ? timeline(c) : ''}${c ? futureHtml() + heroHtml() + wonderHtml() + achHtml() : ''}${common}<div class="btns"><button class="go" data-a="new">새 지구 시작</button><button data-a="on">기록 둘러보기</button></div>`; }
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
  $('age').textContent = `지구 나이 ${age(sim.t)} 년`; $('era').textContent = realEra(sim.t);
  const v = [['산소', sim.o2.toFixed(1) + '%'], ['평균 기온', sim.T.toFixed(0) + '°C'], ['얼음', Math.round(sim.ice * 100) + '%'], ['대멸종', (sim.massCount || 0) + '회']];
  $('stats').innerHTML = v.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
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
  if (now - paneAt > (tab === 'log' ? 900 : 2200) && (speed || !paneAt) && !sim.over || !paneAt) { paneAt = now; if (!$('pane').matches(':active')) renderPane(); updateLife(); }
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
