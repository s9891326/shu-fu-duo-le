// 撲克牌：畫牌、找解法、接龍共用的操作。牌是 0～51（花色 × 13 + 點數），加 100 表示蓋著。
import { backdrop } from './kit.js';
import { font, plate } from './hud.js';

const INK = '#12343B';
export const NAMES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const rank = (c) => (c % 100) % 13;
export const suit = (c) => Math.floor((c % 100) / 13); // 0 黑桃 1 紅心 2 梅花 3 方塊
export const red = (c) => suit(c) % 2 === 1;
export const hidden = (c) => c >= 100;

export function pip(g, k, x, y, r) {
  g.fillStyle = k % 2 ? '#D8402C' : INK;
  g.beginPath();
  if (k === 3) { g.moveTo(x, y - r); g.lineTo(x + r * 0.75, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.75, y); } else if (k === 2) {
    for (const [a, b] of [[0, -0.45], [-0.48, 0.2], [0.48, 0.2]]) { g.moveTo(x + a * r + r * 0.42, y + b * r); g.arc(x + a * r, y + b * r, r * 0.42, 0, 7); }
    g.moveTo(x, y); g.lineTo(x + r * 0.3, y + r); g.lineTo(x - r * 0.3, y + r);
  } else {
    const f = k ? 1 : -1;
    g.moveTo(x, y + f * r * 0.95);
    g.bezierCurveTo(x - r * 1.7, y - f * r * 0.15, x - r * 0.75, y - f * r * 1.25, x, y - f * r * 0.4);
    g.bezierCurveTo(x + r * 0.75, y - f * r * 1.25, x + r * 1.7, y - f * r * 0.15, x, y + f * r * 0.95);
    if (!k) { g.moveTo(x, y + r * 0.1); g.lineTo(x + r * 0.32, y + r); g.lineTo(x - r * 0.32, y + r); }
  }
  g.fill();
}
export function card(g, c, x, y, w, { glow = null, dim = false } = {}) {
  const h = w * 1.4;
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.09);
  g.fillStyle = hidden(c) ? '#2E6FB7' : '#fff';
  g.fill();
  if (dim) { g.fillStyle = 'rgba(18,52,59,.28)'; g.fill(); }
  g.strokeStyle = glow || INK;
  g.lineWidth = glow ? 6 : 3;
  g.stroke();
  if (hidden(c)) {
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x + w * 0.1, y + w * 0.1, w * 0.8, h - w * 0.2, w * 0.05);
    g.moveTo(x + w * 0.5, y + h * 0.3); g.lineTo(x + w * 0.75, y + h * 0.5); g.lineTo(x + w * 0.5, y + h * 0.7); g.lineTo(x + w * 0.25, y + h * 0.5); g.closePath();
    g.stroke();
    return;
  }
  g.fillStyle = red(c) ? '#D8402C' : INK;
  g.font = font(w * 0.36);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(NAMES[rank(c)], x + w * 0.08, y + w * 0.23);
  pip(g, suit(c), x + w * 0.76, y + w * 0.22, w * 0.13);
  pip(g, suit(c), x + w * 0.5, y + h * 0.64, w * 0.27);
}
export const deck = (ranks = 13, suits = 4) => Array.from({ length: suits }, (_, s) => Array.from({ length: ranks }, (__, k) => s * 13 + k)).flat();

// 從一個局面往下找解法：先走看起來最好的，走過的不再走
export function seek(start, { moves, play, id, score, done }, limit) {
  const all = [{ s: start, back: -1, m: null }];
  const seen = new Set([id(start)]);
  const heap = [[score(start), 0]];
  const up = (i) => { while (i) { const p = (i - 1) >> 1; if (heap[p][0] >= heap[i][0]) return; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) { let k = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] > heap[k][0]) k = c; if (k === i) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; }
    }
    return top[1];
  };
  while (heap.length && all.length < limit) {
    const at = pop();
    for (const m of moves(all[at].s)) {
      const s = play(all[at].s, m);
      const key = id(s);
      if (seen.has(key)) continue;
      seen.add(key);
      all.push({ s, back: at, m });
      if (done(s)) { const out = []; for (let q = all.at(-1); q.m; q = all[q.back]) out.unshift(q.m); return out; }
      heap.push([score(s) - all.length * 1e-7, all.length - 1]);
      up(heap.length - 1);
    }
  }
  return null;
}

// 接龍類：state 是 { piles: [[牌…]…] }，move 是 { from, n, to }（從 from 拿最上面 n 張）
// R：deal(r)、moves(s)、play(s, m)、id、score、done、spot(s, pile, i)、slots、w（牌寬）、progress(s)
export function solo(ctx, R, { words, win, limit = 6000 }) {
  const r = ctx.rand;
  let s;
  let plan = null;
  // 發到一副確定解得開的牌
  for (let k = 0; k < 80 && !plan; k++) { s = R.deal(r); plan = seek(s, R, limit); }
  const past = [];
  const at = new Map(); // 每張牌現在畫在哪
  const key = R.key || ((c) => c % 100); // 用兩副牌的時候，重複的牌要分得開
  const face = R.face || ((c) => c);
  let over = false;
  let hold = null;
  let tip = null;
  let steps = 0;
  ctx.say(words);
  const same = (a, b) => a.from === b.from && a.n === b.n && a.to === b.to;
  const h = R.w * 1.4;
  function make(m) {
    if (over) return;
    past.push(s);
    plan = plan && plan[0] && same(plan[0], m) ? plan.slice(1) : null;
    s = R.play(s, m);
    steps++;
    tip = null;
    ctx.audio.chip();
    if (R.home?.(m.to)) ctx.audio.coin(s.piles[m.to].length);
    ctx.setProgress(R.progress(s));
    if (R.done(s)) { over = true; ctx.finish(win); }
  }
  const lead = () => { if (!plan) plan = seek(s, R, limit * 3); return plan?.[0]; };
  function find(p) { // 點到哪一疊的第幾張
    let hit = null;
    s.piles.forEach((q, k) => {
      const [sx, sy] = R.spot(s, k, 0);
      if (!q.length && p.x > sx && p.x < sx + R.w && p.y > sy && p.y < sy + h) hit = { k, i: -1 };
      q.forEach((c, i) => { const [x, y] = R.spot(s, k, i); if (p.x > x && p.x < x + R.w && p.y > y && p.y < y + h) hit = { k, i }; });
    });
    return hit;
  }
  return {
    css: 'pointer',
    get state() { return { s, plan }; },
    down(p) {
      if (over) return;
      const q = find(p);
      hold = null;
      if (!q) return;
      const n = q.i < 0 ? 0 : s.piles[q.k].length - q.i;
      hold = { ...q, n, x: p.x, y: p.y, dx: 0, dy: 0, list: R.moves(s, true).filter((m) => m.from === q.k && (m.n === n || R.stock === q.k)) };
    },
    move(p) { if (hold && p.down && hold.list.length && hold.k !== R.stock) { hold.dx = p.x - hold.x; hold.dy = p.y - hold.y; } },
    up(p) {
      const q = hold;
      hold = null;
      if (!q || over) return;
      if (!q.list.length) { if (q.i >= 0) ctx.audio.thud(); return; }
      if (Math.hypot(p.x - q.x, p.y - q.y) < 14 || q.k === R.stock) { make(q.list[0]); return; } // 點一下自動放到最好的位置
      const to = q.list.map((m) => { const [x, y] = R.spot(s, m.to, Math.max(0, s.piles[m.to].length - 1)); return { m, d: Math.hypot(x + R.w / 2 - p.x, y + h / 2 - p.y) }; }).sort((a, b) => a.d - b.d)[0];
      if (to.d < R.w * 1.2) make(to.m); else ctx.audio.thud();
    },
    undo() { if (!past.length || over) return; s = past.pop(); plan = null; tip = null; ctx.audio.chip(); ctx.event('undo'); ctx.setProgress(R.progress(s)); },
    hint() { if (over) return; tip = lead(); ctx.say(tip ? (tip.from === R.stock ? '翻一張牌。' : '把亮起來的牌移過去。') : '這樣走下去好像會卡住，反悔幾步看看。'); },
    bot() { const m = lead(); if (!m || over) return null; const [x, y] = R.spot(s, m.from, Math.max(0, s.piles[m.from].length - m.n)); if (m.from === R.stock) return { tap: [x + 40, y + 50] }; const [a, b] = R.spot(s, m.to, Math.max(0, s.piles[m.to].length - 1)); return { drag: [[x + 40, y + 7], [a + R.w / 2, b + h / 2]] }; },
    update(dt) {
      s.piles.forEach((q, k) => q.forEach((c, i) => {
        const [x, y] = R.spot(s, k, i);
        const o = at.get(key(c)) || at.set(key(c), [480, 760]).get(key(c));
        o[0] += (x - o[0]) * Math.min(1, dt * 16);
        o[1] += (y - o[1]) * Math.min(1, dt * 16);
      }));
    },
    draw(g) {
      backdrop(g, '#1F7A55', 'rgba(255,255,255,.05)');
      s.piles.forEach((q, k) => {
        const [x, y] = R.spot(s, k, 0);
        g.strokeStyle = 'rgba(255,255,255,.4)';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(x, y, R.w, h, R.w * 0.09);
        g.stroke();
        const mark = R.mark?.(k);
        if (mark !== undefined) { g.globalAlpha = 0.25; pip(g, mark, x + R.w / 2, y + h / 2, R.w * 0.25); g.globalAlpha = 1; }
      });
      const late = [];
      s.piles.forEach((q, k) => q.forEach((c, i) => {
        const held = hold && hold.k === k && i >= hold.i && (hold.dx || hold.dy);
        const lit = tip && tip.from === k && (i >= q.length - tip.n || (tip.from === R.stock && i === q.length - 1));
        const goal = tip && tip.to === k && i === q.length - 1 && tip.from !== R.stock;
        const [x, y] = at.get(key(c)) || R.spot(s, k, i);
        const [tx, ty] = R.spot(s, k, i);
        const job = () => card(g, face(c), x + (held ? hold.dx : 0), y + (held ? hold.dy : 0), R.w, { glow: lit ? '#FFCF33' : goal ? '#F2789F' : null });
        if (held || Math.abs(x - tx) + Math.abs(y - ty) > 6) late.push(job); else job();
      }));
      late.forEach((f) => f());
      plate(g, R.plate[0], R.plate[1], 130, 40, `${steps} 步`, { size: 22 });
    },
  };
}
