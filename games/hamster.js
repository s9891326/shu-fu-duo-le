import { ARROWS, INK, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [MW, MH] = [2400, 1800];
// 偷吃的證據；愈後面愈難看出來
const PROOF = {
  cheeks: '腮幫子鼓鼓的', crumbs: '嘴邊有餅乾屑', shifty: '眼睛一直飄', chew: '嘴巴偷偷在嚼', seed: '腳邊藏著瓜子',
};
const CASES = [['cheeks'], ['crumbs'], ['cheeks', 'crumbs'], ['shifty'], ['seed', 'crumbs'], ['chew'], ['shifty', 'seed'], ['crumbs', 'chew'], ['shifty', 'chew', 'seed'], ['cheeks', 'crumbs', 'shifty', 'chew', 'seed']];
export const needs = () => ({ assets: ['map', 'crumbs', 'cheeks', 'seed', 'cookie', 'hat', 'scarf', ...[1, 2, 3, 4, 5, 6].map((i) => `h-${i}`)].map((q) => `hamster/${q}.svg`) });

export default function hamster(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const count = free ? 150 : rampInt(lv, 80, 215);
  const goal = free ? Infinity : rampInt(lv, 3, 7);
  const total = free ? 60 : ramp(lv, 75, 150);
  const zoom = ctx.narrow ? 1.3 : 1;
  const floats = new Floats();
  const [VW, VH] = [W / zoom, H / zoom];
  const cam = { x: (MW - VW) / 2, y: (MH - VH) / 2, vx: 0, vy: 0 };
  const list = [];
  let left = total;
  let lives = LIVES;
  let found = 0;
  let clock = 0;
  let from = null;
  let far = 0;
  let clue = 0;
  let over = false;
  let calm = 0;
  // 愈後面擠得愈密
  const gap = Math.sqrt((MW * MH) / count) * 0.76;
  for (let i = 0; i < 9000 && list.length < count; i++) {
    const q = { x: r.range(80, MW - 80), y: r.range(150, MH - 70) };
    const near = Math.max(96, gap * (1 - i / 14000));
    if (list.some((o) => Math.hypot(o.x - q.x, (o.y - q.y) * 1.1) < near)) continue;
    const mood = r();
    list.push({ ...q, k: r.int(1, 6), id: r() * 20, hat: r() < 0.12, scarf: r() < 0.12, mood: mood < 0.12 ? 'sleep' : mood < 0.22 ? 'yawn' : mood < 0.3 ? 'wink' : mood < 0.4 ? 'smile' : 'plain', s: r.range(0.94, 1.08) });
  }
  list.sort((a, b) => a.y - b.y);
  const all = free ? Object.keys(PROOF) : CASES[lv];
  function blame(proof) {
    const q = r.pick(list.filter((o) => !o.proof && !o.caught && !o.sorry && (!free || Math.hypot(o.x - cam.x - VW / 2, o.y - cam.y - VH / 2) > 420)));
    q.proof = proof;
    if (proof !== 'cheeks') q.mood = 'plain';
    if (proof !== 'seed' && proof !== 'shifty') q.scarf = false;
  }
  for (let i = 0; i < (free ? 3 : goal); i++) blame(all[i % all.length]);
  const thieves = () => list.filter((q) => q.proof && !q.caught);
  ctx.say(`有${free ? '好幾' : ` ${goal} `}隻倉鼠偷吃餅乾。線索：${all.map((q) => PROOF[q]).join('、')}。拖著畫面找，點牠抓包。`);

  function limit() { cam.x = clamp(cam.x, 0, MW - VW); cam.y = clamp(cam.y, 0, MH - VH); }
  function catchIt(p) {
    const [x, y] = [cam.x + p.x / zoom, cam.y + p.y / zoom];
    const q = list.filter((o) => !o.caught && Math.abs(o.x - x) < 56 && Math.abs(o.y - y) < 54).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (!q) return;
    if (q.proof) {
      q.caught = 0.01;
      found++;
      ctx.audio.coin(found);
      ctx.audio.step();
      ctx.fx.sparkle(p.x, p.y, 8, 60);
      floats.add('抓到了！', clamp(p.x, 130, 830), Math.max(110, p.y - 80), '#FFCF33', 44);
      if (clock - calm < 4 && found > 1) ctx.event('detective');
      calm = clock;
      if (free) { left = Math.min(75, left + Math.max(0.6, 17 - found * 0.45)); ctx.score(found); blame(r.pick(found < 4 ? ['cheeks', 'crumbs'] : all)); } else ctx.setProgress(found / goal);
      if (found >= goal) { over = true; ctx.finish('餅乾小偷全部落網，贓物已經在肚子裡。'); }
      return;
    }
    if (q.sorry) return;
    q.sorry = 3;
    lives--;
    ctx.audio.hurt();
    floats.add('不是我！', clamp(p.x, 130, 830), Math.max(110, p.y - 80), '#FF9A8A', 40);
    if (!lives) lose('冤枉太多好鼠了。');
  }
  function lose(words) {
    over = true;
    const q = thieves()[0];
    ctx.fail(free ? words : `${words}還有 ${goal - found} 隻，其中一隻${PROOF[q.proof]}。`);
  }
  return {
    timed: true,
    keys: Object.keys(ARROWS),
    hint() { if (over) return; left -= 8; clue = 3; ctx.audio.click(); ctx.say('跟著箭頭找。看一次少 8 秒。'); },
    down(p) { from = [p.x, p.y]; far = 0; cam.vx = cam.vy = 0; },
    move(p) {
      if (!p.down || !from) return;
      const [dx, dy] = [p.x - from[0], p.y - from[1]];
      far += Math.hypot(dx, dy);
      from = [p.x, p.y];
      if (far < 12) return;
      cam.x -= dx / zoom; cam.y -= dy / zoom;
      cam.vx = -dx / zoom * 30; cam.vy = -dy / zoom * 30;
      limit();
    },
    up(p) { if (from && far < 12 && !over) catchIt(p); from = null; },
    bot() {
      if (over) return null;
      const q = thieves()[0];
      if (!q) return null;
      const [x, y] = [(q.x - cam.x) * zoom, (q.y - cam.y) * zoom];
      if (x > 60 && x < 900 && y > 80 && y < 660 && Math.hypot(cam.vx, cam.vy) < 8) return { tap: [x, y] };
      const [dx, dy] = [clamp(480 - x, -300, 300), clamp(360 - y, -240, 240)];
      return { drag: [[480, 360], [480 + dx, 360 + dy], [480 + dx, 360 + dy]], n: 14 };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      clue = Math.max(0, clue - dt);
      for (const q of list) { if (q.caught && (q.caught += dt) > 5 && free) { q.caught = 0; q.proof = null; } if (q.sorry) q.sorry = Math.max(0.01, q.sorry - dt); }
      let [kx, ky] = [0, 0];
      for (const c of ctx.keys) if (ARROWS[c]) { kx += ARROWS[c][0]; ky += ARROWS[c][1]; }
      if (kx || ky) { cam.vx = kx * 900; cam.vy = ky * 900; }
      if (!from) { cam.x += cam.vx * dt; cam.y += cam.vy * dt; cam.vx *= Math.exp(-6 * dt); cam.vy *= Math.exp(-6 * dt); limit(); }
      if (over) return;
      left -= dt;
      if (left <= 0) lose('時間到，餅乾都消化完了。');
    },
    draw(g) {
      g.save();
      g.scale(zoom, zoom);
      g.translate(-cam.x, -cam.y);
      g.drawImage(ctx.img('hamster/map.svg'), 0, 0, MW, MH);
      for (const q of list) if (q.x > cam.x - 90 && q.x < cam.x + VW + 90 && q.y > cam.y - 90 && q.y < cam.y + VH + 100) one(g, q);
      g.restore();
      if (clue > 0) {
        const q = thieves().sort((a, b) => Math.hypot(a.x - cam.x - VW / 2, a.y - cam.y - VH / 2) - Math.hypot(b.x - cam.x - VW / 2, b.y - cam.y - VH / 2))[0];
        if (q) {
          const [dx, dy] = [q.x - cam.x - VW / 2, q.y - cam.y - VH / 2];
          const a = Math.atan2(dy, dx);
          const d = Math.min(230, Math.hypot(dx, dy) * 0.6);
          g.save(); g.translate(480 + Math.cos(a) * d, 360 + Math.sin(a) * d); g.rotate(a); g.scale(1 + Math.sin(clock * 9) * 0.1, 1);
          g.beginPath(); g.moveTo(-50, -16); g.lineTo(6, -16); g.lineTo(6, -40); g.lineTo(58, 0); g.lineTo(6, 40); g.lineTo(6, 16); g.lineTo(-50, 16); g.closePath();
          g.fillStyle = '#FFCF33'; g.strokeStyle = INK; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore();
        }
      }
      // 小地圖
      const [sx, sy, sw, sh] = [796, 594, 144, 108];
      g.fillStyle = 'rgba(255,243,209,.9)'; g.strokeStyle = INK; g.lineWidth = 4;
      g.beginPath(); g.roundRect(sx, sy, sw, sh, 10); g.fill(); g.stroke();
      for (const q of list) if (q.caught) { g.fillStyle = '#E8533F'; g.beginPath(); g.arc(sx + (q.x / MW) * sw, sy + (q.y / MH) * sh, 4, 0, TAU); g.fill(); }
      g.strokeStyle = '#1F7A55'; g.lineWidth = 4; g.strokeRect(sx + (cam.x / MW) * sw, sy + (cam.y / MH) * sh, (VW / MW) * sw, (VH / MH) * sh);
      hearts(g, 40, 34, lives, LIVES);
      bar(g, 190, 22, 400, 26, left / (free ? 75 : total), left < 15 ? '#E8533F' : '#5CC3E8');
      text(g, `${Math.ceil(Math.max(0, left))} 秒`, 640, 36, { size: 26 });
      plate(g, 740, 14, 200, 46, free ? `抓到 ${found} 隻` : `${found} / ${goal} 隻`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function one(g, q) {
    const t = clock + q.id;
    const lift = q.caught ? Math.abs(Math.sin(Math.min(q.caught, 1.2) * 8)) * 26 * Math.max(0, 1.2 - q.caught) : 0;
    g.save();
    g.translate(q.x, q.y - lift);
    g.fillStyle = 'rgba(18,52,59,.16)'; g.beginPath(); g.ellipse(0, 52 + lift, 46, 11, 0, 0, TAU); g.fill();
    g.scale(q.s, q.s * (1 + Math.sin(t * 2.2) * 0.012));
    if (q.proof === 'seed' && !q.caught) pic(g, ctx.img('hamster/seed.svg'), 45, 32, 30, { a: 0.5 });
    pic(g, ctx.img(`hamster/h-${q.k}.svg`), 0, 0, 130);
    if (q.proof === 'cheeks' && !q.caught) pic(g, ctx.img('hamster/cheeks.svg'), 0, 12, 104);
    if (q.scarf) pic(g, ctx.img('hamster/scarf.svg'), 0, 34, 84);
    if (q.hat) pic(g, ctx.img('hamster/hat.svg'), 0, -52, 70);
    // 眼睛
    const shock = q.caught || q.sorry > 0.01;
    const shut = !shock && (q.mood === 'sleep' || Math.sin(t * 0.9) > 0.995);
    const drift = q.proof === 'shifty' && !q.caught ? Math.sign(Math.sin(t * 1.3)) * 4.2 : 0;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const [x, y] = [s * 18, -6];
      if (shut || (q.mood === 'wink' && s > 0 && !shock)) { g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(x, y - 3, 6, 0.3, Math.PI - 0.3); g.stroke(); continue; }
      g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2.5;
      const e = shock ? 10 : 7.6;
      g.beginPath(); g.arc(x, y, e, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(x + drift, y, shock ? 4 : 5.2, 0, TAU); g.fill();
      if (!shock) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + drift - 1.6, y - 2, 1.6, 0, TAU); g.fill(); }
    }
    // 嘴巴
    g.strokeStyle = INK; g.lineWidth = 3;
    if (shock || (q.mood === 'yawn' && Math.sin(t * 0.8) > -0.2)) { g.fillStyle = '#8A3B3B'; g.beginPath(); g.ellipse(0, 13, 6, shock ? 8 : 7, 0, 0, TAU); g.fill(); g.stroke(); } else if (q.proof === 'chew' && Math.sin(t * 0.9) > -0.55) {
      const m = Math.sin(t * 13);
      g.beginPath(); g.ellipse(m * 2.4, 11, 6.5, 2.6 + Math.abs(m) * 2.6, 0, 0, TAU); g.fillStyle = '#8A3B3B'; g.fill(); g.stroke();
    } else { const k = q.mood === 'smile' ? 6.5 : 4.5; g.beginPath(); g.arc(-k, 8, k, 0.2, Math.PI - 0.2); g.stroke(); g.beginPath(); g.arc(k, 8, k, 0.2, Math.PI - 0.2); g.stroke(); }
    if (q.proof === 'crumbs' && !q.caught) pic(g, ctx.img('hamster/crumbs.svg'), 9, 17, 36);
    if (q.caught) { pic(g, ctx.img('hamster/cookie.svg'), 34, 26, 48, { a: Math.sin(t * 6) * 0.1 }); g.strokeStyle = '#E8533F'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.stroke(); }
    g.restore();
  }
}
