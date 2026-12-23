import { backdrop, Button, COLORS, disc } from '../js/core/kit.js';
import { card, deck, rank } from '../js/core/cards.js';
import { Floats, plate, text } from '../js/core/hud.js';

// [一開始的籌碼, 目標]
const LEVELS = [[500, 700], [500, 750], [500, 800], [500, 850], [500, 900], [500, 950], [500, 1000], [400, 850], [400, 900], [300, 750]];
export const needs = () => ({});

export const total = (hand) => { let n = hand.reduce((s, c) => s + Math.min(10, rank(c) + 1), 0); const soft = hand.some((c) => !rank(c)) && n <= 11; if (soft) n += 10; return { n, soft }; };

export default function blackjack(ctx) {
  const r = ctx.rand;
  const [from, goal] = LEVELS[ctx.level];
  let chips = from;
  let bet = 50;
  let shoe = [];
  let me = [];
  let foe = [];
  let mode = 'bet'; // bet 下注、play 要牌、deal 莊家補牌、show 結算
  let wait = 0;
  let words = '';
  let over = false;
  let row = 0;
  const floats = new Floats();
  const bets = [20, 50, 100, 200].map((v, i) => new Button(230 + i * 128, 560, 116, 70, String(v), v));
  const [hit, stand, twice] = [new Button(210, 640, 170, 64, '再一張'), new Button(395, 640, 170, 64, '夠了'), new Button(580, 640, 170, 64, '加倍')];
  ctx.say('接近 21 點但不能超過。J、Q、K 算 10，A 算 1 或 11。平手算你贏，籌碼只是玩具。');
  const draw = () => { if (shoe.length < 15) shoe = r.shuffle([...deck(), ...deck()]); ctx.audio.chip(); return shoe.pop(); };
  function start(v) { bet = Math.min(v, chips); chips -= bet; me = [draw(), draw()]; foe = [draw(), draw()]; mode = total(me).n === 21 ? 'deal' : 'play'; wait = 0.8; words = ''; }
  function settle() {
    const [a, b] = [total(me).n, total(foe).n];
    const five = me.length >= 5 && a <= 21;
    const natural = a === 21 && me.length === 2;
    const won = a <= 21 && (five || b > 21 || a >= b);
    if (won) {
      const gain = Math.round(bet * (natural ? 2.5 : five ? 3 : 2));
      chips += gain;
      row++;
      words = natural ? '黑傑克！' : five ? '過五關！' : b > 21 ? '莊家爆了' : a === b ? '平手算你贏' : '你贏了';
      floats.add(`+${gain - bet}`, 860, 330, '#FFCF33', 52);
      ctx.audio.coin(row * 2);
      if (natural) ctx.event('natural');
    } else { row = 0; words = a > 21 ? '爆掉了' : '莊家贏了'; floats.add(`-${bet}`, 860, 330, '#fff', 44); ctx.audio.hurt(); }
    ctx.setProgress((chips - from) / (goal - from));
    mode = 'show';
    wait = 1.5;
    if (chips >= goal) { over = true; ctx.finish(`籌碼有 ${chips} 了，見好就收。`); } else if (chips < 20) { over = true; ctx.fail(`籌碼輸光了，目標是 ${goal}。`); }
  }
  function act(what) {
    if (mode !== 'play') return;
    if (what === 'stand') { mode = 'deal'; wait = 0.5; return; }
    if (what === 'twice') { if (chips < bet || me.length > 2) return; chips -= bet; bet *= 2; }
    me.push(draw());
    if (total(me).n > 21) { settle(); return; }
    if (what === 'twice' || total(me).n === 21 || me.length >= 5) { mode = 'deal'; wait = 0.7; }
  }
  // 一般的打法：看莊家亮的那張決定
  const advice = () => {
    const { n, soft } = total(me);
    const up = Math.min(10, rank(foe[0]) + 1);
    if (me.length === 2 && chips >= bet && (n === 11 || (n === 10 && up < 10 && up > 1))) return 'twice';
    if (soft) return n < 18 ? 'hit' : 'stand';
    return n < 12 || (n < 17 && (up > 6 || up === 1)) ? 'hit' : 'stand';
  };
  return {
    css: 'pointer',
    down(p) {
      if (over) return;
      if (mode === 'bet') { const b = bets.find((q) => q.hit(p) && q.value <= chips); if (b) start(b.value); } else if (mode === 'play') { if (hit.hit(p)) act('hit'); else if (stand.hit(p)) act('stand'); else if (twice.hit(p)) act('twice'); }
    },
    hint() { if (mode === 'play') ctx.say({ hit: '建議再拿一張。', stand: '建議停在這裡。', twice: '機會不錯，可以加倍。' }[advice()]); else ctx.say('先選要下多少籌碼。'); },
    bot() { if (over) return null; if (mode === 'bet') return { tap: bets[chips >= 50 ? 1 : 0].mid }; return mode === 'play' ? { tap: { hit, stand, twice }[advice()].mid } : null; },
    update(dt) {
      floats.update(dt);
      if (mode !== 'deal' && mode !== 'show') return;
      wait -= dt;
      if (wait > 0 || over) return;
      if (mode === 'show') { mode = 'bet'; me = []; foe = []; return; }
      if (total(foe).n < 17 && total(me).n <= 21 && me.length < 5) { foe.push(draw()); wait = 0.6; } else settle();
    },
    draw(g) {
      backdrop(g, '#1F6B4C', 'rgba(255,255,255,.05)');
      const row2 = (hand, y, hide) => hand.forEach((c, i) => card(g, hide && i === 1 ? 100 : c, 480 - (hand.length * 116) / 2 + i * 116 + 4, y, 108));
      const hide = mode === 'play';
      row2(foe, 70, hide);
      row2(me, 370);
      if (foe.length) { plate(g, 40, 110, 150, 52, `莊家 ${hide ? '？' : total(foe).n}`, { size: 25 }); plate(g, 40, 410, 150, 52, `你 ${total(me).n}`, { size: 25, fill: '#FFCF33' }); }
      for (let i = 0; i < Math.min(12, Math.ceil(chips / 80)); i++) disc(g, 860, 400 - i * 13, 34, COLORS[i % 4], { shine: false });
      plate(g, 780, 440, 160, 52, `${chips}`, { size: 30 });
      plate(g, 780, 500, 160, 42, `目標 ${goal}`, { size: 22, fill: '#FFCF33' });
      if (words) text(g, words, 480, 300, { size: 48, fill: '#FFCF33' });
      if (mode === 'bet') { text(g, '下多少籌碼？', 480, 330, { size: 42 }); for (const b of bets) b.draw(g, { off: b.value > chips, fill: '#FFF3D1', size: 32 }); }
      if (mode === 'play') { hit.draw(g, { size: 30, on: true }); stand.draw(g, { size: 30 }); twice.draw(g, { size: 30, off: chips < bet || me.length > 2 }); plate(g, 40, 500, 150, 42, `下注 ${bet}`, { size: 22 }); }
      floats.draw(g);
    },
  };
}
