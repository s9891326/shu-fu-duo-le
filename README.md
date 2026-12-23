# 舒服多了

看不順眼的東西，在這裡弄到順眼為止。收集療癒小遊戲的網頁遊戲區，免登入、點了就玩，手機和電腦都可以。

**線上玩：https://s9891326.github.io/shu-fu-duo-le/**

| 分類 | 遊戲 |
|---|---|
| 刷洗 | 洗牙模擬器、洗車模擬器、高壓水槍洗地、洗地毯 |
| 排整齊 | 畫框扶正、書架排排站、磁磚轉正 |
| 剝一剝 | 泡泡紙、撕保護膜、拔粉刺 |
| 切一切 | 割草、切肥皂 |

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
3. 在 `games/registry.js` 的 `GAMES` 加一筆，指定分類 `cat`

大廳的分類、數量和搜尋會自己更新。要開新分類，就在同一個檔案的 `CATEGORIES` 加一筆；還沒有遊戲的分類不會顯示。

一步一步洗乾淨的遊戲，可以直接用 `js/core/cleaner.js`，參考 `games/patio.js`，大約 30 行就能做一款。

## 測試

```
npm test
```

檢查遊戲清單、程式檔和素材有沒有對上。`tests/autoplay.js` 可以在瀏覽器裡自動把一關玩完，用法寫在檔案開頭。

## 文件

- [規格書](docs/SPEC.md)
- [美術規範](docs/ART.md)：美術全部是 SVG，由 Claude Sonnet 5.6 繪製
