import { Scene } from '../js/core/scene.js';
import { clamp, easeOut, TAU, W, H } from '../js/core/util.js';

const SIZES = [[6, 5], [7, 5], [7, 6], [8, 6], [9, 6], [9, 7], [10, 7], [11, 7], [11, 8], [12, 8]];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 位元 1、2、4、8：上右下左

export const needs = () => ({
  assets: ['pipes/bg.svg', 'pipes/pump.svg', 'pipes/bud.svg', ...[1, 2, 3, 4].map((i) => `pipes/flower-${i}.svg`)],
});

const spin = (m) => ((m << 1) | (m >> 3)) & 15;

export default function pipes(ctx) {
  const r = ctx.rand;
  const [cols, rows] = SIZES[ctx.level];
  const C = Math.min(760 / cols, 650 / rows, 150);
  const X0 = (W - cols * C) / 2;
  const Y0 = (H - rows * C) / 2;
  const at = (x, y) => (x >= 0 && y >= 0 && x < cols && y < rows ? cells[y * cols + x] : null);
  const cells = Array.from({ length: cols * rows }, (_, i) => ({
    x: i % cols, y: Math.floor(i / cols), mask: 0, turn: 0, angle: 0, wet: 0, far: -1, bloom: 0, flower: r.int(1, 4),
  }));
  const source = at(Math.floor(cols / 2), Math.floor(rows / 2));

  // 長一棵樹把每格都接起來，一格最多三個口
  const live = [source];
  const used = new Set(live);
  while (used.size < cells.length) {
    const c = r() < 0.6 ? live.at(-1) : r.pick(live);
    const ways = DIRS.map(([dx, dy], d) => [d, at(c.x + dx, c.y + dy)]).filter(([, n]) => n && !used.has(n));
    const full = [1, 2, 4, 8].filter((b) => c.mask & b).length >= 3;
    if (!ways.length || (full && live.length > 1)) { live.splice(live.indexOf(c), 1); if (!live.length) live.push(...used); continue; }
    const [d, n] = r.pick(ways);
    c.mask |= 1 << d;
    n.mask |= 1 << ((d + 2) % 4);
    used.add(n);
    live.push(n);
  }
  for (const c of cells) {
    c.goal = c.mask;
    c.leaf = c !== source && [1, 2, 4, 8].includes(c.mask);
  }

  function flood() {
    for (const c of cells) c.far = -1;
    source.far = 0;
    const queue = [source];
    for (const c of queue) {
      DIRS.forEach(([dx, dy], d) => {
        const n = at(c.x + dx, c.y + dy);
        if (n && n.far < 0 && c.mask & (1 << d) && n.mask & (1 << ((d + 2) % 4))) { n.far = c.far + 1; queue.push(n); }
      });
    }
    return queue.length;
  }
  do {
    for (const c of cells) for (let k = r.int(0, 3); k > 0; k--) c.mask = spin(c.mask);
  } while (flood() > Math.max(2, cells.length * 0.25));

  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('pipes/bg.svg'), 0, 0, W, H));
  let over = false;
  let hint = 0;
  ctx.say('點一下水管轉九十度，讓水從中間流到每一朵花。');
  ctx.setProgress(flood() / cells.length);

  return {
    state: { cells, X0, Y0, C, spin },
    hint() { hint = 1.8; },
    down(p) {
      if (over) return;
      const c = at(Math.floor((p.x - X0) / C), Math.floor((p.y - Y0) / C));
      if (!c) return;
      const before = flood();
      c.mask = spin(c.mask);
      c.turn++;
      ctx.audio.click();
      const n = flood();
      if (n > before) ctx.audio.tone({ f: 420 + n * 9, to: 640 + n * 9, t: 0.16, gain: 0.18 });
      ctx.setProgress(n / cells.length);
      if (n === cells.length) {
        over = true;
        ctx.audio.step();
        setTimeout(() => ctx.finish(), 900);
      }
    },
    update(dt) {
      hint = Math.max(0, hint - dt);
      for (const c of cells) {
        c.angle += (c.turn - c.angle) * Math.min(1, dt * 16);
        // 離水源愈遠愈晚濕，看起來像流過去
        if (c.far < 0) c.wet = Math.max(0, c.wet - dt * 5);
        else {
          const prev = c.far === 0 || DIRS.some(([dx, dy], d) => { const n = at(c.x + dx, c.y + dy); return n && n.far === c.far - 1 && n.wet > 0.6 && c.mask & (1 << d); });
          if (prev) c.wet = Math.min(1, c.wet + dt * 9);
        }
        if (c.leaf) {
          const open = c.wet >= 1 ? 1 : 0;
          if (open && c.bloom === 0) { ctx.fx.sparkle(X0 + (c.x + 0.5) * C, Y0 + (c.y + 0.5) * C, 2, C * 0.3); }
          c.bloom = clamp(c.bloom + (open ? dt * 3 : -dt * 5));
        }
      }
    },
    draw(g) {
      scene.draw(g);
      for (const c of cells) {
        g.fillStyle = (c.x + c.y) % 2 ? 'rgba(255,255,255,.34)' : 'rgba(255,255,255,.2)';
        g.beginPath();
        g.roundRect(X0 + c.x * C + 2, Y0 + c.y * C + 2, C - 4, C - 4, 10);
        g.fill();
      }
      for (const c of cells) pipe(g, c);
      for (const c of cells) {
        const x = X0 + (c.x + 0.5) * C;
        const y = Y0 + (c.y + 0.5) * C;
        if (c === source) g.drawImage(ctx.img('pipes/pump.svg'), x - C * 0.48, y - C * 0.48, C * 0.96, C * 0.96);
        if (c.leaf) {
          if (c.bloom < 1) {
            g.globalAlpha = 1 - c.bloom;
            g.drawImage(ctx.img('pipes/bud.svg'), x - C * 0.5, y - C * 0.5, C, C);
            g.globalAlpha = 1;
          }
          if (c.bloom > 0) {
            const s = C * (0.3 + 0.7 * easeOut(c.bloom)) * (1 + Math.sin(c.bloom * Math.PI) * 0.15);
            g.drawImage(ctx.img(`pipes/flower-${c.flower}.svg`), x - s / 2, y - s / 2, s, s);
          }
        }
        if (hint > 0 && !over && c.mask !== c.goal) {
          g.globalAlpha = Math.abs(Math.sin(hint * 5));
          g.strokeStyle = '#F2789F';
          g.lineWidth = 6;
          g.beginPath();
          g.roundRect(X0 + c.x * C + 5, Y0 + c.y * C + 5, C - 10, C - 10, 10);
          g.stroke();
          g.globalAlpha = 1;
        }
      }
    },
  };

  function pipe(g, c) {
    g.save();
    g.translate(X0 + (c.x + 0.5) * C, Y0 + (c.y + 0.5) * C);
    g.rotate((c.angle - c.turn) * (Math.PI / 2));
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    const path = (reach) => {
      g.beginPath();
      DIRS.forEach(([dx, dy], d) => {
        if (c.mask & (1 << d)) { g.moveTo(0, 0); g.lineTo(dx * reach, dy * reach); }
      });
    };
    const layer = (width, color) => {
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = width;
      path(C / 2);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, width / 2, 0, TAU);
      g.fill();
    };
    layer(C * 0.34, '#12343B');
    layer(C * 0.34 - 9, '#DCE6E8');
    layer(C * 0.16, '#A9BCC1');
    if (c.wet > 0) {
      g.globalAlpha = c.wet;
      layer(C * 0.34 - 9, '#5CC3E8');
      layer(C * 0.1, '#BFE9F8');
      g.globalAlpha = 1;
    }
    // 接頭
    DIRS.forEach(([dx, dy], d) => {
      if (!(c.mask & (1 << d))) return;
      g.save();
      g.rotate(d * (Math.PI / 2));
      g.fillStyle = '#FFCF33';
      g.strokeStyle = '#12343B';
      g.lineWidth = 3.5;
      g.beginPath();
      g.roundRect(-C * 0.21, -C / 2 + 2, C * 0.42, C * 0.1, 3);
      g.fill();
      g.stroke();
      g.restore();
    });
    g.restore();
  }
}
