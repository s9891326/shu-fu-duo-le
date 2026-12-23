import { Scene } from '../js/core/scene.js';
import { Floats, font } from '../js/core/hud.js';
import { clamp, makeCanvas, TAU, W, H } from '../js/core/util.js';

// kinds：用幾種牌；pull：消掉之後剩下的牌往哪邊靠
const LEVELS = [
  { cols: 8, rows: 6, kinds: 13 }, { cols: 10, rows: 5, kinds: 14, pull: 'down' }, { cols: 10, rows: 6, kinds: 17 }, { cols: 10, rows: 6, kinds: 18, pull: 'left' },
  { cols: 12, rows: 6, kinds: 22 }, { cols: 12, rows: 6, kinds: 24, pull: 'down' }, { cols: 12, rows: 6, kinds: 26, pull: 'left' },
  { cols: 12, rows: 7, kinds: 27 }, { cols: 12, rows: 7, kinds: 28, pull: 'down' }, { cols: 12, rows: 7, kinds: 28, pull: 'left' },
];
const DOTS = {
  1: [[0, 0]], 2: [[0, -1], [0, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  7: [[-1, -1.1], [0, -0.75], [1, -0.4], [-1, 0.3], [1, 0.3], [-1, 1.1], [1, 1.1]],
  8: [[-1, -1.2], [1, -1.2], [-1, -0.4], [1, -0.4], [-1, 0.4], [1, 0.4], [-1, 1.2], [1, 1.2]],
  9: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
};
const NUM = '一二三四五六七八九';
// 0–8 筒、9–17 條、18–26 萬、27–33 字
const HONOR = [['東', '#12343B'], ['南', '#12343B'], ['西', '#12343B'], ['北', '#12343B'], ['中', '#D8402C'], ['發', '#1F7A55'], ['', '#2E6FB7']];

export const needs = () => ({ assets: ['mahjong/bg.svg'] });

export default function mahjong(ctx) {
  const r = ctx.rand;
  const { cols, rows, kinds, pull } = LEVELS[ctx.level];
  const TW = Math.min(76, 860 / cols, (640 / rows) * 0.78);
  const TH = TW / 0.78;
  const X0 = (W - cols * TW) / 2;
  const Y0 = (H - rows * TH) / 2 + 4;
  const total = cols * rows;
  const pick = r.shuffle(Array.from({ length: 34 }, (_, i) => i)).slice(0, kinds);
  const deck = r.shuffle(Array.from({ length: total / 2 }, (_, i) => pick[i % kinds]).flatMap((k) => [k, k]));
  const tiles = deck.map((k, i) => ({ k, c: i % cols, r: Math.floor(i / cols), x: 0, y: 0, gone: 0, shake: 0, lift: 0 }));
  const at = (c, row) => [X0 + (c + 0.5) * TW, Y0 + (row + 0.5) * TH];
  for (const t of tiles) [t.x, t.y] = at(t.c, t.r);
  const faces = new Map();
  const floats = new Floats();
  let held = null;
  let link = null;
  let tip = null;
  let clock = 0;
  let chain = 0;
  let since = 9;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('mahjong/bg.svg'), 0, 0, W, H));
  const words = pull ? `找兩張一樣的，連線最多轉兩個彎。消掉之後牌會往${pull === 'down' ? '下掉' : '左靠'}。` : '找兩張一樣的，連線最多轉兩個彎，中間不能有牌擋住。';
  ctx.say(words);

  const live = () => tiles.filter((t) => !t.gone);
  function board() {
    const m = new Map();
    for (const t of live()) m.set(t.r * 50 + t.c, t);
    return m;
  }
  // 最多兩個彎的連線：從兩張牌各自往外走直線，再看中間能不能一條直線接起來。外圍可以繞一格
  function path(a, b, m = board()) {
    const free = (c, row) => c >= -1 && c <= cols && row >= -1 && row <= rows && (!m.has(row * 50 + c) || (c < 0 || c >= cols) || m.get(row * 50 + c) === a || m.get(row * 50 + c) === b);
    const clear = (c0, r0, c1, r1) => {
      const dc = Math.sign(c1 - c0);
      const dr = Math.sign(r1 - r0);
      if (dc && dr) return false;
      for (let c = c0, q = r0; ; c += dc, q += dr) {
        if (!free(c, q)) return false;
        if (c === c1 && q === r1) return true;
      }
    };
    let best = null;
    const take = (pts) => {
      const len = pts.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - pts[i][0]) + Math.abs(q[1] - pts[i][1]), 0);
      if (!best || len < best.len) best = { pts, len };
    };
    for (let c = -1; c <= cols; c++) {
      if (clear(a.c, a.r, c, a.r) && clear(c, a.r, c, b.r) && clear(c, b.r, b.c, b.r)) take([[a.c, a.r], [c, a.r], [c, b.r], [b.c, b.r]]);
    }
    for (let q = -1; q <= rows; q++) {
      if (clear(a.c, a.r, a.c, q) && clear(a.c, q, b.c, q) && clear(b.c, q, b.c, b.r)) take([[a.c, a.r], [a.c, q], [b.c, q], [b.c, b.r]]);
    }
    return best?.pts || null;
  }
  function next() {
    const m = board();
    const list = live();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) if (list[i].k === list[j].k && path(list[i], list[j], m)) return [list[i], list[j]];
    }
    return null;
  }
  // 沒有牌可以連了就重新洗，保證洗完一定有得連
  function ensure() {
    const list = live();
    if (!list.length || next()) return false;
    for (let n = 0; n < 200; n++) {
      const ks = r.shuffle(list.map((t) => t.k));
      list.forEach((t, i) => { t.k = ks[i]; });
      if (next()) return true;
    }
    // 真的排不出來（例如剩四張卡死），把兩張同樣的換到相鄰的位置
    const a = list[0];
    const b = list.find((t) => t !== a && Math.abs(t.c - a.c) + Math.abs(t.r - a.r) === 1) || list[1];
    const twin = list.find((t) => t !== a && t.k === a.k);
    [b.k, twin.k] = [twin.k, b.k];
    return true;
  }
  ensure();

  function settle() {
    if (pull === 'down') {
      for (let c = 0; c < cols; c++) live().filter((t) => t.c === c).sort((a, b) => b.r - a.r).forEach((t, i) => { t.r = rows - 1 - i; });
    } else if (pull === 'left') {
      for (let q = 0; q < rows; q++) live().filter((t) => t.r === q).sort((a, b) => a.c - b.c).forEach((t, i) => { t.c = i; });
    }
  }
  function choose(t) {
    tip = null;
    if (!held || held === t) { held = held === t ? null : t; ctx.audio.click(); return; }
    const a = held;
    const way = a.k === t.k && path(a, t);
    if (!way) {
      if (a.k === t.k) { ctx.say('是一對，但是路被擋住了。'); a.shake = t.shake = 1; held = null; ctx.audio.thud(); } else { held = t; ctx.audio.click(); }
      return;
    }
    held = null;
    link = { pts: way.map(([c, q]) => [clamp(at(c, q)[0], 18, W - 18), clamp(at(c, q)[1], 18, H - 18)]), t: 0.4 };
    a.gone = t.gone = 0.001;
    chain = since < 3 ? chain + 1 : 1;
    since = 0;
    if (chain >= 3) floats.add(`連續 ${chain} 對`, t.x, t.y - 30, '#FFCF33', 34);
    ctx.audio.coin(Math.min(12, chain));
    ctx.audio.chip();
    for (const q of [a, t]) ctx.fx.spray(q.x, q.y, 9, { color: ['#FFF3D1', '#1F7A55', '#fff'], speed: 230, kind: 'chip', r: 7 });
    settle();
    const left = live().length;
    ctx.setProgress(1 - left / total);
    if (!left) { setTimeout(() => ctx.finish('一張都不剩，收桌。'), 400); return; }
    if (ensure()) { ctx.say('沒有牌可以連了，幫你重新洗過。'); ctx.audio.whoosh(); } else ctx.say(words);
  }

  return {
    get state() { return { next, left: live().length }; },
    css: 'pointer',
    hint() { const p = next(); if (p) tip = { p, t: 2.4 }; held = null; },
    down(p) {
      const t = live().find((q) => Math.abs(q.x - p.x) < TW / 2 && Math.abs(q.y - p.y) < TH / 2);
      if (t) choose(t);
    },
    update(dt) {
      clock += dt;
      since += dt;
      floats.update(dt);
      if (link) { link.t -= dt; if (link.t <= 0) link = null; }
      if (tip) { tip.t -= dt; if (tip.t <= 0) tip = null; }
      for (const t of tiles) {
        if (t.gone) { t.gone = Math.min(1, t.gone + dt * 3.2); continue; }
        const [x, y] = at(t.c, t.r);
        const k = Math.min(1, dt * 13);
        t.x += (x - t.x) * k;
        t.y += (y - t.y) * k;
        t.shake = Math.max(0, t.shake - dt * 3);
        t.lift += ((held === t ? 1 : 0) - t.lift) * Math.min(1, dt * 18);
      }
    },
    draw(g) {
      scene.draw(g);
      const list = tiles.filter((t) => t.gone < 1).sort((a, b) => a.lift - b.lift || a.y - b.y);
      for (const t of list) {
        const hot = tip?.p.includes(t) ? Math.abs(Math.sin(tip.t * 5)) : 0;
        g.save();
        g.translate(t.x + Math.sin(clock * 60) * t.shake * 5, t.y - t.lift * 9);
        if (t.gone) { g.globalAlpha = 1 - t.gone; g.scale(1 + t.gone * 0.3, 1 + t.gone * 0.3); }
        g.drawImage(face(t.k), -TW / 2 - 3, -TH / 2 - 3, TW + 6, TH + 6);
        if (t.lift > 0.1 || hot) {
          g.globalAlpha = hot || t.lift;
          g.strokeStyle = hot ? '#F2789F' : '#FFCF33';
          g.lineWidth = 7;
          g.beginPath();
          g.roundRect(-TW / 2 + 2, -TH / 2 + 2, TW - 4, TH - 4, 9);
          g.stroke();
        }
        g.restore();
      }
      if (link) {
        g.save();
        g.globalAlpha = clamp(link.t * 5);
        g.lineCap = g.lineJoin = 'round';
        for (const [c, w] of [['#12343B', 15], ['#FFCF33', 8]]) {
          g.strokeStyle = c;
          g.lineWidth = w;
          g.beginPath();
          link.pts.forEach(([x, y]) => g.lineTo(x, y));
          g.stroke();
        }
        g.restore();
      }
      floats.draw(g);
    },
  };

  // 牌面全部用程式畫，畫一次就存起來
  function face(k) {
    if (faces.has(k)) return faces.get(k);
    const S = 2;
    const c = makeCanvas((TW + 6) * S, (TH + 6) * S);
    const g = c.getContext('2d');
    g.scale(S, S);
    g.translate(3 + TW / 2, 3 + TH / 2);
    const w = TW - 5;
    const h = TH - 5;
    g.strokeStyle = '#12343B';
    g.lineWidth = 3;
    g.fillStyle = '#1F7A55';
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 9);
    g.fill();
    g.stroke();
    g.fillStyle = '#FFFBEF';
    g.beginPath();
    g.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 9, 8);
    g.fill();
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 9);
    g.stroke();
    g.translate(0, -4);
    const u = w / 60;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const n = (k % 9) + 1;
    const colors = ['#2E6FB7', '#D8402C', '#1F7A55'];
    if (k < 9) {
      const rad = [21, 12.5, 10, 11, 9, 9.5, 8, 7.5, 8.5][n - 1] * u;
      DOTS[n].forEach(([x, y], i) => {
        const color = n === 1 ? '#D8402C' : colors[i % 3];
        for (const [f, s] of [[color, 1], ['#FFFBEF', 0.62], [color, 0.32]]) {
          g.fillStyle = f;
          g.beginPath();
          g.arc(x * (n === 9 || n === 3 || n === 7 ? 17 : 13) * u, y * 21 * u, rad * s, 0, TAU);
          g.fill();
        }
      });
    } else if (k < 18) {
      const tall = (n < 4 ? 22 : 17) * u;
      const lay = { 1: [[0, 0]], 2: [[0, -0.6], [0, 0.6]], 3: [[0, -0.6], [-1, 0.6], [1, 0.6]], 4: [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6]], 5: [[-1.3, -0.6], [1.3, -0.6], [0, 0], [-1.3, 0.6], [1.3, 0.6]], 6: [[-1, -0.6], [0, -0.6], [1, -0.6], [-1, 0.6], [0, 0.6], [1, 0.6]], 7: [[0, -1.1], [-1, 0], [0, 0], [1, 0], [-1, 1.1], [0, 1.1], [1, 1.1]], 8: [[-1, -1.1], [0, -1.1], [1, -1.1], [-0.5, 0], [0.5, 0], [-1, 1.1], [0, 1.1], [1, 1.1]], 9: [[-1, -1.1], [0, -1.1], [1, -1.1], [-1, 0], [0, 0], [1, 0], [-1, 1.1], [0, 1.1], [1, 1.1]] }[n];
      const small = n > 6 ? 0.92 : 1;
      lay.forEach(([x, y], i) => {
        const cx = x * 14 * u;
        const cy = y * (n > 6 ? 18.5 : 20) * u;
        g.fillStyle = n === 1 || (n > 4 && i === Math.floor(lay.length / 2)) ? '#D8402C' : i % 2 && n > 6 ? '#2E6FB7' : '#1F7A55';
        const t = n === 1 ? 46 * u : tall * small;
        g.beginPath();
        g.roundRect(cx - 3.6 * u, cy - t / 2, 7.2 * u, t, 3 * u);
        g.fill();
        g.fillStyle = '#FFFBEF';
        g.fillRect(cx - 5 * u, cy - 1 * u, 10 * u, 2 * u);
        if (n === 1) for (const d of [-12, 12]) g.fillRect(cx - 5 * u, cy + d * u - u, 10 * u, 2 * u);
      });
    } else if (k < 27) {
      g.fillStyle = '#12343B';
      g.font = font(27 * u);
      g.fillText(NUM[n - 1], 0, -15 * u);
      g.fillStyle = '#D8402C';
      g.font = font(29 * u);
      g.fillText('萬', 0, 15 * u);
    } else {
      const [word, color] = HONOR[k - 27];
      g.fillStyle = g.strokeStyle = color;
      if (word) { g.font = font(42 * u); g.fillText(word, 0, 2); } else { g.lineWidth = 4 * u; g.strokeRect(-17 * u, -24 * u, 34 * u, 48 * u); g.lineWidth = 1.6 * u; g.strokeRect(-12 * u, -19 * u, 24 * u, 38 * u); }
    }
    faces.set(k, c);
    return c;
  }
}
