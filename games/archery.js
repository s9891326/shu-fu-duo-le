import { disc, pic } from '../js/core/kit.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const ARROWS6 = 6;
const RINGS = ['#fff', '#fff', '#3A4A58', '#3A4A58', '#5CC3E8', '#5CC3E8', '#E8533F', '#E8533F', '#FFCF33', '#FFCF33'];
const FLY = 0.42;
export const needs = () => ({ assets: ['archery/bg.svg', 'archery/bow.svg'] });

export default function archery(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const need = rampInt(lv, 24, 44);
  const size = ramp(lv, 150, 105);
  const slide = lv > 5 ? ramp(lv, 40, 110) : 0;
  const gust = ramp(lv, 0, 85);
  let wind = 0;
  const newWind = () => { wind = lv > 1 ? r.range(-1, 1) * gust : 0; };
  newWind();
  let clock = 0;
  let aim = null; // 按住瞄準的時間
  const spot = { x: 480, y: 360 };
  let fly = null;
  let used = 0;
  let sum = 0;
  let row = 0;
  let over = false;
  let stuck = []; // 插在靶上的箭
  const floats = new Floats();
  const target = (t = clock) => [480 + Math.sin(t * 0.9) * slide, 300];
  // 手會晃：剛拉弓時大，穩住一下，拉太久又開始抖
  const shake = (t) => { const k = ramp(lv, 14, 25) * (t < 0.9 ? 1.6 - t : t < 2.4 ? 0.7 : 0.7 + (t - 2.4) * 0.8); return [Math.sin(clock * 2.9) * k, Math.cos(clock * 3.7) * k]; };
  const at = () => { const [a, b] = aim === null ? [0, 0] : shake(aim); return [spot.x + a, spot.y + b]; };
  ctx.say(`按住拉弓、移動瞄準、放開射箭。${lv > 1 ? '記得看風，箭會被吹偏。' : ''}六箭拿 ${need} 分就過關。`);
  function land() {
    const [x, y] = target();
    const d = Math.hypot(fly.x - x, fly.y - y);
    const n = d > size ? 0 : Math.max(1, 10 - Math.floor((d / size) * 10));
    sum += n;
    used++;
    if (n) stuck.push([fly.x - x, fly.y - y]);
    row = n === 10 ? row + 1 : 0;
    if (row === 2) ctx.event('bull');
    if (n > 7) { ctx.audio.coin(n); ctx.fx.sparkle(fly.x, fly.y, 6, 30); } else ctx.audio.thud();
    floats.add(n === 10 ? '正中紅心！' : n ? `${n} 分` : '沒射中', 480, 120, n > 7 ? '#FFCF33' : '#fff', 52);
    fly = null;
    ctx.setProgress(sum / need);
    if (sum >= need) { over = true; ctx.finish(`${used} 箭拿了 ${sum} 分。`); } else if (used === ARROWS6 || sum + (ARROWS6 - used) * 10 < need) { over = true; ctx.fail(`${used} 箭 ${sum} 分，還差 ${need - sum} 分。`); } else newWind();
  }
  return {
    timed: true,
    css: 'none',
    down(p) { if (fly || over) return; aim = 0; spot.x = p.x; spot.y = p.y - (p.touch ? 90 : 0); ctx.audio.pluck(); },
    move(p) { if (fly) return; spot.x = p.x; spot.y = p.y - (p.touch ? 90 : 0); },
    up() {
      if (aim === null || over) return;
      const [x, y] = at();
      const pull = Math.min(1, aim / 0.5);
      aim = null;
      fly = { x0: x, y0: y, t: 0, x: x + wind, y: y + (1 - pull) * 160 }; // 沒拉滿就掉下去
      ctx.audio.whoosh();
    },
    bot() { // 按住，扣掉晃動和風，穩的時候放開
      if (over || fly) return null;
      const [x, y] = target(clock + FLY + 0.03);
      const [a, b] = shake(aim ?? 0);
      const to = [x - wind - a, y - b];
      return aim === null ? { press: to } : aim > 1 ? { release: to } : { move: to };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (aim !== null) { aim += dt; if (!p.down) aim = null; }
      if (fly) { fly.t += dt / FLY; if (fly.t >= 1) land(); }
    },
    draw(g) {
      g.drawImage(ctx.img('archery/bg.svg'), 0, 0, W, H);
      const [x, y] = target();
      g.strokeStyle = '#12343B';
      g.lineCap = 'round';
      for (const [c, w] of [['#12343B', 20], ['#A9714B', 11]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x - 30, y); g.lineTo(x - size * 0.8, y + size + 90); g.moveTo(x + 30, y); g.lineTo(x + size * 0.8, y + size + 90); g.stroke(); }
      RINGS.forEach((c, i) => disc(g, x, y, size * (1 - i / 10), c, { line: i ? 2 : 6, shine: false }));
      const shaft = (a, b, k) => { g.strokeStyle = '#12343B'; g.lineWidth = 8 * k; g.beginPath(); g.moveTo(a, b); g.lineTo(a + 10 * k, b + 46 * k); g.stroke(); g.strokeStyle = '#F4D9A0'; g.lineWidth = 3 * k; g.stroke(); disc(g, a + 10 * k, b + 46 * k, 7 * k, '#E8533F', { line: 2, shine: false }); };
      for (const [a, b] of stuck) shaft(x + a, y + b, 0.8);
      if (fly) { const t = fly.t; shaft(480 + (fly.x - 480) * t, 640 + (fly.y - 640) * t, 3.2 - t * 2.4); }
      const [ax, ay] = at();
      const a = Math.atan2(ay - 660, ax - 480) + Math.PI / 2;
      const pull = aim === null ? 0 : Math.min(1, aim / 0.5);
      g.save();
      g.translate(480, 650);
      g.rotate(a);
      if (!fly) { g.strokeStyle = '#12343B'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 60 + pull * 40); g.lineTo(0, -90 + pull * 40); g.stroke(); g.strokeStyle = '#F4D9A0'; g.lineWidth = 4; g.stroke(); }
      g.restore();
      pic(g, ctx.img('archery/bow.svg'), 480 + Math.sin(a) * 30, 650 - Math.cos(a) * 30, 220, { a });
      if (!fly && !over) { g.strokeStyle = '#fff'; for (const [c, w] of [['#12343B', 8], [pull < 1 && aim !== null ? '#FFCF33' : '#fff', 4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(ax, ay, 20, 0, TAU); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(ax + i * 12, ay + j * 12); g.lineTo(ax + i * 30, ay + j * 30); } g.stroke(); } }
      plate(g, 16, 12, 190, 46, `${sum} / ${need} 分`, { size: 25, fill: '#FFCF33' });
      plate(g, 16, 68, 130, 42, `剩 ${ARROWS6 - used} 箭`, { size: 23 });
      if (lv > 1) { plate(g, 760, 12, 184, 60, '', {}); const k = wind / 85; text(g, Math.abs(wind) < 5 ? '沒風' : `${wind > 0 ? '→' : '←'} 風 ${Math.ceil(Math.abs(k) * 9)}`, 852, 43, { size: 28, fill: Math.abs(k) > 0.6 ? '#E8533F' : '#12343B', line: null }); }
      floats.draw(g);
    },
  };
}
