import { backdrop, tile } from '../js/core/kit.js';
import { hearts, plate, text } from '../js/core/hud.js';
import { ramp, W, H } from '../js/core/util.js';

// 簡譜：' 高八度、, 低八度、# 升、- 加一拍、_ 半拍
export const SONGS = [
  ['1 1 5 5 6 6 5- 4 4 3 3 2 2 1- 5 5 4 4 3 3 2- 5 5 4 4 3 3 2- 1 1 5 5 6 6 5- 4 4 3 3 2 2 1-', 1],
  ['3 2 1 2 3 3 3- 2 2 2- 3 5 5- 3 2 1 2 3 3 3 3 2 2 3 2 1--', 2],
  ['1 2 3 1 1 2 3 1 3 4 5- 3 4 5- 5_ 6_ 5_ 4_ 3 1 5_ 6_ 5_ 4_ 3 1 2 5, 1- 2 5, 1-', 1],
  ['5 6 5 4 3 4 5- 2 3 4- 3 4 5- 5 6 5 4 3 4 5- 2- 5- 3 1--', 2],
  ['5,_ 5,_ 6, 5, 1 7,- 5,_ 5,_ 6, 5, 2 1- 5,_ 5,_ 5 3 1 7, 6, 4_ 4_ 3 1 2 1-', 2],
  ['3 3 3- 3 3 3- 3 5 1 2 3-- 4 4 4 4 4 3 3 3_ 3_ 3 2 2 3 2- 5- 3 3 3- 3 3 3- 3 5 1 2 3-- 4 4 4 4 4 3 3 3_ 3_ 5 5 4 2 1--', 1],
  ['3 3 4 5 5 4 3 2 1 1 2 3 3 2_ 2- 3 3 4 5 5 4 3 2 1 1 2 3 2 1_ 1- 2 2 3 1 2 3_ 4_ 3 1 2 3_ 4_ 3 2 1 2 5,- 3 3 4 5 5 4 3 2 1 1 2 3 2 1_ 1-', 1],
  ["5' 3'_ 4'_ 5' 3'_ 4'_ 5'_ 5_ 6_ 7_ 1'_ 2'_ 3'_ 4'_ 3' 1'_ 2'_ 3' 3_ 4_ 5_ 6_ 5_ 4_ 5_ 1'_ 7_ 1'_ 6 1'_ 7_ 6 5_ 4_ 5_ 4_ 3_ 4_ 5_ 6_ 7_ 1'_ 6 1'_ 7_ 1' 7_ 1'_ 7_ 6_ 7_ 1'_ 2'_ 3'_ 4'_ 5'_ 5'-", 1],
  ["3'_ 2#'_ 3'_ 2#'_ 3'_ 7_ 2'_ 1'_ 6 1_ 3_ 6_ 7 3_ 5#_ 7_ 1' 3_ 3'_ 2#'_ 3'_ 2#'_ 3'_ 7_ 2'_ 1'_ 6 1_ 3_ 6_ 7 3_ 1'_ 7_ 6-", 2],
  ["1- 2_ 4_ 3_ 2_ 5 5 5_ 6_ 3_ 4_ 2 2 2_ 4_ 3_ 2_ 1_ 1'_ 7_ 6_ 5_ 4_ 3_ 2_ 1- 2_ 4_ 3_ 2_ 5 5 5_ 6_ 3_ 4_ 2 2 2_ 4_ 3_ 2_ 1 5 2 3 1-", 2],
];
const STEP = [0, 2, 4, 5, 7, 9, 11];
const X0 = 220;
const LW = 130;
const TH = 132;
const KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const LINE = 610;
export const needs = () => ({});

export function read([song, times]) {
  const one = song.split(/\s+/).map((q) => { const n = STEP[Number(q[0]) - 1] + (q.includes('#') ? 1 : 0) + (q.includes("'") ? 12 : 0) - (q.includes(',') ? 12 : 0); return { f: 523.25 * 2 ** (n / 12), beat: q.includes('_') ? 0.5 : 1 + (q.match(/-/g)?.length || 0) }; });
  return Array.from({ length: times }, () => one).flat();
}

export default function piano(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const speed = () => (free ? Math.min(820, 330 + got * 1.1) : ramp(ctx.level, 300, 480));
  let got = 0;
  let lane = r.int(0, 3);
  let y = 0;
  // 半拍是一個方塊的高度，琴塊剛好接著掉
  const lay = (n) => read(SONGS[n]).map((q) => { lane = (lane + r.int(1, 3)) % 4; const o = { ...q, lane, y, hit: 0 }; y += Math.min(2, q.beat) * TH * 2; return o; });
  const order = r.shuffle([...SONGS.keys()]);
  let song = 0;
  const list = lay(free ? order[0] : ctx.level);
  let at = 0;
  let run = -260;
  let lives = 5;
  let over = false;
  let wrong = null;
  let row = 0;
  let glow = [0, 0, 0, 0];
  const top = (q) => LINE - TH + run - q.y;
  ctx.say('照順序點掉下來的琴塊，就會彈出一首歌。鍵盤用 D F J K。' + (free ? '一首接一首，愈彈愈快。' : ''));
  function press(k) {
    if (over) return;
    glow[k] = 1;
    const q = list[at];
    if (!q || top(q) + TH < 0) return;
    if (q.lane !== k) { wrong = { k, t: 0.35 }; row = 0; miss('按錯了'); return; }
    q.hit = 0.001;
    at++;
    row++;
    got++;
    if (free) ctx.score(got);
    if (row === 60) ctx.event('concert');
    ctx.audio.tone({ f: q.f, t: Math.min(1.2, 0.35 + q.beat * 0.3), type: 'triangle', gain: 0.32 });
    ctx.audio.tone({ f: q.f / 2, t: 0.4, type: 'sine', gain: 0.16 });
    ctx.fx.spray(X0 + (k + 0.5) * LW, Math.min(690, top(q) + TH / 2), 6, { color: ['#5CC3E8', '#fff', '#FFCF33'], speed: 180 });
    ctx.setProgress(at / list.length);
    if (at === list.length) { over = true; ctx.finish('整首彈完了。'); }
  }
  function miss(words) {
    lives--;
    ctx.audio.hurt();
    if (!lives) { over = true; ctx.fail(free ? `${words}太多次，彈到第 ${song + 1} 首。` : `${words}，彈到第 ${at} 個音，一共 ${list.length} 個。`); }
  }
  return {
    timed: true,
    css: 'pointer',
    keys: KEYS,
    key(code) { press(KEYS.indexOf(code)); },
    down(p) { const k = Math.floor((p.x - X0) / LW); if (k >= 0 && k < 4) press(k); },
    bot() { const q = list[at]; return !over && q && top(q) > 330 ? { tap: [X0 + (q.lane + 0.5) * LW, 500] } : null; },
    update(dt) {
      if (wrong && (wrong.t -= dt) <= 0) wrong = null;
      glow = glow.map((v) => Math.max(0, v - dt * 5));
      for (const q of list) if (q.hit) q.hit += dt;
      if (over) return;
      if (free && list.length - at < 12) { y += TH * 2; song++; list.push(...lay(order[song % order.length])); }
      run += speed() * (1 + (free ? 0 : at / list.length) * 0.12) * dt;
      const q = list[at];
      if (q && top(q) > H) { q.lost = true; at++; row = 0; miss('漏掉了'); if (!over && at === list.length) { over = true; ctx.finish('整首彈完了。'); } }
    },
    draw(g) {
      backdrop(g, '#F2A7BF', 'rgba(255,255,255,.18)');
      g.fillStyle = '#FFFDF5';
      g.fillRect(X0, 0, LW * 4, H);
      for (let k = 0; k < 4; k++) if (glow[k]) { g.fillStyle = `rgba(92,195,232,${(glow[k] * 0.35).toFixed(3)})`; g.fillRect(X0 + k * LW, 0, LW, H); }
      if (wrong) { g.fillStyle = 'rgba(232,83,63,.55)'; g.fillRect(X0 + wrong.k * LW, 0, LW, H); }
      g.fillStyle = 'rgba(18,52,59,.14)';
      for (let k = 1; k < 4; k++) g.fillRect(X0 + k * LW - 1.5, 0, 3, H);
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        const t = top(q);
        if (t > H || t < -TH) continue;
        if (q.hit) { g.globalAlpha = Math.max(0, 0.5 - q.hit * 2); tile(g, X0 + q.lane * LW + 5, t + 3, LW - 10, TH - 6, '#5CC3E8', { r: 12 }); g.globalAlpha = 1; } else tile(g, X0 + q.lane * LW + 5, t + 3, LW - 10, TH - 6, q.lost ? '#E8533F' : i === at ? '#1F5D6B' : '#22343B', { r: 12 });
      }
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.strokeRect(X0, -10, LW * 4, H + 20);
      KEYS.forEach((q, k) => text(g, q[3], X0 + (k + 0.5) * LW, 696, { size: 24, fill: '#7A9096', line: null }));
      hearts(g, 40, 30, lives, 5, 34);
      plate(g, 770, 8, 174, 42, free ? `${got} 音` : `${at} / ${list.length} 音`, { size: 23 });
      if (row > 9) text(g, `連續 ${row}`, 860, 90, { size: 30, fill: '#FFCF33' });
    },
  };
}
