import { Scene } from '../js/core/scene.js';
import { Floats, bar, hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const COLS = 4;
const ROWS = 3;
const X0 = 300;
const Y0 = 322;
const GX = 120;
const GY = 124;
const HOLE = 48;
const LIVES = 3;
const SEATS = [250, 480, 710];

export const needs = () => ({
  assets: ['takoyaki/bg.svg', 'takoyaki/jug.svg', 'takoyaki/octo.svg', 'takoyaki/sauce.svg', 'takoyaki/boat.svg', ...[1, 2, 3, 4, 5, 6].map((i) => `drink/guest-${i}.svg`)],
  tools: ['pick'],
});

export default function takoyaki(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const goal = rampInt(lv, 3, 10);
  const orders = [ramp(lv, 3, 5), ramp(lv, 4, 9)];
  const patience = ramp(lv, 48, 38);
  const every = ramp(lv, 13, 8.5);
  const cook = ramp(lv, 3.4, 2.8); // 一面要煎幾秒
  const grace = ramp(lv, 8, 4.5); // 熟了之後幾秒會焦
  const balls = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: X0 + (i % COLS) * GX, y: Y0 + Math.floor(i / COLS) * GY, state: 'empty', t: 0, spin: 0, pop: 0 }));
  const seats = [null, null, null];
  const flying = [];
  const floats = new Floats();
  let life = LIVES;
  let served = 0;
  let came = 0;
  let wait = 0.3;
  let clock = 0;
  let over = false;
  let last = null; // 這一筆剛碰過的洞，離開才能再動一次
  let burnt = 0;
  const scene = new Scene(ctx, paint);
  const tip = '點一下倒麵糊，再點放章魚。變金黃就翻面，兩面都好了再點就上桌。可以一路劃過去。';
  ctx.say(tip);

  const ready = (b) => (b.state === 'one' || b.state === 'two') && b.t >= cook;
  const open = () => seats.filter((s) => s && s.got + s.coming < s.need && !s.leaving);

  function act(b) {
    if (b.state === 'empty') {
      b.state = 'batter';
      b.pop = 1;
      ctx.audio.hit({ f: 700, q: 0.7, t: 0.16, gain: 0.35 });
    } else if (b.state === 'batter') {
      Object.assign(b, { state: 'one', t: 0, pop: 1 });
      ctx.audio.pop();
    } else if (b.state === 'burnt') {
      Object.assign(b, { state: 'empty', t: 0 });
      ctx.audio.crumble();
      ctx.fx.spray(b.x, b.y, 10, { color: ['#3C2A20', '#6B4A36'], speed: 170, kind: 'chip', r: 7 });
    } else if (!ready(b)) {
      ctx.say('還沒熟，等它變金黃。');
    } else if (b.state === 'one') {
      Object.assign(b, { state: 'two', t: 0, spin: 1 });
      ctx.audio.whoosh();
      ctx.audio.pluck();
    } else {
      const guest = open().sort((p, q) => p.left - q.left)[0];
      if (!guest) { ctx.say('客人還沒來，先放著，小心別焦了。'); return; }
      guest.coming++;
      flying.push({ x: b.x, y: b.y, t: 0, guest });
      Object.assign(b, { state: 'empty', t: 0 });
      ctx.audio.pluck();
    }
  }
  const over1 = (p) => balls.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < HOLE + 8);

  return {
    get state() { return { balls, ready, open, over, seats, cook }; },
    timed: true,
    cursor: 'pick',
    hint() { ctx.say(tip); for (const b of balls) if (b.state === 'burnt' || ready(b)) b.pop = 1; },
    down(p) { last = over1(p); if (last && !over) act(last); },
    move(p) {
      if (!p.down || over) return;
      const b = over1(p);
      if (b && b !== last) act(b);
      last = b;
    },
    up() { last = null; },
    update(dt) {
      clock += dt;
      floats.update(dt);
      let sizzle = 0;
      for (const b of balls) {
        b.pop = Math.max(0, b.pop - dt * 4);
        b.spin = Math.max(0, b.spin - dt * 3.2);
        if (over) continue;
        if (b.state === 'one' || b.state === 'two') {
          const before = b.t;
          b.t += dt;
          sizzle += 0.03;
          if (before < cook && b.t >= cook) { b.pop = 1; ctx.audio.tone({ f: b.state === 'one' ? 660 : 880, t: 0.1, gain: 0.1 }); }
          if (b.t > cook + grace) { b.state = 'burnt'; burnt++; ctx.audio.hit({ f: 500, q: 0.5, t: 0.4, gain: 0.3 }); }
        }
        if ((b.state === 'burnt' || b.t > cook + grace * 0.6) && b.state !== 'empty' && Math.random() < dt * 5) {
          ctx.fx.add({ x: b.x, y: b.y - 20, vy: -60, vx: (Math.random() - 0.5) * 30, r: 9, life: 0.8, color: b.state === 'burnt' ? 'rgba(60,42,32,.5)' : 'rgba(255,255,255,.6)' });
        }
      }
      if (sizzle) ctx.audio.loop('foam', sizzle);
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        f.t += dt * 2.6;
        if (f.t < 1) continue;
        flying.splice(i, 1);
        f.guest.coming--;
        if (f.guest.leaving) continue;
        f.guest.got++;
        f.guest.pop = 1;
        ctx.audio.thud();
        if (f.guest.got >= f.guest.need) {
          f.guest.leaving = 0.001;
          f.guest.happy = true;
          served++;
          ctx.audio.coin(4);
          ctx.fx.sparkle(f.guest.x, 120, 7, 80);
          floats.add('好吃！', f.guest.x, 70, '#FFCF33', 40);
          ctx.setProgress(served / goal);
          if (served >= goal) {
            over = true;
            if (!burnt) ctx.event('golden');
            ctx.finish(burnt ? '客人都吃飽了，收攤。' : '一顆都沒焦，收攤。');
          }
        }
      }
      seats.forEach((s, i) => {
        if (!s) return;
        s.pop = Math.max(0, s.pop - dt * 4);
        s.in = Math.min(1, s.in + dt * 2.5);
        if (s.leaving) { s.leaving += dt; if (s.leaving > 1.1) seats[i] = null; return; }
        if (over) return;
        s.left -= dt;
        if (s.left <= 0) {
          s.leaving = 0.001;
          life--;
          ctx.audio.hurt();
          floats.add('等太久了', s.x, 80, '#fff', 34);
          if (life <= 0) { over = true; ctx.fail(`三位客人等到走掉，招待了 ${served} 位，還差 ${goal - served} 位。`); }
        }
      });
      if (over) return;
      wait -= dt;
      const free = seats.findIndex((s) => !s);
      if (free >= 0 && (wait <= 0 || seats.every((s) => !s || s.leaving))) {
        const seat = seats[1] ? free : 1;
        const need = Math.round(r.range(...orders));
        seats[seat] = { x: SEATS[seat], face: (came % 6) + 1, need, got: 0, coming: 0, left: patience + need * 1.5, full: patience + need * 1.5, in: 0, pop: 0, leaving: 0 };
        came++;
        wait = every;
        ctx.audio.step();
      }
    },
    draw(g) {
      g.drawImage(ctx.img('takoyaki/bg.svg'), 0, 0, W, H);
      seats.forEach((s) => { if (s) guest(g, s); });
      scene.draw(g);
      for (const b of balls) dumpling(g, b);
      for (const f of flying) {
        const t = f.t;
        ball(g, lerp(f.x, f.guest.x, t), lerp(f.y, 200, t) - Math.sin(t * Math.PI) * 90, HOLE * (1 - t * 0.55), 1, 1);
      }
      hearts(g, 34, 34, life, LIVES);
      plate(g, 800, 12, 146, 46, `${served} / ${goal} 位`, { size: 25 });
      floats.draw(g);
    },
  };

  function guest(g, s) {
    const gone = s.leaving ? clamp(s.leaving - 0.35) * 260 : 0;
    const y = 58 + (1 - s.in) * 180 + gone + Math.sin(clock * 3 + s.x) * 2;
    const angry = !s.leaving && s.left / s.full < 0.3;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, 226);
    g.clip();
    g.drawImage(ctx.img(`drink/guest-${s.face}.svg`), s.x - 80 + (angry ? Math.sin(clock * 40) * 2.5 : 0), y, 160, 160);
    g.restore();
    if (s.in < 1 || s.leaving) return;
    // 紙船和還要幾顆
    g.drawImage(ctx.img('takoyaki/boat.svg'), s.x - 62, 184, 124, 66);
    const n = s.need;
    for (let i = 0; i < s.got; i++) ball(g, s.x + ((i % 5) - (Math.min(n, 5) - 1) / 2) * 19, 206 + Math.floor(i / 5) * 12, 12, 1, 1);
    plate(g, s.x + 44, 62, 56, 44, `${n - s.got}`, { size: 30 + s.pop * 8, fill: '#FFF3D1' });
    bar(g, s.x - 56, 44, 112, 16, s.left / s.full, angry ? '#E8533F' : '#6CBF4B');
  }

  // 一顆丸子。top：上面那一面的熟度，side：露出來的邊
  function ball(g, x, y, rad, top, sauce = 0) {
    const mix = (k) => {
      const stops = [[255, 243, 209], [245, 205, 130], [214, 138, 58], [60, 42, 32]];
      const i = Math.min(2, Math.floor(k));
      const f = clamp(k - i);
      return `rgb(${stops[i].map((c, j) => Math.round(lerp(c, stops[i + 1][j], f))).join(',')})`;
    };
    g.fillStyle = mix(top * 1.7);
    g.strokeStyle = '#12343B';
    g.lineWidth = Math.max(2.5, rad * 0.09);
    g.beginPath();
    g.arc(x, y, rad, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.beginPath();
    g.ellipse(x - rad * 0.36, y - rad * 0.42, rad * 0.26, rad * 0.15, -0.6, 0, TAU);
    g.fill();
    if (sauce) {
      g.strokeStyle = '#7A3A1C';
      g.lineWidth = rad * 0.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - rad * 0.55, y);
      g.quadraticCurveTo(x - rad * 0.2, y - rad * 0.4, x, y);
      g.quadraticCurveTo(x + rad * 0.2, y + rad * 0.35, x + rad * 0.55, y);
      g.stroke();
    }
  }
  function dumpling(g, b) {
    if (b.state === 'empty') return;
    const k = 1 + Math.sin(b.pop * Math.PI) * 0.12;
    g.save();
    g.translate(b.x, b.y);
    g.scale(k, k);
    if (b.state === 'batter' || (b.state === 'one' && b.t < cook)) {
      // 麵糊：從邊緣開始變金黃
      const done = b.state === 'one' ? b.t / cook : 0;
      g.fillStyle = `rgb(${Math.round(lerp(255, 245, done))},${Math.round(lerp(243, 205, done))},${Math.round(lerp(209, 130, done))})`;
      g.strokeStyle = '#C98B4E';
      g.lineWidth = 3 + done * 7;
      g.beginPath();
      g.arc(0, 0, HOLE - 5, 0, TAU);
      g.fill();
      g.stroke();
      if (b.state === 'one') octopus(g);
    } else if (b.state === 'burnt') {
      ball(g, 0, 0, HOLE - 2, 1.76);
      text(g, '焦', 0, 2, { size: 30 });
    } else if (b.state === 'one') {
      ball(g, 0, 0, HOLE - 4, 0.5 + clamp((b.t - cook) / grace) * 0.5);
      octopus(g);
      flag(g, '翻', b);
    } else {
      const s = Math.sin(b.spin * Math.PI);
      g.translate(0, -s * 34);
      g.rotate(b.spin * 5);
      g.scale(1, 1 - s * 0.35);
      ball(g, 0, 0, HOLE - 2, 0.6 + clamp(b.t / cook) * 0.35 + clamp((b.t - cook) / grace) * 0.35);
      if (ready(b)) flag(g, '好', b);
    }
    g.restore();
  }
  function octopus(g) {
    g.fillStyle = '#E0637A';
    g.strokeStyle = '#8E2F45';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-13, -11, 26, 20, 8);
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    for (const x of [-6, 5]) { g.beginPath(); g.arc(x, 2, 3, 0, TAU); g.fill(); }
  }
  function flag(g, word, b) {
    const late = clamp((b.t - cook) / grace);
    text(g, word, 0, 2, { size: 32, fill: late > 0.6 ? '#FF9A8A' : '#FFCF33' });
  }

  function paint(g) {
    g.save();
    g.fillStyle = '#4B5A60';
    g.strokeStyle = '#12343B';
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(X0 - 74, Y0 - 66, GX * 3 + 148, GY * 2 + 136, 26);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.14)';
    g.beginPath();
    g.roundRect(X0 - 62, Y0 - 56, GX * 3 + 124, 12, 6);
    g.fill();
    for (const b of balls) {
      g.fillStyle = '#2C383D';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(b.x, b.y, HOLE + 2, 0, TAU);
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.22)';
      g.beginPath();
      g.arc(b.x, b.y, HOLE - 5, 0.3, 1.5);
      g.stroke();
      g.strokeStyle = '#12343B';
    }
    g.drawImage(ctx.img('takoyaki/jug.svg'), 40, 280, 150, 150);
    g.drawImage(ctx.img('takoyaki/octo.svg'), 40, 480, 150, 150);
    g.drawImage(ctx.img('takoyaki/sauce.svg'), 772, 370, 150, 150);
    g.restore();
  }
}
