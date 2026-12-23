// 唯一的遊戲清單。新增遊戲：放 games/<id>.js、assets/thumbs/<id>.svg，再到這裡加一筆。
// 大廳的分類、搜尋、數量全部由這裡產生。

export const CATEGORIES = [
  { id: 'clean', name: '刷洗', blurb: '髒的，洗到發亮', icon: 'assets/ui/cat-clean.svg' },
  { id: 'order', name: '排整齊', blurb: '歪的，通通扶正', icon: 'assets/ui/cat-order.svg' },
  { id: 'peel', name: '剝一剝', blurb: '按破、撕開、拔出來', icon: 'assets/ui/cat-peel.svg' },
  { id: 'cut', name: '切一切', blurb: '一刀一刀，整整齊齊', icon: 'assets/ui/cat-cut.svg' },
];

export const GAMES = [
  {
    id: 'teeth', cat: 'clean', name: '洗牙模擬器',
    desc: '刮掉牙結石，刷掉牙漬，再沖乾淨。',
    levels: [
      '早上忘了刷牙', '咖啡喝太多', '糖果吃太多', '菜渣卡牙縫', '天天喝紅茶',
      '火鍋吃到飽', '三年沒洗牙', '五年沒洗牙', '十年沒洗牙', '從來沒洗過牙',
    ],
    badge: '牙醫也點頭',
    tags: '牙齒 牙醫 牙結石 刷牙 口腔',
  },
  {
    id: 'car', cat: 'clean', name: '洗車模擬器',
    desc: '沖泥巴、噴泡沫、沖乾淨、擦到發亮。',
    levels: [
      '紅色小車', '藍色露營車', '黃色跑車', '綠色吉普車', '粉紅冰淇淋車',
      '紅色小巴士', '越野吉普車', '樹下停三個月', '沙漠跑車', '十年沒洗的露營車',
    ],
    badge: '洗車場老闆',
    tags: '汽車 泡沫 打蠟 水槍',
  },
  {
    id: 'patio', cat: 'clean', name: '高壓水槍洗地',
    desc: '一道一道沖掉青苔，看看底下是什麼花紋。',
    levels: [
      '石板庭院', '紅磚步道', '太陽磁磚', '黑白棋盤', '孔雀拼貼',
      '日式庭院', '烤肉後的步道', '收攤後的棋盤', '荒廢的孔雀園', '百年青苔',
    ],
    badge: '青苔剋星',
    tags: '地板 青苔 庭院 水柱 沖水',
  },
  {
    id: 'rug', cat: 'clean', name: '洗地毯',
    desc: '沖掉泥巴，刷出泡泡，再把髒水刮乾淨。',
    levels: [
      '波斯地毯', '大貓地毯', '花朵地毯', '彩虹地毯', '太空地毯',
      '摩洛哥地毯', '打翻醬油的大貓', '泡過水的波斯', '狗狗滾過的太空', '倉庫挖出來的',
    ],
    badge: '地毯救星',
    tags: '毯子 刮水 清潔 泡泡',
  },
  {
    id: 'frames', cat: 'order', name: '畫框扶正',
    desc: '牆上的畫全歪了，一幅一幅轉回水平。',
    levels: [
      '四幅暖身', '走廊五幅', '玄關六幅', '手要穩一點', '客廳八幅',
      '樓梯九幅', '有幾幅歪很大', '地震過後', '有的上下顛倒', '畫廊十三幅',
    ],
    badge: '人體水平儀',
    tags: '歪 水平 掛畫 旋轉',
  },
  {
    id: 'books', cat: 'order', name: '書架排排站',
    desc: '把書拖到對的位置，照高矮或深淺排好。',
    levels: [
      '六本暖身', '八本高矮', '八階深淺', '十一本高矮', '十一階深淺',
      '兩層書架', '兩色混在一起', '兩色十六本', '三色三層', '三色二十四本',
    ],
    badge: '圖書館館長',
    tags: '書本 排序 整理 收納 顏色',
  },
  {
    id: 'tiles', cat: 'order', name: '磁磚轉正',
    desc: '貼錯方向的磁磚，點一下轉九十度，拖曳可以交換。',
    levels: [
      '六塊暖身', '錦鯉池', '復古曲線', '熱帶叢林', '海底世界',
      '煙火夜景', '花磚大風吹', '叢林大風吹', '海底大風吹', '四十八塊夜景',
    ],
    badge: '貼磚老師傅',
    tags: '拼圖 花磚 旋轉 對齊',
  },
  {
    id: 'bubble', cat: 'peel', name: '泡泡紙',
    desc: '一顆一顆按，或是直接滑過去。',
    levels: [
      '大顆泡泡', '愛心泡泡', '彩虹泡泡', '厚皮泡泡', '雙色照順序',
      '三色照順序', '厚皮三色', '四色照順序', '小顆四色', '迷你五色',
    ],
    badge: '泡泡終結者',
    tags: '氣泡紙 啵 按壓 包材',
  },
  {
    id: 'peel', cat: 'peel', name: '撕保護膜',
    desc: '新家電到貨，貼紙跟膜都由你來撕。',
    levels: [
      '新手機', '新電視', '新冰箱', '新平板', '新洗衣機',
      '新手錶', '展示機電視', '庫存手機', '特價冰箱', '出清洗衣機',
    ],
    badge: '開箱專業戶',
    tags: '貼膜 貼紙 開箱 手機 電視 冰箱',
  },
  {
    id: 'pores', cat: 'peel', name: '拔粉刺',
    desc: '夾住往外拉，整條拔出來。卡通畫風。',
    levels: [
      '熬夜的人', '忘記卸妝的人', '小豬也有', '戴眼鏡的爺爺', '友善的怪獸',
      '跑完馬拉松', '演完舞台劇', '滾過泥巴的小豬', '冬眠醒來的怪獸', '忘了洗臉的爺爺',
    ],
    badge: '毛孔管理員',
    tags: '草莓鼻 黑頭 毛孔 鼻子 鑷子',
  },
  {
    id: 'lawn', cat: 'cut', name: '割草',
    desc: '推著割草機走，留下一條一條的草痕。',
    levels: [
      '池塘邊', '陽傘下', '大花園', '小果園', '彎彎步道',
      '迷宮花園', '雜草池塘', '颱風過後', '荒廢果園', '十年沒整理的迷宮',
    ],
    badge: '金牌園丁',
    tags: '草皮 草坪 除草 花園',
  },
  {
    id: 'soap', cat: 'cut', name: '切肥皂',
    desc: '刀子劃過去，小方塊一排一排掉下來。',
    levels: [
      '薄荷', '蜜桃', '薰衣草', '檸檬', '海鹽',
      '玫瑰果粒', '抹茶紅豆', '可可脆片', '星空', '彩虹千層',
    ],
    badge: '刀工了得',
    tags: 'ASMR 香皂 方塊 刀',
  },
];

export const gameById = (id) => GAMES.find((g) => g.id === id);
export const gamesIn = (cat) => GAMES.filter((g) => g.cat === cat);

export function searchGames(query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return GAMES;
  return GAMES.filter((g) => {
    const cat = CATEGORIES.find((c) => c.id === g.cat);
    const text = `${g.name} ${g.desc} ${g.tags} ${cat.name} ${g.levels.join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
