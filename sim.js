/* 진화 시뮬레이션 엔진. 화면과 무관하며 브라우저와 Node 양쪽에서 동작한다.
   한 스텝 = 100만 년. 개체가 아니라 "종의 칸별 개체 밀도"를 계산한다. */
(function (root) {
'use strict';
const W = 72, H = 36, N = W * H;
// 조정 가능한 값. 기본값은 지금까지 손으로 맞춘 값이다. 보정 도구(tools/calibrate.py)가 params.js의 SIM_PARAMS로 덮어쓸 수 있다.
const DEFAULTS = { START: 540, END: 5600, SAPIENT_BRAIN: .8, THR: .008, SUN_BASE: -19, SUN_GAIN: 21, GHG_K: 15, WEATH_K: 13, VOLC_CO2: .022, O2_RELAX: .012, O2_MIC: 17, O2_PLANT: 26, O2_LAND: 55, SPEC_RATE: 1, ASTEROID_RATE: 1 / 300, VOLC_RATE: 1 / 300 };
const P = Object.assign({}, DEFAULTS, (typeof SIM_PARAMS !== 'undefined' && SIM_PARAMS) || {});
const NO_LIFE = true;  // 생명의 진화를 건너뛰고 인류 문명부터 시작한다 (동식물은 만들지 않고, 식생은 기후로 정한다)
const START = P.START, END = P.END;          // 지구 나이(백만 년)
const SAPIENT_BRAIN = P.SAPIENT_BRAIN;  // 지성 출현 뇌 기준
// 문명 모듈: 브라우저는 전역 Civs, Node 테스트는 require로 가져온다
function CivsClass() { return typeof Civs !== 'undefined' ? Civs : require('./civ.js').Civs; }
const SLOT_CAP = [6, 14, 30, 10, 12, 38, 26], THR = P.THR;   // 자리별 종 수 한도
// 생태 자리: 같은 자리의 종끼리만 직접 경쟁한다
const SLOT = { CHEMO: 0, MPHOTO: 1, PLANT: 2, DECOMP: 3, MHET: 4, HERB: 5, CARN: 6 };
const SLOT_NAMES = ['화학합성 미생물', '광합성 미생물', '식물·해조', '분해자', '포식성 미생물', '초식·여과 동물', '육식 동물'];
const PLAN_NAMES = { soft: '연체형', arthro: '절지형', verte: '척추형', radial: '방사형' };

function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.norm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r());
  r.int = n => Math.floor(r() * n);
  r.pick = a => a[Math.floor(r() * a.length)];
  return r;
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const DRIFT_CM_PER_YEAR = 2.5;            // 대륙이 1년에 움직이는 실제 거리 (약 2.5cm)
const CELL_KM = 40075 / 72;               // 지도의 한 칸이 나타내는 실제 거리 (지구 둘레 40,075km를 72칸으로 나눔)
// 지도 격자를 소수점 위치에서 읽는다 (가로는 이어지고, 세로는 극에서 멈춘다)
function sampleField(f, x, y) {
  x = ((x % W) + W) % W; y = clamp(y, 0, H - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = (x0 + 1) % W, y1 = Math.min(y0 + 1, H - 1), tx = x - x0, ty = y - y0;
  return (f[y0 * W + x0] * (1 - tx) + f[y0 * W + x1] * tx) * (1 - ty) + (f[y1 * W + x0] * (1 - tx) + f[y1 * W + x1] * tx) * ty;
}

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

const SYL = '가나다라마바사아자카타파하고노도로모보소오조코토포루무부수우쿠투리미비시이키티피레네메베세에케테델란벨칸론멜린솔탄켈'.split('');

function describe(t) { // 형질 -> 분류 이름
  const land = t.hab > .66, mid = t.hab > .33;
  if (t.level === 1) return t.slot === SLOT.CHEMO ? '고세균' : t.slot === SLOT.MPHOTO ? '남세균' : '세균';
  if (t.level === 2) return t.slot === SLOT.MPHOTO ? '미세조류' : t.slot === SLOT.DECOMP ? '점균' : '원생생물';
  if (t.slot === SLOT.PLANT) return !mid ? '해조' : t.flower ? (t.size > .55 ? '꽃나무' : '꽃풀') : t.vascular ? (t.size > .5 ? '나무' : '고사리') : '이끼';
  if (t.slot === SLOT.DECOMP) return land ? '버섯' : '균류';
  if (t.plan === 'radial') return t.slot === SLOT.CARN ? '해파리' : '산호';
  if (t.plan === 'arthro') return land ? (t.fly ? '날벌레' : t.slot === SLOT.CARN ? '거미' : '곤충') : t.size > .5 ? '바다전갈' : '갑각류';
  if (t.plan === 'soft') return land ? '민달팽이' : t.brain > .35 ? '문어' : t.armor > .5 ? '조개' : '연체류';
  if (!mid) return t.warm ? '고래' : '어류';
  if (!land) return t.warm ? '물범' : '양서류';
  if (t.fly) return t.warm ? '새' : '익룡';
  return t.warm ? '짐승' : t.size > .75 ? '공룡' : '파충류';
}

class Sim {
  constructor(seed) {
    this.seed = seed >>> 0;
    const rng = this.rng = makeRng(this.seed);
    this.t = START;
    this.species = []; this.all = []; this.nextId = 1;
    this.names = new Set(); this.log = []; this.history = []; this.first = {};
    this.fields = [noiseField(rng), noiseField(rng), noiseField(rng), noiseField(rng)];
    this.driftPhase = rng() * 6;
    this.elev = new Float32Array(N); this.temp = new Float32Array(N); this.moist = new Float32Array(N);
    this.coast = new Float32Array(N); this.scar = new Float32Array(N);
    this.nearSea = new Float32Array(N);
    this.K = Array.from({ length: 7 }, () => new Float32Array(N));
    this.sumW = Array.from({ length: 7 }, () => new Float32Array(N));
    this.bio = Array.from({ length: 7 }, () => new Float32Array(N));
    this.o2 = 0; this.co2 = 1; this.iron = 1; this.T = 24; this.ice = 0;
    this.dim = 0; this.anoxia = 0; this.uv = 0; this.volc = 0; this.cooling = 0;
    this.compAvg = new Float32Array(7);
    this.energy = 30; this.refuges = []; this.boosts = [];
    this.lastShock = null; this.massCooldown = 0; this.snow = false; this.sapient = null; this.over = false;
    this.extinctCount = 0; this.interventions = 0; this.civ = null; this.endReason = '';
    this.originTime = START + 60 + rng() * 450;
    this.updateGeography(); this.updateClimate();
    if (NO_LIFE) this.startHumans();
    this.add('world', '원시지구의 바다가 식었습니다', '여기까지는 실제 지구와 같은 역사입니다. 이제부터는 아무도 결과를 모릅니다.', 2);
  }
  // 인류 문명의 시작: 기온이 알맞은 땅에 인류가 나타나고, 문명이 바로 시작한다
  startHumans() {
    this.noLife = true;
    this.updateGeography(); this.updateClimate();  // 육지 비율을 새 규칙으로 다시 정한다
    let home = -1;
    for (let k = 0; k < 4000 && home < 0; k++) { const i = Math.floor(this.rng() * N); if (this.elev[i] > 0 && this.temp[i] > 5 && this.temp[i] < 25) home = i; }
    this.sapient = { id: 0, name: '인류', home: home < 0 ? 0 : home };
    this.plantCover();
    new (CivsClass())(this);
  }
  // 식생: 생명의 진화 없이, 물기와 기온으로 땅의 풀과 숲만 그린다
  plantCover() {
    const b = this.bio;
    for (let k = 0; k < 7; k++) b[k].fill(0);
    for (let i = 0; i < N; i++) {
      if (this.elev[i] <= 0) continue;
      const warm = clamp(1 - Math.abs(this.temp[i] - 20) / 35, 0, 1);
      b[2][i] = clamp(this.moist[i] * warm * 1.1, 0, 1) * .9;
    }
  }
  add(type, title, text, level, sp, cell) {
    const e = { t: this.t, type, title: josa(title), text: josa(text), level: level || 1, sp: sp ? sp.id : 0, cell: cell === undefined ? -1 : cell, year: this.civ ? this.civ.year : null };
    this.log.push(e); return e;
  }

  /* ---------- 환경 ---------- */
  updateGeography() {
    const f = this.fields, e = this.elev;
    if (this.noLife) {
      // 지각 이동 (실제 속도): 대륙은 1년에 약 2.5cm 움직인다. 문명 연도만큼 각 지각 조각을 그 방향으로 밀어 땅을 다시 그린다.
      const yrs = this.civ ? this.civ.year + 6000 : 0;   // 문명 시작(기원전 6000년)부터 흐른 햇수
      const perYr = DRIFT_CM_PER_YEAR * 1e-5 / CELL_KM;   // 칸 단위로 바꾼 1년 이동 거리 (1cm = 0.00001km)
      const weights = [Math.sin(this.driftPhase), Math.cos(this.driftPhase * .83), Math.sin(this.driftPhase * .47 + 1), Math.cos(this.driftPhase * .31 + 2)];
      for (let i = 0; i < N; i++) e[i] = 0;
      for (let k = 0; k < 4; k++) {
        const ang = this.driftPhase + k * 1.7, dx = Math.cos(ang) * perYr * yrs, dy = Math.sin(ang) * perYr * yrs;
        for (let i = 0; i < N; i++) e[i] += weights[k] * sampleField(f[k], (i % W) - dx, ((i / W) | 0) - dy);
      }
    } else {
      const p = this.driftPhase + (this.t - START) / 260;
      const a = Math.sin(p), b = Math.cos(p * .83), c = Math.sin(p * .47 + 1), d = Math.cos(p * .31 + 2);
      for (let i = 0; i < N; i++) e[i] = f[0][i] * a + f[1][i] * b + f[2][i] * c + f[3][i] * d;
    }
    // 육지 비율: 문명 단계에서는 육지가 지구 면적의 약 75%를 차지한다 (예전 생명 단계 공식은 처음에 바다가 95%였다)
    const landFrac = this.noLife ? .75 : clamp(.05 + (this.t - START) / 2500 * .27, .05, .32);
    const s = Float32Array.from(e).sort(), sea = s[Math.floor(N * (1 - landFrac))], span = (s[N - 1] - sea) || 1, dep = (sea - s[0]) || 1;
    for (let i = 0; i < N; i++) e[i] = e[i] > sea ? Math.max(.001, (e[i] - sea) / span) : Math.min(-.001, (e[i] - sea) / dep);
    // 바다까지의 거리(내륙일수록 건조)
    const q = []; const dist = new Int16Array(N).fill(-1);
    for (let i = 0; i < N; i++) if (e[i] < 0) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h]; for (let k = 0; k < 4; k++) { const n = nb(i, k); if (n >= 0 && dist[n] < 0) { dist[n] = dist[i] + 1; q.push(n); } } }
    for (let i = 0; i < N; i++) {
      const y = (i / W) | 0, lat = Math.abs((y + .5) / H * 2 - 1);
      const belt = .55 + .4 * Math.cos(lat * Math.PI * 3);
      this.moist[i] = clamp(belt + .25 - dist[i] * .07 + f[3][i] * .25, 0, 1);
      this.coast[i] = e[i] < 0 ? clamp(1 + e[i] * 1.9, .22, 1) : 1;
    }
  }
  updateClimate() {
    const sun = P.SUN_BASE + P.SUN_GAIN * (this.t / 4540);                          // 태양은 서서히 밝아진다
    const target = 12 + sun + P.GHG_K * Math.log2(1 + this.co2) + this.methane() - this.ice * 13 - this.dim * 14 - this.cooling;
    this.T += (target - this.T) * .35;
    let frozen = 0; const T = this.T;
    for (let y = 0; y < H; y++) {
      const lat = Math.abs((y + .5) / H * 2 - 1), base = T + 11 - 38 * lat * lat;
      for (let x = 0; x < W; x++) { const i = y * W + x, e = this.elev[i]; const c = this.temp[i] = base - (e > 0 ? e * 16 : 0); if (c < -6) frozen++; }
    }
    this.ice = frozen / N;
  }
  methane() { return 11 * clamp(1 - this.o2 / 1.2, 0, 1); }
  updateAir() {
    const b = this.bio; let mic = 0, plant = 0, land = 0;
    for (let i = 0; i < N; i++) { mic += b[1][i]; plant += b[2][i]; if (this.elev[i] > 0) land += b[2][i]; }
    mic /= N; plant /= N; land /= N;
    this.photo = mic + plant;
    if (this.iron > 0) this.iron -= mic * .0075;                      // 바다의 철이 산소를 먼저 소비
    const eq = this.iron > 0 ? .02 : clamp(mic * P.O2_MIC + plant * P.O2_PLANT + land * P.O2_LAND, 0, 36);
    this.o2 += (eq - this.o2) * P.O2_RELAX;
    if (this.anoxia > 0) { this.o2 *= 1 - .05 * this.anoxia; this.anoxia = Math.max(0, this.anoxia - .12); }
    // 이산화탄소: 화산이 공급, 풍화와 광합성이 제거(온도 조절 장치)
    const weather = Math.exp((this.T - 15) / P.WEATH_K) * (1 - this.ice * .85) * (1 + land * 1.0);
    this.co2 = clamp(this.co2 + P.VOLC_CO2 * (1 + this.volc * 14) - P.VOLC_CO2 * weather * Math.sqrt(this.co2) - this.photo * .006 * this.co2, .02, 40);
    this.volc = Math.max(0, this.volc - .12); this.dim = Math.max(0, this.dim - .3); this.uv = Math.max(0, this.uv - .25);
    this.cooling = Math.max(0, this.cooling - .5);
    if (this.ice > .72 && !this.snow) { this.snow = true; this.shock('눈덩이 지구', 'cold'); this.add('climate', '눈덩이 지구', '얼음이 적도까지 덮었습니다. 화산가스가 충분히 쌓일 때까지 녹지 않습니다.', 3); }
    if (this.ice < .3 && this.snow) { this.snow = false; this.add('climate', '해빙', '쌓인 이산화탄소가 얼음을 녹였습니다. 빈 바다가 새로운 생명을 기다립니다.', 2); }
    if (!this.first.goe && this.o2 > .6) { this.first.goe = this.t; this.shock('산소 대폭발', 'o2'); this.add('air', '산소 대폭발', '바다의 철이 모두 녹슬고 산소가 대기로 새어 나옵니다. 산소를 못 견디는 미생물에게는 독입니다.', 3); }
  }
  shock(name, kind) { this.lastShock = { t: this.t, name, kind }; }

  /* ---------- 재해와 개입 ---------- */
  kill(prob, center, radius) {
    // 큰 동물과 넓게 퍼지지 못한 종일수록 피해가 크다
    for (const s of this.species) {
      const vul = clamp(prob * (.35 + s.size * .95 + (s.level === 1 ? -.32 : 0) - (s.slot === SLOT.DECOMP ? .25 : 0)) + this.rng.norm() * .12, 0, .97), doomed = this.rng() < vul;
      for (let i = 0; i < N; i++) if (s.pop[i] > 0 && !this.safe(i)) {
        if (center !== undefined && cellDist(i, center) < radius) s.pop[i] = 0;
        else if (doomed || this.rng() < vul) s.pop[i] = 0;
      }
    }
  }
  safe(i) { for (const r of this.refuges) if (cellDist(i, r.cell) <= 5) return true; return false; }
  asteroid(power, cell, byPlayer) {
    const c = cell === undefined ? this.rng.int(N) : cell;
    this.dim = Math.min(1.6, this.dim + power * 1.5); this.shock('소행성 충돌', 'impact'); this.kill(power * .8, c, 2 + power * 5);
    for (let i = 0; i < N; i++) if (cellDist(i, c) < 1 + power * 3) this.scar[i] = 1;
    this.add('impact', byPlayer ? '당신이 부른 운석이 떨어졌습니다' : power > .6 ? '거대 소행성 충돌' : '소행성 충돌', power > .6 ? '먼지가 하늘을 덮어 광합성이 멈춥니다. 몸집이 큰 동물부터 굶주립니다.' : '충돌 지점 주변의 생명이 사라졌습니다.', power > .6 ? 3 : 2, null, c);
  }
  volcanism(power, byPlayer) {
    this.volc += power; this.anoxia += power * .9; this.shock('대규모 화산 폭발', 'heat'); this.kill(power * .6);
    this.add('volcano', byPlayer ? '당신이 화산을 깨웠습니다' : '대규모 화산 폭발', '이산화탄소가 쏟아져 기온이 오르고 바다의 산소가 줄어듭니다.', power > .7 ? 3 : 2);
  }
  disasters() {
    const r = this.rng;
    if (r() < P.ASTEROID_RATE) this.asteroid(.2 + Math.pow(r(), 1.5) * .8);
    if (r() < P.VOLC_RATE) this.volcanism(.3 + r() * .9);
    if (r() < 1 / 900) { this.cooling += 9 + r() * 8; this.shock('급격한 한랭화', 'cold'); this.add('climate', '급격한 한랭화', '기온이 떨어지고 얼음이 넓어집니다.', 2); }
    if (r() < 1 / 2000 && this.o2 > 1) { this.uv = 1.5; this.shock('감마선 폭발', 'uv'); this.kill(.4); this.add('impact', '감마선 폭발', '가까운 별의 폭발이 오존층을 벗겨냈습니다. 육지와 얕은 바다가 위험합니다.', 3); }
  }
  static get POWERS() {
    return {
      warm: { name: '온난화', cost: 25, desc: '이산화탄소를 늘려 지구를 덥힙니다', evo: true },
      cool: { name: '한랭화', cost: 25, desc: '화산재로 햇빛을 가려 지구를 식힙니다', evo: true },
      mutate: { name: '돌연변이 비', cost: 30, desc: '지도에서 고른 지역의 종 분화를 2천만 년간 촉진합니다', target: true, evo: true },
      refuge: { name: '피난처', cost: 35, desc: '고른 지역을 4천만 년간 재해로부터 보호합니다', target: true, evo: true },
      meteor: { name: '운석', cost: 60, desc: '고른 곳에 운석을 떨어뜨립니다. 되돌릴 수 없습니다', target: true, evo: true },
      rain: { name: '비', cost: 15, desc: '고른 곳에 비를 내려 가뭄을 풀고 농사를 돕습니다', target: true, civ: true },
      snow: { name: '눈', cost: 15, desc: '고른 곳에 눈을 내려 한동안 추위를 줍니다', target: true, civ: true },
      storm: { name: '뇌우', cost: 25, desc: '번개와 강풍으로 그 주변 마을에 피해를 줍니다', target: true, civ: true },
      typhoon: { name: '태풍', cost: 40, desc: '고른 해안에 태풍을 보내 주변 마을을 덮칩니다', target: true, civ: true },
      warmLocal: { name: '국지 가열', cost: 25, desc: '고른 지역의 기온을 200년간 높입니다', target: true, civ: true },
      coolLocal: { name: '국지 냉각', cost: 25, desc: '고른 지역의 기온을 200년간 낮춥니다', target: true, civ: true }
    };
  }
  intervene(kind, cell) {
    const p = Sim.POWERS[kind]; if (!p || this.energy < p.cost || this.over || (p.target && !(cell >= 0))) return false;
    if ((p.civ && !this.civ) || (p.evo && this.civ)) return false;  // 문명 전후에 쓸 수 있는 능력이 다르다
    this.energy -= p.cost; this.interventions++;
    if (p.civ) return this.civ.power(kind, cell);
    if (kind === 'warm') { this.co2 = Math.min(40, this.co2 * 1.5 + .15); this.shock('당신의 온난화', 'heat'); this.add('god', '당신이 지구를 덥혔습니다', '온실가스가 늘었습니다.', 2); }
    if (kind === 'cool') { this.cooling += 9; this.shock('당신의 한랭화', 'cold'); this.add('god', '당신이 지구를 식혔습니다', '하늘이 재로 흐려졌습니다.', 2); }
    if (kind === 'mutate') { this.boosts.push({ cell, until: this.t + 20 }); this.add('god', '돌연변이 비를 내렸습니다', '이 지역의 생명이 빠르게 갈라집니다.', 2, null, cell); }
    if (kind === 'refuge') { this.refuges.push({ cell, until: this.t + 40 }); this.add('god', '피난처를 만들었습니다', '이 지역은 재해를 피해갑니다.', 2, null, cell); }
    if (kind === 'meteor') this.asteroid(.6, cell, true);
    return true;
  }

  /* ---------- 생명 ---------- */
  makeSpecies(tr, parent) {
    const s = Object.assign({}, tr);
    s.id = this.nextId++; s.parent = parent ? parent.id : 0; s.born = this.t; s.died = 0; s.pop = new Float32Array(N); s.w = new Float32Array(N); s.f = new Float32Array(N);
    s.total = 0; s.peak = 0; s.range = 0; s.kids = 0; s.why = null; s.home = 0; s.gen = parent ? parent.gen + 1 : 0; s.gained = s.gained || [];
    s.kind = describe(s);
    const r = this.rng, root = parent ? parent.root : r.pick(SYL);
    s.root = parent && parent.kind !== s.kind ? r.pick(SYL) : root;
    const stem = s.root + r.pick(SYL); let nm = stem + ' ' + s.kind;
    for (let k = 0; this.names.has(nm) && k < 60; k++) nm = stem + r.pick(SYL) + (k > 20 ? r.pick(SYL) : '') + ' ' + s.kind;
    this.names.add(nm); s.name = nm;
    s.hue = parent ? (parent.hue + r.norm() * 14 + 360) % 360 : r() * 360;
    this.species.push(s); this.all.push(s); if (parent) parent.kids++;
    return s;
  }
  origin() {
    const r = this.rng, spots = []; for (let i = 0; i < N; i++) if (this.elev[i] < 0) spots.push(i);
    const c = r.pick(spots);
    const s = this.makeSpecies({ level: 1, slot: SLOT.CHEMO, hab: 0, tOpt: this.temp[c], tol: 17, dry: .6, size: 0, armor: 0, brain: 0, comp: 0, warm: false, fly: false, vascular: false, flower: false, plan: '' }, null);
    s.pop[c] = .3; s.home = c; s.total = .3; this.first.life = this.t;
    this.add('life', '최초의 생명', '바다 밑 열수구 근처에서 스스로를 복제하는 분자가 막에 싸였습니다. 모든 생명의 조상입니다.', 3, s, c);
  }
  capacity() {
    const K = this.K, b = this.bio, dark = clamp(1 - this.dim, 0.03, 1), complexO2 = clamp(this.o2 / 6, 0, 1);
    for (let i = 0; i < N; i++) {
      const e = this.elev[i], sea = e < 0, tc = this.temp[i], warm = clamp((tc + 8) / 26, 0, 1);
      const light = (sea ? this.coast[i] : .15 + this.moist[i] * .95) * warm * dark * (1 - this.scar[i]);
      K[0][i] = sea ? .18 : .03;
      K[1][i] = light * (sea ? .55 : .06) + (sea ? .012 : 0);
      K[2][i] = light * (sea ? .4 : 1);
      const veg = b[1][i] * .6 + b[2][i], all = veg + b[5][i];
      K[3][i] = .03 + all * .35;
      K[4][i] = (b[0][i] + b[1][i]) * .45;
      K[5][i] = veg * .5 * complexO2 + (sea ? b[4][i] * .15 : 0);
      K[6][i] = b[5][i] * .42 * complexO2;
      if (this.scar[i] > 0) this.scar[i] = Math.max(0, this.scar[i] - .12);
    }
  }
  fitness(s) {
    const f = s.f, p = s.pop, inv = 1 / (s.tol * 2), o2 = this.o2, tr = s.slot;
    let o;                                                             // 산소 적합도
    if (s.level === 1) o = tr === SLOT.CHEMO ? 1 : 1; else { const need = s.level === 2 ? .5 : (tr === SLOT.PLANT ? 1 : 2.2 + s.size * 9 + s.brain * 5 + (s.warm ? 1.5 : 0)); o = clamp(o2 / need, 0, 1); }
    if (tr === SLOT.CHEMO) o = 1 / (1 + o2 * .05);
    const seaFit = clamp(1.25 - s.hab * 1.25, 0, 1), ozone = clamp(o2 / 5, .12, 1) * (1 - clamp(this.uv, 0, .85));
    const landFit = s.level === 3 ? clamp(s.hab * 1.3 - .28, 0, 1) * ozone : .3;
    // 진화한 정도(붉은 여왕): 같은 자리의 평균보다 뒤처지면 밀려난다
    const rel = clamp(1 + (s.comp - this.compAvg[tr]) * .9, .25, 1.8);
    const carnB = this.bio[6], def = tr === SLOT.HERB ? .55 * (1 - Math.max(s.armor, s.size * .7, s.brain * .7, s.fly ? .6 : 0)) : 0;
    const cost = 1 + (s.level === 2 ? .12 : 0) - s.brain * .1 - s.armor * .06 - (s.warm ? .07 : 0) + s.brain * (tr >= 5 ? .16 : 0) + (tr === 6 ? s.size * .12 : 0) + (s.vascular ? .15 : 0) + (s.flower ? .15 : 0);
    const base = o * cost * rel;
    let sT = 0, sF = 0, sD = 0, sK = 0, sum = 0; const Ks = this.K[tr], W2 = this.sumW[tr], w = s.w, dryTol = s.vascular || s.level < 3 ? .8 : .55;
    for (let i = 0; i < N; i++) {
      const pi = p[i]; if (pi <= 0) { w[i] = 0; continue; }
      let d = (this.temp[i] - s.tOpt) * inv; d = 1 - d * d; const tf = d > 0 ? d * d : 0;
      let h; if (this.elev[i] < 0) h = seaFit; else { let m = (this.moist[i] - s.dry) / dryTol; m = 1 - m * m; h = m > 0 ? landFit * m : 0; }
      const pr = def > 0 ? 1 - def * clamp(carnB[i] * 5, 0, 1) : 1;
      const v = tf * h * base * pr; f[i] = v;
      const v2 = v * v; const ww = v2 * v * Math.sqrt(pi); w[i] = ww; W2[i] += ww;
      sum += pi; sT += tf * pi; sF += h * pi; sD += pr * pi; sK += Math.min(1, Ks[i] * 8) * pi;
    }
    if (sum > 0) s.stat = { temp: sT / sum, hab: sF / sum, pred: sD / sum, food: sK / sum, o2: o, rel };
  }
  grow() {
    for (let k = 0; k < 7; k++) this.sumW[k].fill(0);
    for (const s of this.species) this.fitness(s);
    for (let k = 0; k < 7; k++) this.bio[k].fill(0);
    const r = this.rng;
    for (const s of this.species) {
      const p = s.pop, f = s.f, w = s.w, K = this.K[s.slot], SW = this.sumW[s.slot], B = this.bio[s.slot], thr = s.slot === 6 ? THR * .35 : s.slot === 5 ? THR * .6 : THR;
      let tot = 0, range = 0, best = 0, home = 0;
      for (let i = 0; i < N; i++) {
        let v = p[i]; if (v <= 0) continue;
        const tg = SW[i] > 0 ? K[i] * Math.min(f[i], 1.3) * w[i] / SW[i] : 0;
        v += (tg - v) * .4; if (v < thr) { p[i] = 0; continue; }
        p[i] = v; tot += v; range++; B[i] += v; if (v > best) { best = v; home = i; }
      }
      s.total = tot; s.range = range; if (tot > s.peak) s.peak = tot; if (range) s.home = home;
      // 확산
      if (range) {
        const k = r.int(4), seed = thr * 2.2, mob = s.fly ? 1 : s.level === 1 ? .8 : .55;
        for (let i = 0; i < N; i++) if (p[i] > seed && r() < mob) { const n = nb(i, k); if (n >= 0 && p[n] === 0) p[n] = -seed; }
        for (let i = 0; i < N; i++) if (p[i] < 0) p[i] = -p[i];
        if (r() < (s.fly ? .1 : .012)) { const n = r.int(N); if (p[n] === 0 && cellDist(n, s.home) < (s.fly ? 26 : 13)) p[n] = seed * 2; }  // 바다를 건너는 우연
      }
    }
  }
  reap() {
    for (let j = this.species.length - 1; j >= 0; j--) {
      const s = this.species[j]; if (s.range > 0) { s.last = s.stat; continue; }
      s.died = this.t; s.why = this.cause(s); this.species.splice(j, 1); this.extinctCount++;
      s.pop = s.w = s.f = null;
      if (s.level === 3 && s.peak > 25 && (!s.ousted || s.kids > 8)) this.add('death', `${s.name} 멸종`, `${this.span(s)} 동안 번성했습니다. 원인: ${s.why}`, 1, s);
    }
  }
  span(s) { return fmtYears((s.died || this.t) - s.born); }
  cause(s) {
    if (s.ousted) return '새로운 종에게 밀림';
    const k = this.lastShock; if (k && this.t - k.t <= 6) return k.name;
    const v = s.last || s.stat; if (!v) return '정착 실패';
    const list = [[v.temp, this.T < s.tOpt - 4 ? '추워진 기후' : '더워진 기후'], [v.o2, '산소 부족'], [v.food, '먹이 부족'], [v.pred, '포식자의 증가'], [v.hab, '서식지 상실'], [v.rel, '더 진화한 경쟁자에게 밀림']];
    list.sort((a, b) => a[0] - b[0]); return list[0][0] < .8 ? list[0][1] : '경쟁에서 밀림';
  }
  speciate() {
    const r = this.rng, n = this.species.length, cnt = [0, 0, 0, 0, 0, 0, 0];
    for (const s of this.species) cnt[s.slot]++;
    for (let j = 0; j < n; j++) {
      const s = this.species[j]; if (s.range < 3 || this.t - s.born < 4) continue;
      const room = clamp(1.05 - cnt[s.slot] / SLOT_CAP[s.slot], .3, 1);
      const boosted = this.boosts.some(b => cellDist(b.cell, s.home) < 9 || s.pop[b.cell] > 0);
      const rate = (s.level === 1 ? .009 : s.level === 2 ? .032 : .05) * P.SPEC_RATE * room * (boosted ? 6 : 1) * (.4 + Math.min(1.2, s.range / 150));
      if (r() < rate) this.branch(s, boosted);
    }
  }
  branch(s, boosted) {
    const r = this.rng, big = boosted ? 1.5 : 1;
    // 분포 지역 중 한 곳이 고립되어 새 종이 된다
    let c = s.home; for (let k = 0; k < 40; k++) { const i = r.int(N); if (s.pop[i] > 0) { c = i; break; } }
    const t = { level: s.level, slot: s.slot, hab: s.hab, tOpt: s.tOpt, tol: s.tol, dry: s.dry, size: s.size, armor: s.armor, brain: s.brain, comp: s.comp, warm: s.warm, fly: s.fly, vascular: s.vascular, flower: s.flower, plan: s.plan, gained: [] };
    const lv = s.level === 3 ? 1 : .6;
    t.tOpt += (this.temp[c] - t.tOpt) * .45 + r.norm() * 2; t.tol = clamp(t.tol + r.norm() * 1.2, 7, 21);
    if (this.elev[c] > 0) t.dry = clamp(t.dry + (this.moist[c] - t.dry) * .5 + r.norm() * .05, .05, 1);
    t.comp += Math.abs(r.norm()) * .035 * lv - .008;
    const gain = x => t.gained.push(x);
    if (t.level === 3) {
      if (t.slot !== SLOT.DECOMP) t.size = clamp(t.size + r.norm() * .11 * big + .008, .03, 1);
      if (t.slot >= 5) {
        t.armor = clamp(t.armor + r.norm() * .09, 0, 1);
        t.brain = clamp(t.brain + r.norm() * .05 * big + (t.plan === 'radial' ? -.03 : .021) + (t.brain > .45 ? .026 : 0) + (t.warm ? .012 : 0) + (t.slot === 6 ? .005 : 0), 0, 1.2);
      }
      if (this.o2 > 3) { // 물가에서만 육지로 나아간다
        let shore = this.elev[c] > 0; for (let k = 0; k < 4 && !shore; k++) { const n = nb(c, k); if (n >= 0 && this.elev[n] > 0) shore = true; }
        t.hab = clamp(t.hab + r.norm() * (shore ? .17 : .04) + (shore && s.hab < .7 ? .11 : 0), 0, 1);
        if (t.plan === 'radial') t.hab = Math.min(t.hab, .2);
      }
    }
    // 드문 혁신
    if (t.slot === SLOT.CHEMO && t.level === 1) {
      if (r() < (this.first.photo ? .015 : .09)) { t.slot = SLOT.MPHOTO; gain('광합성'); }
      else if (r() < .05) { t.slot = r() < .5 ? SLOT.MHET : SLOT.DECOMP; gain(t.slot === SLOT.MHET ? '포식' : '분해'); }
    } else if (t.level === 1 && this.o2 > .5 && r() < (this.first.euk ? .03 : .04)) { t.level = 2; gain('세포핵'); }
    else if (t.level === 2) {
      if (r() < .12) { t.slot = r.pick([SLOT.MPHOTO, SLOT.MHET, SLOT.DECOMP]); if (t.slot !== s.slot) gain(t.slot === SLOT.MPHOTO ? '엽록체' : '새로운 먹이'); }
      if (this.o2 > 2 && r() < .28 * big) {
        t.level = 3; gain('다세포'); t.size = .08; t.comp = this.compAvg[t.slot === SLOT.MPHOTO ? 2 : t.slot === SLOT.DECOMP ? 3 : 5] || 0; t.tol = Math.max(t.tol, 13);
        if (t.slot === SLOT.MPHOTO) t.slot = SLOT.PLANT; else if (t.slot === SLOT.MHET) { t.slot = SLOT.HERB; t.plan = r.pick(['radial', 'soft', 'soft', 'arthro', 'verte']); }
      }
    } else if (t.level === 3) {
      const land = t.hab > .6;
      if (t.slot === SLOT.HERB && r() < .07) { t.slot = SLOT.CARN; t.comp = this.compAvg[6]; gain('육식'); }
      else if (t.slot === SLOT.CARN && r() < .05) { t.slot = SLOT.HERB; t.comp = this.compAvg[5]; gain('초식'); }
      if (t.plan === 'soft' && t.size < .4 && r() < .04) { t.plan = r.pick(['arthro', 'verte']); gain(PLAN_NAMES[t.plan] + ' 몸'); }
      if (t.slot === SLOT.PLANT && land && !t.vascular && r() < .12) { t.vascular = true; gain('관다발'); }
      if (t.vascular && !t.flower && r() < .012) { t.flower = true; gain('꽃'); }
      if (t.plan === 'verte' && !t.warm && r() < .035) { t.warm = true; t.tol = Math.min(21, t.tol + 4); gain('온혈'); }
      if (land && !t.fly && t.size < .35 && (t.plan === 'arthro' || t.plan === 'verte') && r() < .03) { t.fly = true; gain('비행'); }
      if (t.fly && (t.size > .5 || !land)) { t.fly = false; }
    }
    if (s.hab <= .5 && t.hab > .5) gain('육지 적응'); else if (s.hab > .5 && t.hab <= .5) gain('바다 적응');
    // 자리가 가득 차면 가장 약한 종이 밀려난다
    let cnt = 0, weak = null; for (const q of this.species) if (q.slot === t.slot && q.range > 0) { cnt++; if (q !== s && this.t - q.born > 6 && (!weak || q.total < weak.total)) weak = q; }
    if (cnt >= SLOT_CAP[t.slot] && weak) { weak.pop.fill(0); weak.range = 0; weak.ousted = true; }
    const k = this.makeSpecies(t, s); k.home = c;
    for (let i = 0; i < N; i++) if (s.pop[i] > 0 && cellDist(i, c) < 4.5) { k.pop[i] = s.pop[i] * .6; s.pop[i] *= .4; k.total += k.pop[i]; k.range++; }
    this.milestones(k, s, c);
  }
  milestones(k, s, c) {
    const F = this.first, once = (key, cond, title, text, lv) => { if (cond && !F[key]) { F[key] = this.t; this.add('life', title, text, lv || 3, k, c); } };
    once('photo', k.slot === SLOT.MPHOTO, '광합성의 발명', `${k.name}이(가) 햇빛을 먹기 시작했습니다. 부산물인 산소가 언젠가 세상을 바꿉니다.`);
    once('euk', k.level === 2, '세포핵의 등장', `다른 세포를 삼킨 ${k.name}이(가) 더 복잡한 몸을 만들 준비를 마쳤습니다.`);
    once('multi', k.level === 3, '다세포 생물', `${k.name}의 세포들이 역할을 나누기 시작했습니다.`);
    once('animal', k.slot === SLOT.HERB, '최초의 동물', `${k.name}이(가) 다른 생물을 먹으며 움직입니다.`);
    once('carn', k.slot === SLOT.CARN, '사냥의 시작', `${k.name}이(가) 다른 동물을 노립니다. 갑옷과 속도의 경쟁이 시작됩니다.`);
    once('landplant', k.slot === SLOT.PLANT && k.hab > .5, '식물의 상륙', `${k.name}이(가) 물 밖에서 버팁니다. 맨땅이 초록으로 변하기 시작합니다.`);
    once('landanimal', k.slot >= 5 && k.hab > .5, '동물의 상륙', `${k.name}이(가) 뭍으로 올라왔습니다.`);
    once('fly', k.fly, '하늘을 나는 생명', `${k.name}이(가) 날아올랐습니다. 바다도 더는 장벽이 아닙니다.`, 2);
    once('flower', k.flower, '첫 번째 꽃', `${k.name}이(가) 꽃을 피웠습니다.`, 2);
    once('warm', k.warm, '스스로 체온을 지키는 동물', `${k.name}은(는) 추위를 덜 두려워합니다.`, 2);
    once('smart', k.brain > .6, '영리한 동물', `${k.name}이(가) 도구를 쓰는 모습이 보입니다.`, 2);
  }
  checkSapient() {
    if (this.sapient) return;
    for (const s of this.species) if (s.brain >= SAPIENT_BRAIN && s.hab > .3 && s.total > .8 && this.t - s.born > 1) {
      this.sapient = s; this.first.sapient = this.t;
      this.add('sapient', '지성의 출현', `${s.name}이(가) 불을 피우고 밤하늘에 이름을 붙였습니다.`, 4, s, s.home); return;
    }
  }
  checkMass() {
    const n = this.species.length, h = this.counts || (this.counts = []); h.push(n); if (h.length > 14) h.shift();
    if (this.massCooldown > 0) { this.massCooldown--; return; }
    const max = Math.max.apply(null, h);
    if (max >= 18 && n < max * .7) {
      this.massCooldown = 45; this.massCount = (this.massCount || 0) + 1;
      const k = this.lastShock, why = k && this.t - k.t < 20 ? k.name : this.T < 6 ? '추위' : this.T > 27 ? '더위' : '생태계 연쇄 붕괴';
      this.add('mass', `제${this.massCount}차 대멸종`, `종의 ${Math.round((1 - n / max) * 100)}%가 사라졌습니다. 원인: ${why}. 살아남은 종에게는 빈 세상이 열립니다.`, 3);
    }
  }
  step() {
    if (this.over) return;
    if (this.civ) {  // 문명 단계: 매 단계 10년이 흐르고, 100년마다 생태계도 한 번 움직인다
      this.civ.tick();
      if (this.civ.year % 100 === 0) this.lifeStep();
      return;
    }
    this.lifeStep();
  }
  lifeStep() {
    this.t++;
    if (this.noLife || this.t % 8 === 0) this.updateGeography();
    this.disasters(); this.updateClimate();
    if (this.noLife) this.plantCover();
    else if (!this.species.length && this.t >= this.originTime) this.origin();
    if (this.species.length) {
      this.capacity(); this.grow(); this.reap();
      const cs = new Float64Array(7), cw = new Float64Array(7);
      for (const s of this.species) { cs[s.slot] += s.comp * s.total; cw[s.slot] += s.total; }
      for (let k = 0; k < 7; k++) if (cw[k] > 0) this.compAvg[k] = cs[k] / cw[k];
      this.speciate(); this.checkSapient(); this.checkMass();
      if (this.sapient && !this.civ) this.civ = new (CivsClass())(this);
    }
    this.updateAir();
    this.refuges = this.refuges.filter(r => r.until > this.t); this.boosts = this.boosts.filter(r => r.until > this.t);
    this.energy = Math.min(100, this.energy + .12);
    if (this.t % 5 === 0) this.history.push({ t: this.t, n: this.species.length, o2: this.o2, T: this.T });
    if (this.first.life && !this.species.length && this.all.length < 6) { // 첫 생명이 자리 잡지 못하면 다시 시도한다
      this.first = {}; this.originTime = this.t + 40 + this.rng() * 150; this.add('death', '첫 생명이 꺼졌습니다', '너무 연약했습니다. 바다는 다시 실험을 시작합니다.', 2);
    } else if (this.first.life && !this.species.length) { this.over = true; this.endReason = 'life'; this.add('end', '모든 생명이 사라졌습니다', '지구는 다시 조용한 돌덩이가 되었습니다.', 4); }
    if (this.t >= END) this.boil();
  }
  // 바다가 끓기 시작한 뒤에는 생명이 점점 줄어든다. 게임은 모든 생명이 사라질 때만 끝난다.
  boil() {
    if (!this.boiled) { this.boiled = true; this.add('death', '바다가 끓기 시작했습니다', '밝아진 태양 아래 생명이 버티기 어려워집니다.', 4); }
    for (const s of this.species) for (let i = 0; i < N; i++) if (s.pop[i] > 0) s.pop[i] = s.pop[i] < .5 || this.rng() < .5 ? 0 : s.pop[i] * .2;  // 절반은 바로 사라지고, 남은 것도 크게 줄어든다
  }
}
// '새이(가)' -> '새가': 앞 글자의 받침에 맞춰 조사를 고른다
function josa(s) { return s.replace(/(.)(이\(가\)|은\(는\)|을\(를\))/g, (_, c, j) => { const k = c.charCodeAt(0) - 0xAC00; return c + (k >= 0 && k < 11172 && k % 28 ? j[0] : j[2]); }); }
function nb(i, k) { const x = i % W, y = (i / W) | 0; if (k === 0) return y * W + (x + 1) % W; if (k === 1) return y * W + (x + W - 1) % W; if (k === 2) return y > 0 ? i - W : -1; return y < H - 1 ? i + W : -1; }
function cellDist(a, b) { let dx = Math.abs(a % W - b % W); if (dx > W / 2) dx = W - dx; const dy = ((a / W) | 0) - ((b / W) | 0); return Math.sqrt(dx * dx + dy * dy); }
function fmtYears(m) { return m >= 100 ? (m / 100).toFixed(1).replace(/\.0$/, '') + '억 년' : Math.max(1, Math.round(m)) * 100 + '만 년'; }

const api = { Sim, W, H, N, START, END, DEFAULTS, P, SLOT, SLOT_NAMES, PLAN_NAMES, fmtYears, cellDist, josa };
if (typeof module !== 'undefined') module.exports = api; else root.EvoSim = api;
})(typeof self !== 'undefined' ? self : this);
