import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { blink } from '../js/core/arcade.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const LIVES = 3;
const [ME, BOSS] = [318, 138]; // 兩個人在畫面上的高度
const [X0, X1] = [232, 728];
const PX = 16; // 幾個像素算一公尺
// 半寬、半高、圖寬
const THINGS = { cone: [20, 24, 62], hole: [44, 22, 118], cow: [54, 34, 136], car: [48, 88, 124] };
export const needs = () => ({ assets: ['road', 'me', 'boss', 'cone', 'cow', 'car', 'hole', 'paper', 'coffee'].map((q) => `chair/${q}.svg`) });

export default function chair(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 40, 118) * 10;
  const floats = new Floats();
  const me = { x: 480, v: 0, safe: 1 };
  const boss = { x: 480, v: 0, safe: 1, a: 0 };
  let aim = 480;
  let things = [];
  let goods = [];
  let run = 0; // 像素
  let lives = LIVES;
  let papers = 0;
  let brave = 0;
  let hurt = 0;
  let spawn = 900;
  let gapAt = 480;
  let clock = 0;
  let think = 0;
  let over = false;
  const meters = () => Math.floor(run / PX);
  const hard = () => (free ? Math.min(15, meters() / 110) : lv);
  const speed = () => ramp(Math.min(9, hard()), 280, 455) + Math.max(0, hard() - 9) * 20;
  ctx.say('左右移動帶著部長閃障礙。他會甩來甩去，轉彎前先想想後面那位。');

  function row() {
    const h = hard();
    const y = H + 120;
    // 先決定留哪個缺口，再把東西放在缺口外
    const room = ramp(Math.min(9, h), 260, 196);
    gapAt = clamp(gapAt + r.range(-1, 1) * ramp(Math.min(9, h), 150, 250), X0 + room / 2 - 20, X1 - room / 2 + 20);
    const kinds = ['cone', 'hole', ...(h >= 1 ? ['cow'] : []), ...(h >= 3 ? ['car'] : [])];
    const max = 1 + (r() < 0.35 + h * 0.06) + (r() < h * 0.05);
    const busy = [];
    for (let i = 0; i < 14 && busy.length < max; i++) {
      const kind = r.pick(kinds);
      const [hw] = THINGS[kind];
      const x = r.range(X0 - 24 + hw, X1 + 24 - hw);
      if (Math.abs(x - gapAt) < room / 2 + hw || busy.some((q) => Math.abs(q.x - x) < q.hw + hw + 8)) continue;
      const roam = kind === 'cow' && h >= 5 ? r.pick([-1, 1]) * r.range(14, 34) : 0;
      busy.push({ kind, x, y: y + r.range(0, 50), hw, hh: THINGS[kind][1], vx: roam, fast: kind === 'car' ? ramp(Math.min(9, h), 60, 130) : 0, flip: roam < 0 ? -1 : 1 });
    }
    things.push(...busy);
    if (r() < 0.55) goods.push({ kind: 'paper', x: clamp(gapAt + r.range(-70, 70), X0, X1), y: y + 20 });
    else if (r() < 0.12) goods.push({ kind: 'coffee', x: gapAt, y: y + 20 });
  }
  const hits = (q, x, y, w, h) => Math.abs(q.x - x) < q.hw + w && Math.abs(q.y - y) < q.hh + h;
  function crash(who, q) {
    q.gone = true;
    q.fly = 0.01;
    ctx.fx.spray(who.x, q.y, 14, { color: ['#FFCF33', '#fff', '#FF9F4A'], speed: 300, r: 6 });
    if (brave > 0) { ctx.audio.boom(); floats.add('撞飛！', who.x, q.y - 40, '#FFCF33', 38); return; }
    lives--;
    me.safe = boss.safe = 1.7;
    if (who === boss) hurt++;
    ctx.audio.hurt();
    ctx.audio.boom();
    const bad = who === boss ? { cone: '部長撞到三角錐', hole: '部長掉進洞裡', cow: '部長親到牛了', car: '部長撞上貨車' } : { cone: '撞到三角錐', hole: '輪子卡進洞裡', cow: '哞！撞到牛了', car: '撞上貨車' };
    floats.add(bad[q.kind], 480, 460, '#FF9A8A', 42);
    who.v *= -0.5;
    if (!lives) { over = true; ctx.fail(free ? '椅子輪子掉光了。' : `衝了 ${meters()} 公尺，離公司還有 ${goal - meters()} 公尺。`); }
  }
  function steer(q, b, to, dt) {
    const want = clamp((to - q.x) * 9, -540, 540);
    q.v += clamp(want - q.v, -3600 * dt, 3600 * dt);
    q.x = clamp(q.x + q.v * dt, X0, X1);
    b.v += ((q.x - b.x) * 27 - b.v * 2.7) * dt;
    b.x += b.v * dt;
    if (b.x < X0 || b.x > X1) { b.x = clamp(b.x, X0, X1); b.v *= -0.45; return true; }
    return false;
  }
  return {
    timed: true,
    keys: ['ArrowLeft', 'ArrowRight'],
    down(p) { aim = p.x; },
    move(p) { aim = p.x; },
    bot() {
      if (over || think-- > 0) return null;
      think = 4;
      let best = [Infinity, 480];
      for (let to = X0; to <= X1; to += 31) {
        const [a, b] = [{ ...me }, { ...boss }];
        let bad = Math.abs(to - me.x) * 0.02 + Math.abs(to - 480) * 0.012;
        for (let t = 0.04; t < 1.5; t += 0.04) {
          steer(a, b, to, 0.04);
          for (const q of things) {
            if (q.gone) continue;
            const at = { ...q, x: q.x + q.vx * t, y: q.y - (speed() + q.fast) * t };
            if (hits(at, a.x, ME, 40, 34)) bad += 300 - t * 100;
            if (hits(at, b.x, BOSS, 48, 38)) bad += 260 - t * 90;
          }
        }
        if (bad < best[0]) best = [bad, to];
      }
      return { move: [best[1], 500] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const q of things) if (q.fly) q.fly += dt;
      if (over) return;
      for (const q of [me, boss]) q.safe = Math.max(0, q.safe - dt);
      brave = Math.max(0, brave - dt);
      if (ctx.keys.has('ArrowLeft')) aim = me.x - 90; else if (ctx.keys.has('ArrowRight')) aim = me.x + 90;
      if (steer(me, boss, aim, dt) && Math.abs(boss.v) > 60) { ctx.audio.chip(); ctx.fx.spray(boss.x, BOSS + 20, 5, { color: '#FFCF33', speed: 200 }); }
      const v = speed() * (brave ? 1.25 : 1);
      run += v * dt;
      ctx.audio.loop('mower', 0.12 + v / 3000);
      spawn -= v * dt;
      if (spawn <= 0) { row(); spawn = ramp(Math.min(9, hard()), 400, 262); }
      for (const q of things) {
        q.y -= (v + q.fast) * dt;
        q.x += q.vx * dt;
        if (q.gone) continue;
        if (q.vx && (q.x < X0 || q.x > X1)) { q.vx *= -1; q.flip *= -1; }
        if (!me.safe && hits(q, me.x, ME, 30, 28)) crash(me, q);
        else if (!boss.safe && hits(q, boss.x, BOSS, 37, 32)) crash(boss, q);
        if (over) return;
      }
      things = things.filter((q) => q.y > -140 && !(q.fly > 0.9));
      goods = goods.filter((q) => {
        q.y -= v * dt;
        const got = (Math.abs(q.x - me.x) < 62 && Math.abs(q.y - ME) < 56) || (Math.abs(q.x - boss.x) < 66 && Math.abs(q.y - BOSS) < 56);
        if (!got) return q.y > -60;
        ctx.fx.sparkle(q.x, q.y, 4, 26);
        if (q.kind === 'coffee') { brave = 4; ctx.audio.step(); floats.add('部長醒了！無敵衝刺', 480, 460, '#FFCF33', 40); } else {
          ctx.audio.coin(papers * 2);
          if (++papers === 5) { papers = 0; if (lives < LIVES) { lives++; floats.add('文件收齊，補一顆心', 480, 460, '#FFCF33', 36); } else floats.add('文件收齊了！', 480, 460, '#FFCF33', 36); }
        }
        return false;
      });
      if (free) ctx.score(meters());
      else ctx.setProgress(meters() / goal);
      if (meters() >= goal) { over = true; if (!hurt) ctx.event('bodyguard'); ctx.finish(hurt ? '九點整，準時開會。部長說下次搭電梯。' : '部長毫髮無傷，還說很好玩。'); }
    },
    draw(g) {
      const off = run % H;
      const road = ctx.img('chair/road.svg');
      g.drawImage(road, 0, -off, W, H + 1);
      g.drawImage(road, 0, H - off, W, H + 1);
      for (const q of goods) pic(g, ctx.img(`chair/${q.kind}.svg`), q.x, q.y + Math.sin(clock * 6 + q.x) * 4, q.kind === 'paper' ? 62 : 58, { a: Math.sin(clock * 4 + q.x) * 0.2 });
      for (const q of [...things].sort((a, b) => a.y - b.y)) {
        const w = THINGS[q.kind][2];
        if (q.kind !== 'hole' && !q.fly) shadow(g, q.x, q.y + q.hh, q.hw * 1.1, 10);
        pic(g, ctx.img(`chair/${q.kind}.svg`), q.x + (q.fly || 0) * 300, q.y - (q.fly || 0) * 460, w, { flip: q.flip, a: (q.fly || 0) * 9 });
      }
      // 綁在中間的繩子
      g.lineCap = 'round';
      for (const [c, w] of [[INK, 11], ['#E0B070', 6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(boss.x, BOSS + 34); g.quadraticCurveTo((boss.x + me.x) / 2 + boss.v * 0.05, (ME + BOSS) / 2 + 10, me.x, ME - 28); g.stroke(); }
      const ride = (q, name, y, w) => {
        shadow(g, q.x, y + w * 0.46, w * 0.42, 14);
        if (brave > 0) { g.fillStyle = `rgba(255,207,51,${0.3 + Math.sin(clock * 20) * 0.12})`; g.beginPath(); g.arc(q.x, y, w * 0.68, 0, 7); g.fill(); }
        if (!blink(q.safe, clock) || over) pic(g, ctx.img(`chair/${name}.svg`), q.x, y + Math.sin(clock * 31 + w) * 1.6, w, { a: clamp(-q.v / 1500, -0.35, 0.35) });
      };
      ride(boss, 'boss', BOSS, 132);
      ride(me, 'me', ME, 112);
      if (Math.abs(boss.v) > 330) text(g, '哇啊啊！', clamp(boss.x + (boss.x > 480 ? -130 : 130), 120, 840), BOSS - 30, { size: 30 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 736, 14, 206, 48, free ? `${meters()} 公尺` : `${meters()} / ${goal}`, { size: 26, fill: '#FFCF33' });
      plate(g, 790, 72, 152, 42, `文件 ${papers} / 5`, { size: 23 });
      if (brave > 0) bar(g, 380, 24, 200, 24, brave / 4, '#FFCF33');
      floats.draw(g);
    },
  };
}
