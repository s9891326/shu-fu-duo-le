import { Button, pic, tile } from '../js/core/kit.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, rampInt, TAU, W, H } from '../js/core/util.js';

// 五管顏料：混色用「乘起來開根號」的方式，才會像真的顏料（黃加藍變綠）
const TUBES = [
  { name: '紅', c: [228, 52, 66], w: 1 }, { name: '黃', c: [255, 212, 34], w: 1 }, { name: '藍', c: [42, 96, 212], w: 1 }, { name: '白', c: [255, 255, 255], w: 1.1 }, { name: '黑', c: [40, 42, 48], w: 0.5 },
];
export function blend(drops) {
  const n = drops.reduce((s, i) => s + TUBES[i].w, 0);
  return [0, 1, 2].map((k) => Math.exp(drops.reduce((s, i) => s + (TUBES[i].w / n) * Math.log(TUBES[i].c[k]), 0)));
}
const css = (c) => `rgb(${c.map(Math.round).join(',')})`;
function lab(c) {
  const [r, g, b] = c.map((v) => { const q = v / 255; return q > 0.04045 ? ((q + 0.055) / 1.055) ** 2.4 : q / 12.92; });
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [x, y, z] = [f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), f(0.2126 * r + 0.7152 * g + 0.0722 * b), f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const gap = (a, b) => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(...p.map((v, i) => v - q[i])); };
export const alike = (a, b) => Math.max(0, 100 - gap(a, b) * 1.15);

// 每張畫是幾個要上色的區塊；座標在 400×360 的畫紙裡
const el = (x, y, rx, ry = rx, a = 0) => (g) => g.ellipse(x, y, rx, ry, a, 0, TAU);
const poly = (...q) => (g) => { q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
const rect = (x, y, w, h, r = 0) => (g) => g.roundRect(x, y, w, h, r);
const PICTURES = {
  fish: [rect(0, 0, 400, 360), poly([290, 180], [380, 100], [365, 180], [380, 260]), el(190, 180, 130, 88), (g) => { g.moveTo(170, 180); g.quadraticCurveTo(225, 150, 235, 200); g.quadraticCurveTo(205, 245, 170, 180); g.closePath(); }],
  house: [rect(0, 0, 400, 270), rect(0, 270, 400, 90), rect(90, 160, 220, 140), poly([65, 165], [200, 60], [335, 165]), rect(175, 215, 55, 85, 6)],
  flower: [rect(0, 0, 400, 360), rect(190, 180, 20, 170, 8), el(250, 270, 52, 20, -0.5), (g) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const [x, y] = [200 + Math.cos(a) * 58, 135 + Math.sin(a) * 58]; g.moveTo(x + 38, y); g.arc(x, y, 38, 0, TAU); } }, el(200, 135, 34)],
  rocket: [rect(0, 0, 400, 360), poly([140, 230], [90, 300], [140, 285]), poly([260, 230], [310, 300], [260, 285]), (g) => { g.moveTo(140, 290); g.lineTo(140, 150); g.quadraticCurveTo(145, 70, 200, 30); g.quadraticCurveTo(255, 70, 260, 150); g.lineTo(260, 290); g.closePath(); }, el(200, 150, 32), poly([160, 292], [200, 355], [240, 292])],
  cup: [rect(0, 0, 400, 240), rect(0, 240, 400, 120), poly([120, 110], [280, 110], [258, 300], [142, 300]), poly([134, 210], [266, 210], [256, 298], [144, 298]), rect(105, 88, 190, 26, 10), poly([215, 88], [235, 20], [250, 24], [232, 88])],
};
const ORDER = ['fish', 'house', 'flower', 'cup', 'rocket'];
const [SX, SY] = [520, 96];
const [CX, CY, CR] = [262, 260, 128];
export const needs = () => ({ assets: ['mixer/bg.svg', ...[1, 2, 3, 4, 5].map((i) => `mixer/tube-${i}.svg`)] });

export default function mixer(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const parts = PICTURES[ORDER[lv % 5]];
  const most = rampInt(lv, 3, 9); // 目標色用了幾滴
  const need = [86, 87, 88, 89, 90, 91, 92, 93, 94, 95][lv];
  const LIMIT = most + 5;
  const kinds = lv < 2 ? 4 : 5;
  // 出題：顏色從真的配方來，所以一定調得出來；同一張畫裡顏色要分得開
  const goals = [];
  while (goals.length < parts.length) {
    const n = r.int(Math.max(2, most - 2), most);
    const drops = Array.from({ length: n }, () => r.int(0, kinds - 1)).sort();
    const c = blend(drops);
    if (new Set(drops).size < Math.min(3, lv < 2 ? 2 : 3) || drops.filter((i) => i === 4).length > n / 3 || lab(c)[0] < 28) continue;
    if (goals.some((q) => gap(q.c, c) < 16)) continue;
    // 太接近單一顏料的題目沒意思
    if (TUBES.some((t) => alike(t.c, c) >= need)) continue;
    goals.push({ drops, c });
  }
  const tubes = TUBES.slice(0, kinds).map((t, i) => ({ ...t, i, x: 74 + i * 94, y: 560 }));
  const wash = new Button(24, 424, 128, 58, '洗掉');
  const paint = new Button(372, 424, 134, 58, '塗上去');
  const floats = new Floats();
  const done = [];
  let mix = [];
  let shown = [255, 251, 239];
  let clock = 0;
  let last = null; // 上次塗上去像幾分
  let fill = 0;
  let over = false;
  let near = 0;
  const squeeze = TUBES.map(() => 0);
  ctx.say(`右上角是要調的顏色。擠顏料混在一起，像到 ${need}% 就能塗上去。`);
  const goal = () => goals[done.length];

  // 跟目標比，缺最多的是哪一管
  function advice() {
    const now = mix.length ? alike(blend(mix), goal().c) : 0;
    const best = tubes.map((t) => [alike(blend([...mix, t.i]), goal().c), t]).sort((a, b) => b[0] - a[0])[0];
    return best[0] > now + 0.1 ? best[1] : null;
  }
  function apply() {
    if (!mix.length) { ctx.say('先擠一點顏料。'); return; }
    const k = alike(blend(mix), goal().c);
    last = Math.floor(k);
    if (k < need) {
      ctx.audio.thud();
      const [a, b] = [lab(blend(mix)), lab(goal().c)];
      const d = b.map((v, i) => v - a[i]);
      const words = Math.abs(d[0]) > Math.abs(d[1]) && Math.abs(d[0]) > Math.abs(d[2]) ? (d[0] > 0 ? '太暗了' : '太亮了') : Math.abs(d[1]) > Math.abs(d[2]) ? (d[1] > 0 ? '紅色不夠' : '太紅了') : d[2] > 0 ? '太藍了，要再黃一點' : '太黃了';
      floats.add(`${last}%`, CX, CY - 150, '#fff', 46);
      ctx.say(`像 ${last}%，${words}。`);
      return;
    }
    if (k >= 99) ctx.event('pure');
    done.push(blend(mix));
    fill = 1;
    mix = [];
    near = 0;
    ctx.audio.step();
    ctx.audio.whoosh();
    ctx.fx.sparkle(SX + 200, SY + 300, 9, 150);
    floats.add(k >= 99 ? '一模一樣！' : `${last}%，很像！`, SX + 200, SY + 100, '#FFCF33', 46);
    ctx.setProgress(done.length / goals.length);
    last = null;
    if (done.length === goals.length) { over = true; ctx.finish('畫好了，每個顏色都是你調的。'); } else ctx.say('塗好一塊，換下一個顏色。');
  }
  return {
    get state() { return { mix, goals, done }; },
    bot() {
      if (over) return null;
      const want = [...goal().drops];
      for (const i of mix) { const k = want.indexOf(i); if (k < 0) return { tap: wash.mid }; want.splice(k, 1); }
      return { tap: want.length ? [tubes[want[0]].x, tubes[want[0]].y] : paint.mid };
    },
    hint() {
      // 照正確配方說下一滴；已經走偏就建議洗掉
      const want = [...goal().drops];
      for (const i of mix) { const k = want.indexOf(i); if (k >= 0) { want.splice(k, 1); continue; } const t = advice(); ctx.say(t ? `再一點${t.name}色試試。` : '現在這樣很難再接近了，洗掉重來比較快。'); if (t) squeeze[t.i] = 1; return; }
      if (!want.length) { ctx.say('就是這個顏色，塗上去吧。'); return; }
      squeeze[want[0]] = 1;
      ctx.say(`加一點${TUBES[want[0]].name}色。`);
      near++;
    },
    undo() { if (mix.pop() !== undefined) { ctx.audio.crumble(); ctx.event('undo'); } },
    down(p) {
      if (over) return;
      if (wash.hit(p)) { if (mix.length) { mix = []; last = null; ctx.audio.whoosh(); } return; }
      if (paint.hit(p)) { apply(); return; }
      const t = tubes.find((q) => Math.abs(p.x - q.x) < 47 && Math.abs(p.y - q.y) < 82);
      if (!t) return;
      if (mix.length >= LIMIT) { ctx.audio.thud(); ctx.say('調色盤滿了。按「洗掉」重調，或反悔一滴。'); return; }
      mix.push(t.i);
      squeeze[t.i] = 1;
      last = null;
      ctx.audio.pluck();
      ctx.fx.spray(CX, CY, 7, { color: css(t.c), speed: 150 });
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      fill = Math.max(0, fill - dt * 1.6);
      squeeze.forEach((_, i) => { squeeze[i] = Math.max(0, squeeze[i] - dt * 3); });
      const to = mix.length ? blend(mix) : [255, 251, 239];
      shown = shown.map((v, i) => v + (to[i] - v) * Math.min(1, dt * 7));
    },
    draw(g) {
      g.drawImage(ctx.img('mixer/bg.svg'), 0, 0, W, H);
      // 調色盤：中間是混好的顏色
      g.fillStyle = '#FFFDF6';
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.beginPath(); g.ellipse(CX, CY, CR + 58, CR + 24, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const s = (CR - 14) * (0.55 + 0.45 * Math.min(1, mix.length / 4)) * (1 + Math.sin(a * 5 + clock) * 0.035 + Math.sin(a * 3 - clock * 1.3) * 0.03); g.lineTo(CX + Math.cos(a) * s, CY + Math.sin(a) * s); }
      g.closePath();
      g.fillStyle = css(shown);
      g.fill();
      if (mix.length) { g.lineWidth = 5; g.stroke(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(CX - 38, CY - 44, 26, 12, -0.5, 0, TAU); g.fill(); }
      mix.forEach((i, k) => { g.fillStyle = css(TUBES[i].c); g.lineWidth = 3; g.beginPath(); g.arc(CX + (k - (mix.length - 1) / 2) * 25, 398, 10, 0, TAU); g.fill(); g.stroke(); });
      for (const t of tubes) {
        pic(g, ctx.img(`mixer/tube-${t.i + 1}.svg`), t.x, t.y + 6 - squeeze[t.i] * 10, 98, { h: 127 * (1 - squeeze[t.i] * 0.1) });
        text(g, t.name, t.x, t.y + 92, { size: 28 });
      }
      wash.draw(g, { off: !mix.length, size: 28 });
      paint.draw(g, { on: true, off: !mix.length, size: 30 });
      // 畫紙
      tile(g, SX - 12, SY + 104, 424, 384, '#fff', { r: 10, line: 6, shine: false });
      g.save();
      g.translate(SX, SY + 116);
      parts.forEach((path, i) => {
        g.beginPath();
        path(g);
        const now = i === done.length;
        g.save();
        g.globalAlpha = i === done.length - 1 ? 1 - fill : 1;
        g.fillStyle = done[i] ? css(done[i]) : now ? css(goals[i].c) : '#F1F4F4';
        if (now) g.globalAlpha = 0.45 + 0.25 * Math.sin(clock * 4);
        g.fill();
        g.restore();
        g.strokeStyle = '#12343B';
        g.lineWidth = now ? 6 : 4;
        g.lineJoin = 'round';
        g.stroke();
      });
      g.restore();
      if (!over) {
        tile(g, SX - 12, 20, 424, 164, '#FFF3D1', { r: 18, shine: false });
        text(g, '要調這個', SX + 82, 64, { size: 29, fill: '#12343B', line: null });
        text(g, `像到 ${need}%`, SX + 82, 106, { size: 24, fill: '#5D7A80', line: null });
        text(g, `${done.length + 1} / ${goals.length}`, SX + 82, 146, { size: 24, fill: '#5D7A80', line: null });
        // 目標和現在的顏色貼在一起比
        g.lineWidth = 5;
        g.fillStyle = css(goal().c);
        g.fillRect(SX + 180, 36, 110, 132);
        g.fillStyle = css(shown);
        g.fillRect(SX + 290, 36, 104, 132);
        g.strokeRect(SX + 180, 36, 214, 132);
      }
      if (last !== null) plate(g, CX - 70, 20, 140, 48, `像 ${last}%`, { size: 28, fill: last > need - 6 ? '#FFCF33' : '#fff' });
      floats.draw(g);
    },
  };
}
