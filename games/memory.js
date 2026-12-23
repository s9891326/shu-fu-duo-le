import { backdrop, Grid, pic, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';

// [欄, 列, 可以翻錯幾次（0 是不限）]
const LEVELS = [[5, 4, 24], [6, 4, 28], [6, 4, 20], [6, 5, 32], [6, 5, 26], [6, 5, 20], [8, 5, 44], [8, 5, 38], [8, 5, 32], [8, 5, 26]];
const FACES = [...Array.from({ length: 10 }, (_, i) => `merge/m-${i + 1}.svg`), ...Array.from({ length: 10 }, (_, i) => `claw/doll-${i + 1}.svg`)];
export const needs = () => ({ assets: FACES });

export default function memory(ctx) {
  const r = ctx.rand;
  const [cols, rows, slips] = LEVELS[ctx.level];
  const grid = new Grid(cols, rows, [30, 80, 900, 620], 170);
  const faces = r.shuffle(FACES).slice(0, (cols * rows) / 2);
  const cards = r.shuffle([...faces, ...faces]).map((face, i) => ({ i, face, up: 0, open: false, got: false, seen: false }));
  let pick = [];
  let wait = 0;
  let miss = 0;
  let row = 0;
  let over = false;
  ctx.say(slips ? `翻出一樣的兩張。最多只能翻錯 ${slips} 次。` : '翻出一樣的兩張就配成一對，慢慢記。');
  function flip(c) {
    if (over || wait > 0 || !c || c.open) return;
    c.open = true;
    pick.push(c);
    ctx.audio.chip();
    if (pick.length < 2) return;
    const [a, b] = pick;
    if (a.face === b.face) {
      a.got = b.got = true;
      pick = [];
      row++;
      ctx.audio.coin(row * 2);
      for (const q of [a, b]) ctx.fx.sparkle(...grid.mid(q.i % cols, Math.floor(q.i / cols)), 4, 40);
      if (row >= 5) ctx.event('photo');
      const got = cards.filter((q) => q.got).length;
      ctx.setProgress(got / cards.length);
      if (got === cards.length) { over = true; ctx.finish(`全部配對好了，翻錯 ${miss} 次。`); }
    } else {
      if (a.seen || b.seen) { miss++; row = 0; } // 第一次看到不算錯
      a.seen = b.seen = true;
      wait = 0.75;
      if (slips && miss >= slips) { over = true; ctx.fail(`翻錯 ${miss} 次了，還剩 ${cards.filter((q) => !q.got).length / 2} 對。`); }
    }
  }
  return {
    css: 'pointer',
    down(p) { const q = grid.at(p); if (q) flip(cards[grid.i(...q)]); },
    bot() {
      if (wait > 0) return null;
      const a = pick[0] || cards.find((c) => !c.got);
      const c = pick[0] ? cards.find((q) => q !== a && q.face === a.face) : a;
      return c && { tap: grid.mid(c.i % cols, Math.floor(c.i / cols)) };
    },
    update(dt) {
      for (const c of cards) c.up += ((c.open ? 1 : 0) - c.up) * Math.min(1, dt * 14);
      if (wait > 0) { wait -= dt; if (wait <= 0) { for (const c of pick) c.open = false; pick = []; } }
    },
    draw(g) {
      backdrop(g, '#F2A9BE');
      plate(g, 380, 16, 200, 48, `${cards.filter((c) => c.got).length / 2} / ${cards.length / 2} 對`);
      if (slips) plate(g, 720, 16, 210, 48, `還能錯 ${slips - miss} 次`, { size: 23 });
      for (const c of cards) {
        const [x, y] = grid.mid(c.i % cols, Math.floor(c.i / cols));
        const s = grid.s - 12;
        const k = Math.max(0.04, Math.abs(c.up * 2 - 1));
        g.save();
        g.translate(x, y);
        g.scale(k, 1);
        if (c.got) g.globalAlpha = 0.55;
        tile(g, -s / 2, -s / 2, s, s, c.up > 0.5 ? '#FFF3D1' : '#5CC3E8', { r: 14, shine: c.up <= 0.5 });
        if (c.up > 0.5) { const img = ctx.img(c.face); const z = s * 0.78; pic(g, img, 0, 0, img.w > img.h ? z : (z * img.w) / img.h); } else text(g, '？', 0, 4, { size: s * 0.5 });
        g.restore();
      }
    },
  };
}
