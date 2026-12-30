// 회귀 테스트: 개입 효과, 나라 생성, 같은 시드의 재현성을 확인한다.
// 실행: node tests/regression.js
const assert = require('assert');
const path = require('path');
const root = path.join(__dirname, '..');
const { Sim, W, N } = require(path.join(root, 'sim.js'));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ', name); }
  catch (e) { console.log('FAIL', name, '-', e.message); process.exitCode = 1; }
}
function landCell(s) {
  for (let i = 0; i < N; i++) if (s.elev[i] > 0.05 && s.civ.owner[i]) return i;
  throw new Error('no owned land cell');
}
function fresh(seed, steps = 0) {
  const s = new Sim(seed);
  for (let k = 0; k < steps && !s.over; k++) s.step();
  return s;
}

test('모든 지역 개입에 범위(range)가 있고 0보다 크다', () => {
  for (const k of ['rain', 'snow', 'storm', 'typhoon']) {
    const p = Sim.POWERS[k];
    assert(p && typeof p.range === 'number' && p.range > 0, k + ' range');
  }
});

test('비 개입은 POWERS.rain.range와 같은 반경의 효과를 남긴다', () => {
  const s = fresh(7, 40);
  s.energy = 100;
  const cell = landCell(s);
  const before = s.civ.fx.length;
  assert.strictEqual(s.intervene('rain', cell), true);
  const f = s.civ.fx[s.civ.fx.length - 1];
  assert.strictEqual(s.civ.fx.length, before + 1);
  assert.strictEqual(f.r, Sim.POWERS.rain.range);
  assert.strictEqual(f.cell, cell);
});

test('태풍의 효과 반경도 POWERS 값과 같다', () => {
  const s = fresh(8, 40);
  s.energy = 100;
  const cell = landCell(s);
  s.intervene('typhoon', cell);
  s.energy = 100; s.intervene('typhoon', cell);
  const ts = s.civ.fx.filter(f => f.kind === 'typhoon');
  assert(ts.length >= 2);
  for (const f of ts) assert.strictEqual(f.r, Sim.POWERS[f.kind].range, f.kind);
});

test('개입력이 모자라면 개입하지 않고 개입력도 줄지 않는다', () => {
  const s = fresh(9, 40);
  s.energy = 0;
  const cell = landCell(s);
  assert.strictEqual(s.intervene('rain', cell), false);
  assert.strictEqual(s.energy, 0);
});

test('개입하면 비용만큼 개입력이 줄어든다', () => {
  const s = fresh(10, 40);
  s.energy = 100;
  s.intervene('rain', landCell(s));
  assert.strictEqual(s.energy, 100 - Sim.POWERS.rain.cost);
});

test('나라는 처음에 여러 곳 생기고, 각 수도는 자기 땅 안에 있다', () => {
  for (const seed of [11, 12, 13]) {
    const s = fresh(seed, 0);
    const L = s.civ.list.filter(c => c.alive);
    assert(L.length >= 2, 'seed ' + seed + ' nations ' + L.length);
    for (const c of L) {
      assert(c.capital >= 0 && c.capital < N, 'capital range');
      assert.strictEqual(s.civ.owner[c.capital], c.id, 'capital owner seed ' + seed);
    }
  }
});

test('같은 시드는 같은 결과를 낸다(재현성)', () => {
  const a = fresh(21, 300), b = fresh(21, 300);
  assert.strictEqual(a.civ.year, b.civ.year);
  assert.strictEqual(a.log.length, b.log.length);
  assert.strictEqual(a.civ.list.filter(c => c.alive).length, b.civ.list.filter(c => c.alive).length);
});

test('400번 진행해도 오류가 나지 않는다', () => {
  for (const seed of [31, 32]) fresh(seed, 400);
});

test('역병 퇴치는 가뭄을 걷고 100년 동안 역병을 덜 걸리게 한다', () => {
  const s = fresh(9, 40);
  s.energy = 100;
  const c = s.civ.list.find(x => x.alive);
  c.blight = 4;
  assert.strictEqual(s.intervene('cure', c.capital), true);
  assert.strictEqual(c.blight, 0);
  assert(c.cureUntil > s.civ.year);
});

test('떠돌이 상인단은 이웃 나라 사이에 교역로를 연다(이웃이 있을 때)', () => {
  const s = fresh(10, 40);
  s.energy = 100;
  const c = s.civ.list.find(x => x.alive);
  const alive = s.civ.list.filter(x => x.alive).length;
  const before = (s.civ.routes || []).length;
  const ok = s.intervene('caravan', c.capital);
  if (alive >= 2) {
    assert.strictEqual(ok, true);
    const after = (s.civ.routes || []).length;
    assert(after === before || after === before + 1);  // 성공률 60%: 길을 잃을 수도 있다
  } else {
    assert.strictEqual(ok, false);
  }
});

test('예언은 그 나라의 다음 노선에 가산점을 준다', () => {
  const s = fresh(11, 40);
  s.energy = 100;
  const c = s.civ.list.find(x => x.alive);
  assert.strictEqual(s.intervene('prophecy', c.capital), true);
  assert(c.omen && ['war', 'peace'].includes(c.omen.stance));
  assert(c.omen.until > s.civ.year);
});

console.log(`\n${passed} passed`);
