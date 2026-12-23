// 「一步一步洗乾淨」類遊戲的共用流程。
// step: { label, tool, layer, mode, r, power, loop, say, also: [{ layer, mode, power }], fx(x, y, amount) }
import { clamp } from './util.js';

const ENOUGH = 0.95;
const SETTLE = 0.5;

export function createCleaner(ctx, { layers, steps, drawBase, drawTop, onStep }) {
  let i = 0;
  let settling = 0;
  let hint = 0;
  let over = false;

  ctx.setSteps(steps.map((s) => ({ label: s.label, icon: s.tool })));
  const enter = () => {
    ctx.setStep(i);
    ctx.say(steps[i].say);
    ctx.setProgress(0);
    onStep?.(i);
  };
  enter();

  function advance() {
    const s = steps[i];
    for (const t of [s, ...(s.also || [])]) t.layer.set(t.mode === 'add');
    i++;
    if (i < steps.length) {
      ctx.audio.step();
      enter();
    } else {
      over = true;
      ctx.finish();
    }
  }

  return {
    get cursor() { return over ? null : steps[i].tool; },
    hint() { hint = 1.8; },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      if (over) return;
      const s = steps[i];
      if (settling > 0) {
        settling -= dt;
        for (const t of [s, ...(s.also || [])]) t.layer.settle(clamp(dt * 9), t.mode);
        if (settling <= 0) advance();
        return;
      }
      if (!p.down) return;
      const f = dt * 60;
      const pow = (x) => 1 - (1 - x) ** f;
      const r = ctx.brush(s.r);
      let amount = 0;
      for (const [x0, y0, x1, y1] of p.segs) {
        amount += s.layer.stroke(x0, y0, x1, y1, r, pow(s.power), s.mode);
        for (const t of s.also || []) t.layer.stroke(x0, y0, x1, y1, r, pow(t.power), t.mode);
      }
      const always = s.loop === 'hose' || s.loop === 'pressure' || s.loop === 'foam';
      ctx.audio.loop(s.loop, always ? 0.55 + clamp(amount / 12) * 0.45 : clamp(p.speed / 900) * (amount > 0.05 ? 1 : 0.35));
      s.fx?.(p.x, p.y, amount);
      const done = s.layer.progress(s.mode);
      ctx.setProgress(done / ENOUGH);
      if (done >= ENOUGH) {
        settling = SETTLE;
        ctx.setProgress(1);
      }
    },
    draw(g) {
      drawBase(g);
      for (const l of layers) l.draw(g);
      drawTop?.(g);
      if (hint > 0 && !over) steps[i].layer.drawHint(g, steps[i].mode, Math.abs(Math.sin(hint * 5)));
    },
  };
}
