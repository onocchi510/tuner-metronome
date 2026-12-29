// チューナー＆メトロノームをオフラインでも開けるようにする
// index.html を直したときに、このファイルを変える必要はありません
const PREFIX = 'tuner-metronome-', CACHE = PREFIX + 'v2', PAGE = './index.html';

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.add(new Request(PAGE, {cache: 'reload'}));
  // 下の2つは無くても動くので、失敗しても続ける
  await Promise.allSettled(['./manifest.json', './icon.png'].map(u => c.add(new Request(u, {cache: 'reload'}))));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // 同じ github.io にある別のツールの保存分には触らない
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// ページ: つながれば新しい版、3秒待ってだめなら覚えている版
async function page() {
  const c = await caches.open(CACHE);
  const net = fetch(PAGE, {cache: 'no-cache'}).then(async r => {
    if (!r.ok) throw new Error(r.status);
    await c.put(PAGE, r.clone());
    return r;
  });
  net.catch(() => {});
  const old = await c.match(PAGE);
  if (!old) return net;
  return Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 3000, old))]);
}

// 名前(manifest.json)とアイコン: つながれば新しいもの、だめなら覚えているもの
async function own(req) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(req, {cache: 'no-cache'});
    if (r.ok) await c.put(req, r.clone());
    return r;
  } catch (err) {
    return (await c.match(req)) || Response.error();
  }
}

// 文字の形: 覚えていればそれを使う
async function asset(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') await c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {
    if (u.pathname === scope.pathname || u.pathname === scope.pathname + 'index.html') e.respondWith(page());
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(asset(e.request));
  else if (u.origin === scope.origin && /\/(icon\.png|manifest\.json)$/.test(u.pathname)) e.respondWith(own(e.request));
});
