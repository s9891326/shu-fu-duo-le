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
    levels: ['咖啡喝太多', '糖果吃太多', '五年沒洗牙'],
    tags: '牙齒 牙醫 牙結石 刷牙 口腔',
  },
  {
    id: 'car', cat: 'clean', name: '洗車模擬器',
    desc: '沖泥巴、噴泡沫、沖乾淨、擦到發亮。',
    levels: ['紅色小車', '藍色廂型車', '黃色跑車'],
    tags: '汽車 泡沫 打蠟 水槍',
  },
  {
    id: 'patio', cat: 'clean', name: '高壓水槍洗地',
    desc: '一道一道沖掉青苔，看看底下是什麼花紋。',
    levels: ['石板庭院', '紅磚步道', '彩色磁磚'],
    tags: '地板 青苔 庭院 水柱 沖水',
  },
  {
    id: 'rug', cat: 'clean', name: '洗地毯',
    desc: '沖掉泥巴，刷出泡泡，再把髒水刮乾淨。',
    levels: ['波斯地毯', '大貓地毯', '花朵地毯'],
    tags: '毯子 刮水 清潔 泡泡',
  },
  {
    id: 'frames', cat: 'order', name: '畫框扶正',
    desc: '牆上的畫全歪了，一幅一幅轉回水平。',
    levels: ['玄關六幅', '客廳八幅', '畫廊十幅'],
    tags: '歪 水平 掛畫 旋轉',
  },
  {
    id: 'books', cat: 'order', name: '書架排排站',
    desc: '把書拖到對的位置，照高矮或深淺排好。',
    levels: ['照高矮排', '照深淺排', '兩層一起排'],
    tags: '書本 排序 整理 收納 顏色',
  },
  {
    id: 'tiles', cat: 'order', name: '磁磚轉正',
    desc: '貼錯方向的磁磚，點一下轉九十度。',
    levels: ['藍白花磚', '錦鯉池', '復古曲線'],
    tags: '拼圖 花磚 旋轉 對齊',
  },
  {
    id: 'bubble', cat: 'peel', name: '泡泡紙',
    desc: '一顆一顆按，或是直接滑過去。',
    levels: ['透明泡泡', '愛心泡泡', '彩虹泡泡'],
    tags: '氣泡紙 啵 按壓 包材',
  },
  {
    id: 'peel', cat: 'peel', name: '撕保護膜',
    desc: '新家電到貨，貼紙跟膜都由你來撕。',
    levels: ['新手機', '新電視', '新冰箱'],
    tags: '貼膜 貼紙 開箱 手機 電視 冰箱',
  },
  {
    id: 'pores', cat: 'peel', name: '拔粉刺',
    desc: '夾住往外拉，整條拔出來。卡通畫風。',
    levels: ['熬夜的人', '忘記卸妝的人', '小豬也有'],
    tags: '草莓鼻 黑頭 毛孔 鼻子 鑷子',
  },
  {
    id: 'lawn', cat: 'cut', name: '割草',
    desc: '推著割草機走，留下一條一條的草痕。',
    levels: ['池塘邊', '陽傘下', '大花園'],
    tags: '草皮 草坪 除草 花園',
  },
  {
    id: 'soap', cat: 'cut', name: '切肥皂',
    desc: '刀子劃過去，小方塊一排一排掉下來。',
    levels: ['薄荷三層', '蜜桃三層', '薰衣草三層'],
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
