import { clamp, TAU, W, H } from '../js/core/util.js';

const BIG = 5000;

// 大膜在最下面，貼紙疊在上面；由上往下撕
const ITEMS = [
  [
    { x: 330, y: 60, w: 300, h: 600, r: 36, kind: 'film' },
    { x: 380, y: 470, w: 200, h: 120, r: 12, kind: 'label', color: '#FFCF33' },
    { x: 372, y: 110, w: 110, h: 110, r: 55, kind: 'label', color: '#F2789F' },
  ],
  [
    { x: 150, y: 120, w: 660, h: 400, r: 12, kind: 'film' },
    { x: 180, y: 150, w: 170, h: 230, r: 12, kind: 'label', color: '#5CC3E8' },
    { x: 640, y: 380, w: 140, h: 110, r: 12, kind: 'label', color: '#E8533F' },
    { x: 470, y: 160, w: 120, h: 120, r: 60, kind: 'label', color: '#FFCF33' },
  ],
  [
    { x: 300, y: 50, w: 360, h: 620, r: 24, kind: 'film' },
    { x: 340, y: 100, w: 170, h: 230, r: 12, kind: 'label', color: '#B7D968' },
    { x: 510, y: 380, w: 110, h: 110, r: 55, kind: 'label', color: '#E8533F' },
    { x: 340, y: 520, w: 150, h: 100, r: 12, kind: 'label', color: '#FFCF33' },
  ],
];

export const needs = (lv) => ({ assets: [`peel/item-${lv + 1}.svg`], tools: ['hand'] });

export default function peel(ctx) {
  const list = ITEMS[ctx.level].map((f) => ({ ...f, area: f.w * f.h, depth: 0, corner: null, gone: 0 }));
  const area = list.reduce((s, f) => s + f.area, 0);
  let held = null;
  let hint = 0;
  let clock = 0;
  ctx.say('從角落按住，往對面慢慢撕。先撕貼紙，再撕大張的膜。');

  const inside = (f, x, y) => x > f.x - 14 && x < f.x + f.w + 14 && y > f.y - 14 && y < f.y + f.h + 14;
  function setCorner(f, x, y) {
    const left = x < f.x + f.w / 2;
    const top = y < f.y + f.h / 2;
    const ax = left ? f.x : f.x + f.w;
    const ay = top ? f.y : f.y + f.h;
    f.len = Math.hypot(f.w, f.h);
    f.corner = [ax, ay];
    f.dir = [(left ? f.w : -f.w) / f.len, (top ? f.h : -f.h) / f.len];
  }
  const depthAt = (f, x, y) => (x - f.corner[0]) * f.dir[0] + (y - f.corner[1]) * f.dir[1];
  function refresh() {
    ctx.setProgress(list.reduce((s, f) => s + f.area * (f.gone ? 1 : clamp(f.depth / (f.len || 1)) * 0.95), 0) / area);
  }

  return {
    state: list,
    cursor: 'hand',
    hint() { hint = 1.8; },
    down(p) {
      const f = [...list].reverse().find((q) => !q.gone && inside(q, p.x, p.y));
      if (!f) return;
      if (!f.corner) {
        setCorner(f, p.x, p.y);
        f.depth = 12;
      }
      held = { f, off: f.depth - depthAt(f, p.x, p.y) };
      ctx.audio.hit({ f: 2600, q: 3, t: 0.05, gain: 0.35 });
    },
    move(p) {
      if (!held) return;
      const { f } = held;
      // 游標會慢慢追上摺線，之後摺線就跟著手走
      held.off *= 0.94;
      const next = Math.max(f.depth, Math.min(f.len, depthAt(f, p.x, p.y) + held.off));
      const moved = next - f.depth;
      f.depth = next;
      if (moved > 0.5) ctx.audio.loop('peel', 0.35 + moved / 26);
      refresh();
      if (f.depth > f.len * 0.88) {
        held = null;
        f.gone = 0.001;
        ctx.audio.whoosh();
        ctx.audio.pluck();
        ctx.fx.sparkle(f.x + f.w / 2, f.y + f.h / 2, 10, Math.min(f.w, f.h) / 2);
        refresh();
        if (list.every((q) => q.gone)) setTimeout(() => ctx.finish(), 450);
      }
    },
    up() { held = null; },
    update(dt) {
      clock += dt;
      hint = Math.max(0, hint - dt);
      for (const f of list) if (f.gone) f.gone = Math.min(1, f.gone + dt * 1.7);
    },
    draw(g) {
      g.drawImage(ctx.img(`peel/item-${ctx.level + 1}.svg`), 0, 0, W, H);
      for (const f of list) if (f.gone < 1) sheet(g, f);
      if (hint > 0) {
        g.save();
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 9;
        for (const f of list) {
          if (f.gone) continue;
          g.beginPath();
          g.roundRect(f.x, f.y, f.w, f.h, f.r);
          g.stroke();
        }
        g.restore();
      }
    },
  };

  // 以摺線為 x=0 的半平面；side=1 是還黏著的那邊
  function half(g, side) {
    g.beginPath();
    if (side > 0) g.rect(0, -BIG, BIG, BIG * 2);
    else g.rect(-BIG, -BIG, BIG, BIG * 2);
    g.clip();
  }

  function sheet(g, f) {
    if (!f.corner) {
      face(g, f);
      // 翹起來的一角，提示可以從這裡撕
      const s = Math.min(34, f.r > 40 ? 0 : 34) + Math.sin(clock * 3) * 3;
      if (s > 10) {
        const x = f.x + f.w;
        const y = f.y;
        g.fillStyle = f.kind === 'film' ? '#F4FAFA' : '#fff';
        g.strokeStyle = '#12343B';
        g.lineWidth = 3;
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(x - s, y);
        g.lineTo(x - s, y + s);
        g.lineTo(x, y + s);
        g.closePath();
        g.fill();
        g.stroke();
      }
      return;
    }
    const th = Math.atan2(f.dir[1], f.dir[0]);
    const cx = f.corner[0] + f.dir[0] * f.depth;
    const cy = f.corner[1] + f.dir[1] * f.depth;
    const fly = f.gone * f.gone;
    g.save();
    if (f.gone) {
      g.globalAlpha = 1 - f.gone;
      g.translate(f.dir[0] * 520 * fly, f.dir[1] * 520 * fly - 160 * f.gone);
    }
    // 還黏著的部分
    g.save();
    g.translate(cx, cy);
    g.rotate(th);
    half(g, 1);
    g.rotate(-th);
    g.translate(-cx, -cy);
    face(g, f);
    g.restore();
    // 翻過來的部分：對摺線鏡射並壓縮，看起來像捲起來
    const curl = 0.55 - 0.25 * (f.depth / f.len);
    g.save();
    g.translate(cx, cy);
    g.rotate(th);
    half(g, 1);
    g.scale(-curl, 1);
    g.rotate(-th);
    g.translate(-cx, -cy);
    g.beginPath();
    g.roundRect(f.x, f.y, f.w, f.h, f.r);
    g.fillStyle = f.kind === 'film' ? 'rgba(232,245,250,.93)' : '#F7F4EC';
    g.fill();
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.stroke();
    g.restore();
    // 摺線旁的陰影與亮邊
    g.save();
    g.beginPath();
    g.roundRect(f.x, f.y, f.w, f.h, f.r);
    g.clip();
    g.translate(cx, cy);
    g.rotate(th);
    const sh = g.createLinearGradient(0, 0, 46, 0);
    sh.addColorStop(0, 'rgba(255,255,255,.9)');
    sh.addColorStop(0.25, 'rgba(255,255,255,.1)');
    sh.addColorStop(0.5, 'rgba(18,52,59,.16)');
    sh.addColorStop(1, 'rgba(18,52,59,0)');
    g.fillStyle = sh;
    g.fillRect(0, -BIG, 46, BIG * 2);
    g.restore();
    g.restore();
  }

  function face(g, f) {
    g.save();
    g.beginPath();
    g.roundRect(f.x, f.y, f.w, f.h, f.r);
    if (f.kind === 'film') {
      g.fillStyle = 'rgba(158,205,226,.62)';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = 'rgba(255,255,255,.3)';
      for (let i = -H; i < W; i += 130) {
        g.beginPath();
        g.moveTo(f.x + i, f.y + f.h);
        g.lineTo(f.x + i + f.h * 0.7, f.y);
        g.lineTo(f.x + i + f.h * 0.7 + 44, f.y);
        g.lineTo(f.x + i + 44, f.y + f.h);
        g.fill();
      }
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 2.5;
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        g.arc(f.x + ((i * 97) % f.w), f.y + ((i * 173) % f.h), 5 + (i % 4) * 4, 0, TAU);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(18,52,59,.75)';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(f.x, f.y, f.w, f.h, f.r);
      g.stroke();
    } else {
      g.fillStyle = f.color;
      g.fill();
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.stroke();
      g.clip();
      g.fillStyle = 'rgba(255,255,255,.95)';
      const cx = f.x + f.w / 2;
      const cy = f.y + f.h / 2;
      if (f.r > 40) {
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU - Math.PI / 2;
          const q = f.w * (i % 2 ? 0.15 : 0.33);
          g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
        }
        g.fill();
      } else {
        const n = Math.floor((f.h - 40) / 24);
        g.fillRect(f.x + 18, f.y + 18, f.w * 0.5, 18);
        g.fillStyle = 'rgba(18,52,59,.55)';
        for (let i = 1; i < n; i++) g.fillRect(f.x + 18, f.y + 24 + i * 24, (f.w - 36) * (i % 3 ? 1 : 0.7), 8);
      }
    }
    g.restore();
  }
}
