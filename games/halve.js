import { disc, tile } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const FOODS = [
  { name: '吐司', fill: '#FCE3B0', edge: '#B5702E', dot: '#F1CD8C' },
  { name: '起司', fill: '#FFD34D', edge: '#D99A1E', dot: '#EDB52C' },
  { name: '巧克力', fill: '#8A5232', edge: '#5B3220', dot: '#A2663F' },
  { name: '鬆餅', fill: '#EDB262', edge: '#B06B27', dot: '#DB9A48' },
  { name: '西瓜', fill: '#F2695C', edge: '#2F8F4E', dot: '#5A2A2A' },
  { name: '抹茶糕', fill: '#A9CB74', edge: '#5F8A3C', dot: '#8FB45A' },
];
const [CX, CY] = [480, 372];

export const needs = () => ({ assets: ['halve/bg.svg'] });

export const area = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const [a, b] = [pts[i], pts[(i + 1) % pts.length]]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };
// 只留下直線某一側的部分；直線通過 pin、角度 a
export function side(pts, pin, a, sign) {
  const [nx, ny] = [-Math.sin(a) * sign, Math.cos(a) * sign];
  const d = (q) => (q[0] - pin[0]) * nx + (q[1] - pin[1]) * ny;
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const [dp, dq] = [d(p), d(q)];
    if (dp >= 0) out.push(p);
    if (dp * dq < 0) { const k = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return out;
}

export default function halve(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 5, 12);
  const LIVES = 4;
  let lives = LIVES;
  let done = 0;
  let clock = 0;
  let over = false;
  let aim = null; // 正在比的角度
  let wait = 0;
  let cut = null;
  let show = 0; // 提示：短暫畫出大概的切線
  let q = null;
  const hard = () => (free ? Math.min(12, done / 3) : lv);
  const floats = new Floats();
  ctx.say('按住畫面轉動切線，放開就切下去。刀子一定會切過牙籤，照單子上的比例分。');

  function make() {
    const h = hard();
    const share = h < 2 ? 0.5 : r.pick(h < 5 ? [0.5, 0.5, 1 / 3] : [0.5, 1 / 3, 0.25]);
    for (;;) {
      // 幾個波疊起來的不規則形狀
      const waves = [2, 3, 4, 5].map((n) => [n, r.range(0.03, ramp(Math.min(9, h), 0.1, 0.17)), r.range(0, TAU)]);
      const [rx, ry] = [r.range(200, 265), r.range(175, 225)];
      let pts = Array.from({ length: 120 }, (_, i) => {
        const a = (i / 120) * TAU;
        const k = waves.reduce((s, [n, m, o]) => s + m * Math.sin(a * n + o), 1);
        return [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
      });
      const [mx, my] = [0, 1].map((j) => pts.reduce((s, p) => s + p[j], 0) / pts.length);
      pts = pts.map(([x, y]) => [clamp(x - mx, -350, 350), clamp(y - my, -255, 255)]);
      const o = r.range(0, TAU);
      const far = r.range(25, ramp(Math.min(9, h), 60, 100)) * (share === 0.5 ? 1 : 1.1);
      const pin = [Math.cos(o) * far, Math.sin(o) * far];
      const full = area(pts);
      const small = (a) => Math.min(area(side(pts, pin, a, 1)), area(side(pts, pin, a, -1))) / full;
      let best = [9, 0];
      for (let i = 0; i < 720; i++) { const a = (i / 720) * Math.PI; const e = Math.abs(small(a) - share); if (e < best[0]) best = [e, a]; }
      if (best[0] > 0.002) continue;
      const crumbs = Array.from({ length: 26 }, () => { const a = r() * TAU; const k = Math.sqrt(r()) * 0.8; return [Math.cos(a) * rx * k, Math.sin(a) * ry * k, r.range(4, 11)]; });
      const spin = h >= 6 ? r.pick([-1, 1]) * ramp(Math.min(9, h), 0.08, 0.32) : 0;
      return { pts, pin, share, small, best: best[1], food: r.pick(FOODS), crumbs, spin, a: 0, in: 0 };
    }
  }
  q = make();
  const tol = () => (free ? Math.max(0.012, 0.055 - done * 0.0011) : ramp(lv, 0.055, 0.018));
  const words = (s) => (s === 0.5 ? '一半一半' : s === 0.25 ? '一比三' : '一比二');
  const pinAt = () => { const [c, s] = [Math.cos(q.a), Math.sin(q.a)]; return [CX + q.pin[0] * c - q.pin[1] * s, CY + q.pin[0] * s + q.pin[1] * c]; };
  const angle = (p) => { const [x, y] = pinAt(); return Math.hypot(p.x - x, p.y - y) < 14 ? aim : Math.atan2(p.y - y, p.x - x); };

  function slice(world) {
    const a = world - q.a;
    const got = q.small(a);
    const err = Math.abs(got - q.share);
    const good = err <= tol();
    cut = { a, t: 0, got, good, parts: [1, -1].map((s) => ({ s, pts: side(q.pts, q.pin, a, s) })) };
    wait = good ? 1.15 : 1.7;
    ctx.audio.hit({ f: 2600, q: 1, t: 0.09, gain: 0.6 });
    ctx.audio.thud();
    const pct = (got * 100).toFixed(1);
    if (good) {
      done++;
      if (free) ctx.score(done);
      ctx.setProgress(done / goal);
      if (err <= 0.002) ctx.event('exact');
      ctx.audio.coin(clamp(Math.round((1 - err / tol()) * 10), 0, 10));
      floats.add(err < 0.004 ? '完美！' : err < tol() / 2 ? '切得真準' : '過關', CX, 130, '#FFCF33', 46);
      ctx.fx.sparkle(CX, CY, 6, 160);
      ctx.say(`小的那份 ${pct}%，剛好要 ${(q.share * 100).toFixed(1)}%。`);
      if (done >= goal) { over = true; ctx.finish(`${goal} 份都分好了，沒有人吵架。`); }
    } else {
      lives--;
      ctx.audio.hurt();
      floats.add('差太多了', CX, 130, '#fff', 42);
      ctx.say(`小的那份切成 ${pct}%，應該要 ${(q.share * 100).toFixed(1)}%。`);
      if (!lives) { over = true; ctx.fail(free ? '大家都說分得不公平。' : `分好 ${done} 份，還差 ${goal - done} 份。`); }
    }
  }
  return {
    get state() { return { q, done }; },
    bot() {
      if (over || cut || q.in < 1) return null;
      const [x, y] = pinAt();
      const a = q.best + q.a;
      const to = [x + Math.cos(a) * 170, y + Math.sin(a) * 170];
      return { drag: [to, to] };
    },
    hint() { show = 1.6; ctx.say('大概是這個方向，還要再對準一點。'); },
    down(p) { if (!cut && !over && q.in >= 1) { aim = 0; aim = angle(p); ctx.audio.click(); } },
    move(p) { if (p.down && aim !== null) aim = angle(p); },
    up(p) { if (aim === null) return; const a = angle(p); aim = null; if (!cut && !over) slice(a); },
    update(dt) {
      clock += dt;
      floats.update(dt);
      show = Math.max(0, show - dt);
      q.in = Math.min(1, q.in + dt * 3);
      if (cut) {
        cut.t += dt;
        wait -= dt;
        if (wait <= 0 && !over) { cut = null; q = make(); }
      } else q.a += q.spin * dt;
    },
    draw(g) {
      g.drawImage(ctx.img('halve/bg.svg'), 0, 0, W, H);
      const slide = (1 - q.in) ** 2 * 700;
      g.save();
      g.translate(CX + slide, CY);
      g.rotate(q.a);
      if (cut) {
        for (const { s, pts } of cut.parts) {
          const m = Math.min(1, cut.t * 5) * 20 * s;
          g.save();
          g.translate(-Math.sin(cut.a) * m, Math.cos(cut.a) * m);
          food(g, pts);
          g.restore();
        }
      } else food(g, q.pts);
      g.restore();
      const [x, y] = pinAt();
      if (cut) {
        const small = Math.round(cut.got * 1000) / 10;
        for (const { s, pts } of cut.parts) {
          const mine = area(pts) / area(q.pts);
          const c = [0, 1].map((j) => pts.reduce((v, p) => v + p[j], 0) / pts.length);
          const [cs, sn] = [Math.cos(q.a), Math.sin(q.a)];
          const off = 26 * s;
          text(g, `${(mine < 0.5 ? small : 100 - small).toFixed(1)}%`, CX + c[0] * cs - c[1] * sn - Math.sin(cut.a + q.a) * off, CY + c[0] * sn + c[1] * cs + Math.cos(cut.a + q.a) * off, { size: 42, fill: cut.good ? '#FFCF33' : '#FF9A8A' });
        }
      } else {
        const line = (a, color, w, dash) => { g.save(); g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(x - Math.cos(a) * 420, y - Math.sin(a) * 420); g.lineTo(x + Math.cos(a) * 420, y + Math.sin(a) * 420); g.stroke(); g.restore(); };
        if (show) line(q.best + q.a + 0.09, `rgba(242,120,159,${Math.min(1, show)})`, 26, []);
        if (aim !== null) { line(aim, '#12343B', 9, []); line(aim, '#fff', 4, [16, 12]); }
        disc(g, x + slide, y, 13, '#E8533F');
      }
      tile(g, 330, 10, 300, 64, '#FFF3D1', { shine: false, r: 16 });
      text(g, `切成 ${words(q.share)}`, 480, 44, { size: 32, fill: '#12343B', line: null });
      plate(g, 330, 660, 300, 44, `可以差 ${(tol() * 100).toFixed(1)}%`, { size: 24 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 800, 12, 146, 44, free ? `${done} 份` : `${done} / ${goal}`, { size: 25, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function food(g, pts) {
    if (pts.length < 3) return;
    const path = () => { g.beginPath(); for (const p of pts) g.lineTo(...p); g.closePath(); };
    g.fillStyle = 'rgba(18,52,59,.22)';
    g.save(); g.translate(6, 12); path(); g.fill(); g.restore();
    g.save();
    path();
    g.fillStyle = q.food.fill;
    g.fill();
    g.clip();
    g.fillStyle = q.food.dot;
    for (const [x, y, s] of q.crumbs) { g.beginPath(); g.ellipse(x, y, s, s * 0.7, x, 0, TAU); g.fill(); }
    // 外皮照原本的輪廓畫，切開的那一面就沒有皮
    g.beginPath();
    for (const p of q.pts) g.lineTo(...p);
    g.closePath();
    g.strokeStyle = q.food.edge;
    g.lineWidth = 34;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
    path();
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.lineJoin = 'round';
    g.stroke();
  }
}
