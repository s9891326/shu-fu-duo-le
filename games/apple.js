import { INK, near, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const N = 240; // 蘋果一圈分成幾格
const [CX, CY, TALL, WIDE] = [420, 350, 232, 236];
const KNIFE = 0.42; // 刀子在正面偏右的角度
const THIN = 9; // 皮比這個窄就會斷
const CM = 4 / WIDE; // 一個像素幾公分
const [TOP, END] = [-0.84, 0.86];
export const needs = () => ({ assets: ['bg', 'knife', 'stem'].map((q) => `apple/${q}.svg`) });

// 蘋果的外形：y 從 -1 到 1，回傳半徑；上寬下窄
const wide = (y) => WIDE * Math.sqrt(Math.max(0, 1 - Math.abs(y) ** 2.5)) * (1 - 0.1 * y - 0.05 * y * y);

export default function apple(ctx) {
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 7, 27) * 10;
  const floats = new Floats();
  let lives = LIVES;
  let sum = 0; // 無限模式：前面幾顆削完的長度
  let count = 0;
  let edge;
  let old;
  let turn;
  let long;
  let knife; // 刀子的高度，像素，相對蘋果中心
  let aim;
  let strain;
  let ribbon;
  let last = 0;
  let clock = 0;
  let wait = 0.8;
  let over = false;
  let ref = null;
  let wide0 = 0;
  const hard = () => (free ? Math.min(24, (sum + long) / 75) : lv);
  const thick = () => Math.max(15, ramp(Math.min(9, hard()), 50, 35) - Math.max(0, hard() - 9) * 1.6);
  const bobY = () => Math.sin(clock * 2.1) * (hard() < 2 ? 0 : Math.min(15, hard() * 1.7));
  function fresh() {
    edge = new Float32Array(N).fill(TOP * TALL);
    old = [];
    turn = 0;
    long = 0;
    knife = aim = TOP * TALL + 4;
    strain = 0;
    ribbon = [];
    count++;
  }
  fresh();
  ctx.say('蘋果會自己轉。上下移動刀子，沿著上一圈的邊邊削：太窄會斷，太厚會卡住，愈細就削得愈長。');

  function snap(words) {
    lives--;
    ctx.audio.hurt();
    ctx.audio.pluck();
    ctx.fx.spray(CX + 110, CY + knife, 14, { color: ['#D8352A', '#FBF0C4'], speed: 240, kind: 'chip', r: 7 });
    floats.add(words, 480, 170, '#FF9A8A', 44);
    if (free) sum += long;
    const got = Math.floor(long);
    if (!lives) { over = true; ctx.fail(free ? '蘋果都被你削光了。' : `這條 ${got} 公分，要 ${goal} 公分。削細一點，手慢慢往下。`); return; }
    fresh();
    wait = 1.1;
  }
  return {
    timed: true,
    down(p) { if (p.touch) ref = p.y - aim; else aim = p.y - CY; },
    move(p) { if (p.touch) { if (ref !== null) aim = p.y - ref; } else aim = p.y - CY; },
    up() { ref = null; },
    bot() {
      if (over) return null;
      const b = Math.floor((turn / TAU) * N + 6) % N;
      return { move: [600, CY + bobY() + edge[b] + (free || lv > 5 ? 20 : 23)] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const h = hard();
      aim = clamp(aim, -TALL, TALL);
      knife = near(knife, aim - (wait > 0 ? 0 : bobY()), 300 * dt);
      if (wait > 0) { wait -= dt; knife = clamp(knife, TOP * TALL, TOP * TALL + 30); return; }
      const speed = ramp(Math.min(9, h), 1.7, 2.9) + Math.max(0, h - 9) * 0.12;
      turn += speed * dt;
      const now = Math.floor((turn / TAU) * N);
      // 刀子經過的每一格：量一下跟上一圈的距離，那就是皮的寬度
      let w = wide0;
      for (; last < now; last++) {
        const b = ((last % N) + N) % N;
        w = knife - edge[b];
        if (w > 0) { (old[b] ||= []).push(edge[b]); if (old[b].length > 9) old[b].shift(); edge[b] = knife; }
      }
      wide0 = w;
      const grace = turn < 1.2; // 剛下刀
      const thin = w < THIN && !grace;
      const fat = w > thick();
      if (thin || fat) strain += dt * (thin ? 1.9 : 1.3) * (1 + h * 0.04);
      else strain = Math.max(0, strain - dt * 0.8);
      if (w > 1) {
        long += speed * dt * wide(clamp(knife / TALL, -0.99, 0.99)) * CM;
        ctx.audio.loop('peel', fat ? 0.5 : 0.22);
        if (ribbon.length === 0 || turn - ribbon[0].t > 0.09) { ribbon.unshift({ w: clamp(w, 5, 60), t: turn }); if (ribbon.length > 90) ribbon.pop(); }
      }
      if (free) ctx.score(Math.floor(sum + long));
      else ctx.setProgress(long / goal);
      if (!free && long >= goal) {
        over = true;
        if (long >= 200) ctx.event('onepeel');
        ctx.finish(`一刀不斷，${Math.floor(long)} 公分！`);
        return;
      }
      if (strain >= 1) { snap(thin ? '太窄，斷了！' : '太厚，扯斷了！'); return; }
      if (knife > END * TALL) {
        if (!free) { snap('整顆削完了，不夠長'); return; }
        sum += long;
        ctx.audio.step();
        if (long >= 200) ctx.event('onepeel');
        floats.add(`這顆 ${Math.floor(long)} 公分！`, 480, 170, '#FFCF33', 46);
        fresh();
        last = 0;
        wait = 1.1;
      }
      if (turn === 0) last = 0;
    },
    draw(g) {
      g.drawImage(ctx.img('apple/bg.svg'), 0, 0, W, H);
      g.save();
      g.translate(CX, CY + bobY());
      g.fillStyle = 'rgba(18,52,59,.2)';
      g.beginPath(); g.ellipse(0, TALL + 16, 170, 26, 0, 0, TAU); g.fill();
      const shape = new Path2D();
      for (let i = -40; i <= 40; i++) shape.lineTo(wide(i / 40), (i / 40) * TALL);
      for (let i = 40; i >= -40; i--) shape.lineTo(-wide(i / 40), (i / 40) * TALL);
      shape.closePath();
      const red = g.createRadialGradient(-80, -90, 20, 0, 0, 270);
      red.addColorStop(0, '#F4695A');
      red.addColorStop(0.5, '#D8352A');
      red.addColorStop(1, '#A3201F');
      g.save();
      g.clip(shape);
      g.fillStyle = red;
      g.fillRect(-260, -260, 520, 520);
      // 皮上的斑點跟著轉，看得出速度
      g.fillStyle = 'rgba(255,220,160,.55)';
      for (let i = 0; i < 46; i++) { const a = i * i * 1.37 - turn; if (Math.cos(a) < 0.05) continue; const y = ((i * 0.618) % 1) * 1.7 - 0.85; g.beginPath(); g.ellipse(Math.sin(a) * wide(y), y * TALL, 4 * Math.cos(a), 4, 0, 0, TAU); g.fill(); }
      // 削過的地方：每一格的邊界連起來，刀子左邊是剛削好的，右邊是上一圈的
      const at = (a) => ((Math.floor(((turn + a - KNIFE) / TAU) * N) % N) + N) % N;
      const rim = [];
      for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 + (i / 60) * Math.PI; const y = edge[at(a)]; rim.push([Math.sin(a) * wide(clamp(y / TALL, -1, 1)), y]); }
      g.fillStyle = '#FBF0C4';
      g.strokeStyle = '#8E1B1A';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-270, -300);
      g.lineTo(-270, rim[0][1]);
      for (const q of rim) g.lineTo(...q);
      g.lineTo(270, rim.at(-1)[1]);
      g.lineTo(270, -300);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(201,139,78,.4)';
      g.lineWidth = 3;
      for (let k = 1; k < 9; k++) {
        g.beginPath();
        let pen = false;
        for (let i = 0; i <= 40; i++) { const a = -1.5 + (i / 40) * 3; const y = old[at(a)]?.at(-k); if (y === undefined || y <= TOP * TALL + 1) { pen = false; continue; } const x = Math.sin(a) * wide(y / TALL); if (pen && Math.abs(a - KNIFE) > 0.05) g.lineTo(x, y); else g.moveTo(x, y); pen = true; }
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.beginPath(); g.ellipse(-105, -70, 34, 80, 0.4, 0, TAU); g.fill();
      g.restore();
      g.strokeStyle = INK;
      g.lineWidth = 7;
      g.lineJoin = 'round';
      g.stroke(shape);
      pic(g, ctx.img('apple/stem.svg'), 6, -TALL - 18, 84);
      const kx = Math.sin(KNIFE) * wide(clamp(knife / TALL, -0.98, 0.98));
      peel(g, kx, knife);
      pic(g, ctx.img('apple/knife.svg'), kx + 124 + (strain ? Math.sin(clock * 60) * strain * 4 : 0), knife - 3, 260);
      g.restore();
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 330, 14, 300, 46, free ? `一共 ${Math.floor(sum + long)} 公分` : `${Math.floor(long)} / ${goal} 公分`, { size: 27, fill: '#FFCF33' });
      // 皮的寬度：指針留在綠色裡
      const [bx, by, bw] = [690, 500, 230];
      const px = (v) => bx + clamp(v / 70) * bw;
      tile(g, bx - 18, by - 62, bw + 36, 142, '#FFF3D1', { r: 18, line: 5, shine: false });
      text(g, strain > 0.03 ? (wide0 < THIN ? '太窄了' : '太厚了') : '皮的寬度', bx + bw / 2, by - 34, { size: 27, fill: strain > 0.03 ? '#E8533F' : INK, line: null });
      g.fillStyle = '#E99B8C';
      g.fillRect(bx, by, bw, 30);
      g.fillStyle = '#6CBF4B';
      g.fillRect(px(THIN), by, px(thick()) - px(THIN), 30);
      g.fillStyle = INK;
      g.fillRect(px(wide0) - 3, by - 8, 7, 46);
      bar(g, bx, by + 48, bw, 18, strain, '#E8533F');
      if (free) text(g, `第 ${count} 顆`, 840, 40, { size: 28 });
      floats.draw(g);
    },
  };
  // 垂下來的皮：一圈一圈捲著，正面紅、背面白
  function peel(g, x, y) {
    if (ribbon.length < 2) return;
    g.lineCap = 'butt';
    let [px, py] = [x, y - ribbon[0].w / 2];
    const floor = 330 - bobY();
    ribbon.forEach((q, i) => {
      const a = i * 0.42 + turn * 0.6;
      const k = Math.min(1, i / 8);
      const nx = x - 4 + Math.sin(a) * 46 * k + i * 0.5;
      const ny = Math.min(floor - (i % 9), y + i * 6.2 + Math.cos(a) * 9 * k);
      g.strokeStyle = INK;
      g.lineWidth = q.w * 0.62 + 6;
      g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny + 1); g.stroke();
      g.strokeStyle = Math.cos(a) > 0 ? '#D8352A' : '#FBF0C4';
      g.lineWidth = q.w * 0.62;
      g.stroke();
      [px, py] = [nx, ny];
    });
  }
}
