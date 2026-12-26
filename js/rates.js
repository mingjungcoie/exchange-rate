// 匯率的讀取與存取。
// 用一般 <script> 載入（不用 module），這樣直接點兩下 index.html 也能用；要排在 app.js 前面。
//
// 匯率只有一個來源：rates.json，裡面是 VISA、Mastercard 官網公布的匯率，原樣使用、不另外修正。
// 網頁不能直接向兩家官網查，由 Claude 每天早上各抓一次，見 .claude/skills/update-rates。

// 直接點兩下開啟時（file://），瀏覽器不准網頁讀旁邊的檔案，改讀線上那一份
const RATES_URL = location.protocol === "file:" ? "https://mingjungcoie.github.io/exchange-rate/rates.json" : "rates.json";
const STORAGE_KEY = "official_rate_cache";
const FETCH_TIMEOUT_MS = 10000;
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
const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_NAMES);
const NETWORK_NAMES = {
  visa: "VISA",
  mastercard: "Mastercard",
};

function isComplete(data) {
  return Object.keys(NETWORK_NAMES).every((network) => data?.[network]?.date && data[network].rates);
}

async function fetchRates() {
  // 在國外常遇到「連得上、但一直等不到回應」的網路，等太久就放棄，先用手上的匯率
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    // no-cache：每次都向網站確認是不是最新的，早上更新之後馬上看得到
    const response = await fetch(RATES_URL, { cache: "no-cache", signal: controller.signal });
    if (!response.ok) {
      throw new Error(`rates.json 回應異常 (${response.status})`);
    }
    const data = await response.json();
    if (!isComplete(data)) {
      throw new Error("rates.json 的內容不完整");
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function loadCache() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return isComplete(data) ? data : null;
  } catch {
    return null;
  }
}

function saveCache(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 瀏覽器不讓存就算了，下次開啟再重新讀
  }
}

function sortedCurrencies() {
  return [...SUPPORTED_CURRENCIES].sort();
}
