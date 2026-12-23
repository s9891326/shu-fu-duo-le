import { Scene } from '../js/core/scene.js';
import { Floats, font, plate, text } from '../js/core/hud.js';
import { clamp, TAU, W, H } from '../js/core/util.js';

// 簡單、中級、困難
const LEVELS = [{ cols: 9, rows: 9, eggs: 10, size: 68 }, { cols: 16, rows: 12, eggs: 30, size: 52 }, { cols: 20, rows: 15, eggs: 62, size: 42 }];
const COLORS = ['', '#2E6FB7', '#1F7A55', '#D8402C', '#5B3FA0', '#A33A1C', '#0E7C86', '#12343B', '#6B7A80'];
const CRY = ['啊！蛋蛋！', '我的蛋！', '好痛啊！', '蛋蛋的哀傷', '碎了碎了！'];

// 棋盤寬的時候用 bg-wide，曬衣繩靠兩邊，衣服才不會被蓋住
const backdrop = (level) => (level ? 'eggs/bg-wide.webp' : 'eggs/bg.webp');
export const needs = (level) => ({ assets: [backdrop(level), 'eggs/egg.webp', 'eggs/ouch.webp', 'eggs/flag.webp'] });

// 哪幾格挨在一起
export function neighbors(cols, rows) {
  return Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    const out = [];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && x + a >= 0 && x + a < cols && y + b >= 0 && y + b < rows) out.push((y + b) * cols + x + a);
    return out;
  });
}

// 只用看得到的數字推理，回傳一定安全和一定有蛋的格子。left 是還沒找到的蛋數
export function deduce(near, open, count, left) {
  const safe = new Set();
  const mine = new Set();
  let rules = [];
  const push = (cells, n) => { if (cells.length) rules.push({ cells, n }); };
  open.forEach((on, i) => { if (on && count[i]) push(near[i].filter((j) => !open[j]), count[i]); });
  for (let round = 0; round < 12; round++) {
    let moved = false;
    rules = rules.map(({ cells, n }) => {
      const rest = cells.filter((c) => !safe.has(c) && !mine.has(c));
      return { cells: rest, n: n - cells.filter((c) => mine.has(c)).length };
    }).filter((q) => q.cells.length);
    const seen = new Map();
    for (const q of rules) seen.set(q.cells.join(), q);
    rules = [...seen.values()];
    for (const { cells, n } of rules) {
      if (n === 0) for (const c of cells) { safe.add(c); moved = true; }
      if (n === cells.length) for (const c of cells) { mine.add(c); moved = true; }
    }
    if (moved) continue;
    // 一條規則整個包在另一條裡面，相減就是新的線索
    const at = new Map();
    rules.forEach((q, k) => q.cells.forEach((c) => at.set(c, [...(at.get(c) || []), k])));
    const extra = [];
    rules.forEach((a, k) => {
      for (const j of new Set(a.cells.flatMap((c) => at.get(c)))) {
        const b = rules[j];
        if (j === k || b.cells.length <= a.cells.length || !a.cells.every((c) => b.cells.includes(c))) continue;
        const cells = b.cells.filter((c) => !a.cells.includes(c));
        if (!seen.has(cells.join())) { extra.push({ cells, n: b.n - a.n }); seen.set(cells.join(), true); }
      }
    });
    if (!extra.length || rules.length > 900) break;
    rules.push(...extra);
  }
  // 剩下的蛋都找到了，其他就全部安全
  if (mine.size === left) open.forEach((on, i) => { if (!on && !mine.has(i)) safe.add(i); });
  return { safe, mine };
}

// 埋蛋：第一下附近沒有蛋，而且盡量挑「不用猜」就能解完的盤面
export function lay(r, { cols, rows, eggs }, first, near = neighbors(cols, rows), budget = 350) {
  const free = near.map((_, i) => i).filter((i) => i !== first && !near[first].includes(i));
  let best = null;
  const end = Date.now() + budget;
  do {
    const egg = near.map(() => false);
    for (const i of r.shuffle(free).slice(0, eggs)) egg[i] = true;
    const count = near.map((list) => list.filter((j) => egg[j]).length);
    const open = near.map(() => false);
    let done = 0;
    const dig = (i) => { const todo = [i]; for (const j of todo) { if (open[j]) continue; open[j] = true; done++; if (!count[j]) todo.push(...near[j].filter((k) => !open[k])); } };
    dig(first);
    for (;;) {
      const { safe } = deduce(near, open, count, eggs);
      if (!safe.size) break;
      safe.forEach(dig);
    }
    if (!best || done > best.done) best = { egg, count, done };
    if (done === near.length - eggs) return { ...best, fair: true };
  } while (Date.now() < end);
  return { ...best, fair: false };
}

export default function eggs(ctx) {
  const lv = LEVELS[ctx.level];
  const { cols, rows, eggs: total, size: S } = lv;
  const X0 = (W - cols * S) / 2;
  const Y0 = 78 + (H - 88 - rows * S) / 2;
  const near = neighbors(cols, rows);
  const cells = near.map((_, i) => ({ i, x: X0 + ((i % cols) + 0.5) * S, y: Y0 + (Math.floor(i / cols) + 0.5) * S, open: false, flag: false, pop: 0 }));
  const floats = new Floats();
  const MODE = { x: 356, y: 12, w: 248, h: 52 };
  let board = null;
  let flagging = false;
  let time = 0;
  let clock = 0;
  let over = false;
  let boom = null;
  let shake = 0;
  let tip = null;
  let aim = null; // 按住時瞄準哪一格，放開才算數
  let grab = false;
  const record = ctx.best();
  const scene = new Scene(ctx, paint);
  const words = `點一下翻開，數字是旁邊有幾組蛋蛋。${ctx.narrow ? '要插旗先按上面的「插旗」，按住格子可以放大看。' : '插旗用右鍵，或先按上面的「插旗」。'}`;
  ctx.say(words);

  const at = (p) => {
    const c = Math.floor((p.x - X0) / S);
    const q = Math.floor((p.y - Y0) / S);
    return c >= 0 && c < cols && q >= 0 && q < rows ? cells[q * cols + c] : null;
  };
  const mark = (c) => scene.mark(c.x - S / 2 - 2, c.y - S / 2 - 2, c.x + S / 2 + 2, c.y + S / 2 + 2);
  const flags = () => cells.filter((c) => c.flag).length;

  function open(start) {
    if (over) return;
    if (!board) board = lay(ctx.rand, lv, start[0].i, near);
    const hurt = start.find((c) => !c.flag && board.egg[c.i]);
    if (hurt) { ouch(hurt); return; }
    const todo = start.filter((c) => !c.open && !c.flag);
    if (!todo.length) return;
    let n = 0;
    for (const c of todo) {
      if (c.open) continue;
      c.open = true;
      c.flag = false;
      c.pop = 1;
      n++;
      mark(c);
      if (!board.count[c.i]) for (const j of near[c.i]) if (!cells[j].open) todo.push(cells[j]);
    }
    tip = null;
    if (n > 8) ctx.audio.whoosh();
    ctx.audio.crumble();
    if (n > 3) ctx.audio.coin(Math.min(10, n / 4));
    for (const c of todo.slice(0, 40)) if (Math.random() < 0.5) ctx.fx.spray(c.x, c.y, 2, { color: ['#6CBF4B', '#A5DB7A'], speed: 120, kind: 'chip', r: 5 });
    const done = cells.filter((c) => c.open).length;
    ctx.setProgress(done / (cells.length - total));
    if (done === cells.length - total) win();
  }
  function win() {
    over = true;
    for (const c of cells) if (!c.open) { c.flag = true; c.pop = 1; }
    scene.markAll();
    const secs = Math.max(1, Math.round(time));
    const best = ctx.best(secs);
    ctx.finish(record === undefined || best < record ? `蛋蛋全部平安，${secs} 秒，新紀錄！` : `蛋蛋全部平安，${secs} 秒。最快 ${best} 秒。`);
  }
  function ouch(c) {
    over = true;
    boom = c;
    shake = 1;
    tip = null;
    ctx.event('ouch');
    ctx.audio.hit({ f: 300, q: 0.7, t: 0.16, gain: 0.8 });
    // 愈叫愈高的慘叫
    ctx.audio.tone({ f: 420, to: 1500, t: 0.45, type: 'triangle', gain: 0.35, delay: 0.08 });
    ctx.audio.tone({ f: 1400, to: 700, t: 0.5, type: 'triangle', gain: 0.25, delay: 0.5 });
    ctx.fx.spray(c.x, c.y, 26, { color: ['#FFF3D1', '#FFCF33', '#fff'], speed: 360, r: 8 });
    ctx.fx.add({ x: c.x, y: c.y, r: 110, life: 0.5, kind: 'ring', color: '#fff' });
    floats.add(CRY[Math.floor(Math.random() * CRY.length)], clamp(c.x, 190, 770), Math.max(130, clamp(c.y, 170, H - 96) - 110), '#FFCF33', 56);
    scene.markAll();
    const safe = cells.filter((q) => q.open).length;
    ctx.fail(`踩到蛋蛋了，隔空都覺得痛。已經翻開 ${Math.round((safe / (cells.length - total)) * 100)}%。`);
  }
  function plant(c) {
    if (over || !c || c.open) return;
    c.flag = !c.flag;
    c.pop = 1;
    tip = null;
    mark(c);
    if (c.flag) ctx.audio.pluck(); else ctx.audio.thud();
  }
  function act(c) {
    if (over || !c) return;
    if (c.open) {
      // 旗子數夠了，點數字就把旁邊一次翻開
      const list = near[c.i].map((j) => cells[j]);
      if (board.count[c.i] && list.filter((q) => q.flag).length === board.count[c.i]) open(list.filter((q) => !q.flag && !q.open));
      return;
    }
    if (flagging) plant(c);
    else if (!c.flag) open([c]);
  }
  function toggle(on = !flagging) { flagging = on; ctx.audio.click(); }

  return {
    get state() { return { cells, board, over, near, total, solve: () => deduce(near, cells.map((c) => c.open), board.count, total) }; },
    css: 'pointer',
    keys: ['KeyF'],
    key() { toggle(); },
    hint() {
      if (over) return;
      if (!board) { ctx.say('第一下一定安全，隨便點。'); return; }
      const { safe, mine } = deduce(near, cells.map((c) => c.open), board.count, total);
      const [i] = safe;
      const wrong = cells.find((c) => c.flag && !board.egg[c.i]);
      if (wrong) { tip = { c: wrong, t: 2.6, color: '#E8533F' }; ctx.say('這面旗子插錯了。'); return; }
      if (i !== undefined) { tip = { c: cells[i], t: 2.6, color: '#FFCF33' }; ctx.say('這一格推得出來，是安全的。'); return; }
      const c = cells.find((q) => !q.open && !board.egg[q.i] && !mine.has(q.i));
      if (c) { tip = { c, t: 2.6, color: '#FFCF33' }; ctx.say('這裡推不出來，偷偷告訴你，這格安全。'); }
    },
    alt(p) { plant(at(p)); },
    down(p) {
      grab = p.x > MODE.x - 60 && p.x < MODE.x + MODE.w + 60 && p.y < Y0 - 2;
      if (grab) toggle(p.x > MODE.x + MODE.w / 2); else aim = at(p);
    },
    move(p) { if (p.down && !grab) aim = at(p); },
    up() { const c = aim; aim = null; if (!grab) act(c); grab = false; },
    update(dt) {
      clock += dt;
      floats.update(dt);
      shake = Math.max(0, shake - dt * 1.6);
      if (tip) { tip.t -= dt; if (tip.t <= 0) tip = null; }
      if (board && !over) time += dt;
      for (const c of cells) if (c.pop) { c.pop = Math.max(0, c.pop - dt * 5); }
    },
    draw(g) {
      g.save();
      if (shake) g.translate(Math.sin(clock * 70) * 12 * shake, Math.cos(clock * 60) * 8 * shake);
      scene.draw(g);
      for (const c of cells) if (c.flag && !(over && boom && !board.egg[c.i])) icon(g, 'flag', c, 1 + Math.sin(c.pop * Math.PI) * 0.3);
      if (boom) {
        for (const c of cells) {
          if (board.egg[c.i] && !c.flag && c !== boom) icon(g, 'egg', c, 1, Math.sin(clock * 24 + c.i) * 0.06);
        }
        // 被踩到的那一組放大，看得清楚有多痛
        const big = { x: clamp(boom.x, 96, W - 96), y: clamp(boom.y, 170, H - 96) };
        icon(g, 'ouch', big, (180 / (S * 0.88)) * (1 - shake * 0.4 + Math.sin(clock * 9) * 0.04), Math.sin(clock * 24) * 0.05);
      }
      const show = tip?.c || (aim && !over ? aim : null);
      if (show) {
        g.save();
        g.globalAlpha = tip ? 0.45 + 0.55 * Math.abs(Math.sin(tip.t * 5)) : 1;
        g.strokeStyle = tip ? tip.color : flagging ? '#E8533F' : '#fff';
        g.lineWidth = 6;
        g.beginPath();
        g.roundRect(show.x - S / 2 + 3, show.y - S / 2 + 3, S - 6, S - 6, 8);
        g.stroke();
        g.restore();
      }
      if (aim && !over && ctx.narrow && S < 60) loupe(g);
      plate(g, 24, 12, 150, 52, `蛋 ${total - flags()}`, { size: 28 });
      plate(g, 786, 12, 150, 52, `${Math.floor(time)} 秒`, { size: 28 });
      if (record !== undefined) text(g, `最快 ${record} 秒`, 694, 39, { size: 21 });
      plate(g, MODE.x, MODE.y, MODE.w / 2, MODE.h, '踩', { size: 28, fill: flagging ? '#DCE6E8' : '#FFCF33' });
      plate(g, MODE.x + MODE.w / 2, MODE.y, MODE.w / 2, MODE.h, '插旗', { size: 28, fill: flagging ? '#FFCF33' : '#DCE6E8' });
      floats.draw(g);
      g.restore();
    },
  };

  function icon(g, name, c, k = 1, a = 0) {
    const s = S * 0.88 * k;
    g.save();
    g.translate(c.x, c.y);
    g.rotate(a);
    g.imageSmoothingQuality = 'high'; // 圖比格子大很多，縮小要細一點
    g.drawImage(ctx.img(`eggs/${name}.webp`), -s / 2, -s / 2, s, s);
    g.restore();
  }
  // 手機格子小：按住時在手指上方放大，滑到對的格子再放開
  function loupe(g) {
    const R = 112;
    const k = 2.4;
    const above = aim.y > 330; // 上面放不下就放旁邊，才不會被手擋住
    const x = above ? clamp(aim.x, R + 8, W - R - 8) : aim.x + (aim.x > 480 ? -230 : 230);
    const y = above ? aim.y - 190 : Math.max(aim.y, R + 8);
    g.save();
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fillStyle = '#fff';
    g.fill();
    g.save();
    g.clip();
    g.translate(x, y);
    g.scale(k, k);
    g.translate(-aim.x, -aim.y);
    for (const c of cells) {
      if (Math.abs(c.x - aim.x) > S * 2 || Math.abs(c.y - aim.y) > S * 2) continue;
      cell(g, c);
      if (c.flag) icon(g, 'flag', c);
    }
    g.strokeStyle = flagging ? '#E8533F' : '#fff';
    g.lineWidth = 4;
    g.strokeRect(aim.x - S / 2 + 2, aim.y - S / 2 + 2, S - 4, S - 4);
    g.restore();
    g.strokeStyle = '#12343B';
    g.lineWidth = 7;
    g.stroke();
    g.restore();
  }

  function cell(g, c) {
    const x = c.x - S / 2;
    const y = c.y - S / 2;
    const odd = (c.i % cols + Math.floor(c.i / cols)) % 2;
    if (c.open) {
      g.fillStyle = odd ? '#EFD9B0' : '#F7E6C4';
      g.fillRect(x, y, S, S);
      const n = board.count[c.i];
      if (n) {
        g.font = font(S * 0.66);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = COLORS[n];
        g.fillText(n, c.x, c.y + S * 0.04);
      }
      return;
    }
    if (boom && board.egg[c.i]) {
      g.fillStyle = c === boom ? '#E8533F' : '#F7C9A8';
      g.fillRect(x, y, S, S);
      return;
    }
    g.fillStyle = odd ? '#74C553' : '#86D164';
    g.fillRect(x, y, S, S);
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fillRect(x + 2, y + 2, S - 4, 3);
    g.fillStyle = 'rgba(18,52,59,.18)';
    g.fillRect(x, y + S - 4, S, 4);
    if (boom && c.flag && !board.egg[c.i]) {
      g.strokeStyle = '#E8533F';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(c.x - S * 0.25, c.y - S * 0.25);
      g.lineTo(c.x + S * 0.25, c.y + S * 0.25);
      g.moveTo(c.x + S * 0.25, c.y - S * 0.25);
      g.lineTo(c.x - S * 0.25, c.y + S * 0.25);
      g.stroke();
    }
  }
  function paint(g, [x0, y0, x1, y1]) {
    g.drawImage(ctx.img(backdrop(ctx.level)), 0, 0, W, H);
    g.fillStyle = '#12343B';
    g.beginPath();
    g.roundRect(X0 - 7, Y0 - 7, cols * S + 14, rows * S + 14, 10);
    g.fill();
    for (const c of cells) if (c.x + S > x0 && c.x - S < x1 && c.y + S > y0 && c.y - S < y1) cell(g, c);
  }
}
