import { TAU } from './util.js';

const MAX = 420;

export class Fx {
  constructor() { this.list = []; }

  add(p) {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ vx: 0, vy: 0, g: 0, r: 4, life: 0.6, rot: 0, vr: 0, color: '#fff', kind: 'dot', ...p, max: p.life ?? 0.6 });
  }

  spray(x, y, n, { color = '#fff', speed = 160, g = 500, r = 4, life = 0.5, kind = 'dot', up = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.add({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, g,
        r: r * (0.5 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6),
        rot: a, vr: (Math.random() - 0.5) * 12, kind,
        color: Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color,
      });
    }
  }

  sparkle(x, y, n = 1, spread = 0) {
    for (let i = 0; i < n; i++) {
      this.add({
        x: x + (Math.random() - 0.5) * spread * 2, y: y + (Math.random() - 0.5) * spread * 2,
        r: 9 + Math.random() * 14, life: 0.5 + Math.random() * 0.5, kind: 'star', color: '#fff',
        vr: 1.5,
      });
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(g) {
    for (const p of this.list) {
      const t = p.life / p.max;
      g.save();
      g.translate(p.x, p.y);
      g.fillStyle = p.color;
      if (p.kind === 'star') {
        const r = p.r * Math.sin(Math.min(1, t) * Math.PI);
        g.rotate(p.rot);
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          const rr = i % 2 ? r * 0.28 : r;
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
        g.strokeStyle = 'rgba(18,52,59,.35)';
        g.lineWidth = 2;
        g.stroke();
        g.fill();
      } else if (p.kind === 'chip') {
        g.globalAlpha = Math.min(1, t * 2);
        g.rotate(p.rot);
        g.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
      } else if (p.kind === 'ring') {
        g.globalAlpha = t;
        g.strokeStyle = p.color;
        g.lineWidth = 4 * t + 1;
        g.beginPath();
        g.arc(0, 0, p.r * (1.6 - t * 0.8), 0, TAU);
        g.stroke();
      } else {
        g.globalAlpha = Math.min(1, t * 1.6);
        g.beginPath();
        g.arc(0, 0, p.r, 0, TAU);
        g.fill();
      }
      g.restore();
    }
  }
}
