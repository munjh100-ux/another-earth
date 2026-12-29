/* 외부 에셋 불러오기: Tiny Creatures 생물 시트 (CC0). 나무·산 등 지형 그림은 tools/gen_terrain_sprites.py로 만든 것을 쓴다. */
(function () {
'use strict';
const SHEET = 'assets/tiny-creatures/tiny-creatures/Tilemap/tilemap.png';
// 생물 종류 -> Tiny Creatures 시트 칸 [열, 행] 목록 (16x16 칸, 1px 간격)
const KIND_TILES = {
  '어류': [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 0], [7, 1], [7, 2], [7, 3], [7, 4]],
  '고래': [[7, 2], [6, 2]],
  '물범': [[17, 3], [17, 4]],
  '양서류': [[14, 7], [14, 9]],
  '파충류': [[4, 0], [4, 1], [14, 6], [14, 8]],
  '공룡': [[3, 3], [3, 4], [11, 0], [11, 3]],
  '익룡': [[3, 1], [13, 0]],
  '새': [[13, 4], [15, 0], [15, 4], [13, 5], [13, 3]],
  '짐승': [[16, 0], [16, 1], [16, 2], [16, 3], [16, 4], [15, 1], [15, 2], [15, 3], [15, 5], [15, 6], [15, 7], [15, 8], [15, 9], [17, 0]],
  '곤충': [[14, 0], [14, 1], [14, 3]],
  '날벌레': [[14, 1], [14, 0]],
  '거미': [[14, 2], [14, 5]],
  '문어': [[9, 8], [9, 9]],
  '해파리': [[12, 2], [12, 0]],
  '갑각류': [[14, 3], [12, 1]],
  '바다전갈': [[13, 2], [14, 3]],
  '민달팽이': [[14, 5], [9, 2]],
  '연체류': [[14, 5]],
  '조개': [[14, 4]],
  '버섯': [[1, 3]],
  '균류': [[1, 3]],
  '산호': [[12, 1]]
};
const A = { ready: false, sheet: null, trees: {}, tiles: {}, onload: null };
const hash01 = id => { let h = Math.imul(id | 0, 2654435761) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const img = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('불러오기 실패: ' + src)); i.src = src; });
// 종별 생명체 그림(assets/species)과 문명 장면 그림(assets/scenes). tools/gen_art.py가 만든다.
A.spIndex = null; A.spImgs = {}; A.scIndex = null; A.scImgs = {}; A.terIndex = null; A.terImgs = {};
A.loadArt = function () {
  fetch('assets/species/index.json').then(r => r.ok ? r.json() : null).then(j => { A.spIndex = j; if (j && A.onload) A.onload(); }).catch(() => {});
  fetch('assets/terrain/index.json').then(r => r.ok ? r.json() : null).then(j => { A.terIndex = j; if (j && A.onload) A.onload(); }).catch(() => {});
  fetch('assets/scenes/index.json').then(r => r.ok ? r.json() : null).then(j => { A.scIndex = j; if (j && A.onload) A.onload(); }).catch(() => {});
};
// 그림 한 장을 캐시에서 돌려준다. 없으면 불러오기를 시작하고 null을 돌려준다 (다 읽히면 onload로 다시 그린다)
A.artFile = function (cache, dir, file) {
  if (!cache[file]) { cache[file] = 'loading'; img(dir + file).then(i => { cache[file] = i; if (A.onload) A.onload(); }).catch(() => { cache[file] = 'fail'; }); return null; }
  return cache[file] instanceof HTMLImageElement ? cache[file] : null;
};
// 종에 맞는 그림 두 장 (번갈아 보여 움직임을 준다). 종 이름이 목록에 없으면 null.
A.speciesFrames = function (sp) {
  if (!A.spIndex) return null;
  const L = A.spIndex[sp.kind];
  if (!L || !L.length) return null;
  const a = A.artFile(A.spImgs, 'assets/species/', L[sp.id % L.length]), b = A.artFile(A.spImgs, 'assets/species/', L[(sp.id + 1) % L.length]);
  return a && b ? [a, b] : null;
};
// 지형 장식 그림(나무, 산, 언덕, 바위, 빙산, 화산). tools/gen_terrain_sprites.py가 만든다. h는 칸마다 정해진 0~1 값이다.
A.terrainImg = function (kind, h) {
  const L = A.terIndex && A.terIndex[kind];
  if (!L || !L.length) return null;
  return A.artFile(A.terImgs, 'assets/terrain/', L[Math.floor(h * L.length) % L.length]);
};
// 장면 두 프레임 (key: war, build, plague 등)
A.sceneFrames = function (key) {
  if (!A.scIndex || !A.scIndex[key]) return null;
  const L = A.scIndex[key];
  const a = A.artFile(A.scImgs, 'assets/scenes/', L[0]), b = A.artFile(A.scImgs, 'assets/scenes/', L[1] || L[0]);
  return a && b ? [a, b] : null;
};
A.load = async function () {
  A.loadArt();
  try {
    A.sheet = await img(SHEET);
    A.ready = true;
  } catch (e) { console.warn('외부 에셋을 쓰지 못해 기본 그림으로 표시합니다.', e.message); }
  if (A.onload) A.onload();
};
// 시트에서 16x16 한 칸을 잘라 캐시한다
A.tile = function (c, r) {
  const k = c + ',' + r;
  if (!A.tiles[k]) { const cv = document.createElement('canvas'); cv.width = cv.height = 16; cv.getContext('2d').drawImage(A.sheet, c * 17, r * 17, 16, 16, 0, 0, 16, 16); A.tiles[k] = cv; }
  return A.tiles[k];
};
// 칸에 실제 그림이 있는지 (완전히 투명한 칸은 빈 아이콘이 되므로 고르지 않는다)
A.tileHasPixels = function (c, r) {
  const k = 'px' + c + ',' + r;
  if (A.tiles[k] === undefined) {
    try {  // 파일로 열면 캔버스가 막혀 읽을 수 없다. 그때는 그림이 있다고 치고 넘어간다
      const d = A.tile(c, r).getContext('2d').getImageData(0, 0, 16, 16).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      A.tiles[k] = n > 0;
    } catch (e) { A.tiles[k] = true; }
  }
  return A.tiles[k];
};
A.creatureFor = function (kind, id) {
  const list = KIND_TILES[kind];
  if (!A.ready || !list) return null;
  const ok = list.filter(([c, r]) => A.tileHasPixels(c, r));
  if (!ok.length) return null;
  const [c, r] = ok[Math.floor(hash01(id) * ok.length)];
  return A.tile(c, r);
};
window.Assets = A;
})();
