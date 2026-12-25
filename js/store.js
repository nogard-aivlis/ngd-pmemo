// データの保持・保存・日付処理
// 保存先: 端末内の IndexedDB（外部送信なし）
import { DB_NAME, PROD_DB_NAME, IS_BETA } from './channel.js';

export const HISTORY_DAYS = 90;
export const POSITIONS = ['EP', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
// フロップ以降のアクション順（先に動く＝OOP 側）。3bet の IP / OOP を席から決めるのに使う
const POST_ORDER = ['SB', 'BB', 'EP', 'MP', 'LJ', 'HJ', 'CO', 'BTN'];
/**
 * 相手（先にアクションした人）と自分の席の組み合わせとして、ありうるか（cc・3cc・3bet の入力で使う）
 * 相手は自分より前の席だけ。EP は複数の席を指すので EP 同士はあり。BB は誰よりも後なので相手にはならない
 */
export function seatOk(hero, vil) {
  if (vil === 'BB') return false;
  if (!hero || !vil) return true;
  if (hero === 'EP' && vil === 'EP') return true;
  return POSITIONS.indexOf(vil) < POSITIONS.indexOf(hero);
}
/**
 * 3bet の記録の IP / OOP / bvb（表示用）。席から決める
 * BB が SB に 3bet → bvb。それ以外はフロップ以降のアクション順で、後なら IP・先なら OOP（EP 同士は 3bet した側が後なので IP）
 * 相手の席がないとき：SB → OOP、BB → 'BB'（OOP か bvb か決まらない）、それ以外 → IP
 * 席がない古い記録（v39 までの IP / OOP）は side をそのまま出す
 */
export function tbSide(e) {
  const h = e.position, v = e.villainPos;
  if (!POST_ORDER.includes(h)) return e.side || null;
  if (h === 'BB' && v === 'SB') return 'bvb';
  if (POST_ORDER.includes(v)) return h === v || POST_ORDER.indexOf(h) > POST_ORDER.indexOf(v) ? 'IP' : 'OOP';
  return h === 'SB' ? 'OOP' : h === 'BB' ? 'BB' : 'IP';
}
export const SITUATIONS = ['SRP', '3BP', '4BP+', 'iso', 'L'];
export const PF_ACTIONS = ['o', 'c'];
// HH 入力ボタンの表記（保存する値・HH の表示は L / o / c のまま）
export const SIT_LABEL = { L: 'Limp' };
export const PF_LABEL = { o: 'オリジナル', c: 'コーラー' };

/*
 データ構造
 state = {
   version,
   players: [{
     id, name,
     appNames: ['...'],        // アプリ上の名前（waitinglist などでの名前。複数可）。スクショの読み取りで名前と一緒に照合する（v44〜）
     affiliationIds: [id...]   // 1個以上
     tagIds: [id...],
     traits: ['', '', ''],     // 特徴3行
     appearance, memo,
     appearanceAt: number | null,      // 外見を最後に書き換えた日時（v47〜。改行・空白だけの変更では変えない。古いデータは null）
     seatedDay: 'YYYY-MM-DD' | null,   // 同卓ONにした営業日。今日の営業日と一致すればON
     rfi:      [{ id, position, amount, cards:[], rate:{sb,bb,ante}, at }],
               // iso: true（v53〜）：リンプの後の raise（計測卓の自動の記録だけ）。vsLimp：リンプした人の席。古いデータにはない（iso でない）
               // position は BB もある（iso のときだけ）。レンジ表は RFI ではなく iso の表に載せる
     coldcall: [{ id, position, villainPos, amount, three, cards:[], rate:{sb,bb,ante}, at }],  // cc：amount は相手のオープン額。three=true なら3cc（amount は相手の3bet額）
     threebet: [{ id, position, villainPos, openAmount, amount, cc, cards:[], rate:{sb,bb,ante}, at, side? }],
               // position：3bet した自分の席、villainPos：オープンした相手の席（どちらも任意）。cc: コール人数(0-9。1以上は sqz)
               // side：v39 までの IP / OOP の記録で席が分からないものだけ持つ（表示用。席を選んで保存すると消える）
     tbView: 'ratio' | 'amount',   // 一覧の3bet表示（倍率／額）。未設定は倍率。v58〜 詳細の 3bet のまとめ方も同じ
     dtShow: { rfi?, iso?, cc?, cc3?, tb?: true },   // v58〜 詳細の枠ごとに付随情報（vHJ・3bet への対応）を出す。ない＝出さない（ユーザー指定）
     hh:       [{ id, situation, multiway, straddle, heroPos, pfAction, villainPos:[...], board:[], cards:[], action, note, at }],
               // straddle：ストラドルがあったハンド（表示は「s」。v43〜）。villainPos は同じポジションを人数分持つ（EP 同士など。v43〜）
     stats: { ポジション: { h, v, p, to, t } },   // 計測卓で数えた回数（v42〜）。ポジションは EP〜BB と STR（ストラドル）
               // h：数えたハンド数（BB・ストラドルのウォークは数えない）、v：VPIP、p：PFR、to：3bet の機会、t：3bet
     createdAt, updatedAt
   }],
   affiliations: [{ id, name }],   // 配列順 = 表示順。「REG」「プライベート」はいつもある（削除・名前の変更不可。v51〜 ensureReg・v1.64.0〜 ensurePriv）
   tags:         [{ id, name }],   // 配列順 = 表示順
   rates:        [{ id, sb, bb, ante }],
   defaultRateId,
   rakeSets:     [{ id, affId, rate:{sb,bb,ante}, rake }],   // 店舗（所属。REG 以外）・レート・レーキの組（v52〜。計測卓で選ぶ）
               // rate は値をコピーして持つ（レートを消しても組は残る）
               // rake = null（未入力） | { kind:'pct', pct, cap:{ v, unit } | null, round:{ dir:'up'|'down', v, unit } | null }
               //      | { kind:'time', v, unit, per:'h'|'0.5h' }。unit は 'bb' | 'pt'（点数）
   history:      [{ day:'YYYY-MM-DD', playerId, at }],  // 同じ日・同じ人は1件
   me:    { name, stats, appNames },   // 自分（計測卓で自分も数える。stats はプレイヤーと同じ形。appNames はプレイヤーと同じ）
   table: 計測卓の状態（js/track.js の newTable() を参照。営業日が変わったら作り直す） | null
   settings: { dayStartHour, tagFilter:[tagId...], lastBackupAt, backupNotify,
               rangeView:'flat'|'step'|'tilt'（統合レンジ表の表示：平面・段差・斜め）,
               markSize:10〜14（計測卓の分割マーカーの丸の大きさ px。v55〜）,
               listScale:80〜140（一覧の名前・VPIP の行・RFI などの欄の表示の大きさ %。10% 刻み。v60〜）,
               handsMax:4〜16（2刻み）| 0（一覧のハンドの行に出す数。新しいものから。0＝全部。v62〜）,
               fadeMonths:0〜6（一覧で、これより前の記録の額・ハンドを薄くする（月）。0＝今日の営業日より前。v62〜）,
               tkColor:{ felt, seat, dealer }（計測卓の色。値は TK_COLORS の id。v1.64.3〜）,
               flick:true|false（左右のフリックで計測卓と一覧を切り替える。初めはオフ。v1.67.0〜） }
   lastBackupAt：最後に「共有して保存」した時刻（ダウンロードは数えない）
 }
 カードは "As" "Td" "8h" "3c" の形式（ランク + スート s/h/d/c）
 レートは入力時の値をコピーして持つので、後でレートを削除しても数値は崩れない
*/

// 所属の「REG」（初めからある所属。削除・名前の変更はできない。ユーザー指定。v51〜）
export const REG_NAME = 'REG';
const REG_ID = 'a_reg';
/** REG と同じ名前か（照合の形で比べる。reg・ＲＥＧ なども REG とみなす） */
export const isRegName = (name) => normName(name) === 'reg';
/** 所属の一覧に REG がなければ最後に足す（すでにあればそれを使う） */
function ensureReg(s) {
  if (!Array.isArray(s.affiliations)) s.affiliations = [];
  if (s.affiliations.some((a) => isRegName(a?.name))) return;
  const id = s.affiliations.some((a) => a?.id === REG_ID) ? uid('a') : REG_ID;
  s.affiliations.push({ id, name: REG_NAME });
}
/** その所属が REG か */
export const isRegAff = (a) => !!a && isRegName(a.name);

// 所属（店舗）の「プライベート」（初めからある店舗。削除・名前の変更はできない。ユーザー指定。v1.64.0〜）
// 計測卓の店舗がプライベートなら、額を聞かない・記録を作らない・日付ごとの数字（privDays）に残す（track.js）
// 店舗としてだけ使い、プレイヤーの所属には付けない（選べない・自動で足さない・一覧のタブに出さない。ユーザー指定）
export const PRIV_NAME = 'プライベート';
const PRIV_ID = 'a_priv';
export const isPrivName = (name) => normName(name) === normName(PRIV_NAME);
export const isPrivAff = (a) => !!a && isPrivName(a.name);
/** プレイヤーに付けられる所属（プライベート以外） */
export const memberAffs = () => state.affiliations.filter((a) => !isPrivAff(a));
/** 削除・名前の変更ができない所属（REG・プライベート） */
export const isFixedAff = (a) => isRegAff(a) || isPrivAff(a);
/** 所属の一覧にプライベートがなければ最後に足す（すでにあればそれを使う） */
function ensurePriv(s) {
  let a = s.affiliations.find((x) => isPrivName(x?.name));
  if (!a) {
    a = { id: s.affiliations.some((x) => x?.id === PRIV_ID) ? uid('a') : PRIV_ID, name: PRIV_NAME };
    s.affiliations.push(a);
  }
  // プレイヤーの所属からは外す（ほかの所属がない人は、所属が0個にならないよう残す。AI 判断）
  for (const p of s.players || []) {
    const ids = p.affiliationIds || [];
    if (ids.includes(a.id) && ids.length > 1) p.affiliationIds = ids.filter((id) => id !== a.id);
  }
}

/*
 プライベート卓の日付ごとの数字（v1.64.0〜。ユーザー指定）
 state.privDays = [{ day:'YYYY-MM-DD'（営業日）, rows: { key: { who, name, h, v, p, to, t, fo, ff } } }]（新しい日付が先。PRIV_DAYS_MAX 個まで）
   key：'p:プレイヤーid' | 'me' | 'a:名前なしの aid'。who：{ kind, id? , aid? }。name：数えたときの名前（プレイヤーが消えたとき・名前なしの表示用）
 ポジションは分けない（合計だけ）。自分・REG の人・名前なしも入れる
*/
export const PRIV_DAYS_MAX = 10;
const PRIV_KEYS = ['h', 'v', 'p', 'to', 't', 'fo', 'ff'];
function cleanPrivDays(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const d of list) {
    if (!d || typeof d.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.day) || out.some((x) => x.day === d.day)) continue;
    const rows = {};
    for (const [k, r] of Object.entries(d.rows || {})) {
      if (!r || typeof r !== 'object' || !r.who?.kind) continue;
      const o = { who: r.who, name: typeof r.name === 'string' ? r.name : '' };
      for (const f of PRIV_KEYS) o[f] = Math.max(0, Number(r[f]) || 0);
      if (o.h > 0) rows[k] = o;
    }
    if (Object.keys(rows).length) out.push({ day: d.day, rows });
  }
  out.sort((a, b) => (a.day < b.day ? 1 : -1));
  return out.slice(0, PRIV_DAYS_MAX);
}

/**
 * 計測卓の色（v1.64.3〜。ユーザー指定）：テーブル・プレイヤー（席）・ディーラー。システムの計測卓タブで選ぶ。
 * 値は [id, 名前]。色そのものは CSS（html の data-tk-felt・data-tk-seat・data-tk-dealer）で決める。
 * 初期はテーブル＝緑・プレイヤー＝濃い灰（今まで通り）・ディーラー＝黒×金（ユーザー指定）
 */
export const TK_COLORS = {
  felt: [['green', '緑'], ['blue', '青'], ['wine', 'ワインレッド'], ['purple', '紫'], ['charcoal', 'チャコール']],
  seat: [['gray', '濃い灰'], ['navy', '紺'], ['light', '明るい灰'], ['black', '黒'], ['brown', '茶'], ['white', '白']],
  dealer: [['brown', '茶'], ['black', '黒×金'], ['navy', '紺×銀'], ['red', '赤×金'], ['white', '白×黒']],
};
export const TK_COLOR_DEF = { felt: 'green', seat: 'gray', dealer: 'black' };
const okTkColor = (k, v) => TK_COLORS[k].some(([id]) => id === v);
export const tkColor = (k) => { const v = state.settings?.tkColor?.[k]; return okTkColor(k, v) ? v : TK_COLOR_DEF[k]; };
/** 今の色を画面に反映する（html の data-tk-felt など） */
export function applyTkColors() {
  const r = document.documentElement;
  r.dataset.tkFelt = tkColor('felt');
  r.dataset.tkSeat = tkColor('seat');
  r.dataset.tkDealer = tkColor('dealer');
}

export function defaultState() {
  return {
    version: 1,
    players: [],
    affiliations: [{ id: REG_ID, name: REG_NAME }, { id: PRIV_ID, name: PRIV_NAME }],
    tags: [],
    rates: [{ id: 'r_default', sb: 100, bb: 200, ante: 0 }],
    defaultRateId: 'r_default',
    rakeSets: [],
    history: [],
    me: { name: '自分', stats: {}, appNames: [] },
    table: null,
    privDays: [],
    settings: { dayStartHour: 5, tagFilter: [], lastBackupAt: null, backupNotify: false, rangeView: 'flat', markSize: 12, listScale: 100, handsMax: 8, fadeMonths: 1, tkColor: { ...TK_COLOR_DEF }, flick: false },
  };
}

export let state = defaultState();
let persistEnabled = true;
const listeners = new Set();

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => fn()); }

// ---------- 保存 ----------
// DB の名前は channel.js（本番 poker-memo ／ テスト用 poker-memo-beta。v64〜）
const OS = 'kv';
const KEY = 'state';

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(OS);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function readDB() {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(OS).objectStore(OS).get(KEY);
    t.onsuccess = () => res(t.result);
    t.onerror = () => rej(t.error);
  });
}

/**
 * 本番のデータを読むだけ（テスト用アプリの「本番のデータをコピー」。v64〜）
 * 本番の DB がなければ null。ない DB を作ってしまわないよう（作ると本番のアプリが壊れる）、
 * databases() で確かめ、それでも作られそうなら中止する。書き込みはしない
 */
export async function readProdState() {
  if (!IS_BETA) return null;
  try {
    if (indexedDB.databases) {
      const list = await indexedDB.databases();
      if (!list.some((d) => d.name === PROD_DB_NAME)) return null;
    }
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open(PROD_DB_NAME);
      r.onupgradeneeded = () => r.transaction.abort(); // 本番の DB がないときは作らない
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    try {
      if (!db.objectStoreNames.contains(OS)) return null;
      return await new Promise((res, rej) => {
        const t = db.transaction(OS, 'readonly').objectStore(OS).get(KEY);
        t.onsuccess = () => res(t.result || null);
        t.onerror = () => rej(t.error);
      });
    } finally { db.close(); }
  } catch (e) {
    console.warn('readProdState', e);
    return null;
  }
}

async function writeDB(value, key = KEY) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(OS, 'readwrite');
    if (value === undefined) tx.objectStore(OS).delete(key);
    else tx.objectStore(OS).put(value, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

// ---------- 置き換える前のデータ（「元に戻す」。v1.64.0〜） ----------
// 「バックアップから復元」「本番のデータをコピー」（テスト用）で置き換える直前のデータを1つだけ残す。
// 同じ DB の別のキー 'prev' に { at, kind:'restore'|'copy', state }。PREV_DAYS 日を過ぎたら消す（AI 判断）。
// 戻したら消す（戻した後にもう一度戻す＝やり直しはない。置き換えたデータはファイル・本番から取り直せるため。AI 判断）
const PREV_KEY = 'prev';
export const PREV_DAYS = 7;
export let prevInfo = null; // { at, kind, players }（中身は持たない）

async function readPrev() {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(OS).objectStore(OS).get(PREV_KEY);
    t.onsuccess = () => res(t.result || null);
    t.onerror = () => rej(t.error);
  });
}
const prevExpired = (v) => !v?.state || !(Date.now() - v.at < PREV_DAYS * 864e5);

/** 今のデータを残してから s に置き換える（kind：'restore' | 'copy'） */
export async function replaceKeeping(s, kind) {
  if (persistEnabled) {
    try {
      const at = Date.now();
      await writeDB({ at, kind, state: JSON.parse(JSON.stringify(state)) }, PREV_KEY);
      prevInfo = { at, kind, players: state.players.length };
    } catch (e) {
      console.error('prev save failed', e);
      prevInfo = null;
    }
  }
  replaceState(s, { persist: true });
}

/** 置き換える前のデータに戻す。戻せたら true */
export async function undoReplace() {
  let v = null;
  try { v = await readPrev(); } catch (e) { console.error('prev read failed', e); }
  if (prevExpired(v)) { prevInfo = null; return false; }
  replaceState(v.state, { persist: true });
  await flush();
  prevInfo = null;
  await writeDB(undefined, PREV_KEY).catch((e) => console.error('prev delete failed', e));
  return true;
}

/**
 * 名前の照合用の形（スクショの読み取りで使う）。見た目の違いだけの差をなくす
 * 全角・半角（NFKC）、大文字・小文字、空白、小さいかな（っ→つ など）をそろえる
 */
const SMALL_KANA = { ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お', っ: 'つ', ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ',
  ァ: 'ア', ィ: 'イ', ゥ: 'ウ', ェ: 'エ', ォ: 'オ', ッ: 'ツ', ャ: 'ヤ', ュ: 'ユ', ョ: 'ヨ', ヮ: 'ワ', ヵ: 'カ', ヶ: 'ケ' };
export function normName(v) {
  return String(v ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]/g, (c) => SMALL_KANA[c]);
}
/** アプリ上の名前の一覧を整える（文字列だけ・前後の空白を除く・空と、照合の形で同じものを除く） */
export function cleanAppNames(list) {
  const out = [];
  const seen = new Set();
  for (const v of Array.isArray(list) ? list : []) {
    if (typeof v !== 'string') continue;
    const t = v.trim();
    const k = normName(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/** 計測卓の分割マーカー（R・I・O・B）の丸の大きさ（px）。システム画面で選ぶ（v55〜） */
export const MARK_SIZES = [10, 11, 12, 13, 14];
export const markSize = () => (MARK_SIZES.includes(state.settings?.markSize) ? state.settings.markSize : 12);

/** 一覧（簡易表示）の表示の大きさ（%）。名前・VPIP の行・RFI などの欄を同じ比率で拡大・縮小する。システム画面で選ぶ（v60〜） */
export const LIST_SCALES = [80, 90, 100, 110, 120, 130, 140];
export const listScale = () => (LIST_SCALES.includes(state.settings?.listScale) ? state.settings.listScale : 100);

/** 一覧のハンドの行に出す数（新しいものから。残りは「+N」）。0＝全部（−／＋の一番上）。初期 8。v62〜 */
export const HANDS_MAXES = [4, 6, 8, 10, 12, 14, 16, 0];
export const handsMax = () => (HANDS_MAXES.includes(state.settings?.handsMax) ? state.settings.handsMax : 8);

/** 一覧で古い記録を薄くする期間（月）。0＝今日の営業日より前の記録を薄くする（同卓している今日の分だけ普通の色）。初期 1。v62〜 */
export const FADE_MONTHS = [0, 1, 2, 3, 4, 5, 6];
export const fadeMonths = () => (FADE_MONTHS.includes(state.settings?.fadeMonths) ? state.settings.fadeMonths : 1);

/** この時刻より前（日時のない古い記録も）を薄くする（ミリ秒） */
export function fadeBefore(now = new Date()) {
  const n = fadeMonths();
  if (n === 0) {
    const [y, m, d] = businessDay(now).split('-').map(Number);
    return new Date(y, m - 1, d, state.settings.dayStartHour).getTime();
  }
  const d = new Date(now.getTime());
  d.setMonth(d.getMonth() - n);
  return d.getTime();
}

/** 詳細で付随情報（相手の席・3bet への対応）を出す枠（v58〜。初期は出さない）。{ rfi:true, cc:true … } の形で、知っている枠の true だけ残す */
export const DT_SHOW_KEYS = ['rfi', 'iso', 'cc', 'cc3', 'tb'];
export function cleanDtShow(h) {
  const out = {};
  if (h && typeof h === 'object') for (const k of DT_SHOW_KEYS) if (h[k] === true) out[k] = true;
  return out;
}

export function migrate(raw) {
  const d = defaultState();
  const s = { ...d, ...raw, settings: { ...d.settings, ...(raw?.settings || {}) } };
  // v38 で廃止した表示設定（同卓者のみ表示・並び替え）。古いデータ・バックアップに残っていても消す
  delete s.settings.seatedOnly;
  delete s.settings.sort;
  // v55：計測卓のマーカーの大きさ。ない・範囲外なら 12px
  s.settings.markSize = MARK_SIZES.includes(Number(s.settings.markSize)) ? Number(s.settings.markSize) : 12;
  // v60：一覧の表示の大きさ。ない・範囲外なら 100%
  s.settings.listScale = LIST_SCALES.includes(Number(s.settings.listScale)) ? Number(s.settings.listScale) : 100;
  // v62：一覧のハンドの数（初期 8。0＝全部）・古い記録を薄くする期間（初期 1ヶ月）
  s.settings.handsMax = HANDS_MAXES.includes(Number(s.settings.handsMax)) ? Number(s.settings.handsMax) : 8;
  s.settings.fadeMonths = FADE_MONTHS.includes(Number(s.settings.fadeMonths)) ? Number(s.settings.fadeMonths) : 1;
  // v1.67.0：左右のフリックで計測卓と一覧を切り替える。true のときだけオン（初めはオフ）
  s.settings.flick = s.settings.flick === true;
  // v1.64.3：計測卓の色。ない・知らない値は初期の色
  { const c = s.settings.tkColor && typeof s.settings.tkColor === 'object' ? s.settings.tkColor : {};
    s.settings.tkColor = Object.fromEntries(Object.keys(TK_COLORS).map((k) => [k, okTkColor(k, c[k]) ? c[k] : TK_COLOR_DEF[k]])); }
  s.players = (s.players || []).map((p) => ({
    affiliationIds: [], tagIds: [], traits: ['', '', ''], appearance: '', memo: '',
    seatedDay: null, rfi: [], coldcall: [], threebet: [], hh: [], ranges: {}, stats: {}, createdAt: null, updatedAt: null,
    appearanceAt: null, // v47：外見の更新日
    ...p,
    appNames: cleanAppNames(p?.appNames), // v44：アプリ上の名前
    dtShow: cleanDtShow(p?.dtShow), // v58：詳細の枠ごとの付随情報（vHJ など）を出す（初期は出さない）
  }));
  s.players.forEach((p) => p.threebet.forEach((e) => {
    if (e.cc == null) e.cc = 0;
    // v40：3bet のポジションを IP / OOP / bvb から席に変更。bvb は BB が SB に 3bet したときだけなので席に直せる
    if (e.position === 'bvb') { e.position = 'BB'; e.villainPos = 'SB'; }
    else if (e.position === 'IP' || e.position === 'OOP') { e.side = e.position; e.position = null; }
    if (e.villainPos === undefined) e.villainPos = null;
  }));
  // v40：レンジ表の cc・3cc・3bet・sqz を vsRFI に統合。古い表は削除する（ユーザー指定。互換性よりバグを出さないことを優先）
  s.players.forEach((p) => {
    for (const k of Object.keys(p.ranges || {})) if (/^(cc|3cc|3bet|sq):/.test(k)) delete p.ranges[k];
  });
  s.players.forEach((p) => p.hh.forEach((h) => {
    if (!Array.isArray(h.villainPos)) h.villainPos = h.villainPos ? [h.villainPos] : [];
    if (h.multiway == null) h.multiway = false;
    if (h.straddle == null) h.straddle = false;
  }));
  // v42：計測卓（自分のデータ・卓の状態）。卓の中身は使うときに track.js の ensureTable() で確かめる
  s.me = { name: '自分', stats: {}, ...(raw?.me || {}) };
  if (!s.me.stats || typeof s.me.stats !== 'object') s.me.stats = {};
  if (typeof s.me.name !== 'string' || !s.me.name.trim()) s.me.name = '自分'; // 名前の初期値は「自分」
  s.me.appNames = cleanAppNames(s.me.appNames);
  s.players.forEach((p) => { if (!p.stats || typeof p.stats !== 'object') p.stats = {}; });
  if (s.table && typeof s.table !== 'object') s.table = null;
  if (!s.rates?.length) { s.rates = d.rates; s.defaultRateId = d.defaultRateId; }
  if (!s.rates.some((r) => r.id === s.defaultRateId)) s.defaultRateId = s.rates[0].id;
  ensureReg(s); // v51：所属の REG（古いデータ・バックアップにもなければ足す）
  ensurePriv(s); // v1.64.0：店舗のプライベート（同じく、なければ足す）
  s.privDays = cleanPrivDays(s.privDays); // v1.64.0：プライベート卓の日付ごとの数字
  s.rakeSets = cleanRakeSets(s.rakeSets, s.affiliations); // v52：店舗・レート・レーキの組
  return s;
}

// 端末に保存したデータがあったか（v64〜。初めて使う端末ではバージョンアップのお知らせを出さない。whatsNew.js）
export let hadSaved = false;

export async function load() {
  try {
    const v = await readDB();
    if (v) { state = migrate(v); hadSaved = true; }
  } catch (e) { console.error('load failed', e); }
  try {
    const p = await readPrev();
    if (p && prevExpired(p)) await writeDB(undefined, PREV_KEY);
    else if (p) prevInfo = { at: p.at, kind: p.kind, players: p.state.players?.length || 0 };
  } catch (e) { console.error('prev load failed', e); }
  pruneHistory();
  try { navigator.storage?.persist?.(); } catch { /* noop */ }
}

/** デモ表示などで中身を差し替える（persist=false なら保存しない） */
export function replaceState(s, { persist = true } = {}) {
  state = migrate(s);
  persistEnabled = persist;
  if (!persist) prevInfo = null; // デモでは「元に戻す」を出さない
  pruneHistory();
  commit();
}

let saveTimer = null;
export function flush() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!persistEnabled) return Promise.resolve();
  return writeDB(JSON.parse(JSON.stringify(state))).catch((e) => console.error('save failed', e));
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) flush(); });

/** 改行・空白を除いて同じ文字か（外見の更新日を変えるかどうか。v47〜） */
export const sameText = (a, b) => String(a || '').replace(/\s+/g, '') === String(b || '').replace(/\s+/g, '');

/** 変更を確定：保存予約＋再描画 */
export function commit() { scheduleSave(); emit(); }

// ---------- ID ----------
export function uid(prefix = 'x') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- 日付（営業日：設定時刻で日付が切り替わる） ----------
export function ymd(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
export function businessDay(d = new Date()) {
  const h = state.settings.dayStartHour;
  return ymd(new Date(d.getTime() - h * 3600000));
}
function dayToDate(day) {
  const [y, m, dd] = day.split('-').map(Number);
  return new Date(y, m - 1, dd, 12);
}
export function pruneHistory() {
  const cutoff = dayToDate(businessDay());
  cutoff.setDate(cutoff.getDate() - (HISTORY_DAYS - 1));
  const c = ymd(cutoff);
  state.history = state.history.filter((h) => h.day >= c);
}

// 日付の切り替わりを監視して再描画（同卓の自動OFF）
let lastDay = null;
export function startDayWatcher() {
  lastDay = businessDay();
  const check = () => {
    const d = businessDay();
    if (d !== lastDay) { lastDay = d; pruneHistory(); commit(); }
  };
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

// ---------- プレイヤー操作 ----------
export const findPlayer = (id) => state.players.find((p) => p.id === id);
export const isSeated = (p) => p.seatedDay === businessDay();

export function toggleSeated(p) {
  if (isSeated(p)) {
    p.seatedDay = null; // 履歴は残す
  } else {
    const day = businessDay();
    p.seatedDay = day;
    if (!state.history.some((h) => h.day === day && h.playerId === p.id)) {
      state.history.push({ day, playerId: p.id, at: Date.now() });
    }
  }
  commit();
}

export function deletePlayer(id) {
  state.players = state.players.filter((p) => p.id !== id);
  state.history = state.history.filter((h) => h.playerId !== id);
  if (state.table?.seats) state.table.seats = state.table.seats.map((st) => (st?.kind === 'player' && st.id === id ? null : st));
  commit();
}

/** 入力中に選んだ（追加した）レートを、次からのデフォルトにする */
export function useRate(r) {
  if (!r || state.defaultRateId === r.id) return;
  state.defaultRateId = r.id;
  commit();
}

// ---------- 店舗・レート・レーキの組（v52〜） ----------
const num = (v) => (v === '' || v == null ? NaN : Number(v));
const posNum = (v) => { const n = num(v); return Number.isFinite(n) && n > 0 ? n : null; };
const UNITS = ['bb', 'pt'];
/** 額と単位（{ v, unit }）を整える。額がなければ null */
function cleanAmt(o) {
  const v = posNum(o?.v);
  return v == null ? null : { v, unit: UNITS.includes(o.unit) ? o.unit : 'bb' };
}
/** レーキを整える。中身がなければ null（未入力） */
export function cleanRake(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.kind === 'pct') {
    const pct = posNum(r.pct);
    if (pct == null) return null;
    const round = cleanAmt(r.round);
    return { kind: 'pct', pct, cap: cleanAmt(r.cap), round: round ? { dir: r.round.dir === 'down' ? 'down' : 'up', ...round } : null };
  }
  if (r.kind === 'time') {
    const a = cleanAmt(r);
    return a ? { kind: 'time', ...a, per: r.per === '0.5h' ? '0.5h' : 'h' } : null;
  }
  return null;
}
/** 組の一覧を整える（店舗の所属がない・REG・プライベート・レートが壊れているものは除く。プライベートは v1.65.2〜。額を聞かないのでレート・レーキは要らない。ユーザー指定） */
function cleanRakeSets(list, affs) {
  const ok = new Set((affs || []).filter((a) => a && !isRegAff(a) && !isPrivAff(a)).map((a) => a.id));
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || typeof e !== 'object' || !ok.has(e.affId)) continue;
    const bb = posNum(e.rate?.bb);
    if (bb == null) continue;
    out.push({ id: typeof e.id === 'string' && e.id ? e.id : uid('k'), affId: e.affId,
      rate: { sb: Number(e.rate.sb) || 0, bb, ante: Number(e.rate.ante) || 0 }, rake: cleanRake(e.rake) });
  }
  return out;
}
/** 組を探す */
export const findRakeSet = (id) => (id ? state.rakeSets.find((e) => e.id === id) || null : null);
/** 店舗として選べる所属か（ある・REG 以外） */
export const shopAff = (id) => { const a = state.affiliations.find((x) => x.id === id); return a && !isRegAff(a) ? a : null; };

export const affName = (id) => state.affiliations.find((a) => a.id === id)?.name ?? '';
export const tagName = (id) => state.tags.find((t) => t.id === id)?.name ?? '';
