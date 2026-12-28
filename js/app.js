// 匯率的讀取與存取在 rates.js，index.html 會先載入它。

const DEFAULT_SELECTS = {
  cardBuy: "JPY",
  cardPay: "TWD",
  atmGet: "JPY",
  atmAcc: "USD",
};

// 官網試算頁把匯率顯示到小數第幾位，這裡就顯示到第幾位，兩邊才能直接核對
const RATE_DECIMALS = { visa: 6, mastercard: 7 };

const state = {
  rates: null, // rates.json 的內容，例如 rates.visa.rates.JPY.TWD 是 1 日圓換多少台幣
  offline: false,
  saved: false, // 網頁已經存在手機裡，沒有網路也打得開
};

const els = {
  appMain: document.getElementById("app-main"),
  emptyState: document.getElementById("empty-state"),
  lastUpdate: document.getElementById("last-update"),
  btnUpdate: document.getElementById("btn-update"),
  btnUpdateText: document.querySelector("#btn-update span"),
  btnReload: document.getElementById("btn-reload"),
  toast: document.getElementById("toast"),
  tabs: document.querySelectorAll(".tab"),
  panels: document.querySelectorAll(".panel"),
  numberInputs: document.querySelectorAll('input[type="number"]'),
  cardBuy: document.getElementById("card-buy"),
  cardPay: document.getElementById("card-pay"),
  cardRateLine: document.getElementById("card-rate"),
  cardAmount: document.getElementById("card-amount"),
  cardAmountUnit: document.getElementById("card-amount-unit"),
  calcToggle: document.getElementById("calc-toggle"),
  calc: document.getElementById("calc"),
  calcFormula: document.getElementById("calc-formula"),
  cardNetwork: document.getElementById("card-network"),
  cardNote: document.querySelector("#panel-card .note"),
  cardTotalLabel: document.getElementById("card-total-label"),
  cardTotal: document.getElementById("card-total"),
  cardRewardDetail: document.getElementById("card-reward-detail"),
  cardDetail: document.getElementById("card-detail"),
  atmGet: document.getElementById("atm-get"),
  atmAcc: document.getElementById("atm-acc"),
  atmRateLine: document.getElementById("atm-rate"),
  atmAmountUnit: document.getElementById("atm-amount-unit"),
  atmNetwork: document.getElementById("atm-network"),
  atmFixUnit: document.getElementById("atm-fix-unit"),
  atmTotal: document.getElementById("atm-total"),
  atmDetail: document.getElementById("atm-detail"),
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function formatNumber(n) {
  return n.toLocaleString("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function numberFrom(id) {
  return Number(document.getElementById(id).value) || 0;
}

/** 這張卡把 1 單位的 from 換成多少 to，直接用官網公布的數字。缺匯率時 rate 是 undefined，畫面會顯示「—」 */
function cardRate(networkEl, from, to) {
  if (from === to) return { rate: 1, label: "不用換匯", rateLine: "" };
  const network = networkEl.querySelector("input:checked").value;
  const rate = state.rates[network].rates[from]?.[to];
  const shown = rate?.toLocaleString("zh-TW", { maximumFractionDigits: RATE_DECIMALS[network] });
  return {
    rate,
    label: `${NETWORK_NAMES[network]} 匯率換算`,
    rateLine: shown ? `1\u00a0${from} = ${shown}\u00a0${to}` : "",
  };
}

function fillSelect(select, currencies, preferred) {
  select.innerHTML = "";
  for (const code of currencies) {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = `${code} ${CURRENCY_NAMES[code]}`;
    select.appendChild(opt);
  }
  if (preferred && currencies.includes(preferred)) {
    select.value = preferred;
  }
}

/** 選單本身是透明的，蓋在大字代碼上面；選了什麼要自己寫到大字上，插圖也換成那裡的地標 */
function showCurrency(select) {
  const box = select.closest(".code");
  document.getElementById(`${select.id}-place`).setAttribute("href", `#place-${select.value}`);
  box.querySelector(".code-value").textContent = select.value;
  box.querySelector(".code-name").textContent = CURRENCY_NAMES[select.value];
}

function showResult(totalEl, detailEl, { from, to, base, baseLabel, total, reward = 0 }) {
  const number = Number.isFinite(total) ? formatNumber(round2(round2(total) - round2(reward))) : "—";
  totalEl.style.setProperty("--chars", number.length); // 位數越多字越小，見 style.css 的 .total
  totalEl.querySelector(".total-number").textContent = number;
  totalEl.querySelector(".total-unit").textContent = to;

  if (!Number.isFinite(total)) {
    detailEl.textContent = `目前沒有 ${from} 換 ${to} 的匯率，請晚點再更新一次`;
    return;
  }

  // 用四捨五入後的數字相減，明細兩個數字加起來才會剛好等於總額
  const fee = round2(round2(total) - round2(base));
  const sign = fee < 0 ? "−" : "＋";
  // \u00a0 是不能換行的空白：畫面太窄時只會斷在「＋」後面，數字不會單獨掉到下一行
  detailEl.textContent = `${baseLabel}\u00a0${formatNumber(round2(base))}\u00a0${sign} 手續費\u00a0${formatNumber(Math.abs(fee))}`;
}

function updateMeta() {
  // 日期用斜線、卡別和日期之間用不能換行的空白，窄螢幕換行時才不會拆開
  const visa = state.rates.visa.date.replaceAll("-", "/");
  const mastercard = state.rates.mastercard.date.replaceAll("-", "/");
  const dates = visa === mastercard
    ? `VISA、Mastercard 官方匯率：${visa}`
    : `官方匯率：VISA\u00a0${visa}、Mastercard\u00a0${mastercard}`;
  let note = "";
  if (state.offline) note = "\n目前連不上網站，先用上次的匯率";
  else if (state.saved) note = "\n網頁存好囉，沒有網路也能用";
  els.lastUpdate.textContent = dates + note;
}

function showRates() {
  updateMeta();
  els.appMain.classList.remove("hidden");
  els.emptyState.classList.add("hidden");
  recalcAll();
}

function recalcCard() {
  const buy = els.cardBuy.value;
  const pay = els.cardPay.value;
  const { rate, label, rateLine } = cardRate(els.cardNetwork, buy, pay);
  const base = numberFrom("card-amount") * rate;
  const bill = base * (1 + numberFrom("card-markup") / 100);
  // 銀行的回饋條款多半排除手續費，所以用不含手續費的消費金額來算；算出負數就當作沒有回饋
  const reward = Math.max(0, base * (numberFrom("card-reward") / 100));

  els.cardRateLine.textContent = rateLine;
  els.cardAmountUnit.textContent = buy;
  els.cardTotalLabel.textContent = reward > 0 ? "扣掉回饋後的實際花費" : "預計帳單金額";
  els.cardRewardDetail.textContent = reward > 0
    ? `預計帳單\u00a0${formatNumber(round2(bill))}\u00a0− 回饋\u00a0${formatNumber(round2(reward))}`
    : "";
  showResult(els.cardTotal, els.cardDetail, { from: buy, to: pay, base, baseLabel: label, total: bill, reward });
}

function recalcAtm() {
  const get = els.atmGet.value;
  const acc = els.atmAcc.value;
  const { rate, label, rateLine } = cardRate(els.atmNetwork, get, acc);
  const base = numberFrom("atm-amount") * rate;
  const total = base * (1 + numberFrom("atm-pct") / 100) + numberFrom("atm-fix");

  els.atmRateLine.textContent = rateLine;
  els.atmAmountUnit.textContent = get;
  els.atmFixUnit.textContent = acc;
  showResult(els.atmTotal, els.atmDetail, { from: get, to: acc, base, baseLabel: label, total });
}

function recalcAll() {
  [els.cardBuy, els.cardPay, els.atmGet, els.atmAcc].forEach(showCurrency);
  if (!state.rates) return;
  recalcCard();
  recalcAtm();
}

// 幣別選單只在開啟時建立一次，之後更新匯率不會動到已經選好的幣別
function initCurrencySelects() {
  const currencies = sortedCurrencies();
  fillSelect(els.cardBuy, currencies, DEFAULT_SELECTS.cardBuy);
  fillSelect(els.cardPay, currencies, DEFAULT_SELECTS.cardPay);
  fillSelect(els.atmGet, currencies, DEFAULT_SELECTS.atmGet);
  fillSelect(els.atmAcc, currencies, DEFAULT_SELECTS.atmAcc);
}

/** 讀最新的 rates.json；讀不到就繼續用手上的 */
async function updateRates() {
  try {
    state.rates = await fetchRates();
    state.offline = false;
    saveCache(state.rates);
  } catch (err) {
    console.warn("讀不到 rates.json", err);
    state.offline = true;
  }
  if (state.rates) showRates();
  else els.emptyState.textContent = "連不上網站，請檢查網路後再按「更新匯率」。";
}

async function onUpdateClick() {
  const before = JSON.stringify(state.rates);
  const text = els.btnUpdateText.textContent;
  els.btnUpdate.disabled = true;
  els.btnUpdateText.textContent = "等等我喔⋯⋯";
  await updateRates();
  els.btnUpdate.disabled = false;
  els.btnUpdateText.textContent = text;

  if (!state.offline) showToast(JSON.stringify(state.rates) === before ? "已經是最新的匯率囉！" : "好囉～匯率更新完成！");
  else if (state.rates) showToast("連不上網站，先用上次的匯率");
}

function initTabs() {
  els.tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      els.tabs.forEach((t) => {
        t.classList.toggle("active", t === tab);
        t.setAttribute("aria-selected", String(t === tab));
      });
      els.panels.forEach((p) => p.classList.toggle("active", p.id === `panel-${target}`));
    });
  });
}

function bindInputs() {
  els.numberInputs.forEach((input) => {
    input.addEventListener("input", recalcAll);
    // 打完金額直接滾滑鼠滾輪，瀏覽器會把數字加減 1；先離開輸入框就不會誤改
    input.addEventListener("wheel", () => input.blur(), { passive: true });
  });
  [els.cardBuy, els.cardPay, els.cardNetwork, els.atmGet, els.atmAcc, els.atmNetwork].forEach((el) => {
    el.addEventListener("change", recalcAll);
  });
}

// ---------- 計算機：打折、好幾件一起加，算出來的數字直接放進標價金額 ----------

// 算式拆成一段一段存。「5990 打7折 + 1500」是兩段：
// { operator: "", digits: "5990", percent: false, discounts: [7] } 和 { operator: "+", digits: "1500", … }
const calc = {
  parts: [],
  done: true, // 已經算完：再按數字是重新打，按加減乘除或折扣是拿算好的金額接著算
};

function newPart(operator, digits) {
  return { operator, digits, percent: false, discounts: [] };
}

/** 先乘除後加減。「− 15%」「+ 10%」和手機內建的計算機一樣，是減掉、加上前面金額的 15%、10% */
function calculate(parts) {
  let sum = 0;
  let term = NaN; // 還沒打數字
  for (const { operator, digits, percent, discounts } of parts) {
    if (!digits) break; // 按了加減乘除，後面還沒打數字
    let number = discounts.reduce((price, discount) => (price * discount) / 10, Number(digits));
    if (percent) number /= 100;
    if (operator === "×") term *= number;
    else if (operator === "÷") term /= number;
    else if (!operator) term = number;
    else {
      sum += term;
      if (percent) number *= sum;
      term = operator === "−" ? -number : number;
    }
  }
  const result = sum + term;
  return Math.abs(result) < 1e12 ? round2(result) : NaN; // 除以 0，或大到不像價錢，就當作算不出來
}

/** 算式的文字，例如「= 5,990 打7折 + 1,500」 */
function formulaText(parts) {
  let text = "";
  parts.forEach(({ operator, digits, percent, discounts }, i) => {
    // 「− 15%」減的是前面全部的 15%，前面不只一個數字時用括號框起來
    if (percent && i > 1 && "+−".includes(operator)) text = `(${text})`;
    if (operator) text += ` ${operator} `;
    text += digits.replace(/^\d+/, (integer) => Number(integer).toLocaleString("zh-TW"));
    if (percent) text += "%";
    for (const discount of discounts) text += ` 打${discount}折`;
  });
  return `= ${text}`;
}

/** 從標價金額目前的數字開始 */
function startCalculation() {
  const amount = numberFrom("card-amount");
  calc.parts = amount ? [newPart("", String(amount))] : [];
  calc.done = true;
  els.calcFormula.textContent = "先打標價，再按折扣";
}

function showCalculation() {
  const result = calculate(calc.parts);
  els.cardAmount.value = Number.isFinite(result) ? result : "";
  if (calc.parts.length) {
    els.calcFormula.textContent = formulaText(calc.parts);
    els.calcFormula.scrollLeft = els.calcFormula.scrollWidth; // 算式太長時，看得到剛打的那一段
  } else {
    startCalculation();
  }
  recalcAll();
}

function typeDigits(part, key) {
  if (key === "." && part.digits.includes(".")) return;
  if (part.digits.length + key.length > 12) return;
  part.digits = (part.digits + key).replace(/^0+(?=\d)/, "").replace(/^\./, "0.");
}

function eraseOne(part) {
  if (part.discounts.length) part.discounts.pop();
  else if (part.percent) part.percent = false;
  else part.digits = part.digits.slice(0, -1);
  if (!part.digits && !part.operator) calc.parts.pop();
}

function pressKey(key) {
  const isNumber = /^[\d.]+$/.test(key);
  if (calc.done && key !== "⌫" && key !== "=") {
    const result = calculate(calc.parts);
    calc.parts = isNumber || Number.isNaN(result) ? [] : [newPart("", String(result))];
  }
  calc.done = key === "=";

  const last = calc.parts[calc.parts.length - 1];
  const waiting = last && !last.digits; // 剛按了加減乘除，還沒打數字
  if (isNumber) {
    // 打完折扣或 % 又按數字，就是在打下一件的標價
    if (!last || last.percent || last.discounts.length) calc.parts = [newPart("", "")];
    typeDigits(calc.parts[calc.parts.length - 1], key);
  } else if (key === "C") {
    calc.parts = [];
  } else if (waiting && (key === "⌫" || key === "=")) {
    calc.parts.pop();
  } else if (key === "⌫") {
    if (last) eraseOne(last);
  } else if (waiting) {
    if ("+−×÷".includes(key)) last.operator = key; // 按錯符號，再按一個就換掉
  } else if (last && key === "%") {
    last.percent = true;
  } else if (last && key.endsWith("折")) {
    last.discounts.push(parseInt(key, 10));
  } else if (last && key !== "=") {
    calc.parts.push(newPart(key, ""));
  }
  showCalculation();
}

function toggleCalculator() {
  const opening = !els.calc.classList.toggle("hidden");
  els.calcToggle.setAttribute("aria-expanded", String(opening));
  els.cardAmount.inputMode = opening ? "none" : "decimal"; // 計算機開著時，點金額不要再跳出手機鍵盤
  els.cardAmount.blur();
  if (!opening) return;
  startCalculation();
  // 往下捲到按鍵和黃色紙條上的結果都看得到
  for (const el of [els.calc, els.cardNote]) el.scrollIntoView({ block: "nearest" });
}

function initCalculator() {
  els.calcToggle.addEventListener("click", toggleCalculator);
  els.calc.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button) pressKey(button.dataset.key);
  });
  els.calc.addEventListener("touchstart", () => {}, { passive: true }); // iPhone 要有這行，按鍵按下去才會變色
  els.cardAmount.addEventListener("input", startCalculation);
}

/** 強制重新載入頁面（略過 iOS 主畫面捷徑的快取） */
function reloadPageFresh() {
  const url = new URL(window.location.href);
  url.searchParams.set("_", String(Date.now()));
  window.location.replace(url.href);
}

/** 把整個網頁存一份在手機裡，沒有網路也打得開，見 sw.js */
async function saveForOffline(version) {
  try {
    await navigator.serviceWorker.register(`sw.js${version}`);
    await navigator.serviceWorker.ready;
    state.saved = true;
    if (state.rates) updateMeta();
  } catch (err) {
    console.warn("沒辦法把網頁存起來", err); // 直接點兩下開啟、或瀏覽器不支援
  }
}

// 從主畫面切回來時網頁不會重新載入，要自己看有沒有新的匯率
function refreshOnReturn() {
  if (!document.hidden) updateRates();
}

els.btnReload.addEventListener("click", reloadPageFresh);

// 手機可能還留著舊版網頁，卻載到這支新程式；或網路不穩，rates.js 沒載到。
// 這時重新載入一次，換成完整的新版網頁；一分鐘內不重複，避免一直重載。
const pageIsComplete = typeof loadCache === "function" && Object.values(els).every((el) => el !== null);
if (pageIsComplete) {
  els.btnUpdate.addEventListener("click", onUpdateClick);
  document.addEventListener("visibilitychange", refreshOnReturn);
  initTabs();
  bindInputs();
  initCalculator();
  initCurrencySelects();
  recalcAll();
  state.rates = loadCache(); // 先用手機裡存的，畫面馬上出來，再去讀最新的
  if (state.rates) showRates();
  updateRates();
  saveForOffline(new URL(document.currentScript.src).search); // 和這支程式一樣的 ?v=數字
} else {
  const lastReload = Number(new URLSearchParams(window.location.search).get("_")) || 0;
  if (Date.now() - lastReload > 60000) {
    reloadPageFresh();
  } else {
    els.emptyState.textContent = "網頁沒有載入完整，請過一下再按「重新整理」。";
  }
}
