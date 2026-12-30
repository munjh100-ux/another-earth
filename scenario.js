/* 시나리오 모드 데이터. 판의 격자(가로 72칸, 세로 36칸, 한 칸 5도)에 맞춰 땅을 정한다.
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

  // 상자 형식: [위도 남쪽, 위도 북쪽, 경도 서쪽, 경도 동쪽]
  const SANGUO218 = {
    id: 'sanguo218',
    title: '삼국 — 218년 말, 촉의 형주',
    introTitle: '218년 말, 삼국이 맞섰습니다',
    intro: '촉한은 익주와 형주 북부, 동오는 강동, 위는 중원과 관중을 쥐고 있습니다.',
    seed: 218218,
    startYear: 218,
    history: { outcome: 'wei', text: '위가 263년 촉을 무너뜨리고, 265년 진(晉)이 위를 잇고, 280년 오를 무너뜨려 통일했습니다' },
    captureCells: 20,  // 싸움 한 번에 빼앗는 국경 칸 수 (기본 4~6). 패배한 나라가 끝까지 남는 일을 줄인다
    warRate: 100,   // 격자 2배 기준으로 다시 맞춤 (60판 시험: 위 통일 56/60)      // 싸움 빈도 배율. 1이면 60년 동안 거의 싸우지 않아 삼국이 그대로 남는다. 40이면 위의 통일이 약 2/3의 판에서 나온다 (40판 시험)
    judgeYear: 278,   // 진(晉)의 통일은 280년. 판은 10년 단위라 278년 상태로 판정한다.
    landBox: [8, 54, 70, 140],   // 중국 대륙과 주변 (몽골·티베트·만주·동남아 일부 포함)
    seaBoxes: [[33, 45, 120, 140], [20, 33, 122, 140]],   // 황해·발해, 동중국해 (해안선 동쪽)
    nations: [
      { key: 'shu', name: '촉한', capital: [30.6, 104.1], pop: 90, tech: 2,
        boxes: [[26, 35, 102, 109], [25, 32, 109, 114.9]] },   // 익주·한중, 형주 (장강 서쪽)   // 익주·한중, 형주 북부와 남부
      { key: 'wu', name: '동오', capital: [32.0, 118.8], pop: 100, tech: 2,
        boxes: [[22, 33, 114.9, 123]] },   // 강동 (장강 동쪽)                       // 강동
      { key: 'wei', name: '위', capital: [36.3, 114.5], pop: 150, tech: 3, mil: 1.3,
        boxes: [[32, 45, 98, 121]] }                         // 중원, 관중, 화북, 농서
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
    warRate: 100,  // 격자 2배 기준 (60판 시험: 진 7, 초 6, 분열 29; 진의 군사 계수 1.5 유지)
    rebellion: 3,      // 내란·분열 확률 배율 (숫자 3). 땅 8칸 이상, 본국에서 먼 땅이 있을 때 10년마다 확인
    coalition: false,  // 합종·연횡 옵션 (시험 결과 역전을 크게 늘리지 못해 기본은 끔)
    captureCells: 40,
    history: { outcome: 'qin', text: '진이 한·조·위·초·연·제를 차례로 무너뜨리고 기원전 221년 통일했습니다' },
    landBox: [8, 54, 70, 140],
    seaBoxes: [[36, 50, 120, 140], [20, 32, 122, 140]],   // 발해·황해, 동중국해
    nations: [
      { key: 'qin', name: '진', capital: [34.3, 108.7], pop: 110, tech: 3, mil: 1.5, bold: 1, boxes: [[28, 40, 101, 111]] },   // 진의 군사 계수 1.5: 시험에서 진이 이기는 판이 0에서 8/40으로 올라갔다
      { key: 'chu', name: '초', capital: [30.0, 112.2], pop: 170, tech: 3, bold: 0.2, boxes: [[24, 34, 109, 121]] },
      { key: 'zhao', name: '조', capital: [36.6, 114.5], pop: 120, tech: 3, bold: 0.2, boxes: [[36, 42, 110, 116]] },
      { key: 'wei', name: '위', capital: [34.8, 114.3], pop: 110, tech: 3, bold: 0.3, boxes: [[33.5, 36.5, 110, 116]] },
      { key: 'qi', name: '제', capital: [36.8, 118.0], pop: 130, tech: 3, bold: 0.1, boxes: [[34, 40.5, 116, 123]] },
      { key: 'yan', name: '연', capital: [41.5, 116.4], pop: 90, tech: 2, bold: 0.1, boxes: [[38, 46, 110, 125]] }
    ]
  };

  const LIST = { sanguo218: SANGUO218, warring300: WARRING300 };

  // 시나리오의 땅 모양을 판 격자로 만든다. 구역 밖의 칸은 무작위 지형을 그대로 쓴다(elev NaN).
  function geometry(sc) {
    const land = new Uint8Array(N), nat = new Int16Array(N).fill(-1), elev = new Float32Array(N).fill(NaN), region = [];
    // 수도 칸은 먼저 그 나라 것으로 정한다 (뒤에 쓰는 나라 상자가 수도를 빼앗지 못하게)
    sc.nations.forEach((nd, k) => { const ci = cellOf(nd.capital[0], nd.capital[1]); if (ci >= 0 && ci < N) nat[ci] = k; });
    for (let i = 0; i < N; i++) {
      if (!inBox(i, sc.landBox)) { elev[i] = -0.15; continue; }   // 구역 밖은 바다: 당시 중국만 세계로 남는다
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
