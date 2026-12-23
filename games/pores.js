import { clamp, TAU, W, H } from '../js/core/util.js';

const COUNT = [14, 18, 22];

export const needs = (lv) => ({ assets: [`pores/face-${lv + 1}.svg`], tools: ['tweezers'] });

export default function pores(ctx) {
  const r = ctx.rand;
  const list = [];
  let tries = 0;
  while (list.length < COUNT[ctx.level] && tries++ < 4000) {
    const a = r() * TAU;
    const d = Math.sqrt(r());
    const x = 480 + Math.cos(a) * d * 205;
    const y = 385 + Math.sin(a) * d * 150;
    if (y > 500 || list.some((q) => Math.hypot(q.x - x, q.y - y) < 48)) continue;
    list.push({ x, y, len: r.range(55, 150), r: r.range(9, 14), wob: r() * TAU, out: 0, state: 'in', heal: 0 });
  }
  const flying = [];
  const tray = [];
  let held = null;
  let hint = 0;
  ctx.say('夾住黑點，往外拉到底。慢慢拉也可以。');

  const nearest = (p) => {
    let best = null;
    let bd = ctx.brush(36);
    for (const q of list) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (q.state === 'in' && d < bd) { best = q; bd = d; }
    }
    return best;
  };

  function worm(g, x, y, tx, ty, q) {
    // 從毛孔口 (x,y) 到夾子 (tx,ty) 的一條，尾端漸細
    const n = 14;
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d;
    const ny = dx / d;
    const at = (i) => {
      const t = i / n;
      const s = Math.sin(t * 7 + q.wob) * 5 * Math.min(1, d / 60) * Math.sin(t * Math.PI);
      const w = q.r * (0.55 + 0.45 * t);
      return [x + dx * t + nx * s, y + dy * t + ny * s, w];
    };
    g.beginPath();
    for (let i = 0; i <= n; i++) { const [a, b, w] = at(i); g.lineTo(a + nx * w, b + ny * w); }
    for (let i = n; i >= 0; i--) { const [a, b, w] = at(i); g.lineTo(a - nx * w, b - ny * w); }
    g.closePath();
    g.lineJoin = 'round';
    g.strokeStyle = '#12343B';
    g.lineWidth = 3;
    g.fillStyle = '#FFF0B8';
    g.fill();
    g.stroke();
    g.fillStyle = '#4A3A2A';
    g.beginPath();
    g.arc(tx, ty, q.r, 0, TAU);
    g.fill();
    g.stroke();
  }

  function release(q, tx, ty) {
    held = null;
    q.state = 'out';
    q.heal = 1;
    flying.push({ q, x0: q.x, y0: q.y, x1: tx, y1: ty, t: 0, slot: tray.length + flying.length });
    ctx.audio.pluck();
    navigator.vibrate?.(12);
    ctx.fx.add({ x: q.x, y: q.y, r: 26, life: 0.35, kind: 'ring', color: '#fff' });
    const left = list.filter((k) => k.state === 'in').length;
    ctx.setProgress(1 - left / list.length);
    if (!left) setTimeout(() => ctx.finish(), 700);
  }

  return {
    state: list,
    cursor: 'tweezers',
    hint() { hint = 1.8; },
    down(p) {
      const q = nearest(p);
      if (q) {
        held = q;
        ctx.audio.hit({ f: 2400, q: 3, t: 0.03, gain: 0.3 });
      }
    },
    move(p) {
      if (!held) return;
      const d = Math.hypot(p.x - held.x, p.y - held.y);
      if (d > held.out + 14) {
        held.out = d;
        ctx.audio.tone({ f: 130 + d * 1.6, t: 0.05, gain: 0.12, type: 'triangle' });
      }
      if (d > held.len) release(held, p.x, p.y);
    },
    up() { if (held) { held.out = 0; held = null; } },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      for (const q of list) if (q.heal) q.heal = Math.max(0, q.heal - dt * 0.45);
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        f.t += dt * 2;
        if (f.t >= 1) {
          tray.push({ ...f.q, slot: f.slot });
          flying.splice(i, 1);
        }
      }
      this.p = p;
    },
    draw(g) {
      g.drawImage(ctx.img(`pores/face-${ctx.level + 1}.svg`), 0, 0, W, H);
      for (const q of list) {
        if (q.state === 'in') {
          g.fillStyle = 'rgba(200,80,60,.22)';
          g.beginPath();
          g.arc(q.x, q.y, q.r * 1.9, 0, TAU);
          g.fill();
          if (q === held) continue;
          g.fillStyle = '#4A3A2A';
          g.strokeStyle = 'rgba(18,52,59,.6)';
          g.lineWidth = 2.5;
          g.beginPath();
          g.arc(q.x, q.y, q.r, 0, TAU);
          g.fill();
          g.stroke();
          g.fillStyle = 'rgba(255,240,184,.8)';
          g.beginPath();
          g.arc(q.x - q.r * 0.3, q.y - q.r * 0.35, q.r * 0.28, 0, TAU);
          g.fill();
        } else if (q.heal > 0) {
          g.globalAlpha = q.heal;
          g.fillStyle = '#C8503C';
          g.beginPath();
          g.arc(q.x, q.y, q.r * q.heal, 0, TAU);
          g.fill();
          g.globalAlpha = 1;
        }
        if (hint > 0 && q.state === 'in') {
          g.globalAlpha = Math.abs(Math.sin(hint * 5));
          g.strokeStyle = '#F2789F';
          g.lineWidth = 7;
          g.beginPath();
          g.arc(q.x, q.y, q.r + 14, 0, TAU);
          g.stroke();
          g.globalAlpha = 1;
        }
      }
      drawTray(g);
      if (held && this.p) worm(g, held.x, held.y, this.p.x, this.p.y, held);
      for (const f of flying) {
        const t = clamp(f.t);
        const [sx, sy] = slot(f.slot);
        const ox = (sx - f.x1) * t;
        const oy = (sy - f.y1) * t - Math.sin(t * Math.PI) * 90;
        const k = 1 - t * 0.6;
        worm(g, f.x1 + ox + (f.x0 - f.x1) * k, f.y1 + oy + (f.y0 - f.y1) * k, f.x1 + ox, f.y1 + oy, f.q);
      }
    },
  };

  function slot(i) { return [W / 2 - 231 + (i % 22) * 22, 668]; }

  // 底下的面紙：拔出來的一條一條排好
  function drawTray(g) {
    g.fillStyle = '#F4FAFA';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(W / 2 - 262, 636, 524, 72, 10);
    g.fill();
    g.stroke();
    g.strokeStyle = '#C9DADB';
    g.lineWidth = 2;
    g.setLineDash([5, 6]);
    g.strokeRect(W / 2 - 252, 646, 504, 52);
    g.setLineDash([]);
    for (const q of tray) {
      const [x, y] = slot(q.slot);
      worm(g, x, y - 8 + q.len * 0.22, x, y - 8, { ...q, r: 6 });
    }
  }
}
