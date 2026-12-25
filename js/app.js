// 匯率的讀取與存取在 rates.js，index.html 會先載入它。

const DEFAULT_SELECTS = {
  cardBuy: "JPY",
  cardPay: "TWD",
  atmGet: "JPY",
  atmAcc: "USD",
};

const state = {
  rates: null,
  lastUpdate: "",
  nextUpdate: 0,
  offline: false,
};

const els = {
  themeColor: document.querySelector('meta[name="theme-color"]'),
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
  cardAmountUnit: document.getElementById("card-amount-unit"),
  cardTotalLabel: document.getElementById("card-total-label"),
  cardTotal: document.getElementById("card-total"),
  cardRewardDetail: document.getElementById("card-reward-detail"),
  cardDetail: document.getElementById("card-detail"),
  atmGet: document.getElementById("atm-get"),
  atmAcc: document.getElementById("atm-acc"),
  atmAmountUnit: document.getElementById("atm-amount-unit"),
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

/** 1 單位的 from 等於多少 to。缺匯率時會是 NaN，畫面顯示「—」，不拿錯的數字充數 */
function rateBetween(from, to) {
  return state.rates[from] / state.rates[to];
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

/** 選單本身是透明的，蓋在大字代碼上面；選了什麼要自己寫到大字上 */
function showCurrency(select) {
  const box = select.closest(".code");
  box.querySelector(".code-value").textContent = select.value;
  box.querySelector(".code-name").textContent = CURRENCY_NAMES[select.value];
}

function showResult(totalEl, detailEl, { from, to, base, total, reward = 0, feeLabel }) {
  const number = Number.isFinite(total) ? formatNumber(round2(round2(total) - round2(reward))) : "—";
  totalEl.style.setProperty("--chars", number.length); // 位數越多字越小，見 style.css 的 .total
  totalEl.querySelector(".total-number").textContent = number;
  totalEl.querySelector(".total-unit").textContent = to;

  if (!Number.isFinite(total)) {
    const missing = [from, to].filter((code) => !state.rates[code]);
    detailEl.textContent = `目前沒有 ${missing.join("、")} 的匯率，請晚點再更新一次`;
    return;
  }

  // 用四捨五入後的數字相減，明細兩個數字加起來才會剛好等於總額
  const fee = round2(round2(total) - round2(base));
  const sign = fee < 0 ? "−" : "＋";
  // \u00a0 是不能換行的空白：畫面太窄時只會斷在「＋」後面，數字不會單獨掉到下一行
  detailEl.textContent = `中間價換算\u00a0${formatNumber(round2(base))}\u00a0${sign} ${feeLabel}\u00a0${formatNumber(Math.abs(fee))}`;
}

function setAppVisible(hasRates) {
  els.appMain.classList.toggle("hidden", !hasRates);
  els.emptyState.classList.toggle("hidden", hasRates);
}

function updateMeta() {
  const note = state.offline ? "（目前連不上匯率來源，可能不是最新）" : "";
  els.lastUpdate.textContent = `匯率基準最後更新：${state.lastUpdate.slice(0, 16)}${note}`;
}

function applyRates(payload) {
  state.rates = payload.rates;
  state.lastUpdate = payload.last_updated;
  state.nextUpdate = payload.next_update;
  updateMeta();

  setAppVisible(true);
  recalcAll();
}

function recalcCard() {
  const buy = els.cardBuy.value;
  const pay = els.cardPay.value;
  const adj = numberFrom("card-adj");
  const base = numberFrom("card-amount") * rateBetween(buy, pay);
  const bill = base * (1 + (numberFrom("card-markup") + adj) / 100);
  // 銀行的回饋條款多半排除手續費，所以用不含手續費的消費金額來算；算出負數就當作沒有回饋
  const reward = Math.max(0, base * (1 + adj / 100) * (numberFrom("card-reward") / 100));

  els.cardAmountUnit.textContent = buy;
  els.cardTotalLabel.textContent = reward > 0 ? "扣掉回饋後的實際花費" : "預計帳單金額";
  els.cardRewardDetail.textContent = reward > 0
    ? `預計帳單\u00a0${formatNumber(round2(bill))}\u00a0− 回饋\u00a0${formatNumber(round2(reward))}`
    : "";
  showResult(els.cardTotal, els.cardDetail, { from: buy, to: pay, base, total: bill, reward, feeLabel: "手續費與微調" });
}

function recalcAtm() {
  const get = els.atmGet.value;
  const acc = els.atmAcc.value;
  const base = numberFrom("atm-amount") * rateBetween(get, acc);
  const total = base * (1 + numberFrom("atm-adj") / 100) * (1 + numberFrom("atm-pct") / 100) + numberFrom("atm-fix");

  els.atmAmountUnit.textContent = get;
  els.atmFixUnit.textContent = acc;
  showResult(els.atmTotal, els.atmDetail, { from: get, to: acc, base, total, feeLabel: "加價與手續費" });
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

async function loadInitialRates() {
  const cached = loadCachedRates();
  if (cached) {
    applyRates(cached);
    if (!isStale(cached)) return;
  }

  // 第一次來，或存過的匯率過期了：先用手上較新的一份頂著，同時去抓最新的
  const fromFile = await fetchRatesFromFile().catch(() => null);
  if (fromFile) {
    const newer = cached && cached.last_updated >= fromFile.last_updated ? cached : fromFile;
    applyRates({ ...newer, rates: { ...fromFile.rates, ...newer.rates } }); // 舊紀錄缺的幣別用 rates.json 補齊
  }
  await updateRatesFromApi({ auto: true });
}

async function updateRatesFromApi({ auto = false } = {}) {
  els.btnUpdate.disabled = true;
  const prev = els.btnUpdateText.textContent;
  els.btnUpdateText.textContent = "等等我喔⋯⋯";
  try {
    const payload = await fetchRatesFromApi();
    saveCachedRates(payload);
    state.offline = false;
    applyRates(payload);
    if (!auto) showToast("好囉～匯率更新完成！");
  } catch (err) {
    console.warn("匯率更新失敗", err);
    state.offline = true;
    if (state.rates) {
      updateMeta();
      showToast(`連不上匯率來源，先用 ${state.lastUpdate.slice(0, 10)} 的匯率`);
    } else {
      els.emptyState.textContent = "連不上匯率來源，請檢查網路後再按「更新匯率」。";
    }
  } finally {
    els.btnUpdate.disabled = false;
    els.btnUpdateText.textContent = prev;
  }
}

function initTabs() {
  els.tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      // 整頁的天空顏色跟著分頁換（見 style.css），手機最上方的狀態列也一起換
      document.body.dataset.tab = target;
      els.themeColor.content = getComputedStyle(document.body).getPropertyValue("--sky").trim();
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
  [els.cardBuy, els.cardPay, els.atmGet, els.atmAcc].forEach((el) => {
    el.addEventListener("change", recalcAll);
  });
}

/** 強制重新載入頁面（略過 iOS 主畫面捷徑的快取） */
function reloadPageFresh() {
  const url = new URL(window.location.href);
  url.searchParams.set("_", String(Date.now()));
  window.location.replace(url.href);
}

// 從主畫面切回來時網頁不會重新載入，匯率過期了要自己再抓一次
function refreshIfStale() {
  if (document.hidden || !state.rates || els.btnUpdate.disabled) return;
  if (isStale({ next_update: state.nextUpdate })) updateRatesFromApi({ auto: true });
}

els.btnReload.addEventListener("click", reloadPageFresh);

// 手機可能還留著舊版網頁，卻載到這支新程式；或網路不穩，rates.js 沒載到。
// 這時重新載入一次，換成完整的新版網頁；一分鐘內不重複，避免一直重載。
const pageIsComplete = typeof loadCachedRates === "function" && Object.values(els).every((el) => el !== null);
if (pageIsComplete) {
  els.btnUpdate.addEventListener("click", () => updateRatesFromApi());
  document.addEventListener("visibilitychange", refreshIfStale);
  initTabs();
  bindInputs();
  initCurrencySelects();
  recalcAll();
  loadInitialRates();
} else {
  const lastReload = Number(new URLSearchParams(window.location.search).get("_")) || 0;
  if (Date.now() - lastReload > 60000) {
    reloadPageFresh();
  } else {
    els.emptyState.textContent = "網頁沒有載入完整，請過一下再按「重新整理」。";
  }
}
