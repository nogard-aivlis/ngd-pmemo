// 計測卓：席・ボタン・プリフロップの最初のアクションから VPIP / PFR / 3bet を数える
// 画面は views/table.js。ここは計算と卓の操作、計測の表示用の文字・表（commit は呼ぶ側で行う）
import { state, businessDay, findPlayer, cleanAppNames, uid, useRate, seatOk, POSITIONS, findRakeSet, shopAff, isRegAff, isPrivAff, tbSide, PRIV_DAYS_MAX } from './store.js';
import { esc, fmtRatio, rateLabel, groupRFI } from './format.js';
import { hasSame } from './dedup.js';

export const UNDO_MAX = 5;
// 計測を保存するポジション（STR＝ストラドル。全体の数字には入るが、レンジ表の席別には入らない）
export const STAT_POS = ['EP', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB', 'STR'];
// ボタンから前へ付けるポジション名（足りなければ EP を繰り返す）
const BACK_POS = ['CO', 'HJ', 'LJ', 'MP'];

/*
 卓の状態 state.table = {
   day:      営業日（変わったら作り直す）
   size:     9 | 10
   seats:    [席 | null]（index 0 = 1番の席。時計回り）
             席 = { kind:'player', id } | { kind:'me' } | { kind:'anon', aid }、一時離席中は away:true
   button:   ボタンの席の index | null（空席・一時離席の席ならデッドボタン）
   straddle: ストラドルあり（外すまで続く）
   oneBig:   ワンビッグ（SB なし。「次へ」で外れる）
   acts:     { 席の index: 'f' | 'c' | 'r' | 'x' }（入力中のハンド。最初のアクションだけ）
   amts:     { 席の index: 額 }（入力中のハンドで raise した人の額。オープン額・3bet 額など。v45〜）
   resp:     { 席の index: 'f' | 'c' | 'r' }（オープンした人が 3bet（cold 4bet）を受けた後のアクション。v45〜）
   board:    ['Kh', …]（入力中のハンドのボード。「次へ」でそのハンドの記録に移して空にする。v45〜）
   cards:    { 席の index: ['As','Kd'] }（入力中のハンドで、その人の記録に入れるハンド。「次へ」で記録を作るときに入れる。v56〜）
   hid:      入力中のハンドの id（「次へ」で undo に移して新しくする。HH 入力・ハンドの記録で、どのハンドかを探すのに使う。v56〜）
   rate:     { id, sb, bb, ante } | null（卓のレート。null なら前回のレート。記録と HH 入力に使う。v45〜）
   anons:    { aid: { stats, hh?, rfi?, coldcall?, threebet?, name?, tmp? } }（名前なしの人の計測と HH・記録。営業日が変わると消える。登録・付け替えでプレイヤーに移す）
             name：スクショから読んだ名前（未登録の人。表示は「名前なし（name）」。v44〜）
             tmp：スクショから読んで「仮」で座らせた人（確定するまで。v44〜）
                  { text（読んだ名前）, unread（読めなかった）, cands:[候補], similar:[似ている名前の候補] }
                  候補 = { who:{ kind:'player', id } | { kind:'me' }, why:'name'|'app'|'similar'|'seat', by? }
   undo:     [{ button, oneBig, straddle, acts, rows:[{ seat, who, pos, act, d }], amts, resp, board, rate, recs, cards, hid, priv? }]（新しいものが最後。5回まで。cards・hid は v56〜）
             priv：プライベート卓で数えたハンドの営業日（日付ごとの数字 state.privDays に足した日。「戻る」でそこから引く。v1.64.0〜）
             rows はプリフロップのアクション順。HH の入力（v47〜 リストから選んだハンド）にも使う（seat・act・straddle は v43〜）
             amts・resp・board・rate・recs は v45〜。recs＝「次へ」で自動で作った記録 [{ who, kind, id }]（「戻る」で消す）
   hands:    今日数えたハンド数
   shop:     { affId, setId } | null（プレイ中の店舗＝所属（REG 以外）と、選んだ組＝state.rakeSets の id。setId が null ならレーキ未設定。v52〜）
             営業日が変わると消える（作り直すため）。リセットでは残す
   shopAdded:[playerId]（店舗の所属を卓が自動で足したプレイヤー。店舗を変えた・外したとき、座っている人からはこの所属だけ外す。v52〜）
 }
*/
export function newTable(size = 9) {
  return { day: businessDay(), size, seats: Array(size).fill(null), button: null, straddle: false, oneBig: false, acts: {}, anons: {}, undo: [], hands: 0 };
}

/** 卓の状態を確かめて返す。営業日が変わっていたら作り直す（9人卓・全席空き）。壊れた中身・消えたプレイヤーも直す */
export function ensureTable() {
  let t = state.table;
  if (!t || t.day !== businessDay() || !Array.isArray(t.seats) || (t.size !== 9 && t.size !== 10) || t.seats.length !== t.size) {
    t = state.table = newTable(9);
  }
  t.acts ||= {}; t.anons ||= {}; t.undo ||= []; t.hands ||= 0;
  t.amts ||= {}; t.resp ||= {}; if (!Array.isArray(t.board)) t.board = [];
  if (!t.cards || typeof t.cards !== 'object') t.cards = {};
  t.hid ||= uid('k');
  if (!t.shop || typeof t.shop !== 'object' || !shopAff(t.shop.affId)) t.shop = null;
  if (!Array.isArray(t.shopAdded)) t.shopAdded = [];
  let me = false;
  t.seats = t.seats.map((s) => {
    if (!s) return null;
    if (s.kind === 'player' && !findPlayer(s.id)) return null;
    if (s.kind === 'anon' && !t.anons[s.aid]) return null;
    if (s.kind === 'me') { if (me) return null; me = true; }
    return s;
  });
  if (t.button != null && !(t.button >= 0 && t.button < t.size)) t.button = null;
  return t;
}

const isActive = (t, i) => !!t.seats[i] && !t.seats[i].away;

/**
 * そのハンドのポジションとアクションの順番
 * labels：席ごとのポジション名（参加していない席は null）、order：プリフロップのアクション順（席の index）、
 * big：最後に動く強制ベットの席（BB、ストラドルありなら STR）。ok=false はボタンがない・参加者が2人未満
 */
export function layout(t) {
  const n = t.size, labels = Array(n).fill(null);
  const fail = { labels, order: [], big: null, ok: false };
  if (t.button == null) return fail;
  const active = []; // ボタンの次から時計回り（ボタンの席が参加中なら最後に入る）
  for (let k = 1; k <= n; k++) { const i = (t.button + k) % n; if (isActive(t, i)) active.push(i); }
  if (active.length < 2) return fail;
  const btnActive = isActive(t, t.button);
  // ヘッズアップ：ボタンが SB で先に動く
  if (active.length === 2 && btnActive) {
    labels[t.button] = 'SB'; labels[active[0]] = 'BB';
    return { labels, order: [t.button, active[0]], big: active[0], ok: true };
  }
  const q = btnActive ? active.slice(0, -1) : [...active];
  const blinds = [];
  if (!t.oneBig) { const sb = q.shift(); labels[sb] = 'SB'; blinds.push(sb); }
  if (!q.length) return fail;
  const bb = q.shift(); labels[bb] = 'BB'; blinds.push(bb);
  let str = null;
  if (t.straddle && q.length) { str = q.shift(); labels[str] = 'STR'; }
  // 残りはボタンから前へ CO → HJ → LJ → MP → EP → EP…（デッドボタンのときは BTN なしで CO から）
  if (btnActive) labels[t.button] = 'BTN';
  for (let j = q.length - 1, k = 0; j >= 0; j--, k++) labels[q[j]] = BACK_POS[k] || 'EP';
  const order = [...q, ...(btnActive ? [t.button] : []), ...blinds, ...(str != null ? [str] : [])];
  return { labels, order, big: str ?? bb, ok: true };
}

/** 入力されたアクション（未入力は fold。最後に動く強制ベットの席は check） */
const rawAct = (t, i, L) => t.acts[i] || (i === L.big ? 'x' : 'f');

/**
 * 表示・計測に使うアクション。最後に動く強制ベットの席は、ほかに raise があれば check → fold、
 * raise がなければ call → check に読み替える
 */
export function actOf(t, i, L = layout(t)) {
  const a = rawAct(t, i, L);
  if (i !== L.big) return a;
  const raised = L.order.some((j) => j !== i && rawAct(t, j, L) === 'r');
  if (a === 'x' && raised) return 'f';
  if ((a === 'c' || a === 'f') && !raised) return 'x'; // raise がなければ call も fold もチェック
  return a;
}

/**
 * タップでアクションを切り替える：fold → raise → call → fold（最後に動く強制ベットの席は check → raise → call → fold → check。v46〜）
 * アクション順で前に raise がある席（オープンを受けた人）は fold → call → raise → fold（最後に動く強制ベットの席も同じ。check は fold として扱う。v54〜。ユーザー指定）
 */
export function cycleAct(t, i) {
  const L = layout(t);
  if (!L.labels[i]) return;
  const k = L.order.indexOf(i);
  const facing = L.order.some((j, n) => n < k && rawAct(t, j, L) === 'r');
  let cur = rawAct(t, i, L);
  let seq;
  if (facing) { seq = ['f', 'c', 'r']; if (cur === 'x') cur = 'f'; }
  else seq = i === L.big ? ['x', 'r', 'c', 'f'] : ['f', 'r', 'c'];
  t.acts[i] = seq[(Math.max(0, seq.indexOf(cur)) + 1) % seq.length];
}

/** 席の人（計測の保存先） */
export function whoOf(s) {
  if (!s) return null;
  if (s.kind === 'player') return { kind: 'player', id: s.id };
  if (s.kind === 'me') return { kind: 'me' };
  if (s.kind === 'anon') return { kind: 'anon', aid: s.aid };
  return null;
}
function statsOf(t, who) {
  if (!who) return null;
  if (who.kind === 'player') { const p = findPlayer(who.id); return p ? (p.stats ||= {}) : null; }
  if (who.kind === 'me') return state.me.stats;
  if (who.kind === 'anon') return t.anons[who.aid]?.stats || null;
  return null;
}
// fo：3bet を受けた後のアクションを入れた回数（Ft3 の分母）、ff：そのうち fold した回数（v45〜）
const ZERO = () => ({ h: 0, v: 0, p: 0, to: 0, t: 0, fo: 0, ff: 0 });
function addStats(stats, pos, d, sign = 1) {
  const o = (stats[pos] ||= ZERO());
  for (const k of Object.keys(ZERO())) o[k] = Math.max(0, (o[k] || 0) + sign * (d[k] || 0));
}

/**
 * 今のハンドを数える（保存はしない）
 * VPIP＝call か raise、PFR＝raise。アクション順で1人目の raise がオープン、2人目が 3bet。
 * 3bet の機会：オープンの後に回ってきた人（2人目の raise まで）と、オープンより前に limp（call）した人。
 * ウォーク（最後の強制ベットの席以外が全員 fold）なら、その席は数えない
 */
export function computeHand(t, L = layout(t)) {
  if (!L.ok) return { ok: false, rows: [], walk: false };
  const acts = L.order.map((i) => actOf(t, i, L));
  const last = acts.length - 1;
  const walk = acts.slice(0, last).every((a) => a === 'f');
  const r1 = acts.indexOf('r');
  const r2 = r1 < 0 ? -1 : acts.indexOf('r', r1 + 1);
  const r3 = r2 < 0 ? -1 : acts.indexOf('r', r2 + 1);
  const rows = [];
  L.order.forEach((i, k) => {
    if (walk && k === last) return;
    const a = acts[k];
    const d = { h: 1, v: a === 'c' || a === 'r' ? 1 : 0, p: a === 'r' ? 1 : 0, to: 0, t: 0 };
    if (r1 >= 0) {
      if (k > r1 && (r2 < 0 || k <= r2)) d.to = 1;
      if (k < r1 && a === 'c') d.to = 1;
      if (k === r2) d.t = 1;
    }
    // Ft3：オープンした人が 3bet を受けて、その後のアクションを入れたとき（cold 4bet があったときは数えない）
    const resp = t.resp?.[i];
    if (k === r1 && r2 >= 0 && r3 < 0 && RESP.includes(resp)) { d.fo = 1; d.ff = resp === 'f' ? 1 : 0; }
    rows.push({ seat: i, who: whoOf(t.seats[i]), pos: L.labels[i], act: a, d });
  });
  return { ok: true, rows, walk };
}

const RESP = ['f', 'c', 'r'];

/**
 * 今のハンドの raise の流れ（席の index）。open＝1人目の raise、three＝2人目（3bet）、four＝3人目（cold 4bet）
 * limpers＝オープンより前に call した人、callers＝オープンの後・3bet より前に call した人、callers3＝3bet の後に call した人
 */
export function raiseFlow(t, L = layout(t)) {
  const none = { open: null, three: null, four: null, limpers: [], callers: [], callers3: [] };
  if (!L.ok) return none;
  const acts = L.order.map((i) => actOf(t, i, L));
  const ks = acts.map((a, k) => (a === 'r' ? k : -1)).filter((k) => k >= 0);
  const [k1 = -1, k2 = -1, k3 = -1] = ks;
  const seatsBy = (from, to) => L.order.filter((i, k) => k > from && k < to && acts[k] === 'c');
  const end = acts.length;
  return {
    open: k1 >= 0 ? L.order[k1] : null,
    three: k2 >= 0 ? L.order[k2] : null,
    four: k3 >= 0 ? L.order[k3] : null,
    limpers: seatsBy(-1, k1 >= 0 ? k1 : end).filter((i) => i !== L.big),
    callers: k1 >= 0 ? seatsBy(k1, k2 >= 0 ? k2 : end) : [],
    callers3: k2 >= 0 ? seatsBy(k2, k3 >= 0 ? k3 : end) : [],
  };
}

/** 卓のレート（{ sb, bb, ante }）。卓で選んでいなければ前回のレート */
export function tableRate(t) {
  const r = (t.rate && state.rates.find((x) => x.id === t.rate.id)) || t.rate || state.rates.find((x) => x.id === state.defaultRateId) || state.rates[0];
  return r ? { sb: r.sb, bb: r.bb, ante: r.ante } : null;
}
/** 卓のレートを切り替える（ほかの入力の「次からのレート」も同じにする） */
export function setTableRate(t, r) {
  t.rate = { id: r.id, sb: r.sb, bb: r.bb, ante: r.ante };
  useRate(r);
}

const RFI_POS = POSITIONS.filter((p) => p !== 'BB');
const recPos = (pos) => hhPos(pos);
const amtOf = (t, i) => (Number(t.amts?.[i]) > 0 ? Number(t.amts[i]) : null);
/** 記録の保存先（プレイヤー・名前なしの人。自分には作らない） */
function recTarget(t, who) {
  if (who?.kind === 'player') return findPlayer(who.id) || null;
  if (who?.kind === 'anon') return t.anons[who.aid] || null;
  return null;
}

/**
 * 「次へ」で自動で作る記録（RFI・cc・3cc・3bet）。額が分からないものは作らない。ハンドは空
 *  - リンプした人：RFI の L（SB はそのまま SB の L）
 *  - リンプの後に raise した人（v53〜）：iso。RFI に iso: true とリンプした人の席 vsLimp を付ける（BB も作る）。
 *    iso のハンドでは、その後の cc・3bet・3cc は作らない（オープンへの cc・3bet とは場面が違うため）
 *  - オープンした人：RFI（額。3bet・cold 4bet されたら相手の席・額と、その後のアクション）
 *  - オープンの後に call した人：cc（相手＝オープンした人、額＝オープン額）
 *  - 3bet した人：3bet（相手＝オープンした人、オープン額・3bet 額、間で call した人数）
 *  - 3bet の後に call した人：3cc（相手＝3bet した人、額＝3bet 額）
 * STR は EP として記録。RFI の席にない BB のオープン・リンプは作らない。相手の席がありえない組み合わせなら相手の席は空
 * 戻り値 [{ seat, kind, item }]
 */
export function handRecords(t, L = layout(t)) {
  const f = raiseFlow(t, L);
  const rate = tableRate(t);
  if (!rate) return [];
  const out = [];
  const pos = (i) => recPos(L.labels[i]);
  const vil = (hero, v) => (seatOk(hero, v) ? v : null);
  for (const i of f.limpers) {
    if (!RFI_POS.includes(pos(i))) continue;
    out.push({ seat: i, kind: 'rfi', item: { position: pos(i), limp: true, amount: null, cards: [], rate: { ...rate }, vsPos: null, vsAct: null, myAct: null, vsJam: false, vsAmount: null } });
  }
  if (f.open == null) return out;
  const open = amtOf(t, f.open), op = pos(f.open);
  const iso = f.limpers.length > 0;
  if (open && (iso || RFI_POS.includes(op))) {
    const vsSeat = f.four ?? f.three;
    const myAct = f.three != null && RESP.includes(t.resp?.[f.open]) ? t.resp[f.open] : null;
    out.push({ seat: f.open, kind: 'rfi', item: {
      position: op, limp: false, amount: open, cards: [], rate: { ...rate },
      vsPos: vsSeat != null ? pos(vsSeat) : null, vsAct: f.four != null ? 'c4' : f.three != null ? '3' : null,
      myAct, vsJam: false, vsAmount: vsSeat != null ? amtOf(t, vsSeat) : null,
      ...(iso ? { iso: true, vsLimp: f.limpers.map(pos) } : {}),
    } });
  }
  if (iso) return out;
  if (open) {
    for (const i of f.callers) out.push({ seat: i, kind: 'coldcall', item: { position: pos(i), villainPos: vil(pos(i), op), amount: open, three: false, cards: [], rate: { ...rate } } });
  }
  if (f.three != null) {
    const three = amtOf(t, f.three), tp = pos(f.three);
    if (open && three) out.push({ seat: f.three, kind: 'threebet', item: { position: tp, villainPos: vil(tp, op), openAmount: open, amount: three, cc: f.callers.length, cards: [], rate: { ...rate } } });
    if (three) for (const i of f.callers3) out.push({ seat: i, kind: 'coldcall', item: { position: pos(i), villainPos: vil(pos(i), tp), amount: three, three: true, cards: [], rate: { ...rate } } });
  }
  return out;
}

const nextActive = (t, from) => {
  for (let k = 1; k <= t.size; k++) { const i = (from + k) % t.size; if (isActive(t, i)) return i; }
  return from;
};

function touch(who, now) {
  if (who?.kind === 'player') { const p = findPlayer(who.id); if (p) p.updatedAt = now; }
}

// ---------- プライベート卓（v1.64.0〜。ユーザー指定） ----------
// 店舗が「プライベート」の卓：額を聞かない（3bet を受けたオープンの人の対応だけ聞く。table.js）・「次へ」で記録を作らない・
// 日付ごとの数字（state.privDays。store.js の冒頭のコメント）にも足す。プレイヤーの数字（stats）にも今まで通り足す（ユーザー指定）
export const isPrivTable = (t) => isPrivAff(tableShop(t)?.aff);
const privKey = (who) => (who.kind === 'player' ? `p:${who.id}` : who.kind === 'me' ? 'me' : `a:${who.aid}`);
function privName(t, who, seat) {
  if (who.kind === 'player') return findPlayer(who.id)?.name || '';
  if (who.kind === 'me') return myName();
  const a = t.anons?.[who.aid];
  return a?.name ? `名前なし（${a.name}）` : `名前なし（${seat + 1}番）`;
}
const PRIV_F = ['h', 'v', 'p', 'to', 't', 'fo', 'ff'];
/** 日付ごとの数字に足す（sign=-1 で引く）。数えた人がいなくなった日は消す。新しい日付から PRIV_DAYS_MAX 個まで */
function addPriv(t, day, rows, sign) {
  if (!Array.isArray(state.privDays)) state.privDays = [];
  let d = state.privDays.find((x) => x.day === day);
  if (!d) {
    if (sign < 0) return;
    d = { day, rows: {} };
    state.privDays.push(d);
    state.privDays.sort((a, b) => (a.day < b.day ? 1 : -1));
    state.privDays.splice(PRIV_DAYS_MAX);
  }
  for (const r of rows) {
    if (!r.who) continue;
    const k = privKey(r.who);
    const o = d.rows[k] || (sign > 0 ? (d.rows[k] = { who: { ...r.who }, name: privName(t, r.who, r.seat), h: 0, v: 0, p: 0, to: 0, t: 0, fo: 0, ff: 0 }) : null);
    if (!o) continue;
    if (sign > 0 && r.who.kind === 'player') o.name = privName(t, r.who, r.seat) || o.name;
    for (const f of PRIV_F) o[f] = Math.max(0, (o[f] || 0) + sign * (r.d[f] || 0));
    if (!o.h) delete d.rows[k];
  }
  if (!Object.keys(d.rows).length) state.privDays = state.privDays.filter((x) => x !== d);
}
/** 名前なしの人を登録・付け替え・自分にしたとき、日付ごとの数字もその人に移す（同じ日にすでにあれば足す） */
function movePriv(t, aid, to) {
  const from = `a:${aid}`, k = privKey(to);
  for (const d of state.privDays || []) {
    const a = d.rows[from];
    if (!a) continue;
    delete d.rows[from];
    const o = d.rows[k] || (d.rows[k] = { who: { ...to }, name: privName(t, to, 0), h: 0, v: 0, p: 0, to: 0, t: 0, fo: 0, ff: 0 });
    for (const f of PRIV_F) o[f] += a[f] || 0;
  }
}

/** 「次へ」：計測を保存して、ボタンを次の参加者へ動かす。保存できないときは理由を返す */
export function nextHand(t) {
  const L = layout(t);
  if (t.button == null) return { error: 'ボタンの位置を決めてください（席を長押し →「ここをボタンにする」）' };
  if (!L.ok) return { error: '参加している人が2人以上必要です' };
  const res = computeHand(t, L);
  const priv = isPrivTable(t) ? businessDay() : null;
  const recDefs = priv ? [] : handRecords(t, L); // プライベート卓では記録を作らない（ユーザー指定）
  const now = Date.now();
  const rows = [];
  for (const r of res.rows) {
    const st = statsOf(t, r.who);
    if (!st) continue;
    addStats(st, r.pos, r.d, 1);
    touch(r.who, now);
    rows.push({ seat: r.seat, who: r.who, pos: r.pos, act: r.act, d: r.d });
  }
  if (priv) addPriv(t, priv, rows, 1);
  // 記録を作る（まったく同じ記録があれば足さない）
  const recs = [];
  for (const r of recDefs) {
    const who = whoOf(t.seats[r.seat]);
    const target = recTarget(t, who);
    if (!target) continue;
    const list = (target[r.kind] ||= []);
    // 席の長押し・HH 入力で入れたハンド（v56〜）
    const cards = t.cards?.[r.seat];
    const item = cards?.length ? { ...r.item, cards: [...cards] } : r.item;
    if (hasSame({ [r.kind]: list }, r.kind, item)) continue;
    const id = uid({ rfi: 'r', coldcall: 'c', threebet: 'b' }[r.kind]);
    list.push({ id, ...item, at: now });
    recs.push({ who, kind: r.kind, id });
  }
  t.undo.push({ button: t.button, oneBig: t.oneBig, straddle: !!t.straddle, acts: { ...t.acts }, rows,
    amts: { ...(t.amts || {}) }, resp: { ...(t.resp || {}) }, board: [...(t.board || [])], rate: tableRate(t), recs,
    cards: { ...(t.cards || {}) }, hid: t.hid || uid('k'), ...(priv ? { priv } : {}) });
  while (t.undo.length > UNDO_MAX) t.undo.shift();
  t.hands += 1;
  t.button = nextActive(t, t.button);
  t.acts = {}; t.amts = {}; t.resp = {}; t.board = []; t.cards = {}; t.hid = uid('k');
  t.oneBig = false;
  return { ok: true, walk: res.walk };
}

/** 「戻る」：直前の「次へ」を取り消す（計測を引き、ボタン・ワンビッグ・入力したアクションを戻す） */
export function undoHand(t) {
  const u = t.undo.pop();
  if (!u) return false;
  for (const r of u.rows) { const st = statsOf(t, r.who); if (st) addStats(st, r.pos, r.d, -1); }
  if (u.priv) addPriv(t, u.priv, u.rows, -1);
  // 自動で作った記録を消す（付け替え・削除で見つからなければ何もしない）
  for (const r of u.recs || []) {
    const target = recTarget(t, r.who);
    if (target?.[r.kind]) target[r.kind] = target[r.kind].filter((e) => e.id !== r.id);
  }
  t.button = u.button; t.oneBig = u.oneBig; t.acts = { ...u.acts };
  t.amts = { ...(u.amts || {}) }; t.resp = { ...(u.resp || {}) }; t.board = [...(u.board || [])];
  t.cards = { ...(u.cards || {}) }; t.hid = u.hid || uid('k'); // 入れたハンドは入力中に戻す（v56〜）
  t.hands = Math.max(0, t.hands - 1);
  return true;
}

// ---------- 席の操作 ----------
const sameWho = (s, who) => s && who && s.kind === who.kind && (who.kind === 'me' || (who.kind === 'player' ? s.id === who.id : s.aid === who.aid));

/**
 * 席に座らせる（すでに別の席にいれば移動）。プレイヤーは同卓（★）も ON にし、卓の店舗の所属を足す（v52〜）
 * shop=false：店舗の所属を足さない（卓から新しく登録したとき。所属は編集画面で最初から入れてあり、外したならそのままにする）
 */
export function sit(t, i, who, { shop = true } = {}) {
  t.seats = t.seats.map((s) => (sameWho(s, who) ? null : s));
  if (who.kind === 'anon' && !t.anons[who.aid]) t.anons[who.aid] = { stats: {} };
  t.seats[i] = { ...who };
  clearSeatInput(t, i);
  if (who.kind === 'player') {
    const p = findPlayer(who.id);
    const day = businessDay();
    if (p && p.seatedDay !== day) {
      p.seatedDay = day;
      if (!state.history.some((h) => h.day === day && h.playerId === p.id)) state.history.push({ day, playerId: p.id, at: Date.now() });
    }
    if (shop) addShopAff(t, who.id);
    else noteShopPreset(t, who.id);
  }
}

// ---------- 店舗・レーキ（v52〜） ----------
/** 卓の店舗と組（{ aff, set }。set は null ならレーキ未設定）。店舗が未設定・消えていれば null */
export function tableShop(t) {
  const aff = t?.shop && shopAff(t.shop.affId);
  if (!aff) return null;
  const set = findRakeSet(t.shop.setId);
  return { aff, set: set && set.affId === aff.id ? set : null };
}
/** 店舗の所属を自動で足してよいプレイヤーか（所属に REG がある人には足さない） */
const regPlayer = (p) => (p.affiliationIds || []).some((id) => isRegAff(state.affiliations.find((a) => a.id === id)));
/** 卓の店舗の所属をプレイヤーに足す（持っていなければ。足した人を覚える）。足したら true */
function addShopAff(t, playerId) {
  const sh = tableShop(t);
  const p = findPlayer(playerId);
  if (!sh || !p || regPlayer(p) || isPrivAff(sh.aff)) return false; // プライベートは所属に足さない（v1.64.0〜）
  if (!Array.isArray(p.affiliationIds)) p.affiliationIds = [];
  if (p.affiliationIds.includes(sh.aff.id)) return false;
  p.affiliationIds.push(sh.aff.id);
  if (!Array.isArray(t.shopAdded)) t.shopAdded = [];
  if (!t.shopAdded.includes(playerId)) t.shopAdded.push(playerId);
  return true;
}
/** 卓から新しく登録した人：店舗の所属を（編集画面で最初から入れたまま）持っていれば、卓が足した人として覚える */
function noteShopPreset(t, playerId) {
  const sh = tableShop(t);
  const p = findPlayer(playerId);
  if (!sh || !p || !(p.affiliationIds || []).includes(sh.aff.id)) return;
  if (!Array.isArray(t.shopAdded)) t.shopAdded = [];
  if (!t.shopAdded.includes(playerId)) t.shopAdded.push(playerId);
}
/** 座っている人（一時離席も）から、卓が自動で足した店舗の所属を外す（もう席を離れた人はそのまま） */
function removeShopAff(t) {
  const sh = tableShop(t);
  if (sh) {
    const seated = new Set(t.seats.filter((s) => s?.kind === 'player').map((s) => s.id));
    for (const id of t.shopAdded || []) {
      const p = seated.has(id) && findPlayer(id);
      if (p) p.affiliationIds = p.affiliationIds.filter((a) => a !== sh.aff.id);
    }
  }
  t.shopAdded = [];
}
/** 座っている人全員に店舗の所属を足す。足した人数を返す */
function addShopAffAll(t) {
  let n = 0;
  for (const s of t.seats) if (s?.kind === 'player' && addShopAff(t, s.id)) n++;
  return n;
}
/**
 * 卓の店舗を決める（affId が null なら外す）。同じ店舗なら組はそのまま。
 * 店舗が変わったら組は未設定にし、前の店舗で卓が足した所属を座っている人から外して、新しい店舗の所属を足す
 * 戻り値：新しく所属を足した人数
 */
export function setTableShop(t, affId) {
  const cur = tableShop(t);
  if (affId && cur?.aff.id === affId) return addShopAffAll(t);
  if (affId && !shopAff(affId)) return 0;
  removeShopAff(t);
  t.shop = affId ? { affId, setId: null } : null;
  return addShopAffAll(t);
}
/** 組を選ぶ（その店舗にして、卓のレートも組のレートにする）。setId が null なら組だけ外す。戻り値：新しく所属を足した人数 */
export function setTableSet(t, setId) {
  if (!setId) { if (t.shop) t.shop.setId = null; return 0; }
  const set = findRakeSet(setId);
  if (!set) return 0;
  const n = setTableShop(t, set.affId);
  if (!t.shop) return n;
  t.shop.setId = set.id;
  const r = state.rates.find((x) => Number(x.sb) === Number(set.rate.sb) && Number(x.bb) === Number(set.rate.bb) && Number(x.ante || 0) === Number(set.rate.ante || 0));
  if (r) setTableRate(t, r);
  else t.rate = { id: null, sb: set.rate.sb, bb: set.rate.bb, ante: set.rate.ante };
  return n;
}

const newAid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** 名前なしの人を新しく追加して座らせる */
export function sitAnon(t, i) {
  const aid = newAid();
  sit(t, i, { kind: 'anon', aid });
  return aid;
}

// ---------- スクショから読んだ人（仮の席） ----------
/** 仮の席か */
export const isTmp = (t, s) => s?.kind === 'anon' && !!t.anons[s.aid]?.tmp;
/** 仮の席の数 */
export const tmpCount = (t) => t.seats.filter((s) => isTmp(t, s)).length;

/**
 * スクショから読んだ内容で卓を入れ替える（全員「仮」で座らせる。自分はアプリ上の名前などで見つかった席の候補に入る）
 * seats：[{ text, empty, unread, exact:[候補], similar:[候補] }]（席の数は t.size と同じにしてから呼ぶ）
 * 自分が見つからなかったとき：今の自分の席が空席なら自分はそのまま、人がいればその席の「似ている名前」に自分を入れる
 */
export function applyScan(t, seats) {
  const meAt = t.seats.findIndex((s) => s?.kind === 'me');
  const meFound = seats.some((st) => st.exact?.some((c) => c.who.kind === 'me'));
  // 前に読んだ仮の人で、まだ何も数えていない人は消す（座っていない名前なしの記録が増えないように）
  for (const s of t.seats) {
    const a = s?.kind === 'anon' && t.anons[s.aid];
    if (a?.tmp && !sumStats(a.stats).h && !a.hh?.length) delete t.anons[s.aid];
  }
  const out = Array(t.size).fill(null);
  seats.forEach((st, i) => {
    if (i >= t.size || st.empty) return;
    const similar = [...(st.similar || [])];
    if (!meFound && i === meAt) similar.push({ who: { kind: 'me' }, why: 'seat' });
    const aid = newAid();
    t.anons[aid] = { stats: {}, name: st.text || null, tmp: { text: st.text || '', unread: !!st.unread, cands: [...(st.exact || [])], similar } };
    out[i] = { kind: 'anon', aid };
  });
  if (!meFound && meAt >= 0 && meAt < t.size && !out[meAt]) out[meAt] = { kind: 'me' };
  t.seats = out;
  t.acts = {}; t.amts = {}; t.resp = {}; t.cards = {};
  if (t.button != null && t.button >= t.size) t.button = null;
}

/** 名前なしの人の計測を自分に移す（自分の席にする。HH は自分には保存しないので捨てる） */
export function anonToMe(t, aid) {
  const a = t.anons[aid];
  if (!a) return false;
  for (const [pos, d] of Object.entries(a.stats)) addStats(state.me.stats, pos, d, 1);
  movePriv(t, aid, { kind: 'me' });
  for (const u of t.undo) for (const r of u.rows) if (r.who?.kind === 'anon' && r.who.aid === aid) r.who = { kind: 'me' };
  const i = t.seats.findIndex((s) => s?.kind === 'anon' && s.aid === aid);
  const away = i >= 0 && t.seats[i].away;
  if (i >= 0) { sit(t, i, { kind: 'me' }); if (away) t.seats[i].away = true; }
  delete t.anons[aid];
  return true;
}

/**
 * 仮の席を確定する
 * to：{ kind:'player', id } | { kind:'me' } | { kind:'anon' }（名前なし・未登録のまま） | { kind:'empty' }（空席にする）
 * addApp：読んだ名前を、その人のアプリ上の名前に足す
 */
export function confirmTmp(t, aid, to, { addApp = false } = {}) {
  const a = t.anons[aid];
  if (!a?.tmp) return false;
  const text = a.tmp.text;
  if (addApp && text) {
    const target = to.kind === 'me' ? state.me : to.kind === 'player' ? findPlayer(to.id) : null;
    if (target) target.appNames = cleanAppNames([...(target.appNames || []), text]);
  }
  if (to.kind === 'player') return anonToPlayer(t, aid, to.id);
  if (to.kind === 'me') return anonToMe(t, aid);
  if (to.kind === 'anon') { delete a.tmp; return true; }
  if (to.kind === 'empty') {
    const i = t.seats.findIndex((s) => s?.kind === 'anon' && s.aid === aid);
    if (i >= 0) leave(t, i);
    if (!sumStats(a.stats).h && !a.hh?.length) delete t.anons[aid]; else delete a.tmp;
    return true;
  }
  return false;
}

/** 離席（席を空ける） */
export function leave(t, i) { t.seats[i] = null; clearSeatInput(t, i); }
/** 席の入力中のアクション・額・3bet への行動を消す */
function clearSeatInput(t, i) { delete t.acts[i]; if (t.amts) delete t.amts[i]; if (t.resp) delete t.resp[i]; if (t.cards) delete t.cards[i]; }

/**
 * 卓を全部リセットする（v46〜）：全席を空席に、ボタン・ストラドル・ワンビッグ・入力中のもの・「戻る」の記録・今日のハンド数・名前なしの人の仮データを消す。
 * 席の数とレートは残す。プレイヤーに数えた数字・作った記録はそのまま
 */
export function resetTable(t) {
  const n = newTable(t.size);
  if (t.rate) n.rate = t.rate;
  if (t.shop) n.shop = { ...t.shop }; // 店舗・レーキも残す（v52〜）
  state.table = n;
  return n;
}

/** 一時離席・再着席 */
export function setAway(t, i, away) {
  if (!t.seats[i]) return;
  if (away) t.seats[i].away = true; else delete t.seats[i].away;
  clearSeatInput(t, i);
}

/** ボタンを動かす（空席・一時離席の席ならデッドボタン） */
export function setButton(t, i) { t.button = i; t.acts = {}; t.amts = {}; t.resp = {}; t.cards = {}; }

/**
 * 名前なしの人の計測をプレイヤーに移す（新しく登録・登録済みのプレイヤーに付け替え）。
 * 席もそのプレイヤーにして、「戻る」の記録の保存先も付け替える。shop：sit() と同じ（新しく登録したときは false）
 */
export function anonToPlayer(t, aid, playerId, { shop = true } = {}) {
  const p = findPlayer(playerId);
  const a = t.anons[aid];
  if (!p || !a) return false;
  p.stats ||= {};
  for (const [pos, d] of Object.entries(a.stats)) addStats(p.stats, pos, d, 1);
  movePriv(t, aid, { kind: 'player', id: playerId });
  // 計測卓から入れた HH も移す（まったく同じ HH があれば足さない）
  for (const h of a.hh || []) if (!hasSame(p, 'hh', h)) p.hh.push(h);
  // 計測卓で自動で作った記録（RFI・cc・3bet）も移す
  for (const k of ['rfi', 'coldcall', 'threebet']) for (const e of a[k] || []) if (!hasSame(p, k, e)) (p[k] ||= []).push(e);
  for (const u of t.undo) {
    for (const r of u.rows) if (r.who?.kind === 'anon' && r.who.aid === aid) r.who = { kind: 'player', id: playerId };
    for (const r of u.recs || []) if (r.who?.kind === 'anon' && r.who.aid === aid) r.who = { kind: 'player', id: playerId };
  }
  const i = t.seats.findIndex((s) => s?.kind === 'anon' && s.aid === aid);
  const away = i >= 0 && t.seats[i].away;
  t.seats = t.seats.map((s) => (s?.kind === 'player' && s.id === playerId ? null : s));
  if (i >= 0) { sit(t, i, { kind: 'player', id: playerId }, { shop }); if (away) t.seats[i].away = true; }
  delete t.anons[aid];
  p.updatedAt = Date.now();
  return true;
}

/**
 * 席の数を変える。10 → 9 は消す席（index）、9 → 10 は足す位置（その index の席の後ろ）を指定。
 * 残りの席は 1番から振り直す。入力中のアクションと「戻る」の記録は消す
 */
export function resize(t, size, at) {
  if (size === t.size) return;
  const btnSeat = t.button;
  if (size === 9) {
    t.seats.splice(at, 1);
    if (btnSeat != null) t.button = btnSeat === at ? (at % 9) : btnSeat > at ? btnSeat - 1 : btnSeat;
  } else {
    t.seats.splice(at + 1, 0, null);
    if (btnSeat != null && btnSeat > at) t.button = btnSeat + 1;
  }
  t.size = size;
  t.acts = {}; t.amts = {}; t.resp = {}; t.cards = {}; t.undo = [];
}

// ---------- 数字の集計 ----------
/** 回数を合計する（pos を渡せばそのポジションだけ） */
export function sumStats(stats, pos = null) {
  const o = ZERO();
  for (const [k, d] of Object.entries(stats || {})) {
    if (pos && k !== pos) continue;
    for (const f of Object.keys(o)) o[f] += d[f] || 0;
  }
  return o;
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
/** VPIP・PFR・3bet の割合（%、整数）とハンド数。分母が 0 なら null */
export function statRates(stats, pos = null) {
  const s = sumStats(stats, pos);
  return { hands: s.h, vpip: pct(s.v, s.h), pfr: pct(s.p, s.h), tb: pct(s.t, s.to), ft3: pct(s.ff, s.fo), ...s };
}
/** 「28 / 21 / 9 / 50」の形（VPIP / PFR / 3bet / Ft3。分母が 0 の項目は -） */
export function statText(r) {
  const f = (x) => (x == null ? '-' : String(x));
  return `${f(r.vpip)} / ${f(r.pfr)} / ${f(r.tb)} / ${f(r.ft3)}`;
}

// ---------- HH の入力（計測卓から） ----------
/** HH に書くポジション（ストラドルは EP として記録し、シチュエーションに「s」を付ける） */
export const hhPos = (pos) => (pos === 'STR' ? 'EP' : pos);
/** 1つ前のハンド（「次へ」で保存した一番新しいもの）。なければ null */
export const lastHand = (t) => t.undo[t.undo.length - 1] || null;
/** フロップ以降のアクション順の並べ替え用：ボタンの次の席が 0（ボタンの席が最後） */
export const postflopRank = (t, button, i) => (i - button - 1 + 2 * t.size) % t.size;

/**
 * 1つ前のハンドから、シチュエーションに合うオリジナル（1人）とコーラー（1人以上）を決める（L・iso・SRP）
 * 戻り値 { orig: row, callers: [row] }（row は undo の rows の1件）。合わない・データがなければ null
 *  - SRP：raise が1人、その前にリンプなし。オリジナル＝raise した人、コーラー＝その後に call した人
 *  - iso：raise が1人、その前にリンプあり。オリジナル＝raise した人、コーラー＝リンプした人とその後に call した人
 *        （最初のアクションしか入れないので、リンプした人は iso の raise にもコールしたものとして扱う）
 *  - L：raise なし。オリジナル＝最初にリンプした人、コーラー＝ほかのリンプした人と BB（ストラドル）のチェック
 */
export function handParts(u, situation) {
  if (!u || !Array.isArray(u.rows)) return null;
  const rows = u.rows;
  if (rows.some((r) => !r.act)) return null; // v42 の記録（アクションを残していない）
  const raisers = rows.filter((r) => r.act === 'r');
  const k = rows.findIndex((r) => r.act === 'r');
  const before = k < 0 ? [] : rows.slice(0, k).filter((r) => r.act === 'c');
  const after = k < 0 ? [] : rows.slice(k + 1).filter((r) => r.act === 'c');
  let res = null;
  if (situation === 'SRP' && raisers.length === 1 && !before.length) res = { orig: rows[k], callers: after };
  else if (situation === 'iso' && raisers.length === 1 && before.length) res = { orig: rows[k], callers: [...before, ...after] };
  else if (situation === 'L' && !raisers.length) {
    const limpers = rows.filter((r) => r.act === 'c');
    if (limpers.length) res = { orig: limpers[0], callers: rows.filter((r) => r !== limpers[0] && (r.act === 'c' || r.act === 'x')) };
  }
  return res && res.callers.length ? res : null;
}

/**
 * 入力中のハンド（「次へ」を押す前の卓）を、「次へ」で残す記録と同じ形にする（HH 入力のリストの「今」。v47〜）
 * アクションを1つも入れていない・ボタンがない・参加者が2人未満なら null
 */
export function currentHand(t) {
  if (!Object.keys(t.acts || {}).length) return null;
  const L = layout(t);
  if (!L.ok) return null;
  const rows = computeHand(t, L).rows.filter((r) => r.who).map((r) => ({ seat: r.seat, who: r.who, pos: r.pos, act: r.act, d: r.d }));
  return { button: t.button, oneBig: t.oneBig, straddle: !!t.straddle, acts: { ...t.acts }, rows,
    amts: { ...(t.amts || {}) }, resp: { ...(t.resp || {}) }, board: [...(t.board || [])], rate: tableRate(t), cur: true, hid: t.hid };
}

// ---------- 自動の記録にハンドを入れる（v56〜。ユーザー指定） ----------
/**
 * リストで選んだハンド u（currentHand か undo の1件）を、今の卓で探す
 * 「今」のまま → { cur: true }、そのあと「次へ」を押した・「次へ」の後のハンド → undo の1件。見つからなければ null（古くなった・取り消した）
 */
export function findHand(t, u) {
  if (!u) return null;
  if (u.cur && u.hid && u.hid === t.hid) return { cur: true };
  if (u.hid) return t.undo.find((x) => x.hid === u.hid) || null;
  return !u.cur && t.undo.includes(u) ? u : null; // v55 までの記録（hid なし）
}
const REC_LABEL = (kind, e) => (kind === 'rfi' ? (e?.limp ? 'L' : e?.iso ? 'iso' : 'RFI') : kind === 'coldcall' ? (e?.three ? '3cc' : 'cc') : '3bet');
/**
 * ハンド h（findHand の戻り値）で who に自動で作った記録（「今」はこれから作る記録）
 * 戻り値 [{ kind, label, entry（記録。「今」は null）, seat（「今」のときの席）, cards（今入っているハンド） }]
 */
export function handTargets(t, h, who) {
  if (!h || !who || who.kind === 'me') return [];
  if (h.cur) {
    const seat = t.seats.findIndex((s) => sameWho(s, who));
    const L = layout(t);
    if (seat < 0 || !L.ok) return [];
    return handRecords(t, L).filter((d) => d.seat === seat).map((d) => ({ kind: d.kind, label: REC_LABEL(d.kind, d.item), entry: null, seat, cards: t.cards?.[seat] || [] }));
  }
  const target = recTarget(t, who);
  return (h.recs || []).filter((r) => sameWho(r.who, who))
    .map((r) => target?.[r.kind]?.find((e) => e.id === r.id) && { kind: r.kind, entry: target[r.kind].find((e) => e.id === r.id) })
    .filter(Boolean).map((x) => ({ ...x, label: REC_LABEL(x.kind, x.entry), seat: null, cards: x.entry.cards || [] }));
}
const sameCards = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);
/** 入れ替えになる記録があるか（すでに別のハンドが入っている） */
export const cardsConflict = (targets, cards) => targets.some((x) => x.cards.length && !sameCards(x.cards, cards));
/** 記録の名前（重なりを除いて「RFI・3bet」） */
export const targetLabels = (targets) => [...new Set(targets.map((x) => x.label))].join('・');
/**
 * 記録にハンドを入れる（空の配列なら外す）。overwrite=false なら、まだハンドがない記録だけ。戻り値：入れた記録の数
 * 「今」のハンドは卓に覚えておき、「次へ」で記録を作るときに入れる
 */
export function setHandCards(t, targets, cards, { overwrite = true, who = null } = {}) {
  let n = 0;
  for (const x of targets) {
    if (x.cards.length && !overwrite) continue;
    if (x.entry) x.entry.cards = [...cards];
    else if (cards.length) (t.cards ||= {})[x.seat] = [...cards];
    else if (t.cards) delete t.cards[x.seat];
    n++;
  }
  if (n && who && targets.some((x) => x.entry)) touch(who, Date.now());
  return n;
}

/**
 * ハンドの記録から、HH のシチュエーション・オリジナル・コーラーを決める（HH 入力のリスト。v47〜）
 * 戻り値 { situation, orig: row | null, callers: [row] | null（決まらない）, flop: フロップまで行ったか（false はリストで押せない） }
 *  - raise なし：リンプがあれば L（handParts と同じ）。なければフロップなし（ウォーク）
 *  - raise 1回：リンプが前にあれば iso、なければ SRP（handParts と同じ）。コーラーがいなければフロップなし
 *  - raise 2回：オープンした人が 4bet（3bet への行動が raise）なら 4BP+（オリジナル＝オープンした人、コーラーは決めない）。
 *    それ以外は 3BP（オリジナル＝3bet した人、コーラー＝3bet に call したオープンの人と 3bet の後に call した人）。
 *    オープンの人の 3bet への行動を入れていない、またはオープンと 3bet の間に call した人がいれば、コーラーは決めない。
 *    決まってコーラーがいなければフロップなし
 *  - raise 3回以上：4BP+（オリジナル＝最後に raise した人、コーラーは決めない）
 */
export function handSummary(u) {
  const none = { situation: null, orig: null, callers: null, flop: false };
  if (!u || !Array.isArray(u.rows) || !u.rows.length || u.rows.some((r) => !r.act || r.seat == null)) return none;
  const rows = u.rows;
  const raisers = rows.filter((r) => r.act === 'r');
  if (raisers.length <= 1) {
    const k = rows.findIndex((r) => r.act === 'r');
    const sit = k < 0 ? 'L' : rows.slice(0, k).some((r) => r.act === 'c') ? 'iso' : 'SRP';
    if (k < 0 && !rows.some((r) => r.act === 'c')) return none; // ウォーク
    const pr = handParts(u, sit);
    if (pr) return { situation: sit, orig: pr.orig, callers: pr.callers, flop: true };
    return { situation: sit, orig: k < 0 ? rows.find((r) => r.act === 'c') : rows[k], callers: [], flop: false };
  }
  const open = raisers[0], three = raisers[1];
  const resp = u.resp?.[open.seat];
  if (raisers.length >= 3 || resp === 'r') {
    return { situation: '4BP+', orig: raisers.length >= 3 ? raisers[raisers.length - 1] : open, callers: null, flop: true };
  }
  const k1 = rows.indexOf(open), k2 = rows.indexOf(three);
  const between = rows.slice(k1 + 1, k2).some((r) => r.act === 'c');
  if (!resp || between) return { situation: '3BP', orig: three, callers: null, flop: true };
  const callers = [...(resp === 'c' ? [open] : []), ...rows.slice(k2 + 1).filter((r) => r.act === 'c')];
  return { situation: '3BP', orig: three, callers, flop: callers.length > 0 };
}

/**
 * 1つ前のハンドで入れた額から、HH 入力の「オープン額」（1人あたりのプリフロップの額）を決める（v45〜）
 *  SRP・iso＝オープンの額、3BP＝3bet の額、4BP+＝cold 4bet の額。L・額を入れていない・合わないときは ''
 */
export function prevOpenAmount(u, situation) {
  if (!u || !Array.isArray(u.rows) || !u.amts) return '';
  const k = { SRP: 0, iso: 0, '3BP': 1, '4BP+': 2 }[situation];
  if (k == null) return '';
  const r = u.rows.filter((x) => x.act === 'r')[k];
  const a = r ? Number(u.amts[r.seat]) : NaN;
  return a > 0 ? String(a) : '';
}

/** 「28 / 21 / 9 / 50（64ハンド）」の形 */
export const statLineText = (r) => `${statText(r)}（${r.hands}ハンド）`;
/** 計測があるか（1ハンド以上） */
export const hasStats = (stats) => sumStats(stats).h > 0;

/** 計測の表：全体と、数えたことのあるポジションの VPIP / PFR / 3bet / Ft3 / ハンド（詳細・システムの自分） */
export function statsTableHTML(stats) {
  const f = (x) => (x == null ? '-' : x);
  const row = (label, r, cls = '') => `<tr class="${cls}"><th>${esc(label)}</th><td>${f(r.vpip)}</td><td>${f(r.pfr)}</td><td>${f(r.tb)}</td><td>${f(r.ft3)}</td><td>${r.hands}</td></tr>`;
  const rows = STAT_POS.map((pos) => ({ pos, r: statRates(stats, pos) })).filter(({ r }) => r.hands > 0);
  return `<table class="st-tbl">
    <thead><tr><th></th><th>VPIP</th><th>PFR</th><th>3bet</th><th>Ft3</th><th>ハンド</th></tr></thead>
    <tbody>${row('全体', statRates(stats), 'st-all')}${rows.map(({ pos, r }) => row(pos, r)).join('')}</tbody>
  </table>`;
}

/**
 * 分割マーカー（v55〜。ユーザー指定）：計測卓の席の上に出す印
 *  - R：RFI で、同じレート・同じポジションにサイズが2種類以上（リンプも1つのサイズ。iso は除く。店舗は見ない）
 *  - I / O / B：3bet で、同じレート・同じ位置関係（IP・OOP・bvb）に倍率が2種類以上（スクイーズ＝cc が1以上は除く。v57〜 ユーザー指定）
 * 倍率は小数1桁で比べる（簡易表示と同じ）。戻り値は ['R', 'I', 'O', 'B'] のうち当てはまるもの（この順）
 * rate を渡すと、そのレートの記録だけで判定する（計測卓は今の卓のレート。ユーザー指定）
 */
export function splitMarks(p, rate = null) {
  const out = [];
  for (const d of splitDetail(p, rate)) if (!out.includes(d.mark)) out.push(d.mark);
  return out;
}

/**
 * 分割の中身（v57〜。ユーザー指定：席のメニューで分割の例を見る）：splitMarks と同じ判定で、分かれているものだけ
 *  - R：どれか1つのポジションで分かれていれば、そのレートの RFI 全部をポジションで分けずにサイズごとに（簡易表示と同じ groupRFI。L・SB は s。iso は除く）
 *  - I / O / B：その位置関係の 3bet を倍率ごとに
 * 戻り値 [{ mark:'R'|'I'|'O'|'B', label:'RFI' | '3bet IP'（レートを渡さないときはレートも付ける）,
 *          groups:[{ size:'2.5'|'L', mark:'s'|'', hands:[['As','Kd'], …] }] }]（R、続けて I・O・B。groups は小さい順で L が先頭）
 */
export function splitDetail(p, rate = null) {
  if (!p) return [];
  const rk = (r) => `${Number(r?.sb) || 0}-${Number(r?.bb) || 0}-${Number(r?.ante) || 0}`;
  const only = rate ? rk(rate) : null;
  const atRate = (list) => (only ? (list || []).filter((e) => rk(e.rate) === only) : (list || []));
  const r1 = (x) => (Number.isFinite(x) && x > 0 ? fmtRatio(x) : null);
  // key ごとに size でまとめ、size が2種類以上の key だけ返す
  const split = (list, key, size) => {
    const m = new Map();
    for (const e of list) {
      const k = key(e), v = size(e);
      if (k == null || v == null) continue;
      if (!m.has(k)) m.set(k, { e, g: new Map() });
      const g = m.get(k).g;
      if (!g.has(v)) g.set(v, { size: v, mark: '', hands: [] });
      if (e.cards?.length) g.get(v).hands.push(e.cards);
    }
    const num = (x) => (x.size === 'L' ? -1 : Number(x.size));
    return [...m.values()].filter((x) => x.g.size > 1).map((x) => ({ e: x.e, groups: [...x.g.values()].sort((a, b) => num(a) - num(b)) }));
  };
  const rl = (e) => (only ? '' : ` ${rateLabel(e.rate || {})}`);
  const out = [];
  const rfiSize = (e) => (e.limp ? 'L' : r1(Number(e.amount) / Number(e.rate?.bb)));
  const rfis = atRate(p.rfi).filter((e) => !e.iso && rfiSize(e) != null);
  const done = new Set();
  split(rfis, (e) => (e.position ? `${rk(e.rate)}|${e.position}` : null), rfiSize).forEach((x) => {
    const k = rk(x.e.rate);
    if (done.has(k)) return;
    done.add(k);
    const groups = groupRFI(rfis.filter((e) => rk(e.rate) === k)).map((g) => ({ size: g.label, mark: g.mark || '', hands: g.hands }));
    out.push({ mark: 'R', label: `RFI${rl(x.e)}`, groups });
  });
  for (const [side, ch] of [['IP', 'I'], ['OOP', 'O'], ['bvb', 'B']]) {
    split(atRate(p.threebet).filter((e) => !(Number(e.cc) > 0) && tbSide(e) === side), (e) => rk(e.rate), (e) => r1(Number(e.amount) / Number(e.openAmount)))
      .forEach((x) => out.push({ mark: ch, label: `3bet ${side}${rl(x.e)}`, groups: x.groups }));
  }
  return out;
}

/**
 * 卓の数字の一覧（v56〜。ユーザー指定）：卓のデータ表示のシートとコピーで共通
 * head：日付 時刻 店舗 レート。rows：1人1件 { seat, name, away, stats:'28/20/9/50' | null, hands, vals:['28','20','9','50'] }
 * 自分・所属に REG がある人は入れない。一時離席の人もほかの人と同じ形で入れる（v57〜）。ポジションは入れない（ユーザー指定）
 */
export function tableStatRows(t, now = new Date()) {
  const sh = tableShop(t), r = tableRate(t);
  // プライベート卓はレートを出さない（v1.65.2〜。卓でもレートを出さないため。AI 判断）
  const head = [`${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, sh?.aff.name, r && !isPrivTable(t) ? rateLabel(r) : null].filter(Boolean).join(' ');
  const f = (x) => (x == null ? '-' : String(x));
  // プライベート卓は、自分・REG の人も入れて全員、数字は今日のプライベート卓で数えた分（state.privDays の今日。v1.66.2〜。ユーザー指定）
  const priv = isPrivTable(t);
  const today = priv ? (state.privDays || []).find((x) => x.day === businessDay()) : null;
  const privStats = (k) => (today?.rows[k] ? { x: today.rows[k] } : {});
  const rows = [];
  t.seats.forEach((s, i) => {
    if (!s || (s.kind === 'me' && !priv)) return;
    let name, stats;
    if (s.kind === 'me') {
      name = myName(); stats = privStats('me');
    } else if (s.kind === 'player') {
      const p = findPlayer(s.id);
      if (!p || (!priv && regPlayer(p))) return;
      name = p.name; stats = priv ? privStats(`p:${p.id}`) : p.stats;
    } else {
      const a = t.anons?.[s.aid];
      name = a?.name || '名前なし'; stats = priv ? privStats(`a:${s.aid}`) : a?.stats;
    }
    const st = statRates(stats || {});
    rows.push({ seat: i, name, me: s.kind === 'me', away: !!s.away, stats: st.hands ? `${f(st.vpip)}/${f(st.pfr)}/${f(st.tb)}/${f(st.ft3)}` : null, hands: st.hands,
      vals: [st.vpip, st.pfr, st.tb, st.ft3].map(f) }); // vals：一覧の表の列（v56〜）
  });
  return { head, rows, priv };
}
/**
 * 卓の数字をチャット（Discord など）に貼る文字（v56〜。ユーザーが B 案を選択）
 * 1行目：日付 時刻 店舗 レート。2行目から1人1行「1番 たけし：28/20/9/50（64h）」（VPIP/PFR/3bet/Ft3（ハンド数）。数えていなければ「-」）
 * 戻り値 { text, n }（n＝入れた人数）
 */
export function tableCopyText(t, now = new Date()) {
  const { head, rows } = tableStatRows(t, now);
  const lines = rows.map((x) => `${x.seat + 1}番 ${x.name}：${x.stats ? `${x.stats}（${x.hands}h）` : '-'}`);
  return { text: [head, ...lines].join('\n'), n: lines.length };
}

/**
 * プライベート卓の日付ごとの数字（システムの「プライベート卓」タブ。v1.64.0〜）
 * 1日分の行：[{ name, me, hands, vpip, pfr, tb, ft3, h, v, p, to, t, fo, ff }]。ハンド数の多い順（同じなら名前順。AI 判断）
 * 名前はプレイヤーなら今の名前（消えていれば数えたときの名前）、自分は今の自分の名前
 */
export function privDayRows(day) {
  const d = (state.privDays || []).find((x) => x.day === day);
  if (!d) return [];
  const rows = Object.values(d.rows).map((r) => {
    const name = r.who.kind === 'player' ? findPlayer(r.who.id)?.name || r.name : r.who.kind === 'me' ? myName() : r.name;
    return { name, me: r.who.kind === 'me', ...statRates({ x: r }) };
  });
  return rows.sort((a, b) => b.hands - a.hands || a.name.localeCompare(b.name, 'ja'));
}
/** 日付の表示「12/21（月）」 */
export function privDayLabel(day) {
  const [y, m, dd] = day.split('-').map(Number);
  const w = '日月火水木金土'[new Date(y, m - 1, dd).getDay()];
  return `${m}/${dd}（${w}）`;
}
/**
 * 書き出し（Excel 用）：見出しの行＋1人1行。sep は '\t'（コピー）か ','（CSV）
 * 列：日付・名前・ハンド・VPIP・PFR・3bet・Ft3（%）・VPIP 回数・PFR 回数・3bet 回数・3bet 機会・Ft3（fold）回数・Ft3 機会（AI 判断）
 */
export function privExportText(days, sep = '\t') {
  const cell = (v) => {
    const x = v == null ? '' : String(v);
    return sep === ',' && /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x.replace(/[\t\n]/g, ' ');
  };
  const head = ['日付', '名前', 'ハンド', 'VPIP', 'PFR', '3bet', 'Ft3', 'VPIP回数', 'PFR回数', '3bet回数', '3bet機会', 'Ft3回数', 'Ft3機会'];
  const lines = [head.map(cell).join(sep)];
  for (const day of days) {
    for (const r of privDayRows(day)) {
      lines.push([day, r.name, r.hands, r.vpip, r.pfr, r.tb, r.ft3, r.v, r.p, r.t, r.to, r.ff, r.fo].map(cell).join(sep));
    }
  }
  return lines.join(sep === ',' ? '\r\n' : '\n');
}
/**
 * スプレッドシート用のコピー（v1.66.3〜。ユーザー指定）：その日の全員を1人1行、タブ区切り。見出しの行なし（すでにある表の下に貼るため。AI 判断）
 * 列：日付・名前・ハンド数・コール回数（VPIP − PFR）・レイズ回数（PFR）・3bet 機会・3bet 回数・被3bet 回数（Ft3 の分母）・3bet への fold（Ft3 の分子）
 */
export function privSheetText(day) {
  const cell = (v) => String(v ?? '').replace(/[\t\r\n]/g, ' ');
  const date = day.replace(/-/g, '/'); // 日付は「2026/12/23」の形（ユーザー指定）
  return privDayRows(day).map((r) => [date, r.name, r.h, Math.max(0, r.v - r.p), r.p, r.to, r.t, r.fo, r.ff].map(cell).join('\t')).join('\n');
}

/** 自分の名前（初期値は「自分」） */
export const myName = () => (state.me.name || '').trim() || '自分';
/** メニューなどに出す自分の名前：「ノガ（自分）」、名前が「自分」のままなら「自分」 */
export const myLabel = () => (myName() === '自分' ? '自分' : `${myName()}（自分）`);

/** 席の表示名（自分は自分の名前、名前なしは「？」） */
export function seatName(s) {
  if (!s) return '';
  if (s.kind === 'me') return myName();
  if (s.kind === 'anon') return state.table?.anons?.[s.aid]?.name || '？';
  return findPlayer(s.id)?.name || '';
}
