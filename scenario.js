/* 시나리오 모드 데이터. 판의 격자(가로 72칸, 세로 36칸, 한 칸 5도)에 맞춰 땅을 정한다.
   칸은 가운데 좌표가 상자(box) 안에 들면 그 상자의 땅으로 본다.
   나라 상자는 순서대로 칸을 차지한다. 먼저 쓴 나라가 겹치는 칸을 가진다. */
(function () {
  'use strict';
  const W = 72, H = 36, N = W * H;
  const cellOf = (lat, lon) => {
    const x = Math.min(W - 1, Math.max(0, Math.floor((lon + 180) / 5)));
    const y = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / 5)));
    return y * W + x;
  };
  const cellLL = i => ({ lat: 90 - ((Math.floor(i / W)) + 0.5) * 5, lon: -180 + ((i % W) + 0.5) * 5 });
  const inBox = (i, b) => { const c = cellLL(i); return c.lat >= b[0] && c.lat <= b[1] && c.lon >= b[2] && c.lon <= b[3]; };

  // 상자 형식: [위도 남쪽, 위도 북쪽, 경도 서쪽, 경도 동쪽]
  const SANGUO218 = {
    id: 'sanguo218',
    title: '삼국 — 218년 말, 촉의 형주',
    seed: 218218,
    startYear: 218,
    history: { outcome: 'wei', text: '위가 263년 촉을 무너뜨리고, 265년 진(晉)이 위를 잇고, 280년 오를 무너뜨려 통일했습니다' },
    captureCells: 10,  // 싸움 한 번에 빼앗는 국경 칸 수 (기본 4~6). 패배한 나라가 끝까지 남는 일을 줄인다
    warRate: 40,      // 싸움 빈도 배율. 1이면 60년 동안 거의 싸우지 않아 삼국이 그대로 남는다. 40이면 위의 통일이 약 2/3의 판에서 나온다 (40판 시험)
    judgeYear: 278,   // 진(晉)의 통일은 280년. 판은 10년 단위라 278년 상태로 판정한다.
    landBox: [18, 46, 96, 126],
    seaBoxes: [[33, 45, 118, 123], [24, 33, 123, 126]],   // 황해·발해 쪽 바다, 동중국해 쪽 바다
    nations: [
      { key: 'shu', name: '촉한', capital: [30.6, 104.1], pop: 90, tech: 2,
        boxes: [[24, 35, 100, 110], [24, 35, 110, 116]] },   // 익주·한중, 형주 북부와 남부
      { key: 'wu', name: '동오', capital: [32.0, 118.8], pop: 100, tech: 2,
        boxes: [[22, 33, 114, 123]] },                       // 강동
      { key: 'wei', name: '위', capital: [36.3, 114.5], pop: 150, tech: 3, mil: 1.3,
        boxes: [[33, 45, 98, 121]] }                         // 중원, 관중, 화북, 농서
    ]
  };

  const LIST = { sanguo218: SANGUO218 };

  // 시나리오의 땅 모양을 판 격자로 만든다. 구역 밖의 칸은 무작위 지형을 그대로 쓴다(elev NaN).
  function geometry(sc) {
    const land = new Uint8Array(N), nat = new Int16Array(N).fill(-1), elev = new Float32Array(N).fill(NaN), region = [];
    for (let i = 0; i < N; i++) {
      if (!inBox(i, sc.landBox)) continue;
      const sea = sc.seaBoxes.some(b => inBox(i, b));
      land[i] = sea ? 0 : 1;
      elev[i] = sea ? -0.15 : 0.15;
      if (!sea) region.push(i);
    }
    sc.nations.forEach((nd, k) => {
      for (let i = 0; i < N; i++) if (nat[i] < 0 && land[i] && nd.boxes.some(b => inBox(i, b))) nat[i] = k;
    });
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
