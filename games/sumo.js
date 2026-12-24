import { ARROWS, INK, pic } from '../js/core/kit.js';
import { Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { blink } from '../js/core/arcade.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [CX, CY, R] = [480, 372, 318];
// 體重、衝刺力道、多久衝一次、瞄得多歪
const FOES = [
  { name: '小豬', m: 1, dash: 430, rest: 1.9, miss: 0.3 },
  { name: '青蛙', m: 0.75, dash: 560, rest: 1.25, miss: 0.25 },
  { name: '犀牛', m: 1.7, dash: 540, rest: 2.3, miss: 0.16 },
  { name: '貓熊', m: 2.2, dash: 380, rest: 2, miss: 0.2 },
  { name: '鯨魚', m: 3.2, dash: 430, rest: 2.5, miss: 0.1 },
];
export const needs = () => ({ assets: ['bg', 'ring', 'me', 'rice', ...FOES.map((_, i) => `foe-${i + 1}`)].map((q) => `sumo/${q}.svg`) });
const size = (m) => 42 * m ** 0.36;

export default function sumo(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 2, 12);
  const floats = new Floats();
  const me = { x: CX, y: CY + 130, vx: 0, vy: 0, m: 1.15, safe: 1, cool: 0, me: true, hitAt: -9 };
  let foes = [];
  let gone = [];
  let rice = [];
  let aim = null;
  let power = 0;
  let face = [0, -1];
  let score = 0;
  let sent = 0;
  let lives = LIVES;
  let clock = 0;
  let next = 0.2;
  let snack = 5;
  let ring = R;
  let over = false;
  let lastOut = -9;
  let ready = -9;
  const hard = () => (free ? Math.min(30, score * 0.55) : lv);
  const crowd = () => clamp(1 + Math.floor((hard() + 1) / 2.6), 1, 5);
  ctx.say('按住蓄力，放開就往那個方向衝。把對手推出草繩，自己別衝過頭。');

  function enter() {
    const h = hard();
    const pool = [0, ...(h >= 1 ? [1] : []), ...(h >= 2 ? [2] : []), ...(h >= 4 ? [3] : []), ...(h >= 6 ? [4] : [])];
    const last = !free && sent === goal - 1;
    const k = last ? pool.at(-1) : r.pick(pool);
    const a = Math.atan2(me.y - CY, me.x - CX) + Math.PI + r.range(-0.9, 0.9);
    const d = ring * 0.62;
    foes.push({ k, x: CX + Math.cos(a) * d, y: CY + Math.sin(a) * d, vx: 0, vy: 0, m: FOES[k].m * (1 + Math.max(0, h - 9) * 0.03), rest: r.range(1, 2), wind: 0, dir: [0, 1], drop: 0.5, safe: 0 });
    sent++;
  }
  function dash(q, [dx, dy], v) {
    q.vx += dx * v;
    q.vy += dy * v;
    ctx.fx.spray(q.x - dx * 30, q.y - dy * 30, 5, { color: ['#E9D3A4', '#fff'], speed: 130, g: 0, r: 7, life: 0.4 });
  }
  function go() {
    if (!aim || over) return;
    aim = null;
    if (me.cool > 0) { power = 0; return; }
    dash(me, face, 170 + 640 * power);
    me.cool = 0.22;
    me.went = clock;
    ctx.audio.whoosh();
    if (power > 0.9) ctx.audio.thud();
    power = 0;
  }
  function knock(a, b) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const d = Math.hypot(dx, dy) || 1;
    const far = size(a.m) + size(b.m) - 5;
    if (d >= far) return;
    const [nx, ny] = [dx / d, dy / d];
    const [ma, mb] = [a.m * (a.me && aim ? 1.35 : 1), b.m * (b.me && aim ? 1.35 : 1)];
    const lap = far - d;
    a.x -= nx * lap * (mb / (ma + mb)); a.y -= ny * lap * (mb / (ma + mb));
    b.x += nx * lap * (ma / (ma + mb)); b.y += ny * lap * (ma / (ma + mb));
    const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (v <= 0) return;
    const j = (1.85 * v) / (1 / ma + 1 / mb);
    a.vx -= (j / ma) * nx; a.vy -= (j / ma) * ny;
    b.vx += (j / mb) * nx; b.vy += (j / mb) * ny;
    if (v > 130) {
      const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      ctx.audio.hit({ f: 260, q: 0.7, t: 0.16, gain: Math.min(0.9, v / 500) });
      ctx.audio.thud();
      ctx.fx.add({ x, y, r: 30 + v * 0.08, life: 0.3, kind: 'ring', color: '#fff' });
      if (v > 420) { ctx.fx.spray(x, y, 10, { color: ['#FFCF33', '#fff'], speed: 330, g: 0, r: 6 }); floats.add(r.pick(['砰！', '咚！', '嘿咻！']), x, y - 40, '#FFCF33', 38); }
      if (a.me) b.by = clock; else if (b.me) a.by = clock;
      a.wind = b.wind = 0;
    }
  }
  const spot = (q) => Math.hypot(q.x - CX, q.y - CY);
  const inward = (q, a = 0) => { const t = Math.atan2(CY - q.y, CX - q.x) + a; return [Math.cos(t), Math.sin(t)]; };
  return {
    timed: true,
    keys: ['Space', ...Object.keys(ARROWS)],
    key(c) { if (c === 'Space') { aim = { key: true }; power = 0; } },
    keyUp(c) { if (c === 'Space') go(); },
    down(p) { aim = p; power = 0; },
    up() { go(); },
    bot() {
      if (over) return null;
      const charge = Boolean(aim);
      const at = (dx, dy) => [clamp(me.x + dx * 200, 5, 955), clamp(me.y + dy * 200, 5, 715)];
      const v = Math.hypot(me.vx, me.vy);
      const out = spot(me) + (me.vx * (me.x - CX) + me.vy * (me.y - CY)) / (spot(me) || 1) * 0.3;
      if (out > ring * 0.7) { const d = inward(me); return charge ? (power > 0.12 ? { release: at(...d) } : { move: at(...d) }) : { press: at(...d) }; }
      const list = foes.filter((q) => q.drop <= 0);
      // 挑「把他往外推」最順的那個
      const rate = (q) => { const d = Math.hypot(q.x - me.x, q.y - me.y) || 1; const w = spot(q) || 1; return (((q.x - me.x) * (q.x - CX) + (q.y - me.y) * (q.y - CY)) / d / w) * (0.4 + w / ring) - d / 700 - q.m * 0.1; };
      const q = list.sort((a, b) => rate(b) - rate(a))[0];
      if (!q) { if (spot(me) > 60 && !charge && v < 60) return { press: at(...inward(me)) }; return charge && power > 0.1 ? { release: at(...inward(me)) } : null; }
      const t = 0.18;
      const [dx, dy] = [q.x + q.vx * t - me.x, q.y + q.vy * t - me.y];
      const d = Math.hypot(dx, dy) || 1;
      const to = at(dx / d, dy / d);
      if (!charge) return me.cool > 0 || v > 260 ? null : { press: to };
      // 後面是草繩就別用全力
      const room = ring - spot(q);
      const need = clamp(0.35 + q.m * 0.2 + room / 500, 0.35, 1);
      if (power >= need || (d < size(me.m) + size(q.m) + 24 && power > 0.3)) return { release: to };
      return { move: to };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const q of gone) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; }
      gone = gone.filter((q) => q.t < 0.9);
      if (over) return;
      const h = hard();
      ring = h >= 6 ? R * (1 - 0.18 * clamp((clock - 10) / 50)) : R;
      if (aim) {
        power = Math.min(1, power + dt / 0.8);
        if (power >= 1 && ready < 0) { ready = clock; ctx.audio.click(); }
        let [dx, dy] = aim.key ? [0, 0] : [aim.x - me.x, aim.y - me.y];
        if (aim.key) for (const c of ctx.keys) if (ARROWS[c]) { dx += ARROWS[c][0]; dy += ARROWS[c][1]; }
        const d = Math.hypot(dx, dy);
        if (d > (aim.key ? 0 : 12)) face = [dx / d, dy / d];
      } else ready = -9;
      me.cool = Math.max(0, me.cool - dt);
      me.safe = Math.max(0, me.safe - dt);
      next -= dt;
      if (next <= 0 && sent < goal && foes.length < crowd()) { enter(); next = 0.7; }
      snack -= dt;
      if (snack <= 0 && rice.length < 2) { snack = r.range(5, 8); const a = r() * TAU; const d = r() * ring * 0.7; rice.push({ x: CX + Math.cos(a) * d, y: CY + Math.sin(a) * d, t: 0 }); }
      for (const q of foes) {
        const kind = FOES[q.k];
        q.drop = Math.max(0, q.drop - dt);
        if (q.drop) continue;
        if (q.wind > 0) {
          q.wind -= dt;
          if (q.wind <= 0) dash(q, q.dir, kind.dash * ramp(Math.min(9, h), 0.82, 1.02));
          continue;
        }
        q.rest -= dt;
        const [dx, dy] = [me.x - q.x, me.y - q.y];
        const d = Math.hypot(dx, dy) || 1;
        const edge = spot(q) > ring * 0.74;
        // 平常慢慢靠近，靠近邊邊就先走回來
        const [wx, wy] = edge ? inward(q) : [dx / d, dy / d];
        if (Math.hypot(q.vx, q.vy) < 90) { q.vx += wx * 300 * dt; q.vy += wy * 300 * dt; }
        if (q.rest <= 0 && !me.safe) {
          const a = Math.atan2(dy, dx) + r.range(-1, 1) * kind.miss;
          q.dir = edge ? inward(q, r.range(-0.3, 0.3)) : [Math.cos(a), Math.sin(a)];
          q.wind = ramp(Math.min(9, h), 0.62, 0.4);
          q.rest = kind.rest * ramp(Math.min(9, h), 1.1, 0.72) * r.range(0.8, 1.25) / (1 + Math.max(0, h - 9) * 0.03);
        }
      }
      const all = [me, ...foes.filter((q) => !q.drop)];
      for (const q of all) {
        const grip = q.me && aim ? 3.6 : 2.1;
        q.vx -= q.vx * grip * dt; q.vy -= q.vy * grip * dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
      }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (!(me.safe && i === 0)) knock(all[i], all[j]);
      rice = rice.filter((o) => {
        o.t += dt;
        const q = all.find((k) => Math.hypot(k.x - o.x, k.y - o.y) < size(k.m) + 18);
        if (!q) return o.t < 9;
        q.m *= q.me ? 1.16 : 1.1;
        if (q.me) q.m = Math.min(2.3, q.m);
        ctx.audio.pop();
        floats.add(q.me ? '變重了！' : '被吃掉了', o.x, o.y - 40, q.me ? '#FFCF33' : '#fff', 30);
        return false;
      });
      for (const q of foes) if (!q.drop && spot(q) > ring + 12) {
        q.out = true;
        gone.push({ k: q.k, m: q.m, x: q.x, y: q.y, vx: q.vx + (q.x - CX), vy: q.vy + (q.y - CY), t: 0 });
        score++;
        ctx.audio.step();
        const twice = clock - lastOut < 0.7;
        lastOut = clock;
        if (twice) ctx.event('double');
        floats.add(twice ? '一次兩個！' : `${FOES[q.k].name}出場`, clamp(q.x, 170, 790), clamp(q.y, 120, 640), '#FFCF33', 38);
        me.m = Math.max(1.15, me.m * 0.97);
        if (free) ctx.score(score);
        else ctx.setProgress(score / goal);
      }
      foes = foes.filter((q) => !q.out);
      if (score >= goal) { over = true; ctx.finish('土俵上只剩你了，橫綱！'); return; }
      if (spot(me) > ring + 12) {
        lives--;
        gone.push({ me: true, m: me.m, x: me.x, y: me.y, vx: me.vx + (me.x - CX), vy: me.vy + (me.y - CY), t: 0 });
        ctx.audio.hurt();
        ctx.audio.boom();
        floats.add('你出界了！', 480, 300, '#FF9A8A', 46);
        aim = null;
        power = 0;
        Object.assign(me, { x: CX, y: CY, vx: 0, vy: 0, safe: 1.6, m: 1.15 });
        if (!lives) { over = true; me.hide = true; ctx.fail(free ? '被抬去吃火鍋補身體了。' : `推出 ${score} 個，還剩 ${goal - score} 個。靠近草繩時先往回衝。`); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('sumo/bg.svg'), 0, 0, W, H);
      shadow(g, CX, CY + 14, ring + 24, ring + 18);
      pic(g, ctx.img('sumo/ring.svg'), CX, CY, (700 * ring) / 330);
      if (hard() >= 6 && ring < R - 3) { g.strokeStyle = 'rgba(18,52,59,.18)'; g.setLineDash([14, 14]); g.lineWidth = 4; g.beginPath(); g.arc(CX, CY, R, 0, TAU); g.stroke(); g.setLineDash([]); }
      for (const o of rice) pic(g, ctx.img('sumo/rice.svg'), o.x, o.y + Math.sin(clock * 5) * 3, o.t > 7 && Math.floor(clock * 8) % 2 ? 40 : 56);
      const body = (q, img, x, y, s, a = 0) => pic(g, ctx.img(img), x, y, (s / 92) * 200, { a });
      for (const q of foes) if (q.wind > 0) arrow(g, q, q.dir, 90, 'rgba(232,83,63,.75)');
      if (aim && !over) arrow(g, me, face, 70 + power * 150, power >= 1 ? '#FFCF33' : 'rgba(255,255,255,.85)');
      const list = [...foes, me].sort((a, b) => a.y - b.y);
      for (const q of list) {
        if (q.hide) continue;
        const s = size(q.m);
        const d = q.drop || 0;
        shadow(g, q.x, q.y + s * 0.65, s * 0.95, s * 0.4);
        const shake = q.wind > 0 || (q.me && power >= 1) ? Math.sin(clock * 60) * 3 : 0;
        const step = Math.sin(clock * 9 + q.x * 0.05) * clamp(Math.hypot(q.vx, q.vy) / 200) * 0.12;
        if (q.me && blink(me.safe, clock)) continue;
        body(q, q.me ? 'sumo/me.svg' : `sumo/foe-${q.k + 1}.svg`, q.x + shake, q.y - d * d * 1400, s * (q.me && aim ? 1 - power * 0.08 : 1), step);
      }
      for (const q of gone) { g.globalAlpha = 1 - q.t / 0.9; body(q, q.me ? 'sumo/me.svg' : `sumo/foe-${q.k + 1}.svg`, q.x, q.y, size(q.m) * (1 + q.t * 0.3), q.t * 9); g.globalAlpha = 1; }
      if (aim) { g.strokeStyle = INK; g.lineWidth = 13; g.lineCap = 'round'; const s = size(me.m) + 16; const arc = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(me.x, me.y, s, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.01, power)); g.stroke(); }; arc(INK, 13); arc(power >= 1 ? '#FFCF33' : '#5CC3E8', 7); }
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 740, 14, 200, 46, free ? `${score} 個` : `${score} / ${goal} 個`, { size: 26, fill: '#FFCF33' });
      if (ring < R - 3) text(g, '土俵變小了', 850, 84, { size: 24, fill: '#FF9A8A' });
      floats.draw(g);
    },
  };
  function arrow(g, q, [dx, dy], long, color) {
    const s = size(q.m) + 6;
    const [x, y] = [q.x + dx * (s + long), q.y + dy * (s + long)];
    for (const [c, w] of [[INK, 20], [color, 11]]) {
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(q.x + dx * s, q.y + dy * s); g.lineTo(x, y);
      g.moveTo(x - dx * 26 - dy * 22, y - dy * 26 + dx * 22); g.lineTo(x, y); g.lineTo(x - dx * 26 + dy * 22, y - dy * 26 - dx * 22);
      g.stroke();
    }
  }
}
