// HH編集画面（RFI情報・3bet情報・HH）
import { state, uid, commit, findPlayer, useRate, POSITIONS, SITUATIONS, seatOk, PF_ACTIONS, SIT_LABEL, PF_LABEL } from '../store.js';
import { esc, fmtRatio, rateLabel } from '../format.js';
import { cardHTML, sortCards, sortBoard } from '../cards.js';
import { hhLineHTML, villainList, sortPositions, ACTION_TOKENS, NOTE_TOKENS, DIGIT_TOKENS, sanitizeAction, sanitizeNote, setKeyboard, kbdButtonHTML, tokHTML } from '../hh.js';
import { icon } from '../icons.js';
import { openSheet, confirmDialog, toast } from '../ui.js';
import { openCardPicker } from './cardPicker.js';
import { hasSame } from '../dedup.js';
import { swapHH } from '../hhSwap.js';
import { openPlayerPick, openChoice } from './playerPick.js';
import { infoButtonHTML } from './info.js';

const KIND_LABEL = { rfi: 'RFI情報', coldcall: 'cc情報', threebet: '3bet情報', hh: 'HH' };
const sameRate = (a, b) => a && b && +a.sb === +b.sb && +a.bb === +b.bb && +a.ante === +b.ante;
const defaultRate = () => {
  const r = state.rates.find((x) => x.id === state.defaultRateId) || state.rates[0];
  return { sb: r.sb, bb: r.bb, ante: r.ante };
};
const num = (v) => (v === '' || v == null ? NaN : Number(v));

const emptyOf = {
  // vs*：RFI後に3betなどを受けたときの記録（任意）。vsAct: '3'=3bet / 'c4'=cold4bet、myAct: r/c/f
  // limp: リンプイン（ONならオープン額は使わない）
  rfi: (rate) => ({ position: null, amount: '', limp: false, cards: [], rate: rate || defaultRate(), vsPos: null, vsAct: null, vsAmount: '', vsJam: false, myAct: null }),
  coldcall: (rate, three = false) => ({ position: null, villainPos: null, amount: '', three, cards: [], rate: rate || defaultRate() }),  // three: 3cc（3betへのコールドコール）
  threebet: (rate) => ({ position: null, villainPos: null, openAmount: '', amount: '', cc: 0, cards: [], rate: rate || defaultRate() }),
  hh: () => ({ situation: null, multiway: false, straddle: false, heroPos: null, pfAction: null, villainPos: [], board: [], cards: [], action: '', note: '' }),
};

/**
 * 追加：openHHEditor({ playerId })  ／ 1セクションだけ追加：openHHEditor({ playerId, only: 'rfi' })
 * 編集：openHHEditor({ playerId, edit: { kind: 'rfi'|'coldcall'|'threebet'|'hh', id } })
 */
/**
 * preset：HHを最初から入れた状態で開く（別のプレイヤーからのコピー用。only: 'hh' と一緒に使う）
 */
export function openHHEditor({ playerId, edit = null, only = null, three = false, preset = null, pos = null, onSaved } = {}) {
  const player = findPlayer(playerId);
  if (!player) return;
  const entry = edit ? player[edit.kind].find((x) => x.id === edit.id) : null;
  if (edit && !entry) return;

  const d = { rfi: emptyOf.rfi(), coldcall: emptyOf.coldcall(null, three), threebet: emptyOf.threebet(), hh: emptyOf.hh() };
  if (entry) {
    const copy = JSON.parse(JSON.stringify(entry));
    d[edit.kind] = { ...d[edit.kind], ...copy };
    if (edit.kind !== 'hh') d[edit.kind].amount = String(entry.amount ?? '');
    if (edit.kind === 'threebet') { d.threebet.openAmount = String(entry.openAmount ?? ''); d.threebet.cc = Number(entry.cc) || 0; }
    if (edit.kind === 'hh') { d.hh.villainPos = villainList(entry); d.hh.multiway = !!entry.multiway; d.hh.straddle = !!entry.straddle; }
    if (edit.kind === 'coldcall') d.coldcall.three = !!entry.three;
    if (edit.kind === 'rfi') {
      d.rfi.limp = !!entry.limp;
      d.rfi.vsPos = entry.vsPos || null; d.rfi.vsAct = entry.vsAct || null; d.rfi.myAct = entry.myAct || null;
      d.rfi.vsJam = !!entry.vsJam; d.rfi.vsAmount = entry.vsAmount ? String(entry.vsAmount) : '';
    }
  }
  // cc は 3cc のチェックで表題が変わる
  const label = (k) => (k === 'coldcall' && d.coldcall.three ? '3cc情報' : KIND_LABEL[k]);
  const sections = edit ? [edit.kind] : only ? [only] : ['rfi', 'coldcall', 'threebet', 'hh'];
  if (preset && !edit) d.hh = { ...emptyOf.hh(), ...JSON.parse(JSON.stringify(preset)) };
  // pos：1セクションの追加で、自分の席を最初から入れる（一覧の見出し BBcc・SBcc から。v60〜）
  if (pos && only && !edit && d[only] && 'position' in d[only]) d[only].position = pos;
  const initial = JSON.stringify(d);
  const isDirty = () => JSON.stringify(d) !== initial;

  const touched = {
    rfi: () => !!(d.rfi.position || d.rfi.amount !== '' || d.rfi.limp || d.rfi.cards.length || d.rfi.vsPos || d.rfi.vsAct || d.rfi.vsAmount !== '' || d.rfi.vsJam || d.rfi.myAct),
    coldcall: () => !!(d.coldcall.position || d.coldcall.villainPos || d.coldcall.amount !== '' || d.coldcall.cards.length),
    threebet: () => !!(d.threebet.position || d.threebet.villainPos || d.threebet.openAmount !== '' || d.threebet.amount !== '' || d.threebet.cc > 0 || d.threebet.cards.length),
    hh: () => {
      const h = d.hh;
      return !!(h.situation || h.multiway || h.straddle || h.heroPos || h.pfAction || h.villainPos.length || h.board.length || h.cards.length || h.action || h.note);
    },
  };
  const errors = () => {
    const e = [];
    const check = (k) => sections.includes(k) && (touched[k]() || edit);
    if (check('rfi') && !d.rfi.limp && !(num(d.rfi.amount) > 0)) e.push('RFI：オープン額を入力するか、リンプインにチェックしてください');
    if (check('coldcall') && !(num(d.coldcall.amount) > 0)) e.push(d.coldcall.three ? '3cc：相手の3bet額を入力してください' : 'cc：相手のオープン額を入力してください');
    if (check('threebet')) {
      if (!(num(d.threebet.openAmount) > 0)) e.push('3bet：相手のopen額を入力してください');
      if (!(num(d.threebet.amount) > 0)) e.push('3bet：3bet額を入力してください');
    }
    if (check('hh') && d.hh.board.length < 3) e.push('HH：ボードを3〜5枚選んでください');
    return e;
  };
  const anyTouched = () => sections.some((k) => touched[k]());

  openSheet({
    kind: 'page',
    dirty: isDirty,
    guard: async () =>
      !isDirty() ||
      confirmDialog({ title: '入力内容を破棄しますか？', message: '追加・保存していない内容は失われます。', okText: '破棄', danger: true }),
    render(el, close) {
      const title = edit ? `${label(edit.kind)}の編集` : only ? `${label(only)}の追加` : 'HH編集';
      el.innerHTML = `
        <header class="page-bar">
          <button class="ic" data-act="cancel" aria-label="キャンセル">${icon.close}</button>
          <h1>${title}<small class="page-sub">${esc(player.name)}</small></h1>
          ${infoButtonHTML('', only === 'hh' || edit?.kind === 'hh' ? 'hh' : 'list')}
          <button class="btn btn-primary btn-sm" data-act="save">${edit ? '保存' : '追加'}</button>
        </header>
        <div class="page-body scroll"><div class="page-inner" id="hh-body"></div></div>`;
      const body = el.querySelector('#hh-body');
      let activeField = 'action'; // 記号ボタンの入力先
      let kbd = false; // システムのキーボードを出すか（普段は出さない）
      const scroller = el.querySelector('.page-body');
      const saveBtn = el.querySelector('[data-act="save"]');

      // ---------- 部品 ----------
      const seg = (k, field, list) => `
        <div class="seg seg-wrap">
          ${list.map((p) => `<button class="${d[k][field] === p ? 'on' : ''}" data-act="pick" data-k="${k}" data-f="${field}" data-v="${p}">${p}</button>`).join('')}
        </div>`;
      // 自分の席と相手（先にアクションした人）の席：ありえない組み合わせのボタンは押せなくする（cc・3cc・3bet）
      // 選んでいるボタンは、外せるように押せるままにする（古い記録で組み合わせが合わない場合）
      const seatSeg = (k, field) => {
        const isHero = field === 'position';
        return `
        <div class="seg seg-wrap">
          ${POSITIONS.map((p) => {
            const on = d[k][field] === p;
            const ok = isHero ? seatOk(p, d[k].villainPos) : seatOk(d[k].position, p);
            return `<button class="${on ? 'on' : ''}" data-act="pick" data-k="${k}" data-f="${field}" data-v="${p}" ${on || ok ? '' : 'disabled'}>${p}</button>`;
          }).join('')}
        </div>`;
      };
      // 値と表示が違う選択ボタン（例：'c4' を「cold4bet」と表示）
      // レートを選んだら：そのセクションに入れ、デフォルトも変える。
      // まだ何も入力していないほかのセクションも同じレートにそろえる
      const setRate = (k, r) => {
        const v = { sb: r.sb, bb: r.bb, ante: r.ante };
        d[k].rate = v;
        for (const k2 of ['rfi', 'coldcall', 'threebet']) if (k2 !== k && sections.includes(k2) && !touched[k2]()) d[k2].rate = { ...v };
        useRate(r);
      };
      const segL = (k, field, list) => `
        <div class="seg seg-wrap">
          ${list.map(([v, t]) => `<button class="${d[k][field] === v ? 'on' : ''}" data-act="pick" data-k="${k}" data-f="${field}" data-v="${v}">${t}</button>`).join('')}
        </div>`;
      const slots = (k, field, max, hint) => {
        const shown = field === 'board' ? sortBoard(d[k][field]) : sortCards(d[k][field]);
        return `
        <button class="card-slots" data-act="cards" data-k="${k}" data-f="${field}">
          ${Array.from({ length: max }, (_, i) => `${i === 3 || i === 4 ? '<span class="slot-gap"></span>' : ''}${cardHTML(shown[i], 'lg')}`).join('')}
          <span class="slot-hint">${d[k][field].length ? '' : hint}</span>
        </button>`;
      };
      const rateChips = (k) => {
        const cur = d[k].rate;
        const known = state.rates.some((r) => sameRate(r, cur));
        return `
          <div class="chips chips-pick rate-chips">
            ${state.rates.map((r) => `<button class="chip chip-toggle ${sameRate(r, cur) ? 'on' : ''}" data-act="rate" data-k="${k}" data-id="${r.id}">${esc(rateLabel(r))}</button>`).join('')}
            ${known ? '' : `<button class="chip chip-toggle on">${esc(rateLabel(cur))}</button>`}
            <button class="chip chip-toggle chip-add" data-act="rate-add" data-k="${k}">＋ 追加</button>
          </div>`;
      };
      const amountInput = (k, field, label, previewKey) => `
        <label class="field field-inline">
          <span class="field-label">${label}</span>
          <span class="amount-wrap">
            <input type="text" inputmode="decimal" data-k="${k}" data-f="${field}" value="${esc(d[k][field])}" placeholder="0" autocomplete="off">
            ${previewKey ? `<em class="ratio-preview" data-preview="${previewKey}">${preview[previewKey]()}</em>` : ''}
          </span>
        </label>`;
      // arrows=true：バックスペースの代わりにカーソル移動（◀ ▶）を置く
      // アクション欄・備考欄を並べ、その下に記号ボタンをまとめる。ボタンは選んでいる欄（緑の枠）に入力する
      const textFields = () => `
        <div class="tf-row"><span class="tf-label">アクション</span>
          <input type="text" class="mono ${activeField === 'action' ? 'is-target' : ''}" data-k="hh" data-f="action" value="${esc(d.hh.action)}" inputmode="${kbd ? 'text' : 'none'}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></div>
        <div class="tf-row"><span class="tf-label">備考</span>
          <input type="text" class="mono ${activeField === 'note' ? 'is-target' : ''}" data-k="hh" data-f="note" value="${esc(d.hh.note)}" inputmode="${kbd ? 'text' : 'none'}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></div>
        <div class="tf-hint-row"><p class="tf-hint">ボタンは、選んでいる欄（緑の枠）に入力されます</p>${kbdButtonHTML(kbd)}</div>
        <div class="tok-group"><div class="tok-title">アクション</div><div class="tokens">
          ${ACTION_TOKENS.map((t) => `<button class="tok" data-tok="${esc(t)}">${esc(t)}</button>`).join('')}
          <span class="tok-arrows"><button class="tok tok-arrow" data-tok="LEFT" aria-label="カーソルを左へ">◀</button><button class="tok tok-arrow" data-tok="RIGHT" aria-label="カーソルを右へ">▶</button></span>
        </div></div>
        <div class="tok-group"><div class="tok-title">数字</div><div class="tokens tokens-digits">
          ${DIGIT_TOKENS.map((t) => `<button class="tok" data-tok="${esc(t)}">${esc(t)}</button>`).join('')}
        </div></div>
        <div class="tok-group"><div class="tok-title">備考</div><div class="tokens">
          ${NOTE_TOKENS.map(tokHTML).join('')}
          <button class="tok tok-bs" data-tok="BS" aria-label="1文字消す">⌫</button>
        </div></div>`;

      const preview = {
        coldcall: () => {
          const r = num(d.coldcall.amount) / d.coldcall.rate.bb;
          return Number.isFinite(r) && r > 0 ? `= ${fmtRatio(r)}bb` : '';
        },
        rfi: () => {
          if (d.rfi.limp) return '= L';
          const r = num(d.rfi.amount) / d.rfi.rate.bb;
          return Number.isFinite(r) && r > 0 ? `= ${fmtRatio(r)}bb` : '';
        },
        rfivs: () => {
          if (d.rfi.vsJam) return '';
          const r = num(d.rfi.vsAmount) / (d.rfi.limp ? d.rfi.rate.bb : num(d.rfi.amount));
          return Number.isFinite(r) && r > 0 ? `= ${fmtRatio(r)}x` : '';
        },
        threebet: () => {
          const r = num(d.threebet.amount) / num(d.threebet.openAmount);
          return Number.isFinite(r) && r > 0 ? `= ${fmtRatio(r)}x${d.threebet.cc > 0 ? `（cc:${d.threebet.cc}）` : ''}` : '';
        },
      };

      const head = (k) => `<div class="hh-sec-head"><h2>${label(k)}</h2>${!edit && touched[k]() ? `<button class="link" data-act="clear" data-k="${k}">クリア</button>` : ''}</div>`;

      const sectionHTML = {
        rfi: () => `
          <section class="hh-sec" data-sec="rfi">
            ${head('rfi')}
            <div class="field"><span class="field-label">ポジション</span>${seg('rfi', 'position', POSITIONS)}</div>
            <div class="cc-amount">
              <label class="field field-inline">
                <span class="field-label">オープン額</span>
                <span class="amount-wrap">
                  <input type="text" inputmode="decimal" data-k="rfi" data-f="amount" value="${esc(d.rfi.amount)}" placeholder="${d.rfi.limp ? 'リンプ' : '0'}" autocomplete="off" ${d.rfi.limp ? 'disabled' : ''}>
                  <em class="ratio-preview" data-preview="rfi">${preview.rfi()}</em>
                </span>
              </label>
              <button class="check cc-check ${d.rfi.limp ? 'on' : ''}" data-act="limp" role="checkbox" aria-checked="${d.rfi.limp}"><span class="pick-box">${icon.check}</span>リンプイン</button>
            </div>
            <div class="field"><span class="field-label">ハンド</span>${slots('rfi', 'cards', 2, 'タップして選択（0〜2枚）')}</div>
            <div class="field"><span class="field-label">レート</span>${rateChips('rfi')}</div>
            <div class="sub-sec">
              <div class="sub-sec-title">3bet などを受けたとき<small>（任意）</small></div>
              <div class="field"><span class="field-label">相手のポジション</span>${seg('rfi', 'vsPos', POSITIONS)}</div>
              <div class="field"><span class="field-label">アクション</span>${segL('rfi', 'vsAct', [['3', '3bet'], ['c4', 'cold4bet']])}</div>
              <div class="cc-amount">
                <label class="field field-inline">
                  <span class="field-label">額</span>
                  <span class="amount-wrap">
                    <input type="text" inputmode="decimal" data-k="rfi" data-f="vsAmount" value="${esc(d.rfi.vsAmount)}" placeholder="${d.rfi.vsJam ? 'Jam' : '0'}" autocomplete="off" ${d.rfi.vsJam ? 'disabled' : ''}>
                    <em class="ratio-preview" data-preview="rfivs">${preview.rfivs()}</em>
                  </span>
                </label>
                <button class="check cc-check ${d.rfi.vsJam ? 'on' : ''}" data-act="vsjam" role="checkbox" aria-checked="${d.rfi.vsJam}"><span class="pick-box">${icon.check}</span>Jam</button>
              </div>
              <div class="field"><span class="field-label">行ったアクション</span>${seg('rfi', 'myAct', ['r', 'c', 'f'])}</div>
            </div>
          </section>`,
        coldcall: () => `
          <section class="hh-sec" data-sec="coldcall">
            ${head('coldcall')}
            <div class="field"><span class="field-label">ポジション</span>${seatSeg('coldcall', 'position')}</div>
            <div class="field"><span class="field-label">相手のポジション</span>${seatSeg('coldcall', 'villainPos')}</div>
            <div class="cc-amount">
              ${amountInput('coldcall', 'amount', d.coldcall.three ? '相手の3bet額' : '相手のオープン額', 'coldcall')}
              <button class="check cc-check ${d.coldcall.three ? 'on' : ''}" data-act="three" role="checkbox" aria-checked="${d.coldcall.three}"><span class="pick-box">${icon.check}</span>3cc</button>
            </div>
            <div class="field"><span class="field-label">ハンド</span>${slots('coldcall', 'cards', 2, 'タップして選択（0〜2枚）')}</div>
            <div class="field"><span class="field-label">レート</span>${rateChips('coldcall')}</div>
          </section>`,
        threebet: () => `
          <section class="hh-sec" data-sec="threebet">
            ${head('threebet')}
            <div class="field"><span class="field-label">ポジション</span>${seatSeg('threebet', 'position')}</div>
            <div class="field"><span class="field-label">相手のポジション<small>（オープンした人）</small></span>${seatSeg('threebet', 'villainPos')}</div>
            ${amountInput('threebet', 'openAmount', '相手のopen額')}
            <div class="tb-row">
              ${amountInput('threebet', 'amount', '3bet額', 'threebet')}
              <div class="field field-cc">
                <span class="field-label">cc</span>
                <div class="stepper">
                  <button data-act="cc" data-v="-1" aria-label="減らす">−</button>
                  <input type="text" inputmode="numeric" maxlength="1" data-k="threebet" data-f="cc" value="${d.threebet.cc}">
                  <button data-act="cc" data-v="1" aria-label="増やす">＋</button>
                </div>
              </div>
            </div>
            <div class="field"><span class="field-label">ハンド</span>${slots('threebet', 'cards', 2, 'タップして選択（0〜2枚）')}</div>
            <div class="field"><span class="field-label">レート</span>${rateChips('threebet')}</div>
          </section>`,
        hh: () => `
          <section class="hh-sec" data-sec="hh">
            ${head('hh')}
            <div class="field">
              <div class="field-label-row">
                <span class="field-label">シチュエーション</span>
                <span class="hh-sit-checks">
                  <button class="check ${d.hh.multiway ? 'on' : ''}" data-act="multiway" role="checkbox" aria-checked="${d.hh.multiway}"><span class="pick-box">${icon.check}</span>マルチウェイ</button>
                  <button class="check ${d.hh.straddle ? 'on' : ''}" data-act="straddle" role="checkbox" aria-checked="${d.hh.straddle}"><span class="pick-box">${icon.check}</span>ストラドル</button>
                </span>
              </div>
              ${segL('hh', 'situation', SITUATIONS.map((v) => [v, SIT_LABEL[v] || v]))}
            </div>
            <div class="field"><span class="field-label">プレイヤーのポジション</span>${seg('hh', 'heroPos', POSITIONS)}</div>
            <div class="field"><span class="field-label">PFアクション</span>${segL('hh', 'pfAction', PF_ACTIONS.map((v) => [v, PF_LABEL[v] || v]))}</div>
            <div class="field"><span class="field-label">相手のポジション<small>（複数選択可）</small></span>
              <div class="seg seg-wrap">
                ${POSITIONS.map((p) => `<button class="${d.hh.villainPos.includes(p) ? 'on' : ''}" data-act="pickm" data-v="${p}">${p}</button>`).join('')}
              </div>
            </div>
            <div class="field"><span class="field-label">ボード<em class="req">3〜5枚</em></span>${slots('hh', 'board', 5, '')}</div>
            <div class="field"><span class="field-label">プレイヤーのハンド</span>${slots('hh', 'cards', 2, 'タップして選択（0〜2枚）')}</div>
            ${textFields()}
            <div class="hh-preview"><span class="field-label">表示</span><div id="hh-prev">${touched.hh() ? hhLineHTML(d.hh) : '<span class="hint">入力するとここに1行で表示されます</span>'}</div></div>
          </section>`,
      };

      const refreshButtons = () => { saveBtn.disabled = edit ? false : !anyTouched(); };
      const refreshHead = (k) => {
        const h = body.querySelector(`[data-sec="${k}"] .hh-sec-head`);
        if (h) h.outerHTML = head(k);
      };
      const refreshLive = (k) => {
        for (const key of Object.keys(preview)) {
          const p = body.querySelector(`[data-preview="${key}"]`);
          if (p) p.textContent = preview[key]();
        }
        const hp = body.querySelector('#hh-prev');
        if (hp) hp.innerHTML = touched.hh() ? hhLineHTML(d.hh) : '<span class="hint">入力するとここに1行で表示されます</span>';
        if (k && !edit) refreshHead(k);
        refreshButtons();
      };
      const draw = () => {
        const y = scroller.scrollTop;
        body.innerHTML = sections.map((k) => sectionHTML[k]()).join('') +
          (edit && edit.kind === 'hh' ? '<button class="btn btn-block btn-copy" data-act="copy-swap">⇄ 相手側の視点で、別のプレイヤーにコピー</button>' : '') +
          (edit ? `<button class="btn btn-block btn-danger-outline" data-act="delete">この${label(edit.kind).replace('情報', '')}を削除</button>` : '');
        scroller.scrollTop = y;
        refreshButtons();
      };
      draw();

      // テキスト入力（再描画せずにプレビューだけ更新してフォーカスを保つ）
      body.addEventListener('input', (e) => {
        const t = e.target;
        const { k, f } = t.dataset;
        if (!f) return;
        let v = t.value;
        if (k === 'hh') v = f === 'action' ? sanitizeAction(v) : sanitizeNote(v);
        else if (f === 'cc') v = v.replace(/\D/g, '').slice(-1) || '';
        else v = v.replace(/[^\d.]/g, '');
        if (v !== t.value) t.value = v;
        d[k][f] = f === 'cc' ? Number(v || 0) : v;
        refreshLive(k);
      });
      body.addEventListener('focusout', (e) => {
        if (e.target.dataset.f === 'cc' && e.target.value === '') e.target.value = '0';
      });
      body.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); e.target.blur(); }
      });

      // 記号ボタン：入力欄からフォーカスを奪わない
      body.addEventListener('mousedown', (e) => { if (e.target.closest('[data-tok]')) e.preventDefault(); });
      body.addEventListener('focusin', (e) => {
        if (e.target.dataset?.k !== 'hh' || !['action', 'note'].includes(e.target.dataset.f)) return;
        activeField = e.target.dataset.f;
        body.querySelectorAll('input[data-k="hh"][data-f="action"], input[data-k="hh"][data-f="note"]').forEach((i) => i.classList.toggle('is-target', i.dataset.f === activeField));
      });
      body.addEventListener('click', (e) => {
        const tk = e.target.closest('[data-tok]');
        if (!tk) return;
        const input = body.querySelector(`input[data-k="hh"][data-f="${activeField}"]`);
        if (!input) return;
        if (tk.dataset.tok === 'KBD') {
          kbd = !kbd;
          tk.outerHTML = kbdButtonHTML(kbd);
          setKeyboard([...body.querySelectorAll('input[data-k="hh"][data-f="action"], input[data-k="hh"][data-f="note"]')], input, kbd);
          return;
        }
        const focused = document.activeElement === input;
        const start = focused ? input.selectionStart : input.value.length;
        const end = focused ? input.selectionEnd : input.value.length;
        if (tk.dataset.tok === 'LEFT' || tk.dataset.tok === 'RIGHT') {
          // カーソルを1文字分動かす（範囲選択中なら、その左端／右端へ）
          const pos = tk.dataset.tok === 'LEFT'
            ? (start !== end ? start : Math.max(0, start - 1))
            : (start !== end ? end : Math.min(input.value.length, end + 1));
          if (!focused) input.focus();
          input.setSelectionRange(pos, pos);
          return;
        }
        if (tk.dataset.tok === 'BS') {
          if (start === end && start > 0) input.setRangeText('', start - 1, end, 'end');
          else input.setRangeText('', start, end, 'end');
        } else {
          input.setRangeText(tk.dataset.tok, start, end, 'end');
        }
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-tok]')) return;
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const k = b.dataset.k;
        const f = b.dataset.f;
        switch (b.dataset.act) {
          case 'cancel': close(); break;
          case 'pick':
            d[k][f] = d[k][f] === b.dataset.v ? null : b.dataset.v;
            draw();
            break;
          case 'limp':
            d.rfi.limp = !d.rfi.limp;
            draw();
            break;
          case 'vsjam':
            d.rfi.vsJam = !d.rfi.vsJam;
            draw();
            break;
          case 'three':
            d.coldcall.three = !d.coldcall.three;
            draw();
            break;
          case 'multiway':
            d.hh.multiway = !d.hh.multiway;
            draw();
            break;
          case 'straddle':
            d.hh.straddle = !d.hh.straddle;
            draw();
            break;
          case 'pickm': {
            const v = b.dataset.v;
            // 外すときは同じポジションをまとめて外す（計測卓の HH の EP 同士などは、外さない限り人数分残る）
            let arr = d.hh.villainPos;
            if (arr.includes(v)) arr = arr.filter((x) => x !== v);
            else {
              arr = [...arr, v];
              if (arr.length === 2) d.hh.multiway = true; // 2人以上になったら自動でマルチウェイON
            }
            d.hh.villainPos = sortPositions(arr);
            draw();
            break;
          }
          case 'cc':
            d.threebet.cc = Math.min(9, Math.max(0, d.threebet.cc + Number(b.dataset.v)));
            body.querySelector('[data-f="cc"]').value = d.threebet.cc;
            refreshLive('threebet');
            break;
          case 'cards': {
            const isBoard = k === 'hh' && f === 'board';
            // HHではボードとハンドで同じカードを使えない
            const other = k === 'hh' ? d.hh[isBoard ? 'cards' : 'board'] : [];
            openCardPicker({
              title: isBoard ? 'HH：ボード' : `${label(k)}：${k === 'hh' ? 'プレイヤーのハンド' : 'ハンド'}`,
              min: isBoard ? 3 : 0,
              max: isBoard ? 5 : 2,
              selected: d[k][f],
              disabled: other,
              autoClose: !isBoard,
              onDone: (cards) => { d[k][f] = cards; draw(); },
            });
            break;
          }
          case 'rate': {
            const r = state.rates.find((x) => x.id === b.dataset.id);
            if (r) setRate(k, r);
            draw();
            break;
          }
          case 'rate-add':
            openRateForm((r) => { setRate(k, r); draw(); });
            break;
          case 'clear':
            d[k] = emptyOf[k](d[k].rate, k === 'coldcall' ? d.coldcall.three : undefined);
            draw();
            break;
          case 'copy-swap': {
            // 保存済みのこのHHを、相手側のポジションから見た形に入れ替えて、別のプレイヤーに追加する
            const src = JSON.parse(JSON.stringify(entry));
            const vs = villainList(src);
            if (!vs.length) { toast('相手のポジションが入っていないHHはコピーできません'); break; }
            const goPick = (newPos, nth = 0) => openPlayerPick({
              title: `${newPos} にいたプレイヤーを選ぶ`,
              hint: 'ポジションを入れ替えたHHを、このプレイヤーに追加します（ハンドは空になります）',
              excludeId: playerId,
              onPick: (targetId) => {
                const { entry: swapped, actionOk } = swapHH(src, newPos, nth);
                close({ force: true });
                setTimeout(() => {
                  openHHEditor({ playerId: targetId, only: 'hh', preset: swapped, onSaved });
                  if (!actionOk) toast('アクションの [ ] を自動で付け替えられませんでした。手で直してください');
                }, 250);
              },
            });
            // 同じポジションが複数あるときは「EP（1人目）」「EP（2人目）」（アクション順）
            const opts = vs.map((p, i) => {
              const same = vs.filter((x) => x === p).length;
              const nth = vs.slice(0, i).filter((x) => x === p).length;
              return { label: same > 1 ? `${p}（${nth + 1}人目）` : p, pos: p, nth };
            });
            if (vs.length === 1) goPick(vs[0]);
            else openChoice({ title: 'どの相手の視点にしますか？', message: 'コピー先のプレイヤーがいたポジションを選んでください', options: opts.map((o) => o.label), onPick: (label) => { const o = opts.find((x) => x.label === label); goPick(o.pos, o.nth); } });
            break;
          }
          case 'delete': {
            const ok = await confirmDialog({ title: `この${label(edit.kind).replace('情報', '')}を削除しますか？`, okText: '削除', danger: true });
            if (!ok) break;
            player[edit.kind] = player[edit.kind].filter((x) => x.id !== edit.id);
            player.updatedAt = Date.now();
            commit();
            close({ force: true });
            toast('削除しました');
            onSaved?.();
            break;
          }
          case 'save': {
            const errs = errors();
            if (errs.length) { toast(errs[0]); break; }
            const now = Date.now();
            const data = {
              rfi: () => ({
                position: d.rfi.position, limp: !!d.rfi.limp, amount: d.rfi.limp ? null : num(d.rfi.amount), cards: [...d.rfi.cards], rate: { ...d.rfi.rate },
                vsPos: d.rfi.vsPos || null, vsAct: d.rfi.vsAct || null, myAct: d.rfi.myAct || null,
                vsJam: !!d.rfi.vsJam, vsAmount: d.rfi.vsJam ? null : num(d.rfi.vsAmount) > 0 ? num(d.rfi.vsAmount) : null,
              }),
              coldcall: () => ({ position: d.coldcall.position, villainPos: d.coldcall.villainPos || null, amount: num(d.coldcall.amount), three: !!d.coldcall.three, cards: [...d.coldcall.cards], rate: { ...d.coldcall.rate } }),
              threebet: () => ({
                position: d.threebet.position || null, villainPos: d.threebet.villainPos || null,
                // v39 までの IP / OOP（席が分からない記録）は、席を選ばずに保存したときだけ残す
                ...(!d.threebet.position && d.threebet.side ? { side: d.threebet.side } : {}),
                openAmount: num(d.threebet.openAmount), amount: num(d.threebet.amount),
                cc: Number(d.threebet.cc) || 0, cards: [...d.threebet.cards], rate: { ...d.threebet.rate },
              }),
              hh: () => {
                const h = d.hh;
                return {
                  situation: h.situation, multiway: !!h.multiway, straddle: !!h.straddle, heroPos: h.heroPos, pfAction: h.pfAction, villainPos: [...h.villainPos],
                  board: [...h.board], cards: [...h.cards], action: h.action.trim(), note: h.note.trim(),
                };
              },
            };
            const prefix = { rfi: 'r', coldcall: 'c', threebet: 'b', hh: 'h' };
            const added = [];
            const skipped = []; // 完全に同じデータがあったので追加しなかったもの
            if (edit) {
              const item = data[edit.kind]();
              if (edit.kind === 'threebet' && !item.side) delete entry.side;
              Object.assign(entry, item);
              // iso（計測卓の自動の記録）はそのまま残す。リンプに直したら iso ではなくなる
              if (edit.kind === 'rfi' && item.limp) { delete entry.iso; delete entry.vsLimp; }
            }
            else {
              for (const k2 of sections) {
                if (!touched[k2]()) continue;
                const label = { rfi: 'RFI', coldcall: d.coldcall.three ? '3cc' : 'cc', threebet: '3bet', hh: 'HH' }[k2];
                const item = data[k2]();
                if (hasSame(player, k2, item)) { skipped.push(label); continue; }
                player[k2].push({ id: uid(prefix[k2]), ...item, at: now });
                added.push(label);
              }
            }
            if (edit || added.length) player.updatedAt = now;
            commit();
            close({ force: true });
            if (edit) toast('保存しました');
            else if (!added.length) toast(`同じ${skipped.join('・')}がすでにあるため、追加しませんでした`);
            else toast(`${added.join('・')}を追加しました${skipped.length ? `（${skipped.join('・')}は同じデータがあるため追加なし）` : ''}`);
            onSaved?.();
            break;
          }
        }
      });
    },
  });
}

/** その場でレートを追加する小さなダイアログ（cls：計測卓から開くときは 'tk-side'） */
export function openRateForm(onAdded, { cls = '' } = {}) {
  openSheet({
    kind: 'dialog',
    cls,
    render(el, close) {
      el.innerHTML = `
        <h2 class="dlg-title">レートを追加</h2>
        <form class="rate-form">
          <label><span>SB</span><input type="text" inputmode="decimal" name="sb" placeholder="100"></label>
          <span class="rate-sep">-</span>
          <label><span>BB</span><input type="text" inputmode="decimal" name="bb" placeholder="200"></label>
          <span class="rate-sep">/</span>
          <label><span>BBante</span><input type="text" inputmode="decimal" name="ante" placeholder="0"></label>
        </form>
        <div class="dlg-btns">
          <button class="btn" data-r="0">キャンセル</button>
          <button class="btn btn-primary" data-r="1">追加</button>
        </div>`;
      const f = el.querySelector('form');
      setTimeout(() => f.sb.focus(), 200);
      f.addEventListener('input', (e) => { e.target.value = e.target.value.replace(/[^\d.]/g, ''); });
      const submit = () => {
        const sb = Number(f.sb.value || 0);
        const bb = Number(f.bb.value);
        const ante = Number(f.ante.value || 0);
        if (!(bb > 0)) { toast('BBを入力してください'); return; }
        let r = state.rates.find((x) => sameRate(x, { sb, bb, ante }));
        if (!r) {
          r = { id: uid('rate'), sb, bb, ante };
          state.rates.push(r);
          commit();
        }
        onAdded(r);
        close();
      };
      f.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        if (b.dataset.r === '1') submit(); else close();
      });
    },
  });
}
