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

export function handHTML(cards, size = '') {
  return `<span class="hand">${cards.map((c) => cardHTML(c, size)).join('')}</span>`;
}
