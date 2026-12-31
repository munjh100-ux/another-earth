/* 시나리오 모드 데이터. 판의 격자(가로 144칸, 세로 72칸, 한 칸 2.5도)에 맞춰 땅을 정한다.
   칸은 가운데 좌표가 상자(box) 안에 들면 그 상자의 땅으로 본다.
   나라 상자는 순서대로 칸을 차지한다. 먼저 쓴 나라가 겹치는 칸을 가진다. */
(function () {
  'use strict';
  const W = 144, H = 72, N = W * H;
  // 격자 좌표계. 기본(WORLD)은 전 세계, 시나리오는 자기 범위(grid)를 같은 칸 수로 나눈다
  const WORLD = { lat0: -90, lat1: 90, lon0: -180, lon1: 180 };
  const cellOf = (lat, lon, g = WORLD) => {
    const x = Math.min(W - 1, Math.max(0, Math.floor((lon - g.lon0) / ((g.lon1 - g.lon0) / W))));
    const y = Math.min(H - 1, Math.max(0, Math.floor((g.lat1 - lat) / ((g.lat1 - g.lat0) / H))));
    return y * W + x;
  };
  const cellLL = (i, g = WORLD) => ({
    lat: g.lat1 - ((Math.floor(i / W)) + 0.5) * ((g.lat1 - g.lat0) / H),
    lon: g.lon0 + ((i % W) + 0.5) * ((g.lon1 - g.lon0) / W)
  });
  const inBox = (i, b, g) => { const c = cellLL(i, g); return c.lat >= b[0] && c.lat <= b[1] && c.lon >= b[2] && c.lon <= b[3]; };

  // 중국 대륙 해안선·국경 (경도, 위도). 이 선 안쪽이 땅, 밖은 바다
  const CHINA_COAST = [[131,43],[130.6,42.4],[128.1,41.6],[126,40.8],[124.3,40],[121.5,38.9],[122.3,39.6],[121,40.9],[119.7,40],[118,39.2],[117.7,38.8],[118.8,38],[118,37.8],[119,37.2],[120.7,37.7],[122.6,37.4],[120.5,36.8],[119.6,35.2],[120.6,34],[121,32.5],[121.9,31.4],[121.9,29.5],[120.2,27.5],[119.6,25.8],[117,23.6],[114.2,22.2],[111,21.5],[110.2,20.3],[109.8,21.6],[108,21.5],[106.7,22.6],[104.5,22.8],[102,22.5],[101.2,21.5],[100.3,21.3],[99,21.8],[98,24.2],[97.5,27.5],[98.7,28.2],[96.5,28.4],[94,29],[91.5,27.8],[88.5,27.9],[86,27.9],[84,28.8],[81.2,30.2],[79,31],[78.6,34.4],[77,35.6],[75,37],[74,38.5],[73.6,39.5],[75.5,40.5],[80,42.1],[82.5,45],[85.5,47.1],[87.8,49.1],[90.5,47.8],[91.5,45.8],[95,44.3],[96.5,42.8],[100,42.5],[105,41.6],[111,43.4],[115,45.3],[117.5,46.3],[119.8,46.7],[119.2,48.3],[116.5,49.8],[119,50.3],[120.5,52.5],[123,53.5],[126.5,52.9],[127.8,49.8],[130.5,48.5],[134.2,48.3],[133.2,47.5],[131.2,45]];
  // 중국 격자: 가로 144칸이 경도 71~137도, 세로 72칸이 위도 17~56도를 덮는다 (한 칸 약 0.46°×0.54°).
  // 일반 판과 같은 1× 배율에서 중국 전체가 화면에 들어온다.
  const CHINA_GRID = { lat0: 17, lat1: 56, lon0: 71, lon1: 137 };
  // 지형: 고원·산맥(고도), 강·호수(물), 숲·사막(습도). 좌표는 실제 지형을 본떠 손으로 찍은 것이다 (lat, lon)
  const CHINA_FEATURES = {
    highland: [{ box: [30, 38, 80, 98], e: 0.6 }, { box: [27, 31, 80, 96], e: 0.8 }],   // 티베트 고원, 히말라야(남쪽 설산)
    ridges: [
      { pts: [[40.5, 74.5], [42.2, 80], [43.5, 88], [43.8, 94]], w: 1.0, e: 0.5 },      // 천산
      { pts: [[49.2, 86], [47.5, 88.5], [46.5, 91]], w: 0.8, e: 0.5 },                  // 알타이
      { pts: [[36.5, 79], [36, 86], [35.5, 92], [35, 98]], w: 1.1, e: 0.55 },           // 곤륜
      { pts: [[34.5, 103], [33.5, 107], [33.7, 111], [34.2, 114]], w: 0.8, e: 0.45 },   // 진령
      { pts: [[38.5, 111.5], [37.5, 113.5], [36.2, 114.8]], w: 0.7, e: 0.45 },          // 태행산맥
      { pts: [[49.5, 119], [47, 120.8], [43, 122.3]], w: 0.9, e: 0.42 },                // 대흥안령
      { pts: [[26.3, 111], [25.6, 114.5], [25.3, 118]], w: 0.7, e: 0.42 },              // 남령
      { pts: [[28.5, 116.5], [26.2, 118.2]], w: 0.6, e: 0.4 },                          // 무이산
      { pts: [[27.5, 101], [26, 103.5]], w: 1.2, e: 0.4 },                              // 윈난 고원
      { pts: [[31.5, 105.5], [31.5, 109.5]], w: 0.5, e: 0.4 }                           // 대파산(쓰촨 동쪽)
    ],
    rivers: [
      { w: 0.28, pts: [[35.8, 96], [35.6, 100], [36.5, 103], [38.8, 106], [39.8, 108.5], [40.5, 110.5], [38.5, 110.8], [36, 110.5], [34.8, 110.8], [34.6, 113.5], [35.2, 115.5], [37.5, 117.2], [37.9, 119.3]] },   // 황하
      { w: 0.32, pts: [[33, 91.5], [31.2, 96], [29.8, 100.5], [28.5, 103.5], [29.6, 106.5], [30.5, 109.5], [30.2, 112], [30.2, 114.5], [30.5, 117.2], [31.2, 119.5], [31.6, 121.5], [31.9, 123]] },   // 장강
      { w: 0.3, pts: [[24.5, 104], [23.5, 107.5], [23.2, 110.5], [22.8, 113.5], [22.2, 114.8]] }   // 주강
    ],
    lakes: [
      { c: [36.9, 100.2], r: [0.35, 0.7] },   // 청해호
      { c: [29.2, 112.9], r: [0.55, 0.65] },  // 동정호
      { c: [29.1, 116.2], r: [0.8, 0.45] },   // 파양호
      { c: [31.2, 120.2], r: [0.3, 0.45] },   // 태호
      { c: [33.2, 118.8], r: [0.3, 0.5] }     // 홍택호
    ],
    forest: [
      { box: [40, 50, 120, 133], m: 0.85 },   // 동북 삼림
      { box: [22, 28, 101, 110], m: 0.9 },    // 윈난·광시 열대림
      { box: [28, 33, 102, 108], m: 0.8 },    // 쓰촨 분지
      { box: [25, 31, 113, 121], m: 0.75 },   // 강남 숲
      { box: [32, 40, 118, 124], m: 0.55 }    // 화북 평원 (숲이 드문 곳)
    ],
    desert: [
      { box: [37, 41.5, 78, 90], m: 0.05 },   // 타클라마칸
      { box: [39.5, 44, 100, 113], m: 0.12 }  // 고비
    ]
  };
  // 점에서 선분(들)까지의 거리 (도 단위, 경도는 위도에 맞춰 줄인다)
  function distToPolyline(lat, lon, pts) {
    const k = Math.cos(lat * Math.PI / 180);
    let best = Infinity;
    for (let j = 0; j < pts.length - 1; j++) {
      const [ay, ax] = pts[j], [by, bx] = pts[j + 1];
      const px = (lon - ax) * k, py = lat - ay, vx = (bx - ax) * k, vy = by - ay;
      const t = Math.max(0, Math.min(1, (px * vx + py * vy) / ((vx * vx + vy * vy) || 1)));
      const dx = px - vx * t, dy = py - vy * t;
      best = Math.min(best, Math.hypot(dx, dy));
    }
    return best;
  }
  const inBoxLL = (lat, lon, b) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3];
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
    captureCells: 300,  // 싸움 한 번에 빼앗는 국경 칸 수. 격자가 촘촘해져 칸 수를 크게 잡았다 (일반 판보다 훨씬 많음)
    allies: [['shu', 'wu']],   // 시작부터 촉·오는 동맹이다 (서로 싸우지 않는다)
    warRate: 80,    // 싸움 빈도 배율. 200이면 228년에 오가 무너졌다(40판 위 통일 40). 80: 40판 위 26·분열 12·오 2
    reach: 14,      // 수도에서 14도(약 5칸) 밖의 변경(서역·몽골 고원)은 빈 땅
    judgeYear: 278,   // 진(晉)의 통일은 280년. 판은 10년 단위라 278년 상태로 판정한다.
        landBox: [19, 54, 73, 135],   // 중국 대륙 범위 (시작 화면 확대 기준)
    coast: CHINA_COAST, grid: CHINA_GRID, features: CHINA_FEATURES,
    seaBoxes: [[33, 45, 120, 140], [20, 33, 122, 140]],   // 황해·발해, 동중국해 (해안선 동쪽)
    // 강역(boxes)은 나라 순서대로 칸을 차지한다. 먼저 쓴 나라가 겹치는 칸을 가진다.
    nations: [
      { key: 'shu', name: '촉한', capital: [30.6, 104.1], pop: 90, tech: 2,
        boxes: [[26, 34, 101, 110], [25, 31, 109, 114.9]] },   // 익주·한중, 형주 남부(장사·강릉 쪽)
      { key: 'wu', name: '동오', capital: [32.0, 118.8], pop: 100, tech: 2, mil: 1.8,
        boxes: [[22, 33, 114.9, 123]] },   // 강동 (장강 동쪽)
      { key: 'wei', name: '위', capital: [36.3, 114.5], pop: 150, tech: 3, mil: 1.1,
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
    captureCells: 200,
    history: { outcome: 'qin', text: '진이 한·조·위·초·연·제를 차례로 무너뜨리고 기원전 221년 통일했습니다' },
        landBox: [19, 54, 73, 135],   // 중국 대륙 범위 (시작 화면 확대 기준)
    coast: CHINA_COAST, grid: CHINA_GRID, features: CHINA_FEATURES,
    seaBoxes: [[36, 50, 120, 140], [20, 32, 122, 140]],   // 발해·황해, 동중국해
    // 강역 순서 = 우선순위. 진은 관중·파촉(316년 정복)을, 초는 장강 중·하류를 가진다.
    nations: [
      { key: 'qin', name: '진', capital: [34.3, 108.7], pop: 110, tech: 3, mil: 1.5, bold: 1, boxes: [[28, 41, 100, 111]] },   // 진의 군사 계수 1.5 (2.0이면 100판 중 진 86, 초 13. 1.5면 진 50, 초 42로 두 나라가 겨룬다)
      { key: 'chu', name: '초', capital: [30.0, 112.2], pop: 170, tech: 3, mil: 0.9, bold: 0.2, boxes: [[24, 32.5, 109, 122], [32.5, 34, 109, 112]] },
      { key: 'zhao', name: '조', capital: [36.6, 114.5], pop: 120, tech: 3, mil: 1.5, bold: 0.2, boxes: [[37, 41, 110, 116]] },   // 산서 북부·하북 서부
      { key: 'wei', name: '위', capital: [34.8, 114.3], pop: 110, tech: 3, mil: 1.5, bold: 0.3, boxes: [[32, 37, 112, 118]] },   // 대량(개봉)·하남 중부
      { key: 'qi', name: '제', capital: [36.8, 118.0], pop: 130, tech: 3, bold: 0.1, boxes: [[35, 40.5, 116.5, 123]] },   // 산동
      { key: 'yan', name: '연', capital: [41.5, 116.4], pop: 90, tech: 2, mil: 1.8, bold: 0.1, boxes: [[38, 46, 110, 125]] }   // 하북 북부·요동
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

  // 시나리오의 땅 모양을 판 격자로 만든다. 격자는 시나리오의 범위(grid)를 덮는다.
  function geometry(sc) {
    const g = sc.grid || WORLD, F = sc.features || null;
    const land = new Uint8Array(N), nat = new Int16Array(N).fill(-1), elev = new Float32Array(N), region = [];
    const moist = new Float32Array(N).fill(NaN);
    // 수도 칸은 먼저 그 나라 것으로 정한다 (강과 호수가 수도를 덮지 않게 뒤에서도 땅으로 둔다)
    const capCells = sc.nations.map(nd => cellOf(nd.capital[0], nd.capital[1], g));
    sc.nations.forEach((nd, k) => { const ci = capCells[k]; if (ci >= 0 && ci < N) nat[ci] = k; });
    const caps = sc.nations.map(nd => nd.capital);
    for (let i = 0; i < N; i++) {
      const c = cellLL(i, g), isLand = inCoast(c.lat, c.lon);
      land[i] = isLand ? 1 : 0; elev[i] = isLand ? 0.15 : -0.15;
      if (!isLand) continue;
      // 0) 지형: 강·호수는 물, 산맥·고원은 높이를 올린다 (수도 칸 제외)
      if (F && nat[i] < 0 && isWaterAt(F, c)) { land[i] = 0; elev[i] = -0.02; continue; }
      if (F) {
        for (const b of F.highland) if (inBoxLL(c.lat, c.lon, b.box)) elev[i] = Math.max(elev[i], b.e);
        for (const r of F.ridges) if (distToPolyline(c.lat, c.lon, r.pts) <= r.w) elev[i] = Math.max(elev[i], r.e);
        for (const f of F.forest) if (inBoxLL(c.lat, c.lon, f.box)) moist[i] = f.m;
        for (const d of F.desert) if (inBoxLL(c.lat, c.lon, d.box)) moist[i] = d.m;
      }
      // 1) 역사 강역: 나라 순서대로 상자 안의 칸을 차지한다
      if (nat[i] < 0) {
        const k = sc.nations.findIndex(nd => (nd.boxes || []).some(b => inBox(i, b, g)));
        if (k >= 0) nat[i] = k;
      }
      // 2) 상자 밖의 빈 땅은 가장 가까운 수도의 나라가 가진다 (국경은 수도 사이의 중간선)
      if (nat[i] < 0) {
        let best = 0, bd = Infinity;
        caps.forEach((p, k) => { const dy = c.lat - p[0], dx = (c.lon - p[1]) * Math.cos(c.lat * Math.PI / 180), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } });
        if (sc.reach && bd > sc.reach * sc.reach) { land[i] = 1; continue; }   // 수도에서 먼 변경(초원·고원)은 빈 땅으로 둔다
        nat[i] = best;
      }
      region.push(i);
    }
    // 수도 칸은 반드시 땅이다
    for (const ci of capCells) if (ci >= 0 && ci < N) { land[ci] = 1; elev[ci] = Math.max(elev[ci], 0.15); }
    return { land, nat, elev, region, moist, grid: g };
  }
  function isWaterAt(F, c) {
    for (const r of F.rivers) if (distToPolyline(c.lat, c.lon, r.pts) <= r.w) return true;
    for (const l of F.lakes) { const dy = (c.lat - l.c[0]) / l.r[0], dx = (c.lon - l.c[1]) / l.r[1]; if (dy * dy + dx * dx <= 1) return true; }
    return false;
  }

  window.Scenarios = {
    byId: id => LIST[id] || null,
    list: Object.values(LIST),
    cellOf,
    cellLL,
    WORLD,
    geometry
  };
})();
