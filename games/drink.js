import { Scene } from '../js/core/scene.js';
import { clamp, easeOut, lerp, ramp, TAU, W, H } from '../js/core/util.js';

// cups：幾杯；tops：每杯幾種配料；milk、sugar：有沒有這道；teas、jars：架上擺幾種茶和配料
const LEVELS = [
  { cups: 2, tops: 1, milk: true, teas: 2, jars: 2 }, { cups: 2, tops: 1, milk: true, sugar: true, teas: 2, jars: 2 }, { cups: 2, tops: 2, milk: true, sugar: true, teas: 2, jars: 3 },
  { cups: 3, tops: 1, milk: true, sugar: true, teas: 2, jars: 3 }, { cups: 3, tops: 1, milk: true, sugar: true, teas: 3, jars: 3 },
  { cups: 3, tops: 2, milk: true, sugar: true, teas: 3, jars: 3 }, { cups: 4, tops: 1, milk: true, sugar: true, teas: 3, jars: 3 },
  { cups: 4, tops: 2, milk: true, sugar: true, teas: 3, jars: 3 }, { cups: 5, tops: 1, milk: true, sugar: true, teas: 3, jars: 3 },
  { cups: 5, tops: 2, milk: true, sugar: true, teas: 3, jars: 3 },
];
const TEA = { 1: '#B5562B', 2: '#B9C95A', 3: '#D99A3D', 4: '#B497D6', 5: '#7FA650', 6: '#F28CA6' };
const NAMES = {
  'tea-1': '紅茶', 'tea-2': '綠茶', 'tea-3': '烏龍茶', 'tea-4': '芋頭', 'tea-5': '抹茶', 'tea-6': '草莓',
  'top-1': '珍珠', 'top-2': '椰果', 'top-3': '布丁', 'top-4': '紅豆', 'top-5': '仙草', milk: '鮮奶', sugar: '糖漿', ice: '冰塊',
};
const CUP = { x: 480, top: 158, bottom: 500, a: 106, b: 76 };
const PIECES = 14;

const mixColor = (a, b, t) => {
  const v = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(lerp(v(a, i), v(b, i), t)).toString(16).padStart(2, '0')).join('')}`;
};

export const needs = () => ({
  assets: ['drink/bg.svg', 'drink/ice.svg', 'drink/milk.svg', 'drink/sugar.svg',
    ...[1, 2, 3, 4, 5].map((i) => `drink/top-${i}.svg`), ...[1, 2, 3, 4, 5, 6].flatMap((i) => [`drink/tea-${i}.svg`, `drink/guest-${i}.svg`])],
});

export default function drink(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const set = LEVELS[lv];
  const teas = r.shuffle([1, 2, 3, 4, 5, 6]).slice(0, set.teas).map((i) => `tea-${i}`);
  const jars = r.shuffle([1, 2, 3, 4, 5]).slice(0, set.jars).map((i) => `top-${i}`);
  const shelf = [...jars, ...teas, ...(set.milk ? ['milk'] : []), ...(set.sugar ? ['sugar'] : []), 'ice'];
  const step = Math.min(140, 930 / shelf.length);
  const spots = shelf.map((id, i) => ({ id, x: W / 2 + (i - (shelf.length - 1) / 2) * step, y: 632, size: Math.min(130, step - 2), bump: 0, no: 0 }));
  const guests = r.shuffle([1, 2, 3, 4, 5, 6]);
  const SHAKE = ramp(lv, 2600, 4200);

  const orders = Array.from({ length: set.cups }, (_, i) => {
    const items = [...r.shuffle(jars).slice(0, set.tops), teas[i % teas.length], ...(set.milk && (lv < 4 || r() < 0.75) ? ['milk'] : [])].map((id) => ({ id, need: 1, got: 0 }));
    if (set.sugar) items.push({ id: 'sugar', need: r.int(1, 3), got: 0 });
    items.push({ id: 'ice', need: r.int(2, 5), got: 0 });
    return { guest: guests[i % 6], items };
  });
  const STEPS = [
    { label: '加料', icon: 'drink/top-1' }, { label: '搖一搖', icon: 'ui/cat-make' }, { label: '封膜', icon: 'hand' }, { label: '端上桌', icon: 'drink/guest-1' },
  ];
  ctx.setSteps(STEPS);

  let n = 0;
  let order;
  let phase; // fill → shake → seal → straw → serve
  let cup;
  let pouring = null;
  let hint = 0;
  let clock = 0;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('drink/bg.svg'), 0, 0, W, H));

  const doneItems = () => order.items.reduce((s, it) => s + it.got / it.need, 0) / order.items.length;
  function progress() {
    const inCup = { fill: doneItems() * 0.6, shake: 0.6 + 0.2 * clamp(cup.mix), seal: 0.8 + 0.1 * cup.press, straw: 0.9, serve: 1 }[phase];
    ctx.setProgress(Math.min((n + inCup) / orders.length, n + 1 === orders.length && phase === 'serve' ? 1 : 0.99));
  }
  function enter(name) {
    phase = name;
    const at = { fill: 0, shake: 1, seal: 2, straw: 3 }[name];
    if (at !== undefined) ctx.setStep(at);
    ctx.say({
      fill: orders.length > 1 ? `第 ${n + 1} 杯。照右邊的單子加料，按住倒，冰塊和糖漿一下一下加。` : '照右邊的單子加料，按住倒，冰塊一塊一塊加。',
      shake: '蓋好了，抓住杯子用力搖。',
      seal: '把封膜機往下拉到底。',
      straw: '點一下杯口，把吸管插進去。',
      serve: '做好了，請慢用。',
    }[name]);
    progress();
  }
  function next() {
    order = orders[n];
    cup = { x: CUP.x, y: 0, a: 0, vx: 0, vy: 0, pieces: [], ice: [], liquid: [], mix: 0, lid: 0, press: 0, film: false, straw: -1, slide: 0, seed: r() * TAU };
    enter('fill');
  }
  next();

  const level = () => cup.liquid.reduce((s, l) => s + l.h, 0);
  const halfAt = (y) => lerp(CUP.b, CUP.a, (CUP.bottom - y) / (CUP.bottom - CUP.top));

  // 配料一排一排疊在杯底
  function pieceSpot(i) {
    let row = 0;
    let k = i;
    for (;;) {
      const fit = Math.floor((halfAt(CUP.bottom - 16 - row * 21) * 2 - 14) / 23);
      if (k < fit) return [(k - (fit - 1) / 2) * 23, CUP.bottom - 17 - row * 21];
      k -= fit;
      row++;
    }
  }

  function add(it, dt, first) {
    const { id } = it;
    if (id === 'ice' || id === 'sugar') {
      if (!first) return;
      it.got++;
      if (id === 'ice') {
        cup.ice.push({ t: 0, a: r() * TAU, k: cup.ice.length });
        ctx.audio.hit({ f: 2800 + r() * 900, q: 4, t: 0.06, gain: 0.4 });
      } else {
        pourLiquid('sugar', '#E8A02C', 0.035);
        ctx.audio.tone({ f: 240, to: 160, t: 0.12, gain: 0.25 });
      }
    } else if (id.startsWith('top')) {
      const before = Math.floor(it.got * PIECES);
      it.got = Math.min(1, it.got + dt * 0.85);
      for (let i = before; i < Math.floor(it.got * PIECES + 1e-6); i++) {
        cup.pieces.push({ id, t: 0, spot: pieceSpot(cup.pieces.length), a: r() * TAU, dx: r.range(-26, 26) });
        ctx.audio.tone({ f: 300 + r() * 160, to: 200, t: 0.05, gain: 0.16 });
      }
    } else {
      const share = id === 'milk' ? 0.2 : order.items.some((q) => q.id === 'milk') ? 0.5 : 0.7;
      const d = Math.min(1 - it.got, dt * 0.8);
      it.got += d;
      if (it.got > 0.999) it.got = 1;
      pourLiquid(id, id === 'milk' ? '#FFF7E8' : TEA[id.at(-1)], share * d);
      ctx.audio.loop('hose', 0.3);
    }
    progress();
    if (it.got >= it.need) {
      ctx.audio.tone({ f: 700, to: 940, t: 0.1, gain: 0.16 });
      pouring = null;
      if (order.items.every((q) => q.got >= q.need)) setTimeout(() => { if (phase === 'fill') { ctx.audio.click(); enter('shake'); } }, 450);
    }
  }
  function pourLiquid(id, color, h) {
    const l = cup.liquid.find((q) => q.id === id);
    if (l) l.h += h;
    else cup.liquid.push({ id, color, h });
    // 糖漿沉在下面，鮮奶浮在上面
    const rank = { sugar: 0, milk: 2 };
    cup.liquid.sort((a, b) => (rank[a.id] ?? 1) - (rank[b.id] ?? 1));
  }

  return {
    get state() { return { phase, spots, order, cup, CUP, n, orders }; },
    get cursor() { return phase === 'fill' || phase === 'serve' ? null : 'hand'; },
    hint() { hint = 1.8; },
    down(p) {
      if (phase === 'fill') {
        const s = spots.find((q) => Math.abs(p.x - q.x) < step / 2 && p.y > 550);
        if (!s) return;
        s.bump = 1;
        const it = order.items.find((q) => q.id === s.id);
        if (it && it.got < it.need) {
          pouring = { it, s };
          add(it, 0.03, true);
          if (it.id === 'ice' || it.id === 'sugar') pouring = null;
        } else {
          s.no = 1;
          ctx.audio.tone({ f: 200, to: 160, t: 0.08, gain: 0.14 });
          ctx.say(it ? `${NAMES[s.id]}已經夠了。` : `這杯沒有要加${NAMES[s.id]}。`);
        }
      } else if (phase === 'straw' && cup.straw < 0 && Math.abs(p.x - CUP.x) < 150 && p.y < 420) {
        cup.straw = 0;
      }
    },
    up() { pouring = null; },
    update(dt, p) {
      clock += dt;
      hint = Math.max(0, hint - dt);
      for (const s of spots) { s.bump = Math.max(0, s.bump - dt * 5); s.no = Math.max(0, s.no - dt * 2.5); }
      if (pouring && p.down) add(pouring.it, dt, false);
      for (const q of cup.pieces) q.t = Math.min(1, q.t + dt * 3.2);
      for (const q of cup.ice) q.t = Math.min(1, q.t + dt * 3);

      let tx = CUP.x;
      let ty = 0;
      if (phase === 'shake') {
        cup.lid = Math.min(1, cup.lid + dt * 5);
        if (p.down) {
          tx = clamp(p.x, 180, 780);
          ty = clamp(p.y - 330, -90, 70);
          const d = p.segs.reduce((s, [a, b, c, e]) => s + Math.hypot(c - a, e - b), 0);
          const before = cup.mix;
          cup.mix = Math.min(1, cup.mix + d / SHAKE);
          if (Math.floor(before * 26) !== Math.floor(cup.mix * 26)) ctx.audio.hit({ f: 1700 + r() * 1200, q: 3, t: 0.05, gain: 0.4 });
          ctx.audio.loop('scrub', clamp(p.speed / 1500) * 0.6);
          progress();
          if (cup.mix >= 1) { ctx.audio.step(); enter('seal'); }
        }
      } else {
        cup.lid = Math.max(0, cup.lid - dt * 5);
      }
      if (phase === 'seal' && Math.abs(cup.x - CUP.x) < 6) {
        if (p.down) {
          const d = p.segs.reduce((s, [, b, , e]) => s + Math.max(0, e - b), 0);
          const before = cup.press;
          cup.press = Math.min(1, cup.press + d / 190);
          if (before < cup.press) ctx.audio.loop('mower', 0.25);
          progress();
          if (cup.press >= 1) {
            cup.film = true;
            ctx.audio.click();
            ctx.audio.whoosh();
            ctx.fx.spray(CUP.x, CUP.top, 10, { color: ['#fff', '#C9DADB'], speed: 130, g: -60, r: 9, life: 0.7 });
            enter('straw');
          }
        }
      } else if (cup.film) cup.press = Math.max(0, cup.press - dt * 3);
      if (cup.straw >= 0 && phase === 'straw') {
        cup.straw = Math.min(1, cup.straw + dt * 6);
        if (cup.straw >= 1) {
          ctx.audio.pop();
          navigator.vibrate?.(12);
          ctx.fx.sparkle(CUP.x, CUP.top, 8, 80);
          enter('serve');
        }
      }
      if (phase === 'serve') {
        cup.slide += dt;
        if (cup.slide > 0.5) tx = CUP.x - easeOut(clamp((cup.slide - 0.5) / 0.6)) * 170;
        if (cup.slide > 0.9 && Math.random() < dt * 8) ctx.fx.sparkle(150, 330, 1, 80);
        if (cup.slide > 1.7) {
          if (n + 1 < orders.length) { n++; next(); return; }
          ctx.finish();
        }
      }
      // 杯子像掛在手上，會甩
      const ax = (tx - cup.x) * 260 - cup.vx * 22;
      cup.vx += ax * dt;
      cup.x += cup.vx * dt;
      cup.y += (ty - cup.y) * Math.min(1, dt * 16);
      cup.a = clamp(cup.vx / 2600, -0.5, 0.5);
    },
    draw(g) {
      scene.draw(g);
      const happy = phase === 'serve' ? Math.abs(Math.sin(cup.slide * 7)) * 14 : 0;
      g.save(); // 站在檯面後面
      g.beginPath();
      g.rect(0, 0, 400, 540);
      g.clip();
      g.drawImage(ctx.img(`drink/guest-${order.guest}.svg`), 30, 322 - happy, 236, 236);
      g.restore();
      card(g);
      for (const s of spots) {
        const k = 1 + Math.sin(s.bump * Math.PI) * 0.1;
        const x = s.x + Math.sin(s.no * 24) * 6 * s.no;
        const it = order.items.find((q) => q.id === s.id);
        g.drawImage(ctx.img(`drink/${s.id}.svg`), x - (s.size * k) / 2, s.y - (s.size * k) / 2, s.size * k, s.size * k);
        if (hint > 0 && phase === 'fill' && it && it.got < it.need) {
          g.save();
          g.globalAlpha = Math.abs(Math.sin(hint * 5));
          g.strokeStyle = '#F2789F';
          g.lineWidth = 7;
          g.beginPath();
          g.roundRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size, 16);
          g.stroke();
          g.restore();
        }
      }
      glass(g);
      if (phase === 'seal' || cup.press > 0) press(g);
    },
  };

  function card(g) {
    const rowH = 58;
    const h = order.items.length * rowH + 40;
    const x = 704;
    const y = Math.max(40, 280 - h / 2);
    g.save();
    g.fillStyle = 'rgba(18,52,59,.2)';
    g.fillRect(x + 6, y + 8, 226, h);
    g.fillStyle = '#FFFDF6';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(x, y, 226, h, 8);
    g.fill();
    g.stroke();
    g.fillStyle = '#F2789F';
    g.beginPath();
    g.roundRect(x + 78, y - 12, 70, 24, 6);
    g.fill();
    g.stroke();
    order.items.forEach((it, i) => {
      const cy = y + 22 + (i + 0.5) * rowH;
      g.drawImage(ctx.img(`drink/${it.id}.svg`), x + 14, cy - 27, 54, 54);
      const full = it.got >= it.need;
      if (it.id === 'ice' || it.id === 'sugar') {
        for (let k = 0; k < it.need; k++) {
          g.fillStyle = k < it.got ? '#1F7A55' : '#DCE6E8';
          g.lineWidth = 2.5;
          g.beginPath();
          g.arc(x + 87 + k * 21, cy, 8, 0, TAU);
          g.fill();
          g.stroke();
        }
      } else {
        g.lineWidth = 3;
        g.fillStyle = '#DCE6E8';
        g.beginPath();
        g.roundRect(x + 80, cy - 9, 96, 18, 9);
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = '#1F7A55';
        g.fillRect(x + 80, cy - 9, 96 * it.got, 18);
        g.restore();
        g.stroke();
      }
      if (full) {
        g.strokeStyle = '#1F7A55';
        g.lineWidth = 6;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(x + 188, cy);
        g.lineTo(x + 196, cy + 8);
        g.lineTo(x + 211, cy - 10);
        g.stroke();
        g.strokeStyle = '#12343B';
      }
    });
    g.restore();
  }

  function outline(g, grow = 0) {
    g.beginPath();
    g.moveTo(-CUP.a - grow, CUP.top);
    g.lineTo(-CUP.b - grow, CUP.bottom - 14);
    g.quadraticCurveTo(-CUP.b - grow + 2, CUP.bottom + grow, -CUP.b + 16, CUP.bottom + grow);
    g.lineTo(CUP.b - 16, CUP.bottom + grow);
    g.quadraticCurveTo(CUP.b + grow - 2, CUP.bottom + grow, CUP.b + grow, CUP.bottom - 14);
    g.lineTo(CUP.a + grow, CUP.top);
    g.closePath();
  }

  function glass(g) {
    const slosh = phase === 'shake' ? clamp(Math.abs(cup.vx) / 900) : 0;
    g.fillStyle = 'rgba(18,52,59,.18)';
    g.beginPath();
    g.ellipse(cup.x, CUP.bottom + 10, 92, 12, 0, 0, TAU);
    g.fill();
    // 正在倒的那一道
    if (pouring && !pouring.it.id.startsWith('top') && pouring.it.got < 1) {
      g.fillStyle = pouring.it.id === 'milk' ? '#FFF7E8' : TEA[pouring.it.id.at(-1)];
      const to = CUP.bottom - level() * (CUP.bottom - CUP.top);
      g.beginPath();
      g.roundRect(CUP.x - 8 + Math.sin(clock * 30), -10, 16, to + 14, 8);
      g.fill();
    }
    g.save();
    g.translate(cup.x, cup.y + 330);
    g.rotate(cup.a);
    g.translate(0, -330);
    outline(g);
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.fill();
    g.save();
    g.clip();
    const full = CUP.bottom - CUP.top;
    const all = level();
    if (all > 0) {
      const mixed = cup.liquid.reduce((c, l, i) => (i ? mixColor(c.color, l.color, l.h / (c.h += l.h)) && { h: c.h, color: mixColor(c.color, l.color, l.h / c.h) } : { h: l.h, color: l.color }), null).color;
      let y = CUP.bottom + 2;
      cup.liquid.forEach((l, i) => {
        const h = l.h * full;
        g.fillStyle = mixColor(l.color, mixed, cup.mix);
        g.save();
        g.translate(0, y - h);
        g.rotate(-cup.a * 1.4);
        g.beginPath();
        // 層和層之間有一點波浪，搖勻之後就看不到了
        g.moveTo(-160, 0);
        for (let x = -160; x <= 160; x += 16) g.lineTo(x, Math.sin(x * 0.05 + cup.seed + i * 2 + clock * (1 + slosh * 20)) * (4 + slosh * 12) * (i === cup.liquid.length - 1 ? 0.6 + slosh : 1 - cup.mix));
        g.lineTo(160, h + 40);
        g.lineTo(-160, h + 40);
        g.fill();
        g.restore();
        y -= h;
      });
      // 搖出來的泡沫
      if (cup.mix > 0.2) {
        g.fillStyle = 'rgba(255,255,255,.7)';
        for (let i = 0; i < 16 * cup.mix; i++) {
          g.beginPath();
          g.arc(-92 + i * 12.5, CUP.bottom - all * full + 4 + Math.sin(i * 5) * 5, 6 + (i % 3) * 2, 0, TAU);
          g.fill();
        }
      }
    }
    for (const q of cup.pieces) piece(g, q, slosh);
    for (const q of cup.ice) {
      const surface = CUP.bottom - all * full;
      const row = Math.floor(q.k / 3);
      const x = ((q.k % 3) - 1) * 56 + (row % 2 ? 14 : -6) + Math.sin(clock * 24 + q.k) * slosh * 12;
      const rest = all > 0.12 ? surface + 12 + row * 38 : CUP.bottom - 24 - Math.ceil(cup.pieces.length / 6) * 21 - row * 42;
      const y = lerp(40, rest, q.t * q.t) + Math.cos(clock * 21 + q.k * 2) * slosh * 14;
      g.save();
      g.translate(x, y);
      g.rotate(q.a + Math.sin(clock * 1.5 + q.k) * 0.06);
      g.fillStyle = 'rgba(224,246,255,.78)';
      g.strokeStyle = '#5CA9C4';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(-20, -20, 40, 40, 8);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.fillRect(-12, -13, 14, 6);
      g.restore();
    }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath();
    g.moveTo(-CUP.a + 15, CUP.top + 22);
    g.lineTo(-CUP.a + 27, CUP.top + 22);
    g.lineTo(-CUP.b + 21, CUP.bottom - 60);
    g.lineTo(-CUP.b + 13, CUP.bottom - 60);
    g.fill();
    g.strokeStyle = '#12343B';
    g.lineWidth = 6;
    g.lineJoin = 'round';
    outline(g);
    g.stroke();
    if (cup.straw >= 0) straw(g, lerp(-170, 0, cup.straw));
    // 杯口：開著、封膜、或蓋著雪克蓋
    g.fillStyle = cup.film ? '#F2789F' : '#F4FAFA';
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(-CUP.a - 9, CUP.top - 9, CUP.a * 2 + 18, 18, 9);
    g.fill();
    g.stroke();
    if (cup.film) {
      g.fillStyle = 'rgba(255,255,255,.6)';
      g.fillRect(-CUP.a + 6, CUP.top - 4, 70, 5);
    }
    if (cup.lid > 0) {
      g.save();
      g.globalAlpha = cup.lid;
      g.translate(0, (1 - cup.lid) * -60);
      g.fillStyle = '#C9DADB';
      g.beginPath();
      g.moveTo(-CUP.a - 12, CUP.top + 10);
      g.lineTo(-CUP.a + 14, CUP.top - 62);
      g.quadraticCurveTo(0, CUP.top - 104, CUP.a - 14, CUP.top - 62);
      g.lineTo(CUP.a + 12, CUP.top + 10);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#A9BCC1';
      g.beginPath();
      g.roundRect(-30, CUP.top - 110, 60, 28, 8);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.7)';
      g.fillRect(-CUP.a + 28, CUP.top - 52, 12, 50);
      g.restore();
    }
    g.restore();
    if (phase === 'straw' && cup.straw < 0) {
      g.save();
      g.translate(CUP.x, Math.sin(clock * 4) * 8);
      straw(g, -170);
      g.restore();
    }
  }

  function straw(g, dy) {
    g.save();
    g.translate(18, dy);
    g.rotate(0.08);
    g.fillStyle = '#5CC3E8';
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(-12, 46, 24, 122, 4);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.fillRect(-6, 52, 5, 108);
    g.restore();
  }

  function piece(g, q, slosh) {
    const [sx, sy] = q.spot;
    const x = lerp(q.dx, sx, q.t) + Math.sin(clock * 26 + sx) * slosh * 10;
    const y = lerp(30, sy, q.t * q.t) - Math.abs(Math.sin(clock * 19 + sx * 2)) * slosh * 60;
    g.save();
    g.translate(x, y);
    g.strokeStyle = '#12343B';
    g.lineWidth = 2;
    if (q.id === 'top-1') {
      g.fillStyle = '#3B2218';
      g.beginPath();
      g.arc(0, 0, 11, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.65)';
      g.beginPath();
      g.arc(-4, -4, 3, 0, TAU);
      g.fill();
    } else if (q.id === 'top-4') {
      g.rotate(q.a);
      g.fillStyle = '#A83232';
      g.beginPath();
      g.ellipse(0, 0, 11, 8, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(-5, -4, 6, 2.5);
    } else {
      g.rotate(Math.sin(q.a) * 0.4);
      g.fillStyle = { 'top-2': 'rgba(244,250,250,.92)', 'top-3': '#FFCF4A', 'top-5': '#24443F' }[q.id];
      g.beginPath();
      g.roundRect(-10, -10, 20, 20, 4);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(-6, -7, 9, 3);
    }
    g.restore();
  }

  function press(g) {
    const y = lerp(56, CUP.top - 10, easeOut(cup.press));
    g.save();
    g.fillStyle = '#8FA6AC';
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    for (const x of [-150, 126]) {
      g.beginPath();
      g.roundRect(CUP.x + x, -10, 24, y + 16, 4);
      g.fill();
      g.stroke();
    }
    g.fillStyle = '#E8533F';
    g.beginPath();
    g.roundRect(CUP.x - 168, y - 52, 336, 46, 14);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.fillRect(CUP.x - 150, y - 44, 220, 7);
    g.fillStyle = '#C9DADB';
    g.beginPath();
    g.roundRect(CUP.x - 124, y - 8, 248, 14, 5);
    g.fill();
    g.stroke();
    if (phase === 'seal') {
      const bob = Math.sin(clock * 6) * 7;
      g.fillStyle = '#FFCF33';
      g.beginPath();
      g.moveTo(CUP.x + 182, y - 34 + bob);
      g.lineTo(CUP.x + 222, y - 34 + bob);
      g.lineTo(CUP.x + 202, y + 2 + bob);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();
  }
}
