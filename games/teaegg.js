import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, makeCanvas, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const [CX, CY, RX, RY] = [480, 370, 200, 260];
const NEED = 96; // 拉多遠整片才會下來
export const needs = () => ({ assets: ['bg', 'egg', 'shell'].map((q) => `teaegg/${q}.svg`) });

const inside = (x, y, k = 1) => ((x - CX) / RX) ** 2 + ((y - CY) / RY) ** 2 < k;
// 一塊殼的形狀：從外框開始，沿著跟每個鄰居的中線切掉另一邊
function shape(me, all) {
  let out = [[CX - RX - 9, CY - RY - 9], [CX + RX + 9, CY - RY - 9], [CX + RX + 9, CY + RY + 9], [CX - RX - 9, CY + RY + 9]];
  for (const o of all) {
    if (o === me) continue;
    const [nx, ny] = [o.x - me.x, o.y - me.y];
    const mid = (nx * (o.x + me.x) + ny * (o.y + me.y)) / 2;
    const side = ([x, y]) => nx * x + ny * y - mid;
    const cut = [];
    out.forEach((a, i) => {
      const b = out[(i + 1) % out.length];
      const [sa, sb] = [side(a), side(b)];
      if (sa <= 0) cut.push(a);
      if (sa * sb < 0) { const t = sa / (sa - sb); cut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    out = cut;
  }
  return out;
}

export default function teaegg(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const eggs = 1 + (lv >= 3) + (lv >= 7);
  const count = rampInt(lv, 13, 30);
  const rate = ramp(lv, 230, 130); // 膜鬆開的速度
  const limit = ramp(lv, 88, 52); // 拉太緊會撕破
  const hard = lv >= 5 ? 2 : 1; // 要敲幾下
  const pass = rampInt(lv, 70, 88);
  const floats = new Floats();
  let cells = [];
  let skin = null;
  let fly = [];
  let done = 0;
  let torn = 0;
  let total = 0;
  let grab = null;
  let wait = 0;
  let bump = 0;
  let over = false;
  let clock = 0;
  ctx.say(`先敲出裂痕，再按住碎殼慢慢往外拉。${lv >= 3 ? '畫虛線的地方特別黏，要更慢。' : '拉太快會扯掉蛋白。'}`);

  function fresh() {
    cells = [];
    while (cells.length < count) {
      let best = null;
      for (let i = 0; i < 24; i++) {
        const q = { x: r.range(CX - RX, CX + RX), y: r.range(CY - RY, CY + RY) };
        if (!inside(q.x, q.y, 0.9)) continue;
        const d = Math.min(1e9, ...cells.map((c) => Math.hypot(c.x - q.x, c.y - q.y)));
        if (!best || d > best.d) best = { ...q, d };
      }
      if (best) cells.push(best);
    }
    for (const c of cells) {
      c.poly = shape(c, cells);
      c.path = new Path2D();
      for (const q of c.poly) c.path.lineTo(...q);
      c.path.closePath();
      Object.assign(c, { hp: hard, state: 0, pit: false, sticky: lv >= 3 && r() < 0.12 + lv * 0.022 });
    }
    const touch = (a, b) => a.poly.filter(([x, y]) => b.poly.some(([u, v]) => Math.hypot(x - u, y - v) < 1.5)).length > 1;
    for (const c of cells) c.near = cells.filter((o) => o !== c && touch(c, o));
    const img = ctx.img('teaegg/shell.svg');
    skin = makeCanvas(img.width, img.height);
    skin.getContext('2d').drawImage(img, 0, 0);
    torn = 0;
  }
  fresh();
  const smooth = () => Math.round(100 * (1 - cells.filter((c) => c.pit).length / count));
  const left = () => cells.filter((c) => c.state < 2).length;
  const cellAt = (p) => (inside(p.x, p.y, 1.06) ? cells.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? a : b)) : null);
  function strip(c, dx, dy) {
    c.state = 2;
    const g = skin.getContext('2d');
    const s = skin.width / 420;
    g.save();
    g.setTransform(s, 0, 0, s, (210 - CX) * s, (270 - CY) * s);
    g.globalCompositeOperation = 'destination-out';
    g.fill(c.path);
    g.lineWidth = 1.5;
    g.stroke(c.path);
    g.restore();
    fly.push({ c, x: dx, y: dy, vx: dx * 2 + r.range(-40, 40), vy: -160, a: 0, va: r.range(-3, 3), t: 0 });
  }
  function knock(c, p) {
    const reach = ramp(lv, 128, 92);
    bump = 1;
    ctx.audio.chip();
    ctx.audio.hit({ f: 900, q: 1.5, t: 0.06, gain: 0.5 });
    for (const o of cells) if (!o.state && Math.hypot(o.x - p.x, o.y - p.y) < reach && --o.hp <= 0) o.state = 1;
    if (!c.state && --c.hp <= 0) c.state = 1;
    ctx.fx.spray(p.x, p.y, 6, { color: ['#8A5A3B', '#C79A6B'], speed: 150, kind: 'chip', r: 5 });
  }
  function hold(c, p) {
    // 膜還連著的話，一次可以帶下好幾片
    const list = [c];
    const most = rampInt(lv, 6, 3);
    for (const q of list) for (const n of q.near) if (list.length < most && n.state === 1 && !n.sticky && !list.includes(n)) list.push(n);
    grab = { p, list, x: p.x, y: p.y, loose: 0, tight: 0, limit: c.sticky ? limit * 0.62 : limit, rate: c.sticky ? rate * 0.62 : rate };
  }
  function settle() {
    if (left()) return;
    const k = smooth();
    if (k < pass) {
      floats.add(`只有 ${k}% 光滑，換一顆再剝`, 480, 330, '#FF9A8A', 38);
      ctx.audio.thud();
    } else {
      done++;
      total += cells.filter((c) => c.pit).length;
      floats.add(k === 100 ? '完美無缺！' : `${k}% 光滑`, 480, 330, '#FFCF33', 48);
      ctx.audio.step();
      ctx.fx.sparkle(CX, CY, 12, 180);
      if (done >= eggs) {
        if (!total) ctx.event('smooth');
        over = true;
        ctx.setProgress(1);
        ctx.finish(total ? '剝好了，滷汁都入味了。' : '一點蛋白都沒少，光溜溜的！');
        return;
      }
    }
    wait = 1.3;
  }
  const speed = () => Math.min(grab ? grab.rate : rate, rate);
  return {
    hint() { const c = cells.find((q) => q.state === 1) || cells.find((q) => !q.state); if (c) { ctx.fx.sparkle(c.x, c.y, 6, 30); ctx.say(c.state ? '這片裂開了，按住慢慢往外拉。' : '這裡還沒裂，敲一下。'); } },
    down(p) {
      if (over || wait > 0) return;
      const c = cellAt(p);
      if (!c || c.state === 2) return;
      if (c.state === 1) hold(c, p); else knock(c, p);
    },
    up() { grab = null; },
    bot() {
      if (over || wait > 0 || grab) return null;
      const c = cells.find((q) => q.state === 1);
      if (!c) { const q = cells.find((k) => !k.state); return q ? { tap: [q.x, q.y] } : null; }
      const v = (c.sticky ? 0.62 : 1) * rate * 0.95;
      const a = Math.atan2(c.y - CY, c.x - CX);
      return { drag: [[c.x, c.y], [c.x + Math.cos(a) * 112, c.y + Math.sin(a) * 112]], n: Math.ceil((112 / v) * 60) };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      bump = Math.max(0, bump - dt * 6);
      for (const f of fly) { f.t += dt; f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; }
      fly = fly.filter((f) => f.t < 1.4);
      if (over) return;
      if (wait > 0) { wait -= dt; if (wait <= 0) fresh(); return; }
      if (grab) {
        const far = Math.hypot(grab.p.x - grab.x, grab.p.y - grab.y);
        grab.loose = Math.max(grab.loose, Math.min(far, grab.loose + speed() * dt));
        grab.tight = Math.max(0, far - grab.loose) / grab.limit;
        if (far > 6) ctx.audio.loop('peel', 0.25 + grab.tight * 0.6);
        const [dx, dy] = [grab.p.x - grab.x, grab.p.y - grab.y];
        if (grab.tight >= 1) {
          const c = grab.list[0];
          c.pit = true;
          torn++;
          strip(c, dx * 0.4, dy * 0.4);
          floats.add('太快了，蛋白破了', clamp(c.x, 220, 740), c.y - 30, '#FF9A8A', 32);
          ctx.audio.hurt();
          grab = null;
          settle();
        } else if (grab.loose >= NEED) {
          for (const c of grab.list) strip(c, dx * 0.5, dy * 0.5);
          if (grab.list.length > 2) floats.add(`一次 ${grab.list.length} 片！`, clamp(grab.x, 200, 760), grab.y - 40, '#FFCF33', 34);
          ctx.audio.pop();
          ctx.audio.pluck();
          ctx.fx.sparkle(grab.x, grab.y, 3, 40);
          grab = null;
          settle();
        }
      }
      if (!over) ctx.setProgress((done + (wait > 0 ? 0 : 1 - left() / count)) / eggs);
    },
    draw(g) {
      g.drawImage(ctx.img('teaegg/bg.svg'), 0, 0, W, H);
      shadow(g, CX, CY + RY + 6, 170, 26);
      g.save();
      g.translate(CX, CY + RY);
      g.rotate(bump * 0.02 * Math.sin(clock * 60) + (grab ? clamp((grab.p.x - grab.x) / 3000, -0.05, 0.05) : 0));
      g.translate(-CX, -CY - RY);
      pic(g, ctx.img('teaegg/egg.svg'), CX, CY, 420);
      g.save();
      g.beginPath(); g.ellipse(CX, CY, RX - 1, RY - 1, 0, 0, TAU); g.clip();
      for (const c of cells) if (c.pit) {
        g.save(); g.translate(c.x, c.y); g.scale(0.62, 0.62); g.translate(-c.x, -c.y);
        g.fillStyle = '#E2CB9F'; g.strokeStyle = '#C2A06E'; g.lineWidth = 7; g.lineJoin = 'round';
        g.fill(c.path); g.stroke(c.path); g.restore();
      }
      g.restore();
      pic(g, skin, CX, CY, 420, { h: 540 });
      g.save();
      g.beginPath(); g.ellipse(CX, CY, RX - 1, RY - 1, 0, 0, TAU); g.clip();
      g.lineJoin = 'round';
      for (const c of cells) {
        if (c.state === 2) continue;
        if (c.state === 1) { g.strokeStyle = INK; g.lineWidth = 7; g.stroke(c.path); g.strokeStyle = '#F3E3C3'; g.lineWidth = 2.5; g.stroke(c.path); } else if (c.hp < hard) { g.strokeStyle = 'rgba(18,52,59,.55)'; g.lineWidth = 2.5; g.stroke(c.path); }
        if (c.sticky) { g.save(); g.translate(c.x, c.y); g.scale(0.68, 0.68); g.translate(-c.x, -c.y); g.setLineDash([9, 9]); g.strokeStyle = '#FFF3D1'; g.lineWidth = 4; g.stroke(c.path); g.restore(); }
      }
      if (grab) { g.fillStyle = 'rgba(255,243,209,.9)'; for (const c of grab.list) g.fill(c.path); }
      g.restore();
      if (grab) {
        const [dx, dy] = [(grab.p.x - grab.x) * 0.6, (grab.p.y - grab.y) * 0.6];
        // 還連著的薄膜
        g.strokeStyle = `rgba(255,248,226,${0.9 - grab.loose / NEED / 2})`;
        g.lineWidth = 5;
        for (const c of grab.list) for (const [x, y] of c.poly) if (inside(x, y, 1.1)) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke(); }
        for (const c of grab.list) piece(g, c, dx, dy, 0, grab.tight);
      }
      g.restore();
      for (const f of fly) piece(g, f.c, f.x, f.y, f.a, 0, 1.4 - f.t);
      if (grab && grab.tight > 0.05) {
        bar(g, clamp(grab.p.x - 70, 20, 800), Math.max(20, grab.p.y - 90), 140, 26, grab.tight, grab.tight > 0.65 ? '#E8533F' : '#FFCF33');
      }
      const k = smooth();
      plate(g, 24, 20, 200, 52, `光滑 ${k}%`, { size: 28, fill: k >= pass ? '#fff' : '#FF9A8A' });
      text(g, `要 ${pass}% 以上`, 124, 96, { size: 23 });
      if (eggs > 1) plate(g, 736, 20, 200, 52, `第 ${Math.min(eggs, done + 1)} / ${eggs} 顆`, { size: 28, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function piece(g, c, x, y, a, tight, alpha = 1) {
    g.save();
    g.globalAlpha = clamp(alpha);
    g.translate(c.x + x, c.y + y);
    g.rotate(a);
    g.translate(-c.x, -c.y);
    g.save();
    g.beginPath(); g.ellipse(CX, CY, RX, RY, 0, 0, TAU); g.clip();
    g.clip(c.path);
    pic(g, ctx.img('teaegg/shell.svg'), CX, CY, 420);
    if (tight) { g.fillStyle = `rgba(232,83,63,${tight * 0.6})`; g.fill(c.path); }
    g.strokeStyle = INK; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke(c.path);
    g.restore();
    g.restore();
  }
}
