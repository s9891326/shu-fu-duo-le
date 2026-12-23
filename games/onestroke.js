import { Scene } from '../js/core/scene.js';
import { clamp, easeOut, W, H } from '../js/core/util.js';

// [欄, 列, 障礙物]
const LEVELS = [[5, 5, 3], [6, 5, 3], [6, 6, 4], [7, 6, 4], [7, 7, 5], [8, 6, 5], [8, 7, 6], [9, 7, 6], [10, 7, 7], [11, 8, 8]];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880];

export const needs = () => ({
  assets: ['onestroke/bg.svg', 'onestroke/chick.svg', 'onestroke/rock.svg', 'onestroke/bush.svg', ...[1, 2, 3, 4].map((i) => `pipes/flower-${i}.svg`)],
});

// 亂走一趟，優先走出路少的格子；沒走到的就放障礙物，所以一定有解
export function route(cols, rows, walls, r) {
  let best = null;
  const total = cols * rows;
  for (let t = 0; t < 4000; t++) {
    const seen = new Set();
    let at = r.int(0, total - 1);
    const path = [at];
    seen.add(at);
    const around = (i) => DIRS.map(([dx, dy]) => [(i % cols) + dx, Math.floor(i / cols) + dy])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows).map(([x, y]) => y * cols + x).filter((k) => !seen.has(k));
    for (;;) {
      const ways = around(at).map((k) => [around(k).length + r() * 1.6, k]);
      if (!ways.length) break;
      at = ways.sort((a, b) => a[0] - b[0])[0][1];
      path.push(at);
      seen.add(at);
    }
    const off = Math.abs(total - path.length - walls);
    if (!best || off < best.off) best = { off, path };
    if (!off) break;
  }
  return best.path;
}

export default function onestroke(ctx) {
  const r = ctx.rand;
  const [cols, rows, walls] = LEVELS[ctx.level];
  const answer = route(cols, rows, walls, r);
  const open = new Set(answer);
  const C = Math.min(690 / cols, 650 / rows, 140);
  const X0 = (W - cols * C) / 2;
  const Y0 = (H - rows * C) / 2;
  const cells = Array.from({ length: cols * rows }, (_, i) => ({ open: open.has(i), grow: 0, flower: r.int(1, 4), bush: r() < 0.5, rot: r.range(-0.3, 0.3) }));
  const mid = (i) => [X0 + ((i % cols) + 0.5) * C, Y0 + (Math.floor(i / cols) + 0.5) * C];
  const near = (a, b) => Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) === 1;
  let path = [answer[0]];
  const chick = { x: mid(answer[0])[0], y: mid(answer[0])[1], hop: 0, flip: 1 };
  let hint = null;
  let held = false;
  let over = false;
  const scene = new Scene(ctx, paint);
  ctx.say('帶小雞走過每一格，每格只能走一次。走錯就往回拖。');
  ctx.setProgress(1 / answer.length);

  const cellAt = (x, y) => {
    const cx = Math.floor((x - X0) / C);
    const cy = Math.floor((y - Y0) / C);
    return cx >= 0 && cy >= 0 && cx < cols && cy < rows ? cy * cols + cx : -1;
  };
  function trim(n) {
    if (path.length <= n) return;
    path = path.slice(0, n);
    ctx.audio.tone({ f: 330, to: 262, t: 0.08, gain: 0.15 });
    ctx.setProgress(path.length / answer.length);
  }
  function visit(i) {
    if (i < 0 || i === path.at(-1)) return;
    const back = path.indexOf(i);
    if (back >= 0) {
      if (back === path.length - 2) trim(back + 1);
      return;
    }
    if (!cells[i].open || !near(i, path.at(-1))) return;
    path.push(i);
    hint = null;
    chick.hop = 1;
    ctx.audio.tone({ f: SCALE[path.length % SCALE.length], t: 0.12, gain: 0.2, type: 'triangle' });
    ctx.setProgress(path.length / answer.length);
    if (path.length === answer.length) {
      over = true;
      ctx.audio.step();
      setTimeout(() => ctx.finish(), 500);
    } else if (![...open].some((k) => !path.includes(k) && near(k, i))) {
      ctx.say('這裡走不下去了，往回拖幾格，或按「反悔一步」。');
    }
  }

  return {
    get state() { return { answer, path, mid }; },
    css: 'grab',
    hint() {
      if (over) return;
      let same = 0;
      while (same < path.length && path[same] === answer[same]) same++;
      if (same < path.length) ctx.say('從亮起來的地方重走就行。');
      hint = { from: same - 1, t: 3 };
    },
    undo() {
      if (over || path.length < 2) return;
      ctx.event('undo');
      trim(path.length - 1);
    },
    down(p) {
      if (over) return;
      const i = cellAt(p.x, p.y);
      const back = path.indexOf(i);
      if (back >= 0) trim(back + 1);
      else visit(i);
      held = path.at(-1) === i;
    },
    up() { held = false; },
    update(dt, p) {
      if (hint) { hint.t -= dt; if (hint.t <= 0) hint = null; }
      if (held && p.down && !over) {
        for (const [x0, y0, x1, y1] of p.segs) {
          const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (C * 0.2)));
          for (let k = 1; k <= n && !over; k++) visit(cellAt(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n));
        }
      }
      const [tx, ty] = mid(path.at(-1));
      if (Math.abs(tx - chick.x) > 2) chick.flip = tx > chick.x ? 1 : -1;
      chick.x += (tx - chick.x) * Math.min(1, dt * 18);
      chick.y += (ty - chick.y) * Math.min(1, dt * 18);
      chick.hop = Math.max(0, chick.hop - dt * 5);
      cells.forEach((c, i) => {
        const want = path.includes(i) ? 1 : 0;
        if (c.grow === want) return;
        c.grow = clamp(c.grow + (want ? dt * 5 : -dt * 7));
        const [x, y] = mid(i);
        scene.mark(x - C / 2, y - C / 2, x + C / 2, y + C / 2);
      });
    },
    draw(g) {
      scene.draw(g);
      // 走過的路
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = C * 0.12;
      g.setLineDash([C * 0.02, C * 0.25]);
      g.beginPath();
      path.slice(0, -1).forEach((i) => g.lineTo(...mid(i)));
      g.lineTo(chick.x, chick.y);
      g.stroke();
      g.restore();
      if (hint) {
        g.save();
        g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(hint.t * 4));
        g.strokeStyle = '#F2789F';
        g.lineWidth = C * 0.1;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        for (let k = hint.from; k <= Math.min(hint.from + 4, answer.length - 1); k++) g.lineTo(...mid(answer[k]));
        g.stroke();
        g.restore();
      }
      const s = C * 0.92;
      g.fillStyle = 'rgba(18,52,59,.2)';
      g.beginPath();
      g.ellipse(chick.x, chick.y + s * 0.4, s * 0.3, s * 0.09, 0, 0, 7);
      g.fill();
      g.save();
      g.translate(chick.x, chick.y - Math.sin(chick.hop * Math.PI) * C * 0.25);
      g.scale(chick.flip, 1);
      g.drawImage(ctx.img('onestroke/chick.svg'), -s / 2, -s / 2, s, s);
      g.restore();
    },
  };

  function paint(g, [x0, y0, x1, y1]) {
    g.drawImage(ctx.img('onestroke/bg.svg'), 0, 0, W, H);
    cells.forEach((c, i) => {
      const [x, y] = mid(i);
      if (x + C < x0 || x - C > x1 || y + C < y0 || y - C > y1) return;
      const s = C - 6;
      if (!c.open) {
        g.drawImage(ctx.img(c.bush ? 'onestroke/bush.svg' : 'onestroke/rock.svg'), x - s / 2, y - s / 2, s, s);
        return;
      }
      g.fillStyle = '#12343B';
      g.beginPath();
      g.roundRect(x - s / 2, y - s / 2, s, s, C * 0.16);
      g.fill();
      g.fillStyle = '#F3E3B5';
      g.beginPath();
      g.roundRect(x - s / 2 + 3, y - s / 2 + 3, s - 6, s - 6, C * 0.14);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.fillRect(x - s / 2 + 10, y - s / 2 + 7, s - 20, 5);
      if (c.grow > 0) {
        const k = easeOut(c.grow);
        const w = (s - 6) * k;
        g.fillStyle = '#7CC46A';
        g.beginPath();
        g.roundRect(x - w / 2, y - w / 2, w, w, C * 0.14);
        g.fill();
        g.save();
        g.translate(x, y);
        g.rotate(c.rot + (1 - k));
        const f = C * 0.7 * k;
        g.drawImage(ctx.img(`pipes/flower-${c.flower}.svg`), -f / 2, -f / 2, f, f);
        g.restore();
      }
    });
  }
}
