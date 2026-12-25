// 共通UI：モーダル/ボトムシート、トースト、Android戻るボタン対応

// ---- 戻るボタン対応のレイヤー管理 ----
const layers = [];
let ignorePop = 0;
let pendingPush = 0;

window.addEventListener('popstate', () => {
  if (ignorePop > 0) {
    ignorePop--;
    if (ignorePop === 0) while (pendingPush > 0) { pendingPush--; history.pushState({}, ''); }
    return;
  }
  const top = layers.pop();
  if (top) top.onClose();
});

/** 戻るボタンで閉じられるレイヤーを開く（戻り値は dropLayer で使う） */
export function pushLayer(onClose) {
  const entry = { onClose };
  layers.push(entry);
  // history.back() の処理待ち中は、終わってから pushState する
  if (ignorePop > 0) pendingPush++;
  else history.pushState({}, '');
  return entry;
}
/**
 * 指定したレイヤーをコードから閉じる（一番上でなくてもよい。onClose は呼ばない）。
 * 履歴の項目はどれも同じなので、1つ戻せば数が合う。
 * 2画面表示で、右の計測卓と左の画面を別々に閉じられるようにするため
 */
export function dropLayer(entry) {
  const i = layers.lastIndexOf(entry);
  if (i < 0) return;
  layers.splice(i, 1);
  ignorePop++;
  history.back();
}
/** コードからレイヤーを閉じる（履歴も戻す）。run=false なら onClose を呼ばない */
export function popLayer({ run = true } = {}) {
  const top = layers.pop();
  if (!top) return;
  ignorePop++;
  history.back();
  if (run) top.onClose();
}

// ---- モーダル ----
const root = () => document.getElementById('modal-root');

/**
 * ボトムシート/ダイアログ/全画面ページを開く
 * kind: 'sheet' | 'dialog' | 'page'
 * render(el, close) で中身を描画。戻り値 close()
 * guard: 閉じる前に呼ばれ、false を返すと閉じない（未保存の確認など）
 * cls: overlay に足すクラス（画面ごとの配置の調整用）
 * close({ force:true }) で guard を無視して閉じる
 */
// 保存していない変更がある画面（openSheet の dirty。新しい版の「今すぐ開き直す」の注意に使う。v64〜）
const dirtyFns = new Set();
export const hasUnsaved = () => [...dirtyFns].some((f) => { try { return !!f(); } catch { return false; } });

export function openSheet({ kind = 'sheet', render, onClose, guard, dirty, cls = '', instant = false }) {
  const wrap = document.createElement('div');
  wrap.className = `overlay overlay-${kind} ${cls}`.trim();
  wrap.innerHTML = `<div class="${kind}" role="dialog"></div>`;
  const panel = wrap.firstElementChild;
  root().appendChild(wrap);
  // instant：すべらせずにすぐ出す（起動直後の計測卓。v1.67.1〜。閉じるときは今まで通りすべらせる）
  if (instant) {
    wrap.classList.add('no-anim', 'open');
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.remove('no-anim')));
  } else requestAnimationFrame(() => wrap.classList.add('open'));

  let closed = false;
  let busy = false;
  const destroy = () => {
    if (closed) return;
    closed = true;
    if (dirty) dirtyFns.delete(dirty);
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 200);
    onClose?.();
  };
  // 戻るボタンで閉じられたとき
  let layer = null;
  const onPop = async () => {
    layer = null;
    if (!guard) return destroy();
    busy = true;
    const ok = await guard();
    busy = false;
    if (ok) destroy();
    else layer = pushLayer(onPop);
  };
  layer = pushLayer(onPop);
  if (dirty) dirtyFns.add(dirty);
  const close = async ({ force = false } = {}) => {
    if (closed || busy) return;
    if (!force && guard) {
      busy = true;
      const ok = await guard();
      busy = false;
      if (!ok) return;
    }
    if (layer) { dropLayer(layer); layer = null; }
    destroy();
  };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  render(panel, close);
  return close;
}

export function confirmDialog({ title, message = '', okText = 'OK', cancelText = 'キャンセル', danger = false, alert = false, cls = '' }) {
  return new Promise((resolve) => {
    let result = false;
    openSheet({
      kind: 'dialog',
      cls,
      onClose: () => resolve(result),
      render(el, close) {
        el.innerHTML = `
          <h2 class="dlg-title"></h2>
          <p class="dlg-msg"></p>
          <div class="dlg-btns">
            ${alert ? '' : '<button class="btn" data-r="0"></button>'}
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-r="1"></button>
          </div>`;
        el.querySelector('.dlg-title').textContent = title;
        el.querySelector('.dlg-msg').textContent = message;
        el.querySelector('[data-r="1"]').textContent = okText;
        if (!alert) el.querySelector('[data-r="0"]').textContent = cancelText;
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-r]');
          if (!b) return;
          result = b.dataset.r === '1';
          close();
        });
      },
    });
  });
}

let toastTimer;
/** 短いメッセージ。at={x,y} を渡すとその位置（画面上の座標が中心）に出す */
export function toast(msg, { at = null } = {}) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.style.left = at ? `${at.x}px` : '';
  t.style.top = at ? `${at.y - 18}px` : '';
  t.style.bottom = at ? 'auto' : '';
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

/** 1行入力のダイアログ。キャンセル時は null */
export function promptDialog({ title, value = '', placeholder = '', okText = 'OK', cls = '' }) {
  return new Promise((resolve) => {
    let result = null;
    openSheet({
      kind: 'dialog',
      cls,
      onClose: () => resolve(result),
      render(el, close) {
        el.innerHTML = `
          <h2 class="dlg-title"></h2>
          <form class="dlg-form"><input type="text" autocomplete="off" enterkeyhint="done"></form>
          <div class="dlg-btns">
            <button class="btn" data-r="0">キャンセル</button>
            <button class="btn btn-primary" data-r="1"></button>
          </div>`;
        el.querySelector('.dlg-title').textContent = title;
        el.querySelector('[data-r="1"]').textContent = okText;
        const input = el.querySelector('input');
        input.value = value;
        input.placeholder = placeholder;
        setTimeout(() => { input.focus(); input.select(); }, 200);
        const ok = () => { result = input.value.trim(); close(); };
        el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); ok(); });
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-r]');
          if (!b) return;
          if (b.dataset.r === '1') ok(); else close();
        });
      },
    });
  });
}
