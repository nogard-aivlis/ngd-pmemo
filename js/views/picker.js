// 所属・タグの選択シート（複数選択＋新規作成）
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet } from '../ui.js';

/**
 * title: シートの見出し
 * getItems(): [{id,name}]（表示順）
 * selected: 選択中のid配列（直接書き換える）
 * onCreate(name): 新規作成して {id,name} を返す
 * onChange(): 選択が変わるたびに呼ばれる
 */
export function openPicker({ title, newLabel, getItems, selected, onCreate, onChange, hint = '' }) {
  openSheet({
    render(el, close) {
      let adding = false;
      const draw = () => {
        const items = getItems();
        const keep = [el.scrollTop, el.querySelector('.pick-list')?.scrollTop || 0];
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <h2 class="sheet-title">${esc(title)}</h2>
          ${hint ? `<small class="hint picker-hint">${esc(hint)}</small>` : ''}
          <div class="pick-list">
            ${items.map((it) => `
              <button class="pick-row ${selected.includes(it.id) ? 'on' : ''}" data-act="toggle" data-id="${esc(it.id)}">
                <span class="pick-box">${icon.check}</span><span class="pick-name">${esc(it.name)}</span>
              </button>`).join('')}
            ${items.length ? '' : '<div class="hint pick-empty">まだありません。「新規」から追加してください</div>'}
          </div>
          ${adding
            ? `<form class="pick-new" data-act="none">
                 <input id="pick-input" type="text" placeholder="${esc(newLabel)}を入力" autocomplete="off" enterkeyhint="done">
                 <button class="btn btn-primary" type="submit">追加</button>
               </form>`
            : `<button class="pick-row pick-add" data-act="add">${icon.plus}<span>新規</span></button>`}
          <button class="btn btn-block" data-act="close">完了</button>`;
        el.scrollTop = keep[0];
        const list = el.querySelector('.pick-list');
        if (list) list.scrollTop = keep[1];
        if (adding) {
          const f = el.querySelector('.pick-new');
          const input = el.querySelector('#pick-input');
          input.focus();
          f.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = input.value.trim();
            if (!name) return;
            const it = onCreate(name);
            if (!it) return; // 作れない名前（所属のプライベートなど。v1.64.0〜）
            if (!selected.includes(it.id)) selected.push(it.id);
            adding = false;
            onChange();
            draw();
          });
        }
      };
      draw();
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'toggle': {
            const id = b.dataset.id;
            const i = selected.indexOf(id);
            if (i >= 0) selected.splice(i, 1);
            else selected.push(id);
            onChange();
            // 描き直すとリストが先頭に戻るので、押した行のチェックだけ切り替える
            b.classList.toggle('on', i < 0);
            break;
          }
          case 'add': adding = true; draw(); break;
          case 'close': close(); break;
        }
      });
    },
  });
}
