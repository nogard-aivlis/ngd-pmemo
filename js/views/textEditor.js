// 外見・メモだけを書き足す画面（詳細表示の「＋ 追加」から開く）
import { commit, findPlayer, sameText } from '../store.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet, confirmDialog, toast } from '../ui.js';
import { infoButtonHTML } from './info.js';
import { attachLooks } from './looks.js';

const LABEL = { appearance: '外見', memo: 'メモ' };

/** field: 'appearance' | 'memo' */
export function openTextEditor({ playerId, field }) {
  const p = findPlayer(playerId);
  if (!p || !LABEL[field]) return;
  const initial = p[field] || '';
  let value = initial;

  openSheet({
    kind: 'page',
    dirty: () => value.replace(/\s+$/, '') !== initial.replace(/\s+$/, ''),
    // 開いたときに末尾へ足す改行だけなら「変更なし」とみなす
    guard: async () =>
      value.replace(/\s+$/, '') === initial.replace(/\s+$/, '') ||
      confirmDialog({ title: '編集内容を破棄しますか？', message: '保存していない変更は失われます。', okText: '破棄', danger: true }),
    render(el, close) {
      el.innerHTML = `
        <header class="page-bar">
          <button class="ic" data-act="cancel" aria-label="キャンセル">${icon.close}</button>
          <h1>${LABEL[field]}の追加<small class="page-sub">${esc(p.name)}</small></h1>
          ${infoButtonHTML()}
          <button class="btn btn-primary btn-sm" data-act="save">保存</button>
        </header>
        <div class="page-body scroll">
          <div class="page-inner">
            <label class="field">
              <span class="field-label">${LABEL[field]}<small>（今の内容の続きに書けます）</small></span>
              <textarea id="txt" rows="6"></textarea>
            </label>
            ${field === 'appearance' ? '<div class="lk-wrap" id="lk-app"></div>' : ''}
          </div>
        </div>`;
      const ta = el.querySelector('#txt');
      ta.value = initial;
      if (field === 'appearance') attachLooks(el.querySelector('#lk-app'), ta); // 外見の候補（v47〜）
      const autoGrow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
      autoGrow();
      ta.addEventListener('input', () => { value = ta.value; autoGrow(); });
      // 開いたら末尾（新しい行）にカーソルを置く
      setTimeout(() => {
        if (ta.value && !ta.value.endsWith('\n')) { ta.value += '\n'; value = ta.value; autoGrow(); }
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }, 250);
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'cancel') close();
        if (b.dataset.act === 'save') {
          const v = value.replace(/\s+$/, ''); // 末尾の空行は保存しない
          if (v !== (p[field] || '')) {
            if (field === 'appearance' && !sameText(p[field], v)) p.appearanceAt = Date.now(); // 外見の更新日（改行・空白だけでは変えない）
            p[field] = v;
            p.updatedAt = Date.now();
            commit();
            toast('保存しました');
          }
          close({ force: true });
        }
      });
    },
  });
}
