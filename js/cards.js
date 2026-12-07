// カード表示（4色デッキ：♠グレー ♥赤 ♦青 ♣緑）

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
export const SUITS = ['s', 'h', 'd', 'c'];
// ︎ を付けて絵文字化を防ぐ
const SYM = { s: '♠︎', h: '♥︎', d: '♦︎', c: '♣︎' };

export function cardHTML(code, size = '') {
  if (!code) return `<span class="pc pc-empty ${size}"></span>`;
  const r = code[0];
  const s = code[1];
  return `<span class="pc s-${s} ${size}">${r}<i>${SYM[s]}</i></span>`;
}

/** 表示用の並べ替え：ランクの高い順、同じランクなら ♠>♥>♦>♣（保存データの順番は変えない） */
export function sortCards(cards = []) {
  return cards.filter(Boolean).sort((a, b) => RANKS.indexOf(a[0]) - RANKS.indexOf(b[0]) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]));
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
    if (cs[0][0] === cs[1][0]) colors = ['b', 'b'];
    else if (cs[0][1] === cs[1][1]) colors = ['r', 'r'];
    else colors = ['k', 'r'];
  }
  return `<span class="hand combo">${cs.map((c, i) => `<span class="pc pc-combo cb-${colors[i] || 'k'}">${c[0]}</span>`).join('')}</span>`;
}

export function handHTML(cards, size = '') {
  return `<span class="hand">${sortCards(cards).map((c) => cardHTML(c, size)).join('')}</span>`;
}
