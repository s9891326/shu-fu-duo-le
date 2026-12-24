import { Button, INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const N = 56; // 從底到口分成幾層
const [CX, BASE] = [480, 590];
const GLAZE = [['乳白', '#F6EFE0'], ['天青', '#7CC4CF'], ['鈷藍', '#2F5FA8'], ['柿紅', '#C9502E'], ['墨綠', '#2F6B52'], ['蜜糖', '#D99A3A']];
const CLAY = '#B98A68';
const bump = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
// 每件作品：高度、輪廓（t 是 0 底到 1 口）、釉色由下往上 [到哪裡, 顏色]
const WORKS = [
  { name: '馬克杯', tall: 250, f: () => 92, glaze: [[0.3, 1], [1, 0]] },
  { name: '圓肚小花瓶', tall: 320, f: (t) => 62 + 70 * bump(t, 0.36, 0.3), glaze: [[0.5, 2], [1, 0]] },
  { name: '大湯碗', tall: 230, f: (t) => 70 + 110 * Math.sqrt(t), glaze: [[0.2, 3], [0.75, 0], [1, 3]] },
  { name: '清酒瓶', tall: 380, f: (t) => 44 + 68 * bump(t, 0.28, 0.28) + 16 * bump(t, 1, 0.08), glaze: [[0.55, 4], [0.7, 5], [1, 0]] },
  { name: '泡菜甕', tall: 330, f: (t) => 80 + 78 * bump(t, 0.55, 0.32) - 14 * bump(t, 0.93, 0.05), glaze: [[0.35, 5], [0.5, 3], [1, 5]] },
  { name: '葫蘆', tall: 390, f: (t) => 34 + 88 * bump(t, 0.24, 0.2) + 56 * bump(t, 0.68, 0.14), glaze: [[0.46, 3], [0.54, 5], [1, 3]] },
  { name: '高腳酒杯', tall: 370, f: (t) => 28 + 66 * bump(t, 0, 0.12) + 82 * clamp((t - 0.42) * 2.6) ** 0.6, glaze: [[0.16, 2], [0.42, 0], [0.7, 1], [1, 2]] },
  { name: '喇叭花瓶', tall: 400, f: (t) => 52 + 46 * bump(t, 0.2, 0.18) + 76 * clamp((t - 0.55) / 0.45) ** 2.2, glaze: [[0.12, 4], [0.38, 0], [0.62, 4], [1, 1]] },
  { name: '寶塔香爐', tall: 390, f: (t) => 58 + 58 * bump(t, 0.12, 0.09) + 46 * bump(t, 0.45, 0.09) + 34 * bump(t, 0.78, 0.09), glaze: [[0.25, 2], [0.35, 5], [0.58, 2], [0.68, 5], [1, 2]] },
  { name: '故宮等級的瓶子', tall: 410, f: (t) => 40 + 34 * bump(t, 0, 0.07) + 92 * bump(t, 0.42, 0.19) + 42 * bump(t, 1, 0.09), glaze: [[0.1, 2], [0.22, 0], [0.4, 1], [0.6, 2], [0.72, 0], [1, 2]] },
];
const STEPS = [{ icon: 'pottery/i-shape', label: '拉坯' }, { icon: 'pottery/i-glaze', label: '上釉' }, { icon: 'pottery/i-fire', label: '燒窯' }];
export const needs = () => ({ assets: ['bg', 'wheel', 'kiln', 'hand'].map((q) => `pottery/${q}.svg`) });

export default function pottery(ctx) {
  const lv = ctx.level;
  const work = WORKS[lv];
  const { tall } = work;
  const rowY = (i) => BASE - ((i + 0.5) / N) * tall;
  const goal = Array.from({ length: N }, (_, i) => work.f((i + 0.5) / N));
  const paint = goal.map((_, i) => work.glaze.find(([to]) => (i + 0.5) / N <= to)[1]);
  const mean = goal.reduce((s, v) => s + v, 0) / N;
  const need = rampInt(lv, 90, 95);
  const cook = ramp(lv, 4, 8); // 要在對的溫度待幾秒
  const guide = lv < 2; // 前兩關畫虛線，後面看旁邊的圖
  let clay = goal.map((_, i) => mean * (1 + 0.12 * Math.sin(i * 0.35)));
  const coat = Array(N).fill(null);
  const thick = Array(N).fill(0);
  const pots = [...new Set(paint)].concat(GLAZE.map((_, i) => i).filter((i) => !paint.includes(i))).slice(0, 5).sort().map((k, i, l) => ({ k, x: 480 + (i - (l.length - 1) / 2) * 120, y: 672 }));
  const floats = new Floats();
  const set = new Button(730, 610, 200, 80, '定型');
  let phase = 0;
  let color = pots[0].k;
  let hand = null;
  let clock = 0;
  let peek = guide ? 1e9 : 0;
  let heat = 0;
  let want = 0.6;
  let baked = 0;
  let best = 0;
  let over = false;
  let wait = 0;
  ctx.setSteps(STEPS);
  ctx.setStep(0);
  ctx.say(`做一個${work.name}。按住陶土往外拉或往裡推，土會往旁邊擠，慢慢修到像。`);

  const like = () => Math.max(0, 100 * (1 - (goal.reduce((s, v, i) => s + Math.abs(v - clay[i]), 0) / N / mean) * 1.25));
  const done = () => (100 * paint.filter((k, i) => coat[i] === k).length) / N;
  function fixed() {
    best = like();
    if (best >= 98) ctx.event('twin');
    phase = 1;
    ctx.setStep(1);
    ctx.audio.step();
    ctx.fx.sparkle(CX, 400, 10, 160);
    clay = clay.map((v, i) => lerp(v, goal[i], 0.6)); // 定型時順手修一下
    ctx.say('選一碗釉，按住瓶身刷上去，照旁邊的樣子上色。刷錯了再蓋過去就好。');
  }
  const pot = (p) => pots.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 58);
  const target = () => goal.map((v, i) => [v - clay[i], i]).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0];
  return {
    hint() { if (phase === 0) { peek = 3; ctx.say('先照虛線修最胖和最瘦的地方。'); } else if (phase === 1) { const i = paint.findIndex((k, j) => coat[j] !== k); if (i >= 0) { ctx.say(`這裡要刷${GLAZE[paint[i]][0]}。`); ctx.fx.sparkle(CX, rowY(i), 5, 40); } } else ctx.say('按住加柴，放開降溫，讓指針留在綠色裡。'); },
    down(p) {
      if (over || wait > 0) return;
      if (phase === 0 && set.hit(p)) { if (like() >= need) fixed(); else { ctx.say(`現在 ${Math.floor(like())}% 像，要 ${need}% 才能定型。`); ctx.audio.thud(); } return; }
      if (phase === 1) { const q = pot(p); if (q) { color = q.k; ctx.audio.click(); return; } }
      hand = p;
    },
    up() { hand = null; },
    bot() {
      if (over || wait > 0) return null;
      if (phase === 0) {
        if (like() >= need) { return { tap: set.mid }; }
        const [, i] = target();
        const x = CX + goal[i] + (goal[i] - clay[i]) * 0.3;
        return { drag: [[x, rowY(i)], [x, rowY(i)]], n: 9 };
      }
      if (phase === 1) {
        const i = paint.findIndex((k, j) => coat[j] !== k);
        if (i < 0) return null;
        if (color !== paint[i]) { const q = pots.find((k) => k.k === paint[i]); return { tap: [q.x, q.y] }; }
        const last = paint.findIndex((k, j) => j > i && k !== paint[i]);
        const mid = Math.min(i + 1, (last < 0 ? N : last) - 1);
        return { drag: [[CX, rowY(mid)], [CX, rowY(mid)]], n: 12 };
      }
      const up = heat < want;
      return up === Boolean(hand) ? null : up ? { press: [480, 380] } : { release: [480, 380] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      peek = Math.max(0, peek - dt);
      if (over) return;
      if (wait > 0) { wait -= dt; if (wait <= 0) { phase = 2; hand = null; ctx.setStep(2); ctx.say('按住加柴，放開降溫。讓指針留在綠色裡，慢慢燒透。'); } return; }
      if (phase === 0) {
        if (hand) {
          const at = ((BASE - hand.y) / tall) * N - 0.5;
          const to = clamp(Math.abs(hand.x - CX), 22, 200);
          if (at > -4 && at < N + 4 && Math.abs(to - clay[clamp(Math.round(at), 0, N - 1)]) < 110) {
            let moved = 0;
            for (let i = 0; i < N; i++) { const w = bump(i, at, 3.6); if (w < 0.02) continue; const d = clamp((to - clay[i]) * 7, -190, 190) * w * dt; clay[i] += d; moved += d; }
            // 土不會憑空不見：推進去的會擠到上下兩邊
            for (let i = 0; i < N; i++) { const w = bump(i, at - 9, 3) + bump(i, at + 9, 3); clay[i] = clamp(clay[i] - moved * w * 0.028, 22, 200); }
            ctx.audio.loop('wipe', 0.35);
            if (Math.random() < dt * 8) ctx.fx.add({ x: CX + Math.sign(hand.x - CX || 1) * to, y: hand.y, vx: Math.random() * 80 - 40, vy: -40, g: 400, r: 4, life: 0.5, color: CLAY });
          }
        }
        ctx.setProgress((clamp(like() / need) ** 6) * 0.4);
      } else if (phase === 1) {
        if (hand && Math.abs(hand.x - CX) < 230) {
          const at = ((BASE - hand.y) / tall) * N - 0.5;
          for (let i = 0; i < N; i++) if (Math.abs(i - at) < 1.7) { if (coat[i] === color) { thick[i] = 1; continue; } thick[i] += dt * 9; if (thick[i] >= 1) { coat[i] = color; thick[i] = 0; } }
          ctx.audio.loop('scrub', 0.15);
        }
        const k = done();
        ctx.setProgress(0.4 + k * 0.0035);
        if (k >= 97 && (!hand || k >= 100)) { wait = 1.1; ctx.audio.step(); ctx.fx.sparkle(CX, 400, 10, 160); paint.forEach((c, i) => { coat[i] = c; }); }
      } else {
        heat = clamp(heat + (hand ? 0.42 : -0.3) * dt);
        want = 0.6 + Math.sin(clock * ramp(lv, 0.4, 0.95)) * ramp(lv, 0.08, 0.24);
        if (Math.abs(heat - want) < 0.085) { baked += dt; if (Math.random() < dt * 5) ctx.fx.sparkle(CX, 420, 1, 110); }
        ctx.audio.loop('hose', 0.15 + heat * 0.35);
        ctx.setProgress(0.75 + (baked / cook) * 0.25);
        if (baked >= cook) { over = true; phase = 3; ctx.finish(`${work.name}出窯了，${best >= 98 ? '跟範本一模一樣！' : '摸起來光滑又燙手。'}`); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('pottery/bg.svg'), 0, 0, W, H);
      if (phase === 2) { kiln(g); return; }
      pic(g, ctx.img('pottery/wheel.svg'), CX, BASE + 24, 420);
      const wob = phase === 0 && hand ? Math.sin(clock * 30) * 1.5 : 0;
      vessel(g, CX + wob, BASE, 1, clay, phase === 0 ? null : coat);
      if (phase === 0) {
        if (peek > 0) {
          g.setLineDash([12, 10]);
          g.lineWidth = 5;
          g.strokeStyle = '#fff';
          for (const s of [-1, 1]) { g.beginPath(); goal.forEach((v, i) => g.lineTo(CX + s * v, rowY(i))); g.stroke(); }
          g.setLineDash([]);
        }
        if (hand) for (const s of [-1, 1]) pic(g, ctx.img('pottery/hand.svg'), CX + s * (Math.abs(hand.x - CX) + 42), hand.y, 110, { flip: s });
        const k = like();
        plate(g, 40, 610, 210, 80, `${Math.floor(k)}% 像`, { size: 38, fill: k >= need ? '#B9E08A' : '#fff' });
        set.draw(g, { on: true, off: k < need, size: 40 });
      }
      if (phase === 1) for (const q of pots) {
        const on = q.k === color;
        const y = q.y - (on ? 14 : 0);
        tile(g, q.x - 50, y - 34, 100, 74, on ? '#FFCF33' : '#FFF3D1', { r: 20, line: on ? 6 : 4, shine: false });
        g.fillStyle = GLAZE[q.k][1];
        g.strokeStyle = INK;
        g.lineWidth = 3;
        g.beginPath(); g.ellipse(q.x, y - 10, 36, 16, 0, 0, TAU); g.fill(); g.stroke();
        text(g, GLAZE[q.k][0], q.x, y + 22, { size: 21, fill: INK, line: null });
      }
      if (phase === 3) for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(CX + Math.sin(clock * 2 + i * 2) * 40, BASE - tall - 40 - ((clock * 40 + i * 40) % 120), 16, 0, TAU); g.fill(); }
      // 範本
      tile(g, 758, 40, 176, 300, '#FFF3D1', { r: 16, line: 5, shine: false });
      text(g, '範本', 846, 68, { size: 25, fill: INK, line: null });
      vessel(g, 846, 292, 0.46, goal, paint);
      text(g, work.name, 846, 318, { size: work.name.length > 5 ? 20 : 24, fill: INK, line: null });
      floats.draw(g);
    },
  };
  // 一圈一圈疊起來的瓶子；coat 沒有就是陶土色
  function vessel(g, x, y, s, rows, skin) {
    const h = (tall / N) * s;
    g.save();
    g.translate(x, y);
    const path = new Path2D();
    path.moveTo(-rows[0] * s, 0);
    rows.forEach((v, i) => path.lineTo(-v * s, -(i + 0.5) * h));
    path.lineTo(-rows[N - 1] * s, -tall * s);
    path.lineTo(rows[N - 1] * s, -tall * s);
    [...rows].reverse().forEach((v, i) => path.lineTo(v * s, -(N - i - 0.5) * h));
    path.lineTo(rows[0] * s, 0);
    path.quadraticCurveTo(0, 26 * s, -rows[0] * s, 0);
    path.closePath();
    g.save();
    g.clip(path);
    rows.forEach((_, i) => { g.fillStyle = skin?.[i] != null ? GLAZE[skin[i]][1] : CLAY; g.fillRect(-210 * s, -(i + 1) * h - 0.6, 420 * s, h + 1.4 + (i ? 0 : 30 * s)); });
    const big = Math.max(...rows) * s;
    const light = g.createLinearGradient(-big, 0, big, 0);
    light.addColorStop(0, 'rgba(18,52,59,.18)');
    light.addColorStop(0.28, 'rgba(255,255,255,.38)');
    light.addColorStop(0.5, 'rgba(255,255,255,0)');
    light.addColorStop(1, 'rgba(18,52,59,.36)');
    g.fillStyle = light;
    g.fillRect(-big, -tall * s - 2, big * 2, tall * s + 40);
    if (s === 1 && !skin) { g.strokeStyle = 'rgba(18,52,59,.13)'; g.lineWidth = 3; for (let i = 3; i < N; i += 5) { g.beginPath(); g.ellipse(Math.sin(clock * 9 + i) * 3, -i * h, rows[i], 9, 0, 0, Math.PI); g.stroke(); } }
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 6 * Math.max(0.6, s);
    g.lineJoin = 'round';
    g.stroke(path);
    g.fillStyle = '#5C4030';
    g.beginPath(); g.ellipse(0, -tall * s, rows[N - 1] * s, Math.min(20, rows[N - 1] * 0.16) * s + 2, 0, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }
  function kiln(g) {
    pic(g, ctx.img('pottery/kiln.svg'), 480, 380, 640);
    const glow = g.createRadialGradient(480, 500, 10, 480, 440, 230);
    glow.addColorStop(0, `rgba(255,190,70,${0.25 + heat * 0.7})`);
    glow.addColorStop(1, 'rgba(232,83,63,0)');
    g.save();
    g.beginPath(); g.rect(309, 231, 342, 400); g.clip();
    g.fillStyle = glow;
    g.fillRect(250, 200, 460, 440);
    g.restore();
    vessel(g, 480, 616, Math.min(0.8, 300 / tall), clay, coat);
    for (let i = 0; i < 8; i++) { const x = 345 + i * 38; const h = (30 + heat * 110) * (0.75 + Math.sin(clock * 11 + i * 1.7) * 0.25); g.fillStyle = i % 2 ? 'rgba(255,159,74,.85)' : 'rgba(255,207,51,.8)'; g.beginPath(); g.moveTo(x - 20, 650); g.quadraticCurveTo(x - 16, 650 - h * 0.5, x, 650 - h); g.quadraticCurveTo(x + 16, 650 - h * 0.5, x + 20, 650); g.fill(); }
    tile(g, 838, 120, 70, 440, '#fff', { r: 22, line: 5, shine: false });
    g.save();
    g.beginPath(); g.roundRect(842, 124, 62, 432, 18); g.clip();
    g.fillStyle = '#E99B8C'; g.fillRect(842, 124, 62, 432);
    g.fillStyle = '#6CBF4B'; g.fillRect(842, 556 - (want + 0.085) * 432, 62, 0.17 * 432);
    g.restore();
    const y = 556 - heat * 432;
    g.fillStyle = INK;
    g.fillRect(842, y - 4, 62, 8);
    g.beginPath(); g.moveTo(836, y); g.lineTo(806, y - 17); g.lineTo(806, y + 17); g.fill();
    text(g, `${Math.round(200 + heat * 1100)} 度`, 872, 94, { size: 28 });
    bar(g, 330, 40, 300, 30, baked / cook, '#FF9F4A');
    text(g, hand ? '加柴！' : '按住加柴', 480, 96, { size: 30 });
  }
}
