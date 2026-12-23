import { pic, tile } from '../js/core/kit.js';
import { blink, KEYS } from '../js/core/arcade.js';
import { bar, Floats, plate, shade, text } from '../js/core/hud.js';
import { clamp, ramp, TAU, W, H } from '../js/core/util.js';

const FOES = [null, { hp: 3, v: 62, r: 24, hit: 7, w: 58 }, { hp: 2, v: 112, r: 22, hit: 6, w: 52 }, { hp: 13, v: 46, r: 29, hit: 13, w: 74 }, { hp: 7, v: 84, r: 25, hit: 9, w: 62 }];
// 升級時三選一。說明寫的是升下一級會怎樣
const GEAR = {
  egg: { name: '丟雞蛋', icon: 'w-egg', tip: ['自動丟向最近的蟲', '丟得更快', '一次多丟一顆', '更痛', '一次多丟一顆', '會穿過去'] },
  spatula: { name: '旋轉鍋鏟', icon: 'w-spatula', tip: ['一支鍋鏟繞著你轉', '多一支鍋鏟', '轉更大圈', '多一支鍋鏟', '更痛', '多兩支鍋鏟'] },
  bolt: { name: '打雷', icon: 'w-bolt', tip: ['隨機劈一隻蟲', '一次劈兩隻', '劈得更勤', '一次劈三隻', '更痛', '一次劈五隻'] },
  garlic: { name: '大蒜圈', icon: 'w-garlic', tip: ['靠近你的蟲會受傷', '範圍變大', '更痛', '範圍變大', '更痛', '蟲會走不動'] },
  corn: { name: '玉米炸開', icon: 'w-corn', tip: ['往四面八方噴玉米粒', '噴更多粒', '噴得更勤', '更痛', '噴更多粒', '噴得更勤'] },
  shoe: { name: '快跑鞋', icon: 'p-shoe', tip: Array(6).fill('跑得更快') },
  heart: { name: '大心臟', icon: 'p-heart', tip: Array(6).fill('體力上限增加，順便補血') },
  magnet: { name: '大磁鐵', icon: 'p-magnet', tip: Array(6).fill('更遠就能吸到經驗') },
};
const MAX = 6;
export const needs = () => ({ assets: ['bg', 'hero', 'foe-1', 'foe-2', 'foe-3', 'foe-4', 'boss', ...Object.values(GEAR).map((q) => q.icon)].map((q) => `survive/${q}.svg`) });

export default function survive(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : Math.round(ramp(lv, 48, 140) / 5) * 5;
  const me = { x: 0, y: 0, hp: 100, full: 100, safe: 0, face: 1, walk: 0 };
  const own = { egg: 1 };
  const cool = { egg: 0.3, bolt: 1, corn: 1, garlic: 0 };
  let foes = [];
  let shots = [];
  let gems = [];
  let bolts = [];
  let cards = null;
  let time = 0;
  let wait = 0;
  let bossAt = free ? 60 : goal * 0.6;
  let spin = 0;
  let exp = 0;
  let rank = 1;
  let kills = 0;
  let over = false;
  let origin = null; // 手指按下去的地方，當搖桿中心
  const floats = new Floats();
  const need = () => 4 + rank * 3 + Math.floor(rank ** 1.45);
  ctx.say(free ? '往哪裡走就好，武器會自己打。看你能撐幾秒。' : `往哪裡走就好，武器會自己打。撐過 ${goal} 秒就贏。`);

  const hard = () => (free ? 0.75 + time / 75 : ramp(lv, 0.7, 1.5) + (time / goal) * ramp(lv, 0.45, 1));
  const lvOf = (k) => own[k] || 0;
  const closest = (n = 1, far = 620) => foes.map((q) => [Math.hypot(q.x - me.x, q.y - me.y), q]).filter((q) => q[0] < far).sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]);

  function spawn(t, boss) {
    const a = r.range(0, TAU);
    const k = FOES[t];
    const h = hard();
    foes.push({ t, ...k, hp: k.hp * (0.65 + h * 0.5), v: k.v * r.range(0.9, 1.1) * (0.9 + Math.min(1.2, h) * 0.12), x: me.x + Math.cos(a) * 620, y: me.y + Math.sin(a) * 500, flash: 0, tick: 0, ...(boss ? { boss: true, hp: 70 + h * 75, v: 58, r: 62, hit: 22, w: 150 } : {}) });
    if (boss) { foes.at(-1).most = foes.at(-1).hp; ctx.audio.boom(); floats.add('獨角仙王來了！', 480, 220, '#FF9A8A', 48); }
  }
  function harm(q, n, push = 0) {
    if (q.dead) return;
    q.hp -= n;
    q.flash = 0.1;
    if (push && !q.boss) { const d = Math.hypot(q.x - me.x, q.y - me.y) || 1; q.x += ((q.x - me.x) / d) * push; q.y += ((q.y - me.y) / d) * push; }
    if (q.hp > 0) return;
    q.dead = true;
    kills++;
    if (kills === 300) ctx.event('swarm');
    if (kills % 2) ctx.audio.pop();
    ctx.fx.spray(q.x - me.x + W / 2, q.y - me.y + H / 2, q.boss ? 40 : 7, { color: ['#B9E08A', '#FFCF33', '#fff'], speed: q.boss ? 380 : 170 });
    const n2 = q.boss ? 14 : q.t === 3 ? 3 : 1;
    for (let i = 0; i < n2; i++) gems.push({ x: q.x + (n2 > 1 ? r.range(-40, 40) : 0), y: q.y + (n2 > 1 ? r.range(-40, 40) : 0), n: q.boss ? 3 : 1 });
  }
  function levelUp() {
    exp -= need();
    rank++;
    const pool = Object.keys(GEAR).filter((k) => lvOf(k) < MAX);
    ctx.audio.step();
    if (!pool.length) { me.hp = Math.min(me.full, me.hp + 20); return; }
    cards = r.shuffle(pool).slice(0, 3).map((k, i, all) => ({ k, x: 480 + (i - (all.length - 1) / 2) * 280 - 125, y: 210, w: 250, h: 320 }));
    ctx.keys.clear();
    origin = null;
  }
  function choose(k) {
    own[k] = lvOf(k) + 1;
    if (k === 'heart') { me.full += 25; me.hp = Math.min(me.full, me.hp + 45); }
    cards = null;
    ctx.audio.coin(4);
    ctx.fx.sparkle(480, 360, 8, 70);
    if (exp >= need()) levelUp();
  }
  const fire = (a, v, dmg, kind, pierce = 0) => shots.push({ x: me.x, y: me.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg, kind, pierce, t: 0, seen: new Set() });
  const garlicR = () => 74 + [0, 0, 22, 22, 46, 46, 60][lvOf('garlic')];
  function weapons(dt) {
    for (const k in cool) cool[k] -= dt;
    const e = lvOf('egg');
    if (cool.egg <= 0) {
      const to = closest(e >= 5 ? 3 : e >= 3 ? 2 : 1);
      if (to.length) { cool.egg = e >= 2 ? 0.42 : 0.6; for (const q of to) fire(Math.atan2(q.y - me.y, q.x - me.x), 560, e >= 4 ? 5 : 3, 'egg', e >= 6 ? 3 : 0); ctx.audio.tone({ f: 700, to: 420, t: 0.06, type: 'triangle', gain: 0.1 }); }
    }
    const b = lvOf('bolt');
    if (b && cool.bolt <= 0) {
      cool.bolt = b >= 3 ? 1 : 1.5;
      const seen = foes.filter((q) => Math.abs(q.x - me.x) < 460 && Math.abs(q.y - me.y) < 340);
      for (const q of r.shuffle(seen).slice(0, [0, 1, 2, 2, 3, 3, 5][b])) { bolts.push({ x: q.x, y: q.y, t: 0 }); harm(q, b >= 5 ? 16 : 9); }
      if (seen.length) ctx.audio.hit({ f: 900, q: 0.5, t: 0.16, gain: 0.3 });
    }
    const c = lvOf('corn');
    if (c && cool.corn <= 0) {
      cool.corn = [0, 2.4, 2.4, 1.8, 1.8, 1.8, 1.2][c];
      const n = c >= 5 ? 14 : c >= 2 ? 10 : 7;
      const o = r.range(0, TAU);
      for (let i = 0; i < n; i++) fire(o + (i / n) * TAU, 420, c >= 4 ? 6 : 3.5, 'corn', 1);
      ctx.audio.crumble();
    }
    const g = lvOf('garlic');
    if (g && cool.garlic <= 0) { cool.garlic = 0.35; for (const q of foes) if (Math.hypot(q.x - me.x, q.y - me.y) < garlicR() + q.r) { harm(q, [0, 0.9, 0.9, 1.7, 1.7, 2.7, 3.2][g]); if (g >= 6) q.slow = 0.5; } }
  }
  const blades = () => { const s = lvOf('spatula'); const n = [0, 1, 2, 2, 3, 3, 5][s]; const far = s >= 3 ? 128 : 98; return Array.from({ length: n }, (_, i) => { const a = spin + (i / n) * TAU; return { x: me.x + Math.cos(a) * far, y: me.y + Math.sin(a) * far, a }; }); };

  return {
    timed: true,
    css: 'default',
    keys: [...KEYS, 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Digit1', 'Digit2', 'Digit3'],
    key(c) { if (cards && c.startsWith('Digit')) { const q = cards[Number(c[5]) - 1]; if (q) choose(q.k); } },
    get state() { return { time, me, foes, own, kills }; },
    bot() {
      if (over) return null;
      if (cards) { const like = ['egg', 'garlic', 'spatula', 'bolt', 'corn', 'heart', 'shoe', 'magnet']; const q = [...cards].sort((a, b) => like.indexOf(a.k) - like.indexOf(b.k))[0]; return { hold: [], tap: [q.x + 120, q.y + 150] }; }
      // 八個方向裡挑最空、最靠近經驗的
      let best = [-1e9, 0, 0];
      for (let i = 0; i < 8; i++) {
        const [dx, dy] = [Math.cos((i * TAU) / 8), Math.sin((i * TAU) / 8)];
        let s = 0;
        for (const q of foes) for (const k of [40, 110]) { const d = Math.hypot(q.x - me.x - dx * k, q.y - me.y - dy * k) - q.r - 20; s -= 5200 / Math.max(8, d) ** 1.5; }
        let near = 1e9;
        for (const q of gems) near = Math.min(near, Math.hypot(q.x - me.x - dx * 60, q.y - me.y - dy * 60));
        s -= Math.min(600, near) * 0.05;
        if (s > best[0]) best = [s, dx, dy];
      }
      const hold = [];
      if (best[1] > 0.3) hold.push('ArrowRight'); if (best[1] < -0.3) hold.push('ArrowLeft');
      if (best[2] > 0.3) hold.push('ArrowDown'); if (best[2] < -0.3) hold.push('ArrowUp');
      return { hold };
    },
    down(p) {
      if (cards) { const q = cards.find((c) => p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h); if (q) choose(q.k); return; }
      origin = [p.x, p.y];
    },
    up() { origin = null; },
    update(dt, p) {
      floats.update(dt);
      if (cards || over) return;
      time += dt;
      const k = (...c) => (c.some((q) => ctx.keys.has(q)) ? 1 : 0);
      let [dx, dy] = [k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), k('ArrowDown', 'KeyS') - k('ArrowUp', 'KeyW')];
      if (!dx && !dy && origin && p.down) {
        const base = p.touch ? origin : [W / 2, H / 2]; // 手機當搖桿，滑鼠直接朝游標走
        [dx, dy] = [p.x - base[0], p.y - base[1]];
        if (Math.hypot(dx, dy) < 14) dx = dy = 0;
      }
      const d = Math.hypot(dx, dy);
      if (d) {
        const v = 165 * (1 + lvOf('shoe') * 0.1);
        me.x += (dx / d) * v * dt;
        me.y += (dy / d) * v * dt;
        me.walk += dt * 11;
        if (dx) me.face = Math.sign(dx);
      }
      me.safe = Math.max(0, me.safe - dt);
      spin += dt * 3.3;
      wait -= dt;
      if (wait <= 0 && foes.length < 130) {
        const h = hard();
        wait = 0.62 / h;
        const n = 1 + (r() < h - 0.9 ? 1 : 0) + (r() < h - 1.7 ? 1 : 0);
        for (let i = 0; i < n; i++) { const q = r(); spawn(h > 1 && q < 0.13 ? 3 : h > 0.95 && q < 0.33 ? 4 : h > 0.85 && q < 0.55 ? 2 : 1); }
      }
      if (time >= bossAt && (free || lv >= 3)) { spawn(3, true); bossAt = free ? bossAt + 60 : Infinity; }
      weapons(dt);
      const knives = blades();
      for (const q of foes) {
        const [ex, ey] = [me.x - q.x, me.y - q.y];
        const m = Math.hypot(ex, ey) || 1;
        const v = q.v * (q.slow > 0 ? 0.5 : 1);
        q.slow = Math.max(0, (q.slow || 0) - dt);
        q.x += (ex / m) * v * dt;
        q.y += (ey / m) * v * dt;
        q.face = Math.sign(ex);
        q.flash = Math.max(0, q.flash - dt);
        q.tick = Math.max(0, q.tick - dt);
        if (m > 1100) { const a = r.range(0, TAU); q.x = me.x + Math.cos(a) * 620; q.y = me.y + Math.sin(a) * 500; }
        if (!q.tick) for (const b of knives) if (Math.hypot(b.x - q.x, b.y - q.y) < q.r + 26) { q.tick = 0.4; harm(q, lvOf('spatula') >= 5 ? 9 : 5, 16); break; }
        if (!me.safe && !q.dead && m < q.r + 18) {
          me.hp -= q.hit;
          me.safe = 0.55;
          ctx.audio.hurt();
          floats.add(`-${q.hit}`, 480, 300, '#FF9A8A', 32);
          if (me.hp <= 0) { me.hp = 0; over = true; ctx.fail(free ? `被蟲蟲淹沒了，打倒 ${kills} 隻。` : `撐了 ${Math.floor(time)} 秒，還差 ${Math.ceil(goal - time)} 秒。`); return; }
        }
      }
      // 蟲互相推開，才不會疊成一團
      for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) {
        const [a, b] = [foes[i], foes[j]];
        const [sx, sy] = [b.x - a.x, b.y - a.y];
        const min = (a.r + b.r) * 0.8;
        if (Math.abs(sx) > min || Math.abs(sy) > min) continue;
        const m = Math.hypot(sx, sy) || 1;
        if (m > min) continue;
        const s = ((min - m) / m) * 0.25;
        if (!a.boss) { a.x -= sx * s; a.y -= sy * s; }
        if (!b.boss) { b.x += sx * s; b.y += sy * s; }
      }
      shots = shots.filter((s) => {
        s.t += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        for (const q of foes) {
          if (q.dead || s.seen.has(q) || Math.hypot(q.x - s.x, q.y - s.y) > q.r + 9) continue;
          s.seen.add(q);
          harm(q, s.dmg, 7);
          if (s.pierce-- <= 0) return false;
        }
        return s.t < 1.25;
      });
      foes = foes.filter((q) => !q.dead);
      bolts = bolts.filter((b) => (b.t += dt) < 0.25);
      const pull = 72 + lvOf('magnet') * 42;
      gems = gems.filter((q) => {
        const m = Math.hypot(me.x - q.x, me.y - q.y);
        if (m < pull) q.on = true;
        if (q.on) { const v = Math.min(m, 520 * dt); q.x += ((me.x - q.x) / (m || 1)) * v; q.y += ((me.y - q.y) / (m || 1)) * v; }
        if (m > 26) return true;
        exp += q.n;
        ctx.audio.tone({ f: 900 + exp * 25, t: 0.05, gain: 0.07 });
        return false;
      });
      if (gems.length > 220) gems.splice(0, gems.length - 220);
      if (exp >= need()) levelUp();
      if (free) ctx.score(Math.floor(time)); else ctx.setProgress(time / goal);
      if (time >= goal) { over = true; cards = null; for (const q of foes) harm(q, 1e6); foes = []; ctx.finish(`天亮了，蟲蟲都跑光。你打倒 ${kills} 隻。`); }
    },
    draw(g) {
      const bg = ctx.img('survive/bg.svg');
      const [ox, oy] = [W / 2 - me.x, H / 2 - me.y];
      const mod = (v) => ((v % 480) + 480) % 480;
      for (let x = mod(ox) - 480; x < W; x += 480) for (let y = mod(oy) - 480; y < H; y += 480) g.drawImage(bg, x, y, 481, 481);
      g.save();
      g.translate(ox, oy);
      if (lvOf('garlic')) { g.fillStyle = 'rgba(255,243,209,.28)'; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.beginPath(); g.arc(me.x, me.y, garlicR(), 0, TAU); g.fill(); g.stroke(); }
      for (const q of gems) { g.fillStyle = q.n > 1 ? '#FFCF33' : '#5CC3E8'; g.strokeStyle = '#12343B'; g.lineWidth = 3; g.beginPath(); g.moveTo(q.x, q.y - 11); g.lineTo(q.x + 8, q.y); g.lineTo(q.x, q.y + 11); g.lineTo(q.x - 8, q.y); g.closePath(); g.fill(); g.stroke(); }
      const list = [...foes].sort((a, b) => a.y - b.y);
      const hero = () => { if (!blink(me.safe, time)) pic(g, ctx.img('survive/hero.svg'), me.x, me.y - Math.abs(Math.sin(me.walk)) * 6, 70, { flip: me.face, a: Math.sin(me.walk) * 0.06 }); };
      let shown = false;
      for (const q of list) {
        if (!shown && q.y > me.y) { hero(); shown = true; }
        pic(g, ctx.img(q.boss ? 'survive/boss.svg' : `survive/foe-${q.t}.svg`), q.x, q.y - (q.flash ? 5 : 0), q.w * (q.flash ? 1.1 : 1), { flip: q.face < 0 ? -1 : 1, a: Math.sin(time * 9 + q.v) * 0.07 });
        if (q.boss) bar(g, q.x - 60, q.y - 100, 120, 16, q.hp / q.most, '#E8533F');
      }
      if (!shown) hero();
      for (const s of shots) pic(g, ctx.img(`survive/w-${s.kind}.svg`), s.x, s.y, s.kind === 'egg' ? 30 : 24, { a: s.t * 12 });
      for (const b of blades()) pic(g, ctx.img('survive/w-spatula.svg'), b.x, b.y, 62, { a: b.a + Math.PI / 2 });
      for (const b of bolts) { g.globalAlpha = 1 - b.t * 4; pic(g, ctx.img('survive/w-bolt.svg'), b.x, b.y - 40, 90); g.globalAlpha = 1; }
      g.restore();
      bar(g, 0, 0, W, 20, exp / need(), '#5CC3E8');
      bar(g, 20, 34, 250, 28, me.hp / me.full, me.hp / me.full < 0.3 ? '#E8533F' : '#6CBF4B');
      text(g, `${Math.ceil(me.hp)}`, 145, 49, { size: 20 });
      plate(g, 390, 30, 180, 46, free ? `${Math.floor(time)} 秒` : `還有 ${Math.max(0, Math.ceil(goal - time))} 秒`, { size: 25 });
      plate(g, 796, 30, 148, 42, `${kills} 隻`, { size: 24, fill: '#FFCF33' });
      Object.entries(own).forEach(([k, n], i) => { tile(g, 20 + i * 58, 660, 50, 50, '#FFFBEF', { r: 10, line: 3, shine: false }); pic(g, ctx.img(`survive/${GEAR[k].icon}.svg`), 45 + i * 58, 682, 36); text(g, `${n}`, 62 + i * 58, 700, { size: 20 }); });
      floats.draw(g);
      if (cards) {
        shade(g);
        text(g, '升級了，選一樣', 480, 150, { size: 50, fill: '#FFCF33' });
        cards.forEach((c, i) => {
          const q = GEAR[c.k];
          const n = lvOf(c.k);
          tile(g, c.x, c.y, c.w, c.h, '#FFF3D1', { r: 20, line: 6, shine: false });
          pic(g, ctx.img(`survive/${q.icon}.svg`), c.x + 125, c.y + 86, 116);
          text(g, q.name, c.x + 125, c.y + 176, { size: 36, fill: '#12343B', line: null });
          text(g, n ? `第 ${n + 1} 級` : '新的！', c.x + 125, c.y + 216, { size: 25, fill: n ? '#2F8F83' : '#E8533F', line: null });
          const t = q.tip[n];
          (t.length > 9 ? [t.slice(0, Math.ceil(t.length / 2)), t.slice(Math.ceil(t.length / 2))] : [t]).forEach((s, j) => text(g, s, c.x + 125, c.y + 256 + j * 30, { size: 24, fill: '#12343B', line: null }));
          if (!ctx.narrow) text(g, `${i + 1}`, c.x + 26, c.y + 28, { size: 22, fill: '#8A9DA2', line: null });
        });
      }
    },
  };
}
