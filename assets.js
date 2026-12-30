/* 실제 투명 PNG 스프라이트 로더 (assets/sprites/)
   모든 지형 타일, 나무·산 소품, 10단계 도시, 10단계 교역/전투 유닛,
   8종 재해·날씨 이펙트, 22종 앤틱 골드 아이콘·배지 이미지를 불러온다. */
(function () {
'use strict';
const BASE = 'assets/sprites/';
const cache = {};
let loaded = 0, total = 0, onReady = null;

function resolveUrl(rel) {
  if (window.__SPRITE_DATA_URIS__ && window.__SPRITE_DATA_URIS__[rel]) {
    return window.__SPRITE_DATA_URIS__[rel];
  }
  return BASE + rel + '?v=png11';
}

function load(key, rel) {
  total++;
  const img = new Image();
  img.onload = () => {
    cache[key] = img;
    loaded++;
    if (onReady) onReady();
  };
  img.onerror = () => { loaded++; };
  img.src = resolveUrl(rel);
}

// 지형 타일 텍스처
for (const n of ['grass', 'flowers', 'desert', 'dunes', 'shallow', 'deep', 'ocean_w', 'rock_g', 'snow']) {
  load('tile_' + n, `tiles/${n}.png`);
}
// 자연 소품 (나무, 과일나무, 소나무, 눈소나무, 야자수, 덤불, 선인장, 바위, 설산)
for (const n of ['broad', 'fruit', 'pine', 'snowpine', 'palm', 'bush', 'cactus', 'rock', 'peak']) {
  load('prop_' + n, `props/${n}.png`);
}
// 10단계 도시 진화 스프라이트
for (let i = 0; i < 10; i++) load(`city_${i}`, `cities/city_${i}.png`);
// 10단계 교역 유닛 (육상/해상) & 전투 유닛
for (let i = 0; i < 10; i++) {
  load(`trade_l_${i}`, `units/trade_l_${i}.png`);
  load(`trade_s_${i}`, `units/trade_s_${i}.png`);
  load(`war_${i}`, `units/war_${i}.png`);
}
// 8종 재해·날씨 VFX 스프라이트
for (const n of ['volcano', 'impact', 'rain', 'snow', 'storm', 'typhoon', 'heat', 'cold']) {
  load('vfx_' + n, `vfx/${n}.png`);
}
// 6종 불가사의 랜드마크 스프라이트
for (const n of ['pyramid', 'wall', 'library', 'cathedral', 'observatory', 'station']) {
  load('wonder_' + n, `wonders/${n}.png`);
}
// 22종 앤틱 골드 UI 아이콘 & 이벤트 배지
const ICONS = [
  'rain', 'snow', 'storm', 'typhoon', 'heat', 'cold',
  'volcano', 'impact', 'patron', 'innov', 'rivalry', 'coin',
  'food', 'prod', 'sci', 'culture', 'mil', 'peace',
  'plague', 'famine', 'golden', 'wonders',
  // 외교 아이콘 3종 · 나라 유형 6종 · 노선 2종
  'alliance', 'treaty', 'betrayal',
  'type_trade', 'type_war', 'type_empire', 'type_conquest', 'type_scholar', 'type_agrarian',
  'stance_expand', 'stance_build',
  // 새 개입 아이콘 3종 (역병 퇴치 · 떠돌이 상인단 · 예언)
  'cure', 'caravan', 'prophecy'
];
for (const n of ICONS) {
  load('icon_' + n, `icons/${n}.png`);
}
// 연대기 큰 사건 장면 아이콘 6종 (전쟁·역병·기근·황금기·불가사의·영웅의 죽음)
const EVENTS = ['event_war', 'event_plague', 'event_famine', 'event_golden', 'event_wonder', 'event_hero_fallen'];
for (const n of EVENTS) load(n, `events/${n}.png`);
// 나라 문장 10종. 나라 번호를 10으로 나눈 나머지로 고른다
const CREST_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
for (const i of CREST_IDS) load('crest_' + i, `crests/crest_${i}.png`);
// 영웅 초상 18종 (영웅 인물 이름 → 파일명)
const PORTRAITS = {
  '정복자': '01_conqueror', '천하왕': '01_conqueror','법전편찬자': '02_lawgiver', '떠돌이시인': '03_poet', '항해가': '04_navigator',
  '상인왕자': '05_merchant_prince', '예언자': '06_prophet', '봉기지도자': '07_rebel_leader', '노예출신장군': '08_slave_general',
  '망명왕자': '09_exiled_prince', '은둔학자': '10_hermit_scholar', '유목칸': '11_nomad_khan', '여왕': '12_queen',
  '발명가': '13_inventor', '해적두목': '14_pirate_captain', '궁정황제': '15_emperor', '평화사절': '16_envoy',
  '수호자': '17_guardian', '기사단장': '18_knight_captain'
};
for (const [id, f] of Object.entries(PORTRAITS)) load('portrait_' + id, `heroes/hero_${f}.png`);

window.Sprites = {
  get: k => cache[k] || null,
  tile: n => cache['tile_' + n] || null,
  prop: n => cache['prop_' + n] || null,
  city: t => cache[`city_${Math.max(0, Math.min(9, t | 0))}`] || null,
  trade: (t, onSea) => cache[`trade_${onSea ? 's' : 'l'}_${Math.max(0, Math.min(9, t | 0))}`] || null,
  war: t => cache[`war_${Math.max(0, Math.min(9, t | 0))}`] || null,
  vfx: n => cache['vfx_' + n] || null,
  wonder: n => cache['wonder_' + n] || null,
  icon: n => cache['icon_' + n] || null,
  iconUrl: n => resolveUrl(`icons/${n}.png`),
  eventUrl: n => resolveUrl(`events/${n}.png`),
  crest: id => cache['crest_' + CREST_IDS[Math.abs(id | 0) % CREST_IDS.length]] || null,
  crestUrl: id => resolveUrl(`crests/crest_${CREST_IDS[Math.abs(id | 0) % CREST_IDS.length]}.png`),
  portraitUrl: arcId => PORTRAITS[arcId] ? resolveUrl(`heroes/hero_${PORTRAITS[arcId]}.png`) : null,
  ready: () => loaded >= total,
  progress: () => total ? loaded / total : 1,
  setOnReady: fn => { onReady = fn; }
};
})();
