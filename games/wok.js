import { INK, near, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 5;
const [HALF, DEEP, BOTTOM] = [250, 132, 592]; // 鍋子內側：半寬、深度、鍋底高度
const BINS = 13;
const PULL = 210;
const ITEMS = { egg: ['蛋', '#FFD24A'], meat: ['肉絲', '#B5563C'], shrimp: ['蝦仁', '#FF9C7A'], onion: ['蔥花', '#5DB13F'], corn: ['玉米', '#FFE14F'], soy: ['醬油', '#7A4322'] };
const NAMES = Object.keys(ITEMS);
const BOWL = NAMES.map((id, i) => ({ id, x: i < 3 ? 84 : 876, y: 214 + (i % 3) * 122 }));
export const needs = () => ({ assets: ['bg', 'wok', 'stove', ...NAMES.map((q) => `i-${q}`)].map((q) => `wok/${q}.svg`) });

export default function wok(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const fire = ramp(lv, 0.95, 1.75);
  const steps = rampInt(lv, 2, 6);
  const patience = ramp(lv, 7, 3.6);
  const wild = ramp(lv, 30, 190); // 甩起來會往旁邊飄多少
  const plan = ['egg', ...r.shuffle(['meat', 'shrimp', 'onion', 'corn', 'soy'])].slice(0, steps).map((id, i) => ({ id, at: 0.12 + (i * 0.68) / steps, state: 'wait' }));
  const floats = new Floats();
  const bits = [];
  let lives = LIVES;
  let panX = 480;
  let goX = 480;
  let from = null;
  let pull = 0;
  let side = 0;
  let clock = 0;
  let cook = 0;
  let lost = 0;
  let burnt = 0;
  let tossed = 0;
  let cue = null;
  let over = false;
  const floor = (u) => BOTTOM - DEEP * u * u;
  const uOf = (x) => (x - panX) / HALF;
  const air = () => bits.some((b) => b.air);
  const add = (kind, n, drop) => { for (let i = 0; i < n; i++) bits.push({ kind, air: true, x: panX + r.range(-90, 90), y: drop - r.range(0, 90), vx: r.range(-20, 20), vy: 0, hot: 0, done: 0, a: r() * TAU, va: r.range(-4, 4), flip: r() < 0.5 }); };
  add('rice', 40, 380);
  ctx.say('往下拉再放開就甩鍋。飯在空中時，左右移動鍋子把它接回來。');

  function settle(b) {
    const heap = Array(BINS).fill(0);
    for (const q of bits) if (!q.air && q !== b) heap[q.bin]++;
    let k = clamp(Math.round((uOf(b.x) * 0.5 + 0.5) * (BINS - 1)), 1, BINS - 2);
    const top = (i) => floor(((i / (BINS - 1)) * 2 - 1) * 0.94) - heap[i] * 15;
    // 往低的地方滾
    for (let t = 0; t < BINS; t++) { const n = [k - 1, k + 1].filter((i) => i > 0 && i < BINS - 1).sort((p, q) => top(q) - top(p))[0]; if (top(n) > top(k) + 6) k = n; else break; }
    Object.assign(b, { air: false, bin: k, layer: heap[k], hot: 0, off: r.range(-7, 7) });
  }
  function hurt(words, x = 480, y = 260) {
    lives--;
    ctx.audio.hurt();
    floats.add(words, x, y, '#FF9A8A', 40);
    if (lives <= 0 && !over) { over = true; ctx.fail(`${words}，這鍋不能上桌。`); }
  }
  function toss(k, lean) {
    const h = r.range(-1, 1) * wild + lean * 160;
    const weak = k < 0.28;
    for (const b of bits) {
      if (b.air || (weak && b.layer < 2)) continue;
      const wide = 34 + 260 * Math.max(0, k - 0.62);
      Object.assign(b, { air: true, vy: -(430 + 640 * k) * r.range(0.86, 1.08), vx: h + r.range(-wide, wide) - (b.x - panX) * 0.35, va: r.range(-9, 9), flip: !b.flip });
    }
    tossed++;
    ctx.audio.whoosh();
    ctx.audio.hit({ f: 2600, q: 0.6, t: 0.5, gain: 0.35 });
    if (k > 0.35 && k < 0.8) { cook += 0.012; floats.add('鍋氣！', panX, 330, '#FFCF33', 32); }
    ctx.fx.spray(panX, 540, 10, { color: ['#FF9F4A', '#FFCF33', '#E8533F'], speed: 260, up: 160, g: -100, r: 7 });
  }
  function put(b) {
    if (!cue) { floats.add(cook > 0.9 ? '料都下完了' : '等牌子亮了再下', b.x < 480 ? 230 : 730, b.y, '#fff', 28); return; }
    if (cue.id !== b.id) { hurt('下錯料了', 480, 260); return; }
    cue.state = 'in';
    cue = null;
    add(b.id, b.id === 'soy' ? 3 : 6, 330);
    ctx.audio.step();
    floats.add(`${ITEMS[b.id][0]}下鍋`, 480, 260, '#fff', 40);
  }
  return {
    timed: true,
    down(p) {
      if (over) return;
      const b = BOWL.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 66);
      if (b) { put(b); return; }
      if (air()) { goX = p.x; from = null; } else from = [p.x, p.y];
    },
    move(p) {
      if (air()) { goX = p.x; from = null; return; }
      if (p.down && from) { pull = clamp((p.y - from[1]) / PULL); side = clamp((from[0] - p.x) / PULL, -1, 1); }
    },
    up() { if (from && pull > 0.12 && !air()) toss(pull, side); from = null; pull = 0; side = 0; },
    bot() {
      if (over) return null;
      if (cue) { const b = BOWL.find((q) => q.id === cue.id); return { tap: [b.x, b.y] }; }
      const fly = bits.filter((b) => b.air);
      if (fly.length) {
        const down = fly.filter((b) => b.vy > -300);
        const l = (down.length ? down : fly).map((b) => { const t = (b.vy + Math.sqrt(b.vy * b.vy + 2 * 1500 * Math.max(0, 540 - b.y))) / 1500; return b.x + b.vx * t; });
        return { move: [l.reduce((s, v) => s + v, 0) / l.length, 400] };
      }
      return bits.some((b) => b.hot > 1.9) ? { drag: [[480, 300], [480, 300 + PULL * 0.5]] } : null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const flying = air();
      const was = panX;
      panX = clamp(near(panX, flying ? goX : 480, (flying ? 820 : 260) * dt), 330, 630);
      for (const b of bits) {
        if (b.air) {
          b.vy += 1500 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.a += b.va * dt;
          const u = uOf(b.x);
          if (b.vy > 0 && Math.abs(u) < 0.98 && b.y > floor(u) - 26 && b.y < floor(u) + 60) { settle(b); if (Math.random() < 0.3) ctx.audio.hit({ f: 4200, q: 1, t: 0.06, gain: 0.1 }); }
          if (b.y > 730) {
            b.gone = true;
            lost++;
            if (lost % 4 === 0) { hurt('飯掉了一地', b.x, 620); if (over) return; }
          }
          continue;
        }
        const u = ((b.bin / (BINS - 1)) * 2 - 1) * 0.94;
        b.x += panX - was;
        b.x = near(b.x, panX + u * HALF + b.off, 500 * dt);
        b.y = near(b.y, floor(uOf(b.x)) - 12 - b.layer * 15, 900 * dt);
        const low = b.layer === 0;
        b.done = Math.min(1, b.done + dt * fire * (low ? 0.05 : 0.022));
        b.hot = low ? b.hot + dt * fire : Math.max(0, b.hot - dt);
        if (b.hot > 4.6 && !b.burnt) {
          b.burnt = true;
          burnt++;
          ctx.fx.spray(b.x, b.y, 4, { color: '#4A4A4A', speed: 60, g: -160, r: 8, life: 1 });
          if (burnt % 5 === 0) { hurt('燒焦了', b.x, 440); if (over) return; }
        }
      }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].gone) bits.splice(i, 1);
      cook = Math.min(1, cook + dt * fire * (flying ? 0.004 : 0.0125));
      ctx.audio.loop('foam', flying ? 0.1 : 0.28);
      if (!cue) {
        const next = plan.find((q) => q.state === 'wait');
        if (next && cook >= next.at) { cue = next; cue.state = 'now'; cue.t = patience; ctx.audio.coin(4); }
      } else {
        cue.t -= dt;
        if (cue.t <= 0) { cue.state = 'miss'; const n = ITEMS[cue.id][0]; cue = null; hurt(`忘了放${n}`); if (over) return; }
      }
      if (Math.random() < dt * 5) ctx.fx.add({ x: panX + r.range(-150, 150), y: 470, vy: -90, vx: r.range(-20, 20), r: r.range(8, 18), life: 1.2, color: 'rgba(255,255,255,.4)' });
      ctx.setProgress(cook);
      if (cook >= 1 && !cue && !flying) {
        over = true;
        if (!lost) ctx.event('nograin');
        ctx.finish(lost ? '起鍋！粒粒分明，香到隔壁桌都回頭。' : '一粒都沒掉，老闆請收我為徒！');
      }
    },
    draw(g) {
      g.drawImage(ctx.img('wok/bg.svg'), 0, 0, W, H);
      pic(g, ctx.img('wok/stove.svg'), 480, 672, 330);
      for (let i = 0; i < 9; i++) {
        const x = 480 + (i - 4) * 30;
        const h = (32 + Math.sin(clock * 13 + i * 2) * 10) * (0.7 + fire * 0.35);
        for (const [c, k] of [['#FF9F4A', 1], ['#5CC3E8', 0.55]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 13 * k, 640); g.quadraticCurveTo(x - 12 * k, 640 - h * 0.5 * k, x, 640 - h * k); g.quadraticCurveTo(x + 12 * k, 640 - h * 0.5 * k, x + 13 * k, 640); g.fill(); }
      }
      const dip = pull * 24;
      g.save();
      g.translate(panX, BOTTOM + dip);
      g.rotate(-side * 0.12 * pull);
      const s = HALF / 220;
      g.drawImage(ctx.img('wok/wok.svg'), -260 * s, -132 * s, 520 * s, 170 * s);
      g.restore();
      const size = ctx.narrow ? 17 : 15;
      for (const b of [...bits].sort((p, q) => (p.air ? 99 : p.layer) - (q.air ? 99 : q.layer))) grain(g, b, size, b.air ? 0 : dip);
      for (const b of BOWL) {
        const on = cue?.id === b.id;
        const up = on ? Math.abs(Math.sin(clock * 7)) * 9 : 0;
        if (on) { g.fillStyle = 'rgba(255,207,51,.85)'; g.beginPath(); g.arc(b.x, b.y, 68 + Math.sin(clock * 9) * 4, 0, TAU); g.fill(); }
        const used = plan.some((q) => q.id === b.id && q.state === 'in');
        g.globalAlpha = used ? 0.45 : 1;
        pic(g, ctx.img(`wok/i-${b.id}.svg`), b.x, b.y - up, 112);
        g.globalAlpha = 1;
        text(g, ITEMS[b.id][0], b.x, b.y + 52, { size: 24 });
      }
      if (cue) {
        tile(g, 330, 96, 300, 86, '#FFF3D1', { r: 16, line: 5, shine: false });
        text(g, `現在下${ITEMS[cue.id][0]}！`, 480, 126, { size: 32, fill: INK, line: null });
        bar(g, 360, 150, 240, 20, cue.t / patience, cue.t < 1.5 ? '#E8533F' : '#FF9F4A');
      }
      const hot = Math.max(0, ...bits.map((b) => (b.burnt ? 0 : b.hot)));
      if (hot > 2.6 && !air()) text(g, '快焦了，甩鍋！', 480, 380, { size: 36 + Math.sin(clock * 14) * 3, fill: '#FF9A8A' });
      if (from && pull > 0.05) {
        const good = pull > 0.35 && pull < 0.8;
        tile(g, 806, 556, 40, 140, '#fff', { r: 14, shine: false });
        g.fillStyle = '#B9E08A';
        g.fillRect(810, 692 - 132 * 0.8, 32, 132 * 0.45);
        g.fillStyle = good ? '#6CBF4B' : '#E8533F';
        g.fillRect(816, 692 - 132 * pull, 20, 132 * pull);
        text(g, pull >= 0.8 ? '太大力' : good ? '剛好' : '小力', 826, 536, { size: 25 });
      }
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 330, 14, 300, 46, `熟了 ${Math.floor(cook * 100)}%`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function grain(g, b, s, dip) {
    const brown = clamp((b.hot - 2.2) / 2.4);
    g.save();
    g.translate(b.x, b.y + dip);
    g.rotate(b.a);
    g.lineWidth = 3;
    g.strokeStyle = b.burnt ? '#241A14' : '#8A5A33';
    if (b.kind === 'rice') {
      g.fillStyle = b.burnt ? '#3B2A20' : `hsl(${lerp(46, 34, b.done)} ${lerp(60, 82, b.done)}% ${lerp(93, 74, b.done) - brown * 38}%)`;
      g.beginPath();
      g.ellipse(-s * 0.35, 0, s * 0.72, s * 0.52, 0.5, 0, TAU);
      g.ellipse(s * 0.4, -s * 0.12, s * 0.7, s * 0.5, -0.4, 0, TAU);
      g.stroke();
      g.fill();
    } else {
      g.fillStyle = b.burnt ? '#3B2A20' : ITEMS[b.kind][1];
      g.beginPath();
      if (b.kind === 'shrimp') g.arc(0, 0, s * 0.75, 0.3, 4.6); else g.roundRect(-s * 0.95, -s * 0.5, s * 1.9, s, b.kind === 'meat' ? 4 : s * 0.45);
      g.stroke();
      g.fill();
    }
    g.restore();
  }
}
