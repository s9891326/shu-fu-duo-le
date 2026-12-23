import { Scene } from '../js/core/scene.js';
import { clamp, easeOut, lerp, ramp, TAU, W, H } from '../js/core/util.js';

// cakes：疊幾片；pans：同時煎幾片；tower：由大疊到小；tops：配料
const LEVELS = [
  { cakes: 3, pans: 1, tops: ['butter', 'strawberry'] }, { cakes: 4, pans: 2, tops: ['cream', 'strawberry', 'strawberry'] },
  { cakes: 5, pans: 2, tops: ['banana', 'blueberry', 'banana'] }, { cakes: 5, pans: 2, tower: true, tops: ['butter', 'blueberry', 'strawberry'] },
  { cakes: 5, pans: 3, tower: true, tops: ['cream', 'strawberry', 'blueberry', 'strawberry'] }, { cakes: 6, pans: 3, tower: true, tops: ['banana', 'cream', 'banana', 'blueberry'] },
  { cakes: 7, pans: 3, tower: true, tops: ['strawberry', 'cream', 'blueberry', 'strawberry'] },
  { cakes: 7, pans: 4, tower: true, tops: ['strawberry', 'butter', 'strawberry', 'blueberry', 'cream'] }, { cakes: 8, pans: 4, tower: true, tops: ['cream', 'banana', 'strawberry', 'blueberry', 'banana'] },
  { cakes: 9, pans: 4, tower: true, tops: ['strawberry', 'cream', 'blueberry', 'butter', 'banana', 'strawberry'] },
];
const SPOTS = {
  1: [[310, 360]], 2: [[176, 360], [444, 360]],
  3: [[176, 220], [444, 220], [310, 500]], 4: [[176, 218], [444, 218], [176, 502], [444, 502]],
};
const PLATE = { x: 775, y: 610 };
const THICK = 29;
const PALE = '#F9E4AE';

export const needs = (lv) => ({
  assets: ['pancake/bg.svg', 'pancake/plate.svg', ...new Set(LEVELS[lv].tops.map((t) => `pancake/${t}.svg`))], tools: ['batter', 'spatula', 'syrup'],
});

const shade = (t) => {
  // 生的 → 金黃 → 焦糖色；放著不管也不會燒焦
  const stops = [[249, 228, 174], [222, 152, 62], [176, 106, 44]];
  const k = clamp(t, 0, 2);
  const [a, b] = k < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k % 1 || (k ? 1 : 0)))).join(',')})`;
};

export default function pancake(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { cakes, pans, tower, tops } = LEVELS[lv];
  const max = pans > 2 ? 112 : 122;
  const sizes = Array.from({ length: cakes }, (_, i) => (tower ? lerp(max, 58, i / (cakes - 1)) : 108));
  const COOK = ramp(lv, 2.6, 3.2);
  const pansNow = SPOTS[pans].map(([x, y]) => ({ x, y, cake: null }));
  let made = 0;
  const refill = (s) => {
    s.cake = made < cakes ? { size: sizes[made], no: made, r: 0, state: 'empty', t: 0, side: [0, 0], holes: Array.from({ length: 16 }, () => [Math.sqrt(r()) * 0.82, r() * TAU, r.range(2, 5)]), ready: false } : null;
    made++;
  };
  pansNow.forEach(refill);
  const stack = [];
  const flying = [];
  let phase = 'cook'; // cook → syrup → tops
  let hold = null;
  let board = 0;
  let hint = 0;
  let clock = 0;
  let over = false;
  const BINS = 15;
  const syrup = new Float32Array(BINS);
  const drip = Array.from({ length: BINS }, () => r.range(0.3, 1));
  const placed = [];
  const choices = r.shuffle(tops.map((id, i) => ({ id, i }))).map((c, k) => ({
    ...c, x: 310 + ((k % 3) - (Math.min(3, tops.length - Math.floor(k / 3) * 3) - 1) / 2) * 150, y: tops.length > 3 ? 285 + Math.floor(k / 3) * 150 : 360, used: false,
  }));
  ctx.setSteps([{ label: '煎鬆餅', icon: 'spatula' }, { label: '淋糖漿', icon: 'syrup' }, { label: '擺配料', icon: `pancake/${tops.at(-1)}` }]);
  ctx.setStep(0);
  ctx.say(tower ? '倒麵糊填滿圈圈。由大疊到小，會變成一座塔。' : '按住倒麵糊，填滿圈圈。冒泡泡就點一下翻面。');
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('pancake/bg.svg'), 0, 0, W, H));

  const topY = () => PLATE.y - 12 - stack.length * THICK;
  const topR = () => (stack.at(-1)?.size ?? 100) * 1.08;
  const spotAt = (p) => pansNow.find((s) => s.cake && Math.hypot(p.x - s.x, p.y - s.y) < max + 12);

  function progress() {
    let v = 0;
    if (phase === 'cook') {
      const each = pansNow.reduce((s, q) => s + (q.cake ? { empty: q.cake.r / q.cake.size * 0.3, first: 0.3 + 0.3 * Math.min(1, q.cake.t), flip: 0.6, second: 0.6 + 0.3 * Math.min(1, q.cake.t) }[q.cake.state] : 0), 0);
      v = ((stack.length + flying.length + each) / cakes) * 0.7;
    } else if (phase === 'syrup') v = 0.7 + 0.15 * covered();
    else v = 0.85 + (0.15 * placed.filter((q) => q.t >= 1).length) / tops.length;
    ctx.setProgress(Math.min(v, 0.99));
  }
  const covered = () => syrup.filter((v) => v > 0.55).length / BINS;

  function tap(s) {
    const c = s.cake;
    if (c.state === 'first') {
      if (c.t < 1) { ctx.say('還沒好，等它冒滿泡泡。'); return; }
      c.state = 'flip';
      c.t = 0;
      c.ready = false;
      ctx.audio.whoosh();
      ctx.say('翻得漂亮。');
    } else if (c.state === 'second') {
      if (c.t < 1) { ctx.say('另一面再等一下。'); return; }
      flying.push({ c, x: s.x, y: s.y, t: 0 });
      ctx.audio.whoosh();
      refill(s);
    }
  }

  return {
    get state() { return { phase, pansNow, choices, topR, topY, PLATE, stack }; },
    get cursor() {
      if (over) return null;
      if (phase === 'syrup') return 'syrup';
      if (phase === 'tops') return null;
      const s = this.p && spotAt(this.p);
      return s && s.cake.state !== 'empty' ? 'spatula' : 'batter';
    },
    hint() { hint = 1.8; },
    down(p) {
      if (over) return;
      if (phase === 'cook') {
        const s = spotAt(p);
        if (!s) return;
        if (s.cake.state === 'empty') hold = s;
        else tap(s);
      } else if (phase === 'tops') {
        const c = choices.find((q) => !q.used && Math.hypot(p.x - q.x, p.y - q.y) < 72);
        if (!c) return;
        c.used = true;
        const k = placed.length;
        const span = Math.min(topR() * 0.62, 24 * tops.length);
        placed.push({ id: c.id, x0: c.x, y0: c.y, x: PLATE.x + (tops.length > 1 ? ((k / (tops.length - 1)) * 2 - 1) * span : 0), t: 0 });
        ctx.audio.pluck();
      }
    },
    up() { hold = null; },
    update(dt, p) {
      clock += dt;
      this.p = p;
      hint = Math.max(0, hint - dt);
      if (hold && p.down) {
        const c = hold.cake;
        c.r = Math.min(c.size, c.r + dt * (150 - c.r * 0.55));
        ctx.audio.loop('foam', 0.4);
        if (c.r >= c.size) {
          c.state = 'first';
          c.t = 0;
          hold = null;
          ctx.audio.hit({ f: 3800, q: 0.6, t: 0.3, gain: 0.25 });
        }
      }
      let sizzle = 0;
      for (const s of pansNow) {
        const c = s.cake;
        if (!c) continue;
        if (c.state === 'first' || c.state === 'second') {
          c.t += dt / (c.state === 'first' ? COOK : COOK * 0.65);
          c.side[c.state === 'first' ? 0 : 1] = Math.min(1.5, c.t * 0.95 + Math.max(0, c.t - 1) * -0.6);
          sizzle = Math.max(sizzle, 0.16);
          if (c.t >= 1 && !c.ready) {
            c.ready = true;
            ctx.audio.tone({ f: 880, t: 0.12, gain: 0.16 });
            ctx.fx.sparkle(s.x, s.y, 3, c.size * 0.6);
          }
        } else if (c.state === 'flip') {
          c.t += dt * 1.9;
          if (c.t >= 1) { c.state = 'second'; c.t = 0; ctx.audio.thud(); ctx.audio.hit({ f: 3800, q: 0.6, t: 0.3, gain: 0.25 }); }
        }
      }
      if (sizzle) ctx.audio.loop('pressure', sizzle);
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        f.t += dt * 1.9;
        if (f.t >= 1) {
          flying.splice(i, 1);
          stack.push({ size: f.c.size, no: f.c.no, squash: 1, top: f.c.side[1], bottom: f.c.side[0] });
          // 大的在下面，看起來才穩
          stack.sort((a, b) => b.size - a.size || a.no - b.no);
          ctx.audio.thud();
          if (stack.length === cakes) {
            phase = 'syrup';
            ctx.setStep(1);
            ctx.audio.step();
            ctx.say('按住糖漿，在最上面來回淋滿。');
          }
        }
      }
      for (const s of stack) s.squash = Math.max(0, s.squash - dt * 4);
      if (phase === 'syrup' && !over) {
        if (p.down && Math.abs(p.x - PLATE.x) < topR() + 50) {
          ctx.audio.loop('foam', 0.3);
          for (const [x0, , x1] of p.segs) {
            const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 8));
            for (let k = 1; k <= n; k++) {
              const at = ((x0 + ((x1 - x0) * k) / n - PLATE.x) / topR() + 1) * 0.5 * (BINS - 1);
              for (let b = 0; b < BINS; b++) syrup[b] = Math.min(1, syrup[b] + (Math.max(0, 1 - Math.abs(b - at) / 1.9) * dt * 4.2) / n);
            }
          }
          if (covered() >= 0.95) {
            syrup.fill(1);
            phase = 'tops';
            ctx.setStep(2);
            ctx.audio.step();
            ctx.say('最後把配料一個一個放上去。');
          }
        }
      }
      if (phase === 'tops') {
        board = Math.min(1, board + dt * 3);
        for (const q of placed) {
          if (q.t >= 1) continue;
          q.t = Math.min(1, q.t + dt * 2);
          if (q.t >= 1) { ctx.audio.pop(); ctx.fx.sparkle(q.x, topY() - 30, 3, 30); }
        }
        if (!over && placed.length === tops.length && placed.every((q) => q.t >= 1)) { over = true; setTimeout(() => ctx.finish(), 450); }
      }
      if (!over) progress();
    },
    draw(g) {
      scene.draw(g);
      if (phase === 'cook' || board < 1) for (const s of pansNow) if (s.cake) onPan(g, s);
      tower3d(g);
      for (const f of flying) {
        const t = easeOut(clamp(f.t));
        g.save();
        g.translate(lerp(f.x, PLATE.x, t), lerp(f.y, topY() - 12, t) - Math.sin(clamp(f.t) * Math.PI) * 90);
        g.scale(1, lerp(1, 0.22, t));
        disc(g, f.c.size, shade(f.c.side[1]), f.c);
        g.restore();
      }
      if (phase === 'tops') {
        g.save();
        g.translate(0, (1 - easeOut(board)) * 700);
        g.fillStyle = '#C98B4E';
        g.strokeStyle = '#12343B';
        g.lineWidth = 6;
        g.beginPath();
        g.roundRect(60, 170, 500, 380, 30);
        g.fill();
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,.18)';
        g.fillRect(90, 186, 440, 8);
        for (const c of choices) {
          if (c.used) continue;
          const s = 116 + Math.sin(clock * 3 + c.i) * 4;
          g.drawImage(ctx.img(`pancake/${c.id}.svg`), c.x - s / 2, c.y - s / 2, s, s);
          if (hint > 0) ringHint(g, c.x, c.y, 68);
        }
        g.restore();
      }
      for (const q of placed) {
        const t = clamp(q.t);
        const s = lerp(116, 62, t);
        const y = lerp(q.y0, topY() - 22, t) - Math.sin(t * Math.PI) * 120;
        g.drawImage(ctx.img(`pancake/${q.id}.svg`), lerp(q.x0, q.x, t) - s / 2, y - s / 2, s, s);
      }
      if (phase === 'syrup' && hint > 0) ringHint(g, PLATE.x, topY(), topR() * 0.8);
      if (phase === 'cook' && hint > 0) for (const s of pansNow) if (s.cake && (s.cake.state === 'empty' || s.cake.t >= 1)) ringHint(g, s.x, s.y, s.cake.size + 8);
      if (phase === 'syrup' && this.p?.down && Math.abs(this.p.x - PLATE.x) < topR() + 50 && this.p.y < topY()) {
        g.fillStyle = '#A8561E';
        g.beginPath();
        g.roundRect(this.p.x - 4, this.p.y, 8, topY() - this.p.y, 4);
        g.fill();
      }
    },
  };

  function ringHint(g, x, y, rad) {
    g.save();
    g.globalAlpha = Math.abs(Math.sin(hint * 5));
    g.strokeStyle = '#F2789F';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(x, y, rad, 0, TAU);
    g.stroke();
    g.restore();
  }

  function disc(g, rad, color, c, bubbles = 0) {
    g.fillStyle = PALE;
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, rad, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, Math.max(0, rad - 11), 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, Math.max(0, rad - 22), 3.5, 4.6);
    g.stroke();
    if (bubbles > 0) {
      g.fillStyle = 'rgba(150,100,40,.5)';
      c.holes.forEach(([d, a, s], i) => {
        const k = clamp(bubbles * 1.5 - (i / 16) * 0.8);
        if (!k) return;
        g.beginPath();
        g.arc(Math.cos(a) * d * rad, Math.sin(a) * d * rad, s * k * (1 + Math.sin(clock * 6 + i) * 0.2), 0, TAU);
        g.fill();
      });
    }
  }

  function onPan(g, s) {
    const c = s.cake;
    g.save();
    g.translate(s.x, s.y);
    if (c.state === 'empty') {
      g.strokeStyle = 'rgba(255,255,255,.6)';
      g.lineWidth = 4;
      g.setLineDash([14, 12]);
      g.beginPath();
      g.arc(0, 0, c.size, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      if (c.r > 0) disc(g, c.r, PALE, c);
    } else if (c.state === 'flip') {
      const t = clamp(c.t);
      g.fillStyle = 'rgba(0,0,0,.3)';
      g.beginPath();
      g.arc(0, 0, c.size * (1 - Math.sin(t * Math.PI) * 0.25), 0, TAU);
      g.fill();
      g.translate(0, -Math.sin(t * Math.PI) * 110);
      const k = Math.cos(t * Math.PI * 3);
      g.scale(1 + Math.sin(t * Math.PI) * 0.12, Math.max(0.08, Math.abs(k)));
      disc(g, c.size, k > 0 ? PALE : shade(c.side[0]), c);
    } else {
      const wob = c.t >= 1 ? 1 + Math.sin(clock * 9) * 0.015 : 1;
      g.scale(wob, wob);
      if (c.state === 'first') disc(g, c.size, shade(c.t * 0.12), c, c.t);
      else disc(g, c.size, shade(c.side[0]), c);
      // 旁邊的小弧線是火候
      if (c.t < 1) {
        g.strokeStyle = '#FFCF33';
        g.lineWidth = 6;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(0, 0, c.size + 9, -Math.PI / 2, -Math.PI / 2 + TAU * c.t);
        g.stroke();
      }
    }
    g.restore();
  }

  function tower3d(g) {
    g.fillStyle = 'rgba(18,52,59,.16)';
    g.beginPath();
    g.ellipse(PLATE.x, PLATE.y + 58, 150, 12, 0, 0, TAU);
    g.fill();
    g.drawImage(ctx.img('pancake/plate.svg'), PLATE.x - 170, PLATE.y - 30, 340, 90);
    stack.forEach((s, i) => {
      const y = PLATE.y - 12 - (i + 1) * THICK;
      const w = s.size * 1.08 * (1 + s.squash * 0.07);
      const h = THICK * (1 - s.squash * 0.18);
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.fillStyle = PALE;
      g.beginPath();
      g.roundRect(PLATE.x - w, y + THICK - h, w * 2, h + 3, 13);
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = shade(s.top);
      g.fillRect(PLATE.x - w, y + THICK - h, w * 2, 10);
      g.fillStyle = shade(s.bottom);
      g.fillRect(PLATE.x - w, y + THICK - 6, w * 2, 12);
      g.restore();
      g.stroke();
    });
    if (!syrup.some((v) => v > 0)) return;
    // 糖漿：上面一層，往下流幾道
    const y = topY();
    const w = topR();
    g.fillStyle = '#A8561E';
    g.strokeStyle = '#6E3410';
    g.lineWidth = 3;
    for (let b = 0; b < BINS; b++) {
      if (syrup[b] < 0.05) continue;
      const x = PLATE.x + ((b / (BINS - 1)) * 2 - 1) * (w - 12);
      const len = 9 + drip[b] * syrup[b] * Math.min(72, stack.length * THICK * 0.62);
      g.beginPath();
      g.roundRect(x - (w / BINS) * 1.15, y - 5, (w / BINS) * 2.3, len, 9);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.35)';
    for (let b = 1; b < BINS - 1; b += 2) if (syrup[b] > 0.4) g.fillRect(PLATE.x + ((b / (BINS - 1)) * 2 - 1) * (w - 12) - 4, y - 1, 8, 4);
  }
}
