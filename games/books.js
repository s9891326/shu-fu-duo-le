import { lerp, W, H } from '../js/core/util.js';

// shelves：每層放什麼；mix：不同層的書混在一起，要先分顏色再排深淺
const LEVELS = [
  { shelves: ['height'], n: 11 },
  { shelves: ['shade'], n: 11 },
  { shelves: ['height', 'height'], n: 10 },
  { shelves: ['height', 'shade'], n: 11 },
  { shelves: ['shade', 'shade'], n: 11 },
  { shelves: ['shade', 'shade'], n: 8, mix: true },
  { shelves: ['height', 'shade', 'shade'], n: 11 },
  { shelves: ['shade', 'shade', 'shade'], n: 6, mix: true },
  { shelves: ['shade', 'shade', 'shade'], n: 8, mix: true },
  { shelves: ['shade', 'shade', 'shade'], n: 9, mix: true },
];
const FLOORS = { 1: [610], 2: [342, 640], 3: [238, 446, 654] };
const TALL = { 1: 450, 2: 250, 3: 160 };
const HUES = [198, 338, 140, 268, 28];
const PALETTE = ['#E8533F', '#FFCF33', '#1F7A55', '#5CC3E8', '#F2789F', '#E98B3A', '#6C6FC4', '#3C9D9B', '#B7D968', '#C2507A', '#8A5A2E'];
const LEFT = 90;
const RIGHT = W - 90;

export const needs = () => ({});

export default function books(ctx) {
  const r = ctx.rand;
  const { shelves, n, mix } = LEVELS[ctx.level];
  const floors = FLOORS[shelves.length];
  const max = TALL[shelves.length];
  const hues = r.shuffle(HUES);
  const slots = mix ? n + 2 : n; // 混層時每層多留兩格，才有地方搬
  const unit = (RIGHT - LEFT - 40) / slots;

  const rows = shelves.map((kind, group) => {
    const colors = r.shuffle(PALETTE);
    const items = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return kind === 'height'
        ? { group, key: i, h: lerp(max * 0.5, max, t), color: colors[i % colors.length], deco: r.int(0, 3), px: unit }
        : { group, key: i, h: max * 0.9, color: `hsl(${hues[group]} ${lerp(80, 62, t)}% ${lerp(86, 24, t)}%)`, deco: 1, px: unit };
    });
    return { y: floors[group], items };
  });

  // 一層裡相鄰順序正確的數量；全部遞增或全部遞減都算排好
  function links(row) {
    let up = 0;
    let down = 0;
    for (let i = 1; i < row.items.length; i++) {
      const a = row.items[i - 1];
      const b = row.items[i];
      if (a.group !== b.group) continue;
      if (b.key - a.key === 1) up++;
      if (a.key - b.key === 1) down++;
    }
    return Math.max(up, down);
  }
  const goal = (n - 1) * rows.length;
  const total = () => rows.reduce((s, row) => s + links(row), 0) / goal;
  function layout(row, now) {
    row.items.forEach((b, i) => {
      b.tx = LEFT + 20 + i * unit;
      if (now) { b.x = b.tx; b.y = row.y; }
    });
  }

  const all = rows.flatMap((row) => row.items);
  do {
    const pool = mix ? r.shuffle(all) : null;
    rows.forEach((row, i) => { row.items = mix ? pool.slice(i * n, (i + 1) * n) : r.shuffle(row.items); });
  } while (total() > 0.35);
  rows.forEach((row) => layout(row, true));

  let held = null;
  let grab = 0;
  let hint = 0;
  if (mix) ctx.say('每層放同一種顏色，由淺到深排好。書可以拖到別層。');
  else if (shelves.length > 1) ctx.say(`從上到下，${shelves.map((k) => (k === 'height' ? '照高矮' : '照深淺')).join('、')}，每一層都排好。`);
  else ctx.say(`拖著書左右移動，${shelves[0] === 'height' ? '由矮到高' : '由淺到深'}排好。反過來排也可以。`);
  ctx.setProgress(total());

  const rowAt = (y) => rows.find((row) => y < row.y + 24) || rows.at(-1);

  return {
    state: rows,
    css: 'grab',
    hint() { hint = 1.8; },
    down(p) {
      const row = rowAt(p.y);
      const b = row.items.find((q) => p.x >= q.x && p.x < q.x + q.px);
      if (!b || p.y > row.y + 24) return;
      held = { b, row };
      grab = p.x - b.x;
      ctx.audio.hit({ f: 700, t: 0.06, gain: 0.3 });
    },
    move(p) {
      if (!held) return;
      const { b } = held;
      b.x = Math.min(RIGHT - b.px, Math.max(LEFT, p.x - grab));
      const target = mix ? rowAt(p.y) : held.row;
      if (target !== held.row && target.items.length < slots) {
        held.row.items = held.row.items.filter((q) => q !== b);
        layout(held.row);
        held.row = target;
        target.items.push(b);
      }
      const { row } = held;
      const rest = row.items.filter((q) => q !== b);
      const at = Math.max(0, Math.min(rest.length, Math.floor((b.x + b.px / 2 - LEFT - 20) / unit)));
      if (row.items[at] !== b) {
        rest.splice(at, 0, b);
        row.items = rest;
        ctx.audio.hit({ f: 1500, t: 0.03, gain: 0.35 });
      }
      layout(row);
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
          const mine = held?.b === b;
          if (!mine) b.x += (b.tx - b.x) * Math.min(1, dt * 16);
          b.y += (row.y - b.y) * Math.min(1, dt * 18);
          b.lift = lerp(b.lift || 0, mine ? 16 : 0, Math.min(1, dt * 18));
          b.hop = Math.max(0, (b.hop || 0) - dt * 3);
        }
      }
    },
    draw(g) {
      g.fillStyle = '#4E9FA8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#8A5A2E';
      g.fillRect(40, 30, W - 80, H - 30);
      g.fillStyle = '#6E4522';
      g.fillRect(74, 58, W - 148, H - 58);
      g.fillStyle = 'rgba(18,52,59,.22)';
      g.fillRect(74, 58, W - 148, 22);
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.strokeRect(40, 30, W - 80, H);
      g.strokeRect(74, 58, W - 148, H);
      for (const row of rows) {
        g.fillStyle = '#C98B4E';
        g.fillRect(56, row.y, W - 112, 26);
        g.fillStyle = '#E0AC74';
        g.fillRect(56, row.y, W - 112, 8);
        g.strokeRect(56, row.y, W - 112, 26);
      }
      for (const row of rows) for (const b of row.items) if (held?.b !== b) spine(g, b, row);
      if (held) spine(g, held.b, held.row);
    },
  };

  function spine(g, b, row) {
    const w = b.px - 3;
    const y = b.y - b.h - b.lift - Math.sin(b.hop * Math.PI) * 14;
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
      g.arc(w / 2, b.h * 0.25, w * 0.2, 0, 7);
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
      if (near.some((q) => q.group !== b.group || Math.abs(q.key - b.key) !== 1)) {
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 8;
        g.stroke();
      }
    }
    g.restore();
  }
}
