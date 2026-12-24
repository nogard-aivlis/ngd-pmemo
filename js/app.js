// 起動・画面全体の制御
import { state, load, subscribe, startDayWatcher, findPlayer, deletePlayer, replaceState, commit, markSize, listScale, DT_SHOW_KEYS, applyTkColors } from './store.js';
import { detailHTML } from './views/detail.js';
import { listPaneHTML } from './views/list.js';
import { openFilterSheet } from './views/filter.js';
import { openEditor } from './views/editor.js';
import { openHHEditor } from './views/hhEditor.js';
import { openSystem } from './views/system.js';
import { openTextEditor } from './views/textEditor.js';
import { openHHAuto } from './views/hhAuto.js';
import { confirmDialog, toast, pushLayer, dropLayer } from './ui.js';
import { checkWhatsNew, watchUpdates } from './whatsNew.js';
import { syncBackupNotice } from './backupAlert.js';
import { openRange } from './views/rangeEditor.js';
import { openRangeList } from './views/rangeList.js';
import { defaultRangePos } from './rangeData.js';
import { openTable, isTableOpen } from './views/table.js';
import { takeSharedImage } from './views/tableScan.js';

const ui = { tab: 'all', selectedId: null, detailOpen: false };
const app = document.getElementById('app');
const wide = window.matchMedia('(min-width: 600px)');
// 2画面表示で計測卓を開いているときは、右に卓・左は1画面のときと同じ動き
const tableWide = () => wide.matches && isTableOpen();
const singlePane = () => !wide.matches || isTableOpen();

function detailPaneHTML() {
  const p = ui.selectedId && findPlayer(ui.selectedId);
  if (!p) return `<div class="detail-empty"><p>プレイヤーを選択してください</p></div>`;
  return detailHTML(p);
}

let lastDetailId = null;
function render() {
  // 計測卓のマーカーの大きさ（バックアップの読み込みなどで変わっても合わせる。v55〜）
  document.documentElement.style.setProperty('--tk-mk', `${markSize()}px`);
  // 一覧の表示の大きさ（v60〜。CSS の --pl-z）
  document.documentElement.style.setProperty('--pl-z', String(listScale() / 100));
  // 計測卓の色（v1.64.3〜。html の data-tk-felt など）
  applyTkColors();
  // スクロール位置を保持して再描画（詳細の各セクションも個別に保持）
  const listScroll = document.getElementById('list')?.scrollTop ?? 0;
  const tabsScroll = document.getElementById('tabs')?.scrollLeft ?? 0;
  const keep = {};
  if (lastDetailId === ui.selectedId) {
    app.querySelectorAll('[data-scroll-key]').forEach((el) => { keep[el.dataset.scrollKey] = el.scrollTop; });
  }
  lastDetailId = ui.selectedId;

  app.className = `layout ${ui.detailOpen ? 'show-detail' : ''} ${tableWide() ? 'tk-left' : ''}`;
  document.body.classList.toggle('tk-wide', tableWide());
  app.innerHTML = `
    <section class="pane pane-list">${listPaneHTML(ui)}</section>
    <section class="pane pane-detail">${detailPaneHTML()}</section>`;

  const l = document.getElementById('list');
  if (l) l.scrollTop = listScroll;
  const t = document.getElementById('tabs');
  if (t) t.scrollLeft = tabsScroll;
  app.querySelectorAll('[data-scroll-key]').forEach((el) => { if (keep[el.dataset.scrollKey]) el.scrollTop = keep[el.dataset.scrollKey]; });
}

let detailLayer = null;
function openDetail(id) {
  ui.selectedId = id;
  if (singlePane() && !ui.detailOpen) {
    ui.detailOpen = true;
    detailLayer = pushLayer(() => { detailLayer = null; ui.detailOpen = false; render(); });
  }
  render();
}
/** 1画面の動きで開いた詳細を閉じる（戻るボタンの履歴も合わせる） */
function closeDetailLayer() {
  if (detailLayer) { dropLayer(detailLayer); detailLayer = null; }
  ui.detailOpen = false;
}
/** 計測卓を開いた・閉じたとき：2画面表示に戻ったら、左に開いていた詳細は右に出す */
function onTableToggle() {
  if (wide.matches && !isTableOpen() && ui.detailOpen) closeDetailLayer();
  render();
}

const later = (step) => toast(`この画面はステップ${step}で作成します`);


app.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.closest('[data-id]')?.dataset.id;
  const p = id && findPlayer(id);
  switch (b.dataset.act) {
    case 'tab': {
      ui.tab = b.dataset.tab;
      render();
      document.getElementById('list').scrollTop = 0;
      document.querySelector('.tab.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      break;
    }
    case 'open': openDetail(id); break;
    case 'tbview':
      // 3betの簡易表示：倍率 ⇔ 額（プレイヤーごとに保存。更新日時は変えない）。詳細の帯の「倍率｜額」は data-v で選ぶ（v58〜）
      if (p) { p.tbView = b.dataset.v ? (b.dataset.v === 'amount' ? 'amount' : 'ratio') : p.tbView === 'amount' ? 'ratio' : 'amount'; commit(); }
      break;
    case 'dtvs':
      // 詳細の枠の「詳細」：付随情報（相手の席など）を出す・隠す（v58〜。初期は出さない。プレイヤー・枠ごとに保存。更新日時は変えない）
      if (p && DT_SHOW_KEYS.includes(b.dataset.sec)) {
        const h = { ...(p.dtShow || {}) };
        if (h[b.dataset.sec]) delete h[b.dataset.sec]; else h[b.dataset.sec] = true;
        p.dtShow = h; commit();
      }
      break;
    case 'del': {
      if (!p) break;
      const ok = await confirmDialog({
        title: `「${p.name}」を削除しますか？`,
        message: 'RFI・3bet・HH・メモもすべて削除され、元に戻せません。',
        okText: '削除',
        danger: true,
      });
      if (ok) {
        if (ui.selectedId === id) ui.selectedId = null;
        deletePlayer(id);
        if (ui.detailOpen && !ui.selectedId) { closeDetailLayer(); render(); }
        toast('削除しました');
      }
      break;
    }
    case 'filter': openFilterSheet(); break;
    case 'back': closeDetailLayer(); render(); break;
    case 'add':
      openEditor({
        presetAffId: ui.tab.startsWith('aff:') ? ui.tab.slice(4) : null,
        onSaved: (newId) => { ui.selectedId = newId; render(); },
      });
      break;
    case 'edit': if (p) openEditor({ playerId: id }); break;
    // 名前横の[HH]ボタン → 自動入力
    case 'hh': if (p) openHHAuto({ playerId: id }); break;
    case 'hh-auto': if (p) openHHAuto({ playerId: id }); break;
    case 'entry':
      if (suppressClick) { suppressClick = false; break; }
      if (p) openHHEditor({ playerId: id, edit: { kind: b.dataset.kind, id: b.dataset.eid } });
      break;
    case 'add-text': if (p) openTextEditor({ playerId: id, field: b.dataset.field }); break;
    case 'add-sec': if (p) openHHEditor({ playerId: id, only: b.dataset.kind, three: b.dataset.three === '1', pos: b.dataset.pos || null }); break;
    case 'system': openSystem(); break;
    case 'table': openTable({ onToggle: onTableToggle, openDetail }); break;
    // レンジ表：見出し（RFI・cc など）→ その場面の表 ／ カード右下のアイコン → 一覧
    // cc・3cc・3bet は vsRFI の、その種類の一番新しい記録の席で開く（BBcc・SBcc は BB・SB）
    case 'range':
      if (p) openRange({ playerId: id, scene: b.dataset.scene, pos: b.dataset.pos || defaultRangePos(p, b.dataset.scene, { exclude: b.dataset.noblinds ? ['SB', 'BB'] : [], kind: b.dataset.rkind || null }) });
      break;
    case 'ranges': if (p) openRangeList({ playerId: id }); break;
  }
});

// ---------- 詳細のエントリを長押しで削除 ----------
const KIND_NAME = { rfi: 'RFI', coldcall: 'cc', threebet: '3bet', hh: 'HH' };
let pressTimer = null;
let pressStart = null;
let suppressClick = false;
const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; app.querySelector('.pressing')?.classList.remove('pressing'); };

app.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('[data-act="entry"]');
  if (!row) return;
  suppressClick = false;
  pressStart = { x: e.clientX, y: e.clientY };
  row.classList.add('pressing');
  pressTimer = setTimeout(async () => {
    cancelPress();
    suppressClick = true;
    navigator.vibrate?.(25);
    const id = row.closest('[data-id]')?.dataset.id;
    const p = findPlayer(id);
    const kind = row.dataset.kind;
    if (!p) return;
    const ent = p[kind]?.find((x) => x.id === row.dataset.eid);
    const name = kind === 'coldcall' && ent?.three ? '3cc' : KIND_NAME[kind];
    const ok = await confirmDialog({ title: `この${name}を削除しますか？`, okText: '削除', danger: true });
    if (!ok) return;
    p[kind] = p[kind].filter((x) => x.id !== row.dataset.eid);
    p.updatedAt = Date.now();
    commit();
    toast('削除しました');
  }, 500);
});
app.addEventListener('pointermove', (e) => {
  if (pressTimer && pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 10) cancelPress();
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => app.addEventListener(t, () => { if (pressTimer) cancelPress(); }));
app.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-act="entry"]')) e.preventDefault(); });

wide.addEventListener('change', () => {
  // Foldを開閉したときの切り替え
  if (wide.matches && !isTableOpen() && ui.detailOpen) closeDetailLayer();
  render();
});

async function boot() {
  await load();
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) {
    const { demoState } = await import('./demo.js');
    replaceState(demoState(), { persist: false });
    if (params.get('demo') === 'sel') ui.selectedId = state.players[0]?.id;
    if (params.get('tab')) ui.tab = params.get('tab');
  }
  subscribe(render);
  startDayWatcher();
  render();
  // バックアップのお知らせ通知（変更のたび・アプリに戻ったときに状態を合わせる）
  let noticeTimer = null;
  const syncNotice = () => { clearTimeout(noticeTimer); noticeTimer = setTimeout(syncBackupNotice, 800); };
  subscribe(syncNotice);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNotice(); });
  navigator.serviceWorker?.ready.then(syncNotice).catch(() => {});
  // アプリを開いたら最初に計測卓を出す（v1.66.3〜。ユーザー指定。メモ＝一覧へは卓の上の帯のボタンで行く）
  // デモ（?demo。テスト用）は今まで通り一覧から。?demo&start=table で計測卓から（AI 判断）
  if (!params.has('demo') || params.get('start') === 'table') openTable({ onToggle: onTableToggle, openDetail });
  // Android の共有メニューから画像を受け取った（sw.js の share-target → ?share=1 で開き直す）→ 計測卓で読み取る
  if (params.has('share')) {
    history.replaceState(history.state, '', location.pathname);
    const blob = await takeSharedImage();
    if (blob) openTable({ onToggle: onTableToggle, scan: blob, openDetail });
    else toast('共有された画像を受け取れませんでした');
  }
  // バージョンアップのお知らせ（v64〜。デモでは出さない）
  if (!params.has('demo')) { checkWhatsNew(); watchUpdates(); }
}
boot();

// オフライン対応（Service Worker）
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e)));
}
