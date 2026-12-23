import { lerp, W, H } from '../js/core/util.js';

export const needs = () => ({});

const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
const PALETTE = ['#E8533F', '#FFCF33', '#1F7A55', '#5CC3E8', '#F2789F', '#E98B3A', '#6C6FC4', '#3C9D9B', '#B7D968', '#C2507A'];

function byHeight(r, n, max) {
  const colors = r.shuffle(PALETTE);
  return Array.from({ length: n }, (_, i) => ({
    key: i, h: lerp(max * 0.5, max, i / (n - 1)), w: r.range(0.8, 1.2), color: colors[i % colors.length], deco: r.int(0, 3),
  }));
}
function byShade(r, n, max, hue) {
  return Array.from({ length: n }, (_, i) => ({
    key: i, h: max * 0.9, w: 1, color: hsl(hue, lerp(82, 62, i / (n - 1)), lerp(86, 22, i / (n - 1))), deco: 1,
  }));
}

export default function books(ctx) {
  const r = ctx.rand;
  const left = 90;
  const right = W - 90;
  const setups = [
    () => [{ y: 610, items: byHeight(r, 10, 450) }],
    () => [{ y: 610, items: byShade(r, 10, 450, r.pick([198, 338, 152])) }],
    () => [{ y: 342, items: byHeight(r, 9, 250) }, { y: 640, items: byShade(r, 9, 250, r.pick([28, 262, 198])) }],
  ];
  ctx.say([
    '拖著書左右移動，由矮到高排好。反過來排也可以。',
    '拖著書左右移動，由淺到深排好。反過來排也可以。',
    '上層照高矮，下層照深淺，兩層都排好。',
  ][ctx.level]);

  const rows = setups[ctx.level]();
  for (const row of rows) {
    const unit = (right - left - 40) / row.items.reduce((s, b) => s + b.w, 0);
    row.items.forEach((b) => { b.px = b.w * unit; });
    const sorted = row.items;
    do { row.items = r.shuffle(sorted); } while (links(row) > 0.5);
    layout(row, true);
  }
  let held = null;
  let grab = 0;
  let hint = 0;

  // 相鄰兩本順序正確的比例；全部遞增或全部遞減都算排好
  function links(row) {
    let up = 0;
    let down = 0;
    for (let i = 1; i < row.items.length; i++) {
      const d = row.items[i].key - row.items[i - 1].key;
      if (d === 1) up++;
      if (d === -1) down++;
    }
    return Math.max(up, down) / (row.items.length - 1);
  }
  function layout(row, now) {
    let x = left + 20;
    for (const b of row.items) {
      b.tx = x;
      if (now) b.x = x;
      x += b.px;
    }
  }
  const total = () => rows.reduce((s, row) => s + links(row), 0) / rows.length;
  ctx.setProgress(total());

  return {
    state: rows,
    css: 'grab',
    hint() { hint = 1.8; },
    down(p) {
      for (const row of rows) {
        if (p.y > row.y + 20 || p.y < row.y - (rows.length > 1 ? 280 : 500)) continue;
        const b = row.items.find((q) => p.x >= q.x && p.x < q.x + q.px);
        if (b) {
          held = { b, row };
          grab = p.x - b.x;
          ctx.audio.hit({ f: 700, t: 0.06, gain: 0.3 });
          return;
        }
      }
    },
    move(p) {
      if (!held) return;
      const { b, row } = held;
      b.x = Math.min(right - b.px, Math.max(left, p.x - grab));
      const mid = b.x + b.px / 2;
      const rest = row.items.filter((q) => q !== b);
      let at = 0;
      let x = left + 20;
      for (const q of rest) {
        if (mid > x + q.px / 2) at++;
        x += q.px;
      }
      if (at !== row.items.indexOf(b)) {
        rest.splice(at, 0, b);
        row.items = rest;
        layout(row);
        ctx.audio.hit({ f: 1500, t: 0.03, gain: 0.35 });
      }
    },
    up() {
      if (!held) return;
      held = null;
      ctx.audio.thud();
      const t = total();
      ctx.setProgress(t);
      if (t >= 1) {
        rows.forEach((row) => row.items.forEach((b, i) => setTimeout(() => {
          b.hop = 1;
          ctx.audio.tone({ f: 330 * 1.09 ** i, t: 0.16, gain: 0.14 });
        }, i * 70)));
        ctx.finish();
      }
    },
    update(dt) {
      hint = Math.max(0, hint - dt);
      for (const row of rows) {
        for (const b of row.items) {
          if (held?.b !== b) b.x += (b.tx - b.x) * Math.min(1, dt * 16);
          b.lift = lerp(b.lift || 0, held?.b === b ? 16 : 0, Math.min(1, dt * 18));
          b.hop = Math.max(0, (b.hop || 0) - dt * 3);
        }
      }
    },
    draw(g) {
      g.fillStyle = '#4E9FA8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#8A5A2E';
      g.fillRect(40, 40, W - 80, H - 40);
      g.fillStyle = '#6E4522';
      g.fillRect(74, 74, W - 148, H - 74);
      g.fillStyle = 'rgba(18,52,59,.22)';
      g.fillRect(74, 74, W - 148, 26);
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.strokeRect(40, 40, W - 80, H);
      g.strokeRect(74, 74, W - 148, H);
      for (const row of rows) {
        g.fillStyle = '#C98B4E';
        g.fillRect(56, row.y, W - 112, 30);
        g.fillStyle = '#E0AC74';
        g.fillRect(56, row.y, W - 112, 8);
        g.strokeRect(56, row.y, W - 112, 30);
        const order = [...row.items].sort((a, b) => (held?.b === a) - (held?.b === b));
        for (const b of order) spine(g, b, row);
      }
    },
  };

  function spine(g, b, row) {
    const w = b.px - 3;
    const y = row.y - b.h - b.lift - Math.sin(b.hop * Math.PI) * 18;
    g.save();
    g.translate(b.x + 1.5, y);
    g.fillStyle = b.color;
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(0, 0, w, b.h - 2, [9, 9, 3, 3]);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fillRect(6, 8, 7, b.h - 20);
    g.fillStyle = 'rgba(18,52,59,.16)';
    g.fillRect(w - 11, 4, 9, b.h - 8);
    g.fillStyle = 'rgba(255,243,209,.92)';
    if (b.deco === 0) {
      g.fillRect(2, b.h * 0.12, w - 4, 8);
      g.fillRect(2, b.h * 0.12 + 14, w - 4, 4);
      g.fillRect(2, b.h * 0.82, w - 4, 8);
    } else if (b.deco === 1) {
      g.beginPath();
      g.roundRect(w * 0.2, b.h * 0.18, w * 0.6, b.h * 0.26, 4);
      g.fill();
    } else if (b.deco === 2) {
      g.beginPath();
      g.arc(w / 2, b.h * 0.25, w * 0.22, 0, 7);
      g.arc(w / 2, b.h * 0.78, w * 0.12, 0, 7);
      g.fill();
    } else {
      for (let i = 0; i < 4; i++) g.fillRect(w * 0.25, b.h * 0.2 + i * 14, w * 0.5, 6);
    }
    g.beginPath();
    g.roundRect(0, 0, w, b.h - 2, [9, 9, 3, 3]);
    g.stroke();
    if (hint > 0) {
      const i = row.items.indexOf(b);
      const near = [row.items[i - 1], row.items[i + 1]].filter(Boolean);
      if (near.some((n) => Math.abs(n.key - b.key) !== 1)) {
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 8;
        g.stroke();
      }
    }
    g.restore();
  }
}
