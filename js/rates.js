// 匯率的來源與存取。
// 用一般 <script> 載入（不用 module），這樣直接點兩下 index.html 也能用；要排在 app.js 前面。
const RATES_API_URL = "https://open.er-api.com/v6/latest/TWD";
const STORAGE_KEY = "exchange_rate_cache";
const FETCH_TIMEOUT_MS = 10000;
const CURRENCY_CODES = ["USD", "JPY", "EUR", "GBP", "HKD", "SGD", "KRW", "CNY"];
const SUPPORTED_CURRENCIES = [...CURRENCY_CODES, "TWD"];
const CURRENCY_NAMES = {
  USD: "美元",
  JPY: "日圓",
  EUR: "歐元",
  GBP: "英鎊",
  HKD: "港幣",
  SGD: "新加坡幣",
  KRW: "韓元",
  CNY: "人民幣",
  TWD: "台幣",
};

function formatDateTime(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

// 在國外常遇到「連得上、但一直等不到回應」的網路，等太久就放棄，先用手上的匯率
async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${url} 回應異常 (${response.status})`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// API 給的是「1 台幣換多少外幣」，換算成「1 外幣等於多少台幣」。
// 不先四捨五入：韓元只有 0.02 幾，取到小數 4 位就會差到 0.1% 以上。
function processApiRates(apiRates) {
  const processed = {};
  for (const code of CURRENCY_CODES) {
    if (apiRates[code]) {
      processed[code] = 1 / apiRates[code];
    }
  }
  processed.TWD = 1.0;
  return processed;
}

async function fetchRatesFromApi() {
  const data = await fetchJson(RATES_API_URL);
  if (data.result !== "success") {
    throw new Error("API 回傳失敗");
  }
  return {
    last_updated: formatDateTime(new Date(data.time_last_update_unix * 1000)),
    next_update: data.time_next_update_unix * 1000,
    rates: processApiRates(data.rates),
  };
}

async function fetchRatesFromFile() {
  // 直接點兩下開啟時（file://），瀏覽器不准網頁讀旁邊的檔案
  if (location.protocol === "file:") {
    throw new Error("無法讀取 rates.json");
  }
  const data = await fetchJson("rates.json");
  const rates = { ...data.rates, TWD: 1.0 };
  return {
    last_updated: data.last_updated || "未知",
    rates,
  };
}

// 匯率來源一天更新一次；過了下次更新時間（或沒有記錄）就算過期。
function isStale(payload) {
  return !(Date.now() < payload.next_update);
}

function loadCachedRates() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.rates || Object.keys(data.rates).length === 0) return null;
    data.rates.TWD = 1.0;
    return data;
  } catch {
    return null;
  }
}

function saveCachedRates(payload) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // 瀏覽器不讓存就算了，下次開啟再重新抓
  }
}

function sortedCurrencies() {
  return [...SUPPORTED_CURRENCIES].sort();
}
