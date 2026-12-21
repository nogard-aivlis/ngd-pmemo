// バージョンアップのお知らせと履歴の表示（v64〜。ユーザー指定）
// ・開いたときにバージョンが上がっていたら、その分の更新した箇所をポップアップで出す（どの画面の上にも出す）
// ・使っている間に新しい版が届いたら（Service Worker が入れ替わったら）、届いた版の更新した箇所と「今すぐ開き直す」
// ・見たバージョンは端末の localStorage に持つ（バックアップには入れない。端末ごとに一度だけ出すため。AI 判断）
import { openSheet, hasUnsaved } from './ui.js';
import { APP_VERSION } from './version.js';
import { CHANGELOG } from './changelog.js';
import { lsKey } from './channel.js';
import { hadSaved, flush } from './store.js';

const SEEN_KEY = lsKey('pmemo-seen-ver'); // テスト用アプリは beta:pmemo-seen-ver
const getLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const setLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 保存できなくても動作は続ける */ } };

/**
 * バージョン 'v1.64.0'（vX.Y.Z。X＝メイン、Y＝本番の更新ごと、Z＝テスト用の更新ごと。ユーザー指定）→ [1, 64, 0]
 * 古い形 'v64'（v63 までと、v64 の開発中）は [1, 64, 0] とみなす。読めなければ [0, 0, 0]
 */
export const parseVer = (v) => {
  const m = String(v || '').match(/^v(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (!m) return [0, 0, 0];
  return m[2] === undefined ? [1, Number(m[1]), 0] : [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
};
/** a が b より新しければ正、同じなら 0、古ければ負 */
export const cmpVer = (a, b) => {
  const x = parseVer(a), y = parseVer(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
// X.Y が同じか（テスト用の更新 Z だけ違う）
const sameXY = (a, b) => { const x = parseVer(a), y = parseVer(b); return x[0] === y[0] && x[1] === y[1]; };
// 最新からいくつ開いておくか（それより前は見出しだけ。＋で開く。ユーザー指定）
export const HIST_OPEN = 5;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = (d) => {
  const [y, m, dd] = String(d || '').split('-').map(Number);
  return y && m && dd ? `${y}/${m}/${dd}` : '';
};
/**
 * 項目を【場所】ごとにまとめる（v1.64.4〜。ユーザー指定）。
 * データは今まで通り文字の配列で、1つの内容が1つの文字「【場所】内容」。同じ【】のものは、最初に出てきた位置に並べる。
 * 【】のない文字は場所なし（place = ''）として、そのまま1行で出す。
 * データの形を変えないので、古い版のコード（v1.64.0〜v1.64.3）が新しい履歴を読んでも「【場所】内容」が1行ずつ出るだけで壊れない
 */
export function groupItems(items) {
  const out = [];
  const at = new Map();
  for (const t of items || []) {
    const m = String(t).match(/^【([^】]*)】\s*([\s\S]*)$/);
    if (!m) { out.push({ place: '', texts: [String(t)] }); continue; }
    const [, place, text] = m;
    if (!at.has(place)) { at.set(place, out.length); out.push({ place, texts: [] }); }
    out[at.get(place)].texts.push(text);
  }
  return out;
}
const groupHTML = (g) => (g.place
  ? `<div class="hist-g${g.texts.length === 1 ? ' is-one' : ''}"><b class="hist-place">【${esc(g.place)}】</b><ul class="hist-ul">${g.texts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`
  : `<div class="hist-g is-plain"><p>${esc(g.texts[0])}</p></div>`);
const histItem = (e, open) => `<section class="hist-item${open ? ' open' : ''}">
  <button class="hist-head" data-hist-tog aria-expanded="${open}"><b class="hist-v">${esc(e.v)}</b><span class="hist-date">${fmtDate(e.date)}</span><i class="hist-tog" aria-hidden="true">${open ? '−' : '＋'}</i></button>
  <div class="hist-body">${groupItems(e.items).map(groupHTML).join('')}</div>
</section>`;

/** 履歴（新しい順。最新から open 個は開いておく） */
export function historyHTML(list = CHANGELOG, open = HIST_OPEN) {
  if (!list.length) return '<p class="info-p">まだ履歴はありません</p>';
  return `<div class="hist">${list.map((e, i) => histItem(e, i < open)).join('')}</div>`;
}

// ＋ / − で開く・閉じる（インフォメーションとポップアップで共通）
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-hist-tog]');
  if (!b) return;
  const item = b.closest('.hist-item');
  const open = item.classList.toggle('open');
  b.setAttribute('aria-expanded', String(open));
  b.querySelector('.hist-tog').textContent = open ? '−' : '＋';
});

let closeNews = null;
/** お知らせのポップアップ（reload：使っている間に届いたとき＝「今すぐ開き直す」。warn：黄色の太字の注意） */
function showNews(list, { title, sub, reload = false, warn = '' }) {
  closeNews?.({ force: true });
  closeNews = openSheet({
    kind: 'dialog',
    cls: 'wn-overlay',
    onClose: () => { closeNews = null; },
    render(el, close) {
      el.classList.add('wn-dlg');
      el.innerHTML = `
        <h2 class="dlg-title">${esc(title)}</h2>
        <p class="dlg-msg">${esc(sub)}</p>
        ${warn ? `<p class="wn-warn">${esc(warn)}</p>` : ''}
        <div class="wn-body">${historyHTML(list)}</div>
        <div class="dlg-btns">${reload
          ? '<button class="btn" data-r="later">あとで</button><button class="btn btn-primary" data-r="reload">今すぐ開き直す</button>'
          : '<button class="btn" data-r="all">すべての履歴</button><button class="btn btn-primary" data-r="ok">閉じる</button>'}</div>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        const r = b.dataset.r;
        close();
        // 開き直す前に、まだ書き込んでいない変更を端末に保存してから（戻るの層を外す間も待つ）
        if (r === 'reload') setTimeout(() => flush().finally(() => location.reload()), 250);
        else if (r === 'all') import('./views/info.js').then((m) => m.openInfoSheet('hist'));
      });
    },
  });
}

/**
 * 開いたとき：見たバージョンより新しい分を出す
 * 見たバージョンがない端末：保存したデータがあれば（v63 以前から使っている）今のバージョンの分だけ出す。
 * データもなければ（初めて使う）出さずに今のバージョンを見たことにする（AI 判断）
 */
export function checkWhatsNew() {
  const seen = getLS(SEEN_KEY);
  if (seen && cmpVer(seen, APP_VERSION) >= 0) return;
  const upTo = (e) => cmpVer(e.v, APP_VERSION) <= 0;
  const list = seen ? CHANGELOG.filter((e) => cmpVer(e.v, seen) > 0 && upTo(e))
    : hadSaved ? CHANGELOG.filter((e) => sameXY(e.v, APP_VERSION) && upTo(e)) // 今のバージョン（X.Y）の分だけ
      : [];
  setLS(SEEN_KEY, APP_VERSION);
  if (!list.length) return;
  showNews(list, { title: `${APP_VERSION} に更新しました`, sub: '更新した箇所' });
}

/**
 * 開き直すと消えるものがあるときの注意（v64〜。ユーザー指定）
 * 保留中の HH 入力（端末に保存しない）と、保存していない変更がある編集中の画面（openSheet の dirty）
 */
async function reloadWarn() {
  let held = false;
  try { held = (await import('./views/hhAuto.js')).hhHeld(); } catch { /* 読めなくても続ける */ }
  const unsaved = hasUnsaved();
  if (!held && !unsaved) return '';
  // 文はユーザー指定（計測卓の席は端末に保存しているので残る）
  const what = held && unsaved ? '保留中のHHと、編集中の保存していない内容' : held ? '保留中のHH' : '編集中の保存していない内容';
  return `${what}は消えます（計測卓の着席プレイヤー情報は残ります）`;
}

/**
 * 使っている間に新しい版が届いたとき（sw.js が入れ替わって controllerchange）
 * 新しい版の履歴（新しいキャッシュの changelog.js）から、今動いている版より新しい分を出す。
 * アプリに戻ったときに新しい版がないか確かめる（registration.update）
 */
export function watchUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let had = !!sw.controller; // 初めて Service Worker が付いたとき（初回）は出さない
  sw.addEventListener('controllerchange', async () => {
    if (!had) { had = true; return; }
    try {
      const m = await import(`./changelog.js?u=${Date.now()}`);
      const list = (m.CHANGELOG || []).filter((e) => cmpVer(e.v, APP_VERSION) > 0);
      if (!list.length) return;
      setLS(SEEN_KEY, list[0].v); // 開き直した後にもう一度出さない
      showNews(list, { title: `${list[0].v} が届きました`, sub: '開き直すと新しいバージョンになります', reload: true, warn: await reloadWarn() });
    } catch (e) { console.warn('whatsNew', e); }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sw.getRegistration().then((r) => r?.update()).catch(() => {});
  });
}
