// 沒有網路也打得開：連網打開網頁時，把整個網頁存一份在手機裡，之後連不上就拿出來用。
// 匯率不歸這裡管，rates.js 會自己記住上一次的。
//
// app.js 會用「sw.js?v=數字」啟用這支程式，數字和 index.html 裡的一樣。
// 數字一改，手機就會整份重存，不會留下一半新、一半舊的網頁。

const VERSION = location.search;
const CACHE_PREFIX = "exchange-rate-page"; // 同網域的其他網站共用同一個儲存空間，用名稱分辨哪些是自己的
const CACHE_NAME = CACHE_PREFIX + VERSION;
const PAGE = `./${VERSION}`;
const FILES = [`css/style.css${VERSION}`, "css/paper.jpg", `js/rates.js${VERSION}`, `js/app.js${VERSION}`];
const FILE_URLS = FILES.map((file) => new URL(file, location).href);
const PAGE_TIMEOUT_MS = 3000;

async function saved(file) {
  const cache = await caches.open(CACHE_NAME);
  return cache.match(file);
}

async function savePage() {
  const latest = (file) => new Request(file, { cache: "reload" }); // 不拿瀏覽器快取裡的，一律跟網站要現在的
  const page = await fetch(latest(PAGE));
  // 剛改版的十分鐘內，網站可能給到另一版的網頁。版本不合就不算存好，下次打開再存
  const html = await page.clone().text();
  if (!html.includes(`js/app.js${VERSION}"`)) throw new Error("網頁和程式的版本不同，先不存");

  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(FILES.map(latest));
  await cache.put(PAGE, page); // 網頁最後才放：找得到網頁，就代表整份都存好了
}

/** 瀏覽器空間不夠時可能會把存的清掉，下次連網打開就補存 */
async function saveIfLost() {
  if (!(await saved(PAGE))) await savePage();
}

async function removeOldPages() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)));
}

/** 整頁都收到才算數，不會只顯示一半 */
async function download(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`網頁回應異常 (${response.status})`);
  return new Response(await response.blob());
}

/** 連得上就用網站上最新的；連不上、或太久還沒載完，就用手機裡存的 */
async function openPage(request) {
  const late = new Promise((_, reject) => setTimeout(reject, PAGE_TIMEOUT_MS));
  try {
    return await Promise.race([download(request.url), late]);
  } catch {
    return (await saved(PAGE)) ?? fetch(request);
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting(); // 存好就換上，不用等舊的網頁關掉
  event.waitUntil(savePage());
});

self.addEventListener("activate", (event) => event.waitUntil(removeOldPages()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode === "navigate") {
    const page = openPage(request);
    event.respondWith(page);
    event.waitUntil(page.then(saveIfLost));
  } else if (FILE_URLS.includes(request.url)) {
    event.respondWith(saved(request).then((file) => file ?? fetch(request)));
  }
});
