# 出國試算小幫手

海外刷卡與 ATM 領現的匯率試算工具（純網頁版，不需 Python / Streamlit）。

- 用 VISA、Mastercard 的**官方匯率**試算，手續費和信用卡回饋率可以自己填
- 要對帳單前，用頁面下方的 **VISA / Mastercard 官方試算**連結精算求證

## 線上網址（GitHub Pages）

**https://mingjungcoie.github.io/exchange-rate/**

## 本機預覽

直接點兩下 `index.html` 就能開。

## 匯率怎麼更新

試算直接用 VISA、Mastercard 官網公布的數字，不另外修正。兩家每天各公布一次，由這台電腦上的 Claude 桌面版每天早上用 Chrome 各抓一次：

| 排程 | 台灣時間 | 會抓到哪一天的 |
|------|------|------|
| 更新 Mastercard 匯率 | 每天 4:30（Claude 會自動錯開，實際約 4:43） | 前一天的。Mastercard 當天的匯率，台灣隔天凌晨才公布 |
| 更新 VISA 匯率 | 每天 7:30 | 前一天的。VISA 早上 7:50 才更新，當天的要 8:00 以後才查得到 |

- 官網有新的就寫進 `rates.json` 並推上線，沒有就維持原本的。週末和部分假日官方不更新，數字會和前一天一樣。
- 電腦、Claude 桌面版和 Chrome 都要開著。錯過的話，下次打開 Claude 會補抓一次。
- 兩個排程的權限模式要設成 Auto（桌面版的 Scheduled → 點排程 → 鉛筆圖示）。不然會停下來等人按允許，後面幾天的更新也可能被跳過。
- 想馬上更新，跟 Claude 說「**更新匯率**」。

網頁打開、或從主畫面切回來時，會自動讀最新的 `rates.json`。連不上、或等超過 10 秒沒回應，就先用手機裡存的上一次匯率。

## 功能摘要

| 功能 | 說明 |
|------|------|
| 支援幣別 | USD、JPY、EUR、GBP、HKD、**SGD**、KRW、CNY、TWD（進頁面即顯示於選單） |
| VISA / Mastercard | 選這張卡是哪一家，直接用該家官網公布的匯率；ATM 提款也適用（PLUS 是 VISA、Cirrus 是 Mastercard） |
| 官網匯率 | 金額欄位右上角顯示官網公布的匯率（例如 1 USD = 33.008 TWD），位數和官網一樣，可以直接核對。計算用完整的匯率，算出來的金額才四捨五入到小數第 2 位 |
| 計算機 | 刷卡分頁的標價金額右邊。打好標價按折扣（9 折到 5 折，旁邊寫 10%～50% off），台幣馬上跟著變；也能加減乘除、好幾件一起加。折扣只算在剛打的那一件，要整筆打折先按「=」 |
| 更新匯率 | 讀最新的 `rates.json`。平常打開網頁就會自動讀，不用按 |
| 重新整理 | 強制重載整頁（給 iPhone 主畫面捷徑用，見下方） |
| 沒有網路也能用 | 連網打開過一次，網頁就會存在手機裡（匯率日期下面會寫「網頁存好囉，沒有網路也能用」）。之後連不上、或等 3 秒還打不開，就用存好的網頁和上次的匯率；字型會換成手機內建的 |
| 精算求證 | 連結 [Visa 試算](https://www.visa.com/en-us/personal/travel/exchange-rate-calculator)、[Mastercard 試算](https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html)。VISA 的頁面在台灣早上 8 點以前查當天會顯示成 1:1，把日期改成前一天就正常 |
| 刷卡 / ATM | 分頁試算，手機上兩個分頁同一列顯示 |
| 信用卡回饋 | 刷卡分頁填回饋率，直接算出扣掉回饋後的實際花費（回饋以不含手續費的消費金額計算） |

## iPhone「加入主畫面」更新說明

主畫面捷徑會**強快取**網頁，關掉再開有時仍是舊版，這是 iOS 正常現象，不是當機。

| 按鈕 | 用途 |
|------|------|
| ⭐ 更新匯率 | 只更新匯率數字 |
| 🔄 重新整理 | 網站改版、版面或功能要變新時使用 |

若按重新整理仍像舊版：刪除主畫面圖示 → 用 Safari 開官網 → 再「加入主畫面」。

### 佈署新版時建議（提高主畫面載入成功率）

1. 上傳變更的檔案到 GitHub  
2. 把 `index.html` 裡 `css/style.css?v=9`、`js/rates.js?v=9`、`js/app.js?v=9` 的 **`9` 改成 `10`**（三個都要改，下次再改 `11`…）；只更新 `rates.json` 不用改  
3. 推送後等 1～2 分鐘，在主畫面 App 按 **🔄 重新整理**

版本號**一定要改**：手機裡存了一份網頁，號碼沒變就會一直用存好的舊樣式和舊程式。忘了改的話，補改再推一次就好。

## 上傳到 GitHub

在這個資料夾裡執行：

```powershell
git add index.html css/style.css css/paper.jpg js/app.js js/rates.js sw.js rates.json icon.png README.md .gitignore .claude/skills/update-rates
git commit -m "說明你的變更摘要"
git push origin main
```

有使用 `.nojekyll` 時一併加入：

```powershell
git add .nojekyll
```

如果出現 `not a git repository`，代表這個資料夾還沒接上 GitHub，先執行一次（不會動到資料夾裡的檔案）：

```powershell
git init -b main
git remote add origin https://github.com/mingjungcoie/exchange-rate.git
git fetch origin
git reset origin/main
git config user.name "mingjungcoie"
git config user.email "84824186+mingjungcoie@users.noreply.github.com"
```

最後兩行是設定提交用的名字和 GitHub 隱私信箱，這樣不會公開自己的信箱。

## 開啟 GitHub Pages（只需做一次）

1. 打開 https://github.com/mingjungcoie/exchange-rate  
2. **Settings** → **Pages**  
3. **Source** 選 **Deploy from a branch**  
4. Branch 選 **main**，資料夾選 **/ (root)**  
5. 儲存後等 1～2 分鐘，網址就會生效  

## 檔案說明

| 檔案 | 用途 |
|------|------|
| `index.html` | 主畫面、分頁、官方連結區、`?v=` 版本參數 |
| `css/style.css` | 版面樣式（旅行手帳風：格紋紙、插畫、黃色紙條；顏色都在檔案最上面） |
| `css/paper.jpg` | 底紙的皺褶紋理 |
| `js/rates.js` | 匯率的讀取與快取、支援幣別清單 |
| `js/app.js` | 試算邏輯、計算機、更新匯率、重新整理 |
| `sw.js` | 把網頁存在手機裡，沒有網路也能打開。網頁多用了新的檔案時，要加進裡面的 `FILES` |
| `rates.json` | VISA、Mastercard 官方匯率（每天早上由 Claude 更新，不要手改） |
| `.claude/skills/update-rates` | 給 Claude 用的「更新匯率」步驟和程式 |
| `icon.png` | 瀏覽器分頁與 iPhone 主畫面的兔子圖示 |
| `README.md` | 本說明 |
