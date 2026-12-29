// 문명 단계까지 끝까지 돌려 결말 분포와 오류를 본다: node tests/civ.js [판 수] [시작 시드]
const { Sim } = require('../sim.js');
const runs = +process.argv[2] || 30, base = +process.argv[3] || 1000;
const ends = {}, eras = [0, 0, 0, 0, 0, 0, 0], errs = [];
let civRuns = 0, peakCivs = 0, peakPop = 0, collapses = 0, civWars = 0, civRevolts = 0;
for (let k = 0; k < runs; k++) {
  const s = new Sim(base + k);
  try {
    let guard = 0;
    while (!s.over && guard++ < 60000) s.step();
    const key = s.endReason || (s.over ? 'over' : 'timeout');
    ends[key] = (ends[key] || 0) + 1;
    if (s.civ) {
      civRuns++;
      for (const e of s.log) { if (e.title.includes('멸망')) collapses++; if (e.title.includes('전쟁')) civWars++; if (e.title.includes('내전')) civRevolts++; }
      const L = s.civ.list;
      peakCivs = Math.max(peakCivs, L.length);
      const top = Math.max(0, ...L.map(c => c.tech)); eras[top]++;
      peakPop = Math.max(peakPop, Math.round(L.reduce((a, c) => a + c.pop, 0)));
    }
  } catch (e) { errs.push(`seed ${base + k}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); }
}
console.log(runs + '판, 문명 도달 ' + civRuns + '판');
console.log('결말', ends);
console.log('최고 시대 분포 [석기,농경,청동기,철기,중세,산업,우주]', eras);
console.log('멸망', collapses, '전쟁', civWars, '내전', civRevolts);
console.log('최대 문명 수', peakCivs, '최대 인구', peakPop);
console.log(errs.length ? 'ERRORS ' + errs.length + '\n' + errs.slice(0, 5).join('\n') : 'no errors');
