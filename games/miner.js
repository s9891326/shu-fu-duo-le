import { Scene } from '../js/core/scene.js';
import { Floats, clock as clockBar, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const TIME = 60;
const O = { x: 480, y: 132 }; // 絞盤
const SWING = 1.24;
const REST = 46;
const KINDS = {
  small: { img: 'gold', r: 21, worth: 60, pull: 420 },
  mid: { img: 'gold', r: 36, worth: 160, pull: 250 },
  huge: { img: 'gold', r: 60, worth: 450, pull: 120 },
  pebble: { img: 'rock', r: 27, worth: 10, pull: 230 },
  rock: { img: 'rock', r: 46, worth: 20, pull: 110 },
  gem: { img: 'gem', r: 19, worth: 500, pull: 440 },
  bag: { img: 'bag', r: 30, worth: 0, pull: 330 },
  mole: { img: 'mole', r: 30, worth: 380, pull: 380 },
};
// 每關埋什麼
const LEVELS = [
  { small: 6, mid: 4, huge: 1, pebble: 2 }, { small: 6, mid: 4, huge: 1, pebble: 3, rock: 1 }, { small: 6, mid: 3, huge: 2, pebble: 3, rock: 2, gem: 1 },
  { small: 5, mid: 4, huge: 1, rock: 3, bag: 2, gem: 1 }, { small: 5, mid: 3, huge: 2, pebble: 3, rock: 3, bag: 2, gem: 1 }, { small: 5, mid: 3, huge: 1, rock: 3, mole: 2, gem: 1 },
  { small: 5, mid: 3, huge: 2, pebble: 3, rock: 4, bag: 2, mole: 1, gem: 1 }, { small: 5, mid: 2, huge: 2, rock: 5, mole: 3, gem: 1 },
  { small: 4, mid: 3, huge: 2, pebble: 4, rock: 5, bag: 3, mole: 2, gem: 2 }, { small: 4, mid: 2, huge: 2, pebble: 4, rock: 6, bag: 2, mole: 3, gem: 3 },
];
const GOAL = [700, 850, 1050, 1200, 1400, 1600, 1800, 2050, 2400, 2800];
const BOOM = { x: 826, y: 92, w: 118, h: 44 };

export const needs = () => ({ assets: ['bg', 'miner', 'claw', 'gold', 'rock', 'gem', 'bag', 'mole'].map((n) => `miner/${n}.svg`) });

export default function miner(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const goal = GOAL[lv];
  const sway = ramp(lv, 1.35, 1.9);
  const items = [];
  const floats = new Floats();
  let time = TIME;
  let money = 0;
  let shown = 0;
  let bombs = rampInt(lv, 1, 3);
  let phase = 0;
  let clock = 0;
  let over = false;
  let tug = 0;
  const claw = { a: 0, len: REST, mode: 'swing', got: null };
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('miner/bg.svg'), 0, 0, W, H));
  ctx.say(`一分鐘內挖到 ${goal} 元。按一下放爪子，太重的可以丟炸藥。`);

  // 大的先埋，貴的埋深一點，彼此不重疊
  const list = Object.entries(LEVELS[lv]).flatMap(([kind, n]) => Array(n).fill(kind)).sort((a, b) => KINDS[b].r - KINDS[a].r);
  for (const kind of list) {
    const k = KINDS[kind];
    const deep = kind === 'gem' ? 480 : kind === 'huge' ? 400 : 230;
    for (let t = 0; t < 400; t++) {
      const x = r.range(50 + k.r, 910 - k.r);
      const y = r.range(deep, 700 - k.r);
      // 爪子轉不到的角落不放
      if (Math.abs(Math.atan2(x - O.x, y - O.y)) > SWING - 0.06) continue;
      if (items.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + k.r + 14)) continue;
      items.push({ ...k, kind, x, y, dir: r() < 0.5 ? -1 : 1, tilt: r.range(-0.4, 0.4) });
      break;
    }
  }

  const tipAt = (a, len) => [O.x + Math.sin(a) * len, O.y + Math.cos(a) * len];
  // 照這個角度放下去會碰到誰
  function first(a) {
    for (let len = REST; len < 900; len += 8) {
      const [x, y] = tipAt(a, len);
      if (x < 8 || x > W - 8 || y > H - 8) return null;
      const q = items.find((i) => Math.hypot(i.x - x, i.y - y) < i.r + 12);
      if (q) return { item: q, len };
    }
    return null;
  }
  function fire() {
    if (over || claw.mode !== 'swing') return;
    claw.mode = 'out';
    ctx.audio.hit({ f: 1400, q: 2, t: 0.1, gain: 0.35 });
  }
  function blast() {
    if (over || !bombs || claw.mode !== 'back' || !claw.got) return;
    bombs--;
    const [x, y] = tipAt(claw.a, claw.len);
    ctx.audio.boom();
    ctx.event('blast');
    ctx.fx.spray(x, y, 26, { color: ['#FFCF33', '#E8533F', '#8FA7AD'], speed: 380, r: 9 });
    ctx.fx.add({ x, y, r: 80, life: 0.45, kind: 'ring', color: '#FFCF33' });
    claw.got = null;
  }
  function bank(q) {
    let worth = q.worth;
    if (q.kind === 'bag') {
      if (r() < 0.3) { bombs++; floats.add('炸藥 +1', O.x, 90, '#E8533F'); ctx.audio.coin(3); return; }
      worth = r.pick([50, 150, 300, 600]);
    }
    money += worth;
    floats.add(`+${worth}`, O.x, 90, worth >= 300 ? '#FFCF33' : '#fff', worth >= 300 ? 52 : 36);
    if (worth >= 60) ctx.audio.coin(Math.min(9, worth / 60)); else ctx.audio.thud();
    if (worth >= 300) ctx.fx.sparkle(O.x, 100, 7, 70);
    ctx.setProgress(money / goal);
    if (money >= goal) { over = true; ctx.finish(`挖到 ${money} 元，還剩 ${Math.ceil(time)} 秒。`); }
  }

  return {
    get state() { return { items, claw, first, over, sway, REST, blast, time }; },
    timed: true,
    css: 'pointer',
    keys: ['Space', 'ArrowDown', 'ArrowUp', 'KeyB'],
    key(code) { if (code === 'ArrowUp' || code === 'KeyB') blast(); else fire(); },
    down(p) {
      if (p.x > BOOM.x - 8 && p.y > BOOM.y - 8 && p.y < BOOM.y + BOOM.h + 8) blast();
      else fire();
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      shown += (money - shown) * Math.min(1, dt * 8);
      if (over) return;
      const before = time;
      time = Math.max(0, time - dt);
      if (time < 10 && Math.ceil(time) !== Math.ceil(before)) ctx.audio.hit({ f: 2400, q: 4, t: 0.04, gain: 0.35 });
      for (const q of items) {
        if (q.kind !== 'mole' || q === claw.got) continue;
        q.x += q.dir * 70 * dt;
        if (q.x < 60 || q.x > 900) { q.x = clamp(q.x, 60, 900); q.dir *= -1; }
      }
      if (claw.mode === 'swing') {
        phase += dt * sway;
        claw.a = Math.sin(phase) * SWING;
      } else if (claw.mode === 'out') {
        claw.len += 560 * dt;
        const [x, y] = tipAt(claw.a, claw.len);
        const q = items.find((i) => Math.hypot(i.x - x, i.y - y) < i.r + 12);
        if (q) {
          claw.got = q;
          items.splice(items.indexOf(q), 1);
          claw.mode = 'back';
          ctx.audio.click();
          ctx.fx.spray(x, y, 8, { color: ['#C98B4E', '#8A5A2E'], speed: 140, kind: 'chip', r: 6 });
        } else if (x < 8 || x > W - 8 || y > H - 8) claw.mode = 'back';
      } else {
        claw.len -= (claw.got ? claw.got.pull : 760) * dt;
        tug += dt * (claw.got ? claw.got.pull / 40 : 14);
        if (claw.got) ctx.audio.loop('scrape', 0.16);
        if (claw.len <= REST) {
          claw.len = REST;
          claw.mode = 'swing';
          const q = claw.got;
          claw.got = null;
          if (q) bank(q);
        }
      }
      if (!over && time <= 0) { over = true; ctx.fail(`時間到，挖到 ${money} 元，還差 ${goal - money} 元。`); }
    },
    draw(g) {
      scene.draw(g);
      for (const q of items) thing(g, q, q.x, q.y, q.kind === 'mole' ? 0 : q.tilt);
      const [x, y] = tipAt(claw.a, claw.len);
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(O.x, O.y);
      g.lineTo(x, y);
      g.stroke();
      if (claw.got) {
        const [gx, gy] = tipAt(claw.a, claw.len + claw.got.r + 8);
        thing(g, claw.got, gx, gy, -claw.a);
      }
      g.save();
      g.translate(x, y);
      g.rotate(-claw.a);
      g.drawImage(ctx.img('miner/claw.svg'), -29, -18, 58, 58);
      g.restore();
      const pull = claw.mode === 'back' && claw.got ? Math.sin(tug) * 0.04 : 0;
      g.save();
      g.translate(O.x, 150);
      g.rotate(pull);
      g.drawImage(ctx.img('miner/miner.svg'), -90, -128, 180, 130);
      g.restore();
      plate(g, 16, 14, 250, 48, `$${Math.round(shown)} / ${goal}`, { size: 28, fill: '#FFF3D1' });
      clockBar(g, 694, 20, 250, time, TIME);
      text(g, `${Math.ceil(time)}`, 670, 32, { size: 26, align: 'right' });
      g.save();
      g.globalAlpha = bombs ? 1 : 0.45;
      const ready = bombs && claw.got && claw.got.pull < 260 && Math.sin(clock * 9) > 0;
      plate(g, BOOM.x, BOOM.y, BOOM.w, BOOM.h, `炸藥 ×${bombs}`, { size: 23, fill: ready ? '#FFCF33' : '#fff' });
      g.restore();
      floats.draw(g);
    },
  };

  function thing(g, q, x, y, a) {
    const img = ctx.img(`miner/${q.img}.svg`);
    const s = (q.r * 2.12) / Math.min(img.w, img.h);
    g.save();
    g.translate(x, y + (q.kind === 'mole' && q !== claw.got ? Math.abs(Math.sin(clock * 9)) * -5 : 0));
    g.rotate(a);
    if (q.kind === 'mole') g.scale(q.dir, 1);
    g.drawImage(img, (-img.w * s) / 2, (-img.h * s) / 2, img.w * s, img.h * s);
    g.restore();
    if (q.kind === 'gem' && Math.sin(clock * 2 + x) > 0.97) ctx.fx.sparkle(x, y, 1, 14);
  }
}
