// レートの追加ダイアログ（HH編集画面とシステム画面で共用）
import { state, uid, commit } from '../store.js';
import { rateLabel } from '../format.js';
import { openSheet, toast } from '../ui.js';

export const sameRate = (a, b) => !!a && !!b && +a.sb === +b.sb && +a.bb === +b.bb && +a.ante === +b.ante;
export const defaultRate = () => state.rates.find((r) => r.id === state.defaultRateId) || state.rates[0];

/** 新しいレートを入力して保存。onSaved(rate) */
export function openRateDialog({ onSaved } = {}) {
  let saved = null;
  openSheet({
    kind: 'dialog',
    onClose: () => { if (saved) onSaved?.(saved); },
    render(el, close) {
      el.innerHTML = `
        <h2 class="dlg-title">レートを追加</h2>
        <div class="rate-inputs">
          <label><span>SB</span><input type="text" inputmode="numeric" data-k="sb" placeholder="100"></label>
          <b>-</b>
          <label><span>BB</span><input type="text" inputmode="numeric" data-k="bb" placeholder="200"></label>
          <b>/</b>
          <label><span>BBante</span><input type="text" inputmode="numeric" data-k="ante" placeholder="0"></label>
        </div>
        <p class="rate-preview" id="rate-prev"></p>
        <div class="dlg-btns">
          <button class="btn" data-r="0">キャンセル</button>
          <button class="btn btn-primary" data-r="1">追加</button>
        </div>`;
      const v = { sb: '', bb: '', ante: '' };
      const prev = el.querySelector('#rate-prev');
      const upd = () => {
        prev.textContent = v.sb && v.bb ? rateLabel({ sb: +v.sb, bb: +v.bb, ante: +(v.ante || 0) }) : 'SBとBBを入力してください';
      };
      upd();
      el.addEventListener('input', (e) => {
        const k = e.target.dataset.k;
        if (!k) return;
        e.target.value = e.target.value.replace(/[^\d]/g, '');
        v[k] = e.target.value;
        upd();
      });
      el.querySelector('[data-k="sb"]').focus();
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        if (b.dataset.r === '0') return close();
        if (!(+v.sb > 0) || !(+v.bb > 0)) return toast('SBとBBを入力してください');
        const r = { sb: +v.sb, bb: +v.bb, ante: +(v.ante || 0) };
        const hit = state.rates.find((x) => sameRate(x, r));
        if (hit) saved = hit;
        else {
          saved = { id: uid('r'), ...r };
          state.rates.push(saved);
          commit();
        }
        close();
      });
    },
  });
}
