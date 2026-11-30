// リストの表示設定（ボトムシート）
import { state, commit } from '../store.js';
import { esc } from '../format.js';
import { openSheet } from '../ui.js';

export function openFilterSheet() {
  openSheet({
    render(el, close) {
      const draw = () => {
        const s = state.settings;
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <h2 class="sheet-title">表示設定</h2>
          <div class="row">
            <span>同卓者のみ表示</span>
            <button class="switch ${s.seatedOnly ? 'on' : ''}" data-act="seated" role="switch" aria-checked="${s.seatedOnly}"><i></i></button>
          </div>
          <div class="row">
            <span>並び替え</span>
            <div class="seg">
              <button class="${s.sort === 'abc' ? 'on' : ''}" data-act="sort" data-v="abc">ABC</button>
              <button class="${s.sort === 'updated' ? 'on' : ''}" data-act="sort" data-v="updated">更新日時</button>
            </div>
          </div>
          <div class="row row-col">
            <div class="row-head"><span>タグで絞り込み</span>${s.tagFilter.length ? '<button class="link" data-act="clear">すべてOFF</button>' : ''}</div>
            <small class="hint">ONのタグのどれかを持つプレイヤーだけを表示します</small>
            <div class="chips chips-pick">
              ${state.tags.length ? state.tags.map((t) => `<button class="chip chip-toggle ${s.tagFilter.includes(t.id) ? 'on' : ''}" data-act="tag" data-id="${t.id}">${esc(t.name)}</button>`).join('') : '<small class="hint">タグがまだありません</small>'}
            </div>
          </div>
          <button class="btn btn-block" data-act="close">閉じる</button>`;
      };
      draw();
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const s = state.settings;
        switch (b.dataset.act) {
          case 'seated': s.seatedOnly = !s.seatedOnly; break;
          case 'sort': s.sort = b.dataset.v; break;
          case 'tag': {
            const id = b.dataset.id;
            s.tagFilter = s.tagFilter.includes(id) ? s.tagFilter.filter((x) => x !== id) : [...s.tagFilter, id];
            break;
          }
          case 'clear': s.tagFilter = []; break;
          case 'close': close(); return;
        }
        commit();
        draw();
      });
    },
  });
}
