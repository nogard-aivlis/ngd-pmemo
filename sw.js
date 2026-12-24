// オフライン対応：アプリのファイルを端末に保存しておく
// 更新時は VERSION を変える（変えなくても、次回起動時に裏で最新に入れ替わる）
const VERSION = 'v1.66.3'; // js/version.js の APP_VERSION と同じにする
// 配信先（js/channel.js と同じ。テスト用アプリは tools/publish-beta.sh が 'beta' に書き換える。v64〜）
const CHANNEL = 'prod';
// 本番 ngd-pmemo-v64 ／ テスト用 ngd-pmemo-beta-v64（同じドメインなので、お互いのキャッシュを消さないよう名前の形を分ける）
const CACHE_PREFIX = CHANNEL === 'beta' ? 'ngd-pmemo-beta-' : 'ngd-pmemo-';
const CACHE = `${CACHE_PREFIX}${VERSION}`;
const OWN_CACHE = new RegExp(`^${CACHE_PREFIX}v\\d+(\\.\\d+)*$`); // ngd-pmemo-v63 も ngd-pmemo-v1.64.0 も
// 文字認識のライブラリ・学習データ（vendor/。約9MB）は別のキャッシュに、初めて使ったときに保存する
// アプリを更新しても消さない（中身を入れ替えるときは vendor のフォルダ名とこの名前を変える）
const OCR_CACHE = 'pmemo-ocr-5.1.1';
// Android の共有メニューから受け取った画像の置き場所（js/views/tableScan.js と同じ。アプリが取り出したら消す）
const SHARE_CACHE = 'pmemo-share';
const SHARE_KEY = 'shared-image';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/version.js',
  'js/views/infoTap.js',
  'js/views/infoTapTable.js',
  'js/views/infoTapHH.js',
  'js/views/infoTapRange.js',
  'js/views/infoTapEtc.js',
  'js/channel.js',
  'js/changelog.js',
  'js/whatsNew.js',
  'js/store.js',
  'js/format.js',
  'js/cards.js',
  'js/icons.js',
  'js/seatImage.js',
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
  'js/views/looks.js',
  'js/views/hhAuto.js',
  'js/views/table.js',
  'js/views/rakeSets.js',
  'js/ocr.js',
  'js/views/appNames.js',
  'js/views/tableScan.js',
  'js/scanLayout.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
  'icons/icon-32.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload'：ブラウザの HTTP キャッシュに残った古いファイルを入れないよう、ネットから取り直す（v64〜）
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (OWN_CACHE.test(k) && k !== CACHE) || (k.startsWith('pmemo-ocr-') && k !== OCR_CACHE)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// まず端末に保存したものを即表示し、裏でネットから最新を取って入れ替える
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // 共有メニュー（manifest の share_target）：画像を保存して、アプリを ?share=1 で開く
  if (req.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const form = await req.formData();
        const file = [...form.getAll('image')].find((f) => f && typeof f !== 'string' && f.size);
        const cache = await caches.open(SHARE_CACHE);
        if (file) await cache.put(SHARE_KEY, new Response(file, { headers: { 'Content-Type': file.type || 'image/png' } }));
        else await cache.delete(SHARE_KEY);
      } catch (err) { console.warn('share', err); }
      return Response.redirect('./?share=1', 303);
    })());
    return;
  }
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // 文字認識のファイルは中身が変わらないので、保存したものがあればそれだけを使う
  if (url.pathname.includes('/vendor/')) {
    e.respondWith(
      caches.open(OCR_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) e.waitUntil(cache.put(req, res.clone()));
        return res;
      }).catch(() => new Response('offline', { status: 503 })),
    );
    return;
  }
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
