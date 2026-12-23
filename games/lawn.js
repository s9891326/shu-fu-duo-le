import { Layer } from '../js/core/layer.js';
import { Scene } from '../js/core/scene.js';
import { grass, weeds } from '../js/core/textures.js';
import { clamp, makeCanvas, ramp, rampInt, union, W, H } from '../js/core/util.js';

const ENOUGH = 0.95;
// 第 4 關起有雜草叢要多割幾次；割草機愈來愈窄，院子愈來愈複雜
const ART = [1, 2, 3, 4, 5, 6, 1, 3, 4, 6];
const FROM_WEEDS = 3;

export const needs = (lv) => ({
  assets: [`lawn/bg-${ART[lv]}.svg`, `lawn/area-${ART[lv]}.svg`, 'lawn/mower.svg'],
});

export default function lawn(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const R = ramp(lv, 56, 26);
  const area = ctx.img(`lawn/area-${ART[lv]}.svg`);
  const tall = new Layer({ mask: area, paint: (g) => grass(g, r) });
  const wild = lv >= FROM_WEEDS ? new Layer({
    mask: area,
    paint: (g) => weeds(g, r, Array.from({ length: rampInt(lv, 4, 44) }, () => [r.range(90, 870), r.range(80, 650), r.range(40, ramp(lv, 60, 85))])),
  }) : null;
  const layers = wild ? [tall, wild] : [tall];
  const progress = () => {
    const sum = layers.reduce((s, l) => s + l.total, 0);
    return layers.reduce((s, l) => s + l.progress() * l.total, 0) / sum;
  };
  const ready = () => layers.every((l) => l.progress() >= ENOUGH);
  // 草痕：往右、往下推是亮的，反方向是深的
  const cut = makeCanvas(W, H);
  const cg = cut.getContext('2d');
  cg.lineCap = 'butt';
  const shown = makeCanvas(W, H);
  const sg = shown.getContext('2d');
  const stripes = {
    box: null,
    // 只把剛推過的那一段裁進草地範圍
    flush() {
      const { box } = this;
      if (!box) return null;
      const [x0, y0, x1, y1] = box.map((v, i) => (i < 2 ? Math.floor(v) : Math.ceil(v)));
      sg.save();
      sg.beginPath();
      sg.rect(x0, y0, x1 - x0, y1 - y0);
      sg.clip();
      sg.clearRect(x0, y0, x1 - x0, y1 - y0);
      sg.drawImage(cut, 0, 0);
      sg.globalCompositeOperation = 'destination-in';
      sg.drawImage(area, 0, 0, W, H);
      sg.restore();
      this.box = null;
      return [x0, y0, x1, y1];
    },
    draw(g) { g.drawImage(shown, 0, 0); },
  };
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img(`lawn/bg-${ART[lv]}.svg`), 0, 0, W, H), [stripes, ...layers]);

  const mower = { x: 480, y: 360, a: 0 };
  let trail = null;
  let settle = 0;
  let over = false;
  let hint = 0;
  ctx.say(wild ? '深色的雜草叢比較韌，要多推幾次才割得乾淨。' : '按住拖著割草機走，走直線會留下漂亮的條紋。');

  function stripe(x0, y0, x1, y1) {
    const light = Math.abs(x1 - x0) > Math.abs(y1 - y0) ? x1 > x0 : y1 > y0;
    const b = ctx.brush(R);
    cg.strokeStyle = light ? '#97DB6B' : '#6CBB49';
    cg.lineWidth = b * 1.75;
    cg.beginPath();
    cg.moveTo(x0, y0);
    cg.lineTo(x1, y1);
    cg.stroke();
    cg.fillStyle = cg.strokeStyle;
    cg.beginPath();
    cg.arc(x1, y1, b * 0.87, 0, 7);
    cg.fill();
    stripes.box = union(stripes.box, [Math.min(x0, x1) - b, Math.min(y0, y1) - b, Math.max(x0, x1) + b, Math.max(y0, y1) + b]);
  }

  return {
    css: 'none',
    hint() { hint = 1.8; },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      if (settle > 0) {
        settle -= dt;
        for (const l of layers) l.settle(clamp(dt * 9), 'erase');
        if (settle <= 0) {
          for (const l of layers) l.set(false);
          over = true;
          ctx.finish();
        }
        return;
      }
      if (over) return;
      if (!p.down) {
        trail = null;
        if (p.inside && !p.touch) {
          mower.x += (p.x - mower.x) * Math.min(1, dt * 14);
          mower.y += (p.y - mower.y) * Math.min(1, dt * 14);
        }
        return;
      }
      if (!trail) {
        trail = [p.x, p.y];
        mower.x = p.x;
        mower.y = p.y;
      }
      // 機器稍微落後手指，路線會自然變平順
      const ease = Math.min(1, dt * 16);
      mower.x += (p.x - mower.x) * ease;
      mower.y += (p.y - mower.y) * ease;
      const [x0, y0] = trail;
      const d = Math.hypot(mower.x - x0, mower.y - y0);
      ctx.audio.loop('mower', 0.5 + clamp(p.speed / 900) * 0.5);
      if (d < 3) return;
      const want = Math.atan2(mower.y - y0, mower.x - x0);
      mower.a += Math.atan2(Math.sin(want - mower.a), Math.cos(want - mower.a)) * Math.min(1, dt * 14);
      const n = tall.stroke(x0, y0, mower.x, mower.y, ctx.brush(R), 0.85)
        + (wild ? wild.stroke(x0, y0, mower.x, mower.y, ctx.brush(R), ramp(lv, 0.6, 0.16)) : 0);
      stripe(x0, y0, mower.x, mower.y);
      if (n > 1) {
        ctx.fx.spray(mower.x, mower.y, 3, { kind: 'chip', color: ['#4C9C39', '#62B247', '#97DB6B'], speed: 260, g: 0, r: 6, life: 0.5 });
      }
      trail = [mower.x, mower.y];
      const ok = ready();
      ctx.setProgress(ok ? 1 : Math.min(0.99, progress() / ENOUGH));
      if (ok) settle = 0.5;
    },
    draw(g) {
      scene.draw(g);
      if (hint > 0 && !over) for (const l of layers) l.drawHint(g, 'erase', Math.abs(Math.sin(hint * 5)));
      g.save();
      g.translate(mower.x, mower.y);
      g.rotate(mower.a);
      // 朝左開的時候翻面，陰影才不會跑到上面
      if (Math.cos(mower.a) < 0) g.scale(1, -1);
      const m = 140 * (R / 46);
      g.drawImage(ctx.img('lawn/mower.svg'), -m / 2, -m / 2, m, m);
      g.restore();
    },
  };
}
