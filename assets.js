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
  return BASE + rel + '?v=png8';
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
  'plague', 'famine', 'golden', 'wonders'
];
for (const n of ICONS) {
  load('icon_' + n, `icons/${n}.png`);
}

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
  ready: () => loaded >= total,
  progress: () => total ? loaded / total : 1,
  setOnReady: fn => { onReady = fn; }
};
})();
