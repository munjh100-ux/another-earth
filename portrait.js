/* 형질(크기, 갑옷, 뇌, 서식지, 몸 구조)을 그대로 반영해 생물의 초상을 그린다. 100x100 좌표계. */
(function () {
'use strict';
const { SLOT } = window.EvoSim;
window.drawCreature = function (g, s, size) {
  const c = (l, d, a) => `hsl(${(s.hue + (d || 0)) % 360} ${s.slot === SLOT.PLANT ? 42 : 48}% ${l}% / ${a === undefined ? 1 : a})`;
  let q = s.id * 7919; const rnd = () => ((q = (q * 16807 + 11) % 2147483647) / 2147483647);
  const el = (x, y, a, b, f, r) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, r || 0, 0, 7); g.fill(); };
  const ln = (p, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const tri = (p, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.fill(); };
  const eye = (x, y, r) => { el(x, y, r, r, '#fff'); el(x + r * .25, y, r * .55, r * .55, '#14181a'); };
  g.save(); g.clearRect(0, 0, size, size); g.scale(size / 100, size / 100);
  const main = c(58), dark = c(38), light = c(76), k = .68 + s.size * .42;
  g.translate(50, 50); g.scale(k, k); g.translate(-50, -50);

  if (s.level < 3) {
    if (s.level === 1) {
      const n = s.slot === SLOT.MPHOTO ? 6 : 3, col = s.slot === SLOT.MPHOTO ? 'hsl(150 42% 48%)' : main;
      for (let i = 0; i < n; i++) el(18 + i * 64 / (n - 1), 50 + Math.sin(i * 1.4 + s.id) * 11, n === 6 ? 9 : 16, n === 6 ? 9 : 10, col, i);
      if (s.slot === SLOT.MHET) ln([82, 48, 92, 40, 99, 50], dark, 3);
    } else {
      el(50, 50, 34, 27, s.slot === SLOT.MPHOTO ? 'hsl(120 40% 50% / .8)' : c(58, 0, .8), rnd()); el(56, 47, 11, 11, dark);
      for (let i = 0; i < 4; i++) el(30 + rnd() * 38, 38 + rnd() * 26, 4, 3, light);
      for (let i = 0; i < 9; i++) { const a = i * .7; ln([50 + Math.cos(a) * 33, 50 + Math.sin(a) * 27, 50 + Math.cos(a) * 42, 50 + Math.sin(a) * 36], light, 2); }
    }
  } else if (s.slot === SLOT.PLANT) {
    const gr = 95 + (s.hue % 60), lf = `hsl(${gr} 40% 45%)`, ld = `hsl(${gr} 40% 30%)`;
    if (s.hab < .34) for (let i = 0; i < 4; i++) { const x = 28 + i * 15; g.strokeStyle = i % 2 ? lf : ld; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 92); g.bezierCurveTo(x - 16, 66, x + 16, 48, x - 3, 14 + rnd() * 20); g.stroke(); }
    else if (!s.vascular) for (let i = 0; i < 9; i++) el(16 + i * 8.5, 78 - rnd() * 13, 10, 11, i % 2 ? lf : ld);
    else if (s.size > .5) { ln([50, 95, 50, 48], '#76563d', 10); for (let i = 0; i < 6; i++) el(30 + (i % 3) * 20, 40 - (i > 2 ? 18 : 0), 18, 16, i % 2 ? lf : ld); }
    else for (let i = -2; i <= 2; i++) { ln([50, 92, 50 + i * 9, 55, 50 + i * 19, 32 + Math.abs(i) * 11], ld, 4); el(50 + i * 19, 32 + Math.abs(i) * 11, 10, 6, lf, i * .5); }
    if (s.flower) for (let i = 0; i < 4; i++) { const x = 25 + i * 17, y = 24 + (i % 2) * 16; for (let j = 0; j < 5; j++) el(x + Math.cos(j * 1.26) * 5, y + Math.sin(j * 1.26) * 5, 4, 4, c(74, 180)); el(x, y, 3, 3, '#f5d56a'); }
  } else if (s.slot === SLOT.DECOMP) {
    for (const [x, y, z] of [[36, 90, .8], [66, 92, .6], [50, 90, 1.15]]) { ln([x, y, x, y - 36 * z], '#dccdb0', 9 * z); g.fillStyle = main; g.beginPath(); g.ellipse(x, y - 34 * z, 25 * z, 22 * z, 0, Math.PI, 0); g.fill(); el(x - 8 * z, y - 43 * z, 3, 3, light); el(x + 7 * z, y - 46 * z, 3, 2, light); }
  } else if (s.plan === 'radial') {
    if (s.slot === SLOT.CARN) { for (let i = 0; i < 6; i++) { const x = 28 + i * 9; ln([x, 45, x + 5, 60, x - 4, 74, x + 3, 90], c(66, 0, .8), 3); } g.fillStyle = main; g.beginPath(); g.ellipse(50, 48, 31, 30, 0, Math.PI, 0); g.fill(); el(40, 35, 7, 5, light); }
    else for (let i = -3; i <= 3; i++) { ln([50, 94, 50 + i * 7, 65, 50 + i * 13, 38 + Math.abs(i) * 6], i % 2 ? main : dark, 8); el(50 + i * 13, 34 + Math.abs(i) * 6, 6, 6, light); }
  } else {
    const land = s.hab > .66, mid = s.hab > .33, head = 11 + s.brain * 11, carn = s.slot === SLOT.CARN;
    if (s.plan === 'arthro') {
      const legs = carn && land ? 4 : 3; for (let i = 0; i < legs; i++) for (const d of [-1, 1]) { const x = 38 + i * 9; ln([x, 58, x + d * 10, 72 - i, x + d * 16, 88], dark, 3.5); }
      if (s.fly) { el(38, 34, 25, 11, c(82, 40, .75), -.6); el(56, 32, 22, 10, c(82, 40, .75), -1.1); }
      el(34, 56, 24, 15, main); if (s.armor > .3) for (let i = 0; i < 3; i++) { g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.ellipse(24 + i * 11, 56, 4, 13, 0, -1.4, 1.4); g.stroke(); }
      el(59, 54, 12, 12, dark); el(75, 50, head, head * .9, main); ln([79, 42, 86, 26, 95, 23], dark, 2.5); ln([73, 42, 76, 24, 84, 17], dark, 2.5); eye(80, 48, 4.5);
      if (carn) { ln([84, 57, 96, 60, 91, 66], dark, 4); }
    } else if (s.plan === 'soft') {
      if (s.brain > .35 && !land) { for (let i = 0; i < 6; i++) { const x = 28 + i * 9; g.strokeStyle = i % 2 ? dark : main; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(50, 55); g.quadraticCurveTo(x, 70, x + (i - 2.5) * 6, 92); g.stroke(); } el(50, 38, 25, 28, main); eye(41, 47, 6); eye(60, 47, 6); }
      else { el(48, 76, 38, 11, main); el(82, 64, 8 + s.brain * 8, 13 + s.brain * 6, main); ln([80, 54, 77, 38], dark, 3); ln([86, 54, 91, 39], dark, 3); eye(77, 37, 4); eye(91, 38, 4); if (s.armor > .25) { el(43, 56, 25, 24, dark); el(43, 57, 17, 16, light); el(43, 58, 9, 8, dark); } else el(42, 69, 24, 9, light); }
    } else {
      if (!mid) { tri([24, 50, 4, 30, 4, 70], dark); tri([42, 34, 60, 34, 43, 16], dark); el(50, 50, 34, 19 + s.size * 5, main); el(50, 59, 25, 8, light); tri([48, 56, 60, 58, 44, 74], dark); eye(71, 45, 5); ln(carn ? [70, 59, 80, 55, 77, 60] : [74, 58, 81, 55], '#14181a', 2.5); }
      else {
        ln([26, 58, 12, 60, 3, 48], main, 8);
        if (s.fly) { tri([32, 52, 58, 50, 14, 12], dark); tri([44, 52, 64, 50, 45, 8], light); }
        for (const x of [32, 41, 58, 66]) ln([x, 62, x - 3, 77, x + 4, 90], x % 2 ? dark : main, land ? 7 : 5);
        el(48, 57, 27, 15 + s.size * 4, main); el(48, 64, 19, 7, light);
        if (s.warm) for (let i = 0; i < 8; i++) ln([27 + i * 5.5, 46, 24 + i * 5.5, 38], dark, 2.5);
        ln([66, 52, 76, 36], main, 13); el(80, 32, head, head * .85, main); eye(83, 29, 4.5); ln(carn ? [82, 40, 92, 35, 89, 40] : [85, 39, 92, 36], '#14181a', 2.5);
        if (s.warm && s.fly) tri([90, 31, 100, 35, 89, 38], '#e2a548');
      }
      if (s.armor > .45) for (let i = 0; i < 5; i++) tri([28 + i * 8, 44, 36 + i * 8, 44, 31 + i * 8, 31], dark);
    }
  }
  g.restore();
};
})();
