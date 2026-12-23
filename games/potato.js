import { pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [GX, GY, GW, GH] = [834, 130, 74, 420]; // 右邊的力道表
export const needs = () => ({ assets: ['bg', 'potato', 'knife'].map((q) => `potato/${q}.svg`) });

export default function potato(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 12, 50) * 10;
  const FULL = 150; // 一顆馬鈴薯最多切多長（公分）
  const floats = new Floats();
  let lives = LIVES;
  let sum = 0; // 切好收起來的
  let long = 0; // 手上這一串
  let force = 0.2;
  let v = 0;
  let zone = 0.5;
  let zoneTo = 0.5;
  let turnIn = 1;
  let strain = 0;
  let hold = false;
  let spin = 0;
  let clock = 0;
  let wait = 0;
  let over = false;
  let done = 0;
  let broke = false;
  let curls = []; // 掛在上面展示的成品長度
  const hard = () => (free ? Math.min(13, (sum + long) / 60) : lv);
  const half = () => ramp(Math.min(9, hard()), 0.15, 0.085) * (hard() > 9 ? 1 - (hard() - 9) * 0.05 : 1);
  ctx.say('按住就用力，放開就放鬆。讓刀子的力道留在綠色裡，薯塔才不會斷。');

  function finishOne(ok) {
    curls.push(long);
    if (curls.length > 5) curls.shift();
    sum += long;
    long = 0;
    strain = 0;
    force = 0.2;
    v = 0;
    wait = 1;
    if (ok) { done++; ctx.audio.step(); ctx.fx.sparkle(430, 350, 8, 160); floats.add('整顆切完！', 430, 220, '#FFCF33', 46); }
  }
  return {
    timed: true,
    keys: ['Space'],
    key() { hold = true; },
    keyUp() { hold = false; },
    down() { hold = true; },
    up() { hold = false; },
    // 估一下放手後會飄到哪裡，再決定要不要按
    bot() { if (over) return null; const want = force + v * 0.22 < zone; if (want === hold) return null; return want ? { press: [480, 400] } : { release: [480, 400] }; },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      if (wait > 0) { wait -= dt; return; }
      const h = hard();
      v += (hold ? 1.75 : -1.75) * dt;
      v *= 1 - 1.1 * dt;
      force += v * dt;
      if (force < 0) { force = 0; v = Math.abs(v) * 0.2; }
      if (force > 1) { force = 1; v = -Math.abs(v) * 0.2; }
      turnIn -= dt;
      if (turnIn <= 0) { turnIn = r.range(0.7, 1.9) / (1 + h * 0.05); zoneTo = r.range(0.16, 0.84); }
      const speed = 0.16 + h * 0.032;
      zone += clamp(zoneTo - zone, -speed * dt, speed * dt);
      const off = Math.abs(force - zone) / half();
      if (off < 1) {
        const good = off < 0.4 ? 1.35 : 1;
        const n = 12 * good * dt * (1 + h * 0.03);
        long += n;
        spin += dt * 5 * good;
        strain = Math.max(0, strain - dt * 0.45);
        ctx.audio.loop('scrape', 0.22 * good);
        if (Math.random() < dt * 9) ctx.fx.add({ x: 330 + r.range(-6, 6), y: 420, vx: r.range(-60, 10), vy: r.range(-90, -20), g: 500, r: r.range(3, 6), life: 0.6, color: '#F6E3A1', kind: 'chip' });
      } else {
        strain += dt * (0.42 + h * 0.035);
        spin += dt * 1.2;
        if (Math.random() < dt * 14) ctx.audio.chip();
      }
      if (free) ctx.score(Math.floor(sum + long));
      ctx.setProgress((sum + long) / goal);
      if (sum + long >= goal) { over = true; if (!broke) ctx.event('unbroken'); ctx.finish(broke ? `切出 ${goal} 公分的薯塔，下鍋！` : `一次都沒斷，${goal} 公分的薯塔！`); return; }
      if (strain >= 1) {
        broke = true;
        lives--;
        ctx.audio.hurt();
        ctx.audio.crumble();
        ctx.fx.spray(330, 380, 24, { color: ['#F6E3A1', '#C98B4E'], speed: 300, kind: 'chip', r: 8 });
        floats.add(force > zone ? '太用力，斷了' : '太輕，斷了', 430, 220, '#FF9A8A', 44);
        finishOne(false);
        if (!lives) { over = true; ctx.fail(free ? '三串都斷了，收攤。' : `切了 ${Math.floor(sum)} 公分，還差 ${Math.ceil(goal - sum)} 公分。`); }
      } else if (long >= FULL) finishOne(true);
    },
    draw(g) {
      g.drawImage(ctx.img('potato/bg.svg'), 0, 0, W, H);
      const k = clamp(long / FULL);
      const wob = strain > 0.4 ? Math.sin(clock * 45) * strain * 5 : 0;
      // 竹籤
      g.strokeStyle = '#12343B';
      g.lineCap = 'round';
      g.lineWidth = 16;
      g.beginPath(); g.moveTo(40, 390); g.lineTo(790, 390); g.stroke();
      g.strokeStyle = '#E2B878';
      g.lineWidth = 8;
      g.stroke();
      // 切好的往左邊排成螺旋；還沒切的在右邊愈來愈短
      const turns = 2 + k * 15;
      const x1 = 335;
      const pitch = 270 / 17;
      for (let i = Math.floor(turns); i >= 0; i--) {
        const x = x1 - i * pitch - (turns % 1) * pitch;
        if (x < 52) continue;
        const s = 64 + Math.sin(i * 0.9 + 1) * 8;
        g.fillStyle = '#F9E7A8';
        g.strokeStyle = '#B5813C';
        g.lineWidth = 5;
        g.beginPath(); g.ellipse(x, 390 + wob * (i % 2 ? 1 : -1), 9 + pitch * 0.3, s, 0.2, 0, TAU); g.fill(); g.stroke();
      }
      const w = 400 * (1 - k * 0.82);
      g.save();
      g.translate(x1 + 20, 390 + wob);
      g.beginPath();
      g.rect(0, -160, 460, 320);
      g.clip();
      // 右邊固定，左端被切掉：把整顆往左移，超出刀口的部分不畫
      g.drawImage(ctx.img('potato/potato.svg'), w - 400, -131 + Math.sin(spin * 2) * 3, 400, 262);
      g.fillStyle = '#F9E7A8';
      g.strokeStyle = '#B5813C';
      g.lineWidth = 5;
      const face = 118 * Math.sqrt(clamp(1 - ((w - 200) / 215) ** 2, 0.05, 1));
      g.beginPath(); g.ellipse(4, 0, 16, face, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(4, 0); g.lineTo(4 + Math.cos(spin * 2) * 13, Math.sin(spin * 2) * face * 0.85); g.stroke();
      g.restore();
      pic(g, ctx.img('potato/knife.svg'), x1 + 14, 236 + force * 46 + wob, 150);
      // 力道表
      tile(g, GX - 12, GY - 12, GW + 24, GH + 24, '#FFF3D1', { r: 20, line: 5, shine: false });
      g.fillStyle = '#E99B8C';
      g.fillRect(GX, GY, GW, GH);
      const y = (q) => GY + GH * (1 - q);
      g.save();
      g.beginPath(); g.rect(GX, GY, GW, GH); g.clip();
      g.fillStyle = '#6CBF4B';
      g.fillRect(GX, y(zone + half()), GW, half() * 2 * GH);
      g.fillStyle = '#B9E08A';
      g.fillRect(GX, y(zone + half() * 0.4), GW, half() * 0.8 * GH);
      g.restore();
      g.fillStyle = '#12343B';
      g.beginPath(); g.moveTo(GX + GW + 6, y(force)); g.lineTo(GX + GW + 34, y(force) - 17); g.lineTo(GX + GW + 34, y(force) + 17); g.fill();
      g.fillRect(GX, y(force) - 4, GW, 8);
      text(g, '用力', GX + GW / 2, GY - 34, { size: 24 });
      text(g, '放鬆', GX + GW / 2, GY + GH + 38, { size: 24 });
      text(g, `${long.toFixed(0)} 公分`, 200, 520, { size: 44, fill: '#FFCF33' });
      if (strain > 0.02) { text(g, '快斷了', 470, 528, { size: 26 }); bar(g, 520, 516, 220, 24, strain, '#E8533F'); }
      curls.forEach((n, i) => { const x = 90 + i * 140; tile(g, x - 60, 620, 120, 62, '#FFFBEF', { r: 12, line: 3, shine: false }); text(g, `${Math.round(n)} 公分`, x, 652, { size: 23, fill: '#12343B', line: null }); });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 330, 12, 300, 48, free ? `一共 ${Math.floor(sum + long)} 公分` : `${Math.floor(sum + long)} / ${goal} 公分`, { size: 27, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
