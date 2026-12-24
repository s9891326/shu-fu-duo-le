import { disc, INK, pic } from '../js/core/kit.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const HAND = [498, 300]; // 投手放球的位置
const [ZX, ZY, ZW, ZH] = [480, 560, 200, 150]; // 好球帶
const KIND = { fast: ['快速球', 1], slow: ['變速球', 1.5], curve: ['曲球', 1.22], sink: ['伸卡球', 1.08] };
export const needs = () => ({ assets: ['baseball/bg.svg', 'baseball/pitcher-1.svg', 'baseball/pitcher-2.svg', 'baseball/bat.svg'] });

export default function baseball(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 3, 7);
  const total = free ? Infinity : rampInt(lv, 9, 13); // 幾顆球
  const floats = new Floats();
  let aim = [ZX, ZY];
  let state = 'wait'; // wait 準備、wind 抬腿、fly 球飛來、hit 打出去、miss 揮空
  let t = 0;
  let pitch = null;
  let swing = -1; // 揮棒後過了多久
  let ball = null; // 打出去的球
  let used = 0;
  let runs = 0;
  let outs = 0;
  let over = false;
  let mark = null;
  let chain = 0;
  const hard = () => (free ? Math.min(20, runs * 0.6) : lv);
  ctx.say(`把圈圈移到球要來的地方，球進圈的瞬間${ctx.narrow ? '放開手指' : '點一下'}揮棒。${free ? '三次沒打出全壘打就結束。' : `${total} 顆球要打 ${goal} 支全壘打。`}`);
  function wind() {
    const h = hard();
    const list = ['fast', ...(h > 0 ? ['slow'] : []), ...(h > 2 ? ['curve'] : []), ...(h > 4 ? ['sink'] : [])];
    const k = r.pick(list);
    pitch = { k, T: ramp(Math.min(9, h), 1.05, 0.66) * KIND[k][1] * (1 - Math.max(0, h - 9) * 0.03), x: ZX + r.range(-0.42, 0.42) * ZW, y: ZY + r.range(-0.4, 0.4) * ZH, bend: k === 'curve' ? r.pick([-1, 1]) * r.range(60, 120) : 0, dip: k === 'sink' ? -90 : k === 'curve' ? -40 : 0 };
    state = 'wind'; t = 0; swing = -1; mark = null; used++;
  }
  // 球飛到一半的位置：愈近愈大
  function where(u) { const k = u * u * 0.75 + u * 0.25; const b = Math.sin(Math.min(1, u) * Math.PI); return [lerp(HAND[0], pitch.x, k) + pitch.bend * b, lerp(HAND[1], pitch.y, k) + pitch.dip * b * 0.8 - b * 26, lerp(5, 27, k)]; }
  function hitBall() {
    const late = t - pitch.T; // 負的是太早
    const [dx, dy] = [aim[0] - pitch.x, aim[1] - pitch.y];
    const off = Math.hypot(dx, dy);
    const win = 0.13;
    if (Math.abs(late) > win || off > 74) { floats.add(Math.abs(late) > win ? (late < 0 ? '太早了' : '太晚了') : '沒對準', 480, 440, '#FF9A8A', 40); return false; }
    const good = (1 - Math.abs(late) / win) * 0.5 + (1 - off / 74) * 0.5;
    const power = 62 + good * 82 + r.range(-3, 5); // 公尺
    const side = clamp((late / win) * 0.9 + r.range(-0.06, 0.06), -1, 1);
    const foul = Math.abs(side) > 0.72;
    ball = { d: 0, far: power, side, foul, home: !foul && power > 112, t: 0, x: pitch.x, y: pitch.y, good };
    state = 'hit'; t = 0;
    ctx.audio.hit({ f: 700 + good * 500, q: 3, t: 0.12, gain: 1 }); ctx.audio.thud();
    ctx.fx.spray(pitch.x, pitch.y, 8 + good * 14, { color: ['#fff', '#FFCF33'], speed: 200 + good * 300 });
    return true;
  }
  const go = () => { if (over || state !== 'fly' || swing >= 0) return; swing = 0; ctx.audio.whoosh(); hitBall(); };
  function settle(home, words) {
    if (home) { runs++; chain++; ctx.audio.boom(); ctx.audio.coin(9); ctx.fx.sparkle(480, 240, 24, 300); floats.add(chain > 1 ? `連 ${chain} 轟！` : '全壘打！', 480, 200, '#FFCF33', 62); if (free) ctx.score(runs); ctx.setProgress(runs / goal); } else { chain = 0; outs++; floats.add(words, 480, 250, '#fff', 42); }
    state = 'wait'; t = home ? -0.7 : -0.3;
    if (runs >= goal) { over = true; ctx.finish(`${used} 顆球打了 ${runs} 支全壘打。`); } else if (free ? outs >= 3 : used >= total || total - used < goal - runs) { over = true; ctx.fail(free ? '三次機會用完了。' : `打了 ${runs} 支，還差 ${goal - runs} 支。`); }
  }
  return {
    timed: true,
    css: 'none',
    keys: ['Space'],
    key: go,
    down(p) { if (!p.touch) aim = [p.x, p.y]; else aim = [p.x, p.y - 70]; aim = [clamp(aim[0], 330, 630), clamp(aim[1], 450, 670)]; if (!p.touch) go(); },
    move(p) { aim = [clamp(p.x, 330, 630), clamp(p.y - (p.touch ? 70 : 0), 450, 670)]; },
    up(p) { if (p.touch) go(); },
    bot() {
      if (over || state !== 'fly') return null;
      if (swing < 0 && t > pitch.T - 0.02 + (used % 3) * 0.012) return { key: 'Space' };
      return { move: [pitch.x + 6, pitch.y + 4] };
    },
    update(dt) {
      floats.update(dt);
      if (over && state !== 'hit') return;
      t += dt;
      if (swing >= 0) swing += dt;
      if (state === 'wait' && t > 0.7) { if (!over) wind(); } else if (state === 'wind' && t > 0.75) { state = 'fly'; t = 0; ctx.audio.tone({ f: 300, to: 180, t: 0.12, gain: 0.15 }); } else if (state === 'fly' && t > pitch.T + 0.16) { ctx.audio.hit({ f: 260, q: 1, t: 0.1, gain: 0.7 }); mark = [pitch.x, pitch.y]; settle(false, swing >= 0 ? '揮棒落空' : '好球沒揮'); } else if (state === 'hit' && ball) {
        ball.t += dt / (0.9 + ball.far / 150);
        if (ball.t >= 1) { const b = ball; ball = null; settle(b.home, b.foul ? '界外' : `${Math.round(b.far)} 公尺，被接到`); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('baseball/bg.svg'), 0, 0, W, H);
      const im = ctx.img(state === 'wind' ? 'baseball/pitcher-1.svg' : state === 'fly' ? 'baseball/pitcher-2.svg' : 'baseball/pitcher-1.svg');
      pic(g, im, 480, 354 + (state === 'wind' ? Math.sin(t * 8) * 4 : 0), 105);
      // 好球帶
      g.fillStyle = 'rgba(255,255,255,.16)'; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.beginPath(); g.roundRect(ZX - ZW / 2, ZY - ZH / 2, ZW, ZH, 8); g.fill(); g.stroke();
      if (state === 'fly') {
        const u = Math.min(1.12, t / pitch.T);
        // 落點提示：愈後面的關卡愈晚才看得到
        if (u > ramp(Math.min(9, hard()), 0.12, 0.5)) { g.strokeStyle = '#FFCF33'; g.lineWidth = 5; g.beginPath(); g.arc(pitch.x, pitch.y, 27 + Math.max(0, 1 - u) * 60, 0, TAU); g.stroke(); }
        const [x, y, z] = where(u);
        disc(g, x, y, z, '#fff', { line: 3 });
        g.strokeStyle = '#E8533F'; g.lineWidth = Math.max(1, z * 0.12); for (const k of [-1, 1]) { g.beginPath(); g.arc(x + k * z * 1.1, y, z * 0.75, k > 0 ? 2.3 : -0.8, k > 0 ? 4 : 0.8); g.stroke(); }
        if (t < 0.35) text(g, KIND[pitch.k][0], 480, 236, { size: 24 });
      }
      if (mark && state === 'wait') { g.strokeStyle = '#E8533F'; g.lineWidth = 5; g.beginPath(); g.arc(...mark, 27, 0, TAU); g.stroke(); }
      if (ball) {
        const k = ball.t;
        const x = lerp(ball.x, 480 + ball.side * (ball.foul ? 640 : 430), k);
        const high = ball.home ? 330 : 240;
        const y = lerp(ball.y, ball.home ? 215 : 300, k) - Math.sin(k * Math.PI) * high;
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.beginPath(); for (let q = Math.max(0, k - 0.18); q <= k; q += 0.02) g.lineTo(lerp(ball.x, 480 + ball.side * (ball.foul ? 640 : 430), q), lerp(ball.y, ball.home ? 215 : 300, q) - Math.sin(q * Math.PI) * high); g.stroke();
        disc(g, x, y, lerp(24, 6, k), '#fff', { line: 3 });
        plate(g, 400, 96, 160, 44, `${Math.round(ball.far * k)} 公尺`, { size: 26, fill: ball.good > 0.6 ? '#FFCF33' : '#fff' });
      }
      // 球棒：平常斜放在右邊，揮的時候掃過來
      const s = swing < 0 ? 0 : clamp(swing / 0.13);
      const back = swing > 0.4 ? clamp((swing - 0.4) / 0.25) : 0;
      const a = lerp(lerp(0.55, -1.75, s), 0.55, back);
      g.save(); g.translate(aim[0] + 150 - s * (1 - back) * 40, aim[1] + 70 - s * (1 - back) * 60); g.rotate(a); g.drawImage(ctx.img('baseball/bat.svg'), -27, -225, 54, 234); g.restore();
      if (state !== 'hit') { g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.arc(aim[0], aim[1], 34, 0, TAU); g.stroke(); g.strokeStyle = '#8FE06B'; g.lineWidth = 5; g.stroke(); disc(g, aim[0], aim[1], 4, '#8FE06B', { line: 0, shine: false }); }
      plate(g, 14, 14, 210, 48, free ? `${runs} 支` : `全壘打 ${runs} / ${goal}`, { size: 25, fill: '#FFCF33' });
      plate(g, 746, 14, 200, 48, free ? `機會 ${3 - outs}` : `剩 ${Math.max(0, total - used)} 球`, { size: 25 });
      floats.draw(g);
    },
  };
}
