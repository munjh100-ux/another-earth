/* 시나리오 모드 데이터. 판의 격자(가로 144칸, 세로 72칸, 한 칸 2.5도)에 맞춰 땅을 정한다.
   칸은 가운데 좌표가 상자(box) 안에 들면 그 상자의 땅으로 본다.
   나라 상자는 순서대로 칸을 차지한다. 먼저 쓴 나라가 겹치는 칸을 가진다. */
(function () {
  'use strict';
  const W = 144, H = 72, N = W * H;
  const DEG = 360 / W;   // 한 칸의 경도 폭 (도). 세로는 180 / H
  const cellOf = (lat, lon) => {
    const x = Math.min(W - 1, Math.max(0, Math.floor((lon + 180) / DEG)));
    const y = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / (180 / H))));
    return y * W + x;
  };
  const cellLL = i => ({ lat: 90 - ((Math.floor(i / W)) + 0.5) * (180 / H), lon: -180 + ((i % W) + 0.5) * DEG });
  const inBox = (i, b) => { const c = cellLL(i); return c.lat >= b[0] && c.lat <= b[1] && c.lon >= b[2] && c.lon <= b[3]; };

  // 중국 대륙 해안선·국경 (경도, 위도). 이 선 안쪽이 땅, 밖은 바다
  const CHINA_COAST = [[131,43],[130.6,42.4],[128.1,41.6],[126,40.8],[124.3,40],[121.5,38.9],[122.3,39.6],[121,40.9],[119.7,40],[118,39.2],[117.7,38.8],[118.8,38],[118,37.8],[119,37.2],[120.7,37.7],[122.6,37.4],[120.5,36.8],[119.6,35.2],[120.6,34],[121,32.5],[121.9,31.4],[121.9,29.5],[120.2,27.5],[119.6,25.8],[117,23.6],[114.2,22.2],[111,21.5],[110.2,20.3],[109.8,21.6],[108,21.5],[106.7,22.6],[104.5,22.8],[102,22.5],[101.2,21.5],[100.3,21.3],[99,21.8],[98,24.2],[97.5,27.5],[98.7,28.2],[96.5,28.4],[94,29],[91.5,27.8],[88.5,27.9],[86,27.9],[84,28.8],[81.2,30.2],[79,31],[78.6,34.4],[77,35.6],[75,37],[74,38.5],[73.6,39.5],[75.5,40.5],[80,42.1],[82.5,45],[85.5,47.1],[87.8,49.1],[90.5,47.8],[91.5,45.8],[95,44.3],[96.5,42.8],[100,42.5],[105,41.6],[111,43.4],[115,45.3],[117.5,46.3],[119.8,46.7],[119.2,48.3],[116.5,49.8],[119,50.3],[120.5,52.5],[123,53.5],[126.5,52.9],[127.8,49.8],[130.5,48.5],[134.2,48.3],[133.2,47.5],[131.2,45]];
  const inCoast = (lat, lon) => { let c = false; const P = CHINA_COAST; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const [xa, ya] = P[a], [xb, yb] = P[b]; if ((ya > lat) !== (yb > lat) && lon < (xb - xa) * (lat - ya) / (yb - ya) + xa) c = !c; } return c; };

  // 상자 형식: [위도 남쪽, 위도 북쪽, 경도 서쪽, 경도 동쪽]
  const SANGUO218 = {
    id: 'sanguo218',
    title: '삼국 — 218년 말, 촉의 형주',
    introTitle: '218년 말, 삼국이 맞섰습니다',
    intro: '촉한은 익주와 형주 북부, 동오는 강동, 위는 중원과 관중을 쥐고 있습니다.',
    seed: 218218,
    startYear: 218,
    history: { outcome: 'wei', text: '위가 263년 촉을 무너뜨리고, 265년 진(晉)이 위를 잇고, 280년 오를 무너뜨려 통일했습니다' },
    captureCells: 20,  // 싸움 한 번에 빼앗는 국경 칸 수 (기본 4~6). 40이면 한 번의 싸움에 나라가 무너진다
    warRate: 80,    // 싸움 빈도 배율. 200이면 228년에 오가 무너졌다(40판 위 통일 40). 80: 40판 위 26·분열 12·오 2
    reach: 14,      // 수도에서 14도(약 5칸) 밖의 변경(서역·몽골 고원)은 빈 땅
    judgeYear: 278,   // 진(晉)의 통일은 280년. 판은 10년 단위라 278년 상태로 판정한다.
        landBox: [19, 54, 73, 135],   // 중국 대륙 범위 (시작 화면 확대 기준)
    coast: CHINA_COAST,
    seaBoxes: [[33, 45, 120, 140], [20, 33, 122, 140]],   // 황해·발해, 동중국해 (해안선 동쪽)
    // 강역(boxes)은 나라 순서대로 칸을 차지한다. 먼저 쓴 나라가 겹치는 칸을 가진다.
    nations: [
      { key: 'shu', name: '촉한', capital: [30.6, 104.1], pop: 90, tech: 2,
        boxes: [[26, 34, 101, 110], [25, 31, 109, 114.9]] },   // 익주·한중, 형주 남부(장사·강릉 쪽)
      { key: 'wu', name: '동오', capital: [32.0, 118.8], pop: 100, tech: 2, mil: 1.5,
        boxes: [[22, 33, 114.9, 123]] },   // 강동 (장강 동쪽)
      { key: 'wei', name: '위', capital: [36.3, 114.5], pop: 150, tech: 3, mil: 1.3,
        boxes: [[31, 45, 100, 118], [33, 40, 114, 123]] }   // 중원·관중·화북·농서, 강북(서주 쪽)
    ]
  };

  // 전국 후기: 기원전 300년. 초가 가장 강하고, 진은 서쪽에서 힘을 기르고 있다. 판정은 기원전 221년 진의 통일.
  const WARRING300 = {
    id: 'warring300',
    title: '전국 후기 — 기원전 300년, 초의 세력',
    introTitle: '기원전 300년, 여섯 나라가 맞섰습니다',
    intro: '초가 가장 강하고, 진은 서쪽 관중에서 힘을 기르고 있습니다. 제·조·위·연이 중원과 북쪽을 나눠 쥐고 있습니다.',
    seed: 300221,
    startYear: -300,
    judgeYear: -221,
    warRate: 80,   // 40판: 진 30·초 4·분열 6 (200이면 진 37, 싸움이 너무 빨리 끝난다)
    reach: 14,
    // 전국은 내란 규칙을 끈다: 진의 통일이 분열로 뒤집히는 것을 막기 위해 (시험: 켜면 진 6/40, 끄면 33/40)
    coalition: false,  // 합종·연횡 옵션 (시험 결과 역전을 크게 늘리지 못해 기본은 끔)
    captureCells: 20,
    history: { outcome: 'qin', text: '진이 한·조·위·초·연·제를 차례로 무너뜨리고 기원전 221년 통일했습니다' },
        landBox: [19, 54, 73, 135],   // 중국 대륙 범위 (시작 화면 확대 기준)
    coast: CHINA_COAST,
    seaBoxes: [[36, 50, 120, 140], [20, 32, 122, 140]],   // 발해·황해, 동중국해
    // 강역 순서 = 우선순위. 진은 관중·파촉(316년 정복)을, 초는 장강 중·하류를 가진다.
    nations: [
      { key: 'qin', name: '진', capital: [34.3, 108.7], pop: 110, tech: 3, mil: 2.0, bold: 1, boxes: [[28, 41, 100, 111]] },   // 진의 군사 계수 2.0: 내란을 끈 상태에서 40판 중 33 통일
      { key: 'chu', name: '초', capital: [30.0, 112.2], pop: 170, tech: 3, bold: 0.2, boxes: [[24, 32.5, 109, 122], [32.5, 34, 109, 112]] },
      { key: 'zhao', name: '조', capital: [36.6, 114.5], pop: 120, tech: 3, bold: 0.2, boxes: [[37, 41, 110, 116]] },   // 산서 북부·하북 서부
      { key: 'wei', name: '위', capital: [34.8, 114.3], pop: 110, tech: 3, bold: 0.3, boxes: [[32, 37, 112, 118]] },   // 대량(개봉)·하남 중부
      { key: 'qi', name: '제', capital: [36.8, 118.0], pop: 130, tech: 3, bold: 0.1, boxes: [[35, 40.5, 116.5, 123]] },   // 산동
      { key: 'yan', name: '연', capital: [41.5, 116.4], pop: 90, tech: 2, bold: 0.1, boxes: [[38, 46, 110, 125]] }   // 하북 북부·요동
    ]
  };

  // 영웅 목록: 그 시대 인물만 등장한다. k는 나라 key (그 나라에서 나는 영웅은 그 나라 목록에서 먼저 고른다)
SANGUO218.heroes = [
  { n: '유비', k: 'shu' }, { n: '관우', k: 'shu' }, { n: '장비', k: 'shu' }, { n: '제갈량', k: 'shu' }, { n: '조운', k: 'shu' }, { n: '황충', k: 'shu' }, { n: '마초', k: 'shu' }, { n: '강유', k: 'shu' },
  { n: '손권', k: 'wu' }, { n: '육손', k: 'wu' }, { n: '여몽', k: 'wu' }, { n: '한당', k: 'wu' }, { n: '주태', k: 'wu' }, { n: '서성', k: 'wu' }, { n: '여범', k: 'wu' },
  { n: '조조', k: 'wei' }, { n: '조비', k: 'wei' }, { n: '하후돈', k: 'wei' }, { n: '하후연', k: 'wei' }, { n: '허저', k: 'wei' }, { n: '장료', k: 'wei' }, { n: '서황', k: 'wei' }, { n: '우금', k: 'wei' }, { n: '사마의', k: 'wei' },
];
// 춘추전국: 만화 킹덤의 인물. 한글 표기는 한자음으로 옮긴 것이다
WARRING300.heroes = [
  { n: '영정', k: 'qin' }, { n: '이신', k: 'qin' }, { n: '왕기', k: 'qin' }, { n: '몽무', k: 'qin' }, { n: '몽오', k: 'qin' }, { n: '몽염', k: 'qin' }, { n: '왕전', k: 'qin' }, { n: '왕분', k: 'qin' }, { n: '환기', k: 'qin' }, { n: '여불위', k: 'qin' }, { n: '이사', k: 'qin' }, { n: '채택', k: 'qin' }, { n: '마론', k: 'qin' }, { n: '몽의', k: 'qin' }, { n: '창문군', k: 'qin' }, { n: '벽', k: 'qin' }, { n: '등', k: 'qin' },
  { n: '창평군', k: 'chu' }, { n: '항익', k: 'chu' }, { n: '한명', k: 'chu' }, { n: '임무군', k: 'chu' },
  { n: '이목', k: 'zhao' }, { n: '염파', k: 'zhao' }, { n: '방훤', k: 'zhao' }, { n: '만극', k: 'zhao' },
  { n: '오경', k: 'wei' }, { n: '오봉명', k: 'wei' },
  { n: '장인', k: 'han' }, { n: '성회', k: 'han' }, { n: '나곤', k: 'han' }, { n: '마관', k: 'han' },
  { n: '악의', k: 'yan' }, { n: '극신', k: 'yan' },
];

const LIST = { sanguo218: SANGUO218, warring300: WARRING300 };

  // 시나리오의 땅 모양을 판 격자로 만든다. 구역 밖의 칸은 무작위 지형을 그대로 쓴다(elev NaN).
  function geometry(sc) {
    const land = new Uint8Array(N), nat = new Int16Array(N).fill(-1), elev = new Float32Array(N), region = [];
    // 수도 칸은 먼저 그 나라 것으로 정한다
    sc.nations.forEach((nd, k) => { const ci = cellOf(nd.capital[0], nd.capital[1]); if (ci >= 0 && ci < N) nat[ci] = k; });
    const caps = sc.nations.map(nd => nd.capital);
    for (let i = 0; i < N; i++) {
      const c = cellLL(i), isLand = inCoast(c.lat, c.lon);
      land[i] = isLand ? 1 : 0; elev[i] = isLand ? 0.15 : -0.15;
      if (!isLand) continue;
      // 1) 역사 강역: 나라 순서대로 상자 안의 칸을 차지한다
      if (nat[i] < 0) {
        const k = sc.nations.findIndex(nd => (nd.boxes || []).some(b => inBox(i, b)));
        if (k >= 0) nat[i] = k;
      }
      // 2) 상자 밖의 빈 땅은 가장 가까운 수도의 나라가 가진다 (국경은 수도 사이의 중간선)
      if (nat[i] < 0) {   // 빈 땅은 가장 가까운 수도의 나라가 가진다 (국경은 수도 사이의 중간선)
        let best = 0, bd = Infinity;
        caps.forEach((p, k) => { const dy = c.lat - p[0], dx = (c.lon - p[1]) * Math.cos(c.lat * Math.PI / 180), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } });
        if (sc.reach && bd > sc.reach * sc.reach) { land[i] = 1; continue; }   // 수도에서 먼 변경(초원·고원)은 빈 땅으로 둔다
        nat[i] = best;
      }
      region.push(i);
    }
    return { land, nat, elev, region };
  }

  window.Scenarios = {
    byId: id => LIST[id] || null,
    list: Object.values(LIST),
    cellOf,
    cellLL,
    geometry
  };
})();
