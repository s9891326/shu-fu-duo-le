// 成就清單。每款遊戲的「十關全過」和每個分類的成就由 registry.js 自動產生，
// 新增遊戲時只要在 registry 填 badge（成就名稱）就會多一枚。
// 原則：只獎勵玩過、試過、甚至是停下來；不做連續天數、限時、次數累積到爆的條件。
import { CATEGORIES, GAMES, gamesIn, thumbOf } from './registry.js';

const cleared = (s, id) => (s.passed[id] || []).length;
const sum = (s) => GAMES.reduce((n, g) => n + cleared(s, g.id), 0);
const ALL = GAMES.reduce((n, g) => n + g.levels.length, 0);
const FREE = GAMES.filter((g) => g.free);
const CAT_NAMES = { clean: '一塵不染', order: '通通對齊', peel: '撕得漂亮', cut: '刀起草落', think: '腦袋轉開了', fair: '夜市常客', make: '手作達人', arcade: '輸贏都過癮', board: '棋逢敵手', sport: '全能選手' };

const milestone = (id, name, n, icon) => ({
  id, name, icon, group: '一步一步', how: n === 1 ? '過第一關' : `累積過 ${n} 關`,
  progress: (s) => [Math.min(sum(s), n), n],
});
const tried = (id, name, n, icon) => ({
  id, name, icon, group: '一步一步', how: `${n} 款遊戲都過過關`,
  progress: (s) => [Math.min(GAMES.filter((g) => cleared(s, g.id)).length, n), n],
});
const mastered = (id, name, n, icon) => ({
  id, name, icon, group: '一步一步', how: n === 1 ? '把任何一款遊戲全部過關' : `把 ${n} 款遊戲全部過關`,
  progress: (s) => [Math.min(GAMES.filter((g) => cleared(s, g.id) >= g.levels.length).length, n), n],
});
const endless = (id, name, n, icon) => ({
  id, name, icon, group: '一步一步', how: n === 1 ? '在任何一款的無限模式留下紀錄' : `${n} 款無限模式都留下紀錄`,
  progress: (s) => [Math.min(FREE.filter((g) => s.record?.[g.id]).length, n), n],
});
const moment = (id, name, how, icon) => ({
  id, name, how, icon, group: '特別時刻', progress: (s) => [s.events.includes(id) ? 1 : 0, 1],
});

export const BADGES = [
  milestone('first', '舒服的第一步', 1, 'ui/mascot.svg'),
  milestone('ten', '越弄越順', 10, 'tools/brush.svg'),
  milestone('thirty', '手感來了', 30, 'tools/hand.svg'),
  milestone('hundred', '一百次舒服', 100, 'ui/mascot-happy.svg'),
  milestone('two-hundred', '停不下手', 200, 'tools/foam.svg'),
  milestone('half', '剛好一半', Math.round(ALL / 2), 'tools/towel.svg'),
  milestone('six-hundred', '老師傅', 600, 'tools/spatula.svg'),
  milestone('nine-hundred', '閉著眼睛都會', 900, 'tools/mallet.svg'),
  milestone('everything', '全部都舒服了', ALL, 'ui/mascot-happy.svg'),
  tried('taste', '什麼都想試', 10, 'ui/cat-fair.svg'),
  tried('regular', '熟客', 30, 'ui/cat-make.svg'),
  tried('explorer', '逛了大半圈', 60, 'ui/cat-think.svg'),
  mastered('expert', '第一個拿手絕活', 1, 'ui/cat-sport.svg'),
  mastered('experts', '十項全能', 10, 'ui/cat-board.svg'),
  mastered('master', '沒在怕的', 30, 'ui/cat-arcade.svg'),
  endless('no-end', '沒有終點線', 1, 'tools/hose.svg'),
  endless('far', '看看能走多遠', 10, 'tools/pressure.svg'),
  endless('farthest', '無限可能', FREE.length, 'ui/mascot-happy.svg'),
  {
    id: 'sampler', name: '每一款都摸過', how: '每款遊戲都至少過一關', icon: 'ui/favicon.svg', group: '一步一步',
    progress: (s) => [GAMES.filter((g) => cleared(s, g.id)).length, GAMES.length],
  },
  ...CATEGORIES.filter((c) => gamesIn(c.id).length).map((c) => ({
    id: `cat-${c.id}`, name: CAT_NAMES[c.id] || `${c.name}都試過`, how: `「${c.name}」裡每款都至少過一關`,
    icon: c.icon.replace('assets/', ''), group: '一步一步',
    progress: (s) => [gamesIn(c.id).filter((g) => cleared(s, g.id)).length, gamesIn(c.id).length],
  })),
  ...GAMES.map((g) => ({
    id: `master-${g.id}`, name: g.badge, how: g.named ? `${g.name}每個難度都過` : `${g.name}十關全過`, icon: thumbOf(g), photo: true, group: `拿手絕活・${CATEGORIES.find((c) => c.id === g.cat).name}`,
    progress: (s) => [cleared(s, g.id), g.levels.length],
  })),
  moment('sign', '招牌亮了', '把遊戲區的招牌擦乾淨', 'tools/squeegee.svg'),
  moment('stop', '今天先這樣', '過關之後回遊戲區，不急著玩下一關', 'ui/mascot.svg'),
  moment('hint', '問一下沒關係', '按一次提示按鈕', 'tools/waterjet.svg'),
  moment('slip', '太心急了', '拔粉刺時拉太快，滑掉一次', 'tools/tweezers.svg'),
  moment('oops', '按錯也沒事', '泡泡紙按到還沒輪到的顏色', 'thumbs/bubble.svg'),
  moment('slide', '一滑到底', '不放手，一口氣按破 20 顆泡泡', 'tools/hand.svg'),
  moment('slice', '一刀兩斷', '不放手，一口氣切下 30 塊肥皂', 'tools/knife.svg'),
  moment('upside', '天翻地覆', '把上下顛倒的畫轉正', 'frames/pic-2.svg'),
  moment('undo', '反悔也可以', '按一次「反悔一步」', 'thumbs/parking.svg'),
  moment('miss', '再來一次就好', '夾娃娃夾空或滑掉一次', 'claw/doll-1.svg'),
  moment('torn', '老闆再一支', '撈金魚撈到紙網破掉', 'goldfish/fish-1.svg'),
  moment('retry', '不服氣', '輸了之後按「再試一次」', 'ui/cat-arcade.svg'),
  moment('blast', '捨得放手', '挖金礦時用炸藥炸掉太重的東西', 'miner/rock.svg'),
  moment('combo', '一刀四顆', '切水果時一刀切開四顆以上', 'fruit/c-1.svg'),
  moment('avalanche', '整片掉下來', '泡泡射手一次掉下十顆以上', 'shooter/ball-1.svg'),
  moment('perfect', '絲毫不差', '疊高樓連續五次剛剛好', 'tower/floor-1.svg'),
  moment('ouch', '隔空都會痛', '踩蛋蛋時踩到蛋蛋', 'eggs/ouch.webp'),
  moment('chain', '一顆接一顆', '合水果連合四次', 'merge/m-3.svg'),
  moment('ringer', '老闆臉都綠了', '套圈圈連中四個', 'ring/bottle-1.svg'),
  moment('least', '一步都不多', '河內塔用最少步數搬完', 'thumbs/hanoi.svg'),
  moment('photo', '照相機記憶', '翻牌記憶連續配對五次', 'thumbs/memory.svg'),
  moment('psychic', '通靈了', '猜數字四次以內猜中', 'thumbs/guess.svg'),
  moment('cascade', '停不下來', '水果消消樂連鎖四次', 'merge/m-5.svg'),
  moment('spare', '精打細算', '水果消消樂過關時還剩八步以上', 'merge/m-7.svg'),
  moment('pawn', '小兵立大功', '暗棋用兵或卒吃掉將帥', 'thumbs/darkchess.svg'),
  moment('natural', '黑傑克', '21 點頭兩張就湊成 21', 'thumbs/blackjack.svg'),
  moment('quad', '四排全消', '落下方塊一次消掉四排', 'thumbs/tetris.svg'),
  moment('feast', '吃到飽', '吃豆豆一次變身連吃三隻怪', 'pac/scared.svg'),
  moment('ufo', '目擊飛碟', '外星人入侵打中飛過的飛碟', 'invade/ufo.svg'),
  moment('softly', '羽毛般落地', '登月小艇每次都用很輕的速度降落', 'lander/ship.svg'),
  moment('basket', '一顆都不漏', '接雞蛋連續接住三十顆', 'catch/gold.svg'),
  moment('concert', '演奏會', '鋼琴塊連續彈對六十個音', 'thumbs/piano.svg'),
  moment('flawless', '鍵盤手', '字母雨一次都沒打錯就過關', 'typing/drop.svg'),
  moment('shutout', '完封', '乒乓或桌上曲棍球一分都沒失就贏', 'thumbs/hockey.svg'),
  moment('striker', '五球連進', '踢 PK 連續踢進五球', 'penalty/ball.svg'),
  moment('swish', '唰！唰！唰！', '投籃連續三顆空心球', 'hoops/ball.svg'),
  moment('bull', '連中紅心', '射箭連續兩箭十分', 'thumbs/archery.svg'),
  moment('turkey', '火雞', '保齡球連續三次全倒', 'bowling/pin.svg'),
  moment('runout', '停不下桿', '撞球連續進三顆', 'thumbs/pool.svg'),
  moment('ace', '一桿進洞', '迷你高爾夫一桿就進洞', 'thumbs/golf.svg'),
  moment('golden', '顆顆金黃', '章魚燒攤過關，而且一顆都沒焦', 'takoyaki/boat.svg'),
  moment('swarm', '害蟲剋星', '菜園求生一局打倒 300 隻蟲', 'survive/boss.svg'),
  moment('untouched', '完整的蛋糕', '貓咪守蛋糕一口都沒被咬就過關', 'defend/cake.svg'),
  moment('firsttry', '一次就成', '畫線溜滑車第一次出發就到站', 'coaster/cart.svg'),
  moment('exact', '電子秤', '剛好切一半誤差不到 0.2%', 'thumbs/halve.svg'),
  moment('pure', '一模一樣', '調色師調出 99% 以上的顏色', 'mixer/tube-1.svg'),
  moment('curious', '什麼都想合', '萬物合成在一關裡認識 30 樣東西', 'alchemy/life.svg'),
  moment('usual', '大家的老闆', '老樣子豆花攤連續答對十位熟客', 'tofu/bowl.svg'),
  moment('onbeat', '人體節拍器', '敲鈸手連續二十次完美', 'cymbal/conductor.svg'),
  moment('unbroken', '一刀到底', '螺旋薯塔一次都沒斷就過關', 'potato/potato.svg'),
  moment('handful', '一把捏碎', '脆皮捏捏按一下碎掉八片以上', 'thumbs/crush.svg'),
  moment('unscathed', '連衣角都沒碰到', '塗鴉劍豪沒被打到就贏一位', 'sword/hero.svg'),
  moment('nograin', '粒粒皆辛苦', '鍋氣炒飯一粒都沒掉就起鍋', 'wok/i-egg.svg'),
  moment('teaser', '氣死客人', '土耳其冰淇淋連續逗到十次', 'icecream/cone.svg'),
  moment('surefoot', '四平八穩', '小馬噠噠跑一次都沒跌倒就到終點', 'thumbs/pony.svg'),
  moment('loud', '一吠驚人', '吉娃娃出巡一聲嚇到四個人', 'dog/bark.svg'),
  moment('postal', '蓋章機器', '郵局蓋章連續十次完美', 'post/mark.svg'),
  moment('exactly', '一塊錢都不差', '自助餐夾菜夾到跟預算一模一樣', 'buffet/plate.svg'),
  moment('doorman', '鐵面管理員', '最後一部電梯連續五站沒出錯', 'lift/m-1.svg'),
  moment('onepeel', '兩公尺蘋果皮', '一顆蘋果削出兩公尺不斷的皮', 'thumbs/apple.svg'),
  moment('twin', '真假難辨', '捏陶工房捏到 98% 以上像', 'pottery/i-shape.svg'),
  moment('smooth', '一點蛋白都沒少', '剝茶葉蛋整關都沒扯破', 'teaegg/egg.svg'),
  moment('sweep', '一把推光', '貼保護貼一次推出三顆氣泡', 'film/card.svg'),
  moment('dentist', '牙醫流淚', '牙膏塔疊到六十公分還很直', 'paste/brush.svg'),
  moment('poker', '撲克臉', '開會忍笑連續應付老闆五次', 'laugh/me-3.svg'),
  moment('bodyguard', '部長毫髮無傷', '部長衝下山，部長一次都沒撞到就到公司', 'chair/boss.svg'),
  moment('shaver', '刀工一流', '沙威瑪沒削到生的焦的，很快就交貨', 'kebab/knife.svg'),
  moment('tamer', '馴貢丸師', '夾貢丸連續夾進八顆', 'gongwan/ball-1.svg'),
  moment('double', '一次兩個', '推擠相撲一口氣推出兩個對手', 'sumo/me.svg'),
  moment('detective', '心虛雷達', '誰偷吃了四秒內連抓兩隻', 'hamster/cookie.svg'),
  moment('compass', '每層都圓', '年輪蛋糕整顆都不用修', 'baum/bowl.svg'),
];
