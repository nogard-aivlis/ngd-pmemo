// 52枚からカードを選ぶシート
import { RANKS, SUITS, cardHTML } from '../cards.js';
import { esc } from '../format.js';
import { openSheet } from '../ui.js';

const rankIdx = (c) => RANKS.indexOf(c[0]);
/** ホールカードは強い順に並べる */
export const sortHand = (cards) => [...cards].sort((a, b) => rankIdx(a) - rankIdx(b) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]));

/**
 * title: 見出し
 * max: 最大枚数 / min: 最小枚数（完了に必要）
 * groups: スロットの区切り（ボードなら [3,1,1]）
 * cards: 現在のカード
 * disabled: 他の欄で使用中のカード（選べない）
 * sort: true ならホールカードとして並べ替え
 * onDone(cards)
 */
export function openCardPicker({ title, max, min = 0, groups = null, cards = [], disabled = [], sort = false, onDone }) {
  const picked = [...cards];
  let target = Math.min(picked.length, max - 1);
  let done = false;

  openSheet({
    onClose: () => { if (done) onDone(sort ? sortHand(picked) : picked.filter(Boolean)); },
    render(el, close) {
      const draw = () => {
        const g = groups || [max];
        let i = 0;
        const slots = g
          .map((n) => {
            let s = '';
            for (let k = 0; k < n; k++, i++) {
              s += `<button class="slot ${i === target ? 'target' : ''}" data-act="slot" data-i="${i}">${cardHTML(picked[i], 'lg')}</button>`;
            }
            return `<span class="slot-grp">${s}</span>`;
          })
          .join('');
        const count = picked.filter(Boolean).length;
        const okEnabled = count >= min && (min === 0 || picked.slice(0, count).every(Boolean));
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <div class="cp-head">
            <h2 class="sheet-title">${esc(title)}</h2>
            <small class="hint">${min ? `${min}〜${max}枚` : `0〜${max}枚`}</small>
          </div>
          <div class="slots">${slots}</div>
          <div class="cp-grid">
            ${SUITS.map((s) => RANKS.map((r) => {
              const c = r + s;
              const isPicked = picked.includes(c);
              const isDis = disabled.includes(c);
              return `<button class="cp-card ${isPicked ? 'picked' : ''}" data-act="card" data-c="${c}" ${isDis ? 'disabled' : ''}>${cardHTML(c)}</button>`;
            }).join('')).join('')}
          </div>
          <div class="cp-btns">
            <button class="btn" data-act="clear">クリア</button>
            <button class="btn btn-primary" data-act="ok" ${okEnabled ? '' : 'disabled'}>決定</button>
          </div>
          ${min && !okEnabled ? `<small class="hint cp-note">${min}枚以上選んでください</small>` : ''}`;
      };
      const compact = () => {
        // 空きを詰める
        const f = picked.filter(Boolean);
        picked.length = 0;
        picked.push(...f);
      };
      draw();
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b || b.disabled) return;
        switch (b.dataset.act) {
          case 'card': {
            const c = b.dataset.c;
            const at = picked.indexOf(c);
            if (at >= 0) picked.splice(at, 1); // 選択済みをタップ → 外す
            else if (picked.length < max) picked.push(c); // 空きに追加
            else picked[max - 1] = c; // 満杯なら最後の1枚を入れ替え
            target = Math.min(picked.length, max - 1);
            draw();
            break;
          }
          case 'slot': {
            const i = +b.dataset.i;
            if (picked[i]) { picked.splice(i, 1); compact(); }
            target = Math.min(picked.length, max - 1);
            draw();
            break;
          }
          case 'clear': picked.length = 0; target = 0; draw(); break;
          case 'ok': done = true; close(); break;
        }
      });
    },
  });
}
