// HHの1行表示
// 例）SRP LJo BTN /[][][] [] []/ [][] xb33c-xx-b75c R/mt
import { esc } from './format.js';
import { cardHTML, handHTML } from './cards.js';
import { POSITIONS } from './store.js';

/** 相手ポジション（複数）をポジション順に */
export const villainList = (h) => {
  const v = Array.isArray(h.villainPos) ? h.villainPos : h.villainPos ? [h.villainPos] : [];
  return POSITIONS.filter((p) => v.includes(p));
};

export const ACTION_TOKENS = ['x', 'b', 'c', 'r', 'AI', '-'];
export const NOTE_TOKENS = ['F', 'T', 'R', '/', 'sn', 'st', 'mt', 'lt', 'r', 'c', 'x', 'b'];
// 入力できる文字
export const sanitizeAction = (v) => v.replace(/[^rcxbAI0-9-]/g, '');
export const sanitizeNote = (v) => v.replace(/[^FTR/snmtlrcxb]/g, '');

export function boardHTML(board = []) {
  if (!board.length) return '';
  const flop = board.slice(0, 3).map((c) => cardHTML(c)).join('');
  const rest = board.slice(3).map((c) => `<span class="hand">${cardHTML(c)}</span>`).join('');
  return `<span class="hh-board"><span class="sl">/</span><span class="hand">${flop}</span>${rest}<span class="sl">/</span></span>`;
}

export function hhLineHTML(h) {
  const parts = [];
  const sit = (h.situation || '') + (h.multiway ? 'm' : '');
  if (sit) parts.push(`<b class="hh-sit">${esc(sit)}</b>`);
  if (h.heroPos || h.pfAction) parts.push(`<span>${esc(h.heroPos || '')}${esc(h.pfAction || '')}</span>`);
  const vil = villainList(h);
  if (vil.length) parts.push(`<span>${esc(vil.join('&'))}</span>`);
  if (h.board?.length) parts.push(boardHTML(h.board));
  if (h.cards?.length) parts.push(handHTML(h.cards));
  if (h.action) parts.push(`<span class="hh-act">${esc(h.action)}</span>`);
  if (h.note) parts.push(`<span class="hh-note">${esc(h.note)}</span>`);
  return `<span class="hh-line">${parts.join('')}</span>`;
}
