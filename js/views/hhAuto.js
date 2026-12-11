// HHの自動入力画面（中身はこれから作る。今は入口だけ）
import { findPlayer } from '../store.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet } from '../ui.js';

export function openHHAuto({ playerId } = {}) {
  const p = findPlayer(playerId);
  if (!p) return;
  openSheet({
    kind: 'page',
    render(el, close) {
      el.innerHTML = `
        <header class="page-bar">
          <button class="ic" data-act="cancel" aria-label="閉じる">${icon.close}</button>
          <h1>HH 自動入力<small class="page-sub">${esc(p.name)}</small></h1>
        </header>
        <div class="page-body scroll">
          <div class="page-inner">
            <div class="todo-box auto-todo">
              <b>AUTO</b>
              <p>自動入力の画面は準備中です。</p>
              <small>手入力は、詳細画面の HH 欄にある［手動］から行えます。</small>
            </div>
          </div>
        </div>`;
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="cancel"]')) close();
      });
    },
  });
}
