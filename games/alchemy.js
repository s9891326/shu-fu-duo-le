import { pic, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { clamp, H, W } from '../js/core/util.js';

export const NAMES = {
  water: '水', fire: '火', earth: '土', air: '空氣', steam: '蒸氣', mud: '泥巴', lava: '岩漿', sea: '大海', wind: '風', mountain: '山',
  stone: '石頭', metal: '鐵', salt: '鹽', cloud: '雲', rain: '雨', grass: '草', lightning: '閃電', brick: '磚頭', house: '房子', tree: '樹',
  sand: '沙子', glass: '玻璃', life: '生命', animal: '動物', fish: '魚', bird: '鳥', egg: '蛋', pig: '豬', cow: '牛', human: '人',
  milk: '牛奶', rice: '稻米', wheat: '小麥', flour: '麵粉', dough: '麵團', bread: '麵包', cake: '蛋糕', tea: '茶葉', milktea: '奶茶', potato: '地瓜',
  pearl: '粉圓', bubbletea: '珍珠奶茶', bowl: '白飯', friedrice: '蛋炒飯', sausage: '香腸', sushi: '壽司', bean: '黃豆', tofu: '豆腐', stinky: '臭豆腐', noodles: '麵條',
  beefnoodle: '牛肉麵', engine: '引擎', scooter: '機車', rocket: '火箭', moon: '月亮', bulb: '燈泡', computer: '電腦', robot: '機器人', market: '夜市', tower: '摩天大樓',
  snow: '雪', ice: '冰塊', shavedice: '剉冰', rainbow: '彩虹', paper: '紙', lantern: '天燈',
};
// 一行一條：甲 乙 變成什麼
const RECIPES = `water fire steam|water earth mud|fire earth lava|water water sea|air air wind|earth earth mountain|lava water stone|lava air stone|stone fire metal|sea fire salt
steam air cloud|steam wind cloud|cloud water rain|cloud steam rain|rain earth grass|rain mud grass|cloud cloud lightning|cloud fire lightning|mud fire brick|brick brick house|brick stone house|grass rain tree|grass grass tree
stone wind sand|stone air sand|sand fire glass|lightning sea life|lightning mud life|life earth animal|life grass animal|life sea fish|life water fish|life air bird|life wind bird|bird bird egg|animal mud pig|animal grass cow|life mud human
cow human milk|cow water milk|grass mud rice|grass wind wheat|wheat stone flour|flour water dough|dough fire bread|egg flour cake|dough egg cake|tree rain tea|tree steam tea|tea milk milktea|grass earth potato|potato water pearl|potato steam pearl|milktea pearl bubbletea
rice steam bowl|rice fire bowl|bowl egg friedrice|pig fire sausage|pig salt sausage|bowl fish sushi|rice fish sushi|grass stone bean|bean salt tofu|tofu mud stinky|dough human noodles|noodles cow beefnoodle|metal steam engine|engine human scooter|engine fire rocket|rocket air moon|rocket cloud moon
lightning glass bulb|lightning metal bulb|bulb metal computer|bulb glass computer|computer human robot|stinky human market|sausage human market|house mountain tower|house house tower|cloud mountain snow|rain wind snow|snow water ice|snow snow ice|ice milk shavedice|ice bean shavedice|rain glass rainbow|tree water paper|paper fire lantern|paper wind lantern`
  .split(/[|\n]/).map((l) => l.split(' '));
const key = (a, b) => [a, b].sort().join('+');
const MAKE = new Map(RECIPES.map(([a, b, c]) => [key(a, b), c]));
const BASE = ['water', 'fire', 'earth', 'air'];
export const GOALS = ['potato', 'lantern', 'rainbow', 'sausage', 'bread', 'shavedice', 'robot', 'cake', 'bubbletea', 'beefnoodle'];

// 從手上有的東西，最少還要合幾次才做得出來；回傳要合的順序
export function plan(have, goal) {
  const best = new Map([...have].map((q) => [q, []]));
  for (let again = true; again;) {
    again = false;
    for (const [a, b, c] of RECIPES) {
      if (!best.has(a) || !best.has(b)) continue;
      const list = [...best.get(a)];
      for (const s of best.get(b)) if (!list.some((q) => q[2] === s[2])) list.push(s);
      if (list.some((q) => q[2] === c)) continue;
      list.push([a, b, c]);
      if (!best.has(c) || list.length < best.get(c).length) { best.set(c, list); again = true; }
    }
  }
  return best.get(goal);
}

export const needs = () => ({ assets: ['alchemy/bg.svg', ...Object.keys(NAMES).map((q) => `alchemy/${q}.svg`)] });

export default function alchemy(ctx) {
  const goal = GOALS[ctx.level];
  const have = [...BASE];
  const tried = new Set();
  const born = new Map();
  const total = plan(have, goal).length;
  let sel = null;
  let from = null;
  let drag = null;
  let clock = 0;
  let shake = 0;
  let last = null; // 上一次合成：[甲, 乙, 結果]
  let hint = null;
  let over = false;
  ctx.say(`把兩樣東西放在一起，看會變成什麼。目標：${NAMES[goal]}。同一樣點兩下，就是自己加自己。`);

  function grid() {
    const [cols, rows] = [[6, 3], [7, 4], [8, 5], [9, 6], [11, 7]].find(([c, r]) => c * r >= have.length);
    const s = Math.min(900 / cols, 560 / rows, 150);
    return { cols, s, x: (W - s * cols) / 2, y: 140 + (560 - s * rows) / 2 };
  }
  const mid = (i, q = grid()) => [q.x + (i % q.cols + 0.5) * q.s, q.y + (Math.floor(i / q.cols) + 0.5) * q.s];
  function at(p) {
    const q = grid();
    const c = Math.floor((p.x - q.x) / q.s);
    const r = Math.floor((p.y - q.y) / q.s);
    return c >= 0 && c < q.cols && r >= 0 ? have[r * q.cols + c] : undefined;
  }
  function mix(a, b) {
    const c = MAKE.get(key(a, b));
    tried.add(key(a, b));
    sel = null;
    last = [a, b, c];
    hint = null;
    if (!c) { shake = 1; ctx.audio.thud(); ctx.say(`${NAMES[a]}加${NAMES[b]}，沒有反應。`); return; }
    if (have.includes(c)) { ctx.audio.click(); ctx.say(`${NAMES[a]}加${NAMES[b]}是${NAMES[c]}，已經有了。`); return; }
    have.push(c);
    born.set(c, clock);
    if (have.length >= 30) ctx.event('curious');
    const [x, y] = mid(have.length - 1);
    ctx.audio.step();
    ctx.fx.sparkle(x, y, 7, 50);
    ctx.setProgress(1 - (plan(have, goal)?.length ?? 0) / total);
    ctx.say(`${NAMES[a]}加${NAMES[b]}，變成${NAMES[c]}！`);
    if (c === goal) { over = true; ctx.finish(`做出${NAMES[goal]}了，一共認識 ${have.length} 樣東西。`); }
  }
  return {
    get state() { return { have, goal }; },
    bot() {
      if (over) return null;
      const [a, b] = plan(have, goal)[0];
      return { tap: mid(have.indexOf(sel === a ? b : a)) };
    },
    // 第一次說可以做什麼，再按一次才說用哪兩樣
    hint() {
      const [a, b, c] = plan(have, goal)[0];
      if (hint?.[2] !== c) { hint = [null, null, c]; ctx.say(`手上的東西可以做出${NAMES[c]}，想想看是哪兩樣。`); return; }
      hint = [a, b, c];
      ctx.say(a === b ? `兩個${NAMES[a]}放在一起試試。` : `${NAMES[a]}和${NAMES[b]}放在一起試試。`);
    },
    down(p) { from = at(p) || null; drag = null; if (from) ctx.audio.click(); },
    move(p) { if (p.down && from) { if (!drag && at(p) !== from) drag = [p.x, p.y]; if (drag) drag = [p.x, p.y]; } },
    up(p) {
      const to = at(p);
      if (from && drag) { if (to) mix(from, to); } else if (from) { if (sel) mix(sel, from); else sel = from; } else sel = null;
      from = drag = null;
    },
    update(dt) { clock += dt; shake = Math.max(0, shake - dt * 3); },
    draw(g) {
      g.drawImage(ctx.img('alchemy/bg.svg'), 0, 0, W, H);
      const wob = Math.sin(shake * 30) * shake * 8;
      tile(g, 30, 18, 360, 104, '#FFF3D1', { shine: false, r: 16 });
      text(g, '做出', 84, 72, { size: 30, fill: '#12343B', line: null });
      pic(g, ctx.img(`alchemy/${goal}.svg`), 166, 70, 84 + Math.sin(clock * 3) * 3);
      text(g, NAMES[goal], 218, 72, { size: 36, align: 'left', fill: '#12343B', line: null });
      tile(g, 410 + wob, 18, 520, 104, '#fff', { shine: false, r: 16 });
      if (last) {
        const [a, b, c] = last;
        pic(g, ctx.img(`alchemy/${a}.svg`), 480 + wob, 70, 76);
        text(g, '+', 560 + wob, 72, { size: 42, fill: '#12343B', line: null });
        pic(g, ctx.img(`alchemy/${b}.svg`), 640 + wob, 70, 76);
        text(g, '=', 720 + wob, 72, { size: 42, fill: '#12343B', line: null });
        if (c) pic(g, ctx.img(`alchemy/${c}.svg`), 810, 70, 84); else text(g, '沒反應', 820 + wob, 72, { size: 32, fill: '#8A9DA2', line: null });
      } else text(g, '選兩樣放在一起', 670, 72, { size: 32, fill: '#5D7A80', line: null });
      const q = grid();
      have.forEach((id, i) => {
        const [x, y] = mid(i, q);
        const s = q.s;
        const pop = clamp((clock - (born.get(id) ?? -9)) * 3);
        const lit = hint && (hint[0] === id || hint[1] === id) && Math.sin(clock * 8) > 0;
        const k = (0.6 + 0.4 * pop) * (sel === id ? 1.06 : 1);
        const w = s * 0.92 * k;
        tile(g, x - w / 2, y - w / 2, w, w, sel === id || lit ? '#FFCF33' : id === from && drag ? '#DCE6E8' : '#FFFBEF', { shine: false, r: s * 0.14, line: 3 });
        pic(g, ctx.img(`alchemy/${id}.svg`), x, y - s * 0.12, s * 0.6 * k);
        text(g, NAMES[id], x, y + s * 0.32, { size: s * (NAMES[id].length > 3 ? 0.18 : 0.22), fill: '#12343B', line: null });
        // 跟選起來的那一樣試過了，就點個小點
        const other = sel || (drag && from);
        if (other && tried.has(key(other, id))) { g.fillStyle = '#E8533F'; g.beginPath(); g.arc(x + s * 0.34, y - s * 0.34, s * 0.06, 0, 7); g.fill(); }
      });
      if (drag) pic(g, ctx.img(`alchemy/${from}.svg`), ...drag, q.s * 0.8);
    },
  };
}
