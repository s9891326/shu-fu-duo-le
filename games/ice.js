import { ARROWS, backdrop, codeOf, Grid, pic, route, SIDES, swiper } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, rampInt } from '../js/core/util.js';

export const needs = () => ({ assets: ['ice/penguin.svg', 'ice/rock.svg', 'ice/fish.svg'] });

export default function ice(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const n = rampInt(lv, 7, 11);
  const want = rampInt(lv, 6, 20);
  const many = rampInt(lv, 1, 4);
  // 狀態：[x, y, 吃到的魚]；滑到撞到東西才停，路過就吃
  function slide(q, [x, y, m], [dx, dy]) {
    const eat = [];
    for (;;) {
      const [a, b] = [x + dx, y + dy];
      if (a < 0 || b < 0 || a >= n || b >= n || q.rock.has(`${a},${b}`)) return { to: [x, y, m], eat };
      x = a; y = b;
      const f = q.fish.findIndex((c) => c[0] === x && c[1] === y);
      if (f >= 0 && !(m & (1 << f))) { m |= 1 << f; eat.push(f); }
    }
  }
  const solve = (q, from) => route(from, (s) => s[2] === (1 << many) - 1, (s) => SIDES.map((d) => slide(q, s, d).to));
  let best = null;
  const end = Date.now() + 500;
  for (let k = 0; k < 4000 && (Date.now() < end || !best); k++) {
    const spots = r.shuffle(Array.from({ length: n * n }, (_, i) => [i % n, Math.floor(i / n)]));
    const rocks = Math.round(n * n * r.range(0.1, 0.2));
    const q = { rock: new Set(spots.slice(0, rocks).map((c) => c.join())), start: [...spots[rocks], 0], fish: spots.slice(rocks + 1, rocks + 1 + many) };
    const way = solve(q, q.start);
    if (!way) continue;
    const d = Math.abs(way.length - 1 - want);
    if (!best || d < best.d) best = { d, q, steps: way.length - 1 };
    if (!d) break;
  }
  const { q, steps } = best;
  const grid = new Grid(n, n, [130, 20, 700, 680], 100);
  let at = q.start;
  const past = [];
  let go = null;
  let moves = 0;
  let tip = null;
  let look = 1;
  let clock = 0;
  let over = false;
  ctx.say(`滑動讓企鵝溜出去，撞到東西才會停。把魚全部吃掉。最少 ${steps} 步。`);
  function move(d) {
    if (go || over) return;
    const { to } = slide(q, at, d);
    tip = null;
    if (to[0] === at[0] && to[1] === at[1]) { ctx.audio.thud(); return; }
    if (d[0]) look = d[0];
    past.push(at); moves++;
    go = { from: at, to, d, t: 0, len: Math.abs(to[0] - at[0]) + Math.abs(to[1] - at[1]) };
    ctx.audio.whoosh();
  }
  const sw = swiper(move);
  const next = () => { const w = solve(q, at); return w && w.length > 1 ? [Math.sign(w[1][0] - at[0]), Math.sign(w[1][1] - at[1])] : null; };
  let ate = 0; // 畫面上已經吃到的
  return {
    css: 'grab',
    keys: Object.keys(ARROWS),
    key: (c) => move(ARROWS[c]),
    ...sw,
    undo() { if (go || over || !past.length) return; at = past.pop(); ate = at[2]; ctx.audio.chip(); ctx.event('undo'); },
    hint() { if (go || over) return; tip = next(); ctx.say(tip ? '往箭頭的方向滑。' : '這裡出不去了，反悔幾步。'); },
    bot() { if (go || over) return null; const d = next(); return d ? { key: codeOf(d) } : null; },
    update(dt) {
      clock += dt;
      if (!go) return;
      go.t += dt * 15;
      const k = Math.min(go.len, Math.floor(go.t));
      q.fish.forEach((f, i) => { if (!(ate & (1 << i)) && (go.to[2] & (1 << i))) for (let s = 1; s <= k; s++) if (go.from[0] + go.d[0] * s === f[0] && go.from[1] + go.d[1] * s === f[1]) { ate |= 1 << i; ctx.audio.coin(i * 2); ctx.fx.sparkle(...grid.mid(...f), 6, 30); } });
      if (go.t < go.len) return;
      at = go.to; ate = at[2]; go = null;
      ctx.audio.thud();
      const got = q.fish.filter((_, i) => ate & (1 << i)).length;
      ctx.setProgress(got / many);
      if (got === many) { over = true; ctx.finish(moves <= steps ? `${moves} 步，一步都沒浪費。` : `吃飽了，一共 ${moves} 步。`); }
    },
    draw(g) {
      backdrop(g, '#8FD3EE', 'rgba(255,255,255,.3)');
      grid.frame(g, '#5FA9CC', 14);
      const s = grid.s;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#E3F6FD' : '#F3FBFE'; g.fillRect(grid.x + x * s, grid.y + y * s, s + 0.5, s + 0.5); }
      if (go) { const [a, b] = [grid.mid(...go.from), grid.mid(go.from[0] + go.d[0] * Math.min(go.t, go.len), go.from[1] + go.d[1] * Math.min(go.t, go.len))]; g.strokeStyle = 'rgba(92,195,232,.45)'; g.lineWidth = s * 0.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
      for (const c of q.rock) pic(g, ctx.img('ice/rock.svg'), ...grid.mid(...c.split(',').map(Number)), s * 0.96);
      q.fish.forEach((f, i) => { if (ate & (1 << i)) return; const [x, y] = grid.mid(...f); pic(g, ctx.img('ice/fish.svg'), x, y + Math.sin(clock * 3 + i) * 3, s * 0.72); });
      const t = go ? Math.min(go.t, go.len) : 0;
      const here = go ? [go.from[0] + go.d[0] * t, go.from[1] + go.d[1] * t] : at;
      const [x, y] = grid.mid(...here);
      if (tip) { g.save(); g.translate(x + tip[0] * s * 0.8, y + tip[1] * s * 0.8); g.rotate(Math.atan2(tip[1], tip[0])); text(g, '➜', Math.sin(clock * 8) * 6, 0, { size: s * 0.7, fill: '#E8533F' }); g.restore(); }
      pic(g, ctx.img('ice/penguin.svg'), x, y, s * clamp(0.95), { flip: look, a: go ? Math.sin(clock * 20) * 0.08 : 0 });
      plate(g, 10, 12, 112, 42, `${moves} 步`, { size: 22 });
    },
  };
}
