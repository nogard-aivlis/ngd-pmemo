// プレイヤーを1人選ぶシート（HHのコピー先などに使う）
import { state, isSeated, affName } from '../store.js';
import { esc } from '../format.js';
import { openSheet } from '../ui.js';

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

/** excludeId のプレイヤーは出さない。今日の同卓者を上に並べる */
export function openPlayerPick({ title, hint = '', excludeId = null, onPick }) {
  const list = state.players
    .filter((p) => p.id !== excludeId)
    .sort((a, b) => (isSeated(b) - isSeated(a)) || collator.compare(a.name, b.name));
  openSheet({
    render(el, close) {
      el.innerHTML = `
        <div class="sheet-grip"></div>
        <h2 class="sheet-title">${esc(title)}</h2>
        ${hint ? `<small class="hint picker-hint">${esc(hint)}</small>` : ''}
        <div class="pick-list">
          ${list.length ? list.map((p) => `
            <button class="pick-row pp-row" data-id="${p.id}">
              <span class="pick-name">${isSeated(p) ? '<b class="pp-star">★</b>' : ''}${esc(p.name)}</span>
              <span class="pp-aff">${p.affiliationIds.map((id) => esc(affName(id))).join('・')}</span>
            </button>`).join('') : '<div class="hint pick-empty">ほかのプレイヤーがいません</div>'}
        </div>
        <button class="btn btn-block" data-act="close">やめる</button>`;
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="close"]')) { close(); return; }
        const row = e.target.closest('[data-id]');
        if (!row) return;
        close();
        onPick(row.dataset.id);
      });
    },
  });
}

/** ボタンから1つ選ぶ小さなダイアログ（マルチウェイでコピー先のポジションを選ぶときなど） */
export function openChoice({ title, message = '', options, onPick }) {
  openSheet({
    kind: 'dialog',
    render(el, close) {
      el.innerHTML = `
        <h2 class="dlg-title">${esc(title)}</h2>
        ${message ? `<p class="dlg-msg">${esc(message)}</p>` : ''}
        <div class="choice-grid">${options.map((o) => `<button class="auto-opt" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <div class="dlg-btns"><button class="btn" data-r="0">やめる</button></div>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]');
        if (b) { close(); onPick(b.dataset.v); return; }
        if (e.target.closest('[data-r]')) close();
      });
    },
  });
}
