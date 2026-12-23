import { backdrop, Grid, pic, tile } from '../js/core/kit.js';
import { Floats, plate } from '../js/core/hud.js';

// [幾種水果, 每種要收幾顆, 收幾種, 幾步]
const LEVELS = [[5, 16, 2, 20], [5, 14, 3, 21], [6, 14, 2, 21], [6, 14, 3, 25], [6, 16, 3, 27], [6, 15, 4, 29], [6, 18, 4, 33], [6, 20, 4, 35], [6, 22, 4, 37], [6, 24, 4, 39]];
const N = 8;
const KIND = [3, 5, 1, 7, 8, 9]; // 顏色差很多的六種水果
const SWAPS = [[1, 0], [0, 1]];
export const needs = () => ({ assets: KIND.map((k) => `merge/m-${k}.svg`) });

export default function match3(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  let [kinds, each, how, steps] = free ? [6, 8, 3, 15] : LEVELS[ctx.level];
  let round = 0;
  let sum = 0;
  const grid = new Grid(N, N, [250, 20, 680, 680], 85);
  const b = Array(N * N);
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? null : b[x + y * N]);
  const make = (x, y) => ({ k: r.int(0, kinds - 1), x, y, vx: x, vy: y, gone: 0 });
  // 找出三個以上連在一起的
  function lines() {
    const hit = new Set();
    const runs = [];
    for (const [dx, dy] of SWAPS) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = at(x, y);
      if (!c || at(x - dx, y - dy)?.k === c.k) continue;
      let n = 1;
      while (at(x + dx * n, y + dy * n)?.k === c.k) n++;
      if (n > 2) { runs.push(n); for (let i = 0; i < n; i++) hit.add(x + dx * i + (y + dy * i) * N); }
    }
    return { hit, runs };
  }
  const swap = (i, j) => { [b[i], b[j]] = [b[j], b[i]]; };
  const place = () => b.forEach((c, i) => { if (c) { c.x = i % N; c.y = Math.floor(i / N); } });
  const options = () => {
    const out = [];
    for (let i = 0; i < N * N; i++) for (const [dx, dy] of SWAPS) {
      const [x, y] = [i % N + dx, Math.floor(i / N) + dy];
      if (x >= N || y >= N) continue;
      swap(i, x + y * N);
      const { hit } = lines();
      if (hit.size) out.push([i, x + y * N, [...hit].reduce((s, q) => s + (left[b[q].k] > 0 ? 5 : 1), 0) + Math.floor(i / N) * 0.1]);
      swap(i, x + y * N);
    }
    return out.sort((p, q) => q[2] - p[2]);
  };
  const left = Array(kinds).fill(0);
  let want = [];
  const order = () => { r.shuffle([...left.keys()]).slice(0, how).forEach((k) => { left[k] = each; }); want = left.map((v, k) => (v ? k : -1)).filter((k) => k >= 0); };
  order();
  const fill = () => { do { for (let i = 0; i < N * N; i++) b[i] = make(i % N, Math.floor(i / N)); } while (lines().hit.size || !options().length); };
  fill();
  const floats = new Floats();
  let moves = steps;
  let sel = -1;
  let busy = 0;
  let chain = 0;
  let back = null;
  let over = false;
  let tip = null;
  let t = 0;
  ctx.say('交換相鄰的兩顆，三顆以上連成一線就收走。把左邊的份量收齊。' + (free ? '收齊一張單就補步數，換下一張。' : ''));
  function clear() {
    const { hit, runs } = lines();
    if (!hit.size) return false;
    chain++;
    ctx.audio.pop();
    ctx.audio.coin(chain * 2);
    if (free) { sum += hit.size * chain; ctx.score(sum); }
    for (const i of hit) {
      const c = b[i];
      left[c.k] = Math.max(0, left[c.k] - 1);
      ctx.fx.spray(...grid.mid(c.x, c.y), 4, { color: ['#fff', '#FFCF33'], speed: 170 });
      b[i] = null;
    }
    const [cx, cy] = grid.mid([...hit][0] % N, Math.floor([...hit][0] / N));
    if (chain > 1) floats.add(`連鎖 ${chain}`, cx, cy, '#FFCF33', 30 + chain * 6);
    if (chain >= 4) ctx.event('cascade');
    if (Math.max(...runs) > 3) { moves++; floats.add('多一步！', cx, cy + 40, '#fff', 34); }
    for (let x = 0; x < N; x++) {
      let to = N - 1;
      for (let y = N - 1; y >= 0; y--) { const c = b[x + y * N]; if (!c) continue; b[x + y * N] = null; b[x + to * N] = c; to--; }
      for (let up = 1; to >= 0; to--, up++) { const c = make(x, to); c.vy = -up; b[x + to * N] = c; }
    }
    place();
    busy = 0.42;
    ctx.setProgress(1 - left.reduce((s, v) => s + v, 0) / (each * how));
    return true;
  }
  function trade(i, j) {
    if (busy > 0 || over) return;
    tip = null;
    swap(i, j);
    place();
    sel = -1;
    chain = 0;
    ctx.audio.chip();
    busy = 0.18;
    if (lines().hit.size) moves--; else back = [i, j];
  }
  const next = (i, j) => Math.abs(i % N - j % N) + Math.abs(Math.floor(i / N) - Math.floor(j / N)) === 1;
  return {
    css: 'pointer',
    down(p) {
      const q = grid.at(p);
      if (!q || busy > 0 || over) return;
      const i = grid.i(...q);
      if (sel >= 0 && next(sel, i)) trade(sel, i); else { sel = i; ctx.audio.click(); }
    },
    move(p) { const q = p.down && sel >= 0 && grid.at(p); if (q && next(sel, grid.i(...q))) trade(sel, grid.i(...q)); },
    hint() { if (over || busy > 0) return; tip = options()[0]; ctx.say('這兩顆換一下。'); },
    bot() { if (busy > 0) return null; const o = options()[0]; return o && { drag: [o[0], o[1]].map((i) => grid.mid(i % N, Math.floor(i / N))) }; },
    update(dt) {
      t += dt;
      floats.update(dt);
      for (const c of b) if (c) { c.vx += (c.x - c.vx) * Math.min(1, dt * 16); c.vy += (c.y - c.vy) * Math.min(1, dt * 13); }
      if (busy <= 0) return;
      busy -= dt;
      if (busy > 0) return;
      if (back) { swap(...back); place(); back = null; busy = 0.12; ctx.audio.thud(); return; }
      if (clear() || over) return;
      if (left.every((v) => !v) && free) {
        round++;
        each = 8 + round * 2;
        const more = Math.max(7, 12 - Math.floor(round / 2));
        moves += more;
        order();
        ctx.audio.step();
        floats.add(`第 ${round + 1} 張單，多 ${more} 步`, 590, 340, '#FFCF33', 46);
        if (!options().length) fill();
        return;
      }
      if (left.every((v) => !v)) { over = true; if (moves >= 8) ctx.event('spare'); ctx.finish(`水果收齊了，還剩 ${moves} 步。`); } else if (moves <= 0) { over = true; ctx.fail(free ? `步數用完了，做到第 ${round + 1} 張單。` : `步數用完了，還差 ${left.reduce((s, v) => s + v, 0)} 顆。`); } else if (!options().length) { fill(); ctx.say('沒得換了，重新洗牌。'); }
    },
    draw(g) {
      backdrop(g, '#8ED1C6');
      tile(g, 26, 40, 200, 90 + want.length * 86, '#FFF3D1', { shine: false });
      plate(g, 46, 56, 160, 50, `${moves} 步`, { fill: moves < 5 ? '#F2789F' : '#FFCF33' });
      want.forEach((k, i) => { const y = 160 + i * 84; pic(g, ctx.img(`merge/m-${KIND[k]}.svg`), 78, y, 64); plate(g, 122, y - 24, 84, 48, left[k] ? String(left[k]) : '好了', { size: 25, fill: left[k] ? '#fff' : '#BFE3A8' }); });
      if (free) plate(g, 46, 620, 160, 50, `${sum} 分`, { size: 25 });
      grid.frame(g, '#2C6E6A', 8);
      for (let i = 0; i < N * N; i++) { const [x, y] = grid.mid(i % N, Math.floor(i / N)); g.fillStyle = (i % N + Math.floor(i / N)) % 2 ? '#3C827D' : '#357772'; g.fillRect(x - grid.s / 2, y - grid.s / 2, grid.s, grid.s); }
      g.save();
      g.beginPath();
      g.rect(grid.x, grid.y, grid.s * N, grid.s * N);
      g.clip();
      b.forEach((c, i) => { if (!c) return; const on = i === sel || (tip && (i === tip[0] || i === tip[1])); pic(g, ctx.img(`merge/m-${KIND[c.k]}.svg`), ...grid.mid(c.vx, c.vy), grid.s * (on ? 0.94 + Math.sin(t * 9) * 0.05 : 0.86)); });
      g.restore();
      floats.draw(g);
    },
  };
}
