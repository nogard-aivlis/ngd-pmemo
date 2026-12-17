// HHの1行表示
// 例）SRP LJo BTN /[][][] [] []/ [][] xb33c-xx-b75c R/mt
import { esc } from './format.js';
import { cardHTML, handHTML, sortCards } from './cards.js';
import { POSITIONS } from './store.js';

/** ポジションを EP → … → BB の順に並べる。同じポジションは人数分残す（EP 同士など。v43〜） */
export const sortPositions = (arr = []) => arr.filter((p) => POSITIONS.includes(p)).sort((a, b) => POSITIONS.indexOf(a) - POSITIONS.indexOf(b));
/** 相手ポジション（複数）をポジション順に（同じポジションは人数分） */
export const villainList = (h) => sortPositions(Array.isArray(h.villainPos) ? h.villainPos : h.villainPos ? [h.villainPos] : []);

const BRACKETS = ['{', '}', '[', ']', '(', ')', '<', '>'];
export const ACTION_TOKENS = ['x', 'b', 'c', 'r', 'f', 'AI', '-', ...BRACKETS];
// /sn・/st・/mt・/lt は1回で「/」ごと入る（「/」だけのボタンは置かない。キーボードからは入力できる）
// TOK_BR の位置で行を変える（画面の幅に関係なく、上の行 F〜/lt・下の行 r〜,）
export const TOK_BR = '\n';
export const NOTE_TOKENS = ['F', 'T', 'R', '/sn', '/st', '/mt', '/lt', TOK_BR, 'r', 'b', 'c', 'x', 'f', ','];
/** 記号ボタン1つ分の HTML（TOK_BR は改行） */
export const tokHTML = (t) => (t === TOK_BR ? '<span class="tok-br"></span>' : `<button class="tok" data-tok="${esc(t)}">${esc(t)}</button>`);
export const DIGIT_TOKENS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '?'];
// 入力できる文字
// アクション欄・備考欄とも、アクション用・備考用のどちらの記号も入力できる
const HH_CHARS = /[^rcxbfAI0-9\-{}[\]()<>FTR/snmtl,?]/g;
export const sanitizeAction = (v) => v.replace(HH_CHARS, '');
export const sanitizeNote = (v) => v.replace(HH_CHARS, '');

/**
 * キーボードの出し入れ（アクション・備考欄）
 * on=false：inputmode=none にして、タップしてもシステムのキーボードを出さない
 * 切り替えたあと、選んでいる欄にカーソル位置を保ったままフォーカスし直す
 */
export function setKeyboard(inputs, active, on) {
  inputs.forEach((i) => i.setAttribute('inputmode', on ? 'text' : 'none'));
  if (!active) return;
  const s = active.selectionStart ?? active.value.length;
  const e = active.selectionEnd ?? active.value.length;
  active.blur();
  setTimeout(() => { active.focus(); try { active.setSelectionRange(s, e); } catch { /* noop */ } }, 30);
}

export const kbdButtonHTML = (on) => `<button class="tok tok-kbd ${on ? 'on' : ''}" data-tok="KBD" aria-pressed="${on}">⌨ キーボード${on ? 'を閉じる' : ''}</button>`;

/** アクション：{ } [ ] ( ) < > でくくられた部分を括弧ごと強調 */
export function actionHTML(text) {
  return String(text)
    .split(/(\{[^{}]*\}|\[[^[\]]*\]|\([^()]*\)|<[^<>]*>)/)
    .map((part, i) => (i % 2 ? `<em class="hh-em">${esc(part)}</em>` : esc(part)))
    .join('');
}

export function boardHTML(board = []) {
  if (!board.length) return '';
  const flop = sortCards(board.slice(0, 3)).map((c) => cardHTML(c)).join('');
  const rest = board.slice(3).map((c) => `<span class="hand">${cardHTML(c)}</span>`).join('');
  return `<span class="hh-board"><span class="sl">/</span><span class="hand">${flop}</span>${rest}<span class="sl">/</span></span>`;
}

export function hhLineHTML(h) {
  const parts = [];
  // m＝マルチウェイ、s＝ストラドルがあったハンド（v43〜）
  const sit = (h.situation || '') + (h.multiway ? 'm' : '') + (h.straddle ? 's' : '');
  if (sit) parts.push(`<b class="hh-sit">${esc(sit)}</b>`);
  if (h.heroPos || h.pfAction) parts.push(`<span>${esc(h.heroPos || '')}${esc(h.pfAction || '')}</span>`);
  const vil = villainList(h);
  if (vil.length) parts.push(`<span>${esc(vil.join('&'))}</span>`);
  if (h.board?.length) parts.push(boardHTML(h.board));
  if (h.cards?.length) parts.push(handHTML(h.cards));
  if (h.action) parts.push(`<span class="hh-act">${actionHTML(h.action)}</span>`);
  if (h.note) parts.push(`<span class="hh-note">${esc(h.note)}</span>`);
  return `<span class="hh-line">${parts.join('')}</span>`;
}
