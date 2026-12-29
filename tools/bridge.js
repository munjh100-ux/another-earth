// 시뮬레이션을 한 번 돌려 결과를 JSON으로 출력한다. 보정 도구가 부르는 창구다.
// 사용: node tools/bridge.js '<파라미터 JSON, 빈 값이면 기본값>' <시드> [최대 단계]
const path = require('path');
// 게임과 같은 파라미터를 쓰도록 params.js(보정 결과)를 먼저 읽고, 인자로 준 값이 있으면 덮어쓴다
const fs = require('fs');
const fileTxt = fs.readFileSync(path.join(__dirname, '..', 'params.js'), 'utf8');
const fromFile = (fileTxt.match(/SIM_PARAMS = (\{[\s\S]*?\});/) || [null, '{}'])[1];
const params = Object.assign(JSON.parse(fromFile), process.argv[2] ? JSON.parse(process.argv[2]) : {});
const seed = +process.argv[3] || 1000, cap = +process.argv[4] || 8000;
global.SIM_PARAMS = params;
const { Sim, P } = require(path.join(__dirname, '..', 'sim.js'));

const s = new Sim(seed);
let guard = 0;
while (!s.over && guard++ < cap) s.step();
const at = title => s.log.filter(e => e.title === title).map(e => e.t);
const out = {
  seed, params: P, endReason: s.endReason || null, endT: s.t,
  first: { life: s.first.life ?? null, goe: s.first.goe ?? null, animal: s.first.animal ?? null, landplant: s.first.landplant ?? null, landanimal: s.first.landanimal ?? null, sapient: s.first.sapient ?? null },
  snow: at('눈덩이 지구'), mass: s.log.filter(e => e.type === 'mass').map(e => e.t),
  history: s.history.map(h => ({ t: h.t, n: h.n, o2: +h.o2.toFixed(3), T: +h.T.toFixed(2) })),
  civYear: s.civ ? s.civ.year : null,
  // 그림 생성용: 살아남았거나 한때 번성한 종의 형질
  species: s.all.filter(x => x.peak > .5).map(x => ({ id: x.id, name: x.name, kind: x.kind, plan: x.plan, level: x.level, slot: x.slot, size: x.size, armor: x.armor, brain: x.brain, warm: !!x.warm, fly: !!x.fly, hab: x.hab, flower: !!x.flower, vascular: !!x.vascular, peak: +x.peak.toFixed(2), born: x.born, died: x.died }))
};
process.stdout.write(JSON.stringify(out));
