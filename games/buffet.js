import { Button, INK, pic, tile } from '../js/core/kit.js';
import { Floats, hearts, plate, shade, text } from '../js/core/hud.js';
import { ramp, rampInt, W, H } from '../js/core/util.js';

const LIVES = 3;
// per：一百公克多少錢；gram：夾一下大約幾公克
const FOOD = [
  { name: '高麗菜', per: 18, gram: 28 }, { name: '番茄炒蛋', per: 22, gram: 36 }, { name: '滷豆腐', per: 20, gram: 46 },
  { name: '控肉', per: 46, gram: 40 }, { name: '炸雞塊', per: 40, gram: 38 }, { name: '四季豆', per: 20, gram: 26 },
  { name: '紅燒茄子', per: 24, gram: 31 }, { name: '糖醋魚片', per: 42, gram: 31 }, { name: '玉米粒', per: 18, gram: 22 }, { name: '滷蛋', per: 22, gram: 54 },
];
const [PX, PY] = [400, 566];
export const needs = () => ({ assets: ['bg', 'plate', 'aunt', ...FOOD.flatMap((_, i) => [`d-${i + 1}`, `p-${i + 1}`])].map((q) => `buffet/${q}.svg`) });

export default function buffet(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const plates = rampInt(lv, 3, 6);
  const slack = ramp(lv, 0.22, 0.085);
  const shown = [0, 8, ...r.shuffle([1, 2, 3, 4, 5, 6, 7, 9]).slice(0, rampInt(lv, 3, 8))].sort((a, b) => a - b);
  const cols = 5;
  const spots = shown.map((k, i) => ({ k, x: 104 + (i % cols) * 188, y: 158 + Math.floor(i / cols) * 142 }));
  // 每家店的夾子大小不一樣，要看明細學
  const scale = r.range(0.85, 1.2);
  const floats = new Floats();
  const pay = new Button(690, 610, 240, 82, '結帳');
  const heft = new Button(690, 520, 114, 74, '掂一掂');
  const back = new Button(816, 520, 114, 74, '夾回去');
  let lives = LIVES;
  let ok = 0;
  let order = null;
  let got = [];
  let bill = null;
  let hold = null;
  let over = false;
  let clock = 0;
  let talk = '';
  const cost = (q) => (q.gram * FOOD[q.k].per) / 100;
  const total = () => got.reduce((s, q) => s + cost(q), 0);
  const kinds = () => new Set(got.map((q) => q.k)).size;

  function serve() {
    const money = 5 * Math.round(r.range(ramp(lv, 14, 20), ramp(lv, 20, 36)));
    const must = lv >= 2 ? r.shuffle(shown).slice(0, lv >= 6 ? 2 : 1) : [];
    order = { money, low: Math.ceil(money * (1 - slack)), kinds: Math.min(shown.length, rampInt(lv, 3, 5)), must, weighed: false, backs: 2 };
    got = [];
    bill = null;
    talk = '';
    ctx.say(`這盤要夾到 ${order.low} 到 ${money} 元，至少 ${order.kinds} 樣菜${must.length ? `，一定要有${must.map((k) => FOOD[k].name).join('和')}` : ''}。`);
  }
  serve();
  function scoop(k) {
    if (got.length >= 34) { talk = '盤子滿了啦'; return; }
    const i = got.length;
    const slot = [...new Set([...got.map((q) => q.k), k])].indexOf(k);
    const same = got.filter((q) => q.k === k).length;
    const a = (slot / 6) * Math.PI * 2 + 0.5;
    got.push({ k, gram: Math.round(FOOD[k].gram * scale * r.range(0.86, 1.14)), x: PX + Math.cos(a) * 88 + r.range(-24, 24), y: PY - 6 + Math.sin(a) * 30 - Math.min(same, 7) * 8, a: r.range(-0.4, 0.4), t: 0, i });
    talk = '';
    ctx.audio.pop();
  }
  function check() {
    const sum = Math.round(total());
    const lack = order.must.filter((k) => !got.some((q) => q.k === k));
    const why = sum > order.money ? `超過 ${sum - order.money} 元` : lack.length ? `少了${FOOD[lack[0]].name}` : kinds() < order.kinds ? `只有 ${kinds()} 樣菜` : sum < order.low ? `還少 ${order.low - sum} 元` : '';
    const rows = [...new Set(got.map((q) => q.k))].map((k) => { const l = got.filter((q) => q.k === k); return { name: FOOD[k].name, n: l.length, gram: l.reduce((s, q) => s + q.gram, 0), cost: l.reduce((s, q) => s + cost(q), 0) }; });
    bill = { sum, why, rows, t: 0 };
    if (!why) {
      ok++;
      ctx.audio.step();
      ctx.setProgress(ok / plates);
      if (sum === order.money) { ctx.event('exactly'); ctx.fx.sparkle(480, 300, 12, 200); }
    } else { lives--; ctx.audio.hurt(); }
  }
  function next() {
    if (bill.t < 0.4) return;
    if (ok >= plates) { over = true; bill = null; ctx.finish('每盤都抓得剛剛好，阿姨想請你來上班。'); } else if (!lives) { over = true; ctx.fail(`${bill.why}。結帳明細有寫每樣夾了幾公克，記起來下次用。`); } else serve();
  }
  const dish = (p) => spots.find((s) => Math.abs(p.x - s.x) < 88 && Math.abs(p.y - s.y) < 66);
  return {
    down(p) {
      if (over) return;
      if (bill) { next(); return; }
      const s = dish(p);
      if (s) { hold = { s, t: 0.42 }; scoop(s.k); return; }
      if (pay.hit(p) && got.length) check();
      else if (heft.hit(p) && got.length && !order.weighed) {
        order.weighed = true;
        const n = Math.max(5, Math.round((total() * r.range(0.93, 1.07)) / 5) * 5);
        talk = `大概 ${n} 元吧`;
        ctx.audio.click();
      } else if (back.hit(p) && got.length && order.backs) { order.backs--; got.pop(); ctx.audio.pluck(); }
    },
    up() { hold = null; },
    bot() {
      if (over) return null;
      if (bill) return bill.t > 0.5 ? { tap: [480, 360] } : null;
      const sum = total();
      const go = (k) => { const s = spots.find((q) => q.k === k); return { tap: [s.x, s.y] }; };
      const each = (k) => (FOOD[k].gram * scale * FOOD[k].per) / 100;
      const lack = order.must.find((k) => !got.some((q) => q.k === k));
      if (lack !== undefined) return go(lack);
      const cheap = [...shown].sort((a, b) => each(a) - each(b));
      if (kinds() < order.kinds) return go(cheap.find((k) => !got.some((q) => q.k === k)));
      if (Math.round(sum) > order.money && order.backs) return { tap: back.mid };
      if (sum >= order.low + 0.5 || got.length >= 34) return { tap: pay.mid };
      const fit = cheap.filter((k) => sum + each(k) * 1.12 <= order.money).at(-1);
      return go(fit ?? cheap[0]);
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (bill) bill.t += dt;
      for (const q of got) q.t = Math.min(1, q.t + dt * 5);
      if (hold && !bill && !over) { hold.t -= dt; if (hold.t <= 0) { hold.t = 0.2; scoop(hold.s.k); } }
    },
    draw(g) {
      g.drawImage(ctx.img('buffet/bg.svg'), 0, 0, W, H);
      for (const s of spots) {
        const f = FOOD[s.k];
        const must = order.must.includes(s.k);
        pic(g, ctx.img(`buffet/d-${s.k + 1}.svg`), s.x, s.y + (hold?.s === s ? 3 : 0), 172);
        plate(g, s.x - 86, s.y + 40, 172, 34, `${f.name} ${f.per}元`, { size: 20, fill: must ? '#FFCF33' : '#fff' });
      }
      pic(g, ctx.img('buffet/aunt.svg'), 96, 560, 170);
      pic(g, ctx.img('buffet/plate.svg'), PX, PY + 6, 420);
      for (const q of [...got].sort((a, b) => a.y - b.y || a.i - b.i)) pic(g, ctx.img(`buffet/p-${q.k + 1}.svg`), q.x, q.y - (1 - q.t) * 60, 84, { a: q.a });
      if (talk) { tile(g, 20, 420, 210, 52, '#fff', { r: 18, shine: false }); text(g, talk, 125, 447, { size: 25, fill: INK, line: null }); }
      text(g, `夾了 ${got.length} 下，${kinds()} 樣`, PX, 690, { size: 26 });
      heft.draw(g, { off: order.weighed || !got.length, size: 27 });
      back.draw(g, { off: !order.backs || !got.length, size: 27 });
      pay.draw(g, { on: true, off: !got.length, size: 42 });
      text(g, '價錢是每 100 公克', 810, 500, { size: 21 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 150, 10, 660, 50, `第 ${Math.min(plates, ok + 1)} / ${plates} 盤　夾到 ${order.low}～${order.money} 元，至少 ${order.kinds} 樣`, { size: 26, fill: '#FFF3D1' });
      if (bill) receipt(g);
      floats.draw(g);
    },
  };
  function receipt(g) {
    shade(g);
    const h = 232 + bill.rows.length * 36;
    const y = Math.max(20, 360 - h / 2);
    tile(g, 260, y, 440, h, '#fff', { r: 14, line: 6, shine: false });
    text(g, bill.why || (bill.sum === order.money ? '一塊錢都不差！' : '剛剛好！'), 480, y + 44, { size: 38, fill: bill.why ? '#E8533F' : '#1F7A55', line: null });
    bill.rows.forEach((q, i) => {
      const at = y + 92 + i * 36;
      text(g, `${q.name} ×${q.n}`, 290, at, { size: 24, fill: INK, line: null, align: 'left' });
      text(g, `${q.gram} 公克`, 560, at, { size: 24, fill: INK, line: null, align: 'right' });
      text(g, `${q.cost.toFixed(0)} 元`, 672, at, { size: 24, fill: INK, line: null, align: 'right' });
    });
    const at = y + h - 116;
    g.fillStyle = INK;
    g.fillRect(286, at, 388, 4);
    text(g, `一共 ${bill.sum} 元`, 480, at + 38, { size: 38, fill: INK, line: null });
    text(g, `目標 ${order.low}～${order.money} 元　點一下繼續`, 480, at + 84, { size: 23, fill: 'rgba(18,52,59,.65)', line: null });
  }
}
