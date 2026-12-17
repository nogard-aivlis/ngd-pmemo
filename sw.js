// オフライン対応：アプリのファイルを端末に保存しておく
// 更新時は VERSION を変える（変えなくても、次回起動時に裏で最新に入れ替わる）
const VERSION = 'v43'; // js/version.js の APP_VERSION と同じにする
const CACHE = `ngd-pmemo-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/version.js',
  'js/store.js',
  'js/format.js',
  'js/cards.js',
  'js/icons.js',
  'js/ui.js',
  'js/hh.js',
  'js/hhEngine.js',
  'js/dedup.js',
  'js/hhSwap.js',
  'js/views/playerPick.js',
  'js/backup.js',
  'js/backupAlert.js',
  'js/numpad.js',
  'js/range.js',
  'js/rangeData.js',
  'js/rangeImage.js',
  'js/track.js',
  'js/views/rangeEditor.js',
  'js/views/rangeList.js',
  'js/views/list.js',
  'js/views/filter.js',
  'js/views/info.js',
  'js/views/editor.js',
  'js/views/picker.js',
  'js/views/cardPicker.js',
  'js/views/hhEditor.js',
  'js/views/detail.js',
  'js/views/system.js',
  'js/views/textEditor.js',
  'js/views/hhAuto.js',
  'js/views/table.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
  'icons/icon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ngd-pmemo-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// まず端末に保存したものを即表示し、裏でネットから最新を取って入れ替える
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req)
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => null);
      if (cached) { e.waitUntil(fresh); return cached; }
      return (await fresh) || new Response('offline', { status: 503 });
    }),
  );
});

// バックアップのお知らせ通知をタップ → アプリを開く（開いていれば前に出す）
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list.find((w) => new URL(w.url).origin === location.origin);
      return c ? c.focus() : self.clients.openWindow('./');
    }),
  );
});
