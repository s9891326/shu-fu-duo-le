import { COLORS, disc, INK } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, lerp, TAU } from '../js/core/util.js';

// 0–5 玩家的六個洞（由左到右）、6 玩家的倉庫、7–12 電腦的洞（由右到左）、13 電腦的倉庫
const spot = (i) => (i === 6 ? [862, 370] : i === 13 ? [98, 370] : i < 6 ? [222 + i * 103, 470] : [222 + (12 - i) * 103, 270]);
const seat = (i, k) => { const a = k * 2.4; const d = Math.sqrt(k) * (i % 7 === 6 ? 11 : 11.5); const [x, y] = spot(i); return [x + Math.cos(a) * d, y + Math.sin(a) * d * (i % 7 === 6 ? 2 : 1)]; };
function sow(b, m, me) { // 撒種子，回傳新盤面、最後一顆落在哪、經過的洞
  const n = [...b];
  let k = n[m];
  n[m] = 0;
  const path = [];
  let i = m;
  while (k) { i = (i + 1) % 14; if (i === (me > 0 ? 13 : 6)) continue; n[i]++; k--; path.push(i); }
  const store = me > 0 ? 6 : 13;
  let eat = 0;
  const own = me > 0 ? i < 6 : i > 6 && i < 13;
  if (own && n[i] === 1 && n[12 - i]) { eat = n[12 - i] + 1; n[store] += eat; n[i] = n[12 - i] = 0; }
  return { n, last: i, path, eat, again: i === store };
}
const side = (b, me) => (me > 0 ? b.slice(0, 6) : b.slice(7, 13)).reduce((x, y) => x + y, 0);
export const needs = () => ({});

export default function mancala(ctx) {
  const lv = ctx.level;
  const stones = [3, 4, 4, 5, 4, 3, 5, 4, 6, 4][lv];
  let show = null; // 撒種子的動畫
  let kept = null;
  const colors = Array.from({ length: 80 }, (_, i) => COLORS[(i * 5) % 7]);
  const R = {
    cap: 40000,
    start: () => ({ b: Array.from({ length: 14 }, (_, i) => (i % 7 === 6 ? 0 : stones)), turn: 1 }),
    moves: (s) => (s.turn > 0 ? [5, 4, 3, 2, 1, 0] : [12, 11, 10, 9, 8, 7]).filter((i) => s.b[i]),
    play(s, m) {
      const q = sow(s.b, m, s.turn);
      const b = q.n;
      if (!side(b, 1) || !side(b, -1)) { b[6] += side(b, 1); b[13] += side(b, -1); for (let i = 0; i < 14; i++) if (i % 7 !== 6) b[i] = 0; return { b, turn: -s.turn, end: true, was: s.b, q }; }
      return { b, turn: q.again ? s.turn : -s.turn, was: s.b, q };
    },
    winner: (s) => { if (s.end) return Math.sign(s.b[6] - s.b[13]); return s.b[6] > stones * 6 ? 1 : s.b[13] > stones * 6 ? -1 : undefined; },
    score: (s, me) => (s.b[6] - s.b[13] + (side(s.b, 1) - side(s.b, -1)) * 0.12) * me,
    after(s, m, who) {
      show = { from: s.was, m, path: s.q.path, start: null };
      kept = s;
      if (s.q.eat) { ctx.audio.coin(6); ctx.say(who > 0 ? `吃掉對面，拿到 ${s.q.eat} 顆！` : `電腦吃掉你 ${s.q.eat - 1} 顆。`); } else if (s.q.again && !s.end) { ctx.audio.good(); ctx.say(who > 0 ? '剛好落在倉庫，再撒一次！' : '電腦落在倉庫，再撒一次。'); } else ctx.say(s.turn > 0 ? '選下面一個洞，把石子往右一顆一顆撒。' : '電腦在想。');
    },
    progress: (s) => clamp(s.b[6] / (stones * 6 + 1)),
    ending: (s) => `${s.b[6]} 比 ${s.b[13]}，倉庫滿滿。`,
    tap(p, s) { for (let i = 0; i < 6; i++) { const [x, y] = spot(i); if (Math.hypot(p.x - x, p.y - y) < 54) return s.b[i] ? i : null; } return null; },
    taps: (m) => [spot(m)],
    advise: () => '撒這個洞。',
    draw(g, s, ui) {
      g.fillStyle = '#7FB8A4'; g.fillRect(0, 0, 960, 720);
      g.fillStyle = 'rgba(18,52,59,.2)'; g.beginPath(); g.roundRect(26, 168, 916, 428, 110); g.fill();
      g.fillStyle = '#C98B4E'; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.roundRect(22, 156, 916, 428, 110); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(122,74,34,.35)'; g.lineWidth = 4; for (const y of [200, 372, 540]) { g.beginPath(); g.moveTo(170, y); g.bezierCurveTo(400, y - 14, 560, y + 14, 790, y); g.stroke(); }
      const mine = s.turn > 0 && !ui.over;
      for (let i = 0; i < 14; i++) {
        const [x, y] = spot(i);
        const lit = ui.tip === i;
        g.fillStyle = '#8F5A2C'; g.strokeStyle = lit ? '#FFCF33' : INK; g.lineWidth = lit ? 9 : 5;
        g.beginPath(); if (i % 7 === 6) g.roundRect(x - 47, y - 145, 94, 290, 47); else g.arc(x, y, 47, 0, TAU); g.fill(); g.stroke();
        if (i < 6 && mine && s.b[i] && !lit) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 41, 0, TAU); g.stroke(); }
      }
      // 動畫：先畫撒之前的樣子，石子一顆一顆飛過去
      let b = s.b;
      const fly = [];
      if (show && kept === s) {
        show.start ??= ui.clock;
        const step = Math.min(0.09, 0.8 / show.path.length);
        const t = (ui.clock - show.start) / step;
        if (t > show.path.length + 2) show = null;
        else { b = [...show.from]; b[show.m] = 0; show.path.forEach((to, k) => { if (t >= k + 1) b[to]++; else fly.push([k, to, clamp(t - k)]); }); }
      }
      let c = 0;
      for (let i = 0; i < 14; i++) for (let k = 0; k < b[i]; k++) { const [x, y] = seat(i, k); disc(g, x, y, 11, colors[c++ % 80], { line: 2.5 }); }
      for (const [k, to, t] of fly) { const [x, y] = seat(show.m, k); const [x1, y1] = spot(to); disc(g, lerp(x, x1, t), lerp(y, y1, t) - Math.sin(t * Math.PI) * 50, 11, colors[c++ % 80], { line: 2.5 }); }
      for (let i = 0; i < 14; i++) { const [x, y] = spot(i); if (i % 7 === 6) text(g, `${b[i]}`, x, i === 6 ? 552 : 192, { size: 34 }); else text(g, `${b[i]}`, x, i < 6 ? 546 : 196, { size: 26 }); }
      plate(g, 780, 600, 150, 40, '你的倉庫', { size: 20, fill: '#FFCF33' }); plate(g, 30, 104, 150, 40, '電腦的倉庫', { size: 20 });
      text(g, '往右撒，經過自己的倉庫也放一顆 ▶', 480, 640, { size: 22 });
    },
  };
  return duel(ctx, R, { depth: [1, 1, 2, 2, 3, 3, 4, 5, 5, 6][lv], slip: [0.3, 0.12, 0.15, 0.08, 0.1, 0.06, 0.04, 0.03, 0.02, 0][lv], noise: 1.2 - lv * 0.1, strong: 8, words: '選下面一個洞，把石子一顆一顆往右撒。最後一顆落在自己倉庫可以再撒一次，落在自己的空洞能吃掉對面。', win: '倉庫裝滿了。', lose: '電腦的倉庫比較滿。' });
}
