/* 문명 단계. 지성 생명체의 후손들이 땅을 나누고, 식량을 얻고, 기술을 발전시키고, 싸우고, 무너진다.
   한 번의 틱 = 10년. 연도 year는 음수가 기원전이다. 기상·기온 개입은 power()에서 처리한다. */
(function () {
'use strict';
const W = 144, H = 72, N = W * H;
const ERAS = ['석기', '농경', '청동기', '철기', '중세', '산업', '우주'];
// 세계 불가사의: 시대와 인구 기준을 넘긴 나라가 가끔 완성한다. 전 세계에서 한 번씩만 세워진다.
const WONDERS = [
  { k: 'pyramid', name: '거대한 신전', tech: 1, pop: 80, text: '수많은 일꾼이 돌을 날라 신전을 세웠습니다.' },
  { k: 'wall', name: '긴 성벽', tech: 2, pop: 150, text: '적의 침입을 막으려고 성벽이 땅을 따라 이어집니다.' },
  { k: 'library', name: '대도서관', tech: 3, pop: 250, text: '두루마리와 기록이 모여 지식이 쌓입니다.' },
  { k: 'cathedral', name: '대성당', tech: 4, pop: 400, text: '높은 첨탑이 도시의 중심에 솟았습니다.' },
  { k: 'observatory', name: '천문대', tech: 5, pop: 600, text: '별을 관측하며 하늘의 규칙을 기록합니다.' },
  { k: 'station', name: '우주 정거장', tech: 6, pop: 800, text: '지구 궤도에 사람이 머무는 거처가 생겼습니다.' },
];
const THRESH = [90, 260, 620, 1400, 3400, 50000];
const MAX_NATIONS = 15;  // 살아 있는 나라는 열다섯 개까지 (식민, 도시국가, 새 나라, 원정이 이 수를 넘지 않는다)
// ---- 영웅: 이름은 나라의 문화에 맞는 이름 풀에서 고르고(실존 인물 이름을 쓰지 않는다), 인물의 원형(출신, 행동, 최후)은 열여덟 가지 중에서 고른다.
// 원형마다 잘하는 행동(favor)과 한 줄 특징(note)이 다르다. 봇은 어떤 원형이 큰 성과를 냈는지 기억해 다음 영웅을 고를 때 반영한다.
// 인물 이름: 나라의 문화에 맞는 이름 풀(HERO_NAMES)에서 하나를 고른다
function heroName(R, cult) { const L = HERO_NAMES[cult] || HERO_NAMES['유럽']; return L[Math.floor(R() * L.length)]; }
const TRAITS = ['정복', '지략', '포교', '상재', '탐험'];
const ARCS = [
  { id: '법전편찬자', rivals: ['은둔학자', '궁정황제', '여왕'], role: '법전 편찬자', favor: '개혁', born: (n, c) => `${n}은(는) 서기관의 아들로 태어나, 아이 때부터 세금 장부를 외웠다고 합니다.`, note: '가장 오래 가는 무기는 법이라고 믿었습니다.', end: (n, c) => `${n}은(는) 법전 한 권을 남겼고, ${c}의 백성은 그 조항을 아직도 외웁니다.` },
  { id: '떠돌이시인', rivals: ['항해가', '망명왕자'], role: '떠돌이 시인', favor: '포교', born: (n, c) => `${n}은(는) 길가에서 태어나, 노래 한 곡으로 마을 사람들을 울렸다고 합니다.`, note: '노래는 칼보다 멀리 갔습니다.', end: (n, c) => `${n}은(는) 노래만 남기고 떠돌다 돌아오지 않았습니다. 사람들은 아직도 그 노래를 따라 길을 걷습니다.` },
  { id: '항해가', rivals: ['해적두목', '떠돌이시인'], role: '항해가', favor: '원정', born: (n, c) => `${n}은(는) 어부의 자식으로 태어나, 별을 보고 길을 찾는다는 소문이 ${c}에 퍼졌습니다.`, note: '바다 건너편을 꿈꾸었습니다.', end: (n, c) => `${n}이(가) 떠난 바다 끝에는 새 땅이 있다고 합니다. ${c}의 배들은 아직도 그 방향을 봅니다.` },
  { id: '상인왕자', rivals: ['해적두목', '평화사절'], role: '상인 왕자', favor: '상재', born: (n, c) => `${n}은(는) 장터 한가운데서 태어나, 아이 때부터 값을 흥정했다고 전해집니다.`, note: '흥정 하나로 전쟁을 막기도 했습니다.', end: (n, c) => `${n}의 시장은 아직 열리고 있고, ${c}의 상인들은 그의 셈법을 장부에 씁니다.` },
  { id: '예언자', rivals: ['수호자', '궁정황제'], role: '예언자', favor: '포교', born: (n, c) => `${n}은(는) 꿈에 신을 보았다는 말과 함께 태어났다고 합니다. 어머니는 아이를 성역에 맡겼습니다.`, note: '사람들은 그의 말을 신탁처럼 받아들였습니다.', end: (n, c) => `${n}의 말씀은 ${c}의 신전에 새겨졌고, 그를 따르는 무리는 아직도 기도를 멈추지 않습니다.` },
  { id: '봉기지도자', rivals: ['궁정황제', '기사단장'], role: '봉기 지도자', favor: '개혁', born: (n, c) => `${n}은(는) 굶주린 농가의 막내로 태어났습니다. 아버지가 밭을 빼앗긴 한을 들으며 자랐습니다.`, note: '땅은 그 땅을 갈아 먹는 사람의 것이라고 외쳤습니다.', end: (n, c) => `${n}은(는) 처형되었지만, ${c}의 농민들은 그가 외친 말을 문 앞에 적어 둡니다.` },
  { id: '노예출신장군', rivals: ['정복자', '기사단장'], role: '노예 출신 장군', favor: '정복', born: (n, c) => `${n}은(는) 노예의 아이로 태어났지만, 전장에서 첫 공을 세워 사람들을 놀라게 했습니다.`, note: '가장 낮은 자리에서 가장 높은 깃발까지 올랐습니다.', end: (n, c) => `${n}의 이름은 해방된 사람들의 노래가 되었고, ${c}의 사람들은 그를 기억하며 쇠사슬을 녹입니다.` },
  { id: '망명왕자', rivals: ['궁정황제', '떠돌이시인'], role: '망명 왕자', favor: '원정', born: (n, c) => `${n}은(는) 궁중의 피바람을 피해 태어난 아이였습니다. 잃은 왕관을 되찾겠다는 뜻이 그의 피 속에 흘렀습니다.`, note: '잃은 왕관을 찾으러 떠난 길은 끝나지 않았습니다.', end: (n, c) => `${n}은(는) 끝내 왕관을 찾지 못했습니다. 그러나 ${c}에서는 그가 떠난 날을 축제로 기립니다.` },
  { id: '은둔학자', rivals: ['법전편찬자', '예언자'], role: '은둔 학자', favor: '개혁', born: (n, c) => `${n}은(는) 산속 서원에서 태어나 책 속에서 자랐습니다. 세상은 그를 보고 싶어 했습니다.`, note: '산에서 내려온 학자는 질문을 던지고 떠났습니다.', end: (n, c) => `${n}이(가) 남긴 책은 ${c}의 서원에 쌓여, 아무도 다 읽지 못한 채 지금도 펼쳐져 있습니다.` },
  { id: '유목칸', rivals: ['정복자', '항해가'], role: '유목 칸', favor: '정복', born: (n, c) => `${n}은(는) 초원의 천막 안에서 태어났습니다. 말 울음이 그의 첫 노래였다고 합니다.`, note: '천막이 움직이는 곳이 곧 나라였습니다.', end: (n, c) => `${n}의 천막은 사라졌지만, 그가 달린 길은 지금도 ${c}의 상인과 기병이 밟고 다닙니다.` },
  { id: '여왕', rivals: ['궁정황제', '상인왕자'], role: '여왕', favor: '상재', born: (n, c) => `${n}은(는) 왕가의 장녀로 태어났고, 열 살 때 아버지의 장부를 고쳐 놓았다고 합니다.`, note: '왕관보다 곡식 창고를 먼저 챙겼습니다.', end: (n, c) => `${n}의 치세는 ${c}의 곡식 창고와 함께 기억됩니다. 그녀가 세운 저울은 아직도 시장에 걸려 있습니다.` },
  { id: '발명가', rivals: ['은둔학자', '상인왕자'], role: '발명가 장인', favor: '개혁', born: (n, c) => `${n}은(는) 대장간의 쇠 냄새 속에서 태어났습니다. 처음 만든 물레방아가 마을을 살렸다고 합니다.`, note: '손으로 만든 것이 나라를 바꾸었습니다.', end: (n, c) => `${n}이(가) 만든 바퀴 하나가 ${c}의 들판을 여전히 돌립니다.` },
  { id: '해적두목', rivals: ['항해가', '상인왕자'], role: '해적 두목', favor: '상재', born: (n, c) => `${n}은(는) 항구의 밤에 태어났습니다. 아무도 그의 아버지를 알지 못했습니다.`, note: '약탈한 것은 나눠 주고, 빼앗은 배는 자기 것으로 삼았습니다.', end: (n, c) => `${n}의 배는 가라앉았지만, ${c}의 항구에는 그가 남긴 해도 한 장이 걸려 있습니다.` },
  { id: '궁정황제', rivals: ['봉기지도자', '정복자', '망명왕자'], role: '궁정의 황제', favor: '정복', born: (n, c) => `${n}은(는) 궁중 연회의 술잔 사이에서 태어났습니다. 사람들은 그 눈빛을 두려워했습니다.`, note: '가장 가까운 자부터 치웠습니다.', end: (n, c) => `${n}의 왕조는 끝났지만, ${c}의 궁궐 벽에는 그가 일으킨 정변의 날짜가 긁혀 있습니다.` },
  { id: '평화사절', rivals: ['정복자', '상인왕자'], role: '평화의 사절', favor: '상재', born: (n, c) => `${n}은(는) 국경 마을의 통역가 집에서 태어났습니다. 여러 말을 아는 것이 그의 무기였습니다.`, note: '싸움을 말리는 것이 가장 어려운 일이라고 했습니다.', end: (n, c) => `${n}이(가) 맺은 조약은 ${c}와 이웃 나라들의 국경 표지에 아직 새겨져 있습니다.` },
  { id: '수호자', rivals: ['예언자', '기사단장'], role: '전설의 수호자', favor: '포교', born: (n, c) => `${n}은(는) 마을의 오래된 나무 아래에서 태어났습니다. 그날 밤 새들이 한꺼번에 울었다고 합니다.`, note: '사람들을 지키는 노래를 불렀습니다.', end: (n, c) => `${n}의 이름은 전설이 되었고, 사람들은 그가 있었던 자리에 돌을 쌓습니다.` },
  { id: '기사단장', rivals: ['정복자', '노예출신장군', '수호자'], role: '기사 단장', favor: '정복', born: (n, c) => `${n}은(는) 성벽 아래 기사 가문에서 태어났습니다. 칼보다 맹세를 먼저 배웠습니다.`, note: '맹세를 어기느니 죽는 쪽을 택했습니다.', end: (n, c) => `${n}의 맹세는 ${c}의 성벽에 새겨졌고, 기사들은 지금도 그 문장을 외웁니다.` },
];
// 영웅 특수효과: 원형마다 이름·주기(10년 틱의 배수)·동작이 다른 고유 스킬이 있다.
// 주기가 지나면 영웅이 살아 있는 동안 나라에 작용한다. 동작은 빈 땅, 식민, 전쟁, 휴전, 동맹, 민심, 연구, 식량, 황금기, 인구를 조합한다.
const nearNeighbour = (c, host, L) => { let best = null, bd = Infinity; for (const x of L) if (x.id !== host.id && x.alive) { const d = c.gap(host.capital, x.capital); if (d < bd) { bd = d; best = x; } } return bd <= WAR_RANGE ? best : null; };
const growOne = (c, host) => { const S = c.sim, opts = []; for (const i of host.cells) for (const j of nbs(i)) if (!c.owner[j] && S.elev[j] > 0 && S.temp[j] > -4) opts.push(j); return opts.length ? c.claim(host, opts[Math.floor(c.R() * opts.length)]) : false; };
const pairKey = (A, B) => [A.id, B.id].sort().join('-');
const say = (c, h, host, what, text) => c.sim.add('civ', `${h.name}의 ${what}`, text, 2, null, host.capital);
const truceWith = (c, A, B, years) => { c.pairs = c.pairs || {}; const q = c.pairs[pairKey(A, B)] = c.pairs[pairKey(A, B)] || { wars: 0 }; q.truce = Math.max(q.truce || 0, c.year + years); };
const allyWith = (c, A, B) => { c.allies = c.allies || {}; if (c.allies[pairKey(A, B)] === undefined) c.allies[pairKey(A, B)] = c.year; c.adjustRel(A, B, 15); };
const HERO_FX = {
  천하왕: { name: '천리 진군', every: 20, text: '20년마다 빈 땅 두 칸을 넓힙니다. 인구 150이 넘으면 멈추고, 빈 땅이 없으면 민심이 안정된 나라만 이웃과 싸웁니다.', run(c, h, host, L) {
    if (host.pop > 150) return;  // 큰 나라가 되면 더 넓히지 않는다 (작은 나라의 승자 독식 방지)
    if (growOne(c, host) + growOne(c, host) > 0) return say(c, h, host, '천리 진군', `${host.name}의 국경이 멀리까지 뻗어 나갔습니다.`);
    if (host.stab < 40) return;  // 민심이 흔들리면 싸움을 열지 않는다 (선전포고와 같은 기준)
    const B = nearNeighbour(c, host, L); if (B && !c.truced(host, B) && !(c.allies && c.allies[pairKey(host, B)] !== undefined)) c.battle(host, B); } },
  노예출신장군: { name: '해방', every: 40, text: '40년마다 반란의 기운을 씻고 인구가 3% 늘어납니다.', run(c, h, host) {
    host.unrest = 0; host.stab = Math.min(100, host.stab + 5); host.pop *= 1.03; say(c, h, host, '해방', `${host.name}의 백성이 쇠사슬을 풀고 일터로 돌아왔습니다.`); } },
  기사단장: { name: '맹세', every: 50, text: '50년마다 가장 가까운 이웃과의 원한을 가라앉힙니다.', run(c, h, host, L) {
    const B = nearNeighbour(c, host, L); host.stab = Math.min(100, host.stab + 5); if (B) c.adjustRel(host, B, 10); say(c, h, host, '맹세', B ? `${host.name}과 ${B.name} 사이의 원한이 조금 가라앉았습니다.` : `${host.name}의 기사들이 맹세를 새로 다졌습니다.`); } },
  궁정황제: { name: '선전포고', every: 60, text: '60년마다 민심이 안정된 나라가 가까운 이웃에게 먼저 싸움을 겁니다. 민심이 흔들리면 참습니다.', run(c, h, host, L) {
    if (host.stab < 40) return;
    const B = nearNeighbour(c, host, L); if (!B || c.truced(host, B) || (c.allies && c.allies[pairKey(host, B)] !== undefined)) return;
    c.battle(host, B); say(c, h, host, '선전포고', `${host.name}이 ${B.name}에게 먼저 싸움을 걸었습니다.`); } },
  법전편찬자: { name: '법전', every: 50, text: '50년마다 법이 정비되어 민심과 연구가 오릅니다.', run(c, h, host) {
    host.stab = Math.min(100, host.stab + 8); host.research += 15; say(c, h, host, '법전', `${host.name}의 법이 새로 정비되었습니다.`); } },
  은둔학자: { name: '서고', every: 40, text: '40년마다 서고의 책이 늘어 연구가 크게 앞당겨집니다.', run(c, h, host) {
    host.research += 25; say(c, h, host, '서고', `${host.name}의 서고에 새 책이 쌓였습니다.`); } },
  발명가: { name: '발명', every: 40, text: '40년마다 새 도구가 나와 식량과 연구가 함께 오릅니다.', run(c, h, host) {
    host.research += 15; host.stock += 10; say(c, h, host, '발명', `${host.name}에 새 도구가 나와 들판이 넓어졌습니다.`); } },
  봉기지도자: { name: '봉기', every: 40, text: '40년마다 쌓인 불만을 모아 민심을 다시 세웁니다.', run(c, h, host) {
    host.unrest = 0; host.stab = Math.min(100, host.stab + 12); say(c, h, host, '봉기', `${host.name}의 농민들이 불만을 털고 다시 일어섰습니다.`); } },
  떠돌이시인: { name: '입소문', every: 40, text: '40년마다 노래가 멀리 퍼져 인구가 5% 늘고 작은 황금기가 옵니다.', run(c, h, host) {
    host.pop *= 1.05; host.golden = 6; say(c, h, host, '입소문', `${host.name}의 노랫소리를 듣고 먼 마을 사람들이 찾아왔습니다.`); } },
  예언자: { name: '신탁', every: 60, text: '60년마다 가장 가까운 이웃과 100년 휴전을 신탁으로 맺습니다.', run(c, h, host, L) {
    const B = nearNeighbour(c, host, L); if (!B) return; truceWith(c, host, B, 100); say(c, h, host, '신탁', `${host.name}과 ${B.name}이 신탁에 따라 100년 휴전을 맺었습니다.`); } },
  수호자: { name: '수호의 노래', every: 50, text: '50년마다 돌림병을 몰아내고 민심을 지킵니다.', run(c, h, host) {
    host.blight = 0; host.stab = Math.min(100, host.stab + 5); say(c, h, host, '수호의 노래', `${host.name}의 병자들이 노래를 따라 일어섰습니다.`); } },
  항해가: { name: '항해', every: 50, text: '50년마다 바다 건너 새 나라를 세울 길을 엽니다.', run(c, h, host, L) {
    if (L.length < MAX_NATIONS) c.colonize(host); } },
  망명왕자: { name: '귀환', every: 50, text: '50년마다 잃은 땅 한 칸을 되찾아 넓히고, 땅이 없으면 새 나라를 세웁니다.', run(c, h, host, L) {
    if (growOne(c, host)) return say(c, h, host, '귀환', `${host.name}의 망명 왕자가 잃은 땅 한 칸을 되찾았습니다.`);
    if (L.length < MAX_NATIONS) c.colonize(host); } },
  유목칸: { name: '천막 이주', every: 30, text: '30년마다 천막을 옮기듯 빈 땅 두 칸을 넓힙니다.', run(c, h, host) {
    growOne(c, host); growOne(c, host); say(c, h, host, '천막 이주', `${host.name}의 천막이 새 땅을 따라 움직였습니다.`); } },
  상인왕자: { name: '교역로 개척', every: 30, text: '30년마다 가까운 이웃과 교역로를 열어 우호가 오르고 식량이 늡니다.', run(c, h, host, L) {
    const B = nearNeighbour(c, host, L); host.stock += 15; if (B) c.adjustRel(host, B, 15); say(c, h, host, '교역로 개척', B ? `${host.name}과 ${B.name}을 잇는 새 교역로가 열렸습니다.` : `${host.name}의 상인들이 새 길을 찾아 나섰습니다.`); } },
  여왕: { name: '다산의 축복', every: 50, text: '50년마다 집집마다 아이가 늘어 인구가 6% 늘고 식량이 찹니다.', run(c, h, host) {
    host.pop *= 1.06; host.stock += 20; say(c, h, host, '다산의 축복', `${host.name}에 아이 울음소리가 늘었습니다.`); } },
  해적두목: { name: '약탈', every: 30, text: '30년마다 가장 가까운 이웃의 식량을 조금 빼앗아 옵니다.', run(c, h, host, L) {
    const B = nearNeighbour(c, host, L); if (!B) return; B.stock = Math.max(0, B.stock - 10); host.stock += 10; c.adjustRel(host, B, -5); say(c, h, host, '약탈', `${host.name}의 배가 ${B.name}의 식량을 실어 왔습니다.`); } },
  평화사절: { name: '중재', every: 40, text: '40년마다 가까운 이웃과 우호를 맺어 동맹을 세웁니다.', run(c, h, host, L) {
    const B = nearNeighbour(c, host, L); if (!B) return; allyWith(c, host, B); say(c, h, host, '중재', `${host.name}과 ${B.name}이 우호를 맺었습니다.`); } },
};
// 히든 영웅: 일반 원형 목록에 없다. 인구 15~60의 작은 나라에서만, 한 판에 한 번 아주 드물게 태어난다.
const HIDDEN_ARC = { id: '천하왕', hidden: true, rivals: [], role: '천하를 두른 왕', favor: '정복', born: (n, c) => `${n}은(는) 작은 왕국의 좁은 궁정에서 태어났지만, 그 눈은 처음부터 지도 바깥을 보고 있었다고 합니다.`, note: '작은 나라를 큰 제국의 첫 돌로 삼았습니다.', end: (n, c) => `${n}이(가) 세운 길은 끝났지만, ${c}의 사람들은 그가 밟은 땅마다 이름을 붙여 기억합니다.` };
// 두 번째 스킬: 몇몇 영웅은 기본 스킬 외에 하나를 더 가진다. 주기와 타이머는 스킬마다 따로 센다.
const HERO_FX2 = {
  망명왕자: [{ name: '피난처', every: 50, text: '50년마다 가까운 이웃의 백성 5%를 받아들여 인구가 늡니다.', run(c, h, host, L) {
    const B = nearNeighbour(c, host, L); if (!B) return; const m = B.pop * .05; B.pop -= m; host.pop += m; say(c, h, host, '피난처', `${B.name}의 백성 일부가 ${host.name}의 땅으로 피해 왔습니다.`); } }],
  기사단장: [{ name: '성벽', every: 60, text: '60년마다 성벽을 쌓아 민심을 올립니다.', run(c, h, host) {
    host.stab = Math.min(100, host.stab + 10); say(c, h, host, '성벽', `${host.name}에 튼튼한 성벽이 올라갔습니다.`); } }],
  항해가: [{ name: '별을 읽는 자', every: 40, text: '40년마다 별을 읽어 새 지식을 얻어 연구가 크게 앞당겨집니다.', run(c, h, host) {
    host.research += 30; say(c, h, host, '별을 읽는 자', `${host.name}의 학자들이 밤하늘에서 새 지식을 읽어 냈습니다.`); } }],
  천하왕: [
    { name: '역참', every: 40, text: '40년마다 역참을 세워 교역이 늘고 이웃과 우호가 오릅니다.', run(c, h, host, L) {
      const B = nearNeighbour(c, host, L); host.stock += 30; if (B) c.adjustRel(host, B, 15); say(c, h, host, '역참', `${host.name}에 역참이 세워져 길손이 끊이지 않습니다.`); } },
    { name: '건국의 법', every: 60, text: '60년마다 법과 제도를 새로 세워 연구가 크게 앞당겨지고 민심이 오릅니다.', run(c, h, host) {
      host.research += 50; host.stab = Math.min(100, host.stab + 15); say(c, h, host, '건국의 법', `${host.name}에 새 법과 제도가 세워졌습니다.`); } },
    { name: '제국의 이름', every: 100, text: '100년마다 그의 이름이 퍼져 인구가 10% 늘어납니다.', run(c, h, host) {
      host.pop *= 1.1; say(c, h, host, '제국의 이름', `${host.name}의 이름이 먼 나라까지 알려졌습니다.`); } },
  ],
  수호자: [{ name: '역병 격리', every: 40, text: '40년마다 병자를 격리해 역병을 막고 인구가 줄지 않게 합니다.', run(c, h, host) {
    host.blight = 0; host.pop *= 1.02; say(c, h, host, '역병 격리', `${host.name}이 병자들을 떼어 놓아 역병이 번지지 않았습니다.`); } }],
};
// 시대별 누적 연구량 (THRESH 설명)

const END_YEAR = 2000;
// 지역별 이름 문화: 같은 지역에 세워진 나라와 그곳의 인물은 같은 말씨를 쓴다 (한글 음역)
// 영웅 이름: 문화마다 실제 사람 이름처럼 들리는 이름 풀에서 하나를 고른다 (실존 인물 이름을 쓰지 않는다)
const HERO_NAMES = {
  유럽: ['에르빈', '발데만', '기젤베르트', '란트프리트', '헤르문트', '오토칼', '릭하르', '엘링', '로타르', '프리드문트', '시그발트', '빌라르', '노르베르', '쿠노', '알드빈', '올레베른', '발트라', '게르하르', '테오발트', '귄터', '에르하르', '베르하르트', '라인홀', '디트마르', '볼프람', '킬리안', '아달벡', '헬무어', '루이츠', '오스발'],
  동양: ['운경', '청호', '백려', '서현', '남위', '옥린', '천우', '장효', '원량', '금수', '하원', '석진', '설엽', '봉연', '문경', '상익', '죽봉', '능호', '호중', '목천', '순정', '연광', '강휘', '고연', '학명', '위진', '담휘', '영범', '경태', '지호'],
  아랍: ['나빌', '자히르', '하킴', '라심', '술레이만', '이드리스', '무함', '바드르', '야쿱', '쿠다이르', '나임', '카마르', '사미르', '자베르', '루크만', '파이잘', '힐랄', '바시프', '이샴', '가이스', '마르완', '나지르', '야스르', '와지흐', '다니얄', '카이스', '자파르', '아민', '파리드', '나지브'],
  아프리카: ['음방가', '카투', '은고메', '톰보', '칸도', '아부', '오세이', '음부라', '키마니', '카이토', '은고니', '암바', '타이보', '음와이', '니아', '응구', '아만디', '라쿠', '조모', '카이니', '바이', '음펨바', '아쿠', '은제', '두마', '카헨디', '시보', '에케', '은자다', '올루'],
  바이킹: ['에이나르', '욘바르', '트로르', '브라기', '릴비드', '욀파르', '스보르', '고름', '한바르', '오르비', '헬게', '토르스', '스타인', '불푸르', '엔들', '라그나', '시그바르', '브란드', '하쿤', '욀레프', '모르타', '세이그', '토르비', '흐룬', '에이리크', '스베르', '아스비', '훌리', '옌스발'],
};
// 지도의 위치로 문화를 정한다: 극지 가까운 띠는 바이킹, 나머지는 경도 띠마다 유럽·아랍·아프리카·동양이 자리 잡는다
function cultureAt(cell) {
  const y = ((cell / W) | 0) / H, x = (cell % W) / W;
  if (y < .2 || y > .8) return '바이킹';
  return ['유럽', '아랍', '아프리카', '동양', '유럽'][Math.floor(x * 5) % 5];
}
// 나라 이름: 실제 지명·왕조 명명 방식을 본떠 지역마다 어근(stem)과 접미 형식(form)을 따로 둔다.
// 어근은 같은 문화권 안에서 실제로 쓰일 법한 음절로 짓고, 형식도 그 문화에서 쓰는 것만 고른다.
// (유럽: -란트·-마르크·-부르크 / 아랍: 알-…국·바니-…족 / 아프리카: …왕국·…연맹 / 북유럽: …비·…달·…군도 / 동아시아: …국·…부·…성)
const NATION_NAMES = {
  유럽: {
    stems: ['할스', '벨더', '기젤', '타른', '오르베', '레이넨', '셸더', '마르펠', '브렌', '릴델', '크로이', '발데', '엘데', '프릴', '졸펜', '뒤르', '카스테', '빌르', '몽테', '라발', '아르넬', '베르트', '젤란', '키르벤', '노르덴', '에스텔', '하르칸', '로덴', '바이슬', '프레덴'],
    forms: [s => s + '란트', s => s + '마르크', s => s + '부르크', s => s + '공국', s => s + '왕국'],
  },
  아랍: {
    stems: ['카이르', '나시르', '자바르', '라티프', '하미드', '쿠스', '바흐라', '밀카', '자흐라', '사르', '아즈란', '무라드', '타리크', '샤히르', '누르', '하르단', '살림', '와리스', '파티크', '마흐디', '자밀', '다리', '카와드', '라시드', '바시르', '시라즈', '함단', '무잠', '아흐산', '카시르'],
    forms: [s => '알' + s + '국', s => s + '술탄국', s => s + '에미르국', s => '바니' + s + '족'],
  },
  아프리카: {
    stems: ['은고', '카방가', '톰바', '은자라', '칸도', '아방가', '모시', '음부투', '소코', '다가', '와칸', '카투', '은가마', '루부', '음벨레', '키투', '키가', '카라', '바무', '응구', '타베', '쿠바', '칸노', '음바', '치라', '우무', '니안자', '불라', '고모', '은두'],
    forms: [s => s + '왕국', s => s + '연맹', s => s + '족', s => s + '국'],
  },
  바이킹: {
    stems: ['욀스', '스케', '보르', '하르', '에스트', '틴', '로가', '브랜', '옌스', '룬', '프레이', '스벤', '엘비', '하트', '고트', '롤드', '베스트', '할레', '두르', '레이', '순', '욀바', '흘리', '스토르', '아르', '보센', '헬가', '틸레', '욘스'],
    forms: [s => s + '비', s => s + '비크', s => s + '달', s => s + '군도'],
  },
  동양: {
    stems: ['청하', '백산', '서릉', '남강', '옥산', '장락', '천곡', '원양', '금릉', '하평', '고정', '운하', '석계', '설양', '봉래', '문산', '상원', '죽령', '능수', '호양', '목수', '순양', '연하', '선주', '강서'],
    forms: [s => s + '국', s => s + '제국', s => s + '부', s => s + '성', s => s + '왕국'],
  },
};
const NATION_PREFIX = ['신', '북', '남', '동', '서'];  // 같은 이름이 모두 쓰였을 때 붙이는 방향·새 접두
// 국가 유형: 세워질 때 하나를 정한다. 교역·전쟁·제국·정복은 출현 가중치가 크고, 학문·농경은 드물다.
const NATION_TYPES = { trade: { label: '교역국가', w: 3 }, war: { label: '전쟁국가', w: 3 }, empire: { label: '제국', w: 3 }, conquest: { label: '정복국가', w: 3 }, scholar: { label: '학문국가', w: 1 }, agrarian: { label: '농경국가', w: 1 } };
function pickType(r) {
  let t = r * Object.values(NATION_TYPES).reduce((a, x) => a + x.w, 0);
  for (const k of Object.keys(NATION_TYPES)) { t -= NATION_TYPES[k].w; if (t < 0) return k; }
  return 'agrarian';
}
const warMul = c => c.type === 'war' ? 3 : c.type === 'conquest' ? 1.5 : c.type === 'empire' ? 1.2 : 1;  // 유형별 싸움 빈도
const milMul = c => c.type === 'war' ? 1.3 : c.type === 'conquest' ? 1.15 : 1;  // 유형별 싸움 힘
// 노선(stance): 50년마다 나라가 상황을 보고 고른다. 노선은 싸움·교역·확장·건설의 확률을 조금씩 바꾼다.
const STANCE = {
  war: { label: '전쟁', alts: ['주변의 적과 맞설 준비를 마쳤습니다.', '칼을 갈고 국경의 병사를 늘렸습니다.', '이웃이 먼저 움직이기 전에 싸울 채비를 했습니다.'] },
  peace: { label: '평화', alts: ['싸움을 멈추고 백성을 돌보기로 했습니다.', '사신을 보내 화해의 뜻을 전했습니다.', '군대를 물리고 밭으로 사람들을 돌려보냈습니다.'] },
  trade: { label: '교역', alts: ['길과 시장을 넓혀 이웃과 손잡기로 했습니다.', '장터를 열고 이웃의 상인을 맞이했습니다.', '물자를 실은 수레가 국경을 넘나들기 시작했습니다.'] },
  expand: { label: '확장', alts: ['더 넓은 땅을 찾아 나섰습니다.', '개척자들이 새 땅의 이름을 짓기 시작했습니다.', '마을 사람들이 짐을 싸서 빈 들판을 향해 떠났습니다.'] },
  build: { label: '건설', alts: ['도시와 학문에 힘을 쏟기로 했습니다.', '성벽을 다시 쌓고 학당의 문을 넓혔습니다.', '석공과 서기들이 새 건물의 설계를 펼쳤습니다.'] },
};
// 같은 사건도 매번 같은 문장이 나오지 않도록, 연도와 자리로 문장을 고른다. 난수를 쓰지 않으므로 판의 흐름은 그대로다.
const pickOf = (arr, n) => arr[Math.abs(n | 0) % arr.length];
const cl = (x, a, b) => x < a ? a : x > b ? b : x;
function cellDist(a, b) { let dx = Math.abs(a % W - b % W); if (dx > W / 2) dx = W - dx; const dy = ((a / W) | 0) - ((b / W) | 0); return Math.sqrt(dx * dx + dy * dy); }
const UPSET = .25;  // 과감성 1인 나라가 싸움 한 번에 전세를 뒤집을 확률
// 인구 힘: 시나리오에서는 인구를 POP_P 제곱으로 반영해 인구가 적은 나라도 버틸 수 있게 한다 (1 = 그대로, 일반 게임은 1)
const POP_P = 0.75;
const powF = (x, sc) => sc ? Math.pow(x, POP_P) : x;
const WAR_RANGE = 14;  // 수도 사이 거리가 이 안이면 국경이 맞닿지 않아도 전쟁을 할 수 있다
function nbs(i) { const x = i % W, y = (i / W) | 0, o = [y * W + (x + 1) % W, y * W + (x + W - 1) % W]; if (y > 0) o.push(i - W); if (y < H - 1) o.push(i + W); return o; }

class Civs {
  constructor(sim) {
    this.sim = sim; sim.civ = this;
    this.year = -6000; this.list = []; this.nextId = 1; this.fx = [];
    this.owner = new Int16Array(N); this.names = new Set();
    this.found();
  }
  R() { return this.sim.rng(); }
  name(cult) {
    const P = NATION_NAMES[cult] || NATION_NAMES['유럽'];
    const pick = () => P.forms[Math.floor(this.R() * P.forms.length)](P.stems[Math.floor(this.R() * P.stems.length)]);
    const take = n => { this.names.add(n); return n; };
    for (let k = 0; k < 200; k++) { const n = pick(); if (!this.names.has(n)) return take(n); }
    // 무작위로 여러 번 겹치면 남은 조합을 차례로 살핀다
    for (const s of P.stems) for (const f of P.forms) { const n = f(s); if (!this.names.has(n)) return take(n); }
    // 그래도 모두 쓰였으면 방향·새 접두를 붙인다 (예: 북할스란트)
    for (const p of NATION_PREFIX) for (let k = 0; k < 50; k++) { const n = p + pick(); if (!this.names.has(n)) return take(n); }
    return take(pick() + ' ' + this.nextId);
  }
  // 기상·기온 효과의 합
  dT(i) { let s = 0; for (const f of this.fx) { const d = cellDist(i, f.cell); if (d < f.r) s += f.dT * (1 - d / f.r); } return s; }
  dM(i) { let s = 0; for (const f of this.fx) { const d = cellDist(i, f.cell); if (d < f.r) s += f.dM * (1 - d / f.r); } return s; }
  claim(c, i) { if (this.owner[i] || this.sim.elev[i] <= 0) return false; this.owner[i] = c.id; c.cells.push(i); return true; }
  room() { return this.list.filter(x => x.alive).length < MAX_NATIONS; }  // 나라 수가 상한에 닿았는지 (살아 있는 나라 기준)
  // 건국 영웅: 나라가 세워지는 순간 그 나라에서 영웅이 한 명 태어난다 (처음 부족은 제외)
  // 시나리오는 그 시대 인물 목록에서만 영웅 이름을 고른다. 같은 나라 인물을 먼저 고르고, 한 번 쓴 이름은 목록을 다 쓸 때까지 다시 쓰지 않는다
  pickHeroName(R, nation) {
    const sc = this.sim.scenario;
    if (!sc || !sc.heroes) return heroName(R, nation.culture);
    this.heroUsed = this.heroUsed || new Set();
    const own = sc.heroes.filter(x => x.k === nation.scenarioKey), all = sc.heroes;
    const pickFrom = list => { const f = list.filter(x => !this.heroUsed.has(x.n)); return f.length ? f[Math.floor(R() * f.length)] : null; };
    let h = pickFrom(own) || pickFrom(all);
    if (!h) { this.heroUsed.clear(); const L = own.length ? own : all; h = L[Math.floor(R() * L.length)]; }
    this.heroUsed.add(h.n);
    return h.n;
  }
  founderHero(n) {
    const R = () => this.R();
    this.heroes = this.heroes || [];
    const arc = this.pickArc(R);
    const h = { id: this.heroes.length + 1, name: this.pickHeroName(R, n), nation: n.id, born: this.year, dies: this.year + 40 + Math.floor(R() * 50) * 10, deeds: 0, conquests: 0, trait: TRAITS[Math.floor(R() * TRAITS.length)], alive: true, founder: true, arc, arcId: arc.id, role: arc.role, note: arc.note };
    this.heroes.push(h); this.speak(n, '13a');
    this.sim.add('civ', `${h.name}이(가) ${n.name}을(를) 세웠습니다`, `${arc.born(h.name, n.name)} ${h.trait}의 재능을 타고났습니다.`, 3, null, n.capital);
  }
  create(cell, pop, founder = true) {
    // 시나리오(삼국·춘추전국)는 동아시아 나라이므로 지도 위치와 무관하게 동양 문화권의 이름을 쓴다
    const cult = this.sim.scenario ? '동양' : cultureAt(cell);
    // 세워질 때의 시대는 그때 살아 있는 나라들의 평균 시대를 따른다 (동시대 기술). 연구 점수는 0에서 시작한다.
    const live = this.list.filter(x => x.alive), era = live.length ? Math.floor(live.reduce((a, x) => a + x.tech, 0) / live.length) : 0;
    const c = { id: this.nextId++, name: this.name(cult), culture: cult, type: pickType(this.R()), stance: 'build', hue: this.R() * 360, pop, stock: 0, tech: era, research: 0, stab: 60, unrest: 0, blight: 0, golden: 0, cells: [], capital: cell, peak: pop, alive: true, born: this.year, wars: 0 };
    this.list.push(c); this.claim(c, cell); if (founder) this.founderHero(c); return c;
  }
  // 집 근처 땅을 n칸까지 넓힌다
  fill(c, n) {
    for (let tries = 0; c.cells.length < n && tries < 200; tries++) {
      const i = c.cells[Math.floor(this.R() * c.cells.length)];
      const nb = nbs(i); this.claim(c, nb[Math.floor(this.R() * nb.length)]);
    }
  }
  // 시나리오: 정해진 나라를 정해진 땅에 세운다 (무작위 부족 대신)
  foundScenario() {
    const S = this.sim, sc = S.scenario, g = S.geo, SC = window.Scenarios;
    this.year = sc.startYear;
    sc.nations.forEach(nd => this.names.add(nd.name));   // 역사 이름은 새 나라 이름으로 다시 쓰이지 않게 막는다
    const made = sc.nations.map((nd, k) => {
      const home = SC.cellOf(nd.capital[0], nd.capital[1], sc.grid);
      const c = this.create(home, nd.pop, true);
      c.name = nd.name; c.tech = nd.tech; c.scenarioKey = nd.key; c.mil = nd.mil || 1; c.bold = nd.bold || 0;
      for (let i = 0; i < N; i++) if (g.nat[i] === k && i !== home) this.claim(c, i);
      return c;
    });
    // 시작부터 동맹인 나라들 (시나리오 allies: [[키, 키], ...])
    const byKey = k => made.find(n => n.scenarioKey === k);
    (sc.allies || []).forEach(([a, b]) => { const A = byKey(a), B = byKey(b); if (A && B) allyWith(this, A, B); });
    const cap = SC.cellOf(sc.nations[0].capital[0], sc.nations[0].capital[1], sc.grid);
    S.add('civ', sc.introTitle, `${made.map(n => n.name).join(', ')}. ${sc.intro}`, 4, S.sapient, cap);
    return made;
  }
  found() {
    const S = this.sim;
    if (S.scenario) return this.foundScenario();
    const s = S.sapient, home = s.home, cands = [];
    for (let i = 0; i < N; i++) if (S.elev[i] > 0 && S.temp[i] > -2 && S.temp[i] < 30) { const d = cellDist(i, home); if (d < 16) cands.push([d + this.R() * 3, i]); }
    cands.sort((a, b) => a[0] - b[0]);
    const picks = [], target = 3 + Math.floor(this.R() * 6);  // 시작 부족은 3~8개 사이에서 무작위로 정한다 (여러 부족이 처음부터 겨룬다)
    for (const [, i] of cands) { if (picks.length >= target) break; if (picks.every(p => cellDist(p, i) > 5)) picks.push(i); }
    if (!picks.length) { S.over = true; S.endReason = 'civ_fall'; return; }
    const made = picks.map(p => { const n = this.create(p, 24, false); this.fill(n, 12); return n; });
    // 문명의 첫 장면: 불을 피우는 순간, 그다음 부족들이 자리 잡는 순간을 따로 남긴다
    S.add('civ', '인류가 처음 불을 피웠습니다', `${s.name}의 후손들이 땅을 나눠 살기 시작했습니다. 밤이 길어지고, 사람들은 모닥불가에 모입니다.`, 4, s, picks[0]);
    S.add('civ', `${made.length}개의 부족이 자리 잡았습니다`, `${made.map(n => n.name).join(', ')}. 불과 도구가 세상을 바꾸기 시작합니다.`, 4, s, picks[0]);
  }
  // 1년씩 보기: 연도를 한 해씩 올리고, 열 번째 단계마다 10년치 사건을 한꺼번에 계산한다
  stepYear() {
    if (this.sim.over) return;
    this.sub = (this.sub || 0) + 1;
    if (this.sub < 10) { this.year += 1; return; }
    this.sub = 0; this.year -= 9; this.tick();
    if (this.year % 100 === 0) this.sim.climateStep();
  }
  // 시나리오: 사건과 개입력 충전을 매달 나눠 계산한다. 달마다 확률 1/120로 굴리면 10년의 기대 횟수는 예전과 같다
  monthTick() {
    if (this.sim.over) return;
    this.sim.energy = Math.min(100, this.sim.energy + 5 / 120);
    for (const c of this.list) if (c.alive && this.R() < 1 / 120) this.events(c);
    const k = 1 / 120;  // 인구·연구·민심·싸움: 10년 계산을 120번 나눈다
    for (const c of this.list) if (c.alive) this.grow(c, k);
    this.diplomacy(k);
  }
  tick() {
    if (this.sim.over) return;
    this.year += 10;
    if (!this.sim.scenario) this.sim.energy = Math.min(100, this.sim.energy + 5);  // 개입력은 10년마다 5씩 찬다 (시나리오는 monthTick에서 매달 찬다)
    this.fx = this.fx.filter(f => f.until > this.year);
    this.stanceTick();
    // 나라 사이의 기억(관계)은 서서히 잊힌다 (약 230년에 절반)
    if (this.rel) for (const k of Object.keys(this.rel)) { this.rel[k] *= .97; if (Math.abs(this.rel[k]) < .5) delete this.rel[k]; }
    // 시나리오는 인구·연구·싸움을 monthTick에서 매달 계산한다
    if (!this.sim.scenario) { for (const c of this.list) if (c.alive) this.grow(c); this.diplomacy(); }
    this.truceTick();
    if (this.sim.scenario && this.sim.scenario.coalition) this.coalitionTick();
    if (this.sim.scenario && this.sim.scenario.rebellion) this.rebellionTick();
    this.tradeTick();
    if (!this.sim.scenario) for (const c of this.list) if (c.alive) this.events(c);   // 시나리오의 사건은 monthTick에서 매달 굴린다
    for (const c of this.list) if (c.alive) this.history(c);
    this.intl();
    this.plotTick();
    this.heroTick();
    // 나라마다 인구를 100년에 한 번 기록한다 (문명 탭의 인구 그래프)
    if (this.year % 100 === 0) for (const c of this.list) if (c.alive) { (c.hist = c.hist || []).push(Math.round(c.pop)); (c.histY = c.histY || []).push(this.year); if (c.hist.length > 150) { c.hist.shift(); c.histY.shift(); } }
    // 문명 전체 추이 (맨 위 그래프들): 100년마다 총인구, 살아 있는 나라 수, 평균 기술을 남긴다
    if (this.year % 100 === 0) {
      const A = this.list.filter(x => x.alive);
      const big = A.length ? A.reduce((m, x) => x.pop > m.pop ? x : m, A[0]) : null;  // 가장 큰 나라의 민심을 함께 기록한다
      (this.series = this.series || []).push({ y: this.year, pop: Math.round(A.reduce((a, x) => a + x.pop, 0)), nations: A.length, tech: A.length ? A.reduce((a, x) => a + x.tech, 0) / A.length : 0, stab: big ? big.stab : 0 });
    }
    if (this.year % 100 === 0) this.centuryNote();
    this.speechTick();
    this.future();
    this.checkEnd();
  }
  // 백년 연감: 100년이 지날 때마다 그 시기를 한 줄로 정리해 연대기에 남긴다 (가장 큰 나라, 전쟁 수, 새로 난 영웅)
  centuryNote() {
    const S = this.sim, A = this.list.filter(x => x.alive);
    if (!A.length) return;
    const lo = this.year - 100;
    const wars = S.log.filter(e => e.type === 'civ' && e.year != null && e.year > lo && e.year <= this.year && /전쟁/.test(e.title || '')).length;
    const heroes = this.heroes.filter(h => h.born > lo && h.born <= this.year).length;
    const big = A.reduce((m, x) => x.pop > m.pop ? x : m, A[0]);
    const text = `나라 ${A.length}곳이 살아 있고, 가장 큰 나라는 ${big.name}(인구 ${Math.round(big.pop)})입니다. 이 100년 동안 전쟁 ${wars}번, 새 영웅 ${heroes}명이 나왔습니다.`;
    S.add('civ', `백년 연감: 지난 100년의 기록`, text, 1, null, big.capital);
  }
  // 종전 조약: 싸움이 끝난 지 100년이 지난 국경 이웃은 원한이 깊지 않으면 조약을 맺을 수 있다 (300년 동안 싸우지 않는다)
  truceTick() {
    if (this.year % 50 !== 0) return;
    const S = this.sim, L = this.list.filter(c => c.alive), R = () => this.R();
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const A = L[a], B = L[b], pr = this.pairs && this.pairs[[A.id, B.id].sort().join('-')];
      if (pr && pr.truce > this.year) {
        // 조약을 깨는 쪽: 전쟁 노선이거나 정복국가이면서 상대보다 훨씬 강한 나라 (50년에 2%)
        const X = [[A, B], [B, A]].find(([x, y]) => (x.stance === 'war' || x.type === 'conquest') && x.pop > y.pop * 1.2);
        if (X && R() < .02) {
          pr.truce = this.year; this.adjustRel(A, B, -40);
          S.add('civ', `${X[0].name}이(가) ${X[1].name}과의 종전 조약을 깼습니다`, '약해진 이웃을 보고 조약을 찢었습니다. 다시 칼이 국경을 넘습니다.', 4, null, X[0].capital);
        }
        continue;
      }
      if (!pr || !pr.wars || pr.year == null || this.year - pr.year < 100 || this.truced(A, B) || !this.border(A, B.id).length) continue;
      if (this.relOf(A, B) < -20 || R() > .03) continue;
      pr.truce = this.year + 300;
      this.adjustRel(A, B, 20);
      this.speak(A, '12a'); this.speak(B, '12a'); S.add('civ', `${A.name}과 ${B.name}이 종전 조약을 맺었습니다`, '오래 끌던 싸움이 멈췄습니다. 삼백 년 동안 국경에서 칼을 거둡니다.', 3, null, A.capital);
    }
  }
  // 관계 기억: 두 나라 사이의 신뢰(+)와 원한(-). -100~100.
  relOf(A, B) { return (this.rel || {})[[A.id, B.id].sort().join('-')] || 0; }
  adjustRel(A, B, d) { this.rel = this.rel || {}; const k = [A.id, B.id].sort().join('-'); this.rel[k] = Math.max(-100, Math.min(100, (this.rel[k] || 0) + d)); }
  // 노선 고르기: 나라 상황(이웃과의 원한, 동맹 수, 식량, 민심, 유형)에 점수를 매겨 가장 높은 노선을 택한다
  stanceTick() {
    if (this.year % 50 !== 0) return;
    const S = this.sim, L = this.list.filter(c => c.alive), R = () => this.R();
    const routed = c => (this.routes || []).some(r => r.a === c.id || r.b === c.id);
    for (const c of L) {
      const hostile = L.filter(o => o !== c && this.relOf(c, o) < -20 && this.border(c, o.id).length).length;
      const allies = Object.keys(this.allies || {}).filter(k => k.split('-').map(Number).includes(c.id)).length;
      const cap = c.cells.length * 14 * (1 + c.tech * .4);
      const sc = {
        war: (c.type === 'war' ? 2 : 0) + (c.type === 'conquest' ? 1.5 : 0) + hostile * .5 + (c.stock < c.pop * .1 ? 1 : 0),
        peace: (c.stab < 40 ? 1.5 : 0) + Math.min(2, allies) * 1.5 + (c.type === 'war' ? -1.5 : 0) + (hostile === 0 ? 1 : 0),
        trade: (c.type === 'trade' ? 2 : 0) + (c.type === 'scholar' ? .5 : 0) + (routed(c) ? 1 : 0),
        expand: (c.pop > cap * .7 ? 1.5 : 0) + (c.type === 'empire' ? 2 : 0) + (c.type === 'agrarian' ? 1 : 0),
        build: (c.type === 'scholar' ? 2 : 0) + (c.type === 'agrarian' ? 1 : 0) + (c.stab > 60 ? 1 : 0),
      };
      if (c.omen && c.omen.until >= this.year) sc[c.omen.stance] += 2.5;  // 예언을 받은 나라는 그 노선으로 기운다
      let best = c.stance || 'build', bv = -Infinity;
      for (const k of Object.keys(sc)) { const v = sc[k] + R() * .4; if (v > bv) { bv = v; best = k; } }
      // 신탁의 결과: 예언이 내려진 뒤 처음 노선을 정할 때, 신탁대로 갔는지 아닌지를 알려 준다
      if (c.omen && c.omen.until >= this.year && !c.omen.done) {
        c.omen.done = true;
        const hit = best === c.omen.stance;
        S.add('civ', hit ? `${c.name}, 신탁대로 ${STANCE[best].label} 노선을 택했습니다` : `${c.name}, 신탁과 달리 ${STANCE[best].label} 노선을 택했습니다`,
          hit ? '신탁이 맞았습니다. 백성은 예언이 이뤄졌다고 말합니다.' : '신탁은 힘을 쓰지 못했습니다. 민심보다 나라의 사정이 더 셌습니다.', 2, null, c.capital);
      }
      if (best !== c.stance) {
        const old = c.stance; c.stance = best;
        if (old && c.pop >= 80) S.add('civ', `${c.name}이(가) ${STANCE[best].label} 노선을 택했습니다`, pickOf(STANCE[best].alts, this.year + c.id), 2, null, c.capital);
      }
    }
  }
  // 후원이 끝나면, 후원 기간에 영웅이 무엇을 했는지 정리해 연대기에 남긴다
  patronEnd(h, host) {
    const d = h.patronDeeds || [], fav = h.arc && h.arc.favor, n = fav ? d.filter(x => x === fav).length : 0;
    h.patronDeeds = [];
    this.sim.add('civ', `${h.name}의 후원이 끝났습니다`, `후원을 받은 3번의 행동 가운데 '${fav || '재능'}' 행동을 ${n}번 골랐습니다 (${d.join(', ')}).`, 2, null, host ? host.capital : null);
  }
  grow(c, k = 1) {  // k: 이번 계산이 10년의 몇 분의 몇인지 (시나리오는 매달 1/120)
    const S = this.sim;
    c.cells = c.cells.filter(i => this.owner[i] === c.id && S.elev[i] > 0);
    if (!c.cells.length) return this.collapse(c, '영토를 모두 잃었습니다');
    if (this.owner[c.capital] !== c.id) c.capital = c.cells[0];
    // 식량 생산: 기온·물·식생이 맞을수록, 기술이 높을수록 많이 거둔다
    let yld = 0;
    for (const i of c.cells) {
      const t = S.temp[i] + this.dT(i), m = S.moist[i] + this.dM(i);
      const climate = Math.max(0, 1 - ((t - 18) / 18) ** 2), water = cl(m * 1.4, 0, 1), plant = cl(S.veg[i] * 2.2 + .2, 0, 1);
      yld += (.15 + .85 * climate) * (.25 + .75 * water) * (.4 + .6 * plant) * (1 + c.tech * .35) * (c.blight > 0 ? .5 : 1);
    }
    const cap = c.cells.length * 14 * (1 + c.tech * .4);
    c.stock = Math.min(c.pop * 3, c.stock + (yld * 1.2 * (c.type === 'agrarian' ? 1.15 : 1) - c.pop * .115) * k);
    if (c.stock < 0) { c.pop *= Math.pow(.93, k); c.stock = 0; } else c.pop *= Math.pow(c.pop > cap ? .95 : 1.012, k);
    if (c.pop > c.peak) c.peak = c.pop;
    if (c.pop < 3) return this.collapse(c, '인구가 줄어 사라졌습니다');
    // 기술 연구
    c.research += c.pop * .012 * (1 + c.tech * .3) * (c.golden > 0 ? 1.5 : 1) * (c.type === 'scholar' ? 1.25 : 1) * (c.stance === 'build' ? 1.15 : 1) * k;
    if (c.tech < 6 && c.research >= THRESH[c.tech]) {
      c.research -= THRESH[c.tech]; c.tech++;
      this.speak(c, '10'); S.add('civ', `${c.name}이(가) ${ERAS[c.tech]} 시대에 들어섰습니다`, `${ERAS[c.tech]} 기술이 퍼지며 마을이 커집니다.`, c.tech === 6 ? 4 : 2, null, c.capital);
    }
    c.blight = Math.max(0, c.blight - k); c.golden = Math.max(0, c.golden - k);
    // 민심: 먹을 것이 있고 평화로우면 안정되고, 굶주리면 불안해진다
    const target = 55 + (c.stock > 0 ? 15 : -25) - (c.blight > 0 ? 10 : 0) - (c.pop > cap ? 10 : 0) + (c.golden > 0 ? 8 : 0);
    c.stab = cl(c.stab + (target - c.stab) * (1 - Math.pow(.88, k)), 0, 100);
    c.unrest = c.stab < 25 ? c.unrest + k : Math.max(0, c.unrest - 2 * k);
    if (c.unrest > 10 && c.cells.length > 5 && this.R() < .08 * k) this.civilWar(c);
    if (c.stab < 15 && c.unrest > 15 && this.R() < .08 * k) return this.collapse(c, '내분으로 무너졌습니다');
    if (c.pop > cap * .7 && this.R() < (c.type === 'empire' ? .6 : .3) * (c.stance === 'expand' ? 1.5 : 1) * k) this.expand(c);
  }
  expand(c) {
    const S = this.sim, opts = [];
    for (const i of c.cells) for (const j of nbs(i)) if (!this.owner[j] && S.elev[j] > 0 && S.temp[j] > -4) opts.push(j);
    if (opts.length) this.claim(c, opts[Math.floor(this.R() * opts.length)]);
  }
  civilWar(c) {
    c.unrest = 0; this.speak(c, '8b');
    if (!this.room()) return;
    const half = c.cells.filter((_, k) => k % 2 === 1);
    if (half.length < 2) return;
    const n = this.create(half[0], c.pop * .4);
    n.cells = []; for (const i of half) { this.owner[i] = n.id; n.cells.push(i); } n.capital = half[0];
    c.cells = c.cells.filter(i => this.owner[i] === c.id); c.pop *= .6;
    this.sim.add('civ', `${c.name}에서 내전`, `${c.name}이(가) 둘로 갈라졌습니다. 새 나라는 ${n.name}입니다.`, 3, null, half[0]);
  }
  // 역사 사건: 독립(변방이 떨어져 나감), 식민(먼 땅에 새 나라), 병합(약한 이웃을 흡수). 조건이 맞아야 일어난다.
  history(c) {
    if (!c.alive) return;
    const r = this.R();
    if (c.cells.length >= 12 && c.stab < 45 && r < .01) return this.secede(c);
    // 식민: 인구 150 이상이고 식량 여유가 있으면 1.5% 확률로 일어난다 (나라 수 상한은 없다)
    const emp = c.type === 'empire' || c.type === 'conquest';
    if (c.pop > 150 && c.stock > c.pop * .12 && r > 1 - .015 * (c.type === 'empire' ? 2 : 1) && this.room()) return this.colonize(c);
    if (c.stab > 55 && this.R() < .0015 * (emp ? 3 : 1)) {
      const B = this.list.find(x => x !== c && x.alive && x.pop < c.pop * (emp ? .45 : .25) && this.border(c, x.id).length);
      if (B) { if (this.R() < .35) this.absorb(c, B); else this.resist(c, B); }  // 절반은 병합에 응하고, 나머지는 항전한다
    }
  }
  secede(c) {
    if (!this.room()) return;
    const S = this.sim, far = c.cells.filter(i => cellDist(i, c.capital) >= 4);
    if (far.length < 4) return;
    const seed = far[Math.floor(this.R() * far.length)], piece = far.filter(i => cellDist(i, seed) <= 3);
    if (piece.length >= c.cells.length) return;
    const n = this.create(seed, c.pop * .2);
    n.cells = []; for (const i of piece) { this.owner[i] = n.id; n.cells.push(i); } n.capital = seed;
    c.cells = c.cells.filter(i => this.owner[i] === c.id); c.pop *= .85;
    this.speak(n, '8a'); S.add('civ', `${c.name}의 변방이 독립했습니다`, `${n.name}이(가) ${c.name}에서 떨어져 나와 자기 나라를 세웠습니다.`, 3, null, seed);
  }
  colonize(c) {
    const S = this.sim, cands = [];
    for (let i = 0; i < N; i++) if (!this.owner[i] && S.elev[i] > 0 && S.temp[i] > -2 && S.temp[i] < 30) { const d = cellDist(i, c.capital); if (d >= 6 && d <= 12) cands.push(i); }
    if (!cands.length) return;
    const p = cands[Math.floor(this.R() * cands.length)], n = this.create(p, 15);
    this.fill(n, 8); n.parent = c.id;  // 식민지는 본국에 속해 있다가 독립할 수 있다
    S.add('civ', `${c.name}이(가) 식민지를 세웠습니다`, `${n.name}이(가) 먼 땅에 새로 세워졌습니다.`, 3, null, p);
  }
  absorb(c, B) {
    for (const i of B.cells) { this.owner[i] = c.id; c.cells.push(i); }
    c.pop += B.pop * .7; B.cells = [];
    this.collapse(B, `${c.name}에 병합되었습니다`);
    this.speak(B, '9a'); this.sim.add('civ', `${c.name}이(가) ${B.name}을(를) 병합했습니다`, '약한 이웃의 땅과 백성을 받아들였습니다.', 3, null, c.capital);
  }
  // 항전: 병합을 거부한 작은 나라는 싸운다. 땅이 한 칸까지 줄어도 버티다 무너지면 '끝까지 항전'으로 남는다.
  resist(c, B) {
    if (B.cells.length <= 2) this.speak(B, '9b');
    this.sim.add('civ', `${B.name}이(가) 병합을 거부하고 항전합니다`, `${c.name}의 요구를 거절하고 싸움을 택했습니다.`, 3, null, B.capital);
    // 항전은 땅이 한 칸이 남을 때까지 최대 세 번 맞붙는다. 한 번 질 때마다 땅을 잃지만, 버티는 동안은 살아 있다.
    for (let i = 0; i < 3 && B.alive && c.alive; i++) {
      this.battle(c, B, 1.2);
      if (!B.alive || B.cells.length <= 1) break;
    }
    if (!B.alive) return;
    if (B.cells.length <= 1) return this.collapse(B, `마지막 한 칸의 땅에서도 ${c.name}에 맞서 싸우다 무너졌습니다`);
    if (B.pop < 8) this.collapse(B, `백성이 줄어 ${c.name}의 군대를 더는 막지 못하고 무너졌습니다`);
  }
  // 말풍선: 상황에 맞는 대사를 고른다. 난수를 쓰지 않고 연도와 나라로 고르므로 판의 흐름은 그대로다.
  // 같은 나라는 30년에 한 번만 말하고, 같은 상황의 대사는 한 바퀴 돌 때까지 되풀이하지 않는다.
  speak(c, sit, force) {
    const all = (typeof window !== 'undefined' && window.BUBBLE_LINES) || {}, arr = all[sit];
    if (!c || !arr || !arr.length) return;
    // 세상 전체: 마지막으로 말한 해에서 10년이 지나야 다음 말을 한다. 사건이 겹쳐도 한 번에 한 마디만 뜬다.
    if (!force && this.speechYear != null && this.year - this.speechYear < 10) return;
    this.speechYear = this.year;
    if (c.spokeAt != null && this.year - c.spokeAt < 30 && sit !== '15' && sit !== '9b') return;
    c.lastSit = c.lastSit || {};
    const GAP = { 4: 150, 3: 120, 14: 100, 2: 70, 1: 70 };
    if (c.lastSit[sit] != null && this.year - c.lastSit[sit] < (GAP[sit] || 80) && sit !== '15' && sit !== '9b') return;
    c.lastSit[sit] = this.year;
    c.said = c.said || {};
    let used = c.said[sit] || [];
    if (used.length >= arr.length) used = [];
    const n = arr.length, start = Math.abs((this.year * 31 + c.id * 17 + sit.charCodeAt(0) * 7 + sit.length) | 0) % n;
    let k = start; while (used.includes(k)) k = (k + 1) % n;
    c.said[sit] = [...used, k]; c.spokeAt = this.year;
    const hero = (this.heroes || []).find(h => h.alive && h.nation === c.id);
    const text = arr[k].replace(/\{나라\}/g, c.name).replace(/\{영웅\}/g, hero ? hero.name : c.name);
    this.speechTally = this.speechTally || {}; this.speechTally[sit] = (this.speechTally[sit] || 0) + 1;
    this.speech = this.speech || []; this.speechSeq = (this.speechSeq || 0) + 1;
    this.speech.push({ id: this.speechSeq, sit, text, cell: c.capital, nation: c.name, year: this.year });
    if (this.speech.length > 20) this.speech.shift();
  }
  // 플레이어가 나라에 개입하면 그 나라가 반응한다. 전역 10년 제한은 예외지만 나라별 쿨다운은 그대로 둔다. 난수를 쓰지 않는다.
  reactTo(kind, cell) {
    const sit = { innovate: '16a', patron: '16a', cure: '16a', caravan: '16a', storm: '16b', typhoon: '16b', rivalry: '16b', prophecy: '16c' }[kind];
    if (!sit) return;
    const host = this.list.find(c => c.id === this.owner[cell] && c.alive);
    if (host) this.speak(host, sit, true);
  }
  // 지금 상황을 보고 말할 나라를 고른다 (10년마다)
  speechTick() {
    const L = this.list.filter(c => c.alive);
    if (this.year % 50 === 0) for (const c of L) c.prevCells = c.cells.length;  // 50년마다 땅 크기를 기억해 늘었는지 줄었는지 본다
    // 상황이 '새로 시작된 순간'에만 말한다. 계속 이어지는 상황(기아 등)은 처음 한 번만 말해 말풍선이 쏟아지지 않는다.
    const cands = [];
    for (const c of L) {
      const prev = c.prevCells ?? c.cells.length;
      const now = {
        4: c.blight > 0,
        3: c.stock < c.pop * .1,
        1: c.cells.length < prev * .9,
        2: c.cells.length > prev * 1.1,
        11: c.stab < 35,
        6: !!(c.omen && c.omen.until >= this.year),
        14: c.golden > 0,
        5: (this.routes || []).some(r => r.a === c.id || r.b === c.id),
      };
      const was = c.condPrev || {};
      for (const sit of ['4', '3', '1', '2', '11', '6', '14', '5']) if (now[sit] && !was[sit]) { cands.push([c, sit]); break; }
      c.condPrev = now;
    }
    // 한 번의 점검(10년)에는 세상 전체에서 한 마디만 한다. 여러 나라가 동시에 말해 쏟아지는 것을 막고, 차례를 돌린다.
    if (cands.length) { const [c, sit] = cands[(((Math.floor(this.year / 10) % cands.length) + cands.length) % cands.length)]; this.speak(c, sit); }
  }
  collapse(c, why) {
    if (!c.alive) return;
    this.speak(c, '15');
    c.alive = false; c.died = this.year;
    for (const i of c.cells) if (this.owner[i] === c.id) this.owner[i] = 0;
    c.cells = [];
    this.sim.add('civ', `${c.name} 멸망`, `${why}.`, 4, null, c.capital);
  }
  border(c, otherId) { const out = []; for (const i of c.cells) for (const j of nbs(i)) if (this.owner[j] === otherId) { out.push(i); break; } return out; }
  // 전쟁에서 이긴 나라가 빼앗는 땅: 진 나라의 땅 가운데 이긴 나라의 땅에서 가장 가까운 곳부터 k곳.
  // 국경이 맞닿아 있지 않아도 빼앗을 수 있고, 빼앗은 땅은 이긴 나라의 영역이 된다.
  frontier(l, w, k) {
    if (!w.cells.length) return [];
    const W0 = w.cells;
    return l.cells.map(i => [i, Math.min(...W0.map(j => cellDist(i, j)))]).sort((a, b) => a[1] - b[1]).slice(0, k).map(p => p[0]);
  }
  // 교역로: 가깝고 서로 떨어져 사는 두 나라가 길을 열면 양쪽 연구가 빨라진다. 국경이 맞닿거나 나라가 무너지면 끊긴다.
  gap(i, j) {
    // 거리는 일반 판의 칸(약 2.5도) 단위로 잰다. 시나리오 격자는 칸이 더 작으므로 실제 거리에 맞춰 환산한다
    const sc = this.sim.scenario;
    if (sc && sc.grid) {
      const g = sc.grid, dx = Math.abs((i % W) - (j % W)), dy = Math.abs(((i / W) | 0) - ((j / W) | 0));
      return dx * (g.lon1 - g.lon0) / W / 2.5 + dy * (g.lat1 - g.lat0) / H / 2.5;
    }
    const dx = Math.abs((i % W) - (j % W)), dy = Math.abs(((i / W) | 0) - ((j / W) | 0));
    return Math.min(dx, W - dx) + Math.min(dy, H - dy);
  }
  tradeTick() {
    const S = this.sim, R = this.routes = this.routes || [], alive = id => this.list.find(c => c.id === id && c.alive);
    for (let k = R.length - 1; k >= 0; k--) {
      const r = R[k], A = alive(r.a), B = alive(r.b);
      if (!A || !B || this.border(A, B.id).length) {
        R.splice(k, 1);
        if (A && B) S.add('civ', `${A.name}과 ${B.name}의 교역로가 끊겼습니다`, '국경이 맞닿거나 나라가 무너져 길이 막혔습니다.', 2, null, A.capital);
        continue;
      }
      A.research += .8 * (A.type === 'trade' ? 1.5 : 1); B.research += .8 * (B.type === 'trade' ? 1.5 : 1); A.stock += .5; B.stock += .5;
    }
    for (let a = 0; a < this.list.length; a++) for (let b = a + 1; b < this.list.length; b++) {
      const A = this.list[a], B = this.list[b];
      const trd = A.type === 'trade' || B.type === 'trade';
      if (!A.alive || !B.alive || A.stab < 40 || B.stab < 40 || A.pop < 60 || B.pop < 60 || A.tech < 1 || B.tech < 1 || this.gap(A.capital, B.capital) > (trd ? 16 : 12)) continue;
      if (R.some(r => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id))) continue;
      if (R.filter(r => r.a === A.id || r.b === A.id).length >= 2 || R.filter(r => r.a === B.id || r.b === B.id).length >= 2) continue;
      if (this.border(A, B.id).length || this.relOf(A, B) < -30 || this.R() > .02 * (trd ? 3 : 1) * ((A.stance === 'trade' || B.stance === 'trade') ? 1.5 : 1)) continue;
      R.push({ a: A.id, b: B.id, year: this.year }); this.tradeFormed = (this.tradeFormed || 0) + 1;
      this.adjustRel(A, B, 10);
      S.add('civ', `${A.name}과 ${B.name} 사이에 교역로가 열렸습니다`, '사신과 상인이 오가며 두 나라의 지식이 함께 자랍니다.', 2, null, A.capital);
    }
  }
  // 떠돌이 상인단이 길을 낼 상대: 주민이 있는 나라 가운데 가장 가까운 이웃 (국경이 맞닿거나 교역로가 셋 이상이면 제외)
  caravanTarget(cell) {
    const host = this.list.find(c => c.id === this.owner[cell] && c.alive); if (!host) return null;
    const R = this.routes || [], cnt = c => R.filter(r => r.a === c.id || r.b === c.id).length;
    if (cnt(host) >= 3) return null;
    let best = null, bd = Infinity;
    for (const o of this.list) {
      if (!o.alive || o === host || cnt(o) >= 3) continue;
      if (R.some(r => (r.a === host.id && r.b === o.id) || (r.a === o.id && r.b === host.id))) continue;
      if (this.border(host, o.id).length) continue;
      const d = this.gap(host.capital, o.capital);
      if (d < bd) { bd = d; best = o; }
    }
    return best ? { host, partner: best } : null;
  }
  // 두 나라가 화해 중이면 싸우지 않는다
  truced(A, B) { const pr = this.pairs && this.pairs[[A.id, B.id].sort().join('-')]; return !!pr && pr.truce > this.year; }
  // 신탁: 당신이 개입력을 바쳐 두 나라에 신탁을 내린다. 나라는 70%만 따른다. 따르지 않아도 개입력은 쓰인다.
  oracle(kind, aId, bId) {
    const S = this.sim, A = this.list.find(c => c.id === aId && c.alive), B = this.list.find(c => c.id === bId && c.alive), P = Civs.DIPLO[kind];
    if (!A || !B || A === B || !P || S.energy < P.cost || S.over) return false;
    const R = this.routes = this.routes || [], touch = this.border(A, B.id).length > 0, k = [A.id, B.id].sort().join('-');
    const pr = this.pairs && this.pairs[k], linked = R.some(r => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));
    const cnt = c => R.filter(r => r.a === c.id || r.b === c.id).length;
    if (kind === 'trade' && (linked || touch || cnt(A) >= 2 || cnt(B) >= 2)) return false;
    if (kind === 'truce' && ((!touch && !(pr && pr.wars)) || this.truced(A, B))) return false;
    S.energy -= P.cost; S.interventions++;
    const st = this.ostat = this.ostat || { ok: 0, no: 0, peace: 0 };  // 신탁 결과 집계 (업적에 쓴다)
    // 따를 확률: 두 나라 민심의 평균이 높을수록 잘 따른다 (50%에서 시작해 최대 80%)
    const follow = .5 + Math.min(.3, (A.stab + B.stab) / 2 / 300);
    if (this.R() > follow) { st.no++; S.add('civ', `${A.name}과 ${B.name}이 신탁을 무시했습니다`, '신탁은 내려졌지만 두 나라는 따르지 않았습니다.', 2, null, A.capital); return true; }
    if (kind === 'trade') {
      R.push({ a: A.id, b: B.id, year: this.year }); this.tradeFormed = (this.tradeFormed || 0) + 1;
      st.ok++; S.add('civ', `교역의 신탁이 ${A.name}과 ${B.name}을 잇습니다`, '신탁을 따라 사신이 길을 열었습니다.', 3, null, A.capital);
    } else {
      this.pairs = this.pairs || {}; const q = this.pairs[k] = this.pairs[k] || { wars: 0 }; q.truce = this.year + 300;
      st.ok++; st.peace++; S.add('civ', `화해의 신탁이 ${A.name}과 ${B.name}을 가라앉혔습니다`, '삼백 년 동안 두 나라는 싸우지 않습니다.', 3, null, A.capital);
    }
    return true;
  }
  diplomacy(k = 1) {  // k: 10년 중 이번 계산의 몫 (시나리오 매달 1/120)
    const L = this.list.filter(c => c.alive);
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const A = L[a], B = L[b];
      if (!A.alive || !B.alive || this.gap(A.capital, B.capital) > WAR_RANGE || this.truced(A, B)) continue;  // 국경이 맞닿지 않아도 수도끼리 가까우면 싸운다
      if (this.allies && this.allies[[A.id, B.id].sort().join('-')] !== undefined) continue;  // 동맹끼리는 싸우지 않는다
      // 민심이 흔들리거나 식량이 떨어지면 전쟁이 잦아진다
      const p = (A.stab < 35 || B.stab < 35 ? 2 : 1) * (A.stock < 1 || B.stock < 1 ? 1.5 : 1);
      const stanceW = (A.stance === 'peace' && B.stance === 'peace') ? .5 : 1;  // 둘 다 평화 노선이면 싸움이 줄고, 전쟁 노선은 싸움의 빈도가 아니라 배신·동맹 쪽에 영향을 준다
      const grudge = this.relOf(A, B) < -60 ? 1.3 : 1;  // 원한이 깊은 이웃과는 싸움이 잦다
      const rate = this.sim.scenario && this.sim.scenario.warRate ? this.sim.scenario.warRate : 1;  // 시나리오마다 싸움 빈도를 조절한다
      // 기회: 두 나라 중 하나가 다른 싸움에 묶여 있으면, 과감한 나라는 그 틈을 노린다 (과감성이 없는 판에서는 1배)
      const opp = (A.bold || B.bold) && (this.busy(A, B) || this.busy(B, A)) ? 1 + Math.max(A.bold || 0, B.bold || 0) * 3 : 1;
      if (this.R() < .004 * p * Math.max(warMul(A), warMul(B)) * stanceW * grudge * rate * opp * k) this.battle(A, B);
    }
  }
  // 동맹을 맺은 살아 있는 나라들의 인구 합
  allyPop(X) {
    let s = 0;
    for (const k in this.allies || {}) {
      const [i, j] = k.split('-').map(Number);
      if (i !== X.id && j !== X.id) continue;
      const Y = this.list.find(z => z.id === (i === X.id ? j : i));
      if (Y && Y.alive) s += Y.pop;
    }
    return s;
  }
  // 내란·분열 (시나리오 옵션 rebellion): 땅이 넓어진 큰 나라는 본국에서 먼 땅부터 떨어져 나갈 수 있다.
  // 같은 나라에 영웅이 가까운 시기에 둘 이상 태어나면 그 나라는 더 쉽게 갈라진다. 10년마다 본다.
  rebellionTick() {
    if (this.year % 10 !== 0) return;
    const S = this.sim;
    for (const c of this.list.filter(x => x.alive && x.cells.length >= 8)) {
      const far = c.cells.filter(i => cellDist(i, c.capital) > 3);
      if (far.length < 3) continue;
      const young = (this.heroes || []).filter(h => h.alive && h.nation === c.id && this.year - h.born < 30).length;
      const k = typeof this.sim.scenario.rebellion === 'number' ? this.sim.scenario.rebellion : 1;  // 옵션 값이 숫자면 확률 배율
      const p = .03 * k * (c.cells.length / 10) * (young >= 2 ? 3 : 1);
      if (this.R() >= p) continue;
      // 떨어져 나갈 땅: 먼 땅 중 하나를 씨앗으로, 그 주변부터 절반까지
      const seed = far[Math.floor(this.R() * far.length)];
      const order = far.slice().sort((a, b) => cellDist(a, seed) - cellDist(b, seed));
      const take = order.slice(0, Math.max(2, Math.ceil(far.length * .5)));
      const pop = Math.max(10, Math.round(c.pop * .3));
      this.owner[seed] = 0; c.cells = c.cells.filter(i => i !== seed);  // 씨앗 칸을 먼저 비워야 새 나라가 가져간다
      const n = this.create(seed, pop, false);
      for (const i of take) if (i !== seed && this.owner[i] === c.id) { this.owner[i] = n.id; n.cells.push(i); }
      c.cells = c.cells.filter(i => this.owner[i] === c.id); c.pop = Math.max(5, c.pop - pop);
      n.stab = 45; this.adjustRel(c, n, -60);
      if (young >= 2) S.add('civ', `${c.name}이 둘로 갈라졌습니다`, `${young}명의 영웅이 같은 시기에 자라나 서로 다른 뜻을 세웠습니다. ${n.name}이(가) 먼 땅을 가지고 떨어져 나갔습니다.`, 4, null, n.capital);
      else S.add('civ', `${n.name}이 독립을 선언했습니다`, `넓어진 땅을 본국이 다스리기 어려워졌습니다. ${c.name}의 먼 땅이 떨어져 나가 새 나라가 되었습니다.`, 4, null, n.capital);
    }
  }
  // 합종·연횡 (시나리오 옵션 coalition): 한 나라가 땅과 인구의 40%를 넘으면, 나머지 나라들이 서로 동맹을 맺어 맞선다.
  // 강한 나라는 과감성에 따라 연횡으로 동맹 하나를 깨뜨린다. 10년마다 본다.
  coalitionTick() {
    if (this.year % 10 !== 0) return;
    const S = this.sim, L = this.list.filter(c => c.alive && c.scenarioKey);
    if (L.length < 3) return;
    const total = L.reduce((s, x) => s + x.pop, 0), lead = L.reduce((m, x) => x.pop > m.pop ? x : m, L[0]);
    if (lead.pop / total < (this.sim.scenario.coalitionAt || .4)) return;
    const others = L.filter(x => x !== lead);
    for (let a = 0; a < others.length; a++) for (let b = a + 1; b < others.length; b++) {
      const X = others[a], Y = others[b];
      if (this.allies && this.allies[pairKey(X, Y)] !== undefined) continue;
      allyWith(this, X, Y);
      S.add('civ', `${X.name}과 ${Y.name}이 합종했습니다`, `${lead.name}의 세력이 커지자 두 나라가 손을 잡았습니다. 함께 맞서면 힘이 더해집니다.`, 4, null, X.capital);
    }
    // 합종한 나라들은 가장 강한 나라의 국경을 함께 친다 (땅이 맞닿은 나라만)
    for (const X of others) if (X.alive && lead.alive && this.border(X, lead.id).length && this.R() < .3) this.battle(X, lead);
    if (lead.bold > 0 && this.R() < lead.bold * .3) {
      const pairs = others.flatMap((X, a) => others.slice(a + 1).map(Y => [X, Y])).filter(([X, Y]) => this.allies && this.allies[pairKey(X, Y)] !== undefined);
      if (pairs.length) {
        const [X, Y] = pairs[Math.floor(this.R() * pairs.length)];
        delete this.allies[pairKey(X, Y)];
        S.add('civ', `${lead.name}의 연횡으로 ${X.name}과 ${Y.name}이 갈라섰습니다`, '이간이 먹혔습니다. 함께 맞서던 동맹이 깨졌습니다.', 4, null, lead.capital);
      }
    }
  }
  busy(X, Y) {
    for (const k in this.pairs || {}) {
      const p = this.pairs[k]; if (p.year == null || this.year - p.year > 20) continue;
      const [i, j] = k.split('-').map(Number);
      if ((i === X.id || j === X.id) && i !== Y.id && j !== Y.id) return true;
    }
    return false;
  }
  battle(A, B, bonus = 1) {  // bonus: 공격자 A의 힘에 곱하는 값 (뒷통수 같은 기습에 쓴다)
    // 나라 쌍마다 전쟁 기록을 남겨 외교 화면이 지난 충돌을 보여 줄 수 있게 한다
    this.pairs = this.pairs || {}; const pk = [A.id, B.id].sort().join('-'), pr = this.pairs[pk] = this.pairs[pk] || { wars: 0 }; pr.wars++; pr.year = this.year; this.adjustRel(A, B, -15);
    // 동맹국의 인구는 힘에 더해진다 (합종). 시나리오 옵션이 없으면 0이라 값이 그대로다.
    const co = this.sim.scenario && this.sim.scenario.coalition ? .35 : 0;
    const sa = powF(A.pop + co * this.allyPop(A), this.sim.scenario) * (1 + A.tech * .3) * milMul(A) * (A.mil || 1) * bonus * (.7 + this.R() * .6), sb = powF(B.pop + co * this.allyPop(B), this.sim.scenario) * (1 + B.tech * .3) * milMul(B) * (B.mil || 1) * (.7 + this.R() * .6);  // mil: 시나리오 나라의 군사 계수
    let w = sa >= sb ? A : B;
    const bold = Math.max(A.bold || 0, B.bold || 0);
    if (bold > 0 && this.R() < bold * UPSET) w = (A.bold || 0) >= (B.bold || 0) ? A : B;  // 전기: 과감한 쪽이 전력을 뒤집는다
    const l = w === A ? B : A;
    const base = w.type === 'war' || w.type === 'conquest' ? 6 : 4;
    let want = this.sim.scenario && this.sim.scenario.captureCells ? Math.max(base, this.sim.scenario.captureCells) : base;
    // 합종 옵션: 패자는 땅의 절반까지만 잃는다. 작은 나라가 첫 싸움에서 통째로 사라지지 않게 한다
    if (this.sim.scenario && this.sim.scenario.coalition && this.sim.scenario.rump) want = Math.min(want, Math.max(1, Math.ceil(l.cells.length * this.sim.scenario.rump)));
    const taken = this.frontier(l, w, want);  // 시나리오는 한 싸움에서 빼앗는 칸 수를 따로 정할 수 있다
    l.pop *= .8; w.pop *= .95; w.wars++; l.wars++;
    for (const i of taken) { this.owner[i] = w.id; w.cells.push(i); }
    l.cells = l.cells.filter(i => this.owner[i] === l.id);
    this.sim.add('civ', `${w.name}과 ${l.name}의 전쟁`, pickOf([`${w.name}이(가) 이겨 국경 ${taken.length}곳을 차지했습니다. ${l.name}의 인구가 크게 줄었습니다.`, `${l.name}의 깃발이 ${taken.length}곳의 국경에서 내려갔습니다. ${w.name}이(가) 그 땅을 가졌습니다.`, `${w.name}의 병사들이 국경을 넘어 ${taken.length}개의 마을을 빼앗았습니다. ${l.name}은(는) 전열을 잃었습니다.`], this.year + w.id), 3, null, taken[0] ?? w.capital);
    this.sim.log[this.sim.log.length - 1].fx = 'war'; this.sim.log[this.sim.log.length - 1].level = 2;
    // 두 나라의 영웅이 서로 맞수라면, 그 싸움이 맞수의 일로도 남는다
    const HS = this.heroes || [], ha = HS.find(h => h.alive && h.nation === A.id && h.rival != null && HS.some(f => f.id === h.rival && f.alive && f.nation === B.id));
    if (ha) {
      const hb = HS.find(f => f.id === ha.rival), hw = w === A ? ha : hb, hl = hw === ha ? hb : ha;
      hw.conquests = (hw.conquests || 0) + 1;  // 맞수가 이긴 싸움은 승자의 정복 기록이 된다
      this.sim.add('civ', `${ha.name}과 ${hb.name}, 국경에서 맞붙다`, `${hw.name}이(가) 이겨 ${w.name}의 깃발이 올랐습니다. ${hl.name}은(는) 물러났습니다.`, 3, null, taken[0] ?? w.capital);
    }
    if (!l.cells.length) this.collapse(l, '전쟁에서 져서 땅을 모두 잃었습니다');
  }
  // ---- 역사적 인물: 무작위로 태어난 영웅이 행동을 고르고, 제국을 세우거나 죽는다. 어떤 행동이 성과를 냈는지 봇이 기억해 다음 선택에 반영한다.
  heroTick() {
    const S = this.sim, L = this.list.filter(c => c.alive), R = () => this.R();
    this.heroes = this.heroes || []; this.heroW = this.heroW || { 정복: 1, 원정: 1, 개혁: 1, 포교: 1, 상재: 1 };
    this.hiddenTick(R);
    // 탄생: 인구가 많은 나라에서 가끔 영웅이 난다
    const livingHeroes = this.heroes.filter(h => h.alive && L.some(c => c.id === h.nation));
    {  // 나라마다 인구에 따라 영웅이 날 확률을 따로 굴린다 (pickHost)
      const host = this.pickHost(L, R);
      if (host) {
        const h = { id: this.heroes.length + 1, name: this.pickHeroName(R, host), nation: host.id, born: this.year, dies: this.year + 40 + Math.floor(R() * 50) * 10, deeds: 0, conquests: 0, trait: TRAITS[Math.floor(R() * TRAITS.length)], alive: true };
        // 계보: 같은 나라에서 맞수를 가진 채 죽은 영웅의 자리를, 그의 맞수가 아직 비어 있다면 다음 세대가 이어받을 수 있다
        const dad = R() < .35 ? this.heroes.filter(x => !x.alive && x.nation === host.id && x.rival != null).pop() : null;
        const heir = dad ? this.heroes.find(x => x.id === dad.rival && x.alive && x.rival == null) : null;
        // 맞수: 살아 있는 다른 나라의 영웅이 있으면 그와 맞서는 원형이 나올 확률이 높다 (두 서사가 부딪힌다)
        const foe = heir || livingHeroes.filter(f => f.nation !== host.id).sort(() => R() - .5)[0];
        if (foe && (heir || R() < .7)) {
          const pool = ARCS.filter(a => (foe.arc.rivals || []).includes(a.id));
          h.arc = pool[Math.floor(R() * pool.length)] || this.pickArc(R); h.rival = foe.id; foe.rival = h.id; h.rivalAt = foe.rivalAt = this.year;
          if (heir) h.heirOf = dad.id;
        } else h.arc = this.pickArc(R);
        h.arcId = h.arc.id; h.role = h.arc.role; h.note = h.arc.note;
        this.heroes.push(h);
        const foeH = h.rival != null ? this.heroes.find(f => f.id === h.rival) : null;
        const tail = h.heirOf != null ? ` 아버지 ${dad.name}의 맞수를 물려받았습니다.` : (foeH ? ` ${foeH.name}의 맞수로 여겨집니다.` : '');
        S.add('civ', `${h.name}이(가) ${host.name}에서 태어났습니다`, `${h.arc.born(h.name, host.name)} ${h.trait}의 재능을 타고났습니다.` + tail, 4, null, host.capital);
      }
    }
    for (const h of this.heroes) {
      if (!h.alive) continue;
      const host = L.find(c => c.id === h.nation);
      if (!host) { this.heroDie(h, null); continue; }
      if (this.year >= h.dies) { this.heroDie(h, host); continue; }
      // 특수효과: 특기마다 정해진 주기로 나라에 작용한다 (주기가 지나면 그때부터 다시 센다)
      const fxs = [HERO_FX[h.arc && h.arc.id], ...(HERO_FX2[h.arc && h.arc.id] || [])];
      h.fxAts = h.fxAts || [];
      fxs.forEach((fx, i) => { if (fx && this.year - (h.fxAts[i] ?? h.born) >= fx.every) { h.fxAts[i] = this.year; this.heroEffect(h, host, fx, L); } });
      if (R() > .08) continue;
      // 행동 고르기: 배운 가중치 × 영웅의 재능에 맞는 보너스
      const bonus = { 정복: h.trait === '정복' ? 1.5 : 1, 원정: h.trait === '탐험' ? 1.5 : 1, 개혁: h.trait === '지략' ? 1.5 : 1, 포교: h.trait === '포교' ? 1.5 : 1, 상재: h.trait === '상재' ? 1.5 : 1 };
      // 할 수 없는 행동은 고르지 않는다: 정복은 이웃이 있어야 한다
      const canConquer = L.some(x => x.id !== host.id && this.border(host, x.id).length);
      const keys = Object.keys(this.heroW).filter(k => (k !== '정복' || canConquer) && true);
      const fav = h.arc && h.arc.favor; const score = keys.map(k => this.heroW[k] * bonus[k] * (k === fav ? 1.3 : 1) * (h.patron > 0 && k === fav ? 1.8 : 1) * (.5 + R()));
      const deed = keys[score.indexOf(Math.max(...score))];
      const ok = this.doDeed(deed, h, host, L);
      if (h.patron > 0) { h.patron--; (h.patronDeeds = h.patronDeeds || []).push(deed); if (h.patron === 0) this.patronEnd(h, host); }
      h.deeds++;
      // 학습: 성과가 있으면 그 행동을 조금 더 고르고, 없으면 덜 고른다. 가중치는 1로 천천히 되돌아가며 한쪽으로 쏠리지 않게 한다.
      const w = this.heroW;
      for (const k of Object.keys(w)) w[k] = 1 + (w[k] - 1) * .995;
      w[deed] = Math.min(2.5, Math.max(.5, w[deed] + (ok ? .1 : -.05)));
    }
  }
  heroEffect(h, host, fx, L) { fx.run(this, h, host, L); }
  // 히든 영웅: 인구 15~60의 작은 나라에서만 난다 (나라마다 10년에 0.01%). 한 판에 두 번까지이며, 두 번째는 앞의 영웅이 죽은 뒤에만 태어난다.
  hiddenTick(R) {
    const hid = this.heroes.filter(h => h.hidden);
    if (hid.length >= 2 || hid.some(h => h.alive)) return;
    for (const c of this.list) {
      if (!c.alive || c.pop < 15 || c.pop > 60 || R() >= .0001) continue;
      const h = { id: this.heroes.length + 1, name: this.pickHeroName(R, c), nation: c.id, born: this.year, dies: this.year + 60 + Math.floor(R() * 30) * 10, deeds: 0, conquests: 0, trait: '정복', alive: true, hidden: true, arc: HIDDEN_ARC, arcId: HIDDEN_ARC.id, role: HIDDEN_ARC.role, note: HIDDEN_ARC.note };
      this.heroes.push(h);
      this.sim.add('civ', `★ 히든 영웅 ${h.name}이(가) 작은 나라 ${c.name}에서 태어났습니다`, `${HIDDEN_ARC.born(h.name, c.name)} 천하를 두를 재능을 타고났습니다.`, 4, null, c.capital);
      this.sim.log[this.sim.log.length - 1].fx = 'hidden';  // 지도에서 도시 둘레에 금빛 고리로 표시한다
      return;
    }
  }
  doDeed(deed, h, host, L) {
    const S = this.sim, R = () => this.R();
    if (deed === '정복') {
      const B = L.find(x => x.id !== host.id && x.alive && this.gap(host.capital, x.capital) <= WAR_RANGE && !(this.allies && this.allies[[host.id, x.id].sort().join('-')] !== undefined));
      if (!B) return false;
      const power = 1 + h.conquests * .15 + (host.tech * .1), win = R() < .45 + Math.min(.3, power / 10) * (host.pop > B.pop ? 1 : .4) + (h.patron > 0 ? .2 : 0);
      if (!win) { S.add('civ', `${h.name}의 군대가 ${B.name}에 패했습니다`, '이번 원정은 실패했지만 그의 이름은 더 널리 퍼집니다.', 3, null, host.capital); return false; }
      const taken = this.frontier(B, host, 4);
      for (const i of taken) { this.owner[i] = host.id; host.cells.push(i); }
      B.cells = B.cells.filter(i => this.owner[i] === B.id); h.conquests++; host.pop *= 1.02;
      S.add('civ', `${h.name}이(가) ${B.name}을(를) 정복했습니다`, `국경 ${taken.length}곳을 빼앗았습니다. ${host.name}의 깃발이 넓어집니다.`, 4, null, taken[0] ?? host.capital);
      if (!B.cells.length) this.collapse(B, `${h.name}에게 정복되었습니다`);
      if (h.conquests === 2 && !h.empire) { h.empire = true; S.add('civ', `${h.name}이(가) 제국을 세웠습니다`, `${host.name}은(는) 여러 나라를 아우르는 큰 제국이 되었습니다.`, 4, null, host.capital); }
      return true;
    }
    if (deed === '원정') { if (L.length >= MAX_NATIONS) return false; this.colonize(host); return true; }
    if (deed === '개혁') { host.stab = Math.min(100, host.stab + 10); host.research += 20; S.add('civ', `${h.name}이(가) 개혁을 시작했습니다`, `${host.name}의 법과 세금이 새로 짜였습니다. 백성의 살림이 나아집니다.`, 3, null, host.capital); return true; }
    if (deed === '포교') { host.golden = 8; S.add('civ', `${h.name}의 가르침이 ${host.name}에 퍼졌습니다`, '사원이 늘고 사람들이 모여 황금기를 맞았습니다.', 3, null, host.capital); return true; }
    if (deed === '상재') { host.stock += 40; host.research += 10; S.add('civ', `${h.name}이(가) 시장을 열었습니다`, `${host.name}의 상인들이 먼 곳까지 물건을 나릅니다.`, 3, null, host.capital); return true; }
    return false;
  }
  pickHost(L, R) {
    // 나라마다 인구에 따라 영웅이 날 확률을 굴린다 (인구 100명이면 10년에 2%, 150명 이상은 3%).
    // 살아 있는 영웅이 있는 나라는 절반으로 줄어, 영웅이 여러 나라에 고르게 난다.
    const busy = new Set(this.heroes.filter(h => h.alive).map(h => h.nation));
    for (const c of L.slice().sort(() => R() - .5)) {
      if (c.pop < 30) continue;
      const p = .02 * Math.min(1.5, c.pop / 100) * (busy.has(c.id) ? .5 : 1);
      if (R() < p) return c;
    }
    return null;
  }
  pickArc(R) {
    // 원형마다 배운 가중치, 최근 네 명 안에 나온 원형은 덜 고른다 (같은 이야기가 반복되지 않게)
    const w = this.arcW = this.arcW || {}, recent = this.arcRecent = this.arcRecent || [];
    const ws = ARCS.map(a => (w[a.id] ?? 1) * (recent.includes(a.id) ? .25 : 1)), sum = ws.reduce((x, y) => x + y, 0);
    let r = R() * sum, arc = ARCS[ARCS.length - 1];
    for (let i = 0; i < ARCS.length; i++) { r -= ws[i]; if (r <= 0) { arc = ARCS[i]; break; } }
    this.arcRecent = [...recent, arc.id].slice(-4);
    return arc;
  }
  heroDie(h, host) {
    h.alive = false; h.died = this.year;
    const S = this.sim;
    const epitaph = h.arc.end(h.name, host ? host.name : '어딘가');
    // 학습: 많은 일을 이룬 영웅의 원형은 다음에도 자주 나오고, 아무것도 못 남긴 원형은 덜 나온다
    const mark = h.conquests + (h.empire ? 3 : 0) + h.deeds / 4, w = this.arcW = this.arcW || {};
    w[h.arcId] = Math.min(2.5, Math.max(.4, (w[h.arcId] ?? 1) + (mark >= 2 ? .15 : -.08)));
    h.mark = Math.round(mark * 10) / 10;
    if (host) this.speak(host, '13b'); S.add('civ', `${h.name}이(가) 세상을 떠났습니다`, epitaph, 4, null, host ? host.capital : 0);
    // 맞수가 살아 있으면 그 나라 연대기에 맞수를 잃은 일을 남기고, 그 영웅이 새 맞수를 찾을 수 있게 링크를 푼다
    const foe = h.rival != null ? (this.heroes || []).find(f => f.id === h.rival && f.alive && f.rival === h.id) : null;
    if (foe) {
      foe.rival = null;
      const FH = this.list.find(c => c.id === foe.nation && c.alive);
      S.add('civ', `${foe.name}이(가) 맞수를 잃었습니다`, `${h.name}이(가) 세상을 떠나, ${foe.name}은(는) 맞설 상대 없이 남았습니다.`, 3, null, FH ? FH.capital : 0);
    }
    if (h.empire && host && host.cells.length >= 8 && this.room()) {  // 제국은 그가 죽으면 둘로 갈라진다
      const half = host.cells.filter((_, k) => k % 2 === 1), n = this.create(half[0], host.pop * .3);
      n.cells = []; for (const i of half) { this.owner[i] = n.id; n.cells.push(i); } n.capital = half[0];
      host.cells = host.cells.filter(i => this.owner[i] === host.id);
      S.add('civ', `${h.name}의 제국이 갈라졌습니다`, `${n.name}이(가) 떨어져 나와 독립했습니다.`, 4, null, half[0]);
    }
  }
  // 외교 계략 (매 틱): 협공(동맹이 같은 적을 양쪽에서 친다), 뒷통수(싸우는 동맹을 강한 나라가 등 뒤에서 친다,
  // 그 뒤 배신자와 손잡은 나라가 합세하기도 한다), 명분 전쟁(원한이 깊은 강국이 선전포고하고, 상대의 동맹이 참전한다).
  plotTick() {
    const S = this.sim, R = () => this.R(), L = this.list.filter(c => c.alive);
    // 미래 봇(FutureBot)의 세계 긴장도(war)와 인공지능 지수(ai)로 계략의 빈도를 조절한다. 봇은 2000년부터 생기므로 그 전에는 중립값을 쓴다.
    const bw = this.bot ? this.bot.w : { war: 20, ai: 0 }, mood = 1 + bw.war / 50, ai = 1 + bw.ai / 100;
    const byId = id => L.find(c => c.id === id);
    const isAlly = (X, Y) => (this.allies || {})[pairKey(X, Y)] !== undefined;
    const warRecent = (X, Y, yrs) => { const p = this.pairs && this.pairs[pairKey(X, Y)]; return !!p && p.year != null && this.year - p.year < yrs; };
    const pairsOf = Object.keys(this.allies || {}).map(k => k.split('-').map(Number)).map(([x, y]) => [byId(x), byId(y)]).filter(([A, B]) => A && B);
    // 1) 협공: 동맹 두 나라가 국경이 닿은 적을 함께 친다
    for (const [A, B] of pairsOf) {
      if (!A.alive || !B.alive || !isAlly(A, B) || R() > .06 * mood) continue;
      const C = L.find(x => x !== A && x !== B && x.alive && !isAlly(A, x) && !this.truced(A, x) && this.border(A, x.id).length && (warRecent(A, x, 60) || this.relOf(A, x) < -40));
      if (!C) continue;
      this.battle(A, C);
      if (C.alive && B.alive && !isAlly(B, C) && this.border(B, C.id).length) this.battle(B, C);
      S.add('civ', `${A.name}과 ${B.name}이 ${C.name}을 협공했습니다`, '동맹이 같은 적을 양쪽에서 몰아붙였습니다.', 4, null, C.capital);
    }
    // 2) 뒷통수: 다른 나라와 싸우는 동맹을, 더 강한 동맹이 등 뒤에서 친다. 배신자가 적과 손잡고 있으면 그 적도 합세한다.
    for (const [A, B] of pairsOf) {
      const tm = A.type === 'war' || A.type === 'conquest' ? 1.5 : 1;  // 전쟁·정복 국가는 등 뒤에서 치기를 더 자주 한다
      if (!A.alive || !B.alive || !isAlly(A, B) || A.stab < 40 || A.pop < B.pop * 1.0 || R() > .12 * mood * ai * tm) continue;
      const E = L.find(x => x !== A && x !== B && x.alive && warRecent(B, x, 60) && !isAlly(B, x));
      if (!E) continue;
      delete this.allies[pairKey(A, B)];
      this.adjustRel(A, B, -70);
      this.speak(A, '7b'); this.speak(B, '7c'); S.add('civ', `${A.name}이(가) 싸움 중인 동맹 ${B.name}의 뒤를 쳤습니다`, '믿었던 동맹이 다른 적과 맞서는 사이, 등 뒤에서 칼을 뽑았습니다.', 4, null, B.capital);
      this.battle(A, B, 1.4);
      if (B.alive && E.alive && isAlly(A, E) === false && (this.allies || {})[pairKey(A, E)] !== undefined && !isAlly(B, E)) {
        this.battle(E, B);
        S.add('civ', `${E.name}이(가) 배신자 ${A.name}과 손잡고 ${B.name}을 덮쳤습니다`, '적의 적이 친구가 되어, 두 나라가 한꺼번에 몰려들었습니다.', 4, null, B.capital);
      }
    }
    // 3) 명분 전쟁: 원한이 깊고 힘이 훨씬 센 나라가 선전포고하면, 상대의 동맹이 참전한다
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const A = L[a], B = L[b];
      if (!A.alive || !B.alive || isAlly(A, B) || this.truced(A, B) || this.relOf(A, B) > -40 || !this.border(A, B.id).length || R() > .2 * mood) continue;
      const big = A.pop > B.pop * 1.15 ? A : B.pop > A.pop * 1.15 ? B : null;
      if (!big) continue;
      const [X, Y] = big === A ? [A, B] : [B, A];
      if (X.stab < 40) continue;
      S.add('civ', `${X.name}이(가) ${Y.name}에 선전포고했습니다`, '오래 쌓인 원한을 명분 삼아 국경을 넘었습니다.', 4, null, X.capital);
      this.battle(X, Y, 1.1);
      for (const Z of L) {
        if (Z === X || Z === Y || !Z.alive || !isAlly(Y, Z) || isAlly(X, Z) || this.truced(Z, X)) continue;
        this.battle(Z, X);
        S.add('civ', `${Z.name}이(가) 동맹 ${Y.name}을(를) 돕기 위해 참전했습니다`, `${X.name}의 국경으로 군대가 밀려 들어갑니다.`, 4, null, Z.capital);
      }
    }
  }
  // 국제 정세: 동맹과 연합(세 나라가 모두 동맹이면 블록), 식민지 독립, 빈 땅의 새 나라, 국제 제재, 세계 평화회의.
  // 동맹은 같은 적과 싸우거나 교역로로 이어진 나라끼리 맺는다. 싸움이 나면 깨진다. 전쟁 중인 세계의 흐름은 미래 봇의 군사 성향에 따라 더 자주 깨진다.
  intl() {
    const S = this.sim, L = this.list.filter(c => c.alive), R = () => this.R();
    this.allies = this.allies || {}; this.blocs = this.blocs || [];
    const k2 = (a, b) => [a.id, b.id].sort().join('-');
    const hot = (A, B) => { const p = this.pairs && this.pairs[k2(A, B)]; return !!p && p.year != null && this.year - p.year < 200; };  // 최근 200년 안에 싸운 적이 있나
    const linked = (A, B) => (this.routes || []).some(r => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));
    const allied = (A, B) => this.allies[k2(A, B)] !== undefined;
    const warMood = this.bot ? 1 + this.bot.w.war / 50 : 1;
    // 1) 동맹 맺기와 깨기
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const A = L[a], B = L[b], k = k2(A, B);
      if (allied(A, B)) {
        // 동맹은 맺은 뒤 300년 동안 깨지지 않는다. 그 뒤에도 가끔만 깨지고, 전쟁 기록이 생긴 뒤에만 깨진다.
        const formed = this.allies[k], fresh = this.year - formed < 300;
        const fight = !fresh && !!this.pairs && !!this.pairs[k] && this.pairs[k].year > formed;
        if (fight || (!fresh && R() < .001 * warMood)) {
          delete this.allies[k];
          S.add('civ', `${A.name}과 ${B.name}의 동맹이 깨졌습니다`, fight ? '전쟁이 동맹을 끊었습니다.' : '서로의 이익이 어긋나 동맹을 거두었습니다.', 3, null, A.capital);
        } else if (this.border(A, B.id).length && R() < .012 * ((A.stance === 'war' || B.stance === 'war') ? 2 : 1)) {
          // 배신: 전쟁국가나 정복국가가 힘이 훨씬 세지면 동맹을 깨고 이웃의 국경을 넘는다
          const sides = [[A, B], [B, A]].filter(([X, Y]) => (X.type === 'war' || X.type === 'conquest') && X.pop > Y.pop * 1.2);
          if (sides.length) {
            const [X, Y] = sides[0];
            delete this.allies[k];
            this.adjustRel(X, Y, -60);  // 배신당한 나라는 오래 기억한다
            S.add('civ', `${X.name}이(가) 동맹 ${Y.name}을(를) 배신했습니다`, '믿었던 이웃이 약해진 틈을 타 국경을 넘었습니다.', 4, null, X.capital);
            this.battle(X, Y);
          }
        }
        continue;
      }
      if (A.stab < 50 || B.stab < 50 || R() > .03) continue;
      const enemy = L.some(C => C !== A && C !== B && hot(A, C) && hot(B, C));
      if (!enemy && !linked(A, B)) continue;
      if (this.relOf(A, B) > -20 && R() < (A.type === 'war' || B.type === 'war' ? .25 : .5) * ((A.stance === 'peace' && B.stance === 'peace') ? 1.5 : 1)) { this.allies[k] = this.year; this.adjustRel(A, B, 15); this.speak(A, '7a'); this.speak(B, '7a'); S.add('civ', `${A.name}과 ${B.name}이 동맹을 맺었습니다`, enemy ? '같은 적과 맞서기 위해 손을 잡았습니다.' : '교역로를 따라 이어진 두 나라가 서로를 지키기로 했습니다.', 3, null, A.capital); }
    }
    // 2) 연합(블록): 서로 모두 동맹인 세 나라가 모이면 연합이 된다. 한 쌍이라도 깨지면 연합도 해체된다.
    const tri = [];
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) for (let c = b + 1; c < L.length; c++) {
      const [A, B, C] = [L[a], L[b], L[c]];
      if (allied(A, B) && allied(B, C) && allied(A, C)) tri.push([A, B, C]);
    }
    const tkey = t => t.map(c => c.id).sort().join('-'), nowKeys = new Set(tri.map(tkey));
    for (const bl of this.blocs.filter(b => !nowKeys.has(b.key))) {
      S.add('civ', `${bl.name} 해체`, `${bl.names}이(가) 더는 한 연합이 아닙니다.`, 3, null, bl.cell);
    }
    this.blocs = this.blocs.filter(b => nowKeys.has(b.key));
    for (const t of tri) {
      const key = tkey(t);
      if (this.blocs.some(b => b.key === key)) continue;
      const names = t.map(c => c.name).join('·');
      this.blocs.push({ key, names, name: `${names} 연합`, cell: t[0].capital });
      S.add('civ', `${names} 연합이 탄생했습니다`, '세 나라가 서로를 지키는 연합을 맺었습니다. 연합 바깥의 나라들은 긴장합니다.', 4, null, t[0].capital);
    }
    if (this.blocs.length >= 2 && !this.campSeen) {
      this.campSeen = true;
      S.add('civ', '세계가 두 진영으로 나뉘었습니다', '연합들이 서로 맞서면서 긴장이 세계를 가로지릅니다. 이 대립은 쉽게 풀리지 않습니다.', 4, null, L[0].capital);
    }
    // 3) 식민지 독립: 본국과 멀어진 식민지가 민심을 잃으면 떨어져 나간다
    for (const c of L) {
      if (c.parent == null) continue;
      const P = L.find(x => x.id === c.parent);
      if (!P) { c.parent = null; continue; }
      if (c.stab < 55 && R() < .02) { c.parent = null; this.speak(c, '8a'); S.add('civ', `${c.name}이(가) ${P.name}에서 독립했습니다`, '식민지가 본국의 명령을 거부하고 자기 나라를 선언했습니다.', 4, null, c.capital); }
    }
    // 4) 국제 제재: 최근 싸움이 잦은 나라(전쟁을 두 번 이상 치른 나라)에 이웃들이 교역과 무기 수출을 막는다
    for (const A of L) if (A.wars >= 2 && R() < .03 && L.some(C => C !== A && hot(A, C))) {
      A.research *= .9; A.stab = Math.max(0, A.stab - 6);
      this.speak(A, '12b'); S.add('civ', `${A.name}에 국제 제재가 내려졌습니다`, '이웃 나라들이 교역을 끊고 무기 수출을 막았습니다.', 3, null, A.capital);
    }
    // 5) 세계 평화회의: 산업 시대 나라가 나오고 세 나라 이상이 남으면 한 번 열린다
    if (!this.conferenceSeen && L.length >= 3 && L.some(c => c.tech >= 5) && R() < .02) {
      this.conferenceSeen = true;
      S.add('civ', '세계 평화회의가 열렸습니다', '여러 나라 대표가 한자리에 모여 전쟁을 줄이기로 약속했습니다. 약속은 지켜질 때도, 깨질 때도 있습니다.', 4, null, L[0].capital);
    }
    // 6) 빈 땅의 새 나라: 아무도 살지 않는 땅이 남아 있으면 가끔 새 사람들이 정착해 나라를 세운다
    if (L.length < MAX_NATIONS && R() < .008) this.newState(L);
    // 7) 도시국가: 큰 나라 곁에 작은 도시가 독립된 나라로 선다 (초기 문명에 흔하다)
    if (L.length < MAX_NATIONS && L.some(c => c.tech <= 2) && R() < .012) this.cityState(L);
    // 8) 국가 형성: 기술이 비슷한 이웃 두 나라가 국경을 맞대고 하나로 뭉친다
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const A = L[a], B = L[b];
      if (!A.alive || !B.alive || Math.abs(A.tech - B.tech) > 1 || A.stab < 50 || B.stab < 50 || R() > .004) continue;
      if (!this.border(A, B.id).length) continue;
      this.unite(A, B);
    }
  }
  cityState(L) {
    const S = this.sim, seat = [];
    for (let i = 0; i < N; i++) if (!this.owner[i] && S.elev[i] > 0 && S.temp[i] > -2 && S.temp[i] < 30) {
      const near = L.some(c => cellDist(i, c.capital) <= 6);
      const far = L.every(c => cellDist(i, c.capital) > 2);
      if (near && far) seat.push(i);
    }
    if (seat.length < 3) return;
    const p = seat[Math.floor(this.R() * seat.length)], n = this.create(p, 18);
    this.fill(n, 3);
    S.add('civ', `${n.name}, 도시국가가 세워졌습니다`, '큰 나라 곁의 작은 도시가 스스로를 다스리기 시작했습니다.', 2, null, p);
  }
  unite(A, B) {
    const S = this.sim;
    for (const i of B.cells) { this.owner[i] = A.id; A.cells.push(i); }
    A.pop += B.pop * .9; A.tech = Math.max(A.tech, B.tech); B.cells = []; B.alive = false; B.died = this.year;
    S.add('civ', `${A.name}과 ${B.name}이 하나의 나라로 뭉쳤습니다`, `${A.name}이(가) ${B.name}을(를) 받아들여 더 큰 나라가 되었습니다.`, 4, null, A.capital);
  }
  newState(L) {
    const S = this.sim, seat = [];
    for (let i = 0; i < N; i++) if (!this.owner[i] && S.elev[i] > 0 && S.temp[i] > -2 && S.temp[i] < 30 && L.every(c => cellDist(i, c.capital) > 6)) seat.push(i);
    if (seat.length < 5) return;
    const p = seat[Math.floor(this.R() * seat.length)], n = this.create(p, 12);
    this.fill(n, 6);
    S.add('civ', `빈 땅에 ${n.name}이(가) 세워졌습니다`, '아무도 살지 않던 땅에 새 사람들이 정착해 나라를 세웠습니다.', 3, null, p);
  }
  // 나라가 기준을 넘기면 아직 아무도 세우지 않은 불가사의를 가끔 완성한다 (한 번에 한 개)
  tryWonder(c) {
    if (!this.wonderBuilt) this.wonderBuilt = {};
    // 테스트 모드: 주소에 ?wtest=1 을 붙이면 기술·인구 조건 없이 매 틱 불가사의를 하나씩 완성한다
    const testMode = typeof location !== 'undefined' && /[?&]wtest=1/.test(location.search);
    for (const w of WONDERS) {
      if (this.wonderBuilt[w.k]) continue;
      if (!testMode && (c.tech < w.tech || c.pop < w.pop || this.R() > .08)) continue;
      this.wonderBuilt[w.k] = { by: c.id, name: c.name, year: this.year };
      c.wonders = (c.wonders || 0) + 1; c.stab = Math.min(100, c.stab + 8);
      this.sim.add('civ', `${c.name}이(가) ${w.name}을(를) 완성했습니다`, w.text, 3, null, c.capital);
      return;
    }
  }
  events(c) {
    const S = this.sim, r = this.R();
    // 같은 사건도 문장을 바꿔 가며 쓴다 (연대기가 반복되어 보이지 않도록)
    const pick = a => a[Math.floor(this.R() * a.length)];
    this.tryWonder(c);
    if (c.pop > 20 && r < (c.cureUntil > this.year ? .005 : .01)) {  // 역병 퇴치 뒤에는 역병이 절반으로 준다
      c.pop *= .85;
      S.add('civ', pick([`${c.name}에 전염병`, `${c.name}에 열병이 번졌습니다`, `${c.name}의 역병`]),
        pick(['마을을 덮친 병으로 주민의 15%가 죽었습니다.', '병이 골목마다 번져 주민의 15%가 목숨을 잃었습니다.', '오래 가는 열병에 주민 15%가 쓰러졌습니다.']), 2, null, c.capital);
    }
    else if (r > .99) {
      c.golden = 6;
      S.add('civ', pick([`${c.name}의 황금기`, `${c.name}에 풍요의 시절이 왔습니다`]),
        pick(['풍년과 평화가 찾아왔습니다.', '곳간이 가득 차고 아이들의 웃음이 늘었습니다.', '시장마다 사람이 넘쳐 흥청거렸습니다.']), 2, null, c.capital);
    }
    else if (r > .975 && r <= .99) {
      c.blight = 4;
      S.add('civ', pick([`${c.name}에 가뭄`, `${c.name}에 메마른 해가 이어졌습니다`]),
        pick(['비가 오지 않아 곡식이 말라 죽습니다.', '논밭이 갈라지고 우물이 바닥났습니다.', '하늘만 바라보는 날이 계속되었습니다.']), 2, null, c.capital);
    }
  }
  // 끝내지 않고 알림만 한 번씩 남긴다. 게임은 모든 생명이 사라질 때만 끝난다.
  checkEnd() {
    const S = this.sim, L = this.list.filter(c => c.alive);
    const space = L.find(c => c.tech >= 6);
    if (space && !this.spaceSeen) { this.spaceSeen = true; S.add('civ', `${space.name}이(가) 우주로 나아갔습니다`, '로켓이 대기를 뚫고 올라갑니다. 이야기는 지구 밖으로 이어집니다.', 4, null, space.capital); }
    if (!L.length && !this.fallSeen) { this.fallSeen = true; S.add('civ', '모든 문명이 무너졌습니다', '남은 것은 유적뿐입니다. 생명은 아직 남아 있습니다.', 4); }
    if (this.year >= END_YEAR && !this.futureSeen) { this.futureSeen = true; S.add('civ', `서기 ${END_YEAR}년, 이후의 세계가 시작됩니다`, '관찰은 끝나지 않습니다. 이제부터는 아무도 결과를 모릅니다.', 4); }
  }
  // 서기 2000년 이후의 시나리오. 10년마다 확률적으로 하나씩 일어난다.
  // AI 봇들은 처음부터 10년마다 행동을 골라 세계의 긴장과 민심을 흔든다 (FutureBot).
  // 서기 2000년 이전에는 긴장·민심만 움직이고, 2000년 이후에만 연대기 기록과 결말 판정을 한다.
  future() {
    if (!this.bot) this.bot = new FutureBot(this);
    if (this.year < END_YEAR) return this.bot.early();
    this.bot.tick();
  }
  legacyFuture() {
    if (this.R() > .12) return;
    const S = this.sim, L = this.list.filter(c => c.alive), pick = a => a[Math.floor(this.R() * a.length)];
    const tag = t => '[이후] ' + t, kind = pick(['colony', 'climate', 'signal', 'unify', 'boom']);
    if (kind === 'colony' && L.some(c => c.tech >= 6)) { const sp = L.find(c => c.tech >= 6); sp.stab = Math.min(100, sp.stab + 10); S.add('civ', tag(`${sp.name}이(가) 달에 기지를 세웠습니다`), '지구 밖에서 사람이 살기 시작했습니다.', 3, null, sp.capital); }
    else if (kind === 'climate' && L.length) { for (const c of L) c.pop *= .97; S.add('civ', tag('기후가 바뀌고 있습니다'), '이산화탄소가 늘어 해안 도시가 물에 잠기기 시작했습니다.', 3, null, pick(L).capital); }
    else if (kind === 'signal' && L.length) { const c = pick(L); c.research += 40; S.add('civ', tag('우주에서 신호가 왔습니다'), `${c.name}의 과학자들이 규칙적인 전파를 포착했습니다.`, 3, null, c.capital); }
    else if (kind === 'unify' && L.length >= 2) {
      const a = L[0], b = L[1 + Math.floor(this.R() * (L.length - 1))];
      for (const i of b.cells) this.owner[i] = a.id; a.cells.push(...b.cells); a.pop += b.pop; a.tech = Math.max(a.tech, b.tech);
      b.cells = []; b.pop = 0; b.alive = false; b.died = this.year;
      S.add('civ', tag(`${a.name}과 ${b.name}이(가) 하나가 되었습니다`), '두 나라의 국경이 사라지고 하나의 나라가 되었습니다.', 3, null, a.capital);
    }
    else if (kind === 'boom' && L.length) { const c = pick(L); c.golden = 6; S.add('civ', tag(`${c.name}에 대도시가 들어섰습니다`), '사람들이 몰려들며 도시가 번성합니다.', 3, null, c.capital); }
  }
  // 기상·기온 개입. 성공하면 true
  // 후원할 영웅: 그 땅을 가진 나라에서 살아 있는 영웅 한 명
  patronTarget(cell) {
    const owner = this.owner[cell], host = this.list.find(c => c.id === owner && c.alive);
    return host ? (this.heroes || []).find(h => h.alive && h.nation === host.id) || null : null;
  }
  // 맞수의 신탁: 이 나라의 영웅과, 아직 맞수가 없는 다른 나라 영웅 한 쌍
  rivalryTarget(cell) {
    const h = this.patronTarget(cell); if (!h || h.rival != null) return null;
    const foe = (this.heroes || []).find(f => f.alive && f.nation !== h.nation && f.rival == null);
    return foe ? [h, foe] : null;
  }
  power(kind, cell) {
    const S = this.sim, y = this.year;
    const near = r => this.list.filter(c => c.alive && c.cells.some(i => cellDist(i, cell) < r));
    const fx = (dT, dM, r, span) => this.fx.push({ kind, cell, r, dT, dM, until: y + span });
    const R = S.constructor.POWERS[kind].range;  // 개입 범위는 sim.js의 Sim.POWERS 한 곳에서만 정한다
    if (kind === 'rain') { fx(0, .3, R, 30); const dry = near(R).filter(c => c.blight > 0).length; for (const c of near(R)) c.blight = 0; S.add('civ', '비가 내렸습니다', (dry ? `${dry}개 나라의 병든 땅이 회복했습니다. ` : '') + pickOf(['메마른 땅이 촉촉해졌습니다. 가뭄이 가셨습니다.', '마른 우물에 물이 차올랐습니다. 밭의 싹이 살아났습니다.', '오랜 가뭄 끝에 단비가 내려 곡식이 고개를 들었습니다.'], y + cell), 2, null, cell); }
    else if (kind === 'snow') { fx(-10, .1, R, 40); S.add('civ', '눈이 내렸습니다', '쌓인 눈에 농사가 어려워졌습니다.', 2, null, cell); }
    else if (kind === 'storm') { let hit = 0; for (const c of near(R)) { const k = Math.floor(c.pop * .08); c.pop -= k; hit += k; } fx(0, .2, R, 2); S.add('civ', '뇌우가 마을을 때렸습니다', `번개와 강풍에 주민 ${hit}명이 다쳤습니다.`, 3, null, cell); }
    else if (kind === 'typhoon') { const hitN = near(R).length; for (const c of near(R)) { c.pop *= .88; c.stock = 0; c.blight = 3; } fx(0, .35, R, 20); S.add('civ', '태풍이 해안을 덮쳤습니다', (hitN ? `${hitN}개 나라의 인구가 12% 줄고 식량이 바닥났습니다. ` : '') + pickOf(['바닷가 마을의 집과 밭이 쓸려 나갔습니다.', '파도가 항구를 삼키고 배들이 뭍으로 밀려 올라갔습니다.', '바람에 지붕이 날아가고 창고의 곡식이 물에 잠겼습니다.'], y + cell), 3, null, cell); }
    else if (kind === 'innovate') {
      const host = this.list.find(c => c.id === this.owner[cell] && c.alive); if (!host) return false;
      host.research += 60; S.add('civ', `${host.name}에 혁신의 바람이 불었습니다`, '학자와 장인이 새 기술을 앞당겨 찾아냅니다. 연구가 크게 앞섰습니다.', 3, null, host.capital);
      return true;
    }
    else if (kind === 'rivalry') {
      const pair = this.rivalryTarget(cell); if (!pair) return false;
      const [h, foe] = pair; h.rival = foe.id; foe.rival = h.id; h.rivalAt = foe.rivalAt = this.year;
      const A = this.list.find(c => c.id === h.nation), B = this.list.find(c => c.id === foe.nation);
      if (A) this.speak(A, '13c'); if (B) this.speak(B, '13c'); S.add('civ', `${h.name}과 ${foe.name}이 맞서게 되었습니다`, `${A ? A.name : '한 나라'}, ${B ? B.name : '다른 나라'}의 두 영웅이 서로를 맞수로 여기기 시작했습니다.`, 4, null, A ? A.capital : cell);
      return true;
    }
    else if (kind === 'patron') {
      const h = this.patronTarget(cell); if (!h) return false;
      h.patron = 3; h.patronDeeds = []; const host = this.list.find(c => c.id === h.nation), fav = h.arc && h.arc.favor;
      S.add('civ', `${h.name}에게 백성의 후원이 쏟아졌습니다`, `${host ? host.name : '그의 나라'} 사람들이 그의 뜻을 따릅니다. 앞으로 3번의 행동 동안 '${fav || '재능'}' 행동을 더 자주 고르고, 싸움에서도 힘을 얻습니다.`, 3, null, host ? host.capital : cell);
      return true;
    }
    else if (kind === 'cure') {
      for (const c of near(R)) { c.blight = 0; c.stab = Math.min(100, c.stab + 8); c.cureUntil = y + 100; }
      S.add('civ', '병마를 물리쳤습니다', '향과 약초로 마을을 정화했습니다. 이 땅은 100년 동안 병에 덜 걸립니다.', 3, null, cell);
    }
    else if (kind === 'caravan') {
      const t = this.caravanTarget(cell); if (!t) return false;
      const { host, partner } = t;
      if (this.R() > .6) { S.add('civ', `${host.name}의 상인단이 길을 잃었습니다`, '험한 산과 도적 때문에 상인단이 되돌아왔습니다. 개입력은 이미 쓰였습니다.', 2, null, host.capital); return true; }  // 성공률 60%
      const R2 = this.routes = this.routes || [];
      R2.push({ a: host.id, b: partner.id, year: y }); this.tradeFormed = (this.tradeFormed || 0) + 1;
      this.adjustRel(host, partner, 10); host.stock += 20; partner.stock += 20;
      S.add('civ', `${host.name}의 상인단이 ${partner.name}까지 길을 냈습니다`, '떠돌이 상인단이 물건과 소문을 나르며 두 나라의 교역로가 열렸습니다.', 3, null, host.capital);
    }
    else if (kind === 'prophecy') {
      const host = this.list.find(c => c.id === this.owner[cell] && c.alive); if (!host) return false;
      const hostile = this.list.some(o => o !== host && o.alive && this.relOf(host, o) < -20 && this.border(host, o.id).length);
      host.omen = { stance: hostile ? 'war' : 'peace', until: y + 50 };  // 다음 노선 결정(50년마다)에 가산점을 준다
      const want = hostile ? '전쟁' : '평화';
      S.add('civ', `${host.name}의 앞날에 신탁이 내렸습니다`, (hostile ? '"이웃과 칼을 맞대는 날이 오리라." 백성은 그 말을 듣고 칼을 갈았습니다.' : '"이웃과 손을 잡을 날이 오리라." 백성은 그 말을 믿고 장터로 나섰습니다.') + ` 50년 안에 노선을 정할 때 '${want}' 쪽으로 기웁니다.`, 3, null, host.capital);
    }
    else return false;
    S.log[S.log.length - 1].fx = { rain: 'rain', snow: 'snow', storm: 'storm', typhoon: 'typhoon', cure: 'rain', caravan: 'innov', prophecy: 'patron' }[kind];
    return true;
  }
}
// ---- 미래 시뮬레이션 (AI 봇) ----
// 다섯 정책 봇이 매 10년 행동 하나를 함께 고른다. 행동은 세계 상태(기후, 전쟁, 인공지능, 유전자, 우주, 민심)를 바꾸고,
// 상태가 한계를 넘으면 시나리오가 끝난다. 시나리오는 발전, 진화, 멸망 중 하나로 정해진다.
const FUTURE_ACTIONS = {
  space: { name: '우주 개척', desc: '달과 화성에 기지를 세웁니다' },
  green: { name: '재생에너지', desc: '화석 연료를 줄이고 기후를 안정시킵니다' },
  ai: { name: '인공지능 연구', desc: '기계 지능을 키웁니다' },
  arms: { name: '군비 확장', desc: '무기를 늘려 힘을 과시합니다' },
  genome: { name: '유전자 편집', desc: '인간의 몸과 마음을 바꾸는 기술을 연구합니다' },
  peace: { name: '국제 협약', desc: '무기를 줄이고 나라 사이의 신뢰를 쌓습니다' },
};
const FUTURE_BOTS = [
  { name: '발전파', w: { space: 2, ai: 1, genome: 1, green: 0, arms: 0, peace: 0 } },
  { name: '생태파', w: { green: 3, peace: 2, space: -1, ai: 0, genome: 0, arms: -1 } },
  { name: '군사파', w: { arms: 4, ai: 0, space: 0, peace: -2, green: -1, genome: 0 } },
  { name: '기술파', w: { ai: 2, genome: 2, space: 0, green: 0, arms: 0, peace: 0 } },
  { name: '평화파', w: { peace: 3, green: 1, arms: -2, ai: -1, space: 0, genome: 0 } },
];
// 봇이 아끼는 지표와 좋은 방향 (1: 올라야 좋다, -1: 내려야 좋다). 봇은 이 지표가 좋아진 정책을 더 믿게 된다.
const FUTURE_GOALS = { 발전파: ['space', 1], 생태파: ['climate', -1], 군사파: ['stab', 1], 기술파: ['ai', 1], 평화파: ['war', -1] };
// 판 사이 기억: 판이 끝날 때 봇의 선호를 브라우저 저장소에 합쳐 두고, 다음 판 시작 때 불러온다.
try { localStorage.removeItem('evosim.futureMemory'); } catch (e) { /* 예전 기억 자료를 정리한다 */ }
const FUTURE_END = 12000;  // 이 연도까지 끝나지 않으면 '미정'으로 관찰을 마친다
const ENDINGS = {
  climate: { title: '기후가 무너졌습니다', text: '바다와 대기가 되돌릴 수 없이 뜨거워져 문명이 사라졌습니다.', good: false },
  war: { title: '대전쟁이 모든 것을 삼켰습니다', text: '무기가 땅을 덮어 문명이 스스로 사라졌습니다.', good: false },
  decline: { title: '문명이 조용히 쇠퇴했습니다', text: '사람이 줄어 도시가 비었고, 생명은 다시 자라기 시작했습니다.', good: false },
  ai: { title: '기계 지능이 문명을 이어받았습니다', text: '인공지능이 스스로 판단하며 인류의 역할을 넘겨받았습니다.', good: null },
  post: { title: '인류가 새로운 종으로 진화했습니다', text: '유전자 편집이 몸과 마음을 바꾸어, 더 이상 옛 인류가 아닙니다.', good: null },
  space: { title: '다행성 문명이 시작되었습니다', text: '달과 화성, 우주 정거장에 사람들이 살아갑니다.', good: true },
  peace: { title: '평화로운 번영이 이어졌습니다', text: '전쟁 없이 기후를 지키며 오래 평화를 누립니다.', good: true },
  horizon: { title: '미래는 아직 정해지지 않았습니다', text: `서기 ${FUTURE_END}년까지 지켜보았습니다. 이야기는 계속될 수 있습니다.`, good: null },
};
class FutureBot {
  constructor(civ) {
    this.civ = civ; this.S = civ.sim; this.done = false; this.ending = null; this.tally = {};
    const L = civ.list.filter(c => c.alive), pop = L.reduce((a, c) => a + c.pop, 0);
    const stab = L.length ? L.reduce((a, c) => a + c.stab, 0) / L.length : 50, top = Math.max(0, ...L.map(c => c.tech));
    // 봇마다 정책별로 배운 선호는 이번 판에서만 쌓는다.
    this.adj = FUTURE_BOTS.map(() => ({}));  // 이번 판의 선호만 쓴다. 지난 판의 기억은 미래 진화 방향에 반영하지 않는다
    this.w = { pop, climate: cl((this.S.co2 || 10) * 2.5, 10, 60), war: 20, ai: 0, genome: 0, space: top >= 6 ? 15 : 0, stab };
  }
  // 서기 2000년 이전: 세계 긴장과 민심만 움직인다. 기록·결말 판정은 하지 않는다.
  early() {
    if (this.done) return;
    const before = { ...this.w }, act = this.vote();
    this.apply(act); this.drift(); this.learn(before, act);
    this.tally[act] = (this.tally[act] || 0) + 1;
  }
  // 서기 2000년: 미래 시나리오가 열린다. 인구·기후·우주·유전자 지표는 이때부터 새로 센다 (긴장·민심·인공지능은 이어진다).
  open() {
    const L = this.civ.list.filter(c => c.alive), pop = L.reduce((a, c) => a + c.pop, 0), top = Math.max(0, ...L.map(c => c.tech));
    this.opened = true; this.tally = {}; this.recent = []; this.hi = {}; this.lo = {};
    // 전쟁·인공지능 긴장은 이어지되, 옛 시대에 쌓인 만큼 바로 결말에 닿지 않도록 중간 수준으로 낮춘다.
    Object.assign(this.w, { pop, climate: cl((this.S.co2 || 10) * 2.5, 10, 60), genome: 0, space: top >= 6 ? 15 : 0, war: Math.min(this.w.war, 50), ai: Math.min(this.w.ai, 40) });
  }
  tick() {
    if (this.done) return;
    if (!this.opened) this.open();
    const before = { ...this.w }, act = this.vote();
    this.apply(act); this.drift(); this.learn(before, act);
    this.hi = this.hi || {}; for (const k of ['climate', 'war', 'ai', 'genome', 'space', 'stab']) this.hi[k] = Math.max(this.hi[k] || 0, this.w[k]);  // 판 동안 가장 높았던 압력 (결말 진단용)
    this.lo = this.lo || {}; if (this.civ.year >= 4000) for (const k of ['pop', 'war', 'stab']) this.lo[k] = Math.min(this.lo[k] ?? 1e9, this.w[k]);  // 서기 4000년 이후 가장 낮았던 값
    this.tally[act] = (this.tally[act] || 0) + 1;
    if (this.civ.year % 50 === 0) this.report(act);
    this.check();
  }
  vote() {
    const w = this.w, score = {}, R = () => this.civ.R();
    for (const k of Object.keys(FUTURE_ACTIONS)) score[k] = 0;
    FUTURE_BOTS.forEach((bot, i) => { for (const k of Object.keys(FUTURE_ACTIONS)) score[k] += (bot.w[k] || 0) + (this.adj[i][k] || 0) + (R() - .5) * 3; });
    if (w.climate > 55) score.green += 2;  // 기후가 나빠지면 생태파의 목소리가 커진다
    if (w.war > 55) score.peace += 2;
    if (w.stab < 35) score.peace += 1;
    // 같은 정책이 연달아 뽑히면 사회가 질린다: 최근 네 번 안에 나온 정책은 점수가 깎인다
    for (const k of this.recent || []) score[k] -= 1.5;
    // 피로: 이번 판에서 많이 고른 정책일수록 봇들이 질린다 (우주 정책 쏠림 방지)
    const total = Object.values(this.tally).reduce((a, b) => a + b, 0) || 1;
    for (const k of Object.keys(score)) score[k] -= Math.max(0, (this.tally[k] || 0) / total - .2) * 40;  // 한 정책이 전체의 20%를 넘으면 강하게 깎는다
    // 가장 높은 점수만 고르지 않고, 점수에 따라 확률로 고른다 (점수가 비슷하면 여러 정책이 번갈아 나온다)
    const keys = Object.keys(score), top = Math.max(...keys.map(k => score[k])), T = 1.5;
    const wts = keys.map(k => Math.exp((score[k] - top) / T)), wsum = wts.reduce((a, b) => a + b, 0);
    let r = R() * wsum, pick = keys[keys.length - 1];
    for (let i = 0; i < keys.length; i++) { r -= wts[i]; if (r <= 0) { pick = keys[i]; break; } }
    this.recent = [...(this.recent || []), pick].slice(-4);
    return pick;
  }
  apply(k) {
    const w = this.w;
    if (k === 'space') { w.space += 2.5 + this.civ.R(); w.pop *= 1.01; w.climate += 1; w.stab += 1; w.war += .6; }  // 우주 경쟁은 강대국끼리 무기 경쟁을 부른다
    else if (k === 'green') { w.climate -= 4; w.pop *= .995; }
    else if (k === 'ai') { w.ai += 3; w.stab -= 1; w.war += .5; }
    else if (k === 'arms') { w.war += 4; w.ai += 1; w.stab -= 1; }
    else if (k === 'genome') { w.genome += 2.1; w.stab -= 2.5; w.war += .4; }  // 유전자 편집은 사회를 흔들고 갈등을 부른다
    else if (k === 'peace') { w.war -= 5; w.stab += 4; w.ai -= 1; }
  }
  drift() {
    const w = this.w;
    w.climate += .6 + w.pop / 9000;  // 사람이 많을수록 기후에 주는 부담이 커진다 (녹색 정책만으로는 버티기 어려워진다)
    w.pop *= 1.003 - Math.max(0, w.climate - 60) / 400 * .05;  // 기후가 60을 넘으면 인구가 줄기 시작한다
    w.war += (.5 + w.pop / 9000 + (w.stab < 40 ? .5 : 0)) * (w.stab >= 70 ? .4 : 1);  // 민심이 안정되면 긴장이 잘 쌓이지 않는다  // 사람이 많을수록 나라 사이의 긴장도 쌓인다. 평화 정책이 꾸준히 눌러야 한다
    if (w.stab > 30) w.ai += .1;
    w.genome += .05;
    w.stab += (68 - w.stab) * .05 - (w.climate > 70 ? 1 : 0) - (w.climate > 65 ? 1.5 : 0) - (w.war > 40 ? .8 : 0);  // 기후 악화와 장기 전쟁은 민심을 깎는다
    w.climate = cl(w.climate, 0, 100); w.war = cl(w.war, 0, 100); w.ai = cl(w.ai, 0, 100); w.genome = cl(w.genome, 0, 100); w.space = cl(w.space, 0, 100); w.stab = cl(w.stab, 0, 100);
  }
  // 학습: 봇이 아끼는 지표가 이번 정책 뒤에 좋아졌으면 그 정책을 더 믿고, 나빠졌으면 덜 믿는다. 오래된 믿음은 조금씩 잊는다.
  learn(before, act) {
    FUTURE_BOTS.forEach((bot, i) => {
      const [m, dir] = FUTURE_GOALS[bot.name], r = cl((this.w[m] - before[m]) * dir / 4, -1, 1), a = this.adj[i];
      a[act] = cl((a[act] || 0) * .99 + .2 * r, -1.2, 1.2);
    });
  }
  check() {
    const w = this.w, y = this.civ.year;
    let key = null;
    if (w.climate >= 100) key = 'climate';
    else if (w.war >= 100) key = 'war';
    else if (w.ai >= 100) key = 'ai';
    else if (w.genome >= 100) key = 'post';
    else if (w.war <= 8 && w.stab >= 70 && w.climate < 55 && w.ai < 75 && w.genome < 80 && y >= 4000) key = 'peace';  // 전쟁이 잦아든 채 민심이 안정되고 기후가 버틸 때 평화가 이어진다
    else if (w.space >= 100 && w.climate < 65 && w.war <= 30) key = 'space';  // 기후가 나쁘거나 전쟁 중이면 우주 이주는 끝까지 가지 못한다
    else if (w.pop < 2 || w.stab <= 3 || (y >= 4000 && w.stab <= 40)) key = 'decline';  // 민심이 무너지면 문명은 조용히 쇠퇴한다
    else if (y >= FUTURE_END) key = 'horizon';
    if (key) this.finish(key);
  }
  report(act) {
    const L = this.civ.list.filter(c => c.alive), c = L[0];
    if (!c) return;
    this.S.add('civ', `[미래 ${this.civ.year}] ${FUTURE_ACTIONS[act].name}`, `${FUTURE_BOTS.length}개 정책 봇이 의견을 모아 "${FUTURE_ACTIONS[act].name}"을(를) 택했습니다. ${FUTURE_ACTIONS[act].desc}.`, 2, null, c.capital);
  }
  // 이번 판의 선호를 기억에 섞는다: 예전 기억 60%, 이번 판 40%. 여러 판이 쌓일수록 봇의 성격이 굳는다.
  finish(key) {
    this.done = true; this.ending = key;
    const E = ENDINGS[key];
    this.S.add('civ', `[미래] ${E.title}`, E.text, 4, null, (this.civ.list.find(c => c.alive) || { capital: 0 }).capital);
    this.S.over = true; this.S.endReason = 'future:' + key;
  }
}
Civs.FUTURE_ACTIONS = FUTURE_ACTIONS; Civs.ENDINGS = ENDINGS; Civs.FUTURE_BOTS = FUTURE_BOTS;
Civs.ERAS = ERAS; Civs.END_YEAR = END_YEAR; Civs.WONDERS = WONDERS;
Civs.TYPE_LABEL = k => (NATION_TYPES[k] || { label: '' }).label;
Civs.STANCE_LABEL = k => (STANCE[k] || { label: '건설' }).label;
Civs.DIPLO = { trade: { name: '교역의 신탁', cost: 20 }, truce: { name: '화해의 신탁', cost: 25 } };
if (typeof window !== 'undefined') { window.Civs = Civs; window.CivTHRESH = THRESH; window.HeroFx = HERO_FX; window.HeroFx2 = HERO_FX2; }
if (typeof module !== 'undefined') module.exports = { Civs, ERAS, END_YEAR, THRESH };
})();
