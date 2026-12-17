// 計測卓：席・ボタン・プリフロップの最初のアクションから VPIP / PFR / 3bet を数える
// 画面は views/table.js。ここは計算と卓の操作、計測の表示用の文字・表（commit は呼ぶ側で行う）
import { state, businessDay, findPlayer, cleanAppNames } from './store.js';
import { esc } from './format.js';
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
   anons:    { aid: { stats, hh?, name?, tmp? } }（名前なしの人の計測と HH。営業日が変わると消える。登録・付け替えでプレイヤーに移す）
             name：スクショから読んだ名前（未登録の人。表示は「名前なし（name）」。v44〜）
             tmp：スクショから読んで「仮」で座らせた人（確定するまで。v44〜）
                  { text（読んだ名前）, unread（読めなかった）, cands:[候補], similar:[似ている名前の候補] }
                  候補 = { who:{ kind:'player', id } | { kind:'me' }, why:'name'|'app'|'similar'|'seat', by? }
   undo:     [{ button, oneBig, straddle, acts, rows:[{ seat, who, pos, act, d }] }]（新しいものが最後。5回まで）
             rows はプリフロップのアクション順。HH の入力（1つ前のハンド）にも使う（seat・act・straddle は v43〜）
   hands:    今日数えたハンド数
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
  if (a === 'c' && !raised) return 'x';
  return a;
}

/** タップでアクションを切り替える：fold → call → raise → fold（最後に動く強制ベットの席は check → call → raise → check） */
export function cycleAct(t, i) {
  const L = layout(t);
  if (!L.labels[i]) return;
  const seq = i === L.big ? ['x', 'c', 'r'] : ['f', 'c', 'r'];
  const cur = rawAct(t, i, L);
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
const ZERO = () => ({ h: 0, v: 0, p: 0, to: 0, t: 0 });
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
    rows.push({ seat: i, who: whoOf(t.seats[i]), pos: L.labels[i], act: a, d });
  });
  return { ok: true, rows, walk };
}

const nextActive = (t, from) => {
  for (let k = 1; k <= t.size; k++) { const i = (from + k) % t.size; if (isActive(t, i)) return i; }
  return from;
};

function touch(who, now) {
  if (who?.kind === 'player') { const p = findPlayer(who.id); if (p) p.updatedAt = now; }
}

/** 「次へ」：計測を保存して、ボタンを次の参加者へ動かす。保存できないときは理由を返す */
export function nextHand(t) {
  const L = layout(t);
  if (t.button == null) return { error: 'ボタンの位置を決めてください（席を長押し →「ここをボタンにする」）' };
  if (!L.ok) return { error: '参加している人が2人以上必要です' };
  const res = computeHand(t, L);
  const now = Date.now();
  const rows = [];
  for (const r of res.rows) {
    const st = statsOf(t, r.who);
    if (!st) continue;
    addStats(st, r.pos, r.d, 1);
    touch(r.who, now);
    rows.push({ seat: r.seat, who: r.who, pos: r.pos, act: r.act, d: r.d });
  }
  t.undo.push({ button: t.button, oneBig: t.oneBig, straddle: !!t.straddle, acts: { ...t.acts }, rows });
  while (t.undo.length > UNDO_MAX) t.undo.shift();
  t.hands += 1;
  t.button = nextActive(t, t.button);
  t.acts = {};
  t.oneBig = false;
  return { ok: true, walk: res.walk };
}

/** 「戻る」：直前の「次へ」を取り消す（計測を引き、ボタン・ワンビッグ・入力したアクションを戻す） */
export function undoHand(t) {
  const u = t.undo.pop();
  if (!u) return false;
  for (const r of u.rows) { const st = statsOf(t, r.who); if (st) addStats(st, r.pos, r.d, -1); }
  t.button = u.button; t.oneBig = u.oneBig; t.acts = { ...u.acts };
  t.hands = Math.max(0, t.hands - 1);
  return true;
}

// ---------- 席の操作 ----------
const sameWho = (s, who) => s && who && s.kind === who.kind && (who.kind === 'me' || (who.kind === 'player' ? s.id === who.id : s.aid === who.aid));

/** 席に座らせる（すでに別の席にいれば移動）。プレイヤーは同卓（★）も ON にする */
export function sit(t, i, who) {
  t.seats = t.seats.map((s) => (sameWho(s, who) ? null : s));
  if (who.kind === 'anon' && !t.anons[who.aid]) t.anons[who.aid] = { stats: {} };
  t.seats[i] = { ...who };
  delete t.acts[i];
  if (who.kind === 'player') {
    const p = findPlayer(who.id);
    const day = businessDay();
    if (p && p.seatedDay !== day) {
      p.seatedDay = day;
      if (!state.history.some((h) => h.day === day && h.playerId === p.id)) state.history.push({ day, playerId: p.id, at: Date.now() });
    }
  }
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
  t.acts = {};
  if (t.button != null && t.button >= t.size) t.button = null;
}

/** 名前なしの人の計測を自分に移す（自分の席にする。HH は自分には保存しないので捨てる） */
export function anonToMe(t, aid) {
  const a = t.anons[aid];
  if (!a) return false;
  for (const [pos, d] of Object.entries(a.stats)) addStats(state.me.stats, pos, d, 1);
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
export function leave(t, i) { t.seats[i] = null; delete t.acts[i]; }

/** 一時離席・再着席 */
export function setAway(t, i, away) {
  if (!t.seats[i]) return;
  if (away) t.seats[i].away = true; else delete t.seats[i].away;
  delete t.acts[i];
}

/** ボタンを動かす（空席・一時離席の席ならデッドボタン） */
export function setButton(t, i) { t.button = i; t.acts = {}; }

/**
 * 名前なしの人の計測をプレイヤーに移す（新しく登録・登録済みのプレイヤーに付け替え）。
 * 席もそのプレイヤーにして、「戻る」の記録の保存先も付け替える
 */
export function anonToPlayer(t, aid, playerId) {
  const p = findPlayer(playerId);
  const a = t.anons[aid];
  if (!p || !a) return false;
  p.stats ||= {};
  for (const [pos, d] of Object.entries(a.stats)) addStats(p.stats, pos, d, 1);
  // 計測卓から入れた HH も移す（まったく同じ HH があれば足さない）
  for (const h of a.hh || []) if (!hasSame(p, 'hh', h)) p.hh.push(h);
  for (const u of t.undo) for (const r of u.rows) if (r.who?.kind === 'anon' && r.who.aid === aid) r.who = { kind: 'player', id: playerId };
  const i = t.seats.findIndex((s) => s?.kind === 'anon' && s.aid === aid);
  const away = i >= 0 && t.seats[i].away;
  t.seats = t.seats.map((s) => (s?.kind === 'player' && s.id === playerId ? null : s));
  if (i >= 0) { sit(t, i, { kind: 'player', id: playerId }); if (away) t.seats[i].away = true; }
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
  t.acts = {}; t.undo = [];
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
  return { hands: s.h, vpip: pct(s.v, s.h), pfr: pct(s.p, s.h), tb: pct(s.t, s.to), ...s };
}
/** 「28 / 21 / 9」の形（分母が 0 の項目は -） */
export function statText(r) {
  const f = (x) => (x == null ? '-' : String(x));
  return `${f(r.vpip)} / ${f(r.pfr)} / ${f(r.tb)}`;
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

/** 「28 / 21 / 9（64ハンド）」の形 */
export const statLineText = (r) => `${statText(r)}（${r.hands}ハンド）`;
/** 計測があるか（1ハンド以上） */
export const hasStats = (stats) => sumStats(stats).h > 0;

/** 計測の表：全体と、数えたことのあるポジションの VPIP / PFR / 3bet / ハンド（詳細・システムの自分） */
export function statsTableHTML(stats) {
  const f = (x) => (x == null ? '-' : x);
  const row = (label, r, cls = '') => `<tr class="${cls}"><th>${esc(label)}</th><td>${f(r.vpip)}</td><td>${f(r.pfr)}</td><td>${f(r.tb)}</td><td>${r.hands}</td></tr>`;
  const rows = STAT_POS.map((pos) => ({ pos, r: statRates(stats, pos) })).filter(({ r }) => r.hands > 0);
  return `<table class="st-tbl">
    <thead><tr><th></th><th>VPIP</th><th>PFR</th><th>3bet</th><th>ハンド</th></tr></thead>
    <tbody>${row('全体', statRates(stats), 'st-all')}${rows.map(({ pos, r }) => row(pos, r)).join('')}</tbody>
  </table>`;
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
