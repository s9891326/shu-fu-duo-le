// 所有音效即時合成，沒有音檔。
import { clamp } from './util.js';

const LOOPS = {
  hose: { type: 'bandpass', freq: 1100, q: 0.4, gain: 0.3 },
  pressure: { type: 'highpass', freq: 1900, q: 0.5, gain: 0.2 },
  foam: { type: 'bandpass', freq: 3200, q: 0.8, gain: 0.22 },
  scrub: { type: 'bandpass', freq: 2100, q: 1.1, gain: 0.5, trem: 11 },
  scrape: { type: 'bandpass', freq: 4300, q: 5, gain: 0.55, trem: 17 },
  wipe: { type: 'bandpass', freq: 850, q: 0.9, gain: 0.45 },
  peel: { type: 'bandpass', freq: 2700, q: 1.6, gain: 0.5, trem: 31 },
  mower: { type: 'lowpass', freq: 520, q: 0.7, gain: 0.55, trem: 24, osc: 58 },
};

export class Audio {
  constructor(mute) {
    this.muted = mute;
    this.ctx = null;
    this.loops = {};
    this.want = {};
    this.#setup();
  }

  // 建立音效系統要 50ms 左右，載入時就先做好，第一下按下去才不會頓住
  #setup() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  // 瀏覽器規定要先有使用者操作才能出聲
  unlock() {
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  setMute(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.03);
  }

  #loop(name) {
    if (this.loops[name]) return this.loops[name];
    const c = this.ctx;
    const def = LOOPS[name];
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = def.type;
    filter.frequency.value = def.freq;
    filter.Q.value = def.q;
    const out = c.createGain();
    out.gain.value = 0;
    let node = src.connect(filter);
    if (def.osc) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = def.osc;
      const og = c.createGain();
      og.gain.value = 0.35;
      o.connect(og).connect(filter);
      o.start();
    }
    if (def.trem) {
      const t = c.createGain();
      t.gain.value = 0.6;
      const lfo = c.createOscillator();
      lfo.frequency.value = def.trem;
      const depth = c.createGain();
      depth.gain.value = 0.4;
      lfo.connect(depth).connect(t.gain);
      lfo.start();
      node = node.connect(t);
    }
    node.connect(out).connect(this.master);
    src.start(0, Math.random());
    return (this.loops[name] = { out, gain: def.gain });
  }

  // 每一格呼叫一次表示「這格還在響」，沒呼叫就自動淡出
  loop(name, level) { this.want[name] = Math.max(this.want[name] || 0, clamp(level)); }

  frame() {
    if (!this.ctx) { this.want = {}; return; }
    for (const name of Object.keys(this.want)) this.#loop(name);
    for (const [name, l] of Object.entries(this.loops)) {
      const target = (this.want[name] || 0) * l.gain;
      if (target !== l.last) {
        l.out.gain.setTargetAtTime(target, this.ctx.currentTime, target ? 0.03 : 0.07);
        l.last = target;
      }
    }
    this.want = {};
  }

  silence() { this.want = {}; this.frame(); }

  tone({ f = 440, to = f, t = 0.12, type = 'sine', gain = 0.3, delay = 0 }) {
    if (!this.ctx) return;
    const at = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + t);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + t);
    o.connect(g).connect(this.master);
    o.start(at);
    o.stop(at + t + 0.02);
  }

  hit({ f = 2000, q = 1, t = 0.05, gain = 0.4, delay = 0 }) {
    if (!this.ctx) return;
    const at = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const b = this.ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + t);
    s.connect(b).connect(g).connect(this.master);
    s.start(at, Math.random());
    s.stop(at + t + 0.02);
  }

  pop() {
    const f = 380 + Math.random() * 260;
    this.tone({ f: f * 1.8, to: f * 0.5, t: 0.07, gain: 0.45 });
    this.hit({ f: 1800, t: 0.025, gain: 0.5 });
  }
  pluck() {
    const f = 260 + Math.random() * 90;
    this.tone({ f, to: f * 3.2, t: 0.11, gain: 0.4 });
    this.hit({ f: 900, t: 0.04, gain: 0.35 });
  }
  click() {
    this.hit({ f: 3200, q: 2, t: 0.03, gain: 0.6 });
    this.tone({ f: 210, to: 140, t: 0.06, type: 'triangle', gain: 0.35 });
  }
  chip() { this.hit({ f: 3600 + Math.random() * 1800, q: 5, t: 0.035, gain: 0.5 }); }
  thud() { this.tone({ f: 150, to: 70, t: 0.1, type: 'triangle', gain: 0.35 }); }
  crumble() {
    this.hit({ f: 1100 + Math.random() * 900, q: 2.5, t: 0.045, gain: 0.45 });
  }
  whoosh() { this.hit({ f: 1300, q: 0.5, t: 0.35, gain: 0.35 }); }
  step() { [659, 880].forEach((f, i) => this.tone({ f, t: 0.28, gain: 0.16, delay: i * 0.09 })); }
  good() { [784, 1047].forEach((f, i) => this.tone({ f, t: 0.2, gain: 0.16, delay: i * 0.07 })); }
  wrong() { [294, 220].forEach((f, i) => this.tone({ f, t: 0.18, type: 'triangle', gain: 0.3, delay: i * 0.1 })); }
  hurt() { this.tone({ f: 330, to: 110, t: 0.22, type: 'triangle', gain: 0.4 }); this.hit({ f: 500, t: 0.09, gain: 0.4 }); }
  coin(k = 0) { [988, 1319].forEach((f, i) => this.tone({ f: f * 2 ** (k / 12), t: 0.14, gain: 0.15, type: 'triangle', delay: i * 0.06 })); }
  boom() { this.hit({ f: 180, q: 0.5, t: 0.45, gain: 0.9 }); this.tone({ f: 120, to: 35, t: 0.4, type: 'triangle', gain: 0.5 }); }
  fail() { [392, 330, 262].forEach((f, i) => this.tone({ f, t: 0.35, gain: 0.16, type: 'triangle', delay: i * 0.14 })); }
  done() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ f, t: 0.7, gain: 0.15, delay: i * 0.1 }));
  }
}
