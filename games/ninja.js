import { blink } from '../js/core/arcade.js';
import { disc, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, W, H } from '../js/core/util.js';

const [L, R, SY] = [154, 806, 500]; // 兩面牆、忍者在畫面上的高度
const HOP = 0.27; // 跳過去要多久
export const needs = () => ({ assets: ['ninja/bg.svg', 'ninja/me.svg', 'ninja/spike.svg'] });

export default function ninja(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 160, 400); // 公尺
  const floats = new Floats();
  let h = 0;
  let side = 0; // 0 左 1 右
  let jump = 0; // 跳了多少（0 = 貼著牆）
  let queued = false;
  let lives = 3;
  let safe = 0;
  let clock = 0;
  let over = false;
  let coins = 0;
  let list = []; // { y, side, n } 尖刺、{ y, bird } 飛鏢、{ y, coin }
  let top = 500;
  let last = 0;
  const m = () => h / 40;
  const hard = () => (free ? 1 + m() / 55 : lv);
  const speed = () => ramp(Math.min(9, hard()), 330, 560) + Math.max(0, hard() - 9) * 22;
  ctx.say('忍者會自己往上爬。點一下跳到對面的牆，躲開尖刺。');
  function grow() {
    const k = Math.min(9, hard());
    const v = speed();
    const s = r() < 0.72 ? 1 - last : last; // 多半要換邊
    const n = r.int(1, 1 + Math.round(ramp(k, 1, 4)));
    top += v * (HOP + ramp(k, 0.44, 0.27) + Math.max(0, 9 - hard()) * 0.004) + 70;
    if (k > 2 && r() < ramp(k, 0.1, 0.4)) { list.push({ y: top - 40, bird: r.range(0, 6), v: r.range(1.6, 2.8) }); top += v * (HOP + 0.2); }
    else if (r() < 0.5) list.push({ y: top - v * 0.3, coin: true });
    list.push({ y: top, side: s, n });
    top += (n - 1) * 58; last = s;
  }
  const xOf = () => { const [a, b] = side ? [R, L] : [L, R]; return jump ? lerp(a, b, jump) : a; };
  const go = () => { if (over) return; if (jump) { queued = jump > 0.55; return; } jump = 0.001; ctx.audio.whoosh(); };
  const birdX = (o, t = clock) => 480 + Math.sin(t * o.v + o.bird) * 210;
  const touch = (o, x, y, t, more = 0) => {
    if (o.coin) return false;
    if (o.bird !== undefined) return Math.hypot(birdX(o, t) - x, o.y - y) < 50 + more;
    for (let k = 0; k < o.n; k++) if (Math.hypot((o.side ? R + 14 : L - 14) - x, o.y + k * 58 - y) < 53 + more) return true;
    return false;
  };
  const hits = (x, y, t, more) => list.some((o) => touch(o, x, y, t, more));
  return {
    timed: true,
    css: 'pointer',
    keys: ['Space', 'ArrowLeft', 'ArrowRight'],
    key(c) { if ((c === 'ArrowLeft' && !side && !jump) || (c === 'ArrowRight' && side && !jump)) return; go(); },
    down: go,
    bot() {
      if (over || jump) return null;
      const v = speed();
      const danger = list.find((o) => o.side === side && o.y + (o.n - 1) * 58 > h - 50 && o.y - h < v * 0.75 + 60);
      if (!danger) return null;
      // 現在跳的話，整段路會不會碰到東西
      const [a, b] = side ? [R, L] : [L, R];
      let bad = false;
      for (let t = 0; t < HOP + 0.14; t += 0.015) if (hits(lerp(a, b, clamp(t / HOP)), h + v * t, clock + t, 8)) bad = true;
      if (bad && danger.y - h > 60 + v * 0.05) return null;
      return { key: 'Space' };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      safe = Math.max(0, safe - dt);
      h += speed() * dt;
      while (top < h + 1100) grow();
      if (jump) { jump += dt / HOP; if (jump >= 1) { jump = 0; side = 1 - side; ctx.audio.click(); ctx.fx.spray(side ? 840 : 120, SY + 20, 4, { kind: 'chip', color: '#8A93A8', speed: 120 }); if (queued) { queued = false; go(); } } }
      const x = xOf();
      for (const o of list) {
        if (o.coin) { if (!o.got && Math.abs(o.y - h) < 46 && Math.abs(480 - x) < 60) { o.got = true; coins++; ctx.audio.coin(coins % 12); ctx.fx.sparkle(480, SY, 5, 30); floats.add(free ? '+5' : '金幣', 480, SY - 30, '#FFCF33', 28); } continue; }
        if (safe || !touch(o, x, h, clock)) continue;
        lives--; safe = 1.6;
        ctx.audio.hurt(); ctx.fx.spray(x, SY, 14, { color: ['#E8533F', '#fff'], speed: 300 });
        if (!lives) { over = true; ctx.fail(free ? '被刺到掉下去了。' : `掉下去了，還差 ${Math.ceil(goal - m())} 公尺。`); return; }
      }
      list = list.filter((o) => o.y + (o.n || 0) * 58 > h - 320 && !o.got);
      if (free) ctx.score(Math.floor(m()) + coins * 5);
      ctx.setProgress(m() / goal);
      if (m() >= goal) { over = true; ctx.finish(lives === 3 ? '一次都沒被刺到，身手了得！' : `爬上 ${goal} 公尺的塔頂。`); }
    },
    draw(g) {
      const off = (h * 1) % H;
      for (const k of [-1, 0]) g.drawImage(ctx.img('ninja/bg.svg'), 0, off + k * H, W, H + 1);
      for (const o of list) {
        const y = SY - (o.y - h);
        if (y < -80 || y > 1000) continue;
        if (o.coin) { disc(g, 480, y, 20, '#FFCF33'); g.fillStyle = '#C98B00'; g.fillRect(474, y - 7, 12, 14); continue; }
        if (o.bird !== undefined) { // 飛鏢
          g.save(); g.translate(birdX(o), y); g.rotate(clock * 12); g.beginPath();
          for (let k = 0; k < 8; k++) { const [a, d] = [(k * Math.PI) / 4, k % 2 ? 12 : 34]; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
          g.closePath(); g.fillStyle = '#C9D4E0'; g.strokeStyle = '#12343B'; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); disc(g, birdX(o), y, 6, '#12343B', { line: 0, shine: false });
          continue;
        }
        for (let k = 0; k < o.n; k++) pic(g, ctx.img('ninja/spike.svg'), o.side ? R + 14 : L - 14, y - k * 58, 70);
      }
      if (!(over && !lives) && !blink(safe, clock)) pic(g, ctx.img('ninja/me.svg'), xOf(), SY, 88, { flip: side ? -1 : 1, a: jump * Math.PI * 2 * (side ? -1 : 1) });
      hearts(g, 146, 36, lives, 3);
      if (!free) bar(g, 330, 18, 300, 22, m() / goal, '#FFCF33');
      plate(g, 664, 14, 170, 46, free ? `${Math.floor(m()) + coins * 5} 分` : `${Math.floor(m())} / ${goal}`, { size: 24 });
      floats.draw(g);
    },
  };
}
