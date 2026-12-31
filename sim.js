/* 문명 시뮬레이션 엔진. 화면과 무관하며 브라우저와 Node 양쪽에서 동작한다.
   지형과 기후(태양, 이산화탄소, 화산, 얼음, 재해)를 계산하고, 인류 문명은 civ.js가 맡는다.
   지구의 탄생과 생명 진화는 다루지 않는다. 한 기후 단계 = 100년 (문명 틱 100번마다 한 번). */
(function (root) {
'use strict';
const W = 144, H = 72, N = W * H;   // 격자: 가로 144칸, 세로 72칸 (한 칸 약 2.5도)
// 조정 가능한 값. 기본값은 손으로 맞춘 값이다. 보정 도구가 params.js의 SIM_PARAMS로 덮어쓸 수 있다.
const DEFAULTS = { START: 578, SUN_BASE: -17.5, SUN_GAIN: 19.9, GHG_K: 11.4, WEATH_K: 12.1, VOLC_CO2: .0157, ASTEROID_RATE: 1 / 300, VOLC_RATE: 1 / 300 };
const P = Object.assign({}, DEFAULTS, (typeof SIM_PARAMS !== 'undefined' && SIM_PARAMS) || {});
const START = P.START;   // 기후 시계의 출발점 (태양이 밝아지는 정도를 정한다)
// 문명 모듈: 브라우저는 전역 Civs, Node 테스트는 require로 가져온다
function CivsClass() { return typeof Civs !== 'undefined' ? Civs : require('./civ.js').Civs; }

function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.norm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r());
  r.int = n => Math.floor(r() * n);
  r.pick = a => a[Math.floor(r() * a.length)];
  return r;
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// 동서가 이어지는 부드러운 잡음장
function noiseField(rng) {
  const G = 16, g = new Float32Array(G * G * G);
  for (let i = 0; i < g.length; i++) g[i] = rng() * 2 - 1;
  const at = (x, y, z) => g[((x & 15) * G + (y & 15)) * G + (z & 15)];
  const sm = t => t * t * (3 - 2 * t);
  const n3 = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(at(X, Y, Z), at(X + 1, Y, Z), u), l(at(X, Y + 1, Z), at(X + 1, Y + 1, Z), u), v),
      l(l(at(X, Y, Z + 1), at(X + 1, Y, Z + 1), u), l(at(X, Y + 1, Z + 1), at(X + 1, Y + 1, Z + 1), u), v), w);
  };
  const f = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = x / W * 6.2831853, lat = (y + .5) / H * Math.PI, r = Math.sin(lat);
    let s = 0, amp = 1, fr = 1.5;
    for (let o = 0; o < 4; o++) { s += amp * n3(Math.cos(a) * r * fr + 5, Math.cos(lat) * fr + 5, Math.sin(a) * r * fr + 5); amp *= .5; fr *= 2; }
    f[y * W + x] = s;
  }
  return f;
}

class Sim {
  constructor(seed, scenario) {
    this.seed = seed >>> 0;
    this.scenario = scenario || null;   // 시나리오 모드면 정해진 땅과 나라를 쓴다
    this.geo = this.scenario && typeof window !== 'undefined' && window.Scenarios ? window.Scenarios.geometry(this.scenario) : null;
    const rng = this.rng = makeRng(this.seed);
    this.t = START;                       // 기후 시계 (100년마다 한 칸)
    this.record = [];                     // 플레이어 개입 기록: [연도, 종류, 칸 또는 null]
    this.log = []; this.fields = [noiseField(rng), noiseField(rng), noiseField(rng), noiseField(rng)];
    this.driftPhase = rng() * 6;
    this.elev = new Float32Array(N); this.temp = new Float32Array(N); this.moist = new Float32Array(N);
    this.scar = new Float32Array(N);      // 운석 자국
    this.veg = new Float32Array(N);       // 식생 (0~1): 풀과 숲이 얼마나 덮었는지
    this.co2 = 1; this.T = 24; this.ice = 0;
    this.dim = 0; this.volc = 0; this.cooling = 0;
    this.energy = 30;
    this.lastShock = null; this.snow = false; this.over = false;
    this.interventions = 0; this.civ = null; this.endReason = '';
    this.updateGeography(); this.updateClimate(); this.plantCover();
    this.startHumans();
  }
  // 인류 문명의 시작: 기온이 알맞은 땅에 인류가 나타나고, 문명이 바로 시작한다
  startHumans() {
    let home = -1;
    for (let k = 0; k < 4000 && home < 0; k++) { const i = Math.floor(this.rng() * N); if (this.elev[i] > 0 && this.temp[i] > 5 && this.temp[i] < 25) home = i; }
    this.sapient = { id: 0, name: '인류', home: home < 0 ? 0 : home };
    new (CivsClass())(this);
  }
  // 식생: 물기와 기온으로 땅의 풀과 숲을 정한다
  plantCover() {
    for (let i = 0; i < N; i++) {
      if (this.elev[i] <= 0) { this.veg[i] = 0; continue; }
      const warm = clamp(1 - Math.abs(this.temp[i] - 20) / 35, 0, 1);
      this.veg[i] = clamp(this.moist[i] * warm * 1.1, 0, 1) * .9;
    }
  }
  add(type, title, text, level, sp, cell) {
    // 조사 이(가)·은(는)·을(를)은 글자 받침에 맞춰 고쳐 적는다
    const e = { t: this.t, type, title: josa(title), text: josa(text), level: level || 1, cell: cell === undefined ? -1 : cell, year: this.civ ? this.civ.year : null };
    this.log.push(e); return e;
  }

  /* ---------- 환경 ---------- */
  // 위도(0 = 적도, 1 = 극). 일반 판은 격자 줄로 정하고, 시나리오는 격자가 덮는 실제 위도를 쓴다
  latNorm(y) {
    const g = this.geo && this.geo.grid;
    if (!g) return Math.abs((y + .5) / H * 2 - 1);
    return Math.abs(g.lat1 - (y + .5) * (g.lat1 - g.lat0) / H) / 90;
  }
  updateGeography() {
    // 지각은 움직이지 않는다: 시작할 때 정한 땅 모양을 그대로 쓴다
    const f = this.fields, e = this.elev;
    const w = [Math.sin(this.driftPhase), Math.cos(this.driftPhase * .83), Math.sin(this.driftPhase * .47 + 1), Math.cos(this.driftPhase * .31 + 2)];
    for (let i = 0; i < N; i++) e[i] = w[0] * f[0][i] + w[1] * f[1][i] + w[2] * f[2][i] + w[3] * f[3][i];
    // 육지는 지구 면적의 약 60%
    const landFrac = .6;
    const s = Float32Array.from(e).sort(), sea = s[Math.floor(N * (1 - landFrac))], span = (s[N - 1] - sea) || 1, dep = (sea - s[0]) || 1;
    for (let i = 0; i < N; i++) e[i] = e[i] > sea ? Math.max(.001, (e[i] - sea) / span) : Math.min(-.001, (e[i] - sea) / dep);
    if (this.geo) for (let i = 0; i < N; i++) if (!Number.isNaN(this.geo.elev[i])) e[i] = this.geo.elev[i];   // 시나리오 구역의 땅과 바다는 정해진 모양을 따른다
    // 바다까지의 거리(내륙일수록 건조)
    const q = []; const dist = new Int16Array(N).fill(-1);
    for (let i = 0; i < N; i++) if (e[i] < 0) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h]; for (let k = 0; k < 4; k++) { const n = nb(i, k); if (n >= 0 && dist[n] < 0) { dist[n] = dist[i] + 1; q.push(n); } } }
    for (let i = 0; i < N; i++) {
      const y = (i / W) | 0, lat = this.latNorm(y);
      const belt = .55 + .4 * Math.cos(lat * Math.PI * 3);
      this.moist[i] = clamp(belt + .25 - dist[i] * .07 + f[3][i] * .25, 0, 1);
    }
    // 시나리오의 숲·사막은 습도를 따로 정한다
    if (this.geo && this.geo.moist) for (let i = 0; i < N; i++) if (!Number.isNaN(this.geo.moist[i])) this.moist[i] = this.geo.moist[i];
  }
  updateClimate() {
    const sun = P.SUN_BASE + P.SUN_GAIN * (this.t / 4540);                          // 태양은 서서히 밝아진다
    const target = 12 + sun + P.GHG_K * Math.log2(1 + this.co2) - this.ice * 13 - this.dim * 14 - this.cooling;
    this.T += (target - this.T) * .35;
    let frozen = 0; const T = this.T;
    for (let y = 0; y < H; y++) {
      const lat = this.latNorm(y), base = T + 11 - 38 * lat * lat;
      for (let x = 0; x < W; x++) { const i = y * W + x, e = this.elev[i]; const c = this.temp[i] = base - (e > 0 ? e * 16 : 0); if (c < -6) frozen++; }
    }
    this.ice = frozen / N;
  }
  updateAir() {
    let plant = 0, land = 0;
    for (let i = 0; i < N; i++) if (this.elev[i] > 0) { plant += this.veg[i]; land += this.veg[i]; }
    land /= N;
    // 이산화탄소: 화산이 공급하고, 풍화가 제거한다 (온도 조절 장치)
    const weather = Math.exp((this.T - 15) / P.WEATH_K) * (1 - this.ice * .85) * (1 + land * 1.0);
    this.co2 = clamp(this.co2 + P.VOLC_CO2 * (1 + this.volc * 14) - P.VOLC_CO2 * weather * Math.sqrt(this.co2), .02, 40);
    this.volc = Math.max(0, this.volc - .12); this.dim = Math.max(0, this.dim - .3);
    this.cooling = Math.max(0, this.cooling - .5);
    if (this.ice > .72 && !this.snow) { this.snow = true; this.shock('눈덩이 지구', 'cold'); this.add('climate', '눈덩이 지구', '얼음이 적도까지 덮었습니다. 화산가스가 충분히 쌓일 때까지 녹지 않습니다.', 3); }
    if (this.ice < .3 && this.snow) { this.snow = false; this.add('climate', '해빙', '쌓인 이산화탄소가 얼음을 녹였습니다.', 2); }
  }
  shock(name, kind) { this.lastShock = { t: this.t, name, kind }; }

  /* ---------- 재해와 개입 ---------- */
  asteroid(power, cell, byPlayer) {
    const c = cell === undefined ? this.rng.int(N) : cell;
    this.dim = Math.min(1.6, this.dim + power * 1.5); this.shock('소행성 충돌', 'impact');
    for (let i = 0; i < N; i++) if (cellDist(i, c) < 1 + power * 3) this.scar[i] = 1;
    this.add('impact', byPlayer ? '당신이 부른 운석이 떨어졌습니다' : power > .6 ? '거대 소행성 충돌' : '소행성 충돌', power > .6 ? '먼지가 하늘을 덮어 햇빛이 줄고 기온이 떨어집니다.' : '충돌 지점 주변이 검게 탔습니다.', power > .6 ? 3 : 2, null, c);
  }
  volcanism(power, byPlayer) {
    this.volc += power; this.shock('대규모 화산 폭발', 'heat');
    this.add('volcano', byPlayer ? '당신이 화산을 깨웠습니다' : '대규모 화산 폭발', '이산화탄소가 쏟아져 기온이 오릅니다.', power > .7 ? 3 : 2);
  }
  disasters() {
    const r = this.rng;
    if (r() < P.ASTEROID_RATE) this.asteroid(.2 + Math.pow(r(), 1.5) * .8);
    if (r() < P.VOLC_RATE) this.volcanism(.3 + r() * .9);
    if (r() < 1 / 900) { this.cooling += 9 + r() * 8; this.shock('급격한 한랭화', 'cold'); this.add('climate', '급격한 한랭화', '기온이 떨어지고 얼음이 넓어집니다.', 2); }
  }
  static get POWERS() {
    return {
      rain: { name: '비', cost: 15, range: 4.5, desc: '고른 곳에 비를 내려 가뭄을 풀고 농사를 돕습니다', target: true, civ: true },
      snow: { name: '눈', cost: 15, range: 4.5, desc: '고른 곳에 눈을 내려 한동안 추위를 줍니다', target: true, civ: true },
      storm: { name: '뇌우', cost: 25, range: 2.25, desc: '번개와 강풍으로 그 주변 마을에 피해를 줍니다', target: true, civ: true },
      typhoon: { name: '태풍', cost: 40, range: 5.25, desc: '고른 해안에 태풍을 보내 주변 마을을 덮칩니다', target: true, civ: true },
      patron: { name: '영웅 후원', cost: 25, desc: '그 나라의 영웅에게 힘을 실어 줍니다. 그의 다음 세 번의 행동이 더 잘 성공합니다', target: true, civ: true },
      innovate: { name: '혁신의 신탁', cost: 30, desc: '그 나라의 학자와 장인이 새 기술을 앞당겨 찾아냅니다', target: true, civ: true },
      rivalry: { name: '맞수의 신탁', cost: 30, desc: '그 나라의 영웅을 다른 나라 영웅과 맞서게 합니다', target: true, civ: true },
      cure: { name: '역병 퇴치', cost: 20, range: 4.5, desc: '고른 곳의 역병과 가뭄을 걷어내고, 100년 동안 병에 덜 걸리게 합니다', target: true, civ: true },
      caravan: { name: '떠돌이 상인단', cost: 25, desc: '그 나라와 가장 가까운 이웃 나라 사이에 교역로를 엽니다', target: true, civ: true },
      prophecy: { name: '예언', cost: 30, desc: '그 나라의 앞날을 점칩니다. 이웃과 맞선 나라는 전쟁을, 아니면 평화를 예언받아 다음 노선이 그쪽으로 기웁니다', target: true, civ: true }
    };
  }
  intervene(kind, cell) {
    const p = Sim.POWERS[kind]; if (!p || this.energy < p.cost || this.over || (p.target && !(cell >= 0))) return false;
    if (kind === 'patron' && (!this.civ || !this.civ.patronTarget(cell))) return false;  // 후원할 영웅이 없으면 개입력을 쓰지 않는다
    if (kind === 'rivalry' && (!this.civ || !this.civ.rivalryTarget(cell))) return false;  // 맞설 상대가 없으면 쓰지 않는다
    if (kind === 'innovate' && (!this.civ || this.civ.owner[cell] === 0)) return false;
    if (kind === 'prophecy' && (!this.civ || this.civ.owner[cell] === 0)) return false;
    if (kind === 'caravan' && (!this.civ || !this.civ.caravanTarget(cell))) return false;  // 길을 낼 이웃이 없으면 쓰지 않는다
    this.energy -= p.cost; this.interventions++;
    // 다시 보기(재생)를 위해 개입을 연도와 함께 기록한다. 기록만으로 같은 시드의 판을 똑같이 되살린다.
    this.record.push([this.civ.year, kind, cell === undefined ? null : cell]);
    const out = this.civ.power(kind, cell);
    if (out !== false && this.civ.reactTo) this.civ.reactTo(kind, cell);  // 성공한 개입에 나라가 반응한다 (재현에도 그대로 나온다)
    return out;
  }

  /* ---------- 진행 ---------- */
  // 문명 틱 10년마다 호출된다. 100년마다 기후가 한 번 움직인다.
  step() {
    if (this.over) return;
    this.civ.tick();
    if (this.civ.year % 100 === 0) this.climateStep();
  }
  climateStep() {
    this.t++;
    this.disasters(); this.updateClimate();
    this.plantCover();
    this.updateAir();
  }
}
// '새이(가)' -> '새가': 앞 글자의 받침에 맞춰 조사를 고른다
function josa(s) { return s.replace(/(.)(이\(가\)|은\(는\)|을\(를\))/g, (_, c, j) => { const k = c.charCodeAt(0) - 0xAC00; return c + (k >= 0 && k < 11172 && k % 28 ? j[0] : j[2]); }); }
function nb(i, k) { const x = i % W, y = (i / W) | 0; if (k === 0) return y * W + (x + 1) % W; if (k === 1) return y * W + (x + W - 1) % W; if (k === 2) return y > 0 ? i - W : -1; return y < H - 1 ? i + W : -1; }
function cellDist(a, b) { let dx = Math.abs(a % W - b % W); if (dx > W / 2) dx = W - dx; const dy = ((a / W) | 0) - ((b / W) | 0); return Math.sqrt(dx * dx + dy * dy); }

const api = { Sim, W, H, N, START, DEFAULTS, P, cellDist, josa };
if (typeof module !== 'undefined') module.exports = api; else root.EvoSim = api;
})(typeof self !== 'undefined' ? self : this);
