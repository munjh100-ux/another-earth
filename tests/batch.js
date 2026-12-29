// 여러 판을 화면 없이 돌려 밸런스를 확인한다: node tests/batch.js [판 수] [시작 시드]
const { Sim, START } = require('../sim.js');
const runs = +process.argv[2] || 10, base = +process.argv[3] || 1;
const keys = ['life', 'photo', 'goe', 'euk', 'multi', 'animal', 'landplant', 'landanimal', 'fly', 'flower', 'smart', 'sapient'];
console.log(['seed', ...keys, 'mass', 'maxSp', 'all', 'T범위', 'O2max', 'ms/step', '결말'].join('\t'));
const kinds = {}, stat = {};
for (let k = 0; k < runs; k++) {
  const s = new Sim(base + k), t0 = Date.now(); let max = 0, lo = 99, hi = -99, o = 0;
  while (!s.over && !s.sapient) { s.step(); max = Math.max(max, s.species.length); lo = Math.min(lo, s.T); hi = Math.max(hi, s.T); o = Math.max(o, s.o2); }
  const end = s.sapient ? s.sapient.kind : s.species.length ? '지성없음' : '전멸'; kinds[end] = (kinds[end] || 0) + 1;
  for (const q of keys) if (s.first[q]) (stat[q] = stat[q] || []).push(s.first[q]);
  console.log([base + k, ...keys.map(q => s.first[q] ? Math.round(s.first[q]) : '-'), s.massCount || 0, max, s.all.length, lo.toFixed(0) + '~' + hi.toFixed(0), o.toFixed(0), ((Date.now() - t0) / (s.t - START)).toFixed(2), end].join('\t'));
  if (process.argv[4]) for (const h of s.history.filter((_, i) => i % 40 === 0)) console.log('  ', h.t, 'n', h.n, 'o2', h.o2.toFixed(1), 'T', h.T.toFixed(1));
}
console.log('\n결말 분포', kinds);
for (const q of keys) if (stat[q]) { const a = stat[q].sort((x, y) => x - y); console.log(q.padEnd(11), `${a.length}/${runs}`, '중앙값', a[a.length >> 1]); }
