// 產生 js/core/coaster-levels.js：照走得通的畫法模擬一次，沿路擺星星，確認真的到得了終點。
//   node tools/coaster-gen.mjs
// 一筆是控制點陣列；{ land: x, dir, then: [...] } 表示台車飛到 x 時順著方向接一條新的線。
import { existsSync, writeFileSync } from 'node:fs';
const out = new URL('../js/core/coaster-levels.js', import.meta.url);
if (!existsSync(out)) writeFileSync(out, 'export const LEVELS = [];\n');
const { rng } = await import('../js/core/util.js');
const { curve, edges, start, step, inside, smooth, R } = await import('../games/coaster.js');

const DESIGN = [
  { from: [70, 150], rocks: [[420, 560, 120, 160]], tape: [], way: [[[40, 190], [160, 300], [300, 470], [480, 500], [660, 440], [800, 420], [930, 420]]], at: [0.3, 0.55, 0.8] },
  { from: [70, 130], rocks: [], tape: [[430, 70, 130, 650]], way: [[[40, 170], [140, 300], [260, 430], [350, 462], [424, 462]], { land: 600, then: [[760, 610], [930, 625]] }], at: [0.35, 0.6, 0.85] },
  { from: [70, 130], rocks: [[330, 70, 40, 370], [620, 330, 40, 390]], tape: [], way: [[[40, 170], [130, 330], [250, 520], [350, 560], [470, 440], [560, 300], [640, 270], [740, 285], [930, 330]]], at: [0.3, 0.5, 0.72, 0.9] },
  { from: [70, 120], rocks: [], tape: [[330, 70, 110, 650], [620, 70, 110, 650]], way: [[[40, 160], [130, 270], [240, 340], [322, 345]], { land: 485, then: [[570, 440], [612, 440]] }, { land: 760, then: [[860, 560], [940, 570]] }], at: [0.25, 0.5, 0.7, 0.9] },
  { from: [60, 130], rocks: [[0, 370, 640, 34]], tape: [], flag: [120, 670], way: [[[30, 165], [200, 260], [420, 335], [640, 350]], [[930, 290], [945, 420], [915, 530], [830, 605], [700, 630], [400, 650], [60, 675]]], at: [0.2, 0.45, 0.62, 0.85] },
  { from: [60, 110], rocks: [[480, 400, 50, 320]], tape: [[380, 70, 240, 650]], way: [[[30, 150], [110, 330], [210, 460], [300, 480], [374, 445]], { land: 720, then: [[850, 440], [940, 455]] }], at: [0.25, 0.5, 0.66, 0.88] },
  { from: [60, 110], rocks: [[0, 290, 700, 28], [260, 500, 700, 28]], tape: [], flag: [880, 700], way: [[[30, 145], [250, 205], [500, 255], [700, 275]], [[930, 200], [945, 330], [900, 425], [800, 465], [500, 475], [240, 485]], [[20, 430], [25, 560], [80, 650], [200, 685], [500, 700], [940, 705]]], at: [0.15, 0.35, 0.52, 0.7, 0.88] },
  { from: [60, 110], rocks: [[300, 520, 70, 200], [585, 560, 70, 160]], tape: [[260, 70, 150, 650], [540, 70, 150, 650]], way: [[[30, 150], [90, 250], [170, 320], [254, 325]], { land: 452, then: [[505, 412], [534, 414]] }, { land: 720, then: [[850, 505], [940, 520]] }], at: [0.2, 0.38, 0.55, 0.72, 0.9] },
  { from: [480, 100], rocks: [[300, 330, 360, 28], [140, 520, 420, 28]], tape: [[330, 360, 280, 160]], flag: [900, 700], way: [[[440, 130], [560, 190], [680, 240], [770, 250]], [[935, 180], [945, 300], [905, 400], [800, 450], [620, 470]], [[320, 478], [220, 490], [110, 500]], [[14, 440], [20, 570], [80, 660], [220, 690], [500, 700], [940, 705]]], at: [0.12, 0.3, 0.45, 0.6, 0.75, 0.9] },
  { from: [60, 90], rocks: [[0, 330, 520, 28], [380, 560, 40, 160]], tape: [[610, 70, 120, 330], [300, 400, 190, 320]], flag: [90, 700], way: [[[30, 125], [200, 215], [400, 275], [540, 290], [604, 290]], [[930, 260], [945, 400], [890, 500], [780, 540], [640, 535], [496, 505]], { land: 270, then: [[150, 690], [30, 704]] }], at: [0.15, 0.32, 0.5, 0.64, 0.76, 0.87] },
];
// 遊戲裡每隔 5px 才記一點，這裡也一樣
const thin = (s) => s.reduce((o, q) => { if (!o.length || Math.hypot(q[0] - o.at(-1)[0], q[1] - o.at(-1)[1]) >= 5) o.push(q); return o; }, []);
const size = (s) => s.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - s[i - 1][0], q[1] - s[i - 1][1]) : 0), 0);
const lines = (ways) => ways.flatMap((s) => s.slice(1).map((q, i) => [...s[i], ...q]));

const rand = rng(4388);
function build(L, n) {
  const rocks = L.rocks.flatMap(edges);
  const ways = [];
  function run(dx, flag, stars = [], until = null) {
    const c = start(L);
    c.x += dx;
    const segs = [...rocks, ...lines(ways.map((w) => smooth(thin(w))))];
    const path = [];
    const got = new Set();
    for (let i = 0; i < 240 * 9; i++) {
      const was = c.x;
      step(c, segs);
      if (i % 8 === 0) path.push([c.x, c.y]);
      stars.forEach(([x, y], j) => { if (Math.hypot(c.x - x, c.y - y) < 44) got.add(j); });
      if (until && i > 100 && (was - until) * (c.x - until) <= 0 && c.air > 0.05) return c;
      if (flag && Math.hypot(c.x - flag[0], c.y - flag[1] + 34) < 54) return { hit: true, path, got };
      if (c.y > 760 || c.x < -40 || c.x > 1000) break;
    }
    return until ? null : { hit: false, path, got };
  }
  for (const s of L.way) {
    if (Array.isArray(s)) { ways.push(curve(s)); continue; }
    const c = run(0, null, [], s.land);
    if (!c) return null;
    // 順著飛行方向，從腳底下接住
    const v = Math.hypot(c.vx, c.vy);
    const [ux, uy] = [c.vx / v, c.vy / v];
    const foot = [c.x - uy * (R + 2) * Math.sign(ux), c.y + Math.abs(ux) * (R + 2)];
    ways.push(curve([[foot[0] - ux * 26, foot[1] - uy * 26], foot, [foot[0] + ux * 40, foot[1] + uy * 40], ...s.then]));
  }
  const made = ways.map((s) => s.map((q) => q.map(Math.round)));
  ways.splice(0, ways.length, ...made);
  const end = ways.at(-1).at(-1);
  const flag = L.flag || [end[0] - 40, end[1]];
  const a = run(0, flag);
  if (!a.hit) return null;
  const far = [0];
  a.path.forEach((q, i) => { if (i) far.push(far[i - 1] + Math.hypot(q[0] - a.path[i - 1][0], q[1] - a.path[i - 1][1])); });
  const stars = L.at.map((t) => a.path[far.findIndex((d) => d >= t * far.at(-1))].map(Math.round));
  const bad = made.flat().filter((q) => q[1] < 70 || [...L.rocks, ...L.tape].some((b) => inside(b, ...q, 5)));
  const ok = [-2, 0, 2].every((d) => { const q = run(d, flag, stars); return q.hit && q.got.size === stars.length; });
  if (!ok || bad.length) return null;
  // 畫得有點抖也要過得去
  const clean = [...ways];
  let shaky = 0;
  for (let k = 0; k < 20 && shaky < 3; k++) {
    ways.splice(0, ways.length, ...clean.map((w) => w.map((q) => q.map((v) => v + (rand() - 0.5) * 1.6))));
    const q = run(0, flag, stars);
    if (!q.hit || q.got.size < stars.length) shaky++;
  }
  ways.splice(0, ways.length, ...clean);
  if (shaky > 2) return null;
  return { from: L.from, flag, rocks: L.rocks, tape: L.tape, stars, ink: Math.round(made.reduce((s, q) => s + size(q), 0) / 8) * 10, way: made };
}
// 控制點稍微動一動，直到找到一條手抖也過得去的路
const LEVELS = DESIGN.map((L, n) => {
  for (let k = 0; k < 4000; k++) {
    const m = Math.min(24, k / 12);
    const nudge = (v) => Math.round(v + (rand() - 0.5) * 2 * m);
    const fix = (s) => s.map((q, i) => (i ? q.map(nudge) : q));
    const got = build({ ...L, way: L.way.map((s) => (Array.isArray(s) ? fix(s) : { land: nudge(s.land), then: s.then.map((q) => q.map(nudge)) })) }, n);
    if (got) { console.log(n + 1, '可以', k ? `試了 ${k + 1} 次` : ''); return got; }
  }
  throw new Error(`第 ${n + 1} 關找不到走得通的路`);
});
writeFileSync(out, `// 由 tools/coaster-gen.mjs 產生，要改關卡請改那支程式。\nexport const LEVELS = [\n${LEVELS.map((l) => `  ${JSON.stringify(l)},`).join('\n')}\n];\n`);
