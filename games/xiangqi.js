import { disc, INK } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { text } from '../js/core/hud.js';
import { clamp, lerp, TAU } from '../js/core/util.js';

// 棋盤 90 格，i = 列 × 9 + 行。1 帥 2 仕 3 相 4 俥 5 傌 6 炮 7 兵；正的是玩家（紅、在下面），負的是電腦
const [X0, Y0, S] = [216, 82, 66];
const NAME = [null, ['帥', '將'], ['仕', '士'], ['相', '象'], ['俥', '車'], ['傌', '馬'], ['炮', '包'], ['兵', '卒']];
const WORTH = [0, 10000, 20, 22, 95, 42, 47, 10];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
// 位置加分（紅方看）
const PLACE = WORTH.map((_, t) => Array.from({ length: 90 }, (__, i) => {
  const [c, q] = [i % 9, Math.floor(i / 9)];
  const mid = 4 - Math.abs(c - 4);
  if (t === 7) return q < 5 ? 9 + mid * 1.5 + (q ? 4 - q * 0.6 : -6) : c === 4 ? 2 : 0;
  if (t === 4) return mid * 0.8 + (q < 9 ? 3 : 0) + (q < 5 ? 2 : 0);
  if (t === 5) return mid * 1.3 + (q > 1 && q < 7 ? 5 : 0) - (q === 9 ? 3 : 0);
  if (t === 6) return mid * 1.2 + (q === 7 || q === 0 ? 2 : 0);
  if (t === 1) return q === 9 ? 3 : 0;
  return c === 4 ? 1.5 : 0;
}));
const val = (p, i) => (p > 0 ? WORTH[p] + PLACE[p][i] : -(WORTH[-p] + PLACE[-p][89 - i]));
function gen(b, me, out, eat = false) {
  const put = (i, c, q) => { if (c < 0 || q < 0 || c > 8 || q > 9) return false; const j = q * 9 + c; const o = b[j] * me; if (o < 0 || (o === 0 && !eat)) out.push(i * 90 + j); return o === 0; };
  for (let i = 0; i < 90; i++) {
    const t = b[i] * me;
    if (t <= 0) continue;
    const [c, q] = [i % 9, Math.floor(i / 9)];
    const home = me > 0 ? q > 4 : q < 5;
    const castle = (x, y) => x > 2 && x < 6 && (me > 0 ? y > 6 : y < 3);
    if (t === 1) {
      for (const [x, y] of ORTH) if (castle(c + x, q + y)) put(i, c + x, q + y);
      for (let y = q - me; y >= 0 && y < 10; y -= me) { const o = b[y * 9 + c]; if (!o) continue; if (o === -me) out.push(i * 90 + y * 9 + c); break; } // 王見王
    } else if (t === 2) { for (const [x, y] of DIAG) if (castle(c + x, q + y)) put(i, c + x, q + y); } else if (t === 3) { for (const [x, y] of DIAG) { const y2 = q + y * 2; if ((me > 0 ? y2 > 4 : y2 < 5) && c + x >= 0 && c + x < 9 && q + y >= 0 && q + y < 10 && !b[(q + y) * 9 + c + x]) put(i, c + x * 2, y2); } } else if (t === 4) { for (const [x, y] of ORTH) for (let k = 1; put(i, c + x * k, q + y * k); k++); } else if (t === 5) {
      for (const [x, y] of ORTH) { const [lx, ly] = [c + x, q + y]; if (lx < 0 || ly < 0 || lx > 8 || ly > 9 || b[ly * 9 + lx]) continue; for (const k of [1, -1]) put(i, c + x * 2 + (x ? 0 : k), q + y * 2 + (y ? 0 : k)); }
    } else if (t === 6) {
      for (const [x, y] of ORTH) {
        let jump = false;
        for (let k = 1; ; k++) {
          const [a, d] = [c + x * k, q + y * k];
          if (a < 0 || d < 0 || a > 8 || d > 9) break;
          const o = b[d * 9 + a];
          if (!jump) { if (o) jump = true; else if (!eat) out.push(i * 90 + d * 9 + a); } else if (o) { if (o * me < 0) out.push(i * 90 + d * 9 + a); break; }
        }
      }
    } else { put(i, c, q - me); if (!home) { put(i, c + 1, q); put(i, c - 1, q); } }
  }
  return out;
}
const check = (b, me) => gen(b, -me, [], true).some((m) => b[m % 90] === me); // me 的將帥正在被吃
const after = (b, m) => { const n = b.slice(); n[m % 90] = n[Math.floor(m / 90)]; n[Math.floor(m / 90)] = 0; return n; };
const legal = (s) => gen(s.b, s.turn, []).filter((m) => !check(after(s.b, m), s.turn));

let nodes = 0;
function order(b, list) { return list.map((m) => [b[m % 90] ? WORTH[Math.abs(b[m % 90])] * 10 - WORTH[Math.abs(b[Math.floor(m / 90)])] : -1e4, m]).sort((a, c) => c[0] - a[0]); }
function dig(b, me, depth, lo, hi, now) { // now 是目前盤面對 me 的分數
  nodes++;
  if (depth <= 0) { if (now >= hi || depth < -3) return now; lo = Math.max(lo, now); }
  let best = depth <= 0 ? now : -Infinity;
  for (const [, m] of order(b, gen(b, me, [], depth <= 0))) {
    const [i, j] = [Math.floor(m / 90), m % 90];
    const [p, o] = [b[i], b[j]];
    if (o === -me) return 9000 + depth;
    const gain = (val(p, j) - val(p, i) - (o ? val(o, j) : 0)) * me;
    b[j] = p; b[i] = 0;
    const v = -dig(b, -me, nodes > 90000 ? Math.min(0, depth - 1) : depth - 1, -hi, -lo, -(now + gain));
    b[i] = p; b[j] = o;
    if (v > best) best = v;
    if (v > lo) lo = v;
    if (lo >= hi) break;
  }
  return best;
}
const total = (b) => b.reduce((a, p, i) => a + (p ? val(p, i) : 0), 0);
const key = (b, turn) => `${b.join('')}${turn}`;
function choose(s, depth, r, noise) {
  nodes = 0;
  let best = [-Infinity, null];
  const now = total(s.b) * s.turn;
  for (const [, m] of order(s.b, r.shuffle(legal(s)))) {
    const n = after(s.b, m);
    const seen = s.seen[key(n, -s.turn)] || 0;
    const v = -dig(n, -s.turn, depth - 1, -Infinity, -(best[0] - noise), -(total(n) * s.turn)) + r() * noise - seen * 35 * (now > -30 ? 1 : -1);
    if (v > best[0]) best = [v, m];
  }
  return best[1];
}
// 每一關電腦少哪些子（格子編號）
const LESS = [[0, 1, 19], [0, 1], [0], [1, 19], [1, 7], [19], [1], [2, 3], [], []];
export const needs = () => ({});

export default function xiangqi(ctx) {
  const lv = ctx.level;
  let checked = false;
  const R = {
    start() {
      const b = new Int8Array(90);
      [4, 5, 3, 2, 1, 2, 3, 5, 4].forEach((t, c) => { b[c] = -t; b[81 + c] = t; });
      for (const c of [1, 7]) { b[18 + c] = -6; b[63 + c] = 6; }
      for (let c = 0; c < 9; c += 2) { b[27 + c] = -7; b[54 + c] = 7; }
      for (const i of LESS[lv]) b[i] = 0;
      return { b, turn: 1, quiet: 0, seen: {} };
    },
    moves: legal,
    play(s, m) { const b = after(s.b, m); const k = key(b, -s.turn); return { b, turn: -s.turn, quiet: s.b[m % 90] ? 0 : s.quiet + 1, seen: { ...s.seen, [k]: (s.seen[k] || 0) + 1 } }; },
    winner(s) { if (!legal(s).length) return -s.turn; return s.quiet >= 100 ? 0 : undefined; },
    choose,
    after(s, m, who) { checked = check(s.b, s.turn); if (checked) { ctx.say(who > 0 ? '將軍！' : '小心，你被將軍了！'); ctx.audio.good(); } else ctx.say(who > 0 ? '電腦在想。' : '換你下，點一顆紅棋。'); },
    progress: (s) => clamp(1 - s.b.reduce((a, p) => a + (p < -1 ? WORTH[-p] : 0), 0) / 400),
    tap(p, s, ui) {
      const [c, q] = [Math.round((p.x - X0) / S), Math.round((p.y - Y0) / S)];
      if (c < 0 || q < 0 || c > 8 || q > 9) { ui.sel = null; return null; }
      const i = q * 9 + c;
      if (s.b[i] > 0) { ui.sel = ui.sel === i ? null : i; ctx.audio.click(); return null; }
      if (ui.sel === null) return null;
      const m = ui.sel * 90 + i;
      if (legal(s).includes(m)) return m;
      if (gen(s.b, 1, []).includes(m)) ctx.say('這樣帥會被吃掉，不能走。');
      ui.sel = null; ctx.audio.thud();
      return null;
    },
    taps: (m) => [Math.floor(m / 90), m % 90].map((i) => [X0 + (i % 9) * S, Y0 + Math.floor(i / 9) * S]),
    advise: () => '走亮起來的這一步。',
    draw(g, s, ui) {
      g.fillStyle = '#B9793F'; g.fillRect(0, 0, 960, 720);
      g.fillStyle = '#F0CD94'; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.roundRect(X0 - 46, Y0 - 40, S * 8 + 92, S * 9 + 80, 16); g.fill(); g.stroke();
      g.strokeStyle = '#7A4A22'; g.lineWidth = 3; g.beginPath();
      for (let q = 0; q < 10; q++) { g.moveTo(X0, Y0 + q * S); g.lineTo(X0 + 8 * S, Y0 + q * S); }
      for (let c = 0; c < 9; c++) { if (c === 0 || c === 8) { g.moveTo(X0 + c * S, Y0); g.lineTo(X0 + c * S, Y0 + 9 * S); continue; } g.moveTo(X0 + c * S, Y0); g.lineTo(X0 + c * S, Y0 + 4 * S); g.moveTo(X0 + c * S, Y0 + 5 * S); g.lineTo(X0 + c * S, Y0 + 9 * S); }
      for (const q of [0, 7]) { g.moveTo(X0 + 3 * S, Y0 + q * S); g.lineTo(X0 + 5 * S, Y0 + (q + 2) * S); g.moveTo(X0 + 5 * S, Y0 + q * S); g.lineTo(X0 + 3 * S, Y0 + (q + 2) * S); }
      g.stroke();
      text(g, '楚 河', X0 + 2 * S, Y0 + 4.5 * S, { size: 34, fill: '#A8713C', line: 0 }); text(g, '漢 界', X0 + 6 * S, Y0 + 4.5 * S, { size: 34, fill: '#A8713C', line: 0 });
      const at = (i) => [X0 + (i % 9) * S, Y0 + Math.floor(i / 9) * S];
      const mark = (i, c) => { const [x, y] = at(i); g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 34, 0, TAU); g.stroke(); };
      const m = ui.last;
      for (let i = 0; i < 90; i++) {
        const p = s.b[i];
        if (!p) continue;
        let [x, y] = at(i);
        if (m !== null && m % 90 === i && ui.t < 1) { const [a, d] = at(Math.floor(m / 90)); x = lerp(a, x, ui.t); y = lerp(d, y, ui.t); }
        g.fillStyle = 'rgba(18,52,59,.25)'; g.beginPath(); g.arc(x + 2, y + 5, 29, 0, TAU); g.fill();
        disc(g, x, y, 29, '#FFF0CF', { line: 4, shine: false });
        const c = p > 0 ? '#C93322' : INK;
        g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 23, 0, TAU); g.stroke();
        text(g, NAME[Math.abs(p)][p > 0 ? 0 : 1], x, y + 1, { size: 31, fill: c, line: 0 });
      }
      if (m !== null) { mark(Math.floor(m / 90), 'rgba(255,255,255,.7)'); mark(m % 90, '#fff'); }
      if (checked) mark(s.b.indexOf(s.turn), '#E8533F');
      if (ui.tip !== null) for (const i of [Math.floor(ui.tip / 90), ui.tip % 90]) mark(i, '#2FA8D8');
      if (ui.sel !== null) { mark(ui.sel, '#FFCF33'); for (const q of legal(s)) if (Math.floor(q / 90) === ui.sel) { const [x, y] = at(q % 90); g.fillStyle = s.b[q % 90] ? 'rgba(232,83,63,.45)' : 'rgba(47,168,90,.75)'; g.beginPath(); g.arc(x, y, s.b[q % 90] ? 33 : 11, 0, TAU); g.fill(); } }
    },
  };
  return duel(ctx, R, { depth: [1, 1, 1, 1, 2, 2, 2, 2, 2, 3][lv], slip: [0.2, 0.15, 0.08, 0.05, 0.12, 0.08, 0.05, 0.02, 0.08, 0.06][lv], noise: [14, 12, 10, 8, 8, 7, 6, 5, 6, 4][lv], strong: 4, words: `點紅棋，再點要去的地方。把電腦的將逼到沒路走就贏。${['電腦讓你車馬包。', '電腦讓你車馬。', '電腦讓你一台車。', '電腦讓你馬和包。', '電腦讓你兩匹馬。', '電腦讓你一門包。', '電腦讓你一匹馬。', '電腦少一士一象。', '', ''][lv]}`, win: '將死！這盤下得漂亮。', lose: '帥沒地方跑了，再來一盤。' });
}
