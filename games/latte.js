import { Button, INK, pic } from '../js/core/kit.js';
import { bar, Floats, plate, text } from '../js/core/hud.js';
import { clamp, makeCanvas, ramp, TAU, W, H } from '../js/core/util.js';

// 拉花用大理石紋的算法：新倒的奶泡會把原本的圖案往外推，雕花針會把經過的地方一起帶走。
const [CX, CY, R] = [604, 366, 250];
const TONE = ['#FFF6E2', '#5A2E1C'];
const FINE = 0.09; // 雕花針帶動的寬度
const drop = (x, y, r, c = 0) => ({ d: [x, y, r], c });
const pull = (x0, y0, x1, y1) => ({ p: [x0, y0, x1, y1] });
const fan = (n, from, to, a0 = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * TAU; return pull(Math.cos(a) * from, Math.sin(a) * from, Math.cos(a) * to, Math.sin(a) * to); });
const RECIPES = [
  [drop(0, -0.08, 0.5), pull(0, -0.72, 0, 0.72)],
  [drop(0, -0.2, 0.36), drop(0, 0.22, 0.3), drop(0, 0.55, 0.2), pull(0, -0.8, 0, 0.88)],
  [drop(-0.36, -0.42, 0.17), drop(0.36, -0.42, 0.17), drop(0, 0.12, 0.46), drop(-0.17, 0.02, 0.06, 1), drop(0.17, 0.02, 0.06, 1), drop(0, 0.24, 0.09, 1)],
  [drop(0, 0, 0.48), ...fan(5, 0.8, 0.2), drop(0, 0, 0.15, 1)],
  [drop(0, 0.12, 0.48), pull(-0.27, -0.12, -0.46, -0.62), pull(0.27, -0.12, 0.46, -0.62), drop(-0.19, 0.06, 0.065, 1), drop(0.19, 0.06, 0.065, 1), drop(0, 0.24, 0.05, 1), pull(-0.3, 0.26, -0.68, 0.2), pull(0.3, 0.26, 0.68, 0.2)],
  [drop(0, 0, 0.42), drop(0, 0, 0.34, 1), drop(0, 0, 0.32), drop(0, 0, 0.26, 1), drop(0, 0, 0.2), ...fan(4, 0.86, 0.3)],
  [drop(0, 0, 0.42), drop(0, 0, 0.34, 1), drop(0, 0, 0.32), drop(0, 0, 0.24, 1), ...fan(8, 0.1, 0.84)],
  [drop(0, -0.36, 0.26), drop(0, -0.12, 0.2, 1), drop(0, 0, 0.24), drop(0, 0.16, 0.18, 1), drop(0, 0.26, 0.24), drop(0, 0.42, 0.16, 1), drop(0, 0.54, 0.2), pull(0, 0.86, 0, -0.86)],
  [drop(0, 0, 0.5, 1), ...fan(8, 0.3, 0.84), drop(0, 0, 0.34), drop(-0.13, -0.06, 0.05, 1), drop(0.13, -0.06, 0.05, 1), drop(0, 0.08, 0.06, 1)],
  [drop(0, 0, 0.4), ...fan(6, 0.2, 0.8), drop(0, 0, 0.3, 1), ...fan(6, 0.12, 0.62, -Math.PI / 3), drop(0, 0, 0.22), drop(0, 0, 0.1, 1)],
];
export const needs = () => ({ assets: ['bg', 'cup', 'jug', 'pick'].map((q) => `latte/${q}.svg`) });

const copy = (list) => list.map((q) => ({ c: q.c, pts: q.pts.map((v) => [...v]) }));
// 太長的邊補點，圖案才不會變成多邊形
function refine(q) {
  if (q.pts.length > 900) return;
  const out = [];
  q.pts.forEach((a, i) => { const b = q.pts[(i + 1) % q.pts.length]; out.push(a); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.035) out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); });
  q.pts = out;
}
function swell(list, x, y, area) {
  for (const q of list) {
    for (const v of q.pts) { const [dx, dy] = [v[0] - x, v[1] - y]; const k = Math.sqrt(1 + area / Math.max(1e-6, dx * dx + dy * dy)); v[0] = x + dx * k; v[1] = y + dy * k; }
    refine(q);
  }
}
const seed = (x, y, c, e = 0.012) => ({ c, pts: Array.from({ length: 72 }, (_, i) => [x + Math.cos((i / 72) * TAU) * e, y + Math.sin((i / 72) * TAU) * e]) });
function comb(list, x0, y0, x1, y1) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.02));
  const [vx, vy] = [(x1 - x0) / n, (y1 - y0) / n];
  for (let i = 0; i < n; i++) {
    const [x, y] = [x0 + vx * i, y0 + vy * i];
    for (const q of list) for (const v of q.pts) { const d = ((v[0] - x) ** 2 + (v[1] - y) ** 2) / (FINE * FINE); if (d < 9) { const k = Math.exp(-d); v[0] += vx * k; v[1] += vy * k; } }
  }
  list.forEach(refine);
}
function apply(list, op) {
  if (op.d) { const [x, y, r] = op.d; list.push(seed(x, y, op.c)); for (let i = 0; i < 24; i++) swell(list, x, y, (r * r) / 24); } else comb(list, ...op.p);
}
function paint(g, list, s) {
  for (const q of list) {
    g.fillStyle = typeof s === 'function' ? s(q.c) : TONE[q.c];
    g.beginPath();
    q.pts.forEach((v, i) => (i ? g.lineTo(...v) : g.moveTo(...v)));
    g.closePath();
    g.fill();
  }
}

const S = 56;
let pg = null;
function scan(list) {
  pg ||= makeCanvas(S, S).getContext('2d', { willReadFrequently: true });
  pg.setTransform(1, 0, 0, 1, 0, 0);
  pg.fillStyle = '#000'; pg.fillRect(0, 0, S, S);
  pg.setTransform(S / 2, 0, 0, S / 2, S / 2, S / 2);
  paint(pg, list, (c) => (c ? '#0f0' : '#f00'));
  const px = pg.getImageData(0, 0, S, S).data;
  const out = [new Float32Array(S * S), new Float32Array(S * S)];
  for (let k = 0; k < S * S; k++) if (Math.hypot((k % S) - S / 2, Math.floor(k / S) - S / 2) < S / 2) { out[0][k] = px[k * 4] / 255; out[1][k] = px[k * 4 + 1] / 255; }
  // 稍微糊一點再比，差一點點不會扣很多
  return out.map((a) => a.map((_, k) => { let s = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += a[k + y * S + x] || 0; return s / 9; }));
}
function alike(a, b) {
  let [diff, all] = [0, 0.001];
  for (const c of [0, 1]) for (let k = 0; k < S * S; k++) { diff += Math.abs(a[c][k] - b[c][k]); all += Math.max(a[c][k], b[c][k]); }
  return clamp(1 - diff / all);
}

export default function latte(ctx) {
  const lv = ctx.level;
  const recipe = RECIPES[lv];
  const goal = Math.round(ramp(lv, 74, 82));
  const floats = new Floats();
  const stages = [];
  { const list = []; for (const op of recipe) { apply(list, op); stages.push(copy(list)); } }
  const last = scan(stages.at(-1));
  const again = new Button(18, 624, 264, 78, '重倒一杯');
  let art = [];
  let past = [];
  let at = 0;
  let now = null; // 正在倒或正在拉
  let like = 0;
  let clock = 0;
  let peek = 0;
  let cups = 1;
  let judged = false;
  let over = false;
  const local = (p) => [(p.x - CX) / R, (p.y - CY) / R];
  const world = (x, y) => [CX + x * R, CY + y * R];
  const guide = lv < 2;
  function tell() {
    const op = recipe[at];
    if (!op) return;
    ctx.say(op.d ? (op.c ? '倒可可。按住會慢慢變大，跟左邊的小圖一樣大就放開。' : '倒奶泡。按住會慢慢變大，把旁邊的圖案往外推；跟左邊一樣大就放開。') : '換雕花針。照箭頭的方向劃過去，圖案會被帶著走。');
  }
  tell();
  const score = () => { like = alike(scan(art), last); };
  function next() {
    at++;
    ctx.setProgress((at / recipe.length) * 0.95);
    ctx.audio.step();
    if (at < recipe.length) { tell(); return; }
    score();
    judged = true;
    const n = Math.round(like * 100);
    if (n >= goal) { over = true; if (n >= 95) ctx.event('barista'); floats.add(`像 ${n}%`, CX, 330, '#FFCF33', 70); ctx.finish(cups === 1 ? `像 ${n}%，第一杯就成功。` : `像 ${n}%，可以上桌了。`); } else { floats.add(`像 ${n}%`, CX, 330, '#fff', 60); ctx.audio.thud(); ctx.say(`像 ${n}%，要 ${goal}% 才能上桌。按反悔改最後幾步，或是重倒一杯。`); }
  }
  function redo() { art = []; past = []; at = 0; judged = false; cups++; now = null; ctx.setProgress(0); ctx.audio.whoosh(); tell(); }
  return {
    hint() { peek = 2.5; },
    undo() { if (over || now || !past.length) return; art = past.pop(); at--; judged = false; ctx.audio.click(); ctx.setProgress((at / recipe.length) * 0.95); tell(); },
    down(p) {
      if (over) return;
      if (again.hit(p)) { redo(); return; }
      const op = recipe[at];
      const [x, y] = local(p);
      if (!op || Math.hypot(x, y) > 1) return;
      past.push(copy(art));
      if (op.d) { art.push(seed(x, y, op.c)); now = { op, x, y, r: 0, t: 0 }; } else { now = { op, x, y, far: 0 }; ctx.audio.click(); }
    },
    move(p) {
      if (!now || !p.down) return;
      const [x, y] = local(p);
      if (now.op.p) { const d = Math.hypot(x - now.x, y - now.y); if (d < 0.01) return; comb(art, now.x, now.y, x, y); now.far += d; ctx.audio.loop('wipe', 0.2); }
      now.x = x; now.y = y;
    },
    up() {
      if (!now) return;
      const { op, far, t } = now;
      now = null;
      // 不小心碰到的不算
      if (op.p ? far < 0.12 : t < 0.08) { art = past.pop(); return; }
      next();
    },
    bot() {
      if (over) return null;
      if (judged) return { tap: again.mid };
      const op = recipe[at];
      if (op.p) { const [a, b, c, d] = op.p; return { drag: [world(a, b), world(c, d)], n: 24 }; }
      if (!now) return { press: world(op.d[0], op.d[1]) };
      return now.r >= op.d[2] * 0.99 ? { release: world(op.d[0], op.d[1]) } : null;
    },
    update(dt) {
      clock += dt;
      peek = Math.max(0, peek - dt);
      floats.update(dt);
      if (now?.op.d) {
        now.t += dt;
        const grow = Math.max(0.05, now.op.d[2] / 1.5);
        const r = Math.min(0.75, now.r + grow * dt);
        swell(art, now.x, now.y, r * r - now.r * now.r);
        now.r = r;
        ctx.audio.loop('foam', 0.35);
      }
    },
    draw(g) {
      g.drawImage(ctx.img('latte/bg.svg'), 0, 0, W, H);
      g.drawImage(ctx.img('latte/cup.svg'), CX - 300, CY - 300, 700, 600);
      const cup = (list, x, y, s) => {
        g.save();
        g.beginPath(); g.arc(x, y, s, 0, TAU);
        g.fillStyle = '#8A5230'; g.fill();
        g.clip();
        g.translate(x, y); g.scale(s, s);
        paint(g, list);
        g.restore();
      };
      cup(art, CX, CY, R);
      g.save();
      g.beginPath(); g.arc(CX, CY, R, 0, TAU); g.clip();
      g.strokeStyle = 'rgba(60,28,12,.35)'; g.lineWidth = 22; g.beginPath(); g.arc(CX + 3, CY + 4, R + 4, 0, TAU); g.stroke();
      g.restore();
      const op = recipe[at];
      if (op && (guide || peek > 0) && !over) {
        g.save();
        g.setLineDash([12, 10]); g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = '#E8533F';
        if (op.d) { g.beginPath(); g.arc(...world(op.d[0], op.d[1]), op.d[2] * R, 0, TAU); g.stroke(); } else {
          const [a, b] = [world(op.p[0], op.p[1]), world(op.p[2], op.p[3])];
          g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
          g.setLineDash([]);
          const k = Math.atan2(b[1] - a[1], b[0] - a[0]);
          g.beginPath(); g.moveTo(b[0] - Math.cos(k - 0.5) * 28, b[1] - Math.sin(k - 0.5) * 28); g.lineTo(...b); g.lineTo(b[0] - Math.cos(k + 0.5) * 28, b[1] - Math.sin(k + 0.5) * 28); g.stroke();
        }
        g.restore();
      }
      // 左邊：成品和這一步做完的樣子
      const card = (y, name, list, show) => {
        plate(g, 18, y, 264, 298, '', {});
        text(g, name, 150, y + 27, { size: 28, fill: INK, line: null });
        cup(list, 150, y + 168, 118);
        g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(150, y + 168, 118, 0, TAU); g.stroke();
        if (show?.p) {
          const q = show.p.map((v, i) => (i % 2 ? y + 168 : 150) + v * 118);
          const k = Math.atan2(q[3] - q[1], q[2] - q[0]);
          g.strokeStyle = '#E8533F'; g.lineWidth = 6; g.lineCap = 'round';
          g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.moveTo(q[2] - Math.cos(k - 0.6) * 18, q[3] - Math.sin(k - 0.6) * 18); g.lineTo(q[2], q[3]); g.lineTo(q[2] - Math.cos(k + 0.6) * 18, q[3] - Math.sin(k + 0.6) * 18); g.stroke();
        } else if (show?.d) {
          g.strokeStyle = '#E8533F'; g.lineWidth = 5; g.beginPath(); g.arc(150 + show.d[0] * 118, y + 168 + show.d[1] * 118, show.d[2] * 118, 0, TAU); g.stroke();
        }
      };
      card(8, `做成這樣，像 ${goal}%`, stages.at(-1));
      card(314, at < recipe.length ? `第 ${at + 1} 步，共 ${recipe.length} 步` : '完成', stages[Math.min(at, stages.length - 1)], op);
      if (judged && !over) { bar(g, CX - 150, 640, 300, 28, like, '#FFCF33'); text(g, `像 ${Math.round(like * 100)}%，要 ${goal}%`, CX, 692, { size: 30 }); }
      if (!over) again.draw(g, { fill: judged ? '#FFCF33' : '#fff', size: 28 });
      if (now?.op.d) { const [x, y] = world(now.x, now.y); g.fillStyle = TONE[now.op.c]; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.roundRect(x - 8, y - 60, 16, 64, 8); g.stroke(); g.fill(); pic(g, ctx.img('latte/jug.svg'), x + 86, y - 118, 200, { a: Math.sin(clock * 9) * 0.02 }); }
      if (now?.op.p) { const [x, y] = world(now.x, now.y); pic(g, ctx.img('latte/pick.svg'), x, y - 124, 60); }
      floats.draw(g);
    },
  };
}
