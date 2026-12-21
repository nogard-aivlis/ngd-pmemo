// HHの自動入力（時系列順に1画面ずつ入力していく）
// 前半：シチュエーション〜レート・オープン額／後半：ボードとアクション（フロップ〜リバー）
import { state, findPlayer, commit, uid, useRate, POSITIONS, SITUATIONS, PF_ACTIONS, SIT_LABEL, PF_LABEL } from '../store.js';
import { esc, rateLabel } from '../format.js';
import { icon } from '../icons.js';
import { openSheet, confirmDialog, toast } from '../ui.js';
import { hhLineHTML, sortPositions, ACTION_TOKENS, NOTE_TOKENS, DIGIT_TOKENS, sanitizeAction, sanitizeNote, setKeyboard, kbdButtonHTML, tokHTML } from '../hh.js';
import { openRateForm } from './hhEditor.js';
import { hasSame } from '../dedup.js';
import { orderInfo, seatList, preflopPot, runHand, actionString } from '../hhEngine.js';
import { RANKS, SUITS, cardHTML, sortBoard, sortCards, isUnknown, unknownRowHTML } from '../cards.js';
import { numpadHTML, numpadPress } from '../numpad.js';
import { openCardPicker } from './cardPicker.js';
import { infoButtonHTML } from './info.js';
import { ensureTable, layout, whoOf, handParts, handSummary, prevOpenAmount, hhPos, postflopRank, myLabel, findHand, handTargets, cardsConflict, setHandCards } from '../track.js';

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

// 計測卓から開いたとき、選んだハンドのシチュエーションと違うものを選んでも、オリジナル・コーラーを自動で決めるシチュエーション
const AUTO_SITS = new Set(['L', 'iso', 'SRP']);
const ACT_NAME = { r: 'raise', c: 'call', x: 'check', f: 'fold' };

/**
 * 保留中の HH 入力（計測卓から開いたものだけ。v56〜。ユーザー指定）：画面を開き直す関数。入れた内容は openHHAuto の中に残っている
 * アプリを閉じると消える（端末には保存しない。AI 判断）
 */
let held = null;
export const hhHeld = () => !!held;
/** 保留中の HH 入力を続きから開く（なければ false） */
export function resumeHH() {
  const open = held;
  held = null;
  open?.();
  return !!open;
}

/**
 * table=true：計測卓から開く（プレイヤーは決めず、オリジナル1人とコーラー1人以上を卓の人から選ぶ。
 * ポジションとアクション順は卓から決め、保存のときに参加者それぞれの視点の HH にする）
 * hand：計測卓のリストで選んだハンド（「次へ」で残した記録か、入力中のハンド。v47〜）。null なら任意入力
 */
export function openHHAuto({ playerId, table = false, hand = null, onHeld = null } = {}) {
  const player = table ? null : findPlayer(playerId);
  if (!table && !player) return;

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
  // ---------- 計測卓から（table=true） ----------
  const T = table ? ensureTable() : null;
  const okHand = (u) => (u && Array.isArray(u.rows) && u.rows.every((r) => r.seat != null) ? u : null); // v42 の記録は席を持たないので使わない
  const tk = table ? {
    prev: okHand(hand),         // リストで選んだハンド（null なら任意入力：卓の人全員から選び、ボタンの席を選ぶ）
    orig: null, callers: [],    // 選んだ人（候補の key）
    auto: false,                // 選んだハンドから自動で選んだ
    btn: null, straddle: !!T.straddle, oneBig: false, // 任意入力：そのハンドのボタンの席・ストラドル・ワンビッグ
    per: {},                    // 参加者ごとの最後の画面の入力 { key: { cards, action, actionBase, note } }
    tab: null,                  // 最後の画面で開いている参加者
  } : null;
  const tkFree = () => !tk.prev; // 任意入力
  // 選んだハンドで卓に入れたレート・ボード・額を引き継ぐ（v45〜）。自分で直した値は上書きしない
  const carry = { board: null, open: '' }; // 引き継いで入れた値（これと同じなら、まだ直していない）
  const sameBoard = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);
  const prevBoard = () => { const b = (tk.prev?.board || []).slice(0, 5); return [...b, ...Array(5 - b.length).fill(null)]; };
  const carryBoard = () => {
    if (carry.board && !sameBoard(d.board, carry.board)) return; // 自分で直した
    const next = tkFree() ? [null, null, null, null, null] : prevBoard();
    d.board = [...next]; carry.board = [...next];
  };
  const carryOpen = () => {
    if (d.open !== carry.open) return; // 自分で直した
    d.open = tkFree() ? '' : prevOpenAmount(tk.prev, d.situation); carry.open = d.open;
  };
  if (table && tk.prev) {
    const r = tk.prev.rate;
    if (r && r.bb != null) d.rate = { sb: r.sb, bb: r.bb, ante: r.ante };
    carryBoard();
  }
  // 名前なしは、スクショから読んだ名前があれば「名前なし（Hiiro）」
  const anonName = (w) => state.table?.anons?.[w?.aid]?.name;
  const whoName = (w) => (w?.kind === 'player' ? findPlayer(w.id)?.name || '（削除したプレイヤー）' : w?.kind === 'me' ? myLabel() : anonName(w) ? `名前なし（${anonName(w)}）` : '名前なし');
  // 候補（席の番号順）：選んだハンドに参加していた人（ポジション・アクション付き）、任意入力なら卓に座っている人全員
  const candidates = () => (tkFree()
    ? T.seats.map((s, i) => (s ? { key: `s${i}`, seat: i, who: whoOf(s), label: null, act: null } : null)).filter(Boolean)
    : tk.prev.rows.map((r) => ({ key: `s${r.seat}`, seat: r.seat, who: r.who, label: r.pos, act: r.act })).sort((x, y) => x.seat - y.seat)); // 席の番号順
  const chosen = () => (tk.orig ? [tk.orig, ...tk.callers] : []);
  // 任意入力：選んだボタンの席で卓のポジションを決める（選んだ人は一時離席中でも参加したことにする）
  const freeLayout = () => {
    if (tk.btn == null) return null;
    const keys = new Set(chosen());
    const seats = T.seats.map((s, i) => (s && keys.has(`s${i}`) ? { ...s, away: false } : s));
    return layout({ size: T.size, seats, button: tk.btn, straddle: tk.straddle, oneBig: tk.oneBig });
  };
  const buttonOf = () => (tkFree() ? tk.btn : tk.prev.button);
  const straddleOn = () => (table ? (tkFree() ? tk.straddle : !!tk.prev.straddle) : false);
  /** 参加者（フロップ以降のアクション順）：{ key, seat, who, label(卓のポジション), pos(HH のポジション), pf, name } */
  const parts = () => {
    const cs = candidates();
    const L = tkFree() ? freeLayout() : null;
    return chosen().map((key) => {
      const c = cs.find((x) => x.key === key);
      if (!c) return null;
      const label = tkFree() ? L?.labels[c.seat] || null : c.label;
      const name = c.who?.kind === 'anon' ? `名前なし（${anonName(c.who) || `${c.seat + 1}番`}）` : whoName(c.who); // 名前なしは読んだ名前か席の番号で見分ける
      return { key, seat: c.seat, who: c.who, label, pos: label ? hhPos(label) : null, pf: key === tk.orig ? 'o' : 'c', name };
    }).filter(Boolean).sort((a, b) => postflopRank(T, buttonOf() ?? 0, a.seat) - postflopRank(T, buttonOf() ?? 0, b.seat));
  };
  const isMulti = () => (table ? chosen().length >= 3 : d.villains.length >= 2);
  // 最後の画面：保存する参加者（自分は除く）と、開いている参加者の入力
  const perOf = (key) => (tk.per[key] ||= { cards: [], action: '', actionBase: '', note: '' });
  const savable = () => parts().filter((p) => p.who?.kind !== 'me');
  const curPart = () => { const ps = savable(); return ps.find((p) => p.key === tk.tab) || ps[0] || null; };
  /** その参加者（アクション順で i 番目）のアクションに [ ] を付けた文字列 */
  const actionFor = (streets, i) => streets
    .filter((st) => st.tokens.length)
    .map((st) => st.tokens.map((t) => (t.seat === i ? `[${t.tok}]` : t.tok)).join(''))
    .join('-');
  /** その参加者から見た HH（相手のポジションは人数分） */
  const entryFor = (p) => {
    const ps = parts();
    const pr = perOf(p.key);
    return {
      situation: d.situation,
      multiway: ps.length >= 3,
      straddle: straddleOn(),
      heroPos: p.pos,
      pfAction: p.pf,
      villainPos: sortPositions(ps.filter((x) => x.key !== p.key).map((x) => x.pos)),
      board: d.board.filter(Boolean),
      cards: [...pr.cards],
      action: sanitizeAction(pr.action).trim(),
      note: sanitizeNote(pr.note).trim(),
    };
  };
  /**
   * 選んだハンドからオリジナル・コーラーを決める。両方決まれば 'all'、オリジナルだけなら 'orig'、決まらなければ false
   * ハンドのシチュエーション（handSummary）と同じならその結果、違えば L・iso・SRP だけ handParts で決める
   */
  const autoPick = () => {
    tk.orig = null; tk.callers = []; tk.auto = false;
    if (tkFree()) return false;
    const sm = handSummary(tk.prev);
    let r = null;
    if (sm.situation === d.situation && sm.orig) r = { orig: sm.orig, callers: sm.callers || [] };
    else if (AUTO_SITS.has(d.situation)) r = handParts(tk.prev, d.situation);
    if (!r) return false;
    tk.orig = `s${r.orig.seat}`; tk.callers = r.callers.map((x) => `s${x.seat}`); tk.auto = true;
    return tk.callers.length ? 'all' : 'orig';
  };

  // アクション入力中の一時的な状態（bet/raise の額入力、AI のチェック）
  const ui = { mode: null, amt: '', ai: false };
  const resetUI = () => { ui.mode = null; ui.amt = ''; ui.ai = false; };
  // 計測卓では、参加者をフロップ以降のアクション順に並べてそのまま使う（hero は付けない。保存のときに人ごとに [ ] を付ける）
  const seats = () => (table
    ? parts().map((p, i) => ({ pos: p.pos, hero: false, idx: i, name: p.name, key: p.key }))
    : seatList(d.heroPos, d.villains, d.heroSlot));
  const positions = () => (table ? parts().map((p) => p.pos) : [d.heroPos, ...d.villains]);
  const pot0 = () => preflopPot({ open: d.open, rate: d.rate, positions: positions(), dead: d.dead });
  const engine = (events = d.events) => runHand({ seats: seats(), pot0: pot0(), events });
  const seatName = (s) => (table ? `${esc(s.name)}（${s.pos}）` : s.hero ? `${esc(player.name)}（${s.pos}）` : s.pos);
  const stack = ['sit']; // 通ってきた画面
  const cur = () => stack[stack.length - 1];
  // 計測卓のリストでハンドを選んだとき：シチュエーションを決め、オリジナル・コーラーが決まればレートとオープン額の画面から（v47〜。「戻る」で直せる）
  if (table && tk.prev) {
    const sm = handSummary(tk.prev);
    if (sm.situation) {
      d.situation = sm.situation; carryOpen();
      const r = autoPick();
      if (r === 'all') stack.push('orig', 'callers', 'rate');
      else if (r === 'orig') stack.push('orig', 'callers');
    }
  }
  const start = { n: stack.length, sit: d.situation }; // 開いたときの状態（ここから変えていなければ、閉じるときに確認しない）
  const isDirty = () => stack.length !== start.n || d.situation !== start.sit;

  // ---------- 各画面 ----------
  const big = (act, list, isOn, label = (v) => v) => `
    <div class="auto-grid">
      ${list.map((v) => `<button class="auto-opt ${isOn(v) ? 'on' : ''}" data-act="${act}" data-v="${esc(v)}">${esc(label(v))}</button>`).join('')}
    </div>`;

  // 計測卓：人を選ぶボタン（mode：orig / callers）。選んだハンドからなら、そのときのポジションとアクションも出す
  const peopleHTML = (mode) => `<div class="auto-ppl">${candidates().map((c) => {
    const isOrig = tk.orig === c.key;
    const on = mode === 'orig' ? isOrig : tk.callers.includes(c.key);
    const dis = mode === 'callers' && isOrig;
    return `<button class="auto-opt auto-person ${on ? 'on' : ''}" data-act="tk-${mode}" data-v="${c.key}" ${dis ? 'disabled' : ''}>
      <b>${c.seat + 1}番</b><span>${esc(whoName(c.who))}</span>${dis ? '<em>オリジナル</em>' : c.label ? `<em>${esc(c.label)}${c.act ? ` ${ACT_NAME[c.act] || ''}` : ''}</em>` : ''}</button>`;
  }).join('')}</div>`;

  const screens = {
    sit: {
      q: 'シチュエーション',
      // 下の方が押しやすいので、よく使うものほど下に置く
      body: () => `${table && tkFree() ? '<p class="auto-note auto-free-note">任意入力：卓の人全員から選び、そのハンドのボタンの席を選びます</p>' : ''}
        <div class="auto-list">${SIT_ORDER.map((v) => `<button class="auto-opt ${d.situation === v ? 'on' : ''}" data-act="sit" data-v="${v}">${SIT_LABEL[v] || v}</button>`).join('')}</div>`,
      ok: () => !!d.situation,
      noNext: true,
      next: () => (table ? 'orig' : 'hero'),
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
    // ---------- 計測卓：オリジナル・コーラー・ボタンの席 ----------
    orig: {
      q: 'オリジナル（raise 側）',
      sub: () => (tk.auto ? '選んだハンドから選びました。直すときはタップ' : '1人選ぶと次へ進みます'),
      body: () => peopleHTML('orig'),
      ok: () => !!tk.orig,
      next: () => 'callers',
    },
    callers: {
      q: 'コーラー',
      sub: () => (tk.auto && tk.callers.length ? '選んだハンドから選びました。直すときはタップ' : '1人以上選んで「次へ」'),
      body: () => `${peopleHTML('callers')}<p class="auto-note">${tk.callers.length >= 2 ? `<b class="auto-mw">マルチウェイ</b>（${tk.callers.length + 1}人）` : tk.callers.length ? 'ヘッズアップ' : '&nbsp;'}</p>`,
      ok: () => tk.callers.length > 0,
      next: () => (tkFree() ? 'btn' : 'rate'),
    },
    btn: {
      q: 'そのハンドのボタンの席',
      sub: () => 'ボタンだった席をタップ（空席ならデッドボタン）',
      body: () => {
        const L = freeLayout();
        const ps = parts();
        return `
          <div class="auto-free-row">
            <button class="check ${tk.straddle ? 'on' : ''}" data-act="tk-str" role="checkbox" aria-checked="${tk.straddle}"><span class="pick-box">${icon.check}</span>ストラドル</button>
            <button class="check ${tk.oneBig ? 'on' : ''}" data-act="tk-ob" role="checkbox" aria-checked="${tk.oneBig}"><span class="pick-box">${icon.check}</span>ワンビッグ</button>
          </div>
          <div class="auto-ppl">${T.seats.map((s, i) => `<button class="auto-opt auto-person ${tk.btn === i ? 'on' : ''}" data-act="tk-btn" data-v="${i}"><b>${i + 1}番</b><span>${s ? esc(whoName(whoOf(s))) : '空席'}</span>${L?.labels[i] ? `<em>${L.labels[i]}</em>` : ''}</button>`).join('')}</div>
          ${tk.btn != null ? `<div class="seat-row">${ps.map((p) => `<span class="seat ${p.pos ? '' : 'is-folded'}">${esc(p.label || '?')}<small class="seat-name">${esc(p.name)}</small></span>`).join('')}</div>
          ${screens.btn.ok() ? '' : '<p class="auto-note">選んだ人のポジションが決まりません。ボタンの席を確かめてください</p>'}` : ''}`;
      },
      ok: () => { const L = freeLayout(); return !!(L && L.ok && parts().every((p) => p.pos)); },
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
      next: () => nextScreen(-1),
    },
  };

  // ---------- ボード（v48〜：画面の上の帯でいつでも入れる。フロップ・ターン・リバーを別々に） ----------
  /** ストリートを終えた後の画面：次のストリートにアクションする人がいればそのアクション、いなければ確認画面（k=-1 はプリフロップの後） */
  const nextScreen = (k) => {
    const r = engine();
    if (r.handOver || r.toAct == null || r.street <= k) return 'final';
    return `act${r.street}`;
  };
  /** 帯のボードに使えないカード（ハンドに入れたカード） */
  const handCards = () => (table ? Object.values(tk.per).flatMap((x) => x.cards || []) : d.cards);
  const boardBarHTML = () => BOARD_RANGE.map(([from, to], k) => {
    const cs = d.board.slice(from, to);
    const can = k === 0 || d.board.slice(0, from).every(Boolean); // ターンはフロップ3枚の後、リバーはターンの後
    const shown = k === 0 ? [...sortBoard(cs.filter(Boolean)), ...cs.filter((c) => !c)] : cs;
    return `<button class="ab-st ${cs.some(Boolean) ? 'has' : ''}" data-act="bbar" data-k="${k}" ${can ? '' : 'disabled'} aria-label="${STREET[k]}のボード">
      <small>${STREET[k]}</small><span class="hand">${shown.map((c) => cardHTML(c)).join('')}</span></button>`;
  }).join('');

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
        ${esc(s.pos)}${table ? `<small class="seat-name">${esc([...s.name].slice(0, 4).join(''))}</small>` : ''}${r.allIn[i] ? '<em class="seat-ai">AI</em>' : ''}
        ${st.committed[i] ? `<span class="seat-amt">${st.committed[i]}</span>` : ''}
      </span>`).join('');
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
            <button class="btn act-unk" data-act="amt-unk">額を忘れた</button>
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
      <div class="act-board"><span class="act-pot">ポット <b>${r.potNow}</b></span></div>
      <div class="seat-row act-seats">${seatChips}</div>
      <div class="act-who"><b>${seatName(me)}</b> のアクション${o.facing ? `<small>${o.currentBet ? `コール額 ${o.toCall}（${o.currentBet} に対して）` : '額を忘れた bet に対して'}</small>` : ''}</div>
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
  for (let k = 0; k < 3; k++) screens[`act${k}`] = actScreen(k);
  // ---------- 最終画面：ハンド・出力の確認・備考 ----------
  const entry = () => ({
    situation: d.situation,
    multiway: isMulti(),
    straddle: straddleOn(),
    heroPos: d.heroPos,
    pfAction: d.pfAction,
    villainPos: sortPositions(d.villains),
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
  const handPicker = (cards = d.cards, others = []) => {
    const used = new Set([...d.board.filter(Boolean), ...others]);
    const grid = SUITS.map((s) => RANKS.map((r) => {
      const c = r + s;
      const st = cards.includes(c) ? 'on' : used.has(c) ? 'off' : '';
      return `<button class="cp-card s-${s} ${st}" data-act="hand" data-c="${c}" ${st === 'off' ? 'disabled' : ''}><b>${r}</b><i>${SYM[s]}</i></button>`;
    }).join('')).join('');
    const sorted = sortCards(cards);
    return `<div class="act-board"><span class="hand">${[0, 1].map((i) => (sorted[i] ? `<button type="button" class="cp-slot" data-act="hand-rm" data-c="${sorted[i]}" aria-label="外す">${cardHTML(sorted[i], 'lg')}</button>` : cardHTML(null, 'lg'))).join('')}</span><span class="hint">0〜2枚（わからなければ空のままでOK。押すと外す）</span></div>
      <div class="cp-grid auto-cards">${grid}</div>${unknownRowHTML(cards, 'data-act="hand"')}`;
  };
  screens.final = {
    q: 'ハンドと確認',
    enter: () => {
      // アクションを作り直す（入力内容が変わっていなければ手直しを残す）
      const streets = engine().streets;
      if (table) {
        parts().forEach((p, i) => {
          const pr = perOf(p.key);
          const gen = actionFor(streets, i);
          if (gen !== pr.actionBase) { pr.action = gen; pr.actionBase = gen; }
        });
        return;
      }
      const gen = actionString(streets);
      if (gen !== d.actionBase) { d.action = gen; d.actionBase = gen; }
    },
    body: () => (table ? finalTableHTML() : `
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
      `),
    ok: () => true,
    noNext: true,
    next: () => null,
  };

  // 最後の画面（計測卓）：参加者のタブごとに、ハンド・出力・アクション・備考
  const finalTableHTML = () => {
    const ps = savable();
    const p = curPart();
    const meP = parts().find((x) => x.who?.kind === 'me');
    if (!p) return '<div class="todo-box">保存できる参加者がいません</div>';
    const pr = perOf(p.key);
    const others = ps.filter((x) => x.key !== p.key).flatMap((x) => perOf(x.key).cards);
    return `
      <nav class="tabs auto-tabs">${ps.map((x) => `<button class="tab ${x.key === p.key ? 'active' : ''}" data-act="tk-tab" data-v="${x.key}">${esc(x.name)}<em>${esc(x.pos)}${x.pf}</em></button>`).join('')}</nav>
      ${meP ? `<p class="auto-note auto-me-note">自分（${esc(meP.pos)}）には保存しません</p>` : ''}
      <div class="auto-sub">${esc(p.name)} のハンド</div>
      ${handPicker(pr.cards, others)}
      <div class="auto-sub">最終出力（${esc(p.name)} に保存される HH）</div>
      <div class="auto-preview" id="auto-preview">${hhLineHTML(entryFor(p))}</div>
      <div class="tf-row"><span class="tf-label">アクション</span>
        <input type="text" class="mono ${activeField === 'action' ? 'is-target' : ''}" data-tf="action" value="${esc(pr.action)}" inputmode="${kbd ? 'text' : 'none'}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="tf-row"><span class="tf-label">備考</span>
        <input type="text" class="mono ${activeField === 'note' ? 'is-target' : ''}" data-tf="note" value="${esc(pr.note)}" inputmode="${kbd ? 'text' : 'none'}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="tf-hint-row"><p class="tf-hint">参加者ごとに入力できます（タブで切り替え）。ボタンは、選んでいる欄（緑の枠）に入力されます</p>${kbdButtonHTML(kbd)}</div>
      ${tokenRow('アクション', ACTION_TOKENS, 'arrows')}
      ${tokenRow('数字', DIGIT_TOKENS, 'none')}
      ${tokenRow('備考', NOTE_TOKENS, 'bs')}`;
  };
  /** 計測卓：参加者それぞれに、その人から見た HH を保存する（自分は除く。名前なしの人は卓の仮データに持つ） */
  const saveTable = () => {
    const t = ensureTable();
    const now = Date.now();
    const added = [], skipped = [];
    for (const p of savable()) {
      const en = entryFor(p);
      let list = null, owner = null;
      if (p.who?.kind === 'player') { owner = findPlayer(p.who.id); list = owner?.hh; }
      else if (p.who?.kind === 'anon' && t.anons[p.who.aid]) { const a = t.anons[p.who.aid]; list = (a.hh ||= []); }
      if (!list) continue;
      if (hasSame({ hh: list }, 'hh', en)) { skipped.push(p.name); continue; }
      list.push({ id: uid('h'), ...en, at: now });
      if (owner) owner.updatedAt = now;
      added.push(p.name);
    }
    commit();
    return { added, skipped };
  };

  /**
   * 計測卓：参加者に入れたハンドを、同じハンドで自動で作った記録（RFI・cc・3bet など）にも入れる（v56〜。ユーザー指定）
   * リストで選んだハンドだけ（任意入力は卓のハンドと結び付かないので入れない）。「今」のハンドは「次へ」で記録を作るときに入れる
   * 戻り値 [{ name, who, cards, targets }]
   */
  const cardFills = () => {
    if (!table || tkFree()) return [];
    const t = ensureTable();
    const h = findHand(t, tk.prev);
    if (!h) return [];
    const same = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);
    return savable().map((p) => ({ name: p.name, who: p.who, cards: perOf(p.key).cards }))
      .filter((f) => f.cards.length).map((f) => ({ ...f, targets: handTargets(t, h, f.who) }))
      .filter((f) => f.targets.length && !f.targets.every((x) => same(x.cards, f.cards))); // 同じハンドが入っていれば何もしない
  };
  // 選んだハンドの記録にすでに入っているハンド（席の長押しで入れたものなど）を、参加者のハンドに最初から入れる（v56〜。ユーザー指定）
  if (table && !tkFree()) {
    const t = ensureTable();
    const h = findHand(t, tk.prev);
    if (h) {
      for (const c of candidates()) {
        const got = handTargets(t, h, c.who).find((x) => x.cards.length);
        if (got) perOf(c.key).cards = [...got.cards];
      }
    }
  }

  // render 内で差し替える（guard から呼べるように）
  let goBack = () => {};

  // 保留から戻るときも同じ入力内容で開き直す
  const openPage = () => openSheet({
    kind: 'page',
    dirty: isDirty,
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
          <div class="auto-title">HH 自動入力<small>${table ? '計測卓' : esc(player.name)}</small></div>
          ${infoButtonHTML('', 'hh')}
          ${table ? '<button class="auto-nav auto-hold" data-act="hold" aria-label="保留して卓に戻る"><span>保留</span></button>' : ''}
          <button class="auto-nav auto-quit" data-act="quit" aria-label="入力を破棄して終了"><span>破棄</span>${icon.close}</button>
        </header>
        <div class="auto-summary" id="auto-summary"></div>
        <div class="auto-boardbar" id="auto-board"></div>
        <div class="page-body scroll"><div class="auto-inner" id="auto-body"></div></div>`;
      const body = el.querySelector('#auto-body');
      const summary = el.querySelector('#auto-summary');
      const bbar = el.querySelector('#auto-board');
      const paintBoard = () => { bbar.innerHTML = boardBarHTML(); };
      // 帯のボードを押す：そのストリートのカードを選ぶ（フロップは3枚、ターン・リバーは1枚。空にもできる）
      bbar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act="bbar"]');
        if (!b || b.disabled) return;
        const k = Number(b.dataset.k);
        const [from, to] = BOARD_RANGE[k];
        const others = d.board.filter((c, i) => c && (i < from || i >= to));
        openCardPicker({
          title: `${STREET[k]}のボード`, min: to - from, max: to - from, autoClose: true,
          selected: d.board.slice(from, to).filter(Boolean), disabled: [...others, ...handCards()],
          onDone: (cards) => {
            for (let i = from; i < to; i++) d.board[i] = cards[i - from] || null;
            // フロップが3枚そろっていなければターン・リバーも、ターンがなければリバーも消す（HH のボードがずれないように）
            if (!d.board.slice(0, 3).every(Boolean)) d.board.fill(null, 3);
            if (!d.board[3]) d.board[4] = null;
            paintBoard();
            if (cur() === 'final') draw(); // 確認画面の HH の表示を作り直す
          },
        });
      });

      const summaryText = () => {
        const out = [];
        if (d.situation) out.push(d.situation + (isMulti() ? 'm' : '') + (straddleOn() ? 's' : ''));
        if (table) {
          const ps = parts();
          if (ps.length) out.push(ps.map((p) => `${p.pos || '?'}${p.pf} ${p.name}`).join('／'));
        } else {
          if (d.heroPos) out.push(`${d.heroPos}${d.pfAction || ''}`);
          if (d.villains.length) out.push(sortPositions(d.villains).join('&'));
        }
        if (num(d.open) > 0) out.push(`${rateLabel(d.rate)}・open ${d.open}`);
        return out.join('　');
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
        paintBoard();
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
        // 次のストリートのアクションへ（オールインで決着したら確認画面へ。ボードは上の帯でいつでも入れられる）
        stack.push(nextScreen(k));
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
          if (table) { const p = curPart(); if (p) { perOf(p.key)[tf] = v; body.querySelector('#auto-preview').innerHTML = hhLineHTML(entryFor(p)); } return; }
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
          case 'hold': // 入れた内容を残して閉じる。卓の「HH 入力」で続きから
            held = openPage;
            close({ force: true });
            toast('HH 入力を保留しました（卓の「HH 入力」で続きから）');
            onHeld?.();
            return;
          case 'quit': {
            const ok = !isDirty() || (await confirmDialog({ title: '入力を破棄して終了しますか？', okText: '破棄', danger: true }));
            if (ok) close({ force: true });
            return;
          }
          case 'next': goNext(); return;
          case 'sit':
            d.situation = v;
            if (table) {
              carryOpen();
              // 選んだハンドから決まれば、レートとオープン額へ（戻ると選ぶ画面で直せる）。オリジナルだけ決まればコーラーの画面へ
              const r = autoPick();
              if (r === 'all') { stack.push('orig', 'callers', 'rate'); draw(); return; }
              if (r === 'orig') { stack.push('orig', 'callers'); draw(); return; }
              if (!tkFree() && AUTO_SITS.has(v)) toast('選んだハンドと合わないため、オリジナルとコーラーを選んでください');
            }
            goNext(); return;
          case 'tk-orig':
            tk.orig = v; tk.callers = tk.callers.filter((x) => x !== v); tk.auto = false;
            goNext(); return;
          case 'tk-callers':
            tk.callers = tk.callers.includes(v) ? tk.callers.filter((x) => x !== v) : [...tk.callers, v]; tk.auto = false;
            break;
          case 'tk-btn': tk.btn = Number(v); break;
          case 'tk-str': tk.straddle = !tk.straddle; break;
          case 'tk-ob': tk.oneBig = !tk.oneBig; break;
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
          // 額を忘れた（v59〜。ユーザー指定）：記号は b? / r?。ポットは bet＝0、raise＝最低raise額で計算（hhEngine.js）
          case 'amt-unk':
            addEvent({ a: ui.mode, unk: true, ai: ui.ai });
            return;
          case 'hand': {
            const c = b.dataset.c;
            // ランク不明は押すたびに足す（2枚あれば古い方と入れ替え）
            const pick = (cs) => (!isUnknown(c) && cs.includes(c) ? cs.filter((x) => x !== c) : cs.length < 2 ? [...cs, c] : [cs[1], c]);
            if (table) { const p = curPart(); if (p) perOf(p.key).cards = pick(perOf(p.key).cards); } else d.cards = pick(d.cards);
            break;
          }
          case 'hand-rm': { // 選んだハンドのカードを押して外す
            const c = b.dataset.c;
            const rm = (cs) => { const i = cs.indexOf(c); return i < 0 ? cs : cs.filter((_, j) => j !== i); };
            if (table) { const p = curPart(); if (p) perOf(p.key).cards = rm(perOf(p.key).cards); } else d.cards = rm(d.cards);
            break;
          }
          case 'tk-tab': tk.tab = v; break;
          case 'save': {
            if (table) {
              // 同じハンドの記録にもハンドを入れる。すでに別のハンドが入っている記録があれば、保存のときに1回だけ確認（v56〜）
              const fills = cardFills();
              const conf = fills.filter((f) => cardsConflict(f.targets, f.cards));
              let overwrite = true;
              if (conf.length) {
                overwrite = await confirmDialog({
                  title: '記録のハンドを入れ替えますか？',
                  message: `${conf.map((f) => f.name).join('・')} の記録には、すでに別のハンドが入っています。「入れ替えない」でも HH は保存し、ハンドがない記録には入れます。`,
                  okText: '入れ替える', cancelText: '入れ替えない',
                });
              }
              const { added, skipped } = saveTable();
              const filled = fills.filter((f) => setHandCards(ensureTable(), f.targets, f.cards, { overwrite, who: f.who }) > 0).map((f) => f.name);
              if (filled.length) commit();
              close({ force: true });
              const rec = filled.length ? `。記録にもハンドを入れました（${filled.join('・')}）` : '';
              if (added.length) toast(`HHを追加しました（${added.join('・')}）${skipped.length ? `。${skipped.join('・')}は同じHHがあるため追加なし` : ''}${rec}`);
              else toast(`同じHHがすでにあるため、追加しませんでした${rec}`);
              return;
            }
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
  openPage();
}
