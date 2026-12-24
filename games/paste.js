import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const THICK = 7; // 一層多高（像素）
const CM = 14; // 一公分多高
const HALF = 30; // 一層能撐住的半寬
const BASE = 590;
const FALL = 860; // 牙膏掉下來的速度
const COLORS = [['#F4FAFA', '#5CC3E8'], ['#F4FAFA', '#E8533F'], ['#DFF6E8', '#2F8F83'], ['#FFF', '#F2789F']];
export const needs = () => ({ assets: ['bg', 'brush', 'tube'].map((q) => `paste/${q}.svg`) });

export default function paste(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 26, 84);
  const [body, stripe] = r.pick(COLORS);
  const floats = new Floats();
  const layers = []; // x 是相對於牙刷正中央的位置
  let drops = [];
  let ink = free ? 40 : Math.round((goal * CM) / THICK * ramp(lv, 1.42, 1.2));
  const full = ink;
  let x = 480;
  let vx = 0;
  let aim = 480;
  let hold = false;
  let clock = 0;
  let next = 0;
  let beat = 0; // 搖晃的節拍，愈高愈快
  let cam = 0;
  let risk = 0;
  let crack = 0;
  let fall = null;
  let over = false;
  let dry = 0;
  const tall = () => (layers.length * THICK) / CM;
  const hard = () => (free ? Math.min(40, tall() / 9) : lv);
  // 塔頂被晃到哪裡；k 是由下往上的比例
  const wild = () => 1 + Math.max(0, hard() - 9) * 0.07;
  const drift = (t = 0) => (hard() >= 4 ? Math.sin(beat + t * wild() * 0.9) * Math.min(130, (hard() - 3) * 16) : 0);
  const sway = (t = 0) => Math.sin((beat + t * wild() * 0.9) * 1.9) * Math.min(95, 4 + hard() * 3.4) * clamp(layers.length / 60);
  const shift = (i, t = 0) => 480 + drift(t) + sway(t) * (layers.length ? (i / layers.length) ** 2 : 0);
  const topY = () => BASE - layers.length * THICK + cam;
  ctx.say(free ? '按住就會擠牙膏。疊歪會倒，擠到外面會浪費，浪費太多就沒了。' : `按住擠牙膏，左右移動疊到 ${goal} 公分。管子會慢半拍跟上來。`);

  // 由上往下算重心，超出支撐的那一層就會倒
  function balance() {
    let [sum, worst] = [0, 0];
    crack = 0;
    for (let i = layers.length - 1, n = 1; i > 0; i--, n++) {
      sum += layers[i];
      const off = Math.abs(sum / n - layers[i - 1]) / HALF;
      if (off > worst) { worst = off; crack = i; }
    }
    return worst;
  }
  function lost(words) {
    over = true;
    ctx.audio.boom();
    ctx.fail(words);
  }
  function land(d) {
    const top = layers.at(-1) ?? 0;
    const at = d.x - shift(layers.length);
    const off = at - top;
    if (Math.abs(off) > (layers.length ? 40 : 100)) {
      if (free && --ink <= 0) lost('牙膏都擠到洗手台了。');
      if (Math.random() < 0.4) ctx.audio.crumble();
      return false;
    }
    layers.push(top + off * 0.82);
    risk = balance();
    if (risk > 1) {
      const top = layers.slice(0, crack).at(-1);
      fall = { from: crack, dir: Math.sign(layers.slice(crack).reduce((s, q) => s + q, 0) / (layers.length - crack) - top) || 1, a: 0 };
      lost(free ? '整座塌下來了。' : `疊到 ${Math.floor(tall())} 公分就塌了，要 ${goal} 公分。往反方向補一點可以救回來。`);
      return true;
    }
    if (free) ctx.score(Math.floor(tall()));
    else ctx.setProgress(tall() / goal);
    if (tall() >= 60 && risk < 0.35) ctx.event('dentist');
    if (tall() >= goal) { over = true; ctx.finish('一公分都沒歪，牙醫看了會流淚。'); }
    return true;
  }
  return {
    timed: true,
    keys: ['Space', 'ArrowLeft', 'ArrowRight'],
    down(p) { aim = p.x; hold = true; },
    move(p) { aim = p.x; },
    up() { hold = false; },
    bot() {
      if (over) return null;
      // 往重心的反方向補
      const n = Math.min(layers.length, 26);
      const lean = n ? layers.slice(-n).reduce((s, q) => s + q, 0) / n : 0;
      const top = layers.at(-1) ?? 0;
      const want = clamp(top - lean * 0.5 - top * 0.25, top - 12, top + 12);
      const wait = (topY() - 232) / FALL;
      const to = want + shift(layers.length, wait + 0.12);
      const ok = Math.abs(x - (want + shift(layers.length, wait))) < 11;
      if (ok !== hold) return ok ? { press: [to, 300] } : { release: [to, 300] };
      return { move: [to, 300] };
    },
    update(dt) {
      clock += dt;
      beat += dt * wild() * 0.9;
      floats.update(dt);
      if (fall) fall.a = Math.min(1.7, fall.a + dt * (0.6 + fall.a * 3));
      const keys = ctx.keys;
      if (keys.has('ArrowLeft')) aim -= 420 * dt;
      if (keys.has('ArrowRight')) aim += 420 * dt;
      aim = clamp(aim, 90, 870);
      const loose = ramp(Math.min(9, hard()), 9, 5.5);
      vx += ((aim - x) * 62 - vx * loose) * dt;
      x += vx * dt;
      const to = Math.max(0, layers.length * THICK - 190);
      cam += (to - cam) * Math.min(1, dt * 4);
      for (const d of drops) {
        if (d.miss) { d.vy += 900 * dt; d.y += d.vy * dt; d.x += d.vx * dt; continue; }
        d.y += FALL * dt;
        if (!over && d.y >= topY() - 6) { d.done = land(d); if (!d.done) { d.miss = true; d.vy = 120; d.vx = (d.x > shift(layers.length) ? 1 : -1) * 90; } }
      }
      drops = drops.filter((d) => !d.done && d.y < H + 60);
      if (over) return;
      next -= dt;
      if ((hold || keys.has('Space')) && next <= 0 && (free || ink > 0)) {
        next = 0.092;
        if (!free) ink--;
        drops.push({ x, y: 232 });
        ctx.audio.loop('foam', 0.5);
      }
      if (hold || keys.has('Space')) ctx.audio.loop('foam', 0.4);
      if (!free && ink <= 0 && !drops.some((d) => !d.miss)) { dry += dt; if (dry > 0.3) lost(`牙膏擠光了，疊到 ${Math.floor(tall())} 公分，要 ${goal} 公分。`); }
    },
    draw(g) {
      const off = cam % H;
      g.drawImage(ctx.img('paste/bg.svg'), 0, off, W, H);
      if (off) g.drawImage(ctx.img('paste/bg.svg'), 0, off - H, W, H);
      const by = BASE + cam;
      if (by < H + 160) pic(g, ctx.img('paste/brush.svg'), 480 + drift() + 65, by + 55, 420);
      // 目標線
      if (!free) {
        const y = BASE - goal * CM + cam;
        if (y > 90) { g.setLineDash([18, 12]); g.strokeStyle = '#E8533F'; g.lineWidth = 5; g.beginPath(); g.moveTo(190, y); g.lineTo(770, y); g.stroke(); g.setLineDash([]); text(g, `${goal} 公分`, 830, y, { size: 28, fill: '#FFCF33' }); }
      }
      const wob = risk > 0.6 && !over ? Math.sin(clock * 34) * (risk - 0.6) * 9 : 0;
      const at = (i) => [layers[i] + shift(i) + (i / layers.length) * wob, BASE - (i + 0.5) * THICK + cam];
      const blob = (px, py, i) => { g.beginPath(); g.ellipse(px, py, 34, 11, 0, 0, TAU); g.fillStyle = i % 6 < 2 ? stripe : body; g.fill(); };
      const run = (a, b) => {
        g.strokeStyle = INK; g.lineWidth = 78; g.lineCap = 'round'; g.lineJoin = 'round';
        const see = (i) => { const [, y] = at(i); return y < H + 40 && y > -40; };
        for (let i = a; i < b; i++) if (see(i)) { const [px, py] = at(i); g.fillStyle = INK; g.beginPath(); g.ellipse(px, py, 39, 14.5, 0, 0, TAU); g.fill(); }
        for (let i = a; i < b; i++) if (see(i)) { const [px, py] = at(i); blob(px, py, i); g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(px - 22, py - 3, 9, 6); g.fillStyle = 'rgba(18,52,59,.1)'; g.beginPath(); g.ellipse(px + 16, py, 18, 10, 0, 0, TAU); g.fill(); }
      };
      run(0, fall ? fall.from : layers.length);
      if (fall) {
        const [px, py] = at(Math.max(0, fall.from - 1));
        g.save();
        g.translate(px + fall.dir * 30, py);
        g.rotate(fall.a * fall.dir);
        g.translate(-px - fall.dir * 30, -py);
        run(fall.from, layers.length);
        g.restore();
      }
      for (const d of drops) { g.fillStyle = INK; g.beginPath(); g.ellipse(d.x, d.y, 27, 17, 0, 0, TAU); g.fill(); g.fillStyle = body; g.beginPath(); g.ellipse(d.x, d.y, 22, 12, 0, 0, TAU); g.fill(); }
      pic(g, ctx.img('paste/tube.svg'), x, 122, 150 * (hold ? 0.94 : 1), { a: clamp(vx / 2600, -0.3, 0.3), h: 230 });
      plate(g, 22, 20, 210, 54, free ? `${Math.floor(tall())} 公分` : `${Math.floor(tall())} / ${goal} 公分`, { size: 28, fill: '#FFCF33' });
      bar(g, 24, 88, 206, 26, ink / full, ink / full < 0.2 ? '#E8533F' : '#5CC3E8');
      text(g, free ? '還能浪費多少' : '剩下的牙膏', 126, 136, { size: 22 });
      bar(g, 728, 24, 208, 30, risk, risk > 0.7 ? '#E8533F' : risk > 0.45 ? '#FFCF33' : '#6CBF4B');
      text(g, risk > 0.7 ? '快倒了！' : '歪的程度', 832, 78, { size: risk > 0.7 ? 32 : 24, fill: risk > 0.7 ? '#FF9A8A' : '#fff' });
      floats.draw(g);
    },
  };
}
