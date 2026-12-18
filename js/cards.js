// カード表示（4色デッキ：♠グレー ♥赤 ♦青 ♣緑）

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
export const SUITS = ['s', 'h', 'd', 'c'];
// ︎ を付けて絵文字化を防ぐ
const SYM = { s: '♠︎', h: '♥︎', d: '♦︎', c: '♣︎' };

/**
 * ランクが分からないカード（v49〜）：'??'＝完全に不明（灰色に ?）、'?s' '?h' '?d' '?c'＝スートだけ分かる（スートの色に ?）。
 * ボード・ハンドに何枚でも入れられる（ほかのカードと重なっても選べなくしない）。レンジ表には載らない（cellOfCards が -1）
 */
export const UNKNOWN = ['??', '?s', '?h', '?d', '?c'];
export const isUnknown = (c) => typeof c === 'string' && c[0] === '?';
const suitCls = (s) => (SYM[s] ? s : 'u');

export function cardHTML(code, size = '') {
  if (!code) return `<span class="pc pc-empty ${size}"></span>`;
  const r = code[0];
  const s = code[1];
  return `<span class="pc s-${suitCls(s)} ${size}">${r}${SYM[s] ? `<i>${SYM[s]}</i>` : ''}</span>`;
}

const rankIdx = (r) => (RANKS.includes(r) ? RANKS.indexOf(r) : RANKS.length); // ランク不明は一番後ろ
const suitIdx = (s) => (SUITS.includes(s) ? SUITS.indexOf(s) : SUITS.length);
/** 表示用の並べ替え：ランクの高い順、同じランクなら ♠>♥>♦>♣。ランク不明は後ろ（保存データの順番は変えない） */
export function sortCards(cards = []) {
  return cards.filter(Boolean).sort((a, b) => rankIdx(a[0]) - rankIdx(b[0]) || suitIdx(a[1]) - suitIdx(b[1]));
}

/**
 * カード選択の一番下のランク不明の行（5種類。見出しは付けない。ユーザー指定）。sel：選んでいるカード（何枚入っているかを右上に出す）、attrs：ボタンに付ける属性
 * 押すたびに1枚足す（外すときは選んだカードの方を押す）
 */
export function unknownRowHTML(sel = [], attrs = '') {
  return `<div class="cp-unk">${UNKNOWN.map((c) => {
    const n = sel.filter((x) => x === c).length;
    return `<button type="button" class="cp-card s-${suitCls(c[1])}" ${attrs} data-c="${c}" aria-label="ランク不明${SYM[c[1]] ? `の${{ s: 'スペード', h: 'ハート', d: 'ダイヤ', c: 'クラブ' }[c[1]]}` : ''}"><b>?</b>${SYM[c[1]] ? `<i>${SYM[c[1]]}</i>` : ''}${n ? `<em>${n}</em>` : ''}</button>`;
  }).join('')}</div>`;
}
/** ボードはフロップ（最初の3枚）だけ並べ替え、ターン・リバーはそのまま */
export function sortBoard(board = []) {
  return [...sortCards(board.slice(0, 3)), ...board.slice(3)];
}

/**
 * 簡易表示用：スートを出さず、組み合わせで色分け（ランクの高い方が左）
 * ポケット＝両方青／スーテッド＝両方赤／オフスート＝左が黒・右が赤
 * 1枚だけのときは「7x」のように、黒のカードの右に赤の x を付ける
 */
export function comboHandHTML(cards = []) {
  const cs = sortCards(cards);
  if (cs.length === 1) {
    return `<span class="hand combo"><span class="pc pc-combo cb-k">${cs[0][0]}</span><span class="pc pc-combo cb-r">x</span></span>`;
  }
  let colors = ['k'];
  if (cs.length === 2) {
    if (cs[0][0] === cs[1][0] && !isUnknown(cs[0])) colors = ['b', 'b'];
    else if (cs[0][1] === cs[1][1] && SUITS.includes(cs[0][1])) colors = ['r', 'r']; // スートが分からないものはスーテッドにしない
    else colors = ['k', 'r'];
  }
  return `<span class="hand combo">${cs.map((c, i) => `<span class="pc pc-combo cb-${colors[i] || 'k'}">${c[0]}</span>`).join('')}</span>`;
}

export function handHTML(cards, size = '') {
  return `<span class="hand">${sortCards(cards).map((c) => cardHTML(c, size)).join('')}</span>`;
}
