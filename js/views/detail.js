// プレイヤー詳細表示
import { state, isSeated, affName, SITUATIONS } from '../store.js';
import { esc, fmtRatio, rfiRatio, tbRatio, rateLabel } from '../format.js';
import { handHTML } from '../cards.js';
import { hhLineHTML } from '../hh.js';
import { icon } from '../icons.js';

const md = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const newer = (a, b) => (b.at || 0) - (a.at || 0);
// RFI：open額の小さい順
const sortRFI = (arr) => [...arr].sort((a, b) => a.amount - b.amount || newer(a, b));
// 3bet：倍率 → レートのbb → cc の小さい順
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10 + 1e-9) / 10 : Infinity);
const sortTB = (arr) => [...arr].sort((a, b) => r1(tbRatio(a)) - r1(tbRatio(b)) || a.rate.bb - b.rate.bb || (a.cc || 0) - (b.cc || 0) || newer(a, b));
// HH：シチュエーション順（SRP→3BP→4BP+→iso→L→未選択）、同じなら新しい順
const sitIdx = (h) => { const i = SITUATIONS.indexOf(h.situation); return i < 0 ? 99 : i; };
const sortHH = (arr) => [...arr].sort((a, b) => sitIdx(a) - sitIdx(b) || newer(a, b));

function section({ key, title, body, addKind = null, three = false }) {
  return `
    <section class="dt-sec" data-sec="${key}">
      <header class="dt-sec-head">
        <h2>${title}</h2>
        ${addKind ? `<button class="link dt-add" data-act="add-sec" data-kind="${addKind}"${three ? ' data-three="1"' : ''} aria-label="追加">${icon.plus}<span>追加</span></button>` : ''}
      </header>
      <div class="dt-sec-body scroll" data-scroll-key="sec-${key}">${body}</div>
    </section>`;
}

const none = (msg = 'なし') => `<div class="dt-none">${msg}</div>`;

function rfiRows(p, kind = 'rfi', filter = () => true) {
  const list = p[kind].filter(filter);
  if (!list.length) return none();
  return sortRFI(list).map((e) => `
    <button class="dt-row" data-act="entry" data-kind="${kind}" data-eid="${e.id}">
      <span class="dt-pos">${esc(e.position || '-')}</span>
      <span class="dt-main"><b>${fmtRatio(rfiRatio(e))}</b><small>bb</small><span class="dt-amt">${esc(e.amount)}</span></span>
      <span class="dt-hand">${e.cards.length ? handHTML(e.cards) : ''}</span>
      <span class="dt-meta">${esc(rateLabel(e.rate))}</span>
    </button>`).join('');
}

function tbRows(p) {
  if (!p.threebet.length) return none();
  return sortTB(p.threebet).map((e) => `
    <button class="dt-row" data-act="entry" data-kind="threebet" data-eid="${e.id}">
      <span class="dt-pos">${esc(e.position || '-')}</span>
      <span class="dt-main"><b>${fmtRatio(tbRatio(e))}</b><small>x</small>${e.cc > 0 ? `<span class="dt-cc">cc:${e.cc}</span>` : ''}<span class="dt-amt">${esc(e.amount)}</span></span>
      <span class="dt-hand">${e.cards.length ? handHTML(e.cards) : ''}</span>
      <span class="dt-meta">${esc(rateLabel(e.rate))}</span>
    </button>`).join('');
}

function hhRows(p) {
  if (!p.hh.length) return none();
  return sortHH(p.hh).map((h) => `
    <button class="dt-row dt-row-hh" data-act="entry" data-kind="hh" data-eid="${h.id}">
      ${hhLineHTML(h)}<span class="dt-date">${md(h.at)}</span>
    </button>`).join('');
}

const textBody = (t, empty) => (t && t.trim() ? `<div class="dt-text">${esc(t)}</div>` : none(empty));

export function detailHTML(p) {
  const seated = isSeated(p);
  const tags = state.tags.filter((t) => p.tagIds.includes(t.id));
  const traits = p.traits.filter((t) => t.trim());
  return `
    <div class="dt" data-id="${p.id}">
      <header class="topbar dt-bar">
        <button class="ic only-narrow" data-act="back" aria-label="戻る">${icon.back}</button>
        <h1 class="detail-name">${esc(p.name)}</h1>
        <button class="hh-btn" data-act="hh" aria-label="HH編集"><span>HH</span></button>
        <button class="ic star ${seated ? 'on' : ''}" data-act="seat" aria-label="同卓">${icon.star}</button>
        <button class="ic" data-act="edit" aria-label="編集">${icon.pen}</button>
        <button class="ic" data-act="del" aria-label="削除">${icon.trash}</button>
      </header>
      <div class="dt-scroll scroll" data-scroll-key="detail">
        <div class="dt-top">
          <div class="chips">
            ${p.affiliationIds.map((id) => `<span class="chip chip-aff">${esc(affName(id))}</span>`).join('')}
            ${tags.map((t) => `<span class="chip chip-tag">${esc(t.name)}</span>`).join('')}
          </div>
          ${traits.length ? `<ul class="traits">${traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        </div>
        ${section({ key: 'app', title: '外見', body: textBody(p.appearance, '未入力') })}
        ${section({ key: 'rfi', title: 'RFI', body: rfiRows(p), addKind: 'rfi' })}
        ${section({ key: 'cc', title: 'cc', body: rfiRows(p, 'coldcall', (e) => !e.three), addKind: 'coldcall' })}
        ${section({ key: 'cc3', title: '3cc', body: rfiRows(p, 'coldcall', (e) => e.three), addKind: 'coldcall', three: true })}
        ${section({ key: 'tb', title: '3bet', body: tbRows(p), addKind: 'threebet' })}
        ${section({ key: 'hh', title: 'HH', body: hhRows(p), addKind: 'hh' })}
        ${section({ key: 'memo', title: 'メモ', body: textBody(p.memo, '未入力') })}
        <div class="dt-hint">RFI・cc・3cc・3bet・HH はタップで編集、長押しで削除</div>
        <div class="list-pad"></div>
      </div>
    </div>`;
}
