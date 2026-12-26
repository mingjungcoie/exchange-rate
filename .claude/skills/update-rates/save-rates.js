// 用法：node save-rates.js [--push] <fetch-official.js 的結果檔> [另一家的結果檔]
// 檢查抓回來的官方匯率，有更新才寫進專案的 rates.json，沒抓的那一家不會動到。
// 任何一項檢查沒過就停下來，維持原本的匯率。
// 加上 --push 會把 rates.json 推到 GitHub 的 main（只推這個檔案），再等正式網站換好。
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const PROJECT = path.resolve(__dirname, "../../..");
const RATES_FILE = path.join(PROJECT, "rates.json");
const MARKET_URL = "https://open.er-api.com/v6/latest/USD";
const MAX_GAP = 0.05; // 官方和市場匯率平常差不到 2%；官網查詢失敗時會變成 1:1，差距會遠超過 5%

// 幣別清單和名稱用網頁自己的，兩邊才會一致；用 file: 開啟時的 RATES_URL 就是正式網站那一份的網址
const site = vm.createContext({ location: { protocol: "file:" } });
vm.runInContext(fs.readFileSync(path.join(PROJECT, "js/rates.js"), "utf8"), site);
const [CODES, NAMES, LIVE_URL] = vm.runInContext("[SUPPORTED_CURRENCIES, NETWORK_NAMES, RATES_URL]", site);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readRates = () => JSON.parse(fs.readFileSync(RATES_FILE, "utf8"));
const datesOf = (all) => Object.keys(NAMES).map((network) => `${NAMES[network]} ${all[network].date}`).join("、");

function readResult(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const check = lines.pop();
  const expected = [...lines.join("\n")].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  if (check !== `check ${expected}`) throw new Error(`${file} 的檢查碼不對，內容有抄錯或缺漏`);

  const [network, date] = lines.shift().split(" ");
  const table = Object.fromEntries(lines.map((line) => {
    const [from, ...pairs] = line.split(" ");
    return [from, Object.fromEntries(pairs.map((pair) => pair.split("=")))];
  }));
  const rates = {};
  for (const from of CODES) {
    rates[from] = {};
    for (const to of CODES) {
      if (from === to) continue;
      rates[from][to] = Number(table[from]?.[to]);
      if (!(rates[from][to] > 0)) throw new Error(`${NAMES[network]} 缺 ${from}→${to} 的匯率`);
    }
  }
  return { network, date, rates };
}

async function fetchMarket() {
  try {
    return (await (await fetch(MARKET_URL)).json()).rates;
  } catch (err) {
    throw new Error(`連不上 ${MARKET_URL}，沒辦法檢查官方匯率對不對（${err.message}）`);
  }
}

function compareWithMarket({ network, rates }, market) {
  for (const from of CODES) {
    for (const to of CODES) {
      if (from === to) continue;
      const gap = rates[from][to] / (market[to] / market[from]) - 1;
      if (!(Math.abs(gap) < MAX_GAP)) throw new Error(`${NAMES[network]} ${from}→${to} 是 ${rates[from][to]}，和市場匯率差 ${(gap * 100).toFixed(1)}%，請到官網確認`);
    }
  }
}

function writeRates(all) {
  const blocks = Object.keys(NAMES).map((network) => {
    const rows = CODES.map((from) => `      "${from}": ${JSON.stringify(all[network].rates[from])}`);
    return `  "${network}": {\n    "date": "${all[network].date}",\n    "rates": {\n${rows.join(",\n")}\n    }\n  }`;
  });
  fs.writeFileSync(RATES_FILE, `{\n${blocks.join(",\n")}\n}\n`);
}

function git(...args) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" }; // 沒人在電腦前，不要跳視窗等人登入
  return execFileSync("git", ["-C", PROJECT, ...args], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/** 每一步都是「需要才做」，中途失敗可以整個重來 */
function push() {
  git("fetch", "--quiet", "origin", "main");
  const others = git("diff", "--name-only", "origin/main", "HEAD").split("\n").filter((file) => file && file !== "rates.json");
  if (others.length) throw new Error(`這台電腦和 GitHub 的版本不同（${others.join("、")}），要先整理好才能推`);

  if (git("status", "--porcelain", "--", "rates.json")) {
    git("commit", "--quiet", "-m", `更新官方匯率：${datesOf(readRates())}`, "-m", "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>", "--", "rates.json");
  }
  if (git("rev-list", "origin/main..HEAD")) {
    git("push", "--quiet", "origin", "HEAD:main");
    console.log("已推上 GitHub");
  }
}

async function publish() {
  for (let tries = 1; ; tries++) {
    try {
      push();
      break;
    } catch (err) {
      // 電腦剛打開時，兩家的排程可能同時補跑而撞在一起，或網路還沒連上，過幾秒就好
      if (tries === 3) throw new Error(`匯率已存在這台電腦，但沒有推上去：${err.message}`);
      await sleep(5000);
    }
  }

  const local = JSON.stringify(readRates());
  for (let i = 0; i < 15; i++) {
    const live = await fetch(`${LIVE_URL}?t=${Date.now()}`).then((response) => response.json()).catch(() => null);
    if (JSON.stringify(live) === local) return console.log(`正式網站是：${datesOf(live)}`);
    await sleep(5000);
  }
  console.log("正式網站還沒換好，通常再等幾分鐘就會好");
}

async function main() {
  const files = process.argv.slice(2).filter((arg) => arg !== "--push");
  if (!files.length) throw new Error("沒有給結果檔");
  const results = files.map(readResult);
  const market = await fetchMarket();
  for (const result of results) compareWithMarket(result, market);

  const all = readRates();
  let changed = false;
  for (const { network, date, rates } of results) {
    const old = all[network];
    if (date < old.date || JSON.stringify({ date, rates }) === JSON.stringify({ date: old.date, rates: old.rates })) {
      console.log(`${NAMES[network]} 沒有更新，維持 ${old.date} 的匯率`);
      continue;
    }
    const change = ((rates.JPY.TWD / old.rates.JPY.TWD - 1) * 100).toFixed(2);
    console.log(`${NAMES[network]} ${old.date} → ${date}：1 日圓 = ${rates.JPY.TWD} 台幣（${change}%）`);
    all[network] = { date, rates };
    changed = true;
  }
  if (changed) writeRates(all);
  if (process.argv.includes("--push")) await publish();
}

main().catch((err) => {
  console.error(`沒有完成：${err.message}`);
  process.exit(1);
});
