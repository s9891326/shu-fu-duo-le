import { ARROWS, codeOf, Grid, pic, route, SIDES } from '../js/core/kit.js';
import { aimed, blink, KEYS, Stick, Walker } from '../js/core/arcade.js';
import { hearts, plate } from '../js/core/hud.js';
import { ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const N = 13;
const M = 11;
const BASE = [6, 10];
export const needs = () => ({ assets: ['me', 'foe-1', 'foe-2', 'brick', 'steel', 'bush', 'base'].map((q) => `tank/${q}.svg`) });

export default function tank(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const grid = new Grid(N, M, [90, 54, 780, 660], 60);
  const has = (c, q) => c >= 0 && q >= 0 && c < N && q < M;
  // 左右對稱的地圖
  const map = Array.from({ length: M }, () => Array(N).fill(''));
  for (let q = 1; q < M - 1; q++) for (let c = 0; c <= 6; c++) { const k = r(); const v = k < 0.34 ? 'brick' : k < 0.34 + ramp(lv, 0.04, 0.1) ? 'steel' : k < 0.52 ? 'bush' : ''; map[q][c] = map[q][N - 1 - c] = v; }
  for (const [c, q] of [[4, 10], [4, 9], [8, 10], [0, 0], [6, 0], [12, 0], [6, 1], [0, 1], [12, 1]]) map[q][c] = '';
  for (const [c, q] of [[5, 9], [6, 9], [7, 9], [5, 10], [7, 10]]) map[q][c] = 'brick';
  const solid = (c, q) => !has(c, q) || map[q][c] === 'brick' || map[q][c] === 'steel' || (c === BASE[0] && q === BASE[1]);
  const me = Object.assign(new Walker(4, 10), { face: [0, -1], cool: 0 });
  let foes = [];
  const total = rampInt(lv, 4, 13);
  const most = rampInt(lv, 2, 3);
  let left = total;
  let killed = 0;
  let wait = 0.3;
  let shots = [];
  let lives = 3;
  let safe = 2;
  let clock = 0;
  let over = false;
  let hold = 0;
  let pig = 5; // 撲滿可以挨幾下
  const stick = new Stick();
  const busy = (c, q, self) => [me, ...foes].some((o) => o !== self && ((o.c === c && o.r === q) || (o.next[0] === c && o.next[1] === q)));
  ctx.say('方向鍵開車、空白鍵開砲；手機按住拖著走會自動開砲。守住小豬撲滿，把敵方坦克全部打掉。');
  function fire(q, mine) {
    if (q.cool > 0 || over) return;
    q.cool = mine ? 0.42 : r.range(1.1, 2.2) * ramp(lv, 1.5, 1.05);
    const [x, y] = grid.mid(...q.at);
    shots.push({ x: x + q.face[0] * 30, y: y + q.face[1] * 30, d: q.face, mine, v: mine ? 480 : ramp(lv, 230, 320) });
    ctx.audio.hit({ f: mine ? 900 : 500, q: 1, t: 0.1, gain: mine ? 0.4 : 0.2 });
  }
  function hurt() {
    if (safe || over) return;
    lives--;
    safe = 2.4;
    ctx.audio.boom();
    ctx.fx.spray(...grid.mid(...me.at), 22, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 300 });
    if (!lives) { over = true; ctx.fail(`坦克被打壞了，還剩 ${total - killed} 台。`); return; }
    Object.assign(me, { c: 4, r: 10, t: 0, dir: null, face: [0, -1] });
  }
  function fly(s, dt) {
    s.x += s.d[0] * s.v * dt;
    s.y += s.d[1] * s.v * dt;
    const q = grid.at(s);
    if (!q) return false;
    const spark = (color) => ctx.fx.spray(s.x, s.y, 7, { color, speed: 170, kind: 'chip', r: 5 });
    if (map[q[1]][q[0]] === 'brick') { map[q[1]][q[0]] = ''; ctx.audio.crumble(); spark('#C9573F'); return false; }
    if (map[q[1]][q[0]] === 'steel') { ctx.audio.chip(); spark('#fff'); return false; }
    if (!s.mine && q[0] === BASE[0] && q[1] === BASE[1]) { pig--; ctx.audio.boom(); ctx.fx.spray(s.x, s.y, 30, { color: ['#F2789F', '#FFCF33'], speed: 320 }); if (pig) ctx.say(`小豬撲滿被打到了，再 ${pig} 下就破了。`); else { over = true; ctx.fail('小豬撲滿被打破了。'); } return false; }
    if (s.mine && q[0] === BASE[0] && q[1] === BASE[1]) return false;
    const other = shots.find((o) => o !== s && !o.gone && o.mine !== s.mine && Math.hypot(o.x - s.x, o.y - s.y) < 18);
    if (other) { other.gone = true; spark('#FFCF33'); return false; }
    if (!s.mine) { const [x, y] = grid.mid(...me.at); if (Math.hypot(x - s.x, y - s.y) < 27) { hurt(); return false; } return true; }
    const f = foes.find((o) => { const [x, y] = grid.mid(...o.at); return Math.hypot(x - s.x, y - s.y) < 30; });
    if (!f) return true;
    f.hp--;
    if (f.hp > 0) { ctx.audio.chip(); spark('#FFCF33'); return false; }
    foes = foes.filter((o) => o !== f);
    killed++;
    ctx.audio.boom();
    ctx.audio.coin(killed);
    ctx.fx.spray(s.x, s.y, 20, { color: ['#FFCF33', '#FF9F4A', '#fff'], speed: 300 });
    ctx.setProgress(killed / total);
    if (killed >= total) { over = true; ctx.finish('小豬撲滿守住了。'); }
    return false;
  }
  return {
    timed: true,
    css: 'pointer',
    keys: [...KEYS, 'Space'],
    key(code) { if (code === 'Space') { fire(me, true); return; } me.back(ARROWS[code]); if (!me.t) me.face = ARROWS[code]; hold = 0; },
    down(p) { stick.down(p); },
    move(p) { stick.move(p); if (stick.dir) me.back(stick.dir); },
    up() { if (stick.up()) fire(me, true); },
    bot() {
      if (over || me.t) return { hold: me.t && me.dir ? [codeOf(me.dir)] : [] };
      const at = [me.c, me.r];
      const look = (d) => { for (let k = 1; ; k++) { const [c, q] = [at[0] + d[0] * k, at[1] + d[1] * k]; if (!has(c, q) || map[q][c] === 'steel' || (c === BASE[0] && q === BASE[1])) return 0; if (foes.some((f) => f.next[0] === c && f.next[1] === q)) return k; } };
      const act = (d) => (me.face === d || (me.face[0] === d[0] && me.face[1] === d[1]) ? { hold: [], key: 'Space' } : { hold: [], key: codeOf(d) });
      const [x, y] = grid.mid(...at);
      // 砲彈飛過來就對著它打
      const shell = shots.filter((s) => !s.mine).map((s) => { const [dx, dy] = [x - s.x, y - s.y]; const run = dx * s.d[0] + dy * s.d[1]; return { s, run, off: Math.abs(dx * s.d[1]) + Math.abs(dy * s.d[0]) }; }).filter((o) => o.run > 0 && o.run < 300 && o.off < 30).sort((a, b) => a.run - b.run)[0];
      if (shell) return act(SIDES.find((d) => d[0] === -shell.s.d[0] && d[1] === -shell.s.d[1]));
      const seen = SIDES.map((d) => [look(d), d]).filter(([k]) => k).sort((a, b) => a[0] - b[0])[0];
      if (seen) return act(seen[1]);
      const goal = [...foes].sort((a, b) => Math.hypot(a.c - 6, a.r - 10) - Math.hypot(b.c - 6, b.r - 10))[0];
      if (!goal) return { hold: [] };
      const path = route(at, (q) => q[0] === goal.next[0] && q[1] === goal.next[1], (s) => SIDES.map((d) => [s[0] + d[0], s[1] + d[1]]).filter(([c, q]) => has(c, q) && map[q][c] !== 'steel' && !(c === BASE[0] && q === BASE[1])));
      if (!path || path.length < 2) return { hold: [] };
      const d = SIDES.find((e) => e[0] === path[1][0] - at[0] && e[1] === path[1][1] - at[1]);
      return map[path[1][1]][path[1][0]] === 'brick' ? act(d) : { hold: [codeOf(d)] };
    },
    update(dt) {
      clock += dt;
      if (over) return;
      safe = Math.max(0, safe - dt);
      me.cool -= dt;
      const dir = aimed(ctx.keys, stick);
      hold = dir ? hold + dt : 0;
      if (dir) me.back(dir);
      if (ctx.keys.has('Space') || stick.dir) fire(me, true);
      // 輕點方向鍵只轉頭，按住才前進
      me.step(dt * 3.9, (c, q) => !solid(c, q) && !busy(c, q, me), () => { if (dir) me.face = dir; return hold > 0.07 ? dir : null; });
      if (me.dir) me.face = me.dir;
      wait -= dt;
      if (wait <= 0 && left && foes.length < most) {
        const c = r.pick([0, 6, 12].filter((k) => !busy(k, 0)));
        if (c !== undefined) { const kind = lv > 1 && r() < 0.15 + lv * 0.04 ? 2 : 1; foes.push(Object.assign(new Walker(c, 0), { kind, hp: kind, face: [0, 1], cool: 1.2, born: clock })); left--; wait = ramp(lv, 3, 1.6); ctx.fx.sparkle(...grid.mid(c, 0), 5, 30); }
      }
      for (const q of foes) {
        q.cool -= dt;
        q.step(dt * (q.kind === 2 ? 1.4 : ramp(lv, 1.5, 2.1)), (c, n) => !solid(c, n) && !busy(c, n, q), (o) => {
          const to = r() < 0.5 ? BASE : [me.c, me.r];
          const can = SIDES.filter((d) => has(o.c + d[0], o.r + d[1]) && map[o.r + d[1]][o.c + d[0]] !== 'steel');
          if (!can.length) return null;
          const ahead = o.dir && can.includes(o.dir) && r() < 0.55 ? o.dir : r() < 0.55 ? can.map((d) => [Math.hypot(o.c + d[0] - to[0], o.r + d[1] - to[1]), d]).sort((a, b) => a[0] - b[0])[0][1] : r.pick(can);
          o.face = ahead;
          if (map[o.r + ahead[1]]?.[o.c + ahead[0]] === 'brick') { fire(o, false); return null; }
          return ahead;
        });
        if (q.dir) q.face = q.dir;
        if (r() < dt * 1.5) fire(q, false);
      }
      const list = shots;
      for (const s of list) if (!s.gone && !over && !fly(s, dt)) s.gone = true;
      shots = list.filter((s) => !s.gone);
    },
    draw(g) {
      g.fillStyle = '#6B6A4A';
      g.fillRect(0, 0, W, H);
      grid.frame(g, '#3E4A3F', 8);
      const s = grid.s;
      const angle = ([x, y]) => Math.atan2(y, x) + Math.PI / 2;
      map.forEach((row, q) => row.forEach((v, c) => { if (v && v !== 'bush') pic(g, ctx.img(`tank/${v}.svg`), ...grid.mid(c, q), s); }));
      pic(g, ctx.img('tank/base.svg'), ...grid.mid(...BASE), 58);
      hearts(g, 40, 690, pig, 5, 30);
      if (lives && !blink(safe, clock)) pic(g, ctx.img('tank/me.svg'), ...grid.mid(...me.at), 54, { a: angle(me.face) });
      for (const q of foes) pic(g, ctx.img(`tank/foe-${q.kind}.svg`), ...grid.mid(...q.at), 54 * Math.min(1, 0.3 + (clock - q.born) * 2), { a: angle(q.face) });
      for (const o of shots) { g.fillStyle = '#12343B'; g.beginPath(); g.arc(o.x, o.y, 9, 0, TAU); g.fill(); g.fillStyle = o.mine ? '#FFCF33' : '#FF7A6B'; g.beginPath(); g.arc(o.x, o.y, 6, 0, TAU); g.fill(); }
      map.forEach((row, q) => row.forEach((v, c) => { if (v === 'bush') { g.globalAlpha = 0.86; pic(g, ctx.img('tank/bush.svg'), ...grid.mid(c, q), s + 4); g.globalAlpha = 1; } }));
      hearts(g, 40, 27, lives, 3);
      plate(g, 800, 5, 144, 38, `剩 ${total - killed} 台`, { size: 22 });
    },
  };
}
