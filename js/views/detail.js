// プレイヤー詳細表示
import { state, isSeated, affName, SITUATIONS, POSITIONS, tbSide } from '../store.js';
import { esc, fmtRatio, rfiRatio, tbRatio, rateLabel, rfiFaced, rfiVsLabel, splitByRate } from '../format.js';
import { handHTML } from '../cards.js';
import { hhLineHTML } from '../hh.js';
import { icon } from '../icons.js';
import { infoButtonHTML } from './info.js';
import { hasStats, statsTableHTML } from '../track.js';

/** 外見の更新日：今年なら 12/18、それより前は 2025/12/18（v47〜） */
const ymdShort = (t) => { const d = new Date(t); const m = `${d.getMonth() + 1}/${d.getDate()}`; return d.getFullYear() === new Date().getFullYear() ? m : `${d.getFullYear()}/${m}`; };
const md = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const newer = (a, b) => (b.at || 0) - (a.at || 0);
// ポジション順（EP→…→BB、未選択は最後）
const posIdx = (p) => { const i = POSITIONS.indexOf(p); return i < 0 ? 99 : i; };
// RFI・cc・3cc（詳細）：ポジション順 → 額の小さい順 → 相手ポジション順
const sortRFI = (arr) => [...arr].sort((a, b) =>
  posIdx(a.position) - posIdx(b.position) || (a.limp ? 0 : a.amount) - (b.limp ? 0 : b.amount) || posIdx(a.villainPos) - posIdx(b.villainPos) || newer(a, b));
// 3bet：倍率 → レートのbb → cc の小さい順
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10 + 1e-9) / 10 : Infinity);
const sortTB = (arr) => [...arr].sort((a, b) => r1(tbRatio(a)) - r1(tbRatio(b)) || a.rate.bb - b.rate.bb || (a.cc || 0) - (b.cc || 0) || newer(a, b));
// HH：シチュエーション順（SRP→3BP→4BP+→iso→L→未選択）、同じなら新しい順
const sitIdx = (h) => { const i = SITUATIONS.indexOf(h.situation); return i < 0 ? 99 : i; };
const sortHH = (arr) => [...arr].sort((a, b) => sitIdx(a) - sitIdx(b) || newer(a, b));

function section({ key, title, body, addKind = null, three = false, textField = null, hhButtons = false, range = null }) {
  return `
    <section class="dt-sec" data-sec="${key}">
      <header class="dt-sec-head">
        <h2>${title}${range ? `<button class="dt-range" data-act="range" data-scene="${range.scene}"${range.kind ? ` data-rkind="${range.kind}"` : ''} aria-label="${title}のレンジ表">${icon.range}</button>` : ''}</h2>
        ${textField ? `<button class="link dt-add" data-act="add-text" data-field="${textField}" aria-label="追加">${icon.plus}<span>追加</span></button>` : ''}
        ${hhButtons ? `<span class="dt-hh-btns"><button class="dt-btn dt-btn-auto" data-act="hh-auto">AUTO</button><button class="dt-btn" data-act="add-sec" data-kind="hh">手動</button></span>` : ''}
        ${addKind ? `<button class="link dt-add" data-act="add-sec" data-kind="${addKind}"${three ? ' data-three="1"' : ''} aria-label="追加">${icon.plus}<span>追加</span></button>` : ''}
      </header>
      <div class="dt-sec-body scroll" data-scroll-key="sec-${key}">${body}</div>
    </section>`;
}

const none = (msg = 'なし') => `<div class="dt-none">${msg}</div>`;

// RFI：レートごとに見出しを付けて分ける（各行のレート表示はなし）
// iso=true：iso の欄（計測卓の自動の記録。v53〜）。行にリンプした人の席（vEP&MP）を出す
function rfiRows(p, iso = false) {
  const list = p.rfi.filter((e) => !!e.iso === iso);
  if (!list.length) return none();
  return splitByRate(list).map((rg) => `<div class="dt-rate-sub">${esc(rg.label)}</div>` + sortRFI(rg.entries).map((e) => `
    <button class="dt-row" data-act="entry" data-kind="rfi" data-eid="${e.id}">
      <span class="dt-pos">${esc(e.position || '-')}</span>
      <span class="dt-main">${e.limp ? '<b>L</b>' : `<b>${fmtRatio(rfiRatio(e))}</b><small>bb</small><span class="dt-amt">${esc(e.amount)}</span>`}${e.iso ? `<span class="dt-iso">v${esc((e.vsLimp || []).join('&'))}</span>` : ''}</span>
      <span class="dt-hand dt-hand-vs">${e.cards.length ? handHTML(e.cards) : ''}${rfiFaced(e) ? `<span class="dt-vs">${esc(rfiVsLabel(e, true))}</span>` : ''}</span>
    </button>`).join('')).join('');
}

/**
 * cc・3cc：チップ額の代わりに相手ポジション（vHJ）を表示。
 * 自分のポジション・額・相手ポジション・レートが同じものは1行にまとめ、ハンドを「,」で並べる。
 * まとめた行では、ハンドごとにタップで編集・長押しで削除。
 */
function ccRows(p, three) {
  const list = sortRFI(p.coldcall.filter((e) => !!e.three === three));
  if (!list.length) return none();
  const groups = [];
  for (const e of list) {
    const key = [e.position || '', e.amount, e.villainPos || '', rateLabel(e.rate, true)].join('|');
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(e);
    else groups.push({ key, items: [e] });
  }
  return groups.map(({ items }) => {
    const e = items[0];
    const head = `
      <span class="dt-pos">${esc(e.position || '-')}</span>
      <span class="dt-main"><b>${fmtRatio(rfiRatio(e))}</b><small>bb</small>${e.villainPos ? `<span class="dt-vpos">v${esc(e.villainPos)}</span>` : ''}</span>`;
    const meta = `<span class="dt-meta">${esc(rateLabel(e.rate))}</span>`;
    if (items.length === 1) {
      return `
        <button class="dt-row" data-act="entry" data-kind="coldcall" data-eid="${e.id}">
          ${head}<span class="dt-hand">${e.cards.length ? handHTML(e.cards) : ''}</span>${meta}
        </button>`;
    }
    const hands = items.map((x) => `<span class="dt-hit" data-act="entry" data-kind="coldcall" data-eid="${x.id}">${x.cards.length ? handHTML(x.cards) : '<span class="dt-nohand">なし</span>'}</span>`)
      .join('<span class="comma">,</span>');
    return `<div class="dt-row dt-row-group">${head}<span class="dt-hand dt-hands">${hands}</span>${meta}</div>`;
  }).join('');
}

function tbRows(p) {
  if (!p.threebet.length) return none();
  return sortTB(p.threebet).map((e) => `
    <button class="dt-row" data-act="entry" data-kind="threebet" data-eid="${e.id}">
      <span class="dt-pos">${esc(tbSide(e) || '-')}</span>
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
        ${infoButtonHTML('only-narrow')}
        <button class="hh-btn" data-act="hh" aria-label="HH自動入力"><span>HH</span></button>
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
        ${section({ key: 'app', title: `外見${p.appearance?.trim() && p.appearanceAt ? `<small class="dt-app-at">${ymdShort(p.appearanceAt)} 更新</small>` : ''}`, body: textBody(p.appearance, '未入力'), textField: 'appearance' })}
        ${hasStats(p.stats) ? section({ key: 'vpip', title: 'VPIP / PFR / 3bet / Ft3', body: statsTableHTML(p.stats) }) : ''}
        ${section({ key: 'rfi', title: 'RFI', body: rfiRows(p), addKind: 'rfi', range: { scene: 'rfi' } })}
        ${p.rfi.some((e) => e.iso) ? section({ key: 'iso', title: 'iso', body: rfiRows(p, true), range: { scene: 'iso' } }) : ''}
        ${section({ key: 'cc', title: 'cc', body: ccRows(p, false), addKind: 'coldcall', range: { scene: 'vsrfi', kind: 'cc' } })}
        ${section({ key: 'cc3', title: '3cc', body: ccRows(p, true), addKind: 'coldcall', three: true, range: { scene: 'vsrfi', kind: '3cc' } })}
        ${section({ key: 'tb', title: '3bet', body: tbRows(p), addKind: 'threebet', range: { scene: 'vsrfi', kind: '3bet' } })}
        ${section({ key: 'hh', title: 'HH', body: hhRows(p), hhButtons: true })}
        ${section({ key: 'memo', title: 'メモ', body: textBody(p.memo, '未入力'), textField: 'memo' })}
        <div class="dt-hint">RFI・cc・3cc・3bet・HH はタップで編集、長押しで削除</div>
        <div class="list-pad"></div>
      </div>
    </div>`;
}
