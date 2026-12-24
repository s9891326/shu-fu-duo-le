import { INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [N, ROWS] = [18, 4]; // 一圈幾塊、上下幾排
const [CX, TOP, BOT] = [300, 116, 524];
const [RAW, BURNT] = [0.6, 1.2];
const TOPPINGS = ['高麗菜', '番茄', '小黃瓜', '白醬'];
const PITA = [800, 520];
export const needs = () => ({ assets: ['bg', 'heater', 'spit', 'knife', 'pita', 'wrap', ...[1, 2, 3, 4].map((i) => `t-${i}`), ...[1, 2, 3, 4, 5].map((i) => `guest-${i}`)].map((q) => `kebab/${q}.svg`) });

const wide = (y) => lerp(142, 82, clamp((y - TOP) / (BOT - TOP)));
const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], clamp(t))));
const tone = (d) => `rgb(${d < 0.6 ? mix([236, 150, 140], [226, 168, 92], d / 0.6) : d < 1 ? mix([222, 150, 62], [190, 108, 38], (d - 0.6) / 0.4) : mix([190, 108, 38], [48, 36, 34], (d - 1) / 0.25)})`;

export default function kebab(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 4, 10);
  const floats = new Floats();
  const cells = Array.from({ length: N * ROWS }, () => ({ d: r.range(0.35, 0.85), cut: 0 }));
  const spots = TOPPINGS.map((_, i) => ({ x: 480 + i * 122, y: 652 }));
  let spin = 0;
  let way = 1;
  let flip = 9;
  let served = 0;
  let lives = LIVES;
  let guest = null;
  let wait = 0.4;
  let hand = null;
  let slices = [];
  let clock = 0;
  let over = false;
  let last = 0;
  let clean = true;
  const hard = () => (free ? Math.min(60, served * 0.7) : lv);
  ctx.say('按住刀子削金黃色的肉。粉紅是生的，黑的烤焦了，都不要。再照單子加料。');

  function call() {
    const h = Math.min(9, hard());
    const kinds = r.shuffle([0, 1, 2, 3]).slice(0, clamp(Math.floor(h / 2.6) + r.int(0, 1), h < 1 ? 1 : 1, 4));
    let k;
    do k = r.int(1, 5); while (k === last);
    last = k;
    guest = { k, want: Math.round(ramp(h, 6, 14) + Math.max(0, hard() - 9) * 0.3) + r.int(0, 2), got: 0, need: kinds, put: [], left: 1, long: Math.max(3, ramp(h, 31, 21) - Math.max(0, hard() - 9) * 1.1), in: 0, bye: 0 };
    clean = true;
    ctx.audio.click();
  }
  const angle = (c) => spin + (c / N) * TAU;
  // 正面看得到的那一塊在畫面上的位置
  function spot(c, row) { const y = lerp(TOP, BOT, (row + 0.5) / ROWS); const a = angle(c + 0.5); return { x: CX + Math.sin(a) * wide(y), y, front: Math.cos(a) }; }
  function under(p) {
    if (p.y < TOP || p.y >= BOT) return null;
    const k = (p.x - CX) / wide(p.y);
    if (Math.abs(k) > 0.97) return null;
    const c = Math.floor((((Math.asin(k) - spin) / TAU) * N % N + N) % N);
    return cells[Math.floor(((p.y - TOP) / (BOT - TOP)) * ROWS) * N + c];
  }
  function shave(p) {
    const q = under(p);
    if (!q || q.cut > 0) return;
    q.cut = 0.7;
    const d = q.d;
    q.d = r.range(0, 0.16);
    ctx.audio.hit({ f: 3000, q: 1.2, t: 0.07, gain: 0.4 });
    slices.push({ x: p.x, y: p.y, x0: p.x, y0: p.y, t: 0, d, a: r.range(0, 6), good: d >= RAW && d <= BURNT });
    if (!guest || guest.bye) return;
    if (d < RAW || d > BURNT) {
      guest.left -= d < RAW ? 0.12 : 0.06;
      clean = false;
      ctx.audio.thud();
      floats.add(d < RAW ? '還是生的！' : '焦了，丟掉', clamp(p.x, 150, 600), p.y - 36, '#FF9A8A', 30);
      return;
    }
    guest.got++;
    if (guest.got <= guest.want) ctx.audio.coin(Math.min(12, guest.got));
    ready();
  }
  function add(i) {
    if (!guest || guest.bye || over) return;
    if (!guest.need.includes(i) || guest.put.includes(i)) { guest.left -= 0.12; clean = false; ctx.audio.hurt(); floats.add('沒點這個', spots[i].x, 570, '#FF9A8A', 30); return; }
    guest.put.push(i);
    ctx.audio.pop();
    ready();
  }
  function ready() {
    if (guest.got < guest.want || guest.put.length < guest.need.length) return;
    guest.bye = 0.01;
    guest.happy = true;
    served++;
    ctx.audio.step();
    ctx.fx.sparkle(...PITA, 8, 70);
    floats.add(clean ? '刀工一流！' : '好了，慢走！', 780, 420, '#FFCF33', 40);
    if (clean && guest.left > 0.6) ctx.event('shaver');
    if (free) ctx.score(served);
    else ctx.setProgress(served / goal);
    if (served >= goal) { over = true; ctx.finish('肉柱削到剩一根棍子，收攤！'); }
  }
  return {
    timed: true,
    down(p) {
      const i = spots.findIndex((q) => Math.abs(q.x - p.x) < 60 && Math.abs(q.y - p.y) < 62);
      if (i >= 0) { add(i); return; }
      hand = p;
    },
    up() { hand = null; },
    bot() {
      if (over || !guest || guest.bye) return null;
      const t = guest.need.find((i) => !guest.put.includes(i));
      if (t !== undefined) return { tap: [spots[t].x, spots[t].y] };
      for (let row = 0; row < ROWS; row++) for (let c = 0; c < N; c++) {
        const q = cells[row * N + c];
        const at = spot(c, row);
        if (q.d > RAW + 0.05 && q.d < BURNT - 0.05 && !q.cut && at.front > 0.35) return { tap: [at.x, at.y] };
      }
      return null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const s of slices) s.t += dt * 1.9;
      slices = slices.filter((s) => s.t < 1);
      const h = Math.min(9, hard());
      if (!over && h >= 4) { flip -= dt; if (flip < 0) { flip = r.range(6, 11); way *= -1; ctx.audio.click(); } }
      spin += way * ramp(h, 0.55, 1.05) * dt;
      cells.forEach((q, i) => {
        q.cut = Math.max(0, q.cut - dt);
        const a = Math.sin(angle((i % N) + 0.5));
        if (a > 0) q.d = Math.min(1.35, q.d + a * dt * ramp(h, 0.27, 0.4) * (q.d > 0.78 ? ramp(h, 0.1, 0.17) : 1));
      });
      ctx.audio.loop('foam', 0.06);
      if (over) return;
      if (hand) shave(hand);
      if (over) return;
      if (!guest) { wait -= dt; if (wait <= 0) call(); return; }
      guest.in = Math.min(1, guest.in + dt * 3);
      if (guest.bye) { guest.bye += dt; if (guest.bye > 0.9) { guest = null; wait = 0.25; } return; }
      guest.left -= dt / guest.long;
      if (guest.left <= 0) {
        guest.bye = 0.01;
        lives--;
        ctx.audio.hurt();
        floats.add('不等了！', 800, 330, '#FF9A8A', 42);
        if (!lives) { over = true; ctx.fail(free ? '客人都跑去買雞排了。' : `賣了 ${served} 份，還差 ${goal - served} 份。先加料，再專心削肉。`); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('kebab/bg.svg'), 0, 0, W, H);
      const glow = g.createRadialGradient(500, 320, 20, 480, 320, 280);
      glow.addColorStop(0, `rgba(255,120,50,${0.5 + Math.sin(clock * 9) * 0.05})`);
      glow.addColorStop(1, 'rgba(255,120,50,0)');
      g.fillStyle = glow;
      g.fillRect(180, 40, 440, 560);
      pic(g, ctx.img('kebab/heater.svg'), 540, 320, 124);
      pic(g, ctx.img('kebab/spit.svg'), CX, 318, 80);
      cone(g);
      for (const s of slices) {
        const t = s.t;
        const [x, y] = s.good ? [lerp(s.x0, PITA[0], t), lerp(s.y0, PITA[1] - 50, t) - Math.sin(t * Math.PI) * 150] : [s.x0 - t * 130, s.y0 + t * t * 420];
        slab(g, x, y, s.a + t * 7, s.d);
      }
      if (hand) pic(g, ctx.img('kebab/knife.svg'), hand.x + 36, hand.y + 64, 82);
      // 客人、單子、餅
      if (guest) {
        const x = 800 + (1 - guest.in) * 260 + (guest.bye > 0.4 ? (guest.bye - 0.4) * 560 : 0);
        pic(g, ctx.img(`kebab/guest-${guest.k}.svg`), x, 128 + Math.sin(clock * (guest.left < 0.3 ? 22 : 4)) * 4, 178);
        if (!guest.bye) {
          bar(g, 690, 222, 220, 24, guest.left, guest.left < 0.3 ? '#E8533F' : '#6CBF4B');
          tile(g, 672, 256, 256, 156, '#FFF3D1', { r: 16, line: 5, shine: false });
          slab(g, 716, 296, -0.4, 0.85);
          text(g, `${Math.min(guest.got, guest.want)} / ${guest.want} 片`, 828, 298, { size: 36, fill: guest.got >= guest.want ? '#2F8F83' : INK, line: null });
          guest.need.forEach((i, k) => {
            const px = 800 + (k - (guest.need.length - 1) / 2) * 60;
            g.globalAlpha = guest.put.includes(i) ? 0.35 : 1;
            pic(g, ctx.img(`kebab/t-${i + 1}.svg`), px, 364, 58);
            g.globalAlpha = 1;
            if (guest.put.includes(i)) text(g, '✓', px, 366, { size: 44, fill: '#6CBF4B' });
          });
        }
        if (guest.happy) pic(g, ctx.img('kebab/wrap.svg'), lerp(PITA[0], x, clamp(guest.bye * 1.6)), lerp(PITA[1], 220, clamp(guest.bye * 1.6)), 170);
        else {
          const n = Math.min(12, guest.got);
          for (let i = 0; i < n; i++) slab(g, PITA[0] - 66 + (i % 6) * 26, PITA[1] - 46 - Math.floor(i / 6) * 16, i * 1.3, 0.8);
          guest.put.forEach((i, k) => pic(g, ctx.img(`kebab/t-${i + 1}.svg`), PITA[0] - 60 + k * 40, PITA[1] - 62, 52));
          pic(g, ctx.img('kebab/pita.svg'), PITA[0], PITA[1], 200);
        }
      }
      spots.forEach((q, i) => {
        const on = guest && !guest.bye && guest.need.includes(i) && !guest.put.includes(i);
        tile(g, q.x - 56, q.y - 56, 112, 112, on ? '#FFCF33' : '#FFF3D1', { r: 18, line: on ? 6 : 4, shine: false });
        pic(g, ctx.img(`kebab/t-${i + 1}.svg`), q.x, q.y - 14, 70);
        text(g, TOPPINGS[i], q.x, q.y + 38, { size: 23, fill: INK, line: null });
      });
      [[0.2, '還沒熟'], [0.85, '削這個'], [1.3, '烤焦了']].forEach(([d, words], i) => { slab(g, 66 + i * 134, 640, 0, d); text(g, words, 66 + i * 134, 684, { size: 25, fill: i === 1 ? '#FFCF33' : '#fff' }); });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 330, 14, 170, 46, free ? `${served} 份` : `${served} / ${goal} 份`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function slab(g, x, y, a, d) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = tone(d);
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(-26, 4); g.quadraticCurveTo(-14, -14, 2, -8); g.quadraticCurveTo(18, -14, 27, 0); g.quadraticCurveTo(14, 14, 0, 9); g.quadraticCurveTo(-14, 15, -26, 4); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-14, -2); g.quadraticCurveTo(0, -6, 14, -2); g.stroke();
    g.restore();
  }
  function cone(g) {
    g.save();
    g.beginPath();
    g.moveTo(CX - wide(TOP), TOP); g.quadraticCurveTo(CX, TOP - 26, CX + wide(TOP), TOP); g.lineTo(CX + wide(BOT), BOT); g.quadraticCurveTo(CX, BOT + 26, CX - wide(BOT), BOT); g.closePath();
    g.lineWidth = 12; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#B9743C'; g.fill();
    g.clip();
    for (let row = 0; row < ROWS; row++) for (let c = 0; c < N; c++) {
      const [a, b] = [angle(c), angle(c + 1)];
      if (Math.cos((a + b) / 2) < -0.12) continue;
      const q = cells[row * N + c];
      const [y0, y1] = [lerp(TOP, BOT, row / ROWS) - (row ? 0 : 20), lerp(TOP, BOT, (row + 1) / ROWS) + (row === ROWS - 1 ? 26 : 0)];
      const [sa, sb] = [Math.cos(a) < 0 ? Math.sign(Math.sin(a)) : Math.sin(a), Math.cos(b) < 0 ? Math.sign(Math.sin(b)) : Math.sin(b)];
      const dent = q.cut > 0 ? 5 : 0;
      g.fillStyle = tone(q.d);
      g.strokeStyle = 'rgba(80,36,20,.55)';
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(CX + sa * wide(y0), y0 + dent); g.lineTo(CX + sb * wide(y0), y0 + dent + 6); g.lineTo(CX + sb * wide(y1), y1 - dent + 4); g.lineTo(CX + sa * wide(y1), y1 - dent - 3); g.closePath();
      g.fill(); g.stroke();
      const mx = CX + ((sa + sb) / 2) * wide((y0 + y1) / 2);
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(mx - (sb - sa) * 28, y0 + 34); g.lineTo(mx + (sb - sa) * 28, y0 + 40); g.stroke();
      g.strokeStyle = 'rgba(80,36,20,.25)';
      g.beginPath(); g.moveTo(mx - (sb - sa) * 34, y0 + 66); g.lineTo(mx + (sb - sa) * 30, y0 + 61); g.stroke();
    }
    const l = g.createLinearGradient(CX - 142, 0, CX + 142, 0);
    l.addColorStop(0, 'rgba(18,30,50,.5)'); l.addColorStop(0.35, 'rgba(18,30,50,0)'); l.addColorStop(0.75, 'rgba(255,150,60,0)'); l.addColorStop(1, 'rgba(255,120,40,.5)');
    g.fillStyle = l; g.fillRect(CX - 150, TOP - 30, 300, BOT - TOP + 60);
    g.restore();
  }
}
