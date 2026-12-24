import { INK, pic } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

// 三種飛機：圖、寬、速度、顏色、要降落的地方
const TYPE = [
  { w: 86, v: 66, c: '#E8533F', name: '紅色客機' },
  { w: 66, v: 80, c: '#2FA8D8', name: '藍色小飛機' },
  { w: 66, v: 50, c: '#FFCF33', name: '黃色直升機' },
];
// 跑道入口、方向、長度
const SITES = [
  [{ x: 330, y: 330, a: 0.12, len: 280 }, { x: 640, y: 520, a: -2.75, len: 200 }, { x: 660, y: 200, a: 0, len: 0 }],
  [{ x: 620, y: 300, a: 2.95, len: 280 }, { x: 330, y: 540, a: -0.25, len: 200 }, { x: 250, y: 220, a: 0, len: 0 }],
  [{ x: 400, y: 540, a: -0.9, len: 270 }, { x: 330, y: 200, a: 0.35, len: 190 }, { x: 690, y: 440, a: 0, len: 0 }],
];
const NEAR = 46; // 多近算撞到
export const needs = () => ({ assets: ['airport/bg.svg', 'airport/p-1.svg', 'airport/p-2.svg', 'airport/p-3.svg'] });

export default function airport(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const sites = SITES[free ? 0 : lv % 3];
  const goal = free ? Infinity : rampInt(lv, 14, 34);
  const floats = new Floats();
  let planes = [];
  let done = 0;
  let lives = free ? 1 : 3;
  let next = 0.4;
  let clock = 0;
  let sel = null;
  let over = false;
  let quiet = 0;
  let boom = [];
  const hard = () => (free ? 2 + done / 8 : lv);
  const kinds = () => (hard() < 1 ? 2 : 3);
  ctx.say('從飛機身上拖一條線，拉到同顏色的跑道。航線別讓飛機撞在一起！');
  function spawn() {
    for (let k = 0; k < 20; k++) {
      const s = r.int(0, 3);
      const [x, y] = [[r.range(80, 880), -40], [W + 40, r.range(80, 640)], [r.range(80, 880), H + 40], [-40, r.range(80, 640)]][s];
      if (planes.some((q) => Math.hypot(q.x - x, q.y - y) < 210)) continue;
      const type = r.int(0, kinds() - 1);
      planes.push({ type, x, y, a: Math.atan2(360 + r.range(-150, 150) - y, 480 + r.range(-200, 200) - x), v: TYPE[type].v * ramp(Math.min(9, hard()), 1, 1.3), path: [], land: false, down: 0, t: 0 });
      return;
    }
  }
  const inside = (q) => q.x > 24 && q.x < W - 24 && q.y > 24 && q.y < H - 24;
  // 走一小段：有航線就沿著飛，沒有就直直飛、碰到邊界轉回來
  function fly(q, dt) {
    let left = q.v * dt;
    while (q.path.length && left > 0) {
      const [x, y] = q.path[0];
      const d = Math.hypot(x - q.x, y - q.y);
      if (d > 0.5) q.a = Math.atan2(y - q.y, x - q.x);
      if (d > left) { q.x += Math.cos(q.a) * left; q.y += Math.sin(q.a) * left; return; }
      [q.x, q.y] = [x, y]; q.path.shift(); left -= d;
      if (!q.path.length && q.land) { q.down = 0.001; return; }
    }
    q.x += Math.cos(q.a) * left; q.y += Math.sin(q.a) * left;
    if (q.t > 2 || inside(q)) {
      if ((q.x < 40 && Math.cos(q.a) < 0) || (q.x > W - 40 && Math.cos(q.a) > 0)) q.a = Math.PI - q.a;
      if ((q.y < 40 && Math.sin(q.a) < 0) || (q.y > H - 40 && Math.sin(q.a) > 0)) q.a = -q.a;
    }
  }
  // 自動玩家：試算每條航線跟別人最近會多近
  function rate(q, path, others) {
    const me = { ...q, path: path.map((c) => [...c]), land: true };
    const rest = others.map((o) => ({ ...o, path: o.path.map((c) => [...c]) }));
    let near = 999;
    for (let k = 0; k < 110 && !me.down; k++) { fly(me, 0.12); for (const o of rest) { if (o.down) continue; fly(o, 0.12); o.t += 0.12; if (o.down) continue; near = Math.min(near, Math.hypot(o.x - me.x, o.y - me.y) + k * 0.25); } }
    return near;
  }
  function plan(q) {
    const e = sites[q.type];
    const others = planes.filter((o) => o !== q && !o.down);
    let best = [-1, null];
    const ways = [[[e.x, e.y]]];
    for (const d of [130, 240, 340]) for (let k = 0; k < 10; k++) { const [x, y] = [q.x + Math.cos((k * TAU) / 10) * d, q.y + Math.sin((k * TAU) / 10) * d]; if (x > 45 && x < W - 45 && y > 45 && y < H - 45) ways.push([[x, y], [e.x, e.y]]); }
    for (const w of ways) { const len = w.length > 1 ? Math.hypot(w[0][0] - q.x, w[0][1] - q.y) + Math.hypot(w[0][0] - e.x, w[0][1] - e.y) : Math.hypot(e.x - q.x, e.y - q.y); const v = Math.min(120, rate(q, w, others)) - len * 0.03; if (v > best[0]) best = [v, w]; }
    return best;
  }
  return {
    timed: true,
    css: 'pointer',
    down(p) {
      if (over) return;
      let best = [66, null];
      for (const q of planes) { if (q.down) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best[0]) best = [d, q]; }
      sel = best[1];
      if (sel) { sel.path = []; sel.land = false; ctx.audio.click(); }
    },
    move(p) {
      if (!sel || !p.down || over) return;
      if (sel.down || !planes.includes(sel)) { sel = null; return; }
      const e = sites[sel.type];
      const l = sel.path.at(-1) || [sel.x, sel.y];
      if (Math.hypot(p.x - e.x, p.y - e.y) < 34) { sel.path.push([e.x, e.y]); sel.land = true; sel = null; ctx.audio.good(); return; }
      if (Math.hypot(p.x - l[0], p.y - l[1]) > 12) sel.path.push([clamp(p.x, 10, W - 10), clamp(p.y, 10, H - 10)]);
    },
    up() { sel = null; },
    bot() {
      if (over || quiet-- > 0) return null;
      quiet = 8;
      const live = planes.filter((q) => !q.down && inside(q));
      let todo = live.find((q) => !q.land);
      if (!todo) for (const q of live) if (rate(q, q.path, planes.filter((o) => o !== q && !o.down)) < 62) { todo = q; break; }
      if (!todo) return null;
      const [v, w] = plan(todo);
      if (!w || v < 0) return null;
      const pts = [[todo.x, todo.y], ...w];
      return { drag: pts, n: 5 };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const b of boom) b.t += dt;
      boom = boom.filter((b) => b.t < 1);
      if (over) return;
      next -= dt;
      if (next <= 0 && planes.length < 12) { spawn(); next = Math.max(1.1, ramp(Math.min(9, hard()), 3.3, 2.1) - Math.max(0, hard() - 9) * 0.07) * r.range(0.8, 1.2); }
      for (const q of planes) {
        q.t += dt;
        if (!q.down) { fly(q, dt); if (q.down) { ctx.audio.whoosh(); q.a = sites[q.type].len ? sites[q.type].a : q.a; } continue; }
        const e = sites[q.type];
        q.down += dt / (e.len ? 1.9 : 1.2);
        const k = Math.min(1, q.down);
        q.x = e.x + Math.cos(e.a) * e.len * 0.9 * (1 - (1 - k) ** 2); q.y = e.y + Math.sin(e.a) * e.len * 0.9 * (1 - (1 - k) ** 2);
        if (q.down < 1) continue;
        q.gone = true; done++;
        ctx.audio.coin(done % 12); floats.add('平安降落', q.x, q.y - 20, '#FFCF33', 24);
        if (free) ctx.score(done);
        ctx.setProgress(done / goal);
      }
      planes = planes.filter((q) => !q.gone);
      const up = planes.filter((q) => !q.down);
      for (const q of up) q.warn = false;
      for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) {
        const [a, b] = [up[i], up[j]];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 120) a.warn = b.warn = true;
        if (d > NEAR || a.gone || b.gone) continue;
        a.gone = b.gone = true; lives--;
        const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        boom.push({ x, y, t: 0 }); ctx.audio.boom(); ctx.fx.spray(x, y, 22, { color: ['#FF9F4A', '#FFCF33', '#fff'], speed: 320 }); floats.add('撞在一起了！', clamp(x, 150, 810), clamp(y - 50, 60, 660), '#FF9A8A', 34);
        if (lives <= 0) { over = true; ctx.fail(free ? '兩架飛機撞在一起了。' : `飛機撞在一起了，還差 ${goal - done} 架。`); }
      }
      planes = planes.filter((q) => !q.gone);
      if (!over && done >= goal) { over = true; ctx.finish(lives === 3 ? '每一架都平安落地。' : `${goal} 架飛機都送回家了。`); }
    },
    draw(g) {
      g.drawImage(ctx.img('airport/bg.svg'), 0, 0, W, H);
      g.lineCap = g.lineJoin = 'round';
      sites.forEach((e, i) => {
        if (i >= kinds() && !planes.some((q) => q.type === i)) return;
        const c = TYPE[i].c;
        g.save(); g.translate(e.x, e.y); g.rotate(e.a);
        const big = sel?.type === i ? 1 + Math.sin(clock * 9) * 0.1 : 1;
        if (e.len) {
          const w = i ? 46 : 58;
          g.fillStyle = '#5A6370'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(-24, -w / 2, e.len + 40, w, 8); g.fill(); g.stroke();
          g.strokeStyle = '#fff'; g.lineWidth = 4; g.setLineDash([18, 16]); g.beginPath(); g.moveTo(46, 0); g.lineTo(e.len, 0); g.stroke(); g.setLineDash([]);
        } else { g.fillStyle = '#5A6370'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.fill(); g.stroke(); }
        g.fillStyle = c; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, (e.len ? 22 : 32) * big, 0, TAU); g.fill(); g.stroke();
        if (e.len) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(-6, -9); g.lineTo(5, 0); g.lineTo(-6, 9); g.stroke(); } else text(g, 'H', 0, 2, { size: 34 });
        g.restore();
      });
      for (const q of planes) if (q.path.length && !q.down) { g.strokeStyle = TYPE[q.type].c; g.lineWidth = 5; g.setLineDash([3, 12]); g.beginPath(); g.moveTo(q.x, q.y); for (const c of q.path) g.lineTo(...c); g.stroke(); g.setLineDash([]); }
      for (const q of planes) {
        const z = TYPE[q.type].w * (q.down ? 1 - Math.min(1, q.down) * 0.35 : 1);
        if (!q.down) { g.save(); g.globalAlpha = 0.16; g.fillStyle = INK; g.beginPath(); g.ellipse(q.x + 12, q.y + 18, z * 0.4, z * 0.3, q.a, 0, TAU); g.fill(); g.restore(); }
        if (q.warn || q === sel) { g.strokeStyle = q.warn ? '#E8533F' : '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(q.x, q.y, z * 0.62 + Math.sin(clock * 12) * 3, 0, TAU); g.stroke(); }
        pic(g, ctx.img(`airport/p-${q.type + 1}.svg`), q.x, q.y, z, { a: q.a });
        // 還沒飛進來的，在邊邊先提醒
        if (!inside(q) && !q.path.length) { g.fillStyle = TYPE[q.type].c; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(clamp(q.x, 18, W - 18), clamp(q.y, 18, H - 18), 11 + Math.sin(clock * 10) * 3, 0, TAU); g.fill(); g.stroke(); }
      }
      for (const b of boom) { g.globalAlpha = 1 - b.t; g.fillStyle = '#FFCF33'; g.beginPath(); g.arc(b.x, b.y, 20 + b.t * 70, 0, TAU); g.fill(); g.globalAlpha = 1; }
      if (!free) hearts(g, 40, 36, lives, 3);
      plate(g, 790, 14, 156, 46, free ? `${done} 架` : `${done} / ${goal}`, { size: 24 });
      floats.draw(g);
    },
  };
}
