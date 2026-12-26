// 在 VISA 或 Mastercard 官網的匯率試算頁執行，抓 9 種幣別互換的最新官方匯率，約 10 秒。
// 用的是官網試算表單自己的查詢；兩個網站用同一份，不用改內容。
const CODES = ["USD", "JPY", "EUR", "GBP", "HKD", "SGD", "KRW", "CNY", "TWD"];
const isVisa = location.hostname.endsWith("visa.com");
const run = Date.now(); // 兩家官網都會把查詢結果快取好幾個小時，每次帶不同的 t 才不會拿到舊的

async function official(day, from, to) {
  const [y, m, d] = day.split("-");
  const url = isVisa
    ? "/en-us/api/currency-exchange?" + new URLSearchParams({ amount: 1000000, fee: 0, utcConvertedDate: `${m}/${d}/${y}`, exchangedate: `${m}/${d}/${y}`, fromCurr: from, toCurr: to, t: run })
    : "/marketingservices/public/mccom-services/currency-conversions/conversion-rates?" + new URLSearchParams({ exchange_date: day, transaction_currency: from, cardholder_billing_currency: to, bank_fee: 0, transaction_amount: 1, t: run });
  const { originalValues, data } = await (await fetch(url)).json();
  // Mastercard 當天的匯率還沒公布時會給前一天的，所以日期要看它回傳的 fxDate
  return isVisa ? { date: day, rate: Number(originalValues?.fxRateVisa) } : { date: data?.fxDate, rate: Number(data?.conversionRate) };
}

// 從今天往回找第一個查得到的日期（VISA 當天的匯率，台灣早上 8 點以後才查得到）
let day, latest;
for (let back = 0; back < 5 && !(latest?.rate > 0); back++) {
  day = new Date(run - back * 86400000).toLocaleDateString("sv-SE");
  latest = await official(day, "JPY", "TWD");
}
if (!(latest.rate > 0)) throw new Error("最近 5 天都查不到匯率");

const lines = [`${isVisa ? "visa" : "mastercard"} ${latest.date}`];
for (const from of CODES) {
  const others = CODES.filter((to) => to !== from);
  const results = await Promise.all(others.map((to) => official(day, from, to)));
  if (results.some(({ date, rate }) => date !== latest.date || !(rate > 0))) throw new Error(`${from} 的匯率有缺，或不是 ${latest.date} 的，過幾分鐘再抓一次`);
  lines.push(`${from} ${others.map((to, i) => `${to}=${results[i].rate}`).join(" ")}`);
}
// 檢查碼：存成檔案時只要抄錯一個字，save-rates.js 就會發現
const check = [...lines.join("\n")].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
[...lines, `check ${check}`]
