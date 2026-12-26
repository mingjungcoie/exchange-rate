---
name: update-rates
description: 更新出國試算小幫手的 VISA、Mastercard 官方匯率（rates.json）並推上線。使用者說「更新匯率」「匯率更新一下」「抓最新的官方匯率」，或每天早上的排程要更新匯率時使用。
---

# 更新官方匯率

VISA、Mastercard 每天各公布一次匯率。官網不讓程式直接查，要用使用者自己的 Chrome（Claude in Chrome）打開試算頁，用網頁自己的查詢抓。官網有新的就更新，沒有就維持原本的；數字原樣使用，不另外修正。

每天早上的排程一次只更新一家；使用者說「更新匯率」就兩家都更新。

1. 用 ToolSearch 載入 `select:mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__tabs_close_mcp`，再用 `navigate`（`newTab: true`）打開要更新的那家：
   - VISA：https://www.visa.com/en-us/personal/travel/exchange-rate-calculator
   - Mastercard：https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html

   Cookie 視窗不影響查詢，不用按。Chrome 沒連上時，用 PowerShell 執行 `Start-Process chrome`，等 15 秒再試一次。出現真人驗證就停下來，不要想辦法繞過。

2. 在那個分頁執行 [fetch-official.js](fetch-official.js) 的全部內容（`javascript_tool`）。結果是 11 行文字：第一行是哪一家和日期，最後一行是檢查碼。

3. 把結果存成暫存檔（放 scratchpad，一行一筆，一個字都不要改），在專案資料夾執行（兩家一起更新就放兩個檔案）：

   ```
   node .claude/skills/update-rates/save-rates.js --push <結果檔>
   ```

   它會核對檢查碼、確認 72 組匯率都在、和市場匯率比對。有新的才寫進 `rates.json`、推到 `main`，再等正式網站換好；沒有新的就什麼都不做。只會提交 `rates.json`，不用改 `?v=` 版本號。

4. 關掉自己開的分頁，用一兩句話回報：有沒有更新、匯率日期、1 日圓等於多少台幣。使用者切回網頁就會看到新的，不用重新整理。

## 失敗的時候

- 維持原本的匯率就好，把原因寫清楚。不要手改 `rates.json`、不要放寬檢查、不要改用別的方式推。
- 檢查碼不對：多半是存檔時抄錯，重存一次。日期不一致、或和市場匯率差太多：重抓一次，還是一樣就停下來。
- 說「這台電腦和 GitHub 的版本不同」：還有別的修改沒整理好，留給使用者決定。

## 官網的更新時間（2026-12-26 查證）

- VISA：工作日台灣 07:50 更新，當天的日期要 08:00 以後才查得到，更早查只會拿到前一天的（官網會直接顯示 1:1，那不是真的匯率）。
- Mastercard：當天的匯率在台灣隔天凌晨 2:30 以前公布，所以抓到的日期會比台灣早一天。
- 週末和部分假日不更新，日期會往前走，數字不變。
