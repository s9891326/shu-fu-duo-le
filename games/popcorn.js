import { INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const PAN = [440, 330];
const BUCKET = [836, 590];
const ROOM = 10; // 盒子裝得下幾顆
const FLOOR = 20; // 無限模式掉這麼多就收攤
export const needs = () => ({ assets: ['bg', 'pan', 'pop-1', 'pop-2', 'pop-3', 'gold', 'burnt', 'box', 'bucket'].map((q) => `popcorn/${q}.svg`) });

export default function popcorn(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 26, 72);
  const total = free ? Infinity : Math.round(goal * ramp(lv, 1.42, 1.3));
  const floats = new Floats();
  const box = { x: 440, y: 590, a: 0 };
  let aim = { x: 440, y: 590 };
  let flying = [];
  let ground = [];
  let load = [];
  let banked = 0;
  let made = 0;
  let lost = 0;
  let lives = LIVES;
  let wait = 1.1;
  let clock = 0;
  let pour = 0;
  let row = 0;
  let next = [560, 560]; // 下一顆大概會落在哪附近
  let over = false;
  let ending = 0;
  const hard = () => (free ? Math.min(18, clock / 11) : lv);
  const count = () => banked + load.reduce((s, q) => s + q.v, 0);
  ctx.say(`移動盒子接爆米花，影子就是落點。盒子裝 ${ROOM} 顆會滿，記得拿去右下角倒進大桶。`);

  function burst(rapid) {
    const h = Math.min(9, hard());
    // 大多落在上一顆附近，偶爾飛到很遠的地方
    const far = r() < ramp(h, 0.12, 0.3);
    for (let k = 0; k < 40; k++) {
      const a = r() * TAU;
      const d = far ? r.range(280, 460) : r.range(60, rapid ? 210 : 270);
      const q = [next[0] + Math.cos(a) * d, next[1] + Math.sin(a) * d];
      if (q[0] > 70 && q[0] < W - 70 && q[1] > 110 && q[1] < H - 60 && Math.hypot(q[0] - PAN[0], q[1] - PAN[1]) > 185 && Math.hypot(q[0] - BUCKET[0], q[1] - BUCKET[1]) > 150) { next = q; break; }
    }
    const x = r();
    const kind = x < ramp(h, 0.07, 0.17) ? 'burnt' : x > 0.94 ? 'gold' : `pop-${r.int(1, 3)}`;
    // 燒焦的是多出來的，不算在要接的數量裡
    if (kind !== 'burnt') made++;
    const a = r() * TAU;
    flying.push({ kind, x0: PAN[0] + Math.cos(a) * 70, y0: PAN[1] + Math.sin(a) * 60, x1: next[0], y1: next[1], t: 0, T: ramp(h, 1.5, 1.12) * r.range(0.92, 1.1) * (hard() > 9 ? 0.92 : 1), up: r.range(150, 230), a: r() * 6, w: r.range(-7, 7) });
    ctx.audio.pop();
    ctx.fx.spray(PAN[0] + Math.cos(a) * 70, PAN[1] + Math.sin(a) * 60, 4, { color: ['#fff', '#FFE9A8'], speed: 160, g: 0 });
  }
  function hurt(words) {
    lives--;
    row = 0;
    ctx.audio.hurt();
    floats.add(words, box.x, box.y - 80, '#FF9A8A', 36);
    if (!lives) { over = true; ctx.fail(free ? '整盒都是焦味，客人跑光了。' : `接到太多燒焦的了。接了 ${count()} 顆，要 ${goal} 顆。`); }
  }
  function land(q) {
    const near = Math.hypot(q.x1 - box.x, q.y1 - box.y) < 72;
    if (near && q.kind === 'burnt') { load.splice(-2); hurt('燒焦的！'); return; }
    if (near && load.length < ROOM) {
      load.push({ kind: q.kind, v: q.kind === 'gold' ? 3 : 1, x: r.range(-34, 34), y: r.range(-34, 34), a: r() * 6 });
      row++;
      ctx.audio.coin(Math.min(14, row));
      floats.add(q.kind === 'gold' ? '焦糖 +3' : row % 10 === 0 ? `連接 ${row} 顆` : '+1', box.x, box.y - 70, '#FFCF33', q.kind === 'gold' || row % 10 === 0 ? 36 : 28);
      if (row === 20) ctx.event('popper');
      if (load.length === ROOM) { floats.add('滿了，快去倒！', box.x, box.y - 110, '#fff', 34); ctx.audio.thud(); }
      return;
    }
    ground.push({ ...q, t: 0, x: q.x1, y: q.y1 });
    if (ground.length > 34) ground.shift();
    if (q.kind === 'burnt') { ctx.fx.spray(q.x1, q.y1, 5, { color: '#5A5560', speed: 90 }); return; }
    lost++;
    row = 0;
    ctx.audio.chip();
    if (near) floats.add('盒子滿了', q.x1, q.y1 - 40, '#fff', 28);
    if (free && lost >= FLOOR) { over = true; ctx.fail('地板比盒子還滿，老闆叫你掃地。'); }
  }
  return {
    timed: true,
    css: 'none',
    down(p) { aim = { x: p.x, y: p.y - (p.touch ? 60 : 0) }; },
    move(p) { aim = { x: p.x, y: p.y - (p.touch ? 60 : 0) }; },
    bot() {
      if (over) return null;
      const bad = flying.filter((q) => q.kind === 'burnt' && q.T - q.t < 0.35);
      const speed = 800;
      const good = flying.filter((q) => q.kind !== 'burnt' && Math.hypot(q.x1 - box.x, q.y1 - box.y) - 50 < (q.T - q.t) * speed).sort((a, b) => (a.T - a.t) - (b.T - b.t));
      const full = load.length >= ROOM - 1 || (load.length > 5 && good.length < 1);
      let to = full ? BUCKET : good[0] ? [good[0].x1, good[0].y1] : [box.x, box.y];
      for (const q of bad) if (Math.hypot(q.x1 - box.x, q.y1 - box.y) < 95) { const d = Math.hypot(box.x - q.x1, box.y - q.y1) || 1; to = [q.x1 + ((box.x - q.x1) / d || 1) * 130, q.y1 + ((box.y - q.y1) / d) * 130]; }
      return { move: to };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      const [dx, dy] = [aim.x - box.x, aim.y - box.y];
      const d = Math.hypot(dx, dy);
      const v = Math.min(d / Math.max(dt, 0.001), 1250 - load.length * 38);
      if (d > 0.5) { box.x += (dx / d) * v * dt; box.y += (dy / d) * v * dt; }
      box.x = clamp(box.x, 50, W - 50); box.y = clamp(box.y, 90, H - 40);
      box.a += (clamp(dx / 260, -0.3, 0.3) - box.a) * Math.min(1, dt * 10);
      for (const q of ground) q.t += dt;
      if (over) return;
      ctx.audio.loop('hose', 0.1);
      pour -= dt;
      if (load.length && Math.hypot(box.x - BUCKET[0], box.y - BUCKET[1]) < 125 && pour <= 0) {
        const q = load.pop();
        banked += q.v;
        pour = 0.045;
        ctx.audio.chip();
        ctx.fx.spray(BUCKET[0], BUCKET[1] - 20, 2, { color: ['#FFF3D1', '#FFE9A8'], speed: 130, up: 90 });
        if (!load.length) { ctx.audio.step(); floats.add(`桶子裡 ${banked} 顆`, BUCKET[0] - 20, BUCKET[1] - 120, '#FFCF33', 34); }
        if (free) ctx.score(banked);
      }
      wait -= dt;
      const left = total - made;
      const rapid = !free && left < total * 0.22;
      if (wait <= 0 && left > 0) {
        burst(rapid);
        const h = Math.min(9, hard());
        wait = ramp(h, 0.78, 0.47) * r.range(0.6, 1.4) * (rapid ? 0.72 : 1) * (free ? Math.max(0.45, 1 - Math.max(0, hard() - 9) * 0.06) : 1);
        if (rapid && !ending) { ending = 1; floats.add('大爆發！', PAN[0], 200, '#FFCF33', 60); ctx.audio.boom(); }
      }
      for (const q of flying) { q.t += dt; if (q.t >= q.T && !q.done) { q.done = true; land(q); if (over) return; } }
      flying = flying.filter((q) => !q.done);
      if (!free) {
        ctx.setProgress(count() / goal);
        if (banked >= goal || (count() >= goal && left <= 0 && !flying.length)) { over = true; ctx.finish(lost ? `一共 ${count()} 顆，可以看電影了。` : '一顆都沒掉，太神了。'); } else if (left <= 0 && !flying.length) { over = true; ctx.fail(`玉米爆完了。接了 ${count()} 顆，還差 ${goal - count()} 顆。`); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('popcorn/bg.svg'), 0, 0, W, H);
      for (const q of ground) { g.globalAlpha = clamp(3.5 - q.t) * 0.75; pic(g, ctx.img(`popcorn/${q.kind}.svg`), q.x, q.y, 50, { a: q.a }); }
      g.globalAlpha = 1;
      const shake = over ? 0 : Math.sin(clock * 47) * 2.5;
      shadow(g, PAN[0] + 6, PAN[1] + 16, 158, 150);
      pic(g, ctx.img('popcorn/pan.svg'), PAN[0] + 42 + shake, PAN[1] + Math.cos(clock * 39) * 2, 403);
      shadow(g, BUCKET[0] + 6, BUCKET[1] + 14, 112, 106);
      pic(g, ctx.img('popcorn/bucket.svg'), BUCKET[0], BUCKET[1], 224);
      if (load.length > 6) { g.strokeStyle = '#FFCF33'; g.lineWidth = 7; g.setLineDash([16, 12]); g.lineDashOffset = -clock * 60; g.beginPath(); g.arc(...BUCKET, 124, 0, TAU); g.stroke(); g.setLineDash([]); }
      // 落點的影子愈近愈清楚
      for (const q of flying) {
        const k = q.t / q.T;
        const bad = q.kind === 'burnt';
        g.fillStyle = `rgba(10,24,30,${0.12 + k * 0.4})`;
        g.beginPath(); g.ellipse(q.x1, q.y1, 14 + k * 18, 10 + k * 14, 0, 0, TAU); g.fill();
        g.strokeStyle = bad ? `rgba(232,83,63,${0.3 + k * 0.7})` : `rgba(255,255,255,${0.2 + k * 0.7})`; g.lineWidth = 4;
        g.beginPath(); g.arc(q.x1, q.y1, 74 - k * 38, 0, TAU); g.stroke();
      }
      shadow(g, box.x + 8, box.y + 16, 78, 70);
      g.save();
      g.translate(box.x, box.y); g.rotate(box.a);
      g.drawImage(ctx.img('popcorn/box.svg'), -80, -80, 160, 160);
      for (const q of load) pic(g, ctx.img(`popcorn/${q.kind}.svg`), q.x, q.y, q.kind === 'gold' ? 54 : 48, { a: q.a });
      g.restore();
      for (const q of flying) {
        const k = q.t / q.T;
        const lift = 4 * k * (1 - k);
        pic(g, ctx.img(`popcorn/${q.kind}.svg`), q.x0 + (q.x1 - q.x0) * k, q.y0 + (q.y1 - q.y0) * k - lift * q.up, 56 * (0.8 + lift * 0.75), { a: q.a + q.w * q.t });
      }
      hearts(g, 40, 34, lives, LIVES);
      tile(g, box.x - 40, box.y + 84, 80, 30, load.length >= ROOM ? '#E8533F' : '#fff', { r: 10, shine: false });
      text(g, `${load.length} / ${ROOM}`, box.x, box.y + 100, { size: 21, fill: load.length >= ROOM ? '#fff' : INK, line: null });
      if (free) plate(g, 176, 12, 190, 46, `掉了 ${lost} / ${FLOOR}`, { size: 25 }); else { bar(g, 180, 22, 260, 26, 1 - made / total, '#FFCF33'); text(g, '鍋裡的玉米', 520, 36, { size: 24 }); }
      plate(g, 740, 12, 200, 48, free ? `${banked} 顆` : `${count()} / ${goal} 顆`, { size: 27, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
