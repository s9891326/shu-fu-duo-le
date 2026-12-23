import { Scene } from '../js/core/scene.js';
import { clamp, W, H } from '../js/core/util.js';

// 6×6 停車場，R 是要開出去的紅車，其他字母各是一台車。題目由 tools/parking-gen.mjs 產生，
// 數字是最少要挪幾次。
export const LEVELS = [
['.AABBBCC.DEERRFDGH..F.GHI....HIJJJKK', 8],
  ['.........BC.DRRBC.DEEEC.D.A.....AFFF', 10],
  ['.AAAFG..CCFGRRBD....BD....EDHH..E...', 13],
  ['.ABBC..A.FC.RREF...GEFHHIGEJJDIKKLLD', 16],
  ['AGBBCHAG.ECHRRDE.HF.D...F.DIII..JJJ.', 19],
  ['I.AACCI.DEE.RRDB..HHHBFG...BFG.JJKK.', 22],
  ['.HAABB.HEE.DFHRRCDFII.CD...GJJ.KKGLL', 25],
  ['..AA.DBCCCHDBRREHIFFGEHI..GEJJ..KKK.', 29],
  ['..CBB.A.CEDDARREFG.HHJFGIIIJKG..LLK.', 33],
  ['A.CCCEA.BDDERRB..E..H.GG..HFIIJJJF..', 38],
];
const X0 = 180;
const Y0 = 60;
const C = 100;
const EXIT = 4; // 紅車車尾到第 4 格就貼著出口

export function parse(board) {
  const cars = [];
  for (const id of new Set(['R', ...board.replaceAll('.', '')])) {
    const at = [...board].flatMap((ch, i) => (ch === id ? [i] : []));
    const v = at[1] - at[0] === 6;
    const x = at[0] % 6;
    const y = Math.floor(at[0] / 6);
    cars.push({ len: at.length, v, line: v ? x : y, pos: v ? y : x });
  }
  return cars;
}

// 把所有走得到的局面走過一遍，算出每個局面離出口還有幾步。提示和進度都查這張表。
export function explore(cars, limit = Infinity) {
  const start = cars.map((c) => c.pos);
  const ids = new Map([[start.join(''), 0]]);
  const states = [start];
  const links = [];
  for (let s = 0; s < states.length; s++) {
    const p = states[s];
    const grid = new Uint8Array(36);
    cars.forEach((c, i) => { for (let k = 0; k < c.len; k++) grid[c.v ? (p[i] + k) * 6 + c.line : c.line * 6 + p[i] + k] = 1; });
    const next = [];
    cars.forEach((c, i) => {
      const free = (k) => k >= 0 && k < 6 && !grid[c.v ? k * 6 + c.line : c.line * 6 + k];
      for (const dir of [-1, 1]) {
        for (let to = p[i] + dir; free(dir < 0 ? to : to + c.len - 1); to += dir) {
          const q = p.with(i, to);
          const key = q.join('');
          if (!ids.has(key)) {
            ids.set(key, states.length);
            states.push(q);
          }
          next.push(ids.get(key));
        }
      }
    });
    links.push(next);
    if (states.length > limit) return null;
  }
  const dist = new Int16Array(states.length).fill(-1);
  const queue = [];
  states.forEach((p, i) => { if (p[0] === EXIT) { dist[i] = 0; queue.push(i); } });
  for (let k = 0; k < queue.length; k++) {
    for (const n of links[queue[k]]) if (dist[n] < 0) { dist[n] = dist[queue[k]] + 1; queue.push(n); }
  }
  return {
    size: states.length,
    at: (d) => states[dist.indexOf(d)], // 離出口剛好 d 步的局面
    dist: (p) => dist[ids.get(p.join(''))],
    // 下一步最好動哪一台、開到哪裡
    best(p) {
      const at = ids.get(p.join(''));
      const to = states[links[at].find((n) => dist[n] === dist[at] - 1)];
      const i = to.findIndex((v, k) => v !== p[k]);
      return { i, to: to[i] };
    },
  };
}

const spriteOf = (cars) => {
  let small = 0;
  let big = 0;
  return cars.map((c, i) => (i === 0 ? 'parking/red.svg' : c.len === 3 ? `parking/truck-${(big++ % 3) + 1}.svg` : `parking/car-${(small++ % 5) + 1}.svg`));
};

export const needs = (lv) => ({ assets: ['parking/bg.svg', ...new Set(spriteOf(parse(LEVELS[lv][0])))] });

export default function parking(ctx) {
  const cars = parse(LEVELS[ctx.level][0]);
  const art = spriteOf(cars);
  const map = explore(cars);
  const first = map.dist(cars.map((c) => c.pos));
  cars.forEach((c) => { c.at = c.pos; });
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('parking/bg.svg'), 0, 0, W, H));
  const past = [];
  let held = null;
  let hint = null;
  let leaving = 0;
  ctx.say('把擋路的車前後挪開，讓紅車從右邊開出去。');

  const spots = () => cars.map((c) => c.pos);
  const box = (c, at = c.at) => (c.v
    ? [X0 + c.line * C, Y0 + at * C, C, c.len * C]
    : [X0 + at * C, Y0 + c.line * C, c.len * C, C]);
  const taken = (x, y, me) => cars.some((c) => c !== me && (c.v ? c.line === x && y >= c.pos && y < c.pos + c.len : c.line === y && x >= c.pos && x < c.pos + c.len));
  function range(c) {
    const free = (k) => k >= 0 && k < 6 && !(c.v ? taken(c.line, k, c) : taken(k, c.line, c));
    let lo = c.pos;
    let hi = c.pos;
    while (free(lo - 1)) lo--;
    while (free(hi + c.len)) hi++;
    return [lo, c === cars[0] && hi === EXIT ? hi + 1.5 : hi];
  }

  function settle() {
    ctx.setProgress(leaving ? 1 : Math.min(0.99, 1 - map.dist(spots()) / first));
  }
  settle();

  return {
    state: { cars, map, X0, Y0, C, spots },
    css: 'grab',
    hint() { if (!leaving) hint = { ...map.best(spots()), t: 2.6 }; },
    undo() {
      if (leaving || !past.length) return;
      ctx.event('undo');
      past.pop().forEach((v, i) => { cars[i].pos = v; });
      held = null;
      hint = null;
      ctx.audio.thud();
      settle();
    },
    down(p) {
      if (leaving) return;
      const c = cars.find((q) => { const [x, y, w, h] = box(q); return p.x >= x && p.x < x + w && p.y >= y && p.y < y + h; });
      if (!c) return;
      held = { c, grab: (c.v ? p.y : p.x) / C - c.at, range: range(c), stuck: 0 };
      ctx.audio.hit({ f: 500, t: 0.05, gain: 0.3 });
    },
    move(p) {
      if (!held) return;
      const { c, grab, range: [lo, hi] } = held;
      const want = (c.v ? p.y : p.x) / C - grab;
      c.at = clamp(want, lo, hi);
      ctx.audio.loop('wipe', clamp(p.speed / 1200) * 0.35);
      // 碰到別台車，叩一聲
      const side = want < lo - 0.05 ? -1 : want > hi + 0.05 ? 1 : 0;
      if (side && side !== held.stuck) ctx.audio.hit({ f: 320, t: 0.05, gain: 0.35 });
      held.stuck = side;
    },
    up() {
      if (!held) return;
      const { c } = held;
      held = null;
      const to = Math.min(6 - c.len, Math.round(c.at));
      if (to !== c.pos) {
        past.push(spots());
        c.pos = to;
        hint = null;
        ctx.audio.thud();
      }
      if (c === cars[0] && c.pos === EXIT) {
        leaving = 0.001;
        ctx.say('開出去了，一路順風。');
        ctx.audio.step();
      }
      settle();
    },
    update(dt) {
      if (hint) { hint.t -= dt; if (hint.t <= 0) hint = null; }
      for (const c of cars) if (held?.c !== c && !(leaving && c === cars[0])) c.at += (c.pos - c.at) * Math.min(1, dt * 18);
      if (leaving) {
        const before = leaving;
        leaving += dt;
        cars[0].at += dt * (1 + leaving * 9);
        ctx.audio.loop('mower', 0.4);
        if (Math.random() < 0.4) ctx.fx.spray(X0 + cars[0].at * C, Y0 + 250, 1, { color: ['#fff', '#C9DADB'], speed: 60, g: -40, r: 9, life: 0.7 });
        if (before < 0.9 && leaving >= 0.9) ctx.finish();
        leaving = Math.min(leaving, 3);
      }
    },
    draw(g) {
      scene.draw(g);
      cars.forEach((c, i) => {
        const [x, y, w, h] = box(c);
        if (x > W + 40) return;
        g.save();
        g.translate(x + w / 2, y + h / 2);
        if (c.v) g.rotate(-Math.PI / 2);
        const lift = held?.c === c ? 1.04 : 1;
        g.fillStyle = 'rgba(18,52,59,.22)';
        g.beginPath();
        g.roundRect(-c.len * 50 + 11, -34, c.len * 100 - 16, 78, 20);
        g.fill();
        g.scale(lift, lift);
        g.drawImage(ctx.img(art[i]), -c.len * 50, -50, c.len * 100, 100);
        g.restore();
      });
      if (hint) {
        const c = cars[hint.i];
        const [x, y, w, h] = box(c, hint.to);
        const pulse = Math.abs(Math.sin(hint.t * 4));
        g.save();
        g.lineWidth = 7;
        g.strokeStyle = '#F2789F';
        g.globalAlpha = 0.45 + 0.55 * pulse;
        g.setLineDash([16, 12]);
        g.beginPath();
        g.roundRect(x + 8, y + 8, w - 16, h - 16, 18);
        g.stroke();
        g.setLineDash([]);
        const [cx, cy, cw, ch] = box(c);
        g.beginPath();
        g.roundRect(cx + 6, cy + 6, cw - 12, ch - 12, 18);
        g.stroke();
        g.restore();
      }
    },
  };
}
