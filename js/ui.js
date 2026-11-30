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

/** 戻るボタンで閉じられるレイヤーを開く */
export function pushLayer(onClose) {
  layers.push({ onClose });
  // history.back() の処理待ち中は、終わってから pushState する
  if (ignorePop > 0) pendingPush++;
  else history.pushState({}, '');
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
 * close({ force:true }) で guard を無視して閉じる
 */
export function openSheet({ kind = 'sheet', render, onClose, guard }) {
  const wrap = document.createElement('div');
  wrap.className = `overlay overlay-${kind}`;
  wrap.innerHTML = `<div class="${kind}" role="dialog"></div>`;
  const panel = wrap.firstElementChild;
  root().appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));

  let closed = false;
  let busy = false;
  const destroy = () => {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 200);
    onClose?.();
  };
  // 戻るボタンで閉じられたとき
  const onPop = async () => {
    if (!guard) return destroy();
    busy = true;
    const ok = await guard();
    busy = false;
    if (ok) destroy();
    else pushLayer(onPop);
  };
  pushLayer(onPop);
  const close = async ({ force = false } = {}) => {
    if (closed || busy) return;
    if (!force && guard) {
      busy = true;
      const ok = await guard();
      busy = false;
      if (!ok) return;
    }
    popLayer({ run: false });
    destroy();
  };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  render(panel, close);
  return close;
}

export function confirmDialog({ title, message = '', okText = 'OK', danger = false, alert = false }) {
  return new Promise((resolve) => {
    let result = false;
    openSheet({
      kind: 'dialog',
      onClose: () => resolve(result),
      render(el, close) {
        el.innerHTML = `
          <h2 class="dlg-title"></h2>
          <p class="dlg-msg"></p>
          <div class="dlg-btns">
            ${alert ? '' : '<button class="btn" data-r="0">キャンセル</button>'}
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-r="1"></button>
          </div>`;
        el.querySelector('.dlg-title').textContent = title;
        el.querySelector('.dlg-msg').textContent = message;
        el.querySelector('[data-r="1"]').textContent = okText;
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
export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

/** 1行入力のダイアログ。キャンセル時は null */
export function promptDialog({ title, value = '', placeholder = '', okText = 'OK' }) {
  return new Promise((resolve) => {
    let result = null;
    openSheet({
      kind: 'dialog',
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
