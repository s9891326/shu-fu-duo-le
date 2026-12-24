import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { mud, patches } from '../js/core/textures.js';
import { pic } from '../js/core/kit.js';
import { Floats, plate, shadow } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

// 第 3 關起有黏在地上的糖漬要刷，第 6 關起最後要打蠟。
const FLOOR = [1, 2, 3, 1, 2, 3, 1, 2, 3, 2];
const NAMES = ['老相機', '鐵皮機器人', '黑膠唱片', '大鑰匙', '望遠鏡', '音樂盒', '溜冰鞋', '藏寶圖'];
const FROM_GUM = 2;
const FROM_WAX = 5;
export const needs = (lv) => ({
  assets: [`attic/floor-${FLOOR[lv]}.svg`, 'attic/bunny.svg', ...NAMES.map((_, i) => `attic/t-${i + 1}.svg`)],
  tools: ['duster', 'vacuum', ...(lv >= FROM_GUM ? ['toothbrush'] : []), ...(lv >= FROM_WAX ? ['wax'] : [])],
});

function web(g, r, x, y, size) {
  const n = 9;
  const turn = r() * TAU;
  const at = (i, k) => [x + Math.cos(turn + (i / n) * TAU) * size * k, y + Math.sin(turn + (i / n) * TAU) * size * k];
  g.fillStyle = 'rgba(226,232,238,.5)';
  g.strokeStyle = 'rgba(255,255,255,.95)';
  g.lineWidth = 3;
  for (const k of [1, 0.78, 0.56, 0.34]) {
    g.beginPath();
    g.moveTo(...at(0, k));
    for (let i = 1; i <= n; i++) g.quadraticCurveTo(...at(i - 0.5, k * 0.82), ...at(i, k));
    if (k === 1) g.fill();
    g.stroke();
  }
  for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(x, y); g.lineTo(...at(i, 1.12)); g.stroke(); }
}

export default function attic(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const floats = new Floats();
  const size = (v) => v * ramp(lv, 1.1, 0.72);
  const force = (v) => v * ramp(lv, 1.1, 0.62);
  const webs = new Layer({ paint: (g) => { for (let i = 0; i < rampInt(lv, 5, 13); i++) web(g, r, r.range(70, W - 70), r.range(60, H - 60), r.range(70, 125)); } });
  const dust = new Layer({
    paint: (g) => {
      mud(g, r, { film: 0.97, colors: ['#8C8794', '#7A7583', '#A5A0AC'], blobs: rampInt(lv, 40, 110) });
      g.strokeStyle = 'rgba(214,210,220,.35)'; g.lineWidth = 3;
      for (let i = 0; i < 240; i++) { const [x, y, a] = [r() * W, r() * H, r() * TAU]; g.beginPath(); g.arc(x, y, r.range(8, 22), a, a + 2.4); g.stroke(); }
    },
  });
  const layers = [dust, webs];
  const steps = [
    {
      label: '撢蜘蛛網', tool: 'duster', layer: webs, mode: 'erase', r: size(52), power: force(0.3), loop: 'wipe',
      say: '好久沒人上來了。先把蜘蛛網撢掉。',
      fx(x, y, n) { if (n > 0.5) ctx.fx.spray(x, y, 1, { color: ['#fff', '#DCE6E8'], speed: 120, g: 60, r: 5 }); },
    },
    {
      label: '吸灰塵', tool: 'vacuum', layer: dust, mode: 'erase', r: size(54), power: force(0.24), loop: 'hose',
      say: '把厚厚的灰塵吸掉，底下好像有東西。灰塵球會逃跑，追上去吸！',
      fx(x, y, n) {
        ctx.audio.loop('mower', 0.22);
        if (n < 0.4) return;
        const a = r() * TAU;
        ctx.fx.add({ x: x + Math.cos(a) * 70, y: y + Math.sin(a) * 70, vx: -Math.cos(a) * 260, vy: -Math.sin(a) * 260, r: 6, life: 0.26, color: '#A5A0AC' });
      },
    },
  ];
  if (lv >= FROM_GUM) {
    const gum = new Layer({ cell: 8, paint: (g) => patches(g, r, { n: rampInt(lv, 6, 24), lo: 15, hi: 34, colors: ['#A33B5E', '#4F7A2E', '#C27A1E', '#5B3A8A'], alpha: 0.9, box: [90, 90, W - 90, H - 90] }) });
    layers.unshift(gum);
    steps.push({
      label: '刷糖漬', tool: 'toothbrush', layer: gum, mode: 'erase', r: ramp(lv, 32, 22), power: ramp(lv, 0.16, 0.1), loop: 'scrub',
      say: '以前掉的糖果黏在地上了，一塊一塊刷掉。',
      fx(x, y, n) { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', '#F2C6D4'], speed: 150, g: 0, r: 8 }); },
    });
  }
  if (lv >= FROM_WAX) {
    const wax = new Layer({
      full: false,
      paint: (g) => {
        g.fillStyle = 'rgba(255,240,190,.16)'; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.17)';
        for (let x = -700; x < W; x += 230) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + 520, 0); g.lineTo(x + 600, 0); g.lineTo(x + 80, H); g.fill(); }
      },
    });
    layers.unshift(wax);
    steps.push({
      label: '打蠟', tool: 'wax', layer: wax, mode: 'add', r: size(62), power: 0.3, loop: 'wipe',
      say: '最後上一層蠟，讓老地板亮起來。',
      fx(x, y, n) { if (n > 1 && r() < 0.3) ctx.fx.sparkle(x, y, 1, 40); },
    });
  }

  // 藏在灰塵下的寶物，彼此隔開
  const loot = [];
  for (const kind of r.shuffle([...NAMES.keys()]).slice(0, rampInt(lv, 3, 8))) {
    let spot = null;
    for (let k = 0; k < 80 && !spot; k++) { const q = [r.range(150, W - 150), r.range(140, H - 130)]; if (loot.every((o) => Math.hypot(o.x - q[0], o.y - q[1]) > 150)) spot = q; }
    if (spot) loot.push({ kind, x: spot[0], y: spot[1], a: r.range(-0.5, 0.5), found: false });
  }
  let bunnies = Array.from({ length: rampInt(lv, 3, 11) }, () => ({ x: r.range(100, W - 100), y: r.range(100, H - 100), vx: 0, vy: 0, a: r() * TAU, s: r.range(0.8, 1.15) }));
  const all = bunnies.length;
  let caught = 0;
  let clock = 0;
  let sucking = false;

  const base = createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.drawImage(ctx.img(`attic/floor-${FLOOR[lv]}.svg`), 0, 0, W, H);
      for (const q of loot) { shadow(g, q.x + 4, q.y + 36, 46, 12); pic(g, ctx.img(`attic/t-${q.kind + 1}.svg`), q.x, q.y, 104, { a: q.a }); }
    },
  });
  const bare = (x, y) => { const k = Math.floor(y / dust.cell) * dust.cols + Math.floor(x / dust.cell); return dust.v[k] < 0.3; };
  return {
    get cursor() { return base.cursor; },
    hint: base.hint,
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      const was = sucking;
      sucking = base.cursor === 'vacuum';
      if (was && !sucking && bunnies.length) { bunnies = []; ctx.audio.whoosh(); floats.add('剩下的灰塵球溜走了', W / 2, 300, '#fff', 34); }
      if (sucking) {
        for (const q of loot) {
          if (q.found || ![[0, 0], [-26, 0], [26, 0], [0, -26], [0, 26]].every(([a, b]) => bare(q.x + a, q.y + b))) continue;
          q.found = true;
          ctx.audio.coin(loot.filter((o) => o.found).length);
          ctx.fx.sparkle(q.x, q.y, 6, 50);
          floats.add(`找到${NAMES[q.kind]}！`, clamp(q.x, 160, 800), q.y - 60, '#FFCF33', 36);
        }
        for (const q of bunnies) {
          const [dx, dy] = [q.x - p.x, q.y - p.y];
          const d = Math.hypot(dx, dy) || 1;
          const run = ramp(lv, 210, 340);
          let [tx, ty] = [Math.cos(q.a) * 40, Math.sin(q.a) * 40];
          if (p.down && d < 95) { [tx, ty] = [(-dx / d) * 520, (-dy / d) * 520]; } else if (p.inside && d < 210) { [tx, ty] = [(dx / d) * run, (dy / d) * run]; q.a = Math.atan2(dy, dx); }
          if (r() < dt) q.a = r() * TAU;
          q.vx += (tx - q.vx) * Math.min(1, dt * 9);
          q.vy += (ty - q.vy) * Math.min(1, dt * 9);
          q.x = clamp(q.x + q.vx * dt, 44, W - 44);
          q.y = clamp(q.y + q.vy * dt, 44, H - 44);
          if (p.down && d < 40) { q.gone = true; caught++; ctx.audio.pop(); ctx.audio.pluck(); ctx.fx.spray(q.x, q.y, 12, { color: ['#A5A0AC', '#C9C4D0'], speed: 220, g: 0, r: 8 }); floats.add('咻！', q.x, q.y - 40, '#fff', 34); }
        }
        bunnies = bunnies.filter((q) => !q.gone);
        if (caught === all && all) { caught++; ctx.event('dustless'); floats.add('灰塵球全部抓到！', W / 2, 260, '#FFCF33', 46); ctx.audio.step(); }
      }
      base.update(dt, p);
    },
    draw(g) {
      base.draw(g);
      if (sucking) {
        for (const q of bunnies) pic(g, ctx.img('attic/bunny.svg'), q.x, q.y - Math.abs(Math.sin(clock * 11 + q.s * 9)) * Math.min(12, Math.hypot(q.vx, q.vy) / 14), 78 * q.s, { flip: q.vx < 0 ? -1 : 1 });
        plate(g, 14, 14, 190, 46, `寶物 ${loot.filter((q) => q.found).length} / ${loot.length}`, { size: 25, fill: '#FFCF33' });
        plate(g, 216, 14, 200, 46, `灰塵球 ${Math.min(caught, all)} / ${all}`, { size: 25 });
      }
      floats.draw(g);
    },
  };
}
