import { ARROWS, backdrop, codeOf, Grid, near, pic, route, SIDES, swiper } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';

// # 牆，$ 箱子，. 目標，@ 人，* 箱子已在目標上。由 tools/sokoban-gen.mjs 產生，都確定解得開
export const LEVELS = [
  ['#######', '#  @..#', '# #  ##', '##    #', '#  $$ #', '#   # #', '#######'],
  ['#######', '#..   #', '###@$ #', '## $###', '#     #', '#     #', '#######'],
  ['#######', '#. .. #', '# $   #', '#  ## #', '# $@$ #', '#  ## #', '#######'],
  ['########', '# #  . #', '# #@$..#', '#    # #', '#  $ $ #', '#  # # #', '########'],
  ['#######', '# $ . #', '#@#$  #', '#   $##', '#  .  #', '# . ###', '#######'],
  ['########', '# .    #', '### # .#', '#  ## .#', '#   @  #', '# $$#$ #', '#   #  #', '########'],
  ['########', '#   #..#', '#  $   #', '# $#$.@#', '#  #  ##', '## #   #', '########'],
  ['########', '#  ##@ #', '#   $..#', '#   #$ #', '# $ #  #', '#  #  .#', '########'],
  ['#########', '#####  .#', '###  .# #', '#    $# #', '#  #   .#', '#  $  $ #', '#@  ## ##', '#########'],
  ['#########', '#   # # #', '#       #', '#.# #  $#', '# ####  #', '#. # $$ #', '#.$@   .#', '#########'],
];
export const needs = () => ({ assets: ['box', 'done', 'wall', 'man'].map((f) => `sokoban/${f}.svg`) });

export function read(rows) {
  const w = rows[0].length;
  const q = { w, wall: [], goal: [], box: [], man: 0 };
  [...rows.join('')].forEach((c, i) => {
    q.wall[i] = c === '#';
    q.goal[i] = '.*+'.includes(c);
    if ('$*'.includes(c)) q.box.push(i);
    if ('@+'.includes(c)) q.man = i;
  });
  return q;
}
// 一次推一格箱子當一步，找最少推幾次。回傳 [[推之前站哪, 往哪推], ...]，太難就放棄
export function solve({ w, wall, goal, box, man }, limit = 120000) {
  const D = [1, -1, w, -w];
  const dead = wall.map((v, i) => !v && !goal[i] && ((wall[i - 1] || wall[i + 1]) && (wall[i - w] || wall[i + w])));
  const reach = (boxes, from) => { const seen = new Set([from]); for (const q of seen) for (const d of D) if (!wall[q + d] && !boxes.has(q + d)) seen.add(q + d); return seen; };
  const start = [...box].sort((a, b) => a - b);
  const all = [{ b: start, m: man, back: -1, step: null }];
  const known = new Set();
  for (let k = 0; k < all.length && k < limit; k++) {
    const s = all[k];
    if (s.b.every((i) => goal[i])) { const out = []; for (let q = s; q.step; q = all[q.back]) out.unshift(q.step); return out; }
    const boxes = new Set(s.b);
    const area = reach(boxes, s.m);
    const id = `${s.b.join()}|${Math.min(...area)}`;
    if (known.has(id)) continue;
    known.add(id);
    for (const i of s.b) for (const d of D) {
      if (!area.has(i - d) || wall[i + d] || boxes.has(i + d) || dead[i + d]) continue;
      all.push({ b: s.b.map((v) => (v === i ? i + d : v)).sort((a, b) => a - b), m: i, back: k, step: [i - d, d] });
    }
  }
  return null;
}

export default function sokoban(ctx) {
  const rows = LEVELS[ctx.level];
  const q = read(rows);
  const { w, wall, goal } = q;
  const grid = new Grid(w, rows.length, [30, 70, 900, 630], 90);
  const xy = (i) => [i % w, Math.floor(i / w)];
  const past = [];
  const show = { man: xy(q.man), box: q.box.map(xy) };
  const auto = []; // 點遠處會自己走過去
  let steps = 0;
  let over = false;
  let tip = null;
  let face = 1;
  let plan = null;
  ctx.say('把箱子推到有記號的地板上。只能推不能拉，推錯了可以反悔一步。');
  function go([dx, dy]) {
    if (over) return false;
    const d = dx + dy * w;
    const to = q.man + d;
    if (dx) face = dx;
    if (wall[to]) return false;
    const b = q.box.indexOf(to);
    if (b >= 0 && (wall[to + d] || q.box.includes(to + d))) { ctx.audio.thud(); return false; }
    past.push([q.man, b, to]);
    q.man = to;
    steps++;
    tip = null;
    if (b >= 0) {
      q.box[b] = to + d;
      ctx.audio.hit({ f: 300, q: 1, t: 0.12, gain: 0.35 });
      if (goal[to + d]) ctx.audio.coin(4);
      const n = q.box.filter((i) => goal[i]).length;
      ctx.setProgress(n / q.box.length);
      if (n === q.box.length) { over = true; auto.length = 0; ctx.finish(`箱子都歸位了，走了 ${steps} 步。`); }
    }
    return true;
  }
  const walk = (to) => route(xy(q.man), ([x, y]) => x + y * w === to, ([x, y]) => SIDES.map(([a, b]) => [x + a, y + b]).filter(([a, b]) => !wall[a + b * w] && !q.box.includes(a + b * w)));
  const lead = () => { // 目前該往哪走
    if (!plan || plan.at !== past.length) { const s = solve(q); plan = { at: past.length, s }; }
    if (!plan.s || !plan.s.length) return null;
    const [stand, d] = plan.s[0];
    if (stand === q.man) return Math.abs(d) === 1 ? [d, 0] : [0, Math.sign(d)];
    const way = walk(stand);
    return [way[1][0] - way[0][0], way[1][1] - way[0][1]];
  };
  const sw = swiper((d) => { auto.length = 0; go(d); }, { long: true, far: 40 });
  let moved = 0;
  return {
    css: 'pointer',
    keys: [...Object.keys(ARROWS), 'KeyZ'],
    key(c) { auto.length = 0; if (c === 'KeyZ') this.undo(); else go(ARROWS[c]); },
    down(p) { moved = steps; sw.down(p); },
    move: sw.move,
    up(p) {
      sw.up();
      const t = grid.at(p);
      if (!t || moved !== steps) return;
      const [mx, my] = xy(q.man);
      if (Math.abs(t[0] - mx) + Math.abs(t[1] - my) === 1) { go([t[0] - mx, t[1] - my]); return; }
      const way = !wall[t[0] + t[1] * w] && walk(t[0] + t[1] * w);
      if (way) for (let i = 1; i < way.length; i++) auto.push([way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]]);
    },
    undo() {
      const last = past.pop();
      if (!last || over) return;
      const [man, b, was] = last;
      q.man = man;
      if (b >= 0) q.box[b] = was;
      plan = null;
      ctx.audio.chip();
      ctx.event('undo');
    },
    hint() {
      if (over) return;
      const d = lead();
      tip = d;
      ctx.say(d ? `往${d[0] > 0 ? '右' : d[0] < 0 ? '左' : d[1] > 0 ? '下' : '上'}走。` : '這樣走下去解不開了，按「反悔一步」退回去。');
    },
    bot() { const d = lead(); return d && { key: codeOf(d) }; },
    get state() { return { plan }; },
    update(dt) {
      const k = dt * 12;
      const slide = (s, i) => { const [x, y] = xy(i); s[0] = near(s[0], x, k); s[1] = near(s[1], y, k); };
      slide(show.man, q.man);
      show.box.forEach((s, i) => slide(s, q.box[i]));
      if (auto.length && Math.hypot(show.man[0] - xy(q.man)[0], show.man[1] - xy(q.man)[1]) < 0.1) go(auto.shift());
    },
    draw(g) {
      backdrop(g, '#8FB7C4');
      const s = grid.s;
      wall.forEach((v, i) => {
        const [x, y] = [grid.x + (i % w) * s, grid.y + Math.floor(i / w) * s];
        if (v) { g.drawImage(ctx.img('sokoban/wall.svg'), x, y, s + 0.5, s + 0.5); return; }
        g.fillStyle = (i % w + Math.floor(i / w)) % 2 ? '#EBD9B4' : '#F5E7C8';
        g.fillRect(x, y, s + 0.5, s + 0.5);
        if (goal[i]) { g.strokeStyle = '#E8533F'; g.lineWidth = 5; g.setLineDash([10, 7]); g.strokeRect(x + 11, y + 11, s - 22, s - 22); g.setLineDash([]); g.fillStyle = 'rgba(232,83,63,.18)'; g.fillRect(x + 11, y + 11, s - 22, s - 22); }
      });
      show.box.forEach((c, i) => pic(g, ctx.img(goal[q.box[i]] ? 'sokoban/done.svg' : 'sokoban/box.svg'), ...grid.mid(...c), s * 0.94));
      const [mx, my] = grid.mid(...show.man);
      pic(g, ctx.img('sokoban/man.svg'), mx, my, s * 0.94, { flip: face });
      if (tip) { g.fillStyle = '#FFCF33'; g.strokeStyle = '#12343B'; g.lineWidth = 4; g.save(); g.translate(mx + tip[0] * s * 0.8, my + tip[1] * s * 0.8); g.rotate(Math.atan2(tip[1], tip[0])); g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -16); g.lineTo(-10, 16); g.closePath(); g.stroke(); g.fill(); g.restore(); }
      plate(g, 390, 12, 180, 46, `${steps} 步`);
    },
  };
}
