import { Scene } from '../js/core/scene.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, TAU, W, H } from '../js/core/util.js';

// 1～3 要打幾下，# 打不壞，. 是空的。每排 14 塊
const LEVELS = [
  ['11111111111111', '11111111111111', '11111111111111'],
  ['..1111..1111..', '.111111111111.', '.111111111111.', '...11111111...', '.....1111.....'],
  ['11.11.22.11.11', '11.11.22.11.11', '11.11.22.11.11', '11.11.22.11.11'],
  ['22222222222222', '1.1.1.1.1.1.1.', '.1.1.1.1.1.1.1', '1.1.1.1.1.1.1.', '11111111111111'],
  ['......22......', '....112211....', '..1111221111..', '11111122111111', '#....1111....#'],
  ['11111111111111', '#1#1#1##1#1#1#', '22222222222222', '11111111111111', '..11......11..'],
  ['3............3', '.3..........3.', '..3222222223..', '..2111111112..', '..2111111112..', '..2222222222..'],
  ['##..222222..##', '11..222222..11', '11..333333..11', '11..222222..11', '111111##111111'],
  ['32323232323232', '1.1.1.##.1.1.1', '22222222222222', '.1.1.1..1.1.1.', '11111111111111', '#..#......#..#'],
  ['33333333333333', '2#22#2222#22#2', '22222222222222', '1#11#1111#11#1', '11111111111111', '33..33..33..33'],
];
const BW = 60;
const BH = 28;
const X0 = 60;
const Y0 = 92;
const L = 34;
const R = 926;
const TOP = 62;
const PY = 664;
const BALL = 11;
const LIVES = 3;
const COLORS = ['#F2789F', '#FFCF33', '#6CBF4B', '#5CC3E8', '#B497D6', '#FF9F4A'];
const GIFTS = { wide: '板子變寬', multi: '多兩顆球', slow: '球變慢', fire: '火球', heart: '多一條命' };

export const needs = () => ({ assets: ['bg', 'wide', 'multi', 'slow', 'fire', 'heart'].map((n) => `bricks/${n}.svg`) });

export default function bricks(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  let wave = 0;
  let broken = 0;
  const base = () => (free ? Math.min(760, 420 + wave * 28) : ramp(lv, 400, 560));
  const wide = ramp(lv, 150, 118);
  const list = [];
  const build = (n) => LEVELS[n].forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') list.push({ x: X0 + x * BW, y: Y0 + y * (BH + 4), hp: ch === '#' ? 99 : Number(ch), max: ch === '#' ? 99 : Number(ch), color: COLORS[y % 6], hit: 0 });
  }));
  build(free ? 0 : lv);
  let total = list.filter((b) => b.max < 99).length;
  const pad = { x: 480, w: wide, long: 0, kick: 0 };
  const balls = [];
  const gifts = [];
  const floats = new Floats();
  let life = LIVES;
  let slow = 0;
  let fire = 0;
  let combo = 0;
  let mouse = true;
  let held = false; // 開始遊戲的那一下不算發球
  let over = false;
  let clock = 0;
  let dry = 0; // 多久沒打到磚塊
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('bricks/bg.svg'), 0, 0, W, H));
  const tip = '移動板子接球，按一下發球。打到板子邊邊，球會斜得比較多。';
  ctx.say(free ? `${tip}打光一面牆就換下一面。` : tip);
  const serve = () => balls.push({ x: pad.x, y: PY - 24, vx: 0, vy: 0, stuck: true, trail: [] });
  serve();

  const left = () => list.filter((b) => b.max < 99).length;
  function launch() {
    if (over) return;
    for (const b of balls) if (b.stuck) { const a = -Math.PI / 2 + r.range(-0.35, 0.35); Object.assign(b, { stuck: false, vx: Math.cos(a), vy: Math.sin(a) }); ctx.audio.pluck(); }
  }
  function take(kind) {
    ctx.audio.coin(5);
    floats.add(GIFTS[kind], clamp(pad.x, 120, 840), PY - 50, '#FFCF33', 32);
    if (kind === 'wide') pad.long = 12;
    if (kind === 'slow') slow = 8;
    if (kind === 'fire') fire = 6;
    if (kind === 'heart') life = Math.min(5, life + 1);
    if (kind === 'multi') {
      const b = balls.find((q) => !q.stuck) || balls[0];
      if (b.stuck) launch();
      const a = Math.atan2(b.vy, b.vx);
      for (const d of [-0.45, 0.45]) balls.push({ x: b.x, y: b.y, vx: Math.cos(a + d), vy: Math.sin(a + d), stuck: false, trail: [] });
    }
  }
  function smash(b) {
    b.hit = 1;
    if (b.max === 99) { ctx.audio.hit({ f: 2600, q: 5, t: 0.06, gain: 0.35 }); return; } // 打到鐵塊不算有進展
    dry = 0;
    b.hp -= fire ? 3 : 1;
    combo++;
    ctx.audio.tone({ f: 420 * 2 ** (Math.min(combo, 24) / 12), t: 0.07, gain: 0.2, type: 'triangle' });
    if (b.hp > 0) return;
    list.splice(list.indexOf(b), 1);
    const [x, y] = [b.x + BW / 2, b.y + BH / 2];
    ctx.audio.crumble();
    ctx.fx.spray(x, y, 9, { color: [b.color, '#fff'], speed: 220, kind: 'chip', r: 8 });
    if (combo > 0 && combo % 10 === 0) floats.add(`連打 ${combo} 塊`, clamp(x, 120, 840), y, '#FFCF33', 34);
    ctx.setProgress(1 - left() / total);
    if (free) ctx.score(++broken);
    if (!left() && free) {
      wave++;
      list.length = balls.length = gifts.length = 0;
      build(wave % LEVELS.length);
      total = left();
      fire = 0;
      life = Math.min(5, life + 1);
      serve();
      ctx.audio.step();
      floats.add(`第 ${wave + 1} 面牆，多一條命`, 480, 420, '#FFCF33', 46);
      return;
    }
    if (!left()) { over = true; ctx.finish('磚塊全部打光了。'); return; }
    if (r() < 0.16 && gifts.length < 3) {
      const pool = ['wide', 'wide', 'multi', 'multi', 'slow', 'fire'];
      if (life < LIVES) pool.push('heart');
      gifts.push({ kind: r.pick(pool), x, y });
    }
  }
  function step(b, d) {
    b.x += b.vx * d;
    b.y += b.vy * d;
    const wall = () => ctx.audio.hit({ f: 900, t: 0.03, gain: 0.2 });
    if (b.x < L + BALL) { b.x = L + BALL; b.vx = Math.abs(b.vx); wall(); }
    if (b.x > R - BALL) { b.x = R - BALL; b.vx = -Math.abs(b.vx); wall(); }
    if (b.y < TOP + BALL) { b.y = TOP + BALL; b.vy = Math.abs(b.vy); wall(); }
    if (b.vy > 0 && b.y > PY - BALL && b.y < PY + 16 && Math.abs(b.x - pad.x) < pad.w / 2 + BALL) {
      const k = clamp((b.x - pad.x) / (pad.w / 2), -1, 1);
      const a = -Math.PI / 2 + k * 1.05;
      b.vx = Math.cos(a);
      b.vy = Math.sin(a);
      b.y = PY - BALL;
      pad.kick = 1;
      combo = 0;
      ctx.audio.thud();
      return;
    }
    for (const q of list) {
      const nx = clamp(b.x, q.x + 1, q.x + BW - 1);
      const ny = clamp(b.y, q.y, q.y + BH);
      const dx = b.x - nx;
      const dy = b.y - ny;
      if (dx * dx + dy * dy > BALL * BALL) continue;
      if (!(fire && q.max < 99)) {
        // 從哪一面撞進來就往哪一面彈
        const ox = BW / 2 + BALL - Math.abs(b.x - q.x - BW / 2);
        const oy = BH / 2 + BALL - Math.abs(b.y - q.y - BH / 2);
        if (ox < oy) { const s = Math.sign(b.x - q.x - BW / 2) || 1; b.vx = Math.abs(b.vx) * s; b.x += s * ox; } else { const s = Math.sign(b.y - q.y - BH / 2) || 1; b.vy = Math.abs(b.vy) * s; b.y += s * oy; }
      }
      smash(q);
      return;
    }
  }

  return {
    get state() { return { balls, pad, over, gifts, list, PY, L, R, TOP, BALL }; },
    timed: true,
    css: 'none',
    keys: ['ArrowLeft', 'ArrowRight', 'Space', 'KeyA', 'KeyD'],
    key(code) { if (code === 'Space') launch(); else mouse = false; },
    move() { mouse = true; },
    down() { mouse = held = true; },
    up() { if (held) launch(); held = false; },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      pad.long = Math.max(0, pad.long - dt);
      pad.kick = Math.max(0, pad.kick - dt * 6);
      slow = Math.max(0, slow - dt);
      fire = Math.max(0, fire - dt);
      pad.w += ((pad.long ? wide * 1.55 : wide) - pad.w) * Math.min(1, dt * 10);
      const go = Number(ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) - Number(ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA'));
      if (!mouse) pad.x += go * 640 * dt;
      else if (p.touch ? p.down : p.inside) pad.x += (p.x - pad.x) * Math.min(1, dt * 28);
      pad.x = clamp(pad.x, L + pad.w / 2, R - pad.w / 2);
      for (const q of list) q.hit = Math.max(0, q.hit - dt * 5);
      if (over) return;
      dry += balls.some((b) => !b.stuck) ? dt : 0;
      const v = base() * (slow ? 0.65 : 1) * (1 + 0.25 * (1 - left() / total));
      for (const b of balls) {
        if (b.stuck) { b.x = pad.x; b.y = PY - BALL - 2; continue; }
        b.trail.push([b.x, b.y]);
        if (b.trail.length > 9) b.trail.shift();
        // 太平的角度會彈很久，稍微扳正；卡在打不壞的磚塊間也推一下
        if (Math.abs(b.vy) < 0.24) { b.vy = 0.24 * (Math.sign(b.vy) || 1); b.vx = Math.sign(b.vx) * Math.sqrt(1 - b.vy ** 2); }
        if (dry > 9) { const a = Math.atan2(b.vy, b.vx) + r.range(-0.4, 0.4); b.vx = Math.cos(a); b.vy = Math.sin(a); }
        for (let rest = v * dt; rest > 0 && !over; rest -= 6) step(b, Math.min(6, rest));
      }
      // 太久沒打到就掉個道具幫忙，最後幾塊才不會拖很久
      if (dry > 9) { dry = 0; if (!gifts.length) gifts.push({ kind: r.pick(['multi', 'fire', 'multi']), x: r.range(200, 760), y: TOP + 20 }); }
      for (let i = balls.length - 1; i >= 0; i--) if (balls[i].y > H + 20) balls.splice(i, 1);
      if (over) return;
      for (let i = gifts.length - 1; i >= 0; i--) {
        const q = gifts[i];
        q.y += 165 * dt;
        if (q.y > PY - 24 && q.y < PY + 24 && Math.abs(q.x - pad.x) < pad.w / 2 + 22) { gifts.splice(i, 1); take(q.kind); } else if (q.y > H + 30) gifts.splice(i, 1);
      }
      if (!balls.length) {
        life--;
        combo = 0;
        ctx.audio.hurt();
        if (life <= 0) { over = true; ctx.fail(free ? `球掉光了，打到第 ${wave + 1} 面牆。` : `球掉光了，還剩 ${left()} 塊磚塊。`); return; }
        gifts.length = 0;
        serve();
        ctx.say('漏接了，按一下再發一球。');
      }
    },
    draw(g) {
      scene.draw(g);
      g.strokeStyle = '#12343B';
      g.lineWidth = 8;
      g.fillStyle = 'rgba(255,255,255,.07)';
      g.beginPath();
      g.moveTo(L - 4, H + 8);
      g.lineTo(L - 4, TOP - 4);
      g.lineTo(R + 4, TOP - 4);
      g.lineTo(R + 4, H + 8);
      g.fill();
      g.stroke();
      g.strokeStyle = '#8FA7AD';
      g.lineWidth = 3;
      g.stroke();
      for (const q of list) brick(g, q);
      for (const q of gifts) g.drawImage(ctx.img(`bricks/${q.kind}.svg`), q.x - 24, q.y - 24 + Math.sin(clock * 6) * 2, 48, 48);
      const y = PY + pad.kick * 5;
      g.fillStyle = '#E8533F';
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(pad.x - pad.w / 2, y, pad.w, 22, 11);
      g.fill();
      g.stroke();
      g.fillStyle = '#FFF3D1';
      g.beginPath();
      g.roundRect(pad.x - pad.w / 2 + 22, y + 5, pad.w - 44, 7, 3);
      g.fill();
      for (const b of balls) {
        b.trail.forEach(([x, ty], i) => {
          g.fillStyle = fire ? `rgba(255,140,60,${i / 14})` : `rgba(255,255,255,${i / 30})`;
          g.beginPath();
          g.arc(x, ty, BALL * (i / 9), 0, TAU);
          g.fill();
        });
        g.fillStyle = fire ? '#FF9F4A' : '#FFF3D1';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(b.x, b.y, BALL, 0, TAU);
        g.fill();
        g.stroke();
      }
      hearts(g, 34, 28, life, Math.max(LIVES, life));
      plate(g, 780, 6, 160, 44, free ? `${broken} 塊` : `剩 ${left()} 塊`, { size: 25 });
      if (balls.some((b) => b.stuck) && !over) text(g, '按一下發球', 480, 520, { size: 38 });
      floats.draw(g);
    },
  };

  function brick(g, q) {
    const x = q.x + 2;
    const y = q.y + 1 - q.hit * 3;
    const w = BW - 4;
    g.fillStyle = q.max === 99 ? '#7F929A' : q.color;
    g.strokeStyle = '#12343B';
    g.lineWidth = 3.5;
    g.beginPath();
    g.roundRect(x, y, w, BH, 6);
    g.fill();
    if (q.hit) { g.fillStyle = `rgba(255,255,255,${q.hit * 0.7})`; g.fill(); }
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.45)';
    g.fillRect(x + 6, y + 5, w - 12, 4);
    g.fillStyle = '#12343B';
    if (q.max === 99) for (const [a, b] of [[8, 14], [w - 8, 14]]) { g.beginPath(); g.arc(x + a, y + b, 3, 0, TAU); g.fill(); }
    else for (let i = 0; i < q.hp - 1; i++) { g.beginPath(); g.arc(x + w / 2 + (i - (q.hp - 2) / 2) * 12, y + 18, 3.5, 0, TAU); g.fill(); }
  }
}
