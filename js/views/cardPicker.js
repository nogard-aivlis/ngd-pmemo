// 52枚のカード選択シート
import { RANKS, SUITS, cardHTML, isUnknown, unknownRowHTML } from '../cards.js';
import { openSheet, toast } from '../ui.js';

const SYM = { s: '♠︎', h: '♥︎', d: '♦︎', c: '♣︎' };

/**
 * title: 見出し
 * min / max: 選べる枚数
 * selected: 現在のカード配列
 * disabled: 選べないカード（同じエントリ内で使用済みなど）
 * autoClose: max 枚選んだら自動で閉じる
 * onDone(cards): 確定時
 */
export function openCardPicker({ title, min = 0, max = 2, selected = [], disabled = [], autoClose = false, onDone }) {
  const sel = [...selected];
  const dis = new Set(disabled);
  let done = false;

  openSheet({
    onClose: () => { if (!done) onDone?.(sel); },
    render(el, close) {
      const finish = () => {
        if (sel.length && sel.length < min) { toast(`${min}枚以上選んでください`); return; }
        done = true;
        onDone?.(sel);
        close();
      };
      const draw = () => {
        // 選んだカード：押すと外す（ランク不明のカードはここで外す）
        const slots = Array.from({ length: max }, (_, i) => (sel[i] ? `<button type="button" class="cp-slot" data-slot="${i}" aria-label="外す">${cardHTML(sel[i], 'lg')}</button>` : cardHTML(null, 'lg'))).join('');
        const grid = SUITS.map((s) => RANKS.map((r) => {
          const c = r + s;
          const idx = sel.indexOf(c);
          const state = idx >= 0 ? 'on' : dis.has(c) ? 'off' : '';
          return `<button class="cp-card s-${s} ${state}" data-c="${c}" ${state === 'off' ? 'disabled' : ''}>
              <b>${r}</b><i>${SYM[s]}</i>${idx >= 0 ? `<em>${idx + 1}</em>` : ''}
            </button>`;
        }).join('')).join('');
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <div class="cp-head">
            <h2 class="sheet-title">${title}</h2>
            <span class="hint">${min ? `${min}〜` : ''}${max}枚</span>
          </div>
          <div class="cp-slots">${slots}</div>
          <div class="cp-grid">${grid}</div>
          ${unknownRowHTML(sel)}
          <small class="hint cp-hint">上の選んだカードを押すと外せます</small>
          <div class="cp-btns">
            <button class="btn" data-act="clear">クリア</button>
            <button class="btn btn-primary" data-act="done">完了</button>
          </div>`;
      };
      draw();
      el.addEventListener('click', (e) => {
        const slot = e.target.closest('[data-slot]');
        if (slot) { sel.splice(Number(slot.dataset.slot), 1); draw(); return; }
        const card = e.target.closest('[data-c]');
        if (card) {
          const c = card.dataset.c;
          const i = isUnknown(c) ? -1 : sel.indexOf(c); // ランク不明は押すたびに足す
          if (i >= 0) sel.splice(i, 1);
          else if (sel.length < max) sel.push(c);
          else if (max <= 2) { sel.shift(); sel.push(c); } // ハンドは古い方を入れ替え
          else { toast(`最大${max}枚です`); return; }
          draw();
          if (autoClose && sel.length === max && i < 0) setTimeout(finish, 160);
          return;
        }
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'clear') { sel.length = 0; draw(); }
        if (b.dataset.act === 'done') finish();
      });
    },
  });
}
