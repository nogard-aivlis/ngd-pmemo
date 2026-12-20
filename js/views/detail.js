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

function section({ key, title, body, addKind = null, three = false, textField = null, hhButtons = false, range = null, extra = '' }) {
  return `
    <section class="dt-sec" data-sec="${key}">
      <header class="dt-sec-head">
        <h2>${title}${range ? `<button class="dt-range" data-act="range" data-scene="${range.scene}"${range.kind ? ` data-rkind="${range.kind}"` : ''} aria-label="${title}のレンジ表">${icon.range}</button>` : ''}</h2>
        ${textField ? `<button class="link dt-add" data-act="add-text" data-field="${textField}" aria-label="追加">${icon.plus}<span>追加</span></button>` : ''}
        ${hhButtons ? `<span class="dt-hh-btns"><button class="dt-btn dt-btn-auto" data-act="hh-auto">AUTO</button><button class="dt-btn" data-act="add-sec" data-kind="hh">手動</button></span>` : ''}
        ${extra}
        ${addKind ? `<button class="link dt-add" data-act="add-sec" data-kind="${addKind}"${three ? ' data-three="1"' : ''} aria-label="追加">${icon.plus}<span>追加</span></button>` : ''}
      </header>
      <div class="dt-sec-body scroll" data-scroll-key="sec-${key}">${body}</div>
    </section>`;
}

const none = (msg = 'なし') => `<div class="dt-none">${msg}</div>`;

/**
 * 似た記録を1行にまとめる（v58〜。ユーザー指定）：ポジション・額（倍率）が同じものを1つの行にし、
 * 1行目＝ポジション・額・相手の席（「vHJ,vCO」。同じ席は1つ）、2行目＝記録ごとのハンドと 3bet への対応。
 * 記録が1つなら行ごと押して編集・長押しで削除（今まで通り）。2つ以上なら2行目の記録ごとに押す・長押し。
 * groups：[{ items, head(1行目の中身), meta, pos(左の列。なければ items[0].position) }]、kind：'rfi' | 'coldcall' | 'threebet'、sub(e)：2行目の1件分
 * 2行目のハンドには相手の席を付ける（「A♠Q♠vHJ」。間はあけない。1行目には相手の席を出さない。v58〜。ユーザー指定）。sub(e, grouped)：grouped＝まとめた行（ハンドがなければ「なし」）
 */
function groupRowsHTML(groups, kind, sub) {
  return groups.map(({ items, head, meta = '', pos = null }) => {
    const l1 = `<span class="dt-l1"><span class="dt-pos">${esc(pos ?? (items[0].position || '-'))}</span><span class="dt-main">${head}</span>${meta}</span>`;
    if (items.length === 1) {
      const c = sub(items[0], false);
      return `<button class="dt-row dt-row2" data-act="entry" data-kind="${kind}" data-eid="${items[0].id}">${l1}${c ? `<span class="dt-l2">${c}</span>` : ''}</button>`;
    }
    const l2 = items.map((x) => `<span class="dt-hit" data-act="entry" data-kind="${kind}" data-eid="${x.id}">${sub(x, true)}</span>`).join('<span class="comma">,</span>');
    return `<div class="dt-row dt-row2 dt-row-group">${l1}<span class="dt-l2">${l2}</span></div>`;
  }).join('');
}
/** 並んだ記録を key ごとにまとめる（最初に出た順） */
function groupBy(list, key) {
  const m = new Map();
  for (const e of list) {
    const k = key(e);
    if (!m.has(k)) m.set(k, { items: [] });
    m.get(k).items.push(e);
  }
  return [...m.values()];
}
/** 2行目の1件分：ハンドと相手の席をくっつけて（「A♠Q♠vHJ」）。まとめた行でハンドがなければ「なし」 */
const handVs = (e, tag, grouped) => {
  const h = e.cards.length ? handHTML(e.cards) : grouped ? '<span class="dt-nohand">なし</span>' : '';
  return h || tag ? `<span class="dt-hv">${h}${tag ? vtag(tag) : ''}</span>` : '';
};

// RFI：レートごとに見出しを付けて分ける（各行のレート表示はなし）。ポジション・額が同じものを1行に（v58〜）
// iso=true：iso の欄（計測卓の自動の記録。v53〜）。1行目にリンプした人の席（vEP&MP）を出す
function rfiRows(p, iso = false) {
  const list = p.rfi.filter((e) => !!e.iso === iso);
  if (!list.length) return none();
  const hide = !p.dtShow?.[iso ? 'iso' : 'rfi'];
  const sub = (e, grouped) => `${handVs(e, !hide && e.iso && e.vsLimp?.length ? `v${e.vsLimp.join('&')}` : '', grouped)}${!hide && rfiFaced(e) ? `<span class="dt-vs">${esc(rfiVsLabel(e, true))}</span>` : ''}`;
  return splitByRate(list).map((rg) => {
    const groups = groupBy(sortRFI(rg.entries), (e) => `${e.position || ''}|${e.limp ? 'L' : Number(e.amount)}`)
      .map((g) => {
        const e = g.items[0];
        return { ...g, head: e.limp ? '<b>L</b>' : `<b>${fmtRatio(rfiRatio(e))}</b><small>bb</small><span class="dt-amt">${esc(e.amount)}</span>` };
      });
    return `<div class="dt-rate-sub">${esc(rg.label)}</div>` + groupRowsHTML(groups, 'rfi', sub);
  }).join('');
}

/**
 * cc・3cc：チップ額の代わりに相手ポジション（vHJ）を表示。
 * 自分のポジション・額・レートが同じものは1行にまとめ、相手の席を「vHJ,vCO」と並べる（v58〜。v57 までは相手の席も同じものだけ）。
 */
function ccRows(p, three) {
  const list = sortRFI(p.coldcall.filter((e) => !!e.three === three));
  if (!list.length) return none();
  const groups = groupBy(list, (e) => [e.position || '', Number(e.amount), rateLabel(e.rate, true)].join('|'))
    .map((g) => ({ ...g, head: `<b>${fmtRatio(rfiRatio(g.items[0]))}</b><small>bb</small>`, meta: `<span class="dt-meta">${esc(rateLabel(g.items[0].rate))}</span>` }));
  return groupRowsHTML(groups, 'coldcall', (e, grouped) => handVs(e, p.dtShow?.[three ? 'cc3' : 'cc'] && e.villainPos ? `v${e.villainPos}` : '', grouped));
}

/** 2行目のハンドの横の相手の席（vHJ・LJvHJ） */
const vtag = (t) => `<span class="dt-vtag">${esc(t)}</span>`;
/** 3bet の席の表示：自分と相手の両方なら「LJvHJ」、片方だけなら「LJ」「vHJ」 */
const tbSeats = (e) => (e.position && e.villainPos ? `${e.position}v${e.villainPos}` : e.position || (e.villainPos ? `v${e.villainPos}` : ''));
const TB_SIDES = ['IP', 'OOP', 'bvb', 'BB'];
const sideIdx = (e) => { const i = TB_SIDES.indexOf(tbSide(e)); return i < 0 ? 99 : i; };

/**
 * 3bet：IP / OOP / bvb・倍率（または額）・cc・レートが同じものを1行に（v58〜。ユーザー指定）。
 * 2行目のハンドに席「K♠K♣LJvHJ」。まとめ方は帯の「倍率｜額」で切り替え（簡易表示の 3bet の倍率／額と同じ p.tbView）。
 * 倍率でまとめるとき額は、まとめた記録の額がみな同じときだけ出す。額でまとめるときの倍率も同じ
 */
function tbRows(p) {
  if (!p.threebet.length) return none();
  const byAmt = p.tbView === 'amount';
  const list = [...p.threebet].sort((a, b) => sideIdx(a) - sideIdx(b) || (byAmt ? Number(a.amount) - Number(b.amount) : r1(tbRatio(a)) - r1(tbRatio(b))) || a.rate.bb - b.rate.bb || (a.cc || 0) - (b.cc || 0) || newer(a, b));
  const groups = groupBy(list, (e) => [tbSide(e) || '', byAmt ? Number(e.amount) : fmtRatio(tbRatio(e)), Number(e.cc) || 0, rateLabel(e.rate, true)].join('|'))
    .map((g) => {
      const e = g.items[0];
      const sameAmt = g.items.every((x) => Number(x.amount) === Number(e.amount));
      const sameRatio = g.items.every((x) => fmtRatio(tbRatio(x)) === fmtRatio(tbRatio(e)));
      const ratio = `<b>${fmtRatio(tbRatio(e))}</b><small>x</small>`;
      const cc = e.cc > 0 ? `<span class="dt-cc">cc:${e.cc}</span>` : '';
      return {
        ...g,
        pos: tbSide(e) || '-',
        head: byAmt
          ? `<b>${esc(e.amount)}</b>${cc}${sameRatio ? `<span class="dt-amt">${fmtRatio(tbRatio(e))}x</span>` : ''}`
          : `${ratio}${cc}${sameAmt ? `<span class="dt-amt">${esc(e.amount)}</span>` : ''}`,
        meta: `<span class="dt-meta">${esc(rateLabel(e.rate))}</span>`,
      };
    });
  return groupRowsHTML(groups, 'threebet', (e, grouped) => handVs(e, p.dtShow?.tb ? tbSeats(e) : '', grouped));
}
/** 帯の「詳細」：付随情報（相手の席・3bet への対応）の表示切り替え（v58〜。ユーザー指定。初期は出さない）。プレイヤー・枠ごとに保存。記録がない枠には出さない */
const vsToggle = (p, key, has) => {
  if (!has) return '';
  const on = !!p.dtShow?.[key];
  return `<button class="dt-vt ${on ? 'on' : ''}" data-act="dtvs" data-sec="${key}" aria-pressed="${on}" aria-label="相手の席などを${on ? '隠す' : '出す'}">詳細</button>`;
};
/** 3bet の帯の「倍率｜額」（まとめ方の切り替え。v58〜） */
const tbViewSeg = (p) => (p.threebet.length ? `<span class="dt-seg" role="group" aria-label="3betのまとめ方">${[['ratio', '倍率'], ['amount', '額']].map(([v, l]) => `<button class="${(p.tbView === 'amount' ? 'amount' : 'ratio') === v ? 'on' : ''}" data-act="tbview" data-v="${v}">${l}</button>`).join('')}</span>` : '');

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
        ${section({ key: 'rfi', title: 'RFI', body: rfiRows(p), addKind: 'rfi', range: { scene: 'rfi' }, extra: vsToggle(p, 'rfi', p.rfi.some((e) => !e.iso)) })}
        ${p.rfi.some((e) => e.iso) ? section({ key: 'iso', title: 'iso', body: rfiRows(p, true), range: { scene: 'iso' }, extra: vsToggle(p, 'iso', true) }) : ''}
        ${section({ key: 'cc', title: 'cc', body: ccRows(p, false), addKind: 'coldcall', range: { scene: 'vsrfi', kind: 'cc' }, extra: vsToggle(p, 'cc', p.coldcall.some((e) => !e.three)) })}
        ${section({ key: 'cc3', title: '3cc', body: ccRows(p, true), addKind: 'coldcall', three: true, range: { scene: 'vsrfi', kind: '3cc' }, extra: vsToggle(p, 'cc3', p.coldcall.some((e) => e.three)) })}
        ${section({ key: 'tb', title: '3bet', body: tbRows(p), addKind: 'threebet', range: { scene: 'vsrfi', kind: '3bet' }, extra: vsToggle(p, 'tb', p.threebet.length > 0) + tbViewSeg(p) })}
        ${section({ key: 'hh', title: 'HH', body: hhRows(p), hhButtons: true })}
        ${section({ key: 'memo', title: 'メモ', body: textBody(p.memo, '未入力'), textField: 'memo' })}
        <div class="dt-hint">RFI・cc・3cc・3bet・HH はタップで編集、長押しで削除</div>
        <div class="list-pad"></div>
      </div>
    </div>`;
}
