# 舒服多了

看不順眼的東西，在這裡弄到順眼為止。收集療癒小遊戲的網頁遊戲區，免登入、點了就玩，手機和電腦都可以。

**線上玩：https://s9891326.github.io/shu-fu-duo-le/**

| 分類 | 遊戲 |
|---|---|
| 刷洗 | 洗牙模擬器、洗車模擬器、高壓水槍洗地、洗地毯 |
| 排整齊 | 畫框扶正、書架排排站、磁磚轉正 |
| 剝一剝 | 泡泡紙、撕保護膜、拔粉刺 |
| 切一切 | 割草、切肥皂 |

每款 10 關，愈後面愈難，全部關卡一開始就能選。另外有 30 枚成就可以慢慢收集。

沒有計時、扣分或排名。清到差不多乾淨就會自動收尾，找不到剩下的地方可以按「哪裡還沒好？」。

這是紓壓用的小遊戲，不能代替治療。

## 在自己電腦上跑

純靜態網站，不用安裝或建置，只需要一個靜態伺服器（ES modules 不能直接用 `file://` 開）。

```
npm start
```

然後開 http://localhost:8137 。

## 新增一款遊戲

1. 寫 `games/<id>.js`，輸出兩個東西：
   - `needs(level)`：回傳這一關要用到的 `assets` 和 `tools` 圖檔
   - `default function (ctx)`：回傳 `{ draw, update, down, move, up, hint, cursor }`，用不到的可以省略
2. 放一張 400×300 的縮圖 `assets/thumbs/<id>.svg`
3. 在 `games/registry.js` 的 `GAMES` 加一筆，指定分類 `cat`、10 個關卡名稱 `levels` 和全破成就名稱 `badge`

大廳的分類、數量和搜尋會自己更新。要開新分類，就在同一個檔案的 `CATEGORIES` 加一筆；還沒有遊戲的分類不會顯示。

一步一步洗乾淨的遊戲，可以直接用 `js/core/cleaner.js`，參考 `games/patio.js`。

## 推上去之前

```
npm run stamp
```

改過 `js/`、`games/`、`css/` 就要執行。它會把每個檔案的內容雜湊寫進 HTML，玩家的瀏覽器才不會把新舊檔案混在一起用（混用時新關卡會打不開）。忘記執行的話 `npm test` 會擋下來。

## 測試

```
npm test
```

檢查遊戲清單、程式檔、素材和成就有沒有對上。

```
npm run play-all
```

用無頭 Chrome 把 120 關真的玩過一遍，並印出每關的遊戲時間，用來檢查難度曲線。新遊戲要在 `tests/autoplay.js` 加上玩法。

## 文件

- [規格書](docs/SPEC.md)
- [美術規範](docs/ART.md)：美術全部是 SVG，由 Claude Sonnet 5.6 繪製
