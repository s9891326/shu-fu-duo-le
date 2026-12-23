import { ARROWS, codeOf, Grid, pic, route, SIDES, tile } from '../js/core/kit.js';
import { aimed, blink, KEYS, Stick, Walker } from '../js/core/arcade.js';
import { hearts, plate } from '../js/core/hud.js';
import { ramp, rampInt, W, H } from '../js/core/util.js';

const N = 13;
const M = 11;
const FUSE = 2;
const FIRE = 0.42;
export const needs = () => ({ assets: ['hero', 'foe-1', 'foe-2', 'bomb', 'wall', 'crate', 'door', 'fire', 'more'].map((q) => `bomber/${q}.svg`) });

export default function bomber(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const grid = new Grid(N, M, [60, 58, 840, 650], 60);
  const box = new Map(); // 木箱，裡面可能有道具
  const wall = (c, q) => c % 2 === 1 && q % 2 === 1;
  const has = (c, q) => c >= 0 && q >= 0 && c < N && q < M;
  const door = [N - 1, M - 1];
  for (let q = 0; q < M; q++) for (let c = 0; c < N; c++) if (!wall(c, q) && c + q > 2 && !(c === door[0] && q === door[1]) && r() < ramp(lv, 0.32, 0.46)) box.set([c, q].join(), r() < 0.2 ? r.pick(['fire', 'more']) : '');
  const gifts = new Map();
  let bombs = [];
  let flames = new Map();
  const me = new Walker(0, 0);
  let safe = 0;
  let reach = 2;
  let stock = 1;
  let lives = 3;
  let clock = 0;
  let over = false;
  let opened = false;
  const stick = new Stick();
  const bombAt = (c, q) => bombs.find((b) => b.c === c && b.r === q);
  const open = (c, q) => has(c, q) && !wall(c, q) && !box.has([c, q].join()) && !bombAt(c, q);
  const foes = Array.from({ length: rampInt(lv, 2, 7) }, (_, i) => {
    for (;;) { const [c, q] = [r.int(0, N - 1), r.int(0, M - 1)]; if (wall(c, q) || c + q < 7) continue; box.delete([c, q].join()); for (const d of SIDES) if (r() < 0.6) box.delete([c + d[0], q + d[1]].join()); return Object.assign(new Walker(c, q), { kind: lv > 2 && i % 3 === 2 ? 2 : 1 }); }
  });
  const total = foes.length;
  let list = foes;
  ctx.say('方向鍵走路、空白鍵放炸彈；手機按住拖著走、點一下放炸彈。炸掉全部怪獸後門會打開。');
  function blast(c, q, n) {
    const out = [[c, q]];
    for (const d of SIDES) for (let k = 1; k <= n; k++) { const [a, b] = [c + d[0] * k, q + d[1] * k]; if (!has(a, b) || wall(a, b)) break; out.push([a, b]); if (box.has([a, b].join())) break; }
    return out;
  }
  function plant() {
    const [c, q] = me.t > 0.5 ? me.next : [me.c, me.r];
    if (over || bombs.length >= stock || bombAt(c, q)) return;
    bombs.push({ c, r: q, t: FUSE });
    ctx.audio.thud();
  }
  function explode(b) {
    bombs = bombs.filter((o) => o !== b);
    ctx.audio.boom();
    for (const [c, q] of blast(b.c, b.r, reach)) {
      const k = [c, q].join();
      flames.set(k, FIRE);
      if (box.has(k)) { const gift = box.get(k); box.delete(k); if (gift) gifts.set(k, gift); ctx.fx.spray(...grid.mid(c, q), 8, { color: ['#C98B4E', '#8A5A32'], speed: 200, kind: 'chip', r: 7 }); }
      const other = bombAt(c, q);
      if (other) other.t = Math.min(other.t, 0.05);
    }
  }
  function hurt() {
    if (safe || over) return;
    lives--;
    ctx.audio.hurt();
    ctx.fx.spray(...grid.mid(...me.at), 18, { color: ['#fff', '#E8533F'], speed: 260 });
    if (!lives) { over = true; ctx.fail(`兔子被打倒了，還剩 ${list.length} 隻怪獸。`); return; }
    safe = 2.4;
    Object.assign(me, { c: 0, r: 0, t: 0, dir: null });
  }
  return {
    timed: true,
    css: 'pointer',
    keys: [...KEYS, 'Space'],
    key(code) { if (code === 'Space') plant(); else me.back(ARROWS[code]); },
    down(p) { stick.down(p); },
    move(p) { stick.move(p); if (stick.dir) me.back(stick.dir); },
    up() { if (stick.up()) plant(); },
    bot() {
      if (over) return { hold: [] };
      const from = me.next;
      const next = (free) => (s) => SIDES.map((d) => [s[0] + d[0], s[1] + d[1]]).filter((q) => free(...q));
      const hot = new Set([...bombs.flatMap((b) => blast(b.c, b.r, reach)).map((q) => q.join()), ...flames.keys()]);
      const near = new Set(list.flatMap((q) => [q.next, [q.c, q.r], ...SIDES.map((d) => [q.next[0] + d[0], q.next[1] + d[1]])]).map((q) => q.join()));
      const calm = (c, q) => open(c, q) && !flames.has([c, q].join());
      const go = (path) => ({ hold: path && path.length > 1 ? [codeOf([path[1][0] - from[0], path[1][1] - from[1]])] : [] });
      if (hot.has(from.join())) return go(route(from, (q) => !hot.has(q.join()) && !near.has(q.join()), next(calm)) || route(from, (q) => !hot.has(q.join()), next(calm)));
      const cold = (c, q) => calm(c, q) && !hot.has([c, q].join()) && !near.has([c, q].join());
      if (near.has(from.join())) { // 怪獸貼過來了：放炸彈擋一下就跑
        const path = route(from, (q) => !near.has(q.join()) && !hot.has(q.join()), next(calm));
        const d = SIDES.map((e) => [from[0] + e[0], from[1] + e[1]]).filter((q) => calm(...q) && !hot.has(q.join())).map((q) => [Math.min(...list.map((o) => Math.hypot(o.at[0] - q[0], o.at[1] - q[1]))), q]).sort((a, b) => b[0] - a[0])[0];
        if (path && path.length > 1 && !near.has(path[1].join())) return go(path);
        return d ? go([from, d[1]]) : { hold: [] };
      }
      if (!list.length) { const path = route(from, (q) => q.join() === door.join(), next(cold)); if (path) return go(path); }
      if (bombs.length) return { hold: [] };
      const flee = (c, q) => { const b = new Set(blast(c, q, reach).map((k) => k.join())); const path = route([c, q], (k) => !b.has(k.join()), next((a, e) => calm(a, e) && !near.has([a, e].join()))); return path && path.length <= 6; };
      const worth = (q) => blast(...q, reach).some(([a, b]) => box.has([a, b].join()) || list.some((o) => o.next[0] === a && o.next[1] === b));
      const foe = (q) => blast(...q, reach).some(([a, b]) => list.some((o) => o.next[0] === a && o.next[1] === b));
      const gift = route(from, (q) => gifts.has(q.join()), next(cold));
      if (gift && gift.length < 8) return go(gift);
      const path = route(from, (q) => foe(q) && flee(...q), next(cold)) || route(from, (q) => worth(q) && flee(...q), next(cold));
      if (!path) return { hold: [] };
      if (path.length === 1) return me.t ? { hold: [] } : { hold: [], key: 'Space' };
      return go(path);
    },
    update(dt) {
      clock += dt;
      if (over) return;
      safe = Math.max(0, safe - dt);
      const dir = aimed(ctx.keys, stick);
      if (dir) me.back(dir);
      me.step(dt * 4.6, open, () => aimed(ctx.keys, stick), (q) => {
        const k = [q.c, q.r].join();
        const gift = gifts.get(k);
        if (!gift) return;
        gifts.delete(k);
        ctx.audio.coin(5);
        if (gift === 'fire') { reach++; ctx.say('炸彈威力變大了。'); } else { stock++; ctx.say('可以多放一顆炸彈。'); }
      });
      for (const b of [...bombs]) { b.t -= dt; if (b.t <= 0) explode(b); }
      for (const [k, t] of flames) if (t - dt <= 0) flames.delete(k); else flames.set(k, t - dt);
      const [x, y] = me.at;
      for (const q of list) {
        q.step(dt * ramp(lv, 1.3, 2.2) * (q.kind === 2 ? 1.25 : 1), open, (o) => {
          const can = SIDES.filter((d) => open(o.c + d[0], o.r + d[1]));
          if (!can.length) return null;
          if (o.kind === 2 && r() < 0.6) return can.map((d) => [Math.hypot(o.c + d[0] - x, o.r + d[1] - y), d]).sort((a, b) => a[0] - b[0])[0][1];
          return o.dir && r() < 0.7 && open(o.c + o.dir[0], o.r + o.dir[1]) ? o.dir : r.pick(can);
        });
        const [a, b] = q.at;
        if (flames.has([Math.round(a), Math.round(b)].join())) { q.dead = true; ctx.audio.pop(); ctx.audio.coin(total - list.length); ctx.fx.spray(...grid.mid(a, b), 16, { color: ['#B497D6', '#6CBF4B', '#fff'], speed: 260 }); } else if (Math.hypot(a - x, b - y) < 0.6) hurt();
      }
      const left = list.filter((q) => !q.dead);
      if (left.length !== list.length) { list = left; ctx.setProgress((total - list.length) / (total + 1)); if (!list.length && !opened) { opened = true; ctx.audio.whoosh(); ctx.say('門打開了，走到右下角。'); } }
      if (flames.has([Math.round(x), Math.round(y)].join())) hurt();
      if (!list.length && !over && Math.hypot(me.at[0] - door[0], me.at[1] - door[1]) < 0.3) { over = true; ctx.finish('兔子順利離開。'); }
    },
    draw(g) {
      g.fillStyle = '#4E7F4A';
      g.fillRect(0, 0, W, H);
      grid.frame(g, '#8CC56B', 12);
      const s = grid.s;
      for (let q = 0; q < M; q++) for (let c = 0; c < N; c++) { if ((c + q) % 2) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(grid.x + c * s, grid.y + q * s, s, s); } if (wall(c, q)) pic(g, ctx.img('bomber/wall.svg'), ...grid.mid(c, q), s); }
      if (!opened) g.globalAlpha = 0.45;
      pic(g, ctx.img('bomber/door.svg'), ...grid.mid(...door), s * (opened ? 1 + Math.sin(clock * 6) * 0.05 : 0.95));
      g.globalAlpha = 1;
      for (const [k, v] of gifts) pic(g, ctx.img(`bomber/${v}.svg`), ...grid.mid(...k.split(',').map(Number)), 46 + Math.sin(clock * 5) * 3);
      for (const k of box.keys()) pic(g, ctx.img('bomber/crate.svg'), ...grid.mid(...k.split(',').map(Number)), s);
      for (const b of bombs) pic(g, ctx.img('bomber/bomb.svg'), ...grid.mid(b.c, b.r), 52 + Math.sin(b.t * 12) * 5);
      for (const [k, t] of flames) { const [x, y] = grid.mid(...k.split(',').map(Number)); const z = s * (0.5 + t / FIRE * 0.45); tile(g, x - z / 2, y - z / 2, z, z, '#FF9F4A', { r: z / 3, line: 0, shine: false }); tile(g, x - z / 3.4, y - z / 3.4, z / 1.7, z / 1.7, '#FFE79A', { r: z / 4, line: 0, shine: false }); }
      for (const q of list) { const [x, y] = grid.mid(...q.at); pic(g, ctx.img(`bomber/foe-${q.kind}.svg`), x, y + Math.sin(clock * 7 + q.c) * 3, 56); }
      if (!blink(safe, clock) && lives) { const [x, y] = grid.mid(...me.at); pic(g, ctx.img('bomber/hero.svg'), x, y - (me.t ? Math.abs(Math.sin(clock * 14)) * 5 : 0), 60); }
      hearts(g, 40, 27, lives, 3);
      plate(g, 330, 6, 300, 38, `威力 ${reach}　炸彈 ${stock}`, { size: 22 });
      plate(g, 800, 6, 144, 38, list.length ? `剩 ${list.length} 隻` : '去門口', { size: 22, fill: list.length ? '#fff' : '#FFCF33' });
    },
  };
}
