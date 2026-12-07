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

export function handHTML(cards, size = '') {
  return `<span class="hand">${sortCards(cards).map((c) => cardHTML(c, size)).join('')}</span>`;
}
