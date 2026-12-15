// HHの自動入力（時系列順に1画面ずつ入力していく）
// 前半：シチュエーション〜レート・オープン額／後半：ボードとアクション（フロップ〜リバー）
import { state, findPlayer, commit, uid, useRate, POSITIONS, SITUATIONS, PF_ACTIONS, SIT_LABEL, PF_LABEL } from '../store.js';
import { esc, rateLabel } from '../format.js';
import { icon } from '../icons.js';
import { openSheet, confirmDialog, toast } from '../ui.js';
import { hhLineHTML, ACTION_TOKENS, NOTE_TOKENS, DIGIT_TOKENS, sanitizeAction, sanitizeNote, setKeyboard, kbdButtonHTML, tokHTML } from '../hh.js';
import { openRateForm } from './hhEditor.js';
import { hasSame } from '../dedup.js';
import { orderInfo, seatList, preflopPot, runHand, actionString } from '../hhEngine.js';
import { RANKS, SUITS, cardHTML, sortBoard, sortCards } from '../cards.js';
import { numpadHTML, numpadPress } from '../numpad.js';
import { infoButtonHTML } from './info.js';

const sameRate = (a, b) => a && b && +a.sb === +b.sb && +a.bb === +b.bb && +a.ante === +b.ante;
const defaultRate = () => {
  const r = state.rates.find((x) => x.id === state.defaultRateId) || state.rates[0];
  return { sb: r.sb, bb: r.bb, ante: r.ante };
};
const num = (v) => (v === '' || v == null ? NaN : Number(v));
const SIT_ORDER = ['L', 'iso', '4BP+', '3BP', 'SRP'];
const STREET = ['フロップ', 'ターン', 'リバー'];
// ボードの何枚目〜何枚目を各ストリートで選ぶか
const BOARD_RANGE = [[0, 3], [3, 4], [4, 5]];
const SYM = { s: '♠\uFE0E', h: '♥\uFE0E', d: '♦\uFE0E', c: '♣\uFE0E' };

export function openHHAuto({ playerId } = {}) {
  const player = findPlayer(playerId);
  if (!player) return;

  // 入力内容
  const d = {
    situation: null,
    heroPos: null,
    pfAction: null,
    villains: [],     // 相手のポジション（複数可）
    heroSlot: null,   // アクション順でのプレイヤーの位置（0始まり）
    rate: defaultRate(),
    open: '',
    dead: '',
    board: [null, null, null, null, null], // 0〜2：フロップ、3：ターン、4：リバー
    events: [],       // フロップ以降のアクション [{ street, a, amt, ai }]
    cards: [],        // プレイヤーのハンド
    action: '',       // 最終出力のアクション（手直し可）
    actionBase: '',   // 自動で作ったアクション（入力内容が変わったら作り直す）
    note: '',
  };
  // アクション入力中の一時的な状態（bet/raise の額入力、AI のチェック）
  const ui = { mode: null, amt: '', ai: false };
  const resetUI = () => { ui.mode = null; ui.amt = ''; ui.ai = false; };
  const seats = () => seatList(d.heroPos, d.villains, d.heroSlot);
  const pot0 = () => preflopPot({ open: d.open, rate: d.rate, positions: [d.heroPos, ...d.villains], dead: d.dead });
  const engine = (events = d.events) => runHand({ seats: seats(), pot0: pot0(), events });
  const seatName = (s) => (s.hero ? `${esc(player.name)}（${s.pos}）` : s.pos);
  const stack = ['sit']; // 通ってきた画面
  const cur = () => stack[stack.length - 1];
  const positions = () => [d.heroPos, ...d.villains];
  const isDirty = () => stack.length > 1 || d.situation;

  // ---------- 各画面 ----------
  const big = (act, list, isOn, label = (v) => v) => `
    <div class="auto-grid">
      ${list.map((v) => `<button class="auto-opt ${isOn(v) ? 'on' : ''}" data-act="${act}" data-v="${esc(v)}">${esc(label(v))}</button>`).join('')}
    </div>`;

  const screens = {
    sit: {
      q: 'シチュエーション',
      // 下の方が押しやすいので、よく使うものほど下に置く
      body: () => `<div class="auto-list">${SIT_ORDER.map((v) => `<button class="auto-opt ${d.situation === v ? 'on' : ''}" data-act="sit" data-v="${v}">${SIT_LABEL[v] || v}</button>`).join('')}</div>`,
      ok: () => !!d.situation,
      noNext: true,
      next: () => 'hero',
    },
    hero: {
      q: 'プレイヤー情報',
      sub: () => `${esc(player.name)}　両方選ぶと次へ進みます`,
      body: () => `
        <div class="auto-sub">ポジション</div>${big('hero', POSITIONS, (v) => d.heroPos === v)}
        <div class="auto-sub">PFアクション</div><div class="auto-grid auto-grid-2">${PF_ACTIONS.map((v) => `<button class="auto-opt ${d.pfAction === v ? 'on' : ''}" data-act="pf" data-v="${v}">${PF_LABEL[v] || v}</button>`).join('')}</div>`,
      ok: () => !!(d.heroPos && d.pfAction),
      next: () => 'vil',
    },
    vil: {
      q: '相手のポジション',
      sub: () => '複数選ぶとマルチウェイになります',
      body: () => `${big('vil', POSITIONS, (v) => d.villains.includes(v))}
        <p class="auto-note">${d.villains.length >= 2 ? `<b class="auto-mw">マルチウェイ</b>（${d.villains.length + 1}人）` : d.villains.length ? 'ヘッズアップ' : '&nbsp;'}</p>`,
      ok: () => d.villains.length > 0,
      next: () => (orderInfo(d.heroPos, d.villains).unique ? 'rate' : 'order'),
    },
    order: {
      q: 'プレイヤーのアクション順',
      sub: () => 'フロップ以降で何番目にアクションするか',
      body: () => {
        const info = orderInfo(d.heroPos, d.villains);
        const btns = Array.from({ length: info.total }, (_, i) => i);
        const seats = d.heroSlot != null ? seatList(d.heroPos, d.villains, d.heroSlot) : null;
        return `
          <div class="auto-grid">
            ${btns.map((i) => `<button class="auto-opt ${d.heroSlot === i ? 'on' : ''}" data-act="slot" data-v="${i}" ${info.slots.includes(i) ? '' : 'disabled'}>${i + 1}番目</button>`).join('')}
          </div>
          <p class="auto-note">アクション順：SB → BB → EP → MP → LJ → HJ → CO → BTN</p>
          ${seats ? `<div class="seat-row">${seats.map((s) => `<span class="seat ${s.hero ? 'is-hero' : ''}">${esc(s.pos)}${s.hero ? '<small>P</small>' : ''}</span>`).join('')}</div>` : ''}`;
      },
      ok: () => orderInfo(d.heroPos, d.villains).slots.includes(d.heroSlot),
      next: () => 'rate',
    },
    rate: {
      q: 'レートとオープン額',
      body: () => {
        const known = state.rates.some((r) => sameRate(r, d.rate));
        const pot = preflopPot({ open: d.open, rate: d.rate, positions: positions(), dead: d.dead });
        return `
          <div class="field"><span class="field-label">レート</span>
            <div class="chips chips-pick rate-chips">
              ${state.rates.map((r) => `<button class="chip chip-toggle ${sameRate(r, d.rate) ? 'on' : ''}" data-act="rate" data-id="${r.id}">${esc(rateLabel(r))}</button>`).join('')}
              ${known ? '' : `<button class="chip chip-toggle on">${esc(rateLabel(d.rate))}</button>`}
              <button class="chip chip-toggle chip-add" data-act="rate-add">＋ 追加</button>
            </div>
          </div>
          <label class="field field-inline"><span class="field-label">オープン額<small>（プリフロップで各プレイヤーが入れた額）</small></span>
            <span class="amount-wrap"><input type="text" inputmode="none" class="${numTarget === 'open' ? 'is-target' : ''}" data-f="open" value="${esc(d.open)}" placeholder="0" autocomplete="off"></span>
          </label>
          <label class="field field-inline"><span class="field-label">デッドマネー<small>（空欄は0）</small></span>
            <span class="amount-wrap"><input type="text" inputmode="none" class="${numTarget === 'dead' ? 'is-target' : ''}" data-f="dead" value="${esc(d.dead)}" placeholder="0" autocomplete="off"></span>
          </label>
          <div class="auto-pot">フロップのポット <b id="auto-pot">${num(d.open) > 0 ? pot : '-'}</b></div>
          ${numpadHTML()}`;
      },
      ok: () => num(d.open) > 0,
      next: () => 'board0',
    },
  };

  // ---------- ボード ----------
  const boardScreen = (k) => ({
    q: `${STREET[k]}のボード`,
    sub: () => (k === 0 ? '3枚選んでください' : '1枚選んでください') + (runout(k) ? '（オールインのため、わからなければ選ばずに次へ）' : ''),
    body: () => boardPicker(k),
    ok: () => boardDone(k) || runout(k),
    next: () => {
      if (!boardDone(k)) { for (let i = BOARD_RANGE[k][0]; i < 5; i++) d.board[i] = null; return 'final'; } // 選ばずに進んだらボードはここまで
      const r = engine();
      if (r.handOver) return 'final';
      if (r.toAct != null && r.street === k) return `act${k}`;
      return k < 2 ? `board${k + 1}` : 'final';
    },
  });
  const boardDone = (k) => d.board.slice(BOARD_RANGE[k][0], BOARD_RANGE[k][1]).filter(Boolean).length === BOARD_RANGE[k][1] - BOARD_RANGE[k][0];
  // このストリートでアクションできる人が2人未満（オールインで決着）
  const runout = (k) => { const st = engine().streets[k]; return !!(st && st.skipped); };
  const boardPicker = (k) => {
    const [from, to] = BOARD_RANGE[k];
    const mine = d.board.slice(from, to);
    const used = new Set(d.board.filter((c, i) => c && (i < from || i >= to)));
    const shown = d.board.slice(0, from).filter(Boolean);
    const grid = SUITS.map((s) => RANKS.map((r) => {
      const c = r + s;
      const st = mine.includes(c) ? 'on' : used.has(c) ? 'off' : '';
      return `<button class="cp-card s-${s} ${st}" data-act="card" data-k="${k}" data-c="${c}" ${st === 'off' ? 'disabled' : ''}><b>${r}</b><i>${SYM[s]}</i></button>`;
    }).join('')).join('');
    return `
      <div class="act-board">${shown.length ? `<span class="hand">${sortBoard(shown).map((c) => cardHTML(c)).join('')}</span>` : ''}
        <span class="hand">${Array.from({ length: to - from }, (_, i) => cardHTML(mine[i], 'lg')).join('')}</span></div>
      <div class="cp-grid auto-cards">${grid}</div>`;
  };

  // ---------- アクション ----------
  const actScreen = (k) => ({
    q: `${STREET[k]}のアクション`,
    body: () => actBody(k),
    ok: () => false,
    noNext: true, // 次へは額入力のときだけ（actBody の中に出す）
    next: () => null,
  });
  const actBody = (k) => {
    const r = engine();
    const st = r.streets[k];
    const ss = seats();
    if (r.toAct == null || r.street !== k) return '<div class="todo-box">このストリートの入力は終わっています</div>';
    const me = ss[r.toAct];
    const o = r.options;
    const seatChips = ss.map((s, i) => `
      <span class="seat ${i === r.toAct ? 'is-active' : ''} ${r.folded[i] ? 'is-folded' : ''}">
        ${esc(s.pos)}${r.allIn[i] ? '<em class="seat-ai">AI</em>' : ''}
        ${st.committed[i] ? `<span class="seat-amt">${st.committed[i]}</span>` : ''}
      </span>`).join('');
    const board = sortBoard(d.board.slice(0, BOARD_RANGE[k][1]).filter(Boolean));
    const log = actionString(r.streets);
    let controls;
    if (ui.mode) {
      const label = ui.mode === 'b' ? 'bet額' : 'raise額（raise後の合計）';
      controls = `
        <div class="act-amount">
          <label class="field field-inline"><span class="field-label">${label}${ui.mode === 'r' ? `<small>（最低 ${o.minRaise}。AI なら ${o.currentBet} より大きければOK）</small>` : ''}</span>
            <span class="amount-wrap"><input type="text" inputmode="none" class="is-target" id="act-amt" value="${esc(ui.amt)}" placeholder="0" autocomplete="off">
            <em class="ratio-preview" id="act-pct">${pctPreview()}</em></span>
          </label>
          <div class="act-amount-row">
            <button class="check ai-check ${ui.ai ? 'on' : ''}" data-act="ai" role="checkbox" aria-checked="${ui.ai}"><span class="pick-box">${icon.check}</span>AI</button>
            <button class="btn act-cancel" data-act="mode-cancel">やめる</button>
          </div>
          ${numpadHTML()}
        </div>`;
    } else if (o.facing) {
      controls = `
        <div class="act-ai-row"><button class="check ai-check ${ui.ai ? 'on' : ''}" data-act="ai" role="checkbox" aria-checked="${ui.ai}"><span class="pick-box">${icon.check}</span>AI（call をオールインにする）</button></div>
        <div class="act-btns">
          <button class="act-btn act-fold" data-act="do" data-a="f">fold</button>
          <button class="act-btn" data-act="do" data-a="c">call</button>
          ${o.raise ? '<button class="act-btn" data-act="mode" data-a="r">raise</button>' : ''}
        </div>`;
    } else {
      controls = `
        <div class="act-btns act-btns-2">
          <button class="act-btn" data-act="do" data-a="x">check</button>
          <button class="act-btn" data-act="mode" data-a="b">bet</button>
        </div>`;
    }
    return `
      <div class="act-board"><span class="hand">${board.map((c) => cardHTML(c)).join('')}</span><span class="act-pot">ポット <b>${r.potNow}</b></span></div>
      <div class="seat-row act-seats">${seatChips}</div>
      <div class="act-who"><b>${seatName(me)}</b> のアクション${o.facing ? `<small>コール額 ${o.toCall}（${o.currentBet} に対して）</small>` : ''}</div>
      ${controls}
      <div class="act-log"><span>ここまで</span><code>${log ? esc(log) : '-'}</code></div>`;
  };
  // bet/raise の額が正しいか
  const amtOk = () => {
    const v = num(ui.amt);
    if (!(v > 0)) return false;
    if (ui.mode === 'r') {
      const o = engine().options;
      // 最低raise額以上。オールイン（AI）だけは足りなくてもよい
      return v >= o.minRaise || (ui.ai && v > o.currentBet);
    }
    return true;
  };
  // 入力中の額で％がいくつになるか（試しに1件足して計算）
  const pctPreview = () => {
    if (!amtOk()) return '';
    const r0 = engine();
    const r1 = engine([...d.events, { street: r0.street, a: ui.mode, amt: num(ui.amt), ai: ui.ai }]);
    const st = r1.streets[r0.street];
    const t = st.tokens[st.tokens.length - 1];
    return t ? `= ${t.tok}` : '';
  };
  for (let k = 0; k < 3; k++) { screens[`board${k}`] = boardScreen(k); screens[`act${k}`] = actScreen(k); }
  // ---------- 最終画面：ハンド・出力の確認・備考 ----------
  const entry = () => ({
    situation: d.situation,
    multiway: d.villains.length >= 2,
    heroPos: d.heroPos,
    pfAction: d.pfAction,
    villainPos: POSITIONS.filter((v) => d.villains.includes(v)),
    board: d.board.filter(Boolean),
    cards: [...d.cards],
    action: sanitizeAction(d.action).trim(),
    note: sanitizeNote(d.note).trim(),
  });
  // 最終画面の記号ボタン：アクション欄・備考欄のうち、選択中の欄に入力する
  let activeField = 'action';
  let numTarget = 'open'; // レート画面で数字ボタンが入る欄（open / dead）
  let kbd = false; // システムのキーボードを出すか（普段は出さない）
  const tokenRow = (title, tokens, extra) => `
    <div class="tok-group"><div class="tok-title">${title}</div>
    <div class="tokens">
      ${tokens.map(tokHTML).join('')}
      ${extra === 'none' ? '' : extra === 'arrows'
        ? `<span class="tok-arrows"><button class="tok tok-arrow" data-tok="LEFT" aria-label="カーソルを左へ">◀</button><button class="tok tok-arrow" data-tok="RIGHT" aria-label="カーソルを右へ">▶</button></span>`
        : `<button class="tok tok-bs" data-tok="BS" aria-label="1文字消す">⌫</button>`}
    </div></div>`;
  const refreshTokens = (root) => {
    root.querySelectorAll('[data-tf]').forEach((i) => i.classList.toggle('is-target', i.dataset.tf === activeField));
  };
  const handPicker = () => {
    const used = new Set(d.board.filter(Boolean));
    const grid = SUITS.map((s) => RANKS.map((r) => {
      const c = r + s;
      const st = d.cards.includes(c) ? 'on' : used.has(c) ? 'off' : '';
      return `<button class="cp-card s-${s} ${st}" data-act="hand" data-c="${c}" ${st === 'off' ? 'disabled' : ''}><b>${r}</b><i>${SYM[s]}</i></button>`;
    }).join('')).join('');
    return `<div class="act-board"><span class="hand">${[0, 1].map((i) => cardHTML(sortCards(d.cards)[i], 'lg')).join('')}</span><span class="hint">0〜2枚（わからなければ空のままでOK）</span></div>
      <div class="cp-grid auto-cards">${grid}</div>`;
  };
  screens.final = {
    q: 'ハンドと確認',
    enter: () => {
      // アクションを作り直す（入力内容が変わっていなければ手直しを残す）
      const gen = actionString(engine().streets);
      if (gen !== d.actionBase) { d.action = gen; d.actionBase = gen; }
    },
    body: () => `
      <div class="auto-sub">プレイヤーのハンド</div>
      ${handPicker()}
      <div class="auto-sub">最終出力</div>
      <div class="auto-preview" id="auto-preview">${hhLineHTML(entry())}</div>
      <div class="tf-row"><span class="tf-label">アクション</span>
        <input type="text" class="mono ${activeField === 'action' ? 'is-target' : ''}" data-tf="action" value="${esc(d.action)}" inputmode="${kbd ? 'text' : 'none'}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="tf-row"><span class="tf-label">備考</span>
        <input type="text" class="mono ${activeField === 'note' ? 'is-target' : ''}" data-tf="note" value="${esc(d.note)}" inputmode="${kbd ? 'text' : 'none'}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="tf-hint-row"><p class="tf-hint">ボタンは、選んでいる欄（緑の枠）に入力されます</p>${kbdButtonHTML(kbd)}</div>
      ${tokenRow('アクション', ACTION_TOKENS, 'arrows')}
      ${tokenRow('数字', DIGIT_TOKENS, 'none')}
      ${tokenRow('備考', NOTE_TOKENS, 'bs')}
      `,
    ok: () => true,
    noNext: true,
    next: () => null,
  };

  // render 内で差し替える（guard から呼べるように）
  let goBack = () => {};

  openSheet({
    kind: 'page',
    // Androidの戻るボタン：前の画面へ。最初の画面なら破棄の確認
    guard: async () => {
      if (stack.length > 1) { goBack(); return false; }
      return !isDirty() || confirmDialog({ title: '入力を破棄して終了しますか？', okText: '破棄', danger: true });
    },
    render(el, close) {
      el.classList.add('auto-page');
      el.innerHTML = `
        <header class="auto-bar">
          <button class="auto-nav" data-act="back" aria-label="前の画面に戻る">${icon.back}<span>戻る</span></button>
          <div class="auto-title">HH 自動入力<small>${esc(player.name)}</small></div>
          ${infoButtonHTML('', 'hh')}
          <button class="auto-nav auto-quit" data-act="quit" aria-label="入力を破棄して終了"><span>破棄</span>${icon.close}</button>
        </header>
        <div class="auto-summary" id="auto-summary"></div>
        <div class="page-body scroll"><div class="auto-inner" id="auto-body"></div></div>`;
      const body = el.querySelector('#auto-body');
      const summary = el.querySelector('#auto-summary');

      const summaryText = () => {
        const parts = [];
        if (d.situation) parts.push(d.situation + (d.villains.length >= 2 ? 'm' : ''));
        if (d.heroPos) parts.push(`${d.heroPos}${d.pfAction || ''}`);
        if (d.villains.length) parts.push(POSITIONS.filter((v) => d.villains.includes(v)).join('&'));
        if (num(d.open) > 0) parts.push(`${rateLabel(d.rate)}・open ${d.open}`);
        return parts.join('　');
      };

      // 表題の右のボタン（キーボードと重ならないよう上に置く）
      const headButton = (s) => {
        if (cur() === 'final') return '<button class="btn btn-primary auto-next" data-act="save">保存</button>';
        if (/^act\d$/.test(cur())) return ui.mode ? `<button class="btn btn-primary auto-next" data-act="amt-next" ${amtOk() ? '' : 'disabled'}>次へ ▶</button>` : '';
        return s.noNext ? '' : `<button class="btn btn-primary auto-next" data-act="next" ${s.ok() ? '' : 'disabled'}>次へ ▶</button>`;
      };
      const draw = () => {
        const s = screens[cur()];
        s.enter?.();
        body.innerHTML = `
          <div class="auto-head">
            <h2 class="auto-q">${s.q}${s.sub ? `<small>${s.sub()}</small>` : ''}</h2>
            ${headButton(s)}
          </div>
          ${s.body()}
`;
        summary.textContent = summaryText();
        el.querySelector('[data-act="back"]').disabled = stack.length <= 1;
        el.querySelector('.page-body').scrollTop = 0;
      };
      const refreshNext = () => {
        const nb = body.querySelector('[data-act="next"]');
        if (nb) nb.disabled = !screens[cur()].ok();
        summary.textContent = summaryText();
      };

      const lastEventOf = (k) => { for (let i = d.events.length - 1; i >= 0; i--) if (d.events[i].street === k) return i; return -1; };
      const actStreet = (key) => (/^act\d$/.test(key) ? Number(key[3]) : null);
      goBack = () => {
        resetUI();
        const k = actStreet(cur());
        if (k != null) {
          const i = lastEventOf(k);
          if (i >= 0) { d.events.splice(i, 1); draw(); return; }
        }
        if (stack.length <= 1) return;
        stack.pop();
        // アクション画面に戻ったら、そのストリートの最後のアクションを入力し直す状態にする
        const k2 = actStreet(cur());
        if (k2 != null) { const i = lastEventOf(k2); if (i >= 0) d.events.splice(i, 1); }
        draw();
      };
      // アクションを1つ確定したあとの画面の進め方
      const afterEvent = (k) => {
        resetUI();
        const r = engine();
        if (r.handOver) { stack.push('final'); draw(); return; }
        if (r.toAct != null && r.street === k) { draw(); return; } // 同じストリートの次の人
        // オールインで、この先アクションできる人が2人未満 → 以降のボードは入力せず確認画面へ
        if (k < 2 && r.streets[k + 1] && r.streets[k + 1].skipped) {
          for (let i = BOARD_RANGE[k + 1][0]; i < 5; i++) d.board[i] = null;
          stack.push('final'); draw(); return;
        }
        stack.push(k < 2 ? `board${k + 1}` : 'final');
        draw();
      };
      const addEvent = (e) => { const k = engine().street; d.events.push({ street: k, ...e }); afterEvent(k); };
      const goNext = () => {
        const s = screens[cur()];
        if (!s.ok()) return;
        const n = s.next();
        if (n) { stack.push(n); draw(); }
      };

      body.addEventListener('input', (e) => {
        if (e.target.id === 'act-amt') {
          const v = e.target.value.replace(/[^\d.]/g, '');
          if (v !== e.target.value) e.target.value = v;
          ui.amt = v;
          body.querySelector('#act-pct').textContent = pctPreview();
          body.querySelector('[data-act="amt-next"]').disabled = !amtOk();
          return;
        }
        const tf = e.target.dataset.tf;
        if (tf) {
          const v = tf === 'action' ? sanitizeAction(e.target.value) : sanitizeNote(e.target.value);
          if (v !== e.target.value) e.target.value = v;
          d[tf] = v;
          body.querySelector('#auto-preview').innerHTML = hhLineHTML(entry());
          return;
        }
        const f = e.target.dataset.f;
        if (!f) return;
        const v = e.target.value.replace(/[^\d.]/g, '');
        if (v !== e.target.value) e.target.value = v;
        d[f] = v;
        const potEl = body.querySelector('#auto-pot');
        if (potEl) potEl.textContent = num(d.open) > 0 ? preflopPot({ open: d.open, rate: d.rate, positions: positions(), dead: d.dead }) : '-';
        refreshNext();
      });

      body.addEventListener('mousedown', (e) => { if (e.target.closest('[data-tok], [data-np]')) e.preventDefault(); });
      body.addEventListener('focusin', (e) => {
        const f = e.target.dataset?.f;
        if ((f === 'open' || f === 'dead') && f !== numTarget) {
          numTarget = f;
          body.querySelectorAll('input[data-f="open"], input[data-f="dead"]').forEach((x) => x.classList.toggle('is-target', x.dataset.f === f));
        }
        const tf = e.target.dataset?.tf;
        if (tf && tf !== activeField) { activeField = tf; refreshTokens(body); }
      });
      // 数字ボタン：bet・raise額、またはレート画面のオープン額・デッドマネー
      body.addEventListener('click', (e) => {
        const np = e.target.closest('[data-np]');
        if (!np) return;
        numpadPress(body.querySelector('#act-amt') || body.querySelector(`input[data-f="${numTarget}"]`), np.dataset.np);
      });
      body.addEventListener('click', (e) => {
        const tk = e.target.closest('[data-tok]');
        if (!tk) return;
        const input = body.querySelector(`input[data-tf="${activeField}"]`);
        if (!input || tk.disabled) return;
        if (tk.dataset.tok === 'KBD') {
          kbd = !kbd;
          tk.outerHTML = kbdButtonHTML(kbd);
          setKeyboard([...body.querySelectorAll('input[data-tf]')], input, kbd);
          return;
        }
        const focused = document.activeElement === input;
        const start = focused ? input.selectionStart : input.value.length;
        const end = focused ? input.selectionEnd : input.value.length;
        if (tk.dataset.tok === 'LEFT' || tk.dataset.tok === 'RIGHT') {
          const pos = tk.dataset.tok === 'LEFT' ? (start !== end ? start : Math.max(0, start - 1)) : (start !== end ? end : Math.min(input.value.length, end + 1));
          if (!focused) input.focus();
          input.setSelectionRange(pos, pos);
          return;
        }
        if (tk.dataset.tok === 'BS') input.setRangeText('', start === end && start > 0 ? start - 1 : start, end, 'end');
        else input.setRangeText(tk.dataset.tok, start, end, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-tok], [data-np]')) return;
        const b = e.target.closest('[data-act]');
        if (!b || b.disabled) return;
        const v = b.dataset.v;
        switch (b.dataset.act) {
          case 'back': goBack(); return;
          case 'quit': {
            const ok = !isDirty() || (await confirmDialog({ title: '入力を破棄して終了しますか？', okText: '破棄', danger: true }));
            if (ok) close({ force: true });
            return;
          }
          case 'next': goNext(); return;
          case 'sit': d.situation = v; goNext(); return;
          case 'hero': d.heroPos = v; d.heroSlot = null; if (screens.hero.ok()) { goNext(); return; } break;
          case 'pf': d.pfAction = v; if (screens.hero.ok()) { goNext(); return; } break;
          case 'vil':
            d.villains = d.villains.includes(v) ? d.villains.filter((x) => x !== v) : [...d.villains, v];
            d.villains = POSITIONS.filter((x) => d.villains.includes(x));
            d.heroSlot = null;
            break;
          case 'slot': d.heroSlot = Number(v); break;
          case 'rate': {
            const r = state.rates.find((x) => x.id === b.dataset.id);
            if (r) { d.rate = { sb: r.sb, bb: r.bb, ante: r.ante }; useRate(r); }
            break;
          }
          case 'card': {
            const k = Number(b.dataset.k);
            const [from, to] = BOARD_RANGE[k];
            const mine = d.board.slice(from, to).filter(Boolean);
            const c = b.dataset.c;
            const next = mine.includes(c) ? mine.filter((x) => x !== c) : mine.length < to - from ? [...mine, c] : to - from === 1 ? [c] : mine;
            for (let i = from; i < to; i++) d.board[i] = next[i - from] || null;
            break;
          }
          case 'do': { // check / call / fold：押したらすぐ次へ
            const a = b.dataset.a;
            addEvent({ a, ai: a === 'c' ? ui.ai : false });
            return;
          }
          case 'mode': ui.mode = b.dataset.a; ui.amt = ''; draw(); setTimeout(() => body.querySelector('#act-amt')?.focus(), 50); return;
          case 'mode-cancel': ui.mode = null; ui.amt = ''; break;
          case 'ai': {
            ui.ai = !ui.ai;
            b.classList.toggle('on', ui.ai);
            b.setAttribute('aria-checked', ui.ai);
            const pct = body.querySelector('#act-pct');
            if (pct) pct.textContent = pctPreview();
            const nb = body.querySelector('[data-act="amt-next"]');
            if (nb) nb.disabled = !amtOk();
            return;
          }
          case 'amt-next':
            if (amtOk()) addEvent({ a: ui.mode, amt: num(ui.amt), ai: ui.ai });
            return;
          case 'hand': {
            const c = b.dataset.c;
            d.cards = d.cards.includes(c) ? d.cards.filter((x) => x !== c) : d.cards.length < 2 ? [...d.cards, c] : [d.cards[1], c];
            break;
          }
          case 'save': {
            const en = entry();
            if (hasSame(player, 'hh', en)) {
              // 完全に同じHHがあれば追加しない
              close({ force: true });
              toast('同じHHがすでにあるため、追加しませんでした');
              return;
            }
            player.hh.push({ id: uid('h'), ...en, at: Date.now() });
            player.updatedAt = Date.now();
            commit();
            close({ force: true });
            toast('HHを追加しました');
            return;
          }
          case 'rate-add':
            openRateForm((r) => { d.rate = { sb: r.sb, bb: r.bb, ante: r.ante }; useRate(r); draw(); });
            return;
          default: return;
        }
        draw();
      });

      draw();
    },
  });
}
