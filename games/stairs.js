import { Scene } from '../js/core/scene.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

// goal：要下幾層；kinds：除了普通地板還會出現什麼
const LEVELS = [
  { goal: 25, kinds: ['belt'] }, { goal: 28, kinds: ['belt', 'spring'] }, { goal: 32, kinds: ['spike'] },
  { goal: 36, kinds: ['spike', 'crumble'] }, { goal: 40, kinds: ['spike', 'belt', 'spring'] },
  { goal: 44, kinds: ['spike', 'crumble', 'belt'] }, { goal: 48, kinds: ['spike', 'crumble', 'spring', 'belt'] },
  { goal: 52, kinds: ['spike', 'spike', 'crumble', 'belt', 'spring'] }, { goal: 56, kinds: ['spike', 'spike', 'crumble', 'belt', 'spring'] }, { goal: 60, kinds: ['spike', 'spike', 'crumble', 'crumble', 'belt', 'spring'] },
];
const L = 180;
const R = 780;
const TOP = 54; // 天花板尖刺的下緣
const GAP = 112;
const G = 1700;
const SIZE = 66;
const LIVES = 5;

export const needs = () => ({ assets: ['stairs/bg.svg', 'onestroke/chick.svg'] });

export default function stairs(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const { goal, kinds } = free ? { goal: Infinity, kinds: ['spike', 'crumble', 'belt', 'spring'] } : LEVELS[lv];
  // 無限模式愈深愈難
  const hard = () => (free ? Math.min(9, deep / 9) : lv);
  const speed = () => ramp(hard(), 82, 150) + (free ? Math.min(90, Math.max(0, deep - 80) * 0.6) : 0);
  const plats = [{ i: 0, x: 380, w: 200, y: 300, kind: 'floor', t: 0 }];
  const chick = { x: 480, y: 300, vy: 0, on: plats[0], face: 1, hurt: 0, squash: 0, pass: null };
  const floats = new Floats();
  let cam = 0;
  let life = LIVES;
  let deep = 0;
  let clock = 0;
  let mouse = true;
  let over = false;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('stairs/bg.svg'), 0, 0, W, H));
  ctx.say(`一層一層往下跳${free ? '，看能到地下幾層' : ` ${goal} 層`}。小雞會跟著游標走，也可以用左右鍵。`);

  function grow() {
    while (plats.at(-1).y - cam < H + 200 && plats.at(-1).i < goal) {
      const p = plats.at(-1);
      const i = p.i + 1;
      if (i === goal) { plats.push({ i, x: L, w: R - L, y: p.y + GAP + 20, kind: 'goal', t: 0 }); return; }
      const w = ramp(hard(), 180, 128) * r.range(0.85, 1.15);
      const odd = kinds.length ? ramp(hard(), 0.3, 0.55) : 0;
      // 和上一層錯開，但不會遠到走不過去
      const mid = p.x + p.w / 2;
      let x = mid + (r() < 0.5 ? -1 : 1) * r.range(90, 250) - w / 2;
      if (x < L + 8 || x + w > R - 8) x = 2 * mid - x - w;
      // 尖刺不連續出現，彈簧也不接在尖刺後面
      const kind = p.kind === 'floor' && r() < odd ? r.pick(kinds) : 'floor';
      plats.push({ i, x: clamp(x, L + 8, R - 8 - w), w, y: p.y + GAP, kind, dir: r() < 0.5 ? -1 : 1, t: 0 });
    }
  }
  grow();

  function harm(words) {
    if (chick.hurt > 0 || over) return;
    life--;
    chick.hurt = 1.1;
    ctx.audio.hurt();
    ctx.fx.spray(chick.x, chick.y - cam - 30, 10, { color: ['#FFCF33', '#FFF3D1'], speed: 220, kind: 'chip', r: 7 });
    if (life <= 0) lose(words);
  }
  function lose(words) {
    if (over) return;
    over = true;
    chick.on = null;
    chick.vy = -520;
    ctx.fail(free ? `${words}。` : `${words}，下到第 ${deep} 層。`);
  }
  function land(p) {
    chick.on = p;
    chick.y = p.y;
    chick.vy = 0;
    chick.squash = 1;
    p.t = 0;
    if (p.i > deep) {
      if (Math.floor(p.i / 10) > Math.floor(deep / 10) && life < LIVES) { life++; floats.add('補一顆心', chick.x, chick.y - cam - 80, '#F2789F'); }
      deep = p.i;
      ctx.setProgress(deep / goal);
      if (free) ctx.score(deep);
    }
    if (p.kind === 'goal') {
      over = true;
      ctx.setProgress(1);
      ctx.fx.sparkle(chick.x, chick.y - cam - 40, 10, 90);
      ctx.finish('小雞平安到底層了。');
    } else if (p.kind === 'spike') harm('被尖刺扎到');
    else if (p.kind === 'spring') { chick.on = null; chick.vy = -620; p.t = 1; ctx.audio.pluck(); } else ctx.audio.thud();
  }

  return {
    get state() { return { chick, plats, cam, deep, L, R, over }; },
    timed: true,
    css: 'none',
    keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    key() { mouse = false; },
    move() { mouse = true; },
    down() { mouse = true; },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      chick.hurt = Math.max(0, chick.hurt - dt);
      chick.squash = Math.max(0, chick.squash - dt * 5);
      for (const q of plats) if (q.kind === 'spring') q.t = Math.max(0, q.t - dt * 4);
      if (over) { if (life <= 0 || chick.y - cam > H) { chick.vy += G * dt; chick.y += chick.vy * dt; } return; }
      cam += speed() * dt;
      grow();
      let go = 0;
      if (mouse) {
        const d = p.x - chick.x;
        if (p.touch ? p.down : p.inside) go = Math.abs(d) < 8 ? 0 : clamp(d / 30, -1, 1);
      } else {
        go = Number(ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) - Number(ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA'));
      }
      if (go) chick.face = Math.sign(go);
      let vx = go * 350;
      if (chick.on?.kind === 'belt') vx += chick.on.dir * 130;
      chick.x = clamp(chick.x + vx * dt, L + 28, R - 28);
      chick.walk = go ? (chick.walk || 0) + dt * 14 : 0;

      const on = chick.on;
      if (on) {
        if (on.kind === 'crumble') {
          on.t += dt;
          if (on.t > 0.4) {
            on.gone = true;
            chick.on = null;
            chick.vy = 0;
            ctx.audio.crumble();
            ctx.fx.spray(on.x + on.w / 2, on.y - cam, 14, { color: ['#C98B4E', '#E8B77D'], speed: 200, kind: 'chip', r: 9 });
          }
        }
        if (chick.x < on.x - 14 || chick.x > on.x + on.w + 14) chick.on = null;
      }
      if (!chick.on) {
        const before = chick.y;
        chick.vy = Math.min(900, chick.vy + G * dt);
        chick.y += chick.vy * dt;
        if (chick.vy >= 0) {
          const hit = plats.find((q) => !q.gone && q !== chick.pass && before <= q.y + 1 && chick.y >= q.y && chick.x > q.x - 14 && chick.x < q.x + q.w + 14);
          if (hit) land(hit);
        }
      }
      if (over) return;
      if (chick.y - cam - SIZE < TOP) {
        // 撞到天花板：扣一顆心，直接穿過腳下那層往下掉
        if (chick.on) chick.pass = chick.on;
        chick.on = null;
        chick.vy = Math.max(chick.vy, 160);
        harm('被天花板刺到');
      } else if (chick.y - cam > H + SIZE) {
        life = 0;
        ctx.audio.hurt();
        lose('踩空掉下去了');
      }
      while (plats[0].y - cam < 10) plats.shift();
    },
    draw(g) {
      scene.draw(g);
      g.save();
      g.beginPath();
      g.rect(L, 0, R - L, H);
      g.clip();
      for (const q of plats) if (!q.gone) slab(g, q, q.y - cam);
      // 天花板尖刺
      g.fillStyle = '#8FA7AD';
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.fillRect(L, 0, R - L, 26);
      g.beginPath();
      for (let x = L; x < R; x += 30) { g.moveTo(x, 26); g.lineTo(x + 15, TOP); g.lineTo(x + 30, 26); }
      g.fill();
      g.stroke();
      g.restore();
      bird(g);
      hearts(g, 26, 34, life, LIVES, 30);
      plate(g, 800, 14, 144, 44, free ? `${deep} 層` : `${deep} / ${goal} 層`, { size: 24 });
      floats.draw(g);
    },
  };

  function bird(g) {
    if (chick.hurt > 0 && Math.floor(clock * 14) % 2 && !over) return;
    const y = chick.y - cam;
    const s = 1 - chick.squash * 0.18;
    g.save();
    g.translate(chick.x, y);
    if (life <= 0) g.rotate(clock * 5);
    else if (chick.walk) g.rotate(Math.sin(chick.walk) * 0.12);
    g.scale(chick.face * (2 - s), s * (chick.on ? 1 : 1.06));
    g.drawImage(ctx.img('onestroke/chick.svg'), -SIZE / 2, -SIZE + 4, SIZE, SIZE);
    g.restore();
  }

  function slab(g, q, y) {
    const { x, w, kind } = q;
    g.lineWidth = 4;
    g.strokeStyle = '#12343B';
    g.lineJoin = 'round';
    if (kind === 'spike') {
      g.fillStyle = '#DCE6E8';
      g.beginPath();
      const n = Math.max(3, Math.round(w / 22));
      for (let i = 0; i < n; i++) { g.moveTo(x + (i * w) / n, y + 6); g.lineTo(x + ((i + 0.5) * w) / n, y - 14); g.lineTo(x + ((i + 1) * w) / n, y + 6); }
      g.fill();
      g.stroke();
    }
    const shake = kind === 'crumble' && chick.on === q ? Math.sin(clock * 70) * 3 : 0;
    const top = kind === 'spring' ? y + 8 - q.t * 8 : y;
    if (kind === 'spring') {
      g.beginPath();
      for (let i = 0; i <= 10; i++) g.lineTo(x + 20 + (i * (w - 40)) / 10, i % 2 ? y + 22 : top + 6);
      g.stroke();
    }
    g.fillStyle = { floor: '#6CBF4B', goal: '#FFCF33', spike: '#8FA7AD', belt: '#5CC3E8', spring: '#F2789F', crumble: '#E8B77D' }[kind];
    g.beginPath();
    g.roundRect(x + shake, top, w, kind === 'spring' ? 12 : 22, 8);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.fillRect(x + 10 + shake, top + 4, w - 20, 4);
    if (kind === 'belt') {
      g.save();
      g.beginPath();
      g.rect(x + 4, y + 2, w - 8, 18);
      g.clip();
      g.lineWidth = 5;
      g.strokeStyle = '#fff';
      const off = ((clock * 90 * q.dir) % 32 + 32) % 32;
      g.beginPath();
      for (let k = x - 32 + off; k < x + w + 32; k += 32) { g.moveTo(k - 5 * q.dir, y + 5); g.lineTo(k + 5 * q.dir, y + 11); g.lineTo(k - 5 * q.dir, y + 17); }
      g.stroke();
      g.restore();
    }
    if (kind === 'crumble') {
      g.lineWidth = 3;
      g.beginPath();
      for (const k of [0.3, 0.62]) { g.moveTo(x + w * k + shake, y + 3); g.lineTo(x + w * k + 8 + shake, y + 11); g.lineTo(x + w * k + shake, y + 20); }
      g.stroke();
    }
  }
}
