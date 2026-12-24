import { ARROWS, INK, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { blink, safest } from '../js/core/arcade.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [X0, X1, Y0, Y1] = [46, 914, 120, 676];
const SPEED = 270;
const LOUD = 128; // 叫一聲傳多遠
const PLACES = [[250, 260], [710, 260], [480, 420], [250, 560], [710, 560], [480, 200], [120, 410], [840, 410], [480, 620]];
export const needs = () => ({ assets: ['bg', 'dog', 'bark', 'bat', 'catcher', 'bin', 'bin-open', 'bush', 'planter', 'bone', ...[1, 2, 3, 4].flatMap((i) => [`walker-${i}`, `scared-${i}`])].map((q) => `dog/${q}.svg`) });

export default function dog(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 16, 72) * 10;
  const floats = new Floats();
  const spots = r.shuffle(PLACES);
  const planters = spots.slice(0, 2 + (lv > 4)).map(([x, y]) => ({ x, y, r: 56 }));
  const bushes = spots.slice(3, 5).map(([x, y]) => ({ x, y }));
  const bins = spots.slice(5, 8).map(([x, y]) => ({ x, y, k: 0, open: 0 }));
  const me = { x: 480, y: 330, tx: 480, ty: 330, face: 1, bark: 0, cool: 0, safe: 1.5, fast: 0, hide: 0, step: 0 };
  let people = [];
  let catchers = [];
  let bones = [];
  let score = 0;
  let lives = LIVES;
  let clock = 0;
  let next = 0.4;
  let call = 9; // 多久後下一位捕狗員來
  let over = false;
  const hard = () => (free ? Math.min(13, score / 70 + clock / 40) : lv);
  const crew = () => Math.min(5, 1 + Math.floor(hard() / 4) + (clock > 60) + (free && clock > 110));
  ctx.say('走過去，點一下就吠。一次嚇到愈多人分數愈高；拿掃把的大叔別惹，會被追。');

  function gate() { const s = r.int(0, 3); return s === 0 ? { x: -40, y: r.range(Y0, Y1) } : s === 1 ? { x: W + 40, y: r.range(Y0, Y1) } : s === 2 ? { x: r.range(X0, X1), y: 60 } : { x: r.range(X0, X1), y: H + 60 }; }
  const somewhere = () => ({ x: r.range(X0 + 40, X1 - 40), y: r.range(Y0 + 40, Y1 - 40) });
  function earn(n, words, x, y) {
    score += n;
    floats.add(`${words}+${n}`, clamp(x, 170, 790), Math.max(150, y - 70), '#FFCF33', 30 + Math.min(20, n / 4));
    ctx.audio.coin(Math.min(12, n / 10));
    if (free) ctx.score(score);
    else ctx.setProgress(score / goal);
    if (score >= goal && !over) { over = true; ctx.finish('整座公園都知道這裡誰是老大。汪！'); }
  }
  function bark() {
    if (over || me.cool > 0) return;
    me.cool = 0.62;
    me.bark = 0.3;
    me.hide = 0;
    for (const f of [620, 880]) ctx.audio.tone({ f, to: f * 0.55, t: 0.09, type: 'square', gain: 0.22, delay: f === 880 ? 0.1 : 0 });
    for (const k of [0.5, 0.8, 1]) ctx.fx.add({ x: me.x, y: me.y, r: LOUD * k, life: 0.35, color: '#FFCF33', kind: 'ring' });
    const heard = (q) => Math.hypot(q.x - me.x, q.y - me.y) < LOUD;
    const shy = people.filter((q) => !q.bat && !q.run && heard(q));
    for (const q of shy) { q.run = 1; const a = Math.atan2(q.y - me.y, q.x - me.x); q.vx = Math.cos(a) * 330; q.vy = Math.sin(a) * 330; }
    if (shy.length) {
      if (shy.length >= 4) ctx.event('loud');
      const n = shy.length;
      earn(n * (n + 1) * 5, n > 1 ? `嚇到 ${n} 個！` : '', me.x, me.y);
      if (over) return;
    }
    for (const q of people) if (q.bat && heard(q) && !q.mad) { q.mad = 4.2; floats.add('你別跑！', q.x, q.y - 80, '#FF9A8A', 32); }
    for (const q of catchers) if (heard(q) && q.brave <= 0) { q.stun = 1.1; q.brave = 3; }
  }
  function caught(words) {
    lives--;
    me.safe = 2.2;
    ctx.audio.hurt();
    floats.add(words, me.x, me.y - 80, '#FF9A8A', 42);
    for (const q of [...catchers, ...people]) { q.mad = 0; if (catchers.includes(q)) { q.stun = 1.6; const a = Math.atan2(q.y - me.y, q.x - me.x); q.x += Math.cos(a) * 60; q.y += Math.sin(a) * 60; } }
    if (!lives) { over = true; ctx.fail(free ? '被抱回家洗澡了。' : `拿到 ${score} 分，還差 ${goal - score} 分。被追的時候躲進樹叢。`); }
  }
  function walk(q, tx, ty, v, dt) {
    const d = Math.hypot(tx - q.x, ty - q.y);
    if (d > 2) { q.x += ((tx - q.x) / d) * Math.min(d, v * dt); q.y += ((ty - q.y) / d) * Math.min(d, v * dt); if (Math.abs(tx - q.x) > 6) q.face = Math.sign(tx - q.x); }
    round(q);
    return d;
  }
  // 花圃繞過去：推出去再順著邊滑一點
  function round(q) {
    for (const o of planters) {
      const d = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      if (d >= o.r + 20) continue;
      const [nx, ny] = [(q.x - o.x) / d, (q.y - o.y) / d];
      q.x = o.x + nx * (o.r + 20) - ny * 1.6;
      q.y = o.y + ny * (o.r + 20) + nx * 1.6;
    }
  }
  return {
    timed: true,
    keys: ['Space', ...Object.keys(ARROWS)],
    key(c) { if (c === 'Space') bark(); },
    down(p) { me.tx = p.x; me.ty = p.y; me.keys = false; },
    move(p) { me.tx = p.x; me.ty = p.y; me.keys = false; },
    up() { bark(); },
    bot() {
      if (over) return null;
      const foes = [...catchers.filter((q) => q.stun <= 0.2), ...people.filter((q) => q.mad)];
      const threats = foes.map((q) => { const d = Math.hypot(me.x - q.x, me.y - q.y) || 1; const v = q.mad ? 190 : 150; return { x: q.x, y: q.y, vx: ((me.x - q.x) / d) * v, vy: ((me.y - q.y) / d) * v, r: 40 }; });
      const shy = people.filter((q) => !q.bat && !q.run && q.x > 0 && q.x < W && q.y > 90 && q.y < H);
      const bats = people.filter((q) => q.bat && !q.mad);
      const close = (q, d = LOUD - 14) => Math.hypot(q.x - me.x, q.y - me.y) < d;
      if (me.cool <= 0 && !bats.some((q) => close(q, LOUD + 6)) && shy.some((q) => close(q))) return { tap: [me.tx, me.ty] };
      const want = shy.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] || { x: 480, y: 400 };
      const tos = [me, want];
      for (let i = 0; i < 16; i++) for (const d of [70, 150]) tos.push({ x: clamp(me.x + Math.cos((i / 16) * TAU) * d, X0 + 20, X1 - 20), y: clamp(me.y + Math.sin((i / 16) * TAU) * d, Y0 + 20, Y1 - 20) });
      const wall = (q) => Math.max(0, 130 - Math.min(q.x - X0, X1 - q.x, q.y - Y0, Y1 - q.y));
      const at = safest(me, tos, threats, { speed: SPEED, r: 16, room: 70, span: 1.1, prefer: (q) => -Math.hypot(q.x - want.x, q.y - want.y) * 0.5 - (threats.length ? 0 : bats.reduce((s, o) => s + Math.max(0, 150 - Math.hypot(o.x - q.x, o.y - q.y)), 0)) - wall(q) * (threats.length ? 0.7 : 0.1) - planters.reduce((s, o) => s + Math.max(0, 80 - Math.hypot(o.x - q.x, o.y - q.y)), 0) * 3 });
      return { move: [at.x, at.y] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const h = hard();
      for (const k of ['bark', 'cool', 'safe', 'fast']) me[k] = Math.max(0, me[k] - dt);
      let [dx, dy] = [0, 0];
      for (const c of ctx.keys) if (ARROWS[c]) { dx += ARROWS[c][0]; dy += ARROWS[c][1]; }
      if (dx || dy) { me.tx = me.x + dx * 60; me.ty = me.y + dy * 60; me.keys = true; } else if (me.keys) { me.tx = me.x; me.ty = me.y; }
      const [ox, oy] = [me.x, me.y];
      walk(me, clamp(me.tx, X0, X1), clamp(me.ty, Y0, Y1), SPEED * (me.fast ? 1.4 : 1), dt);
      if (Math.hypot(me.x - ox, me.y - oy) > 0.5) me.step += dt * 14;
      // 躲進樹叢
      me.hide = bushes.some((b) => Math.hypot(b.x - me.x, b.y - me.y) < 46) ? me.hide + dt : 0;
      const hidden = me.hide > 0.35;
      // 翻垃圾桶
      for (const b of bins) {
        if (b.open > 0) { b.open -= dt; continue; }
        if (Math.hypot(b.x - me.x, b.y - me.y) < 62) {
          b.k += dt / 0.95;
          if (Math.random() < dt * 14) { ctx.audio.crumble(); ctx.fx.spray(b.x, b.y - 30, 2, { color: ['#FFCF33', '#C98B4E', '#fff'], speed: 170, up: 90, kind: 'chip', r: 6 }); }
          if (b.k >= 1) {
            b.k = 0;
            b.open = 16;
            if (r() < 0.5) bones.push({ x: clamp(b.x + r.range(-70, 70), X0, X1), y: clamp(b.y + 60, Y0, Y1), t: 9 });
            earn(30, '翻到了！', b.x, b.y);
            if (over) return;
          }
        } else b.k = Math.max(0, b.k - dt);
      }
      bones = bones.filter((b) => { b.t -= dt; if (Math.hypot(b.x - me.x, b.y - me.y) > 44) return b.t > 0; me.fast = 5; ctx.audio.step(); floats.add('骨頭！跑好快', b.x, b.y - 40, '#fff', 30); return false; });
      next -= dt;
      if (next <= 0 && people.length < 11) {
        next = people.length < 4 ? 0.25 : r.range(0.5, 1.3);
        const at = gate();
        const n = r() < 0.35 ? r.int(2, 3) : 1;
        const to = somewhere();
        for (let i = 0; i < n; i++) people.push({ ...at, x: at.x + i * 34, to: { x: to.x + i * 58, y: to.y + (i % 2) * 26 }, bat: n === 1 && h >= 1 && r() < Math.min(0.34, 0.12 + h * 0.022), k: r.int(1, 4), v: r.range(62, 104), left: r.int(2, 4), pause: 0, face: 1, mad: 0, id: r() * 9 });
      }
      for (const q of people) {
        if (q.run) { q.x += q.vx * dt; q.y += q.vy * dt; q.run += dt; q.gone = q.run > 3; continue; }
        if (q.mad > 0) {
          q.mad = Math.max(0, q.mad - dt * (hidden ? 3 : 1));
          walk(q, me.x, me.y, ramp(Math.min(9, h), 165, 212), dt);
          if (Math.hypot(q.x - me.x, q.y - me.y) < 42 && !me.safe) { caught('被掃把打到！'); if (over) return; }
          continue;
        }
        if (q.pause > 0) { q.pause -= dt; continue; }
        if (walk(q, q.to.x, q.to.y, q.v, dt) < 8) {
          if (--q.left > 0) { q.to = somewhere(); q.pause = r.range(0.3, 1.6); } else if (q.left === 0) q.to = gate(); else q.gone = true;
        }
      }
      people = people.filter((q) => !q.gone);
      call -= dt;
      if (call <= 0 && catchers.length < crew()) { call = 9; catchers.push({ ...gate(), stun: 0, brave: 0, face: 1, to: somewhere(), mad: 0 }); floats.add('捕狗員來了！', 480, 180, '#FF9A8A', 40); ctx.audio.thud(); }
      for (const q of catchers) {
        q.brave = Math.max(0, q.brave - dt);
        q.stun = Math.max(0, q.stun - dt);
        if (q.stun) continue;
        q.see = !hidden;
        if (q.see) walk(q, me.x, me.y, ramp(Math.min(9, h), 105, 158) * (1 + Math.max(0, h - 9) * 0.04), dt);
        else if (walk(q, q.to.x, q.to.y, 80, dt) < 10) q.to = somewhere();
        for (const o of catchers) if (o !== q) { const d = Math.hypot(o.x - q.x, o.y - q.y) || 1; if (d < 80) { q.x += ((q.x - o.x) / d) * 50 * dt; q.y += ((q.y - o.y) / d) * 50 * dt; } }
        if (Math.hypot(q.x - me.x, q.y - me.y) < 48 && !me.safe && !hidden) { caught('被網子罩住了！'); if (over) return; }
      }
      // 躲太久，捕狗員會過來撥樹叢
      if (me.hide > 4) { me.hide = 0; floats.add('被發現了！', me.x, me.y - 70, '#FF9A8A', 32); const b = bushes.find((k) => Math.hypot(k.x - me.x, k.y - me.y) < 60); if (b) Object.assign(b, somewhere()); }
    },
    draw(g) {
      g.drawImage(ctx.img('dog/bg.svg'), 0, 0, W, H);
      for (const o of planters) pic(g, ctx.img('dog/planter.svg'), o.x, o.y, 136);
      const s = ctx.narrow ? 1.18 : 1;
      const list = [
        ...bins.map((b) => ({ y: b.y, go: () => {
          pic(g, ctx.img(b.open > 0 ? 'dog/bin-open.svg' : 'dog/bin.svg'), b.x, b.y - 34, 80 * s, { a: b.k ? Math.sin(clock * 50) * 0.08 : 0 });
          if (b.k > 0) bar(g, b.x - 40, b.y - 104, 80, 18, b.k, '#FFCF33');
        } })),
        ...bones.map((b) => ({ y: b.y, go: () => pic(g, ctx.img('dog/bone.svg'), b.x, b.y + Math.sin(clock * 5) * 4, 56 * s) })),
        ...people.map((q) => ({ y: q.y, go: () => {
          shadow(g, q.x, q.y, 26);
          const up = q.run ? Math.abs(Math.sin(q.run * 16)) * 26 : Math.abs(Math.sin((clock + q.id) * 7)) * 5;
          pic(g, ctx.img(q.bat ? 'dog/bat.svg' : `dog/${q.run ? 'scared' : 'walker'}-${q.k}.svg`), q.x, q.y - 52 * s - up, 88 * s, { flip: q.face });
          if (q.mad) text(g, '怒', q.x, q.y - 128, { size: 32, fill: '#E8533F', line: '#fff' });
        } })),
        ...catchers.map((q) => ({ y: q.y, go: () => {
          shadow(g, q.x, q.y, 30);
          pic(g, ctx.img('dog/catcher.svg'), q.x, q.y - 56 * s - Math.abs(Math.sin(clock * 9)) * 5, 108 * s, { flip: q.face, a: q.stun ? Math.sin(clock * 40) * 0.06 : 0 });
          text(g, q.stun ? '…' : q.see ? '！' : '？', q.x, q.y - 132, { size: 34, fill: q.see ? '#E8533F' : '#fff', line: q.see ? '#fff' : INK });
        } })),
        { y: me.y, go: () => {
          shadow(g, me.x, me.y, 28);
          if (blink(me.safe, clock)) return;
          pic(g, ctx.img(me.bark ? 'dog/bark.svg' : 'dog/dog.svg'), me.x, me.y - 32 * s - Math.abs(Math.sin(me.step)) * 7, (me.bark ? 104 : 88) * s, { flip: me.face });
        } },
        ...bushes.map((b) => ({ y: b.y + 44, go: () => { const inside = Math.hypot(b.x - me.x, b.y - me.y) < 60; g.globalAlpha = inside ? 0.72 : 1; pic(g, ctx.img('dog/bush.svg'), b.x, b.y - 6, 160, { a: inside ? Math.sin(clock * 12) * 0.03 : 0 }); g.globalAlpha = 1; } })),
      ].sort((a, b) => a.y - b.y);
      if (!over && me.cool <= 0) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 4; g.setLineDash([10, 12]); g.beginPath(); g.arc(me.x, me.y, LOUD, 0, TAU); g.stroke(); g.setLineDash([]); }
      for (const q of list) q.go();
      if (me.hide > 0.35) text(g, '躲好了', me.x, me.y - 100, { size: 26 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 360, 14, 240, 46, free ? `${score} 分` : `${score} / ${goal} 分`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
