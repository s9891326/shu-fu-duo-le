import { disc, INK, near, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, W, H } from '../js/core/util.js';

const M = 60; // 一公尺幾個像素
const GROUND = 520;
const LEG = 122;
const [FRONT, REAR] = [57, -79]; // 髖部離身體中心多遠
const REACH = 62; // 腳往前放到多遠
const DRAG = -84; // 腳被拖到這裡就卡住了
const LIVES = 3;
const KEY = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const NAME = ['左後', '左前', '右後', '右前'];
// 遠側兩條腿顏色深一點；front 是前腿
const LEGS = [{ front: false, far: true }, { front: true, far: true }, { front: false, far: false }, { front: true, far: false }];
export const needs = () => ({ assets: ['bg', 'body', 'goose', 'flag'].map((q) => `pony/${q}.svg`) });

export default function pony(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 40, 160);
  const floats = new Floats();
  let lives = LIVES;
  let x = 0;
  let v = 0;
  let lean = 0; // 正的是往前栽
  let down = 0; // 跌倒還要多久站起來
  let clock = 0;
  let falls = 0;
  let steps = 0;
  let safe = 0;
  let over = false;
  let bob = 0;
  let goose = -9 * M;
  const hip = (i) => x + (LEGS[i].front ? FRONT : REAR);
  const legs = LEGS.map((_, i) => ({ foot: 0, up: 0, from: 0, press: 0, i }));
  const stand = () => legs.forEach((q, i) => { q.foot = hip(i) + [34, -40, -44, 30][i]; q.up = 0; });
  stand();
  const pace = () => (free ? 1.35 + (x / M) * 0.0085 : ramp(lv, 1.15, 2.35)) * M;
  // 泥巴會黏腳，冰會讓步伐變短
  const patches = [];
  let laid = 12;
  function lay() {
    while (laid < x / M + 30 && laid < goal - 5) {
      const h = free ? laid / 14 : lv;
      const long = r.range(3, 6);
      if (h >= 2) patches.push({ a: laid * M, b: (laid + long) * M, kind: h >= 5 && r() < 0.5 ? 'ice' : 'mud' });
      laid += long + r.range(7, 13) / (1 + h * 0.05);
    }
    while (patches.length && patches[0].b < x - 700) patches.shift();
  }
  const on = (at) => patches.find((q) => at > q.a && at < q.b)?.kind;
  ctx.say('點四個蹄子讓小馬邁步。哪條腿拖在後面就點哪條，兩條前腿或兩條後腿別一起抬。');

  function step(i) {
    const q = legs[i];
    if (over || down > 0 || q.up > 0) return;
    q.up = 0.001;
    q.from = q.foot;
    q.press = 1;
  }
  function land(q) {
    const slip = on(hip(q.i)) === 'ice';
    const to = hip(q.i) + (slip ? REACH * 0.5 : REACH);
    const s = clamp((to - q.from - v * 0.17) / 130, 0, 1.15);
    q.foot = to;
    q.up = 0;
    if (s > 0.12) { v += 12 + 34 * s; steps++; }
    if (s < 0.2) lean += (LEGS[q.i].front ? 1 : -1) * 0.06;
    ctx.audio.tone({ f: LEGS[q.i].front ? 520 : 390, to: 180, t: 0.06, type: 'triangle', gain: 0.4 });
    ctx.fx.spray(400 + q.foot - x, GROUND + 6, 3, { color: on(q.foot) === 'mud' ? '#7A4F2E' : '#D9C08A', speed: 90, up: 60, r: 5 });
  }
  function fall(words) {
    lives--;
    falls++;
    down = 1.3;
    v = 0;
    ctx.audio.hurt();
    ctx.audio.thud();
    ctx.fx.spray(420, GROUND, 18, { color: ['#D9C08A', '#fff'], speed: 260, up: 100, r: 8 });
    floats.add(words, 420, 200, '#FF9A8A', 46);
    if (!lives) { over = true; ctx.fail(free ? '小馬決定躺著休息。' : `跑了 ${Math.floor(x / M)} 公尺。慢慢來，一條一條換。`); }
  }
  const PAD = legs.map((_, i) => ({ x: 132 + i * 232, y: 650 }));
  return {
    timed: true,
    keys: KEY,
    key(c) { step(KEY.indexOf(c)); },
    down(p) { if (p.y > 565) step(clamp(Math.floor((p.x - 16) / 232), 0, 3)); },
    bot() {
      if (over || down > 0) return null;
      const busy = (front) => legs.some((q) => q.up && LEGS[q.i].front === front);
      const q = legs.filter((k) => !k.up && !busy(LEGS[k.i].front) && k.foot - hip(k.i) < (v < 40 ? 20 : -26)).sort((a, b) => a.foot - hip(a.i) - (b.foot - hip(b.i)))[0];
      return q ? { key: KEY[q.i] } : null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const q of legs) q.press = Math.max(0, q.press - dt * 5);
      if (over) return;
      safe = Math.max(0, safe - dt);
      lay();
      if (down > 0) {
        down -= dt;
        if (down <= 0) { lean = 0; stand(); safe = 1; }
      } else {
        const slow = on(x) === 'mud' ? 1.9 : 1;
        v -= v * (0.42 + v * 0.0011) * slow * dt;
        const planted = legs.filter((q) => !q.up);
        if (v < 22 && planted.some((q) => q.foot > hip(q.i) + 8)) v = 22;
        let tilt = 0;
        for (const q of legs) {
          if (q.up) { q.up += dt / (on(x) === 'mud' ? 0.24 : 0.17); if (q.up >= 1) land(q); continue; }
          const off = q.foot - hip(q.i);
          if (off < DRAG) {
            v *= Math.exp(-3.2 * dt);
            tilt += LEGS[q.i].front ? 0.55 : -0.55;
            if (off < DRAG - 34) q.foot = hip(q.i) + DRAG - 34;
          }
        }
        for (const front of [true, false]) if (legs.every((q) => LEGS[q.i].front !== front || q.up)) tilt += front ? 4.4 : -4.4;
        lean += tilt * dt;
        if (!tilt) lean = near(lean, 0, 0.75 * dt);
        x += v * dt;
        bob = Math.sin(steps * Math.PI + clock * 3) * Math.min(6, v * 0.03);
        if (Math.abs(lean) > 1) fall(lean > 0 ? '往前栽了！' : '一屁股坐下去！');
        if (over) return;
      }
      // 大白鵝：不快，但是不會停
      goose += pace() * dt * (down > 0 ? 0.55 : 1);
      goose = Math.max(goose, x - 13 * M);
      if (goose > x - 175 && !safe && down <= 0) {
        lives--;
        goose = x - 9 * M;
        v += 130;
        safe = 1.5;
        ctx.audio.hurt();
        floats.add('被鵝咬屁股！', 400, 200, '#FF9A8A', 46);
        if (!lives) { over = true; ctx.fail(free ? '跑不過大白鵝。' : `跑了 ${Math.floor(x / M)} 公尺，被大白鵝追上了。`); return; }
      }
      const m = Math.max(0, x / M);
      if (free) ctx.score(Math.floor(m));
      else ctx.setProgress(m / goal);
      if (m >= goal) { over = true; if (!falls) ctx.event('surefoot'); ctx.finish(falls ? '噠噠噠噠，衝過終點！' : '一次都沒跌倒，姿勢雖怪但是冠軍！'); }
    },
    draw(g) {
      const sky = ctx.img('pony/bg.svg');
      const s = (((x * 0.3) % W) + W) % W;
      g.drawImage(sky, -s, 0, W, H);
      g.drawImage(sky, W - s - 1, 0, W, H);
      const X = (at) => 400 + at - x;
      g.fillStyle = '#E6CF9C';
      g.fillRect(0, GROUND - 26, W, 78);
      g.fillStyle = 'rgba(18,52,59,.16)';
      g.fillRect(0, GROUND + 48, W, 5);
      for (const q of patches) {
        if (X(q.a) > W || X(q.b) < 0) continue;
        g.fillStyle = q.kind === 'mud' ? '#8A5D38' : '#BFEAF7';
        g.beginPath();
        g.roundRect(X(q.a), GROUND - 14, q.b - q.a, 54, 27);
        g.fill();
        text(g, q.kind === 'mud' ? '泥巴' : '結冰', X((q.a + q.b) / 2), GROUND + 14, { size: 24 });
      }
      for (let m = Math.max(0, Math.floor((x - 420) / M / 5) * 5); m < (x + 600) / M; m += 5) {
        g.fillStyle = INK;
        g.fillRect(X(m * M) - 2, GROUND + 38, 4, 14);
        text(g, `${m}`, X(m * M), GROUND + 34, { size: 20 });
      }
      if (!free) pic(g, ctx.img('pony/flag.svg'), X(goal * M) + 28, GROUND - 106, 80);
      const gx = X(goose);
      if (gx > -100) pic(g, ctx.img('pony/goose.svg'), gx, GROUND - 60 - Math.abs(Math.sin(clock * 12)) * 12, 160, { a: Math.sin(clock * 12) * 0.05 });
      else { tile(g, 16, 400, 120, 46, '#fff', { r: 12, shine: false }); text(g, `鵝 ${Math.round((x - 175 - goose) / M)} 公尺`, 76, 424, { size: 20, fill: INK, line: null }); }
      const flat = down > 0 ? clamp((1.3 - down) * 5) * clamp(down * 4) : 0;
      const a = clamp(lean, -1.1, 1.1) * 0.34 + flat * Math.sign(lean || 1) * 0.5;
      const cy = GROUND - LEG - 40 + flat * 80 + (down > 0 ? 0 : bob);
      const hipAt = (i) => { const [dx, dy] = [LEGS[i].front ? FRONT : REAR, 46 * 1.1]; return [400 + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]; };
      const limbs = (far) => legs.forEach((q, i) => {
        if (LEGS[i].far !== far) return;
        const [hx, hy] = hipAt(i);
        let [fx, fy] = [X(q.foot) + (far ? 14 : 0), GROUND - (far ? 8 : 0)];
        if (q.up) { fx = lerp(X(q.from), 400 + (LEGS[i].front ? FRONT : REAR) + REACH, q.up) + (far ? 14 : 0); fy -= Math.sin(q.up * Math.PI) * 46; }
        if (down > 0) { fx = hx + (LEGS[i].front ? 90 : -80) + i * 6; fy = GROUND - 10 - i * 5; }
        leg(g, hx + (far ? 14 : 0), hy, fx, fy, far, LEGS[i].front, q.press);
      });
      limbs(true);
      g.save();
      g.translate(400, cy);
      g.rotate(a);
      if (safe && Math.floor(clock * 10) % 2) g.globalAlpha = 0.6;
      g.drawImage(ctx.img('pony/body.svg'), -170 * 1.1, -130 * 1.1, 340 * 1.1, 260 * 1.1);
      g.restore();
      limbs(false);
      // 蹄子按鈕：快要拖到的會變紅
      g.fillStyle = 'rgba(18,52,59,.55)';
      g.fillRect(0, 578, W, 142);
      legs.forEach((q, i) => {
        const off = q.foot - hip(i);
        const late = clamp(-off / -DRAG);
        const c = q.up ? '#DCE6E8' : off < DRAG * 0.85 ? '#E8533F' : late > 0.3 ? '#FFCF33' : '#fff';
        const { x: px, y: py } = PAD[i];
        tile(g, px - 106, py - 58 + q.press * 5, 212, 116, c, { r: 24, line: 6 });
        text(g, NAME[i], px, py - 12 + q.press * 5, { size: 38, fill: INK, line: null });
        text(g, KEY[i].at(-1), px, py + 30 + q.press * 5, { size: 24, fill: 'rgba(18,52,59,.6)', line: null });
      });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 360, 14, 240, 46, free ? `${(x / M).toFixed(1)} 公尺` : `${Math.max(0, x / M).toFixed(0)} / ${goal} 公尺`, { size: 26, fill: '#FFCF33' });
      // 平衡表
      const k = clamp(lean, -1, 1);
      bar(g, 720, 24, 210, 24, 0);
      disc(g, 825 + k * 95, 36, 15, Math.abs(k) > 0.6 ? '#E8533F' : '#6CBF4B');
      text(g, '平衡', 825, 70, { size: 22 });
      floats.draw(g);
    },
  };
  function leg(g, hx, hy, fx, fy, far, front, hot) {
    const d = Math.hypot(fx - hx, fy - hy) || 1;
    const half = Math.max(d / 2 + 1, 66);
    const out = Math.sqrt(half * half - (d / 2) ** 2) * (front ? 1 : -1);
    const [kx, ky] = [(hx + fx) / 2 - ((fy - hy) / d) * -out, (hy + fy) / 2 - ((fx - hx) / d) * out];
    g.lineCap = g.lineJoin = 'round';
    for (const [c, w] of [[INK, 38], [far ? '#7E4F2B' : '#A9714B', 28]]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(kx, ky);
      g.lineTo(fx, fy - 10);
      g.stroke();
    }
    g.fillStyle = hot > 0.1 ? '#FFCF33' : '#4A3426';
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(fx - 18, fy - 18, 38, 20, 6);
    g.fill();
    g.stroke();
  }
}
