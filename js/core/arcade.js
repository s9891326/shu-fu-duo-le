// 即時遊戲共用的零件：虛擬搖桿、一格一格走的角色、受傷閃爍、測試用的閃避判斷。
import { ARROWS } from './kit.js';
import { clamp } from './util.js';

export const KEYS = Object.keys(ARROWS);

// 手指按住往哪邊拖就是哪個方向；沒拖動就放開算點一下
export class Stick {
  constructor() { this.from = null; this.dir = null; this.moved = false; }
  down(p) { this.from = [p.x, p.y]; this.dir = null; this.moved = false; }
  move(p) {
    if (!p.down || !this.from) return;
    const [dx, dy] = [p.x - this.from[0], p.y - this.from[1]];
    const d = Math.hypot(dx, dy);
    if (d < 22) return;
    this.moved = true;
    this.dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    if (d > 60) this.from = [p.x - (dx / d) * 60, p.y - (dy / d) * 60];
  }
  up() { const tap = this.from && !this.moved; this.from = null; this.dir = null; return Boolean(tap); }
}
// 目前要走的方向：最後按住的方向鍵優先，再來是搖桿
export const aimed = (keys, stick) => { const k = [...keys].filter((c) => ARROWS[c]).at(-1); return k ? ARROWS[k] : stick?.dir || null; };

// 在格子上走的角色：c、r 是所在格，t 是往 dir 走了多少（0～1）
export class Walker {
  constructor(c, r) { Object.assign(this, { c, r, dir: null, t: 0 }); }
  get at() { return this.dir ? [this.c + this.dir[0] * this.t, this.r + this.dir[1] * this.t] : [this.c, this.r]; }
  // 正要踩到的那一格
  get next() { return this.dir && this.t ? [this.c + this.dir[0], this.r + this.dir[1]] : [this.c, this.r]; }
  // 走到一半也可以回頭
  back(d) { if (d && this.dir && this.t && d[0] === -this.dir[0] && d[1] === -this.dir[1]) { [this.c, this.r] = this.next; this.dir = d; this.t = 1 - this.t; } }
  step(dist, open, choose, arrive) {
    for (let k = 0; k < 4 && dist > 0; k++) {
      if (!this.t) { this.dir = choose(this); if (!this.dir || !open(this.c + this.dir[0], this.r + this.dir[1])) { if (this.dir) this.dir = null; return; } }
      this.t += dist;
      if (this.t < 1) return;
      dist = this.t - 1;
      [this.c, this.r] = [this.c + this.dir[0], this.r + this.dir[1]];
      this.t = 0;
      arrive?.(this);
    }
  }
}

// 從一格往外算每一格的距離
export function spread(from, open) {
  const out = new Map(from.map((q) => [q.join(), 0]));
  const todo = [...from];
  for (const q of todo) for (const d of Object.values(ARROWS)) {
    const n = [q[0] + d[0], q[1] + d[1]];
    if (!out.has(n.join()) && open(...n)) { out.set(n.join(), out.get(q.join()) + 1); todo.push(n); }
  }
  return out;
}

export const blink = (t, clock) => t > 0 && Math.floor(clock * 12) % 2 === 0;

// 從候選位置裡挑最不會被打到的（給自動玩家用）：threats 是 { x, y, vx, vy, r }
export function safest(me, spots, threats, { speed, r, span = 0.9, room = 34, prefer = () => 0 }) {
  let best = [-Infinity, me];
  for (const q of spots) {
    const d = Math.hypot(q.x - me.x, q.y - me.y) || 1;
    let gap = room;
    for (let t = 0; t <= span; t += 0.06) {
      const k = Math.min(1, (speed * t) / d);
      const [x, y] = [me.x + (q.x - me.x) * k, me.y + (q.y - me.y) * k];
      for (const o of threats) gap = Math.min(gap, Math.hypot(o.x + (o.vx || 0) * t - x, o.y + (o.vy || 0) * t - y) - o.r - r);
    }
    const v = clamp(gap, -60, room) * 10 + prefer(q);
    if (v > best[0]) best = [v, q];
  }
  return best[1];
}
// 角度往目標轉
export const turn = (a, to, k) => { const d = Math.atan2(Math.sin(to - a), Math.cos(to - a)); return a + clamp(d, -k, k); };
