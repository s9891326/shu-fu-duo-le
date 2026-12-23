import { backdrop, Button, Grid, SIDES, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { ramp, TAU } from '../js/core/util.js';

// [邊長, 船]
const LEVELS = [[7, [4, 3, 2]], [7, [4, 3, 2, 2]], [8, [4, 3, 3, 2]], [8, [4, 3, 3, 2]], [8, [5, 4, 3, 2]], [9, [5, 4, 3, 2]], [9, [5, 4, 3, 3, 2]], [9, [5, 4, 3, 3, 2]], [10, [5, 4, 3, 3, 2]], [10, [5, 4, 3, 3, 2]]];
export const needs = () => ({});

function fleet(r, n, sizes) {
  for (;;) {
    const used = new Set();
    const out = [];
    for (const len of sizes) {
      for (let k = 0; k < 60; k++) {
        const down = r() < 0.5;
        const [x, y] = [r.int(0, n - (down ? 1 : len)), r.int(0, n - (down ? len : 1))];
        const cells = Array.from({ length: len }, (_, i) => x + (down ? 0 : i) + (y + (down ? i : 0)) * n);
        if (cells.some((c) => used.has(c) || SIDES.some(([a, b]) => { const [p, q] = [c % n + a, Math.floor(c / n) + b]; return p >= 0 && p < n && q >= 0 && q < n && used.has(p + q * n) && !cells.includes(p + q * n); }))) continue;
        cells.forEach((c) => used.add(c));
        out.push({ cells, hit: 0, down });
        break;
      }
    }
    if (out.length === sizes.length) return out;
  }
}
// 算每一格藏船的可能性，挑最高的
export function aim(r, n, shots, ships, wit) {
  const alive = ships.filter((s) => s.hit < s.cells.length).map((s) => s.cells.length);
  const sunk = new Set(ships.filter((s) => s.hit === s.cells.length).flatMap((s) => s.cells));
  const open = [...Array(n * n).keys()].filter((i) => shots[i] === 0);
  const hurt = [...Array(n * n).keys()].filter((i) => shots[i] === 2 && !sunk.has(i));
  if (r() > wit) return r.pick(open);
  const v = Array(n * n).fill(0);
  for (const len of alive) for (const d of [1, n]) for (let i = 0; i < n * n; i++) {
    const cells = Array.from({ length: len }, (_, k) => i + d * k);
    if (cells.at(-1) >= n * n || (d === 1 && Math.floor(cells.at(-1) / n) !== Math.floor(i / n)) || cells.some((c) => shots[c] === 1 || sunk.has(c))) continue;
    const got = cells.filter((c) => shots[c] === 2).length;
    if (hurt.length && !got) continue;
    for (const c of cells) if (!shots[c]) v[c] += 1 + got * got * 30;
  }
  return open.sort((a, b) => v[b] - v[a])[0];
}

export default function battleship(ctx) {
  const r = ctx.rand;
  const [n, sizes] = LEVELS[ctx.level];
  const wit = ramp(ctx.level, 0.4, 0.86);
  const foe = fleet(r, n, sizes);
  let mine = fleet(r, n, sizes);
  const seas = [{ grid: new Grid(n, n, [370, 90, 570, 600], 95), ships: foe, shots: Array(n * n).fill(0) }, { grid: new Grid(n, n, [24, 230, 316, 316], 60), ships: mine, shots: Array(n * n).fill(0) }];
  const mix = new Button(82, 580, 200, 56, '重新排船');
  let turn = 1;
  let wait = 0;
  let over = false;
  let tip = -1;
  let t = 0;
  let begun = false;
  ctx.say('點右邊的海面開砲，打沉對方全部的船。打中可以再打一次。');
  function shoot(k, i) {
    const { grid, ships, shots } = seas[k];
    const ship = ships.find((s) => s.cells.includes(i));
    shots[i] = ship ? 2 : 1;
    const [x, y] = grid.mid(i % n, Math.floor(i / n));
    if (!ship) { ctx.audio.hit({ f: 600, q: 0.6, t: 0.25, gain: 0.35 }); ctx.fx.spray(x, y, 10, { color: ['#fff', '#BFE9F8'], speed: 150, up: 80 }); return false; }
    ship.hit++;
    ctx.audio.boom();
    ctx.fx.spray(x, y, 14, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 240 });
    if (ship.hit === ship.cells.length) {
      ctx.say(k ? '我們有一艘船沉了。' : '打沉一艘！');
      if (!k) { ctx.audio.coin(5); ctx.setProgress(ships.filter((s) => s.hit === s.cells.length).length / ships.length); }
    }
    if (ships.every((s) => s.hit === s.cells.length)) {
      over = true;
      if (k) ctx.fail(`船被打光了，還剩 ${foe.filter((s) => s.hit < s.cells.length).length} 艘沒找到。`); else ctx.finish(`開了 ${shots.filter(Boolean).length} 砲，全部打沉。`);
    }
    return true;
  }
  return {
    css: 'crosshair',
    down(p) {
      if (over) return;
      if (!begun && mix.hit(p)) { mine = fleet(r, n, sizes); seas[1].ships = mine; ctx.audio.whoosh(); return; }
      const q = seas[0].grid.at(p);
      if (turn < 0 || !q || seas[0].shots[seas[0].grid.i(...q)]) return;
      begun = true;
      tip = -1;
      if (!shoot(0, seas[0].grid.i(...q))) { turn = -1; wait = 0.7; }
    },
    hint() { if (!over && turn > 0) { tip = aim(r, n, seas[0].shots, foe, 1); ctx.say('打這裡的機會最大。'); } },
    bot() { if (over || turn < 0) return null; const i = aim(r, n, seas[0].shots, foe, 1); return { tap: seas[0].grid.mid(i % n, Math.floor(i / n)) }; },
    update(dt) {
      t += dt;
      if (over || turn > 0) return;
      wait -= dt;
      if (wait > 0) return;
      if (shoot(1, aim(r, n, seas[1].shots, mine, wit))) wait = 0.7; else turn = 1;
    },
    draw(g) {
      backdrop(g, '#2E7FA8');
      seas.forEach(({ grid, ships, shots }, k) => {
        grid.frame(g, k ? '#1D5C7D' : '#174B68', 8);
        const s = grid.s;
        for (let i = 0; i < n * n; i++) { g.fillStyle = (i % n + Math.floor(i / n)) % 2 ? '#5CC3E8' : '#6FCDEE'; g.fillRect(grid.x + (i % n) * s, grid.y + Math.floor(i / n) * s, s - 1, s - 1); }
        for (const q of ships) {
          const dead = q.hit === q.cells.length;
          if (!k && !dead && !over) continue;
          const [x, y] = [grid.x + (q.cells[0] % n) * s, grid.y + Math.floor(q.cells[0] / n) * s];
          const len = q.cells.length * s;
          if (!k && !dead) g.globalAlpha = 0.5;
          tile(g, x + s * 0.12, y + s * 0.12, (q.down ? s : len) - s * 0.24, (q.down ? len : s) - s * 0.24, dead ? '#7A8790' : '#D5DEE2', { r: s * 0.36, line: s * 0.07 });
          g.globalAlpha = 1;
        }
        shots.forEach((v, i) => {
          if (!v) return;
          const [x, y] = grid.mid(i % n, Math.floor(i / n));
          g.beginPath();
          g.arc(x, y, s * (v === 2 ? 0.27 : 0.13), 0, TAU);
          g.fillStyle = v === 2 ? '#E8533F' : '#fff';
          g.fill();
          if (v === 2) { g.strokeStyle = '#FFCF33'; g.lineWidth = s * 0.08; g.stroke(); }
        });
        if (!k && tip >= 0) { g.strokeStyle = '#FFCF33'; g.lineWidth = 6; g.beginPath(); g.arc(...grid.mid(tip % n, Math.floor(tip / n)), s * 0.36 + Math.sin(t * 6) * 3, 0, TAU); g.stroke(); }
      });
      text(g, '敵方海域', 655, 48, { size: 32 });
      text(g, '我的船', 182, 200, { size: 28 });
      plate(g, 82, 90, 200, 56, over ? '結束' : turn > 0 ? '換你開砲' : '小心！', { fill: turn > 0 ? '#FFCF33' : '#F2789F' });
      if (!begun) mix.draw(g, { size: 26 });
      else plate(g, 82, 580, 200, 56, `剩 ${foe.filter((s) => s.hit < s.cells.length).length} 艘敵船`, { size: 24 });
    },
  };
}
