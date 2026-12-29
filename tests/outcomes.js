// 결말 분포 측정: node tests/outcomes.js [판 수] [시작 시드]
const { Sim } = require('../sim.js');
const runs = +process.argv[2] || 40, base = +process.argv[3] || 1000;
const c = { 지성: 0, 전멸: 0, 끓음: 0 };
for (let k = 0; k < runs; k++) {
  const s = new Sim(base + k);
  while (!s.over && !s.sapient) s.step();
  if (s.sapient) c.지성++; else if (s.species.length === 0) c.전멸++; else c.끓음++;
}
console.log(runs + '판', c);
