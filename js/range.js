// レンジ表（仮想レンジ）のデータ
// player.ranges[key] = { c: '169文字', updatedAt }  key = '場面:ポジション'（例 'rfi:CO'）
// 1マス = 1文字（0〜7）。ビットで持つアクション：1=レイズ系 / 2=コール系 / 4=フォールド。0=未設定
import { commit } from './store.js';

export const RANKS = 'AKQJT98765432';
export const ACT_BITS = [1, 2, 4]; // 左から レイズ系・コール系・フォールド
export const CELLS = 169;
const EMPTY = '0'.repeat(CELLS);

const TB = [{ id: 'IP', label: 'IP' }, { id: 'OOP', label: 'OOP' }, { id: 'bvb', label: 'bvb' }];
const posList = (arr) => arr.map((p) => ({ id: p, label: p }));

/** アクションの呼び名（左から レイズ系・コール系・フォールド。全場面共通） */
export const ACTS = ['raise', 'call', 'fold'];

/**
 * 場面の一覧
 * vsRFI（v40〜）：オープンを受けたときの自分の席ごと。cc・3cc・3bet・sqz を1つにまとめた（記録は記号で区別する）
 * EP は 9〜10 人卓で EP 同士があるので入れる
 */
export const SCENES = [
  { id: 'rfi', label: 'RFI', pos: posList(['EP', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB']) },
  { id: 'vsrfi', label: 'vsRFI', pos: posList(['EP', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']) },
  { id: 'vs3', label: 'vs3bet', pos: TB },
  { id: 'iso', label: 'iso', pos: [{ id: 'bvb', label: 'bvb' }, { id: 'other', label: 'その他' }] },
];
export const sceneOf = (id) => SCENES.find((s) => s.id === id);

// ---------- 統合レンジ表（場面ごとに全ポジションの表を重ねる。見るだけ） ----------
export const ALL_POS = 'all';
/** 統合で色を優先するポジションの順（早い順。3bet系は OOP → IP → bvb、iso は その他 → bvb） */
const PRIORITY = { vs3: ['OOP', 'IP', 'bvb'], iso: ['other', 'bvb'] };
export const priorityOf = (sc) => (PRIORITY[sc.id] || sc.pos.map((x) => x.id)).map((id) => sc.pos.find((x) => x.id === id));
// ポジションの色：早い順に 紺 → 朱 → 金 → 深緑 → シアン → 白 → 赤紫（色も明るさもはっきり違う7色。色弱でも隣どうしが見分けやすいよう調整）
const RAMP = ['#3a4fae', '#ff5a36', '#ffc23d', '#17592b', '#00a6c8', '#f6f3ee', '#b8329f'];
// 8つ目（vsRFI の BB）：灰色。7色のどれとも、色弱の見え方のシミュレーションで離れている色
const POS8 = '#888888';
export const LIGHT_POS_COLORS = new Set(['#ffc23d', '#f6f3ee', POS8]); // 文字を黒にする色
/** 場面のポジションごとの色 [{ id, label, color }]（優先順）。8つのときは RFI と同じ7色＋灰色（EP〜SB の色を RFI とそろえる） */
export function posColors(sc) {
  const pr = priorityOf(sc);
  const n = pr.length;
  if (n === RAMP.length + 1) return pr.map((x, k) => ({ ...x, color: k < RAMP.length ? RAMP[k] : POS8 }));
  return pr.map((x, k) => ({ ...x, color: RAMP[n > 1 ? Math.round((k * (RAMP.length - 1)) / (n - 1)) : 0] }));
}
/**
 * 統合：マスごとに、そのアクション（bit）が入っている一番早いポジションの番号（posColors の並び）。なければ -1
 * 戻り値 { owner: [169], pct: そのアクションが入っている組み合わせの% }
 */
export function combinedCells(player, sc, bit) {
  const pcs = posColors(sc).map((x) => getCells(player, rangeKey(sc.id, x.id)));
  const owner = Array(CELLS).fill(-1);
  let c = 0;
  for (let i = 0; i < CELLS; i++) {
    const k = pcs.findIndex((cells) => Number(cells[i]) & bit);
    owner[i] = k;
    if (k >= 0) c += combos(i);
  }
  return { owner, pct: (c / 1326) * 100 };
}
export const rangeKey = (scene, pos) => `${scene}:${pos}`;

/** マス番号 → 'AKs' / 'AKo' / 'AA'（右上がスーテッド、左下がオフスート） */
export function handName(i) {
  const r = Math.floor(i / 13), c = i % 13;
  if (r === c) return RANKS[r] + RANKS[c];
  return r < c ? `${RANKS[r]}${RANKS[c]}s` : `${RANKS[c]}${RANKS[r]}o`;
}
/** そのマスの組み合わせ数（ペア6・スーテッド4・オフスート12） */
export function combos(i) {
  const r = Math.floor(i / 13), c = i % 13;
  return r === c ? 6 : r < c ? 4 : 12;
}
/** 2枚のカード（'Ah','Kd'）→ マス番号。読めなければ -1 */
export function cellOfCards(cards) {
  if (!cards || cards.length < 2 || !cards[0] || !cards[1]) return -1;
  let a = RANKS.indexOf(cards[0][0]), b = RANKS.indexOf(cards[1][0]);
  if (a < 0 || b < 0) return -1;
  if (a === b) return a * 13 + a;
  if (a > b) [a, b] = [b, a]; // a が強い方
  return cards[0][1] === cards[1][1] ? a * 13 + b : b * 13 + a;
}

export const getCells = (player, key) => player.ranges?.[key]?.c || EMPTY;
export const hasRange = (player, key) => /[1-7]/.test(getCells(player, key));

// ---------- 前のポジションからの反映（表示だけ。保存するのは自分で塗った分だけ） ----------
// RFI は EP → … → SB、vsRFI は EP → … → BB の順に、raise・call を後ろのポジションへ引き継ぐ（fold は引き継がない）
// 自分で raise を塗ったマスは自分の塗りで上書き。raise 以外（call・fold）なら、前から来たアクションと並べる
const CASCADE_SCENES = new Set(['rfi', 'vsrfi']);
const PASS_BITS = 1 | 2; // 引き継ぐアクション（raise・call）
export const hasCascade = (scId) => CASCADE_SCENES.has(scId);
/** 自分の塗り own と、前から来たアクション inh を合わせた値 */
export const mergeCell = (own, inh) => (own & 1 ? own : own | inh);
/**
 * 前のポジションから来るアクション（そのポジション自身の塗りは含まない）
 * 戻り値 { bits: [169] 前から来るビット（raise・call）, src: [169] { ビット: 'EP' } どのポジションで塗られたか }
 */
export function inheritedCells(player, scId, posId) {
  const sc = sceneOf(scId);
  let bits = Array(CELLS).fill(0);
  let src = Array.from({ length: CELLS }, () => ({}));
  const k = sc ? sc.pos.findIndex((x) => x.id === posId) : -1;
  if (!hasCascade(scId) || k <= 0) return { bits, src };
  // 先頭のポジションから、1つ前のポジションまで順に重ねていく
  for (let j = 0; j < k; j++) {
    const label = sc.pos[j].label;
    const mine = getCells(player, rangeKey(scId, sc.pos[j].id));
    const nb = Array(CELLS).fill(0);
    const ns = Array.from({ length: CELLS }, () => ({}));
    for (let i = 0; i < CELLS; i++) {
      const o = Number(mine[i]);
      const v = mergeCell(o, bits[i]) & PASS_BITS;
      ACT_BITS.forEach((b) => { if (v & b) ns[i][b] = o & b ? label : src[i][b]; });
      nb[i] = v;
    }
    bits = nb; src = ns;
  }
  return { bits, src };
}
/** そのポジションの実際のレンジ（自分の塗り＋前から来た分）。[169] の数値 */
export function effectiveCells(player, scId, posId) {
  const own = getCells(player, rangeKey(scId, posId));
  const { bits } = inheritedCells(player, scId, posId);
  return bits.map((inh, i) => mergeCell(Number(own[i]), inh));
}

/** 保存（全部未設定なら削除）。プレイヤーの更新日時も更新する */
export function saveCells(player, key, cells) {
  if (!player.ranges) player.ranges = {};
  if (/[1-7]/.test(cells)) player.ranges[key] = { c: cells, updatedAt: Date.now() };
  else delete player.ranges[key];
  player.updatedAt = Date.now();
  commit();
}

/** アクションごとの % （複数アクションのマスは等分）。返り値 [レイズ系, コール系, フォールド] */
export function actionPercents(cells) {
  const sum = [0, 0, 0];
  for (let i = 0; i < CELLS; i++) {
    const v = Number(cells[i]);
    if (!v) continue;
    const acts = ACT_BITS.filter((b) => v & b);
    acts.forEach((b) => { sum[ACT_BITS.indexOf(b)] += combos(i) / acts.length; });
  }
  return sum.map((x) => (x / 1326) * 100);
}

/**
 * 強い順の並び（%スライダー用）。ランダムな相手1・2・4・6人への勝率の順位を混ぜ、
 * ペアとスーテッドコネクターに少し加点したもの（一般的なオープンの順に近づけるため）
 */
const HAND_ORDER = `
AA KK QQ JJ TT AKs 99 AQs KQs AJs 88 AKo ATs KJs AQo QJs 77 KTs AJo A9s
KQo QTs A8s 66 ATo JTs KJo A7s K9s A5s A4s 55 A6s Q9s QJo KTo T9s J9s A3s A9o
K8s A2s QTo K7s A8o 44 Q8s 98s JTo K6s K9o T8s J8s K5s A7o A5o 87s Q7s K4s Q9o
33 A6o K3s Q6s 97s A4o T7s K8o J7s J9o 76s K2s A3o T9o Q5s 22 Q4s K7o 86s 65s
Q8o A2o Q3s J6s K6o 54s 96s T6s J8o Q2s J5s 75s T8o K5o J4s 98o Q7o 43s K4o J3s
85s 64s T5s Q6o J2s T4s K3o 95s J7o 53s 32s K2o T7o Q5o T3s 74s 87o 97o T2s Q4o
94s 42s 84s 63s Q3o J6o 93s J5o T6o 76o 92s 52s Q2o 86o 96o J4o 73s 83s 82s J3o
T5o 65o J2o 62s T4o 75o 72s 85o 95o T3o 54o T2o 64o 94o 84o 74o 93o 53o 43o 92o
63o 83o 73o 82o 32o 52o 42o 62o 72o
`.trim().split(/\s+/);
let orderCache = null;
/** 強い順のマス番号の並び */
export function cellOrder() {
  if (!orderCache) {
    const idx = new Map(Array.from({ length: CELLS }, (_, i) => [handName(i), i]));
    orderCache = HAND_ORDER.map((h) => idx.get(h));
  }
  return orderCache;
}
/** 上位 pct% に入るマス（組み合わせ数で数える。境目のハンドは半分以上入るなら含める）。bottom=true で下位から */
export function topCells(pct, bottom = false) {
  const out = new Set();
  let cum = 0;
  const limit = (pct / 100) * 1326;
  const order = bottom ? [...cellOrder()].reverse() : cellOrder();
  for (const i of order) {
    if (cum + combos(i) / 2 > limit) break;
    cum += combos(i);
    out.add(i);
  }
  return out;
}
