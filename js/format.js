// 表示用の整形
import { cardHTML } from './cards.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 小数第2位を四捨五入して第1位まで。第1位が0なら整数表示 */
export function fmtRatio(x) {
  if (!Number.isFinite(x)) return '-';
  const r = Math.round(x * 10 + 1e-9) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export const rfiRatio = (e) => (e.rate?.bb ? Number(e.amount) / e.rate.bb : NaN);
export const tbRatio = (e) => (Number(e.openAmount) ? Number(e.amount) / Number(e.openAmount) : NaN);

/**
 * 簡易表示用：倍率ごとにまとめる
 * 戻り値 [{ label:'2.5', hands:[['As','Ks'], ['Qh','Qd']] }, ...]（倍率の小さい順）
 */
export function groupByRatio(entries, ratioFn, { withCC = false } = {}) {
  const map = new Map();
  for (const e of entries) {
    const cc = withCC ? Number(e.cc) || 0 : 0;
    const label = fmtRatio(ratioFn(e)) + (cc > 0 ? `(cc:${cc})` : '');
    if (!map.has(label)) map.set(label, { label, value: Math.round(ratioFn(e) * 10 + 1e-9) / 10, cc, hands: [] });
    if (e.cards?.length) map.get(label).hands.push(e.cards);
  }
  // 倍率の小さい順、同じ倍率なら cc の小さい順
  return [...map.values()].sort((a, b) => (a.value || 0) - (b.value || 0) || a.cc - b.cc);
}

/** レート表示。ante が0なら省略（full=true なら常に表示） */
export const rateLabel = (r, full = false) => `${r.sb}-${r.bb}` + (full || Number(r.ante) ? `/${r.ante}` : '');

const WD = ['日', '月', '火', '水', '木', '金', '土'];
export function dayLabel(day) {
  const [y, m, d] = day.split('-').map(Number);
  const wd = WD[new Date(y, m - 1, d).getDay()];
  return `${y}/${m}/${d}（${wd}）`;
}

const cardsInline = (cs) => cs.map((c) => cardHTML(c)).join('');

/**
 * HHの1行表示
 * 例）SRP LJo BTN /[][][] [] []/ [][] xb33c-xx-b75c R/mt
 * 未入力の項目は省略
 */
export function hhLineHTML(h) {
  const parts = [];
  if (h.situation) parts.push(`<span class="hh-sit">${esc(h.situation)}</span>`);
  if (h.heroPos || h.pfAction) parts.push(`<span class="hh-pos">${esc(h.heroPos || '')}${esc(h.pfAction || '')}</span>`);
  if (h.villainPos) parts.push(`<span class="hh-pos">${esc(h.villainPos)}</span>`);
  const b = h.board || [];
  if (b.length) {
    const seg = [cardsInline(b.slice(0, 3)), b[3] ? cardsInline([b[3]]) : '', b[4] ? cardsInline([b[4]]) : ''].filter(Boolean);
    parts.push(`<span class="hh-board"><i>/</i>${seg.join('<span class="sp"></span>')}<i>/</i></span>`);
  }
  if (h.cards?.length) parts.push(`<span class="hand">${cardsInline(h.cards)}</span>`);
  if (h.action) parts.push(`<span class="hh-act">${esc(h.action)}</span>`);
  if (h.note) parts.push(`<span class="hh-note">${esc(h.note)}</span>`);
  return `<span class="hh-line">${parts.join('')}</span>`;
}
