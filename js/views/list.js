// プレイヤー一覧画面
import { state, affName, tagName, findPlayer, ymd, businessDay, tbSide, fadeBefore, handsMax, memberAffs } from '../store.js';
import { esc, groupByRatio, groupRFI, splitByRate, rfiRatio, tbRatio, dayLabel, rfiFaced } from '../format.js';
import { comboHandHTML } from '../cards.js';
import { icon } from '../icons.js';
import { backupDue } from '../backupAlert.js';
import { infoButtonHTML } from './info.js';
import { IS_BETA } from '../channel.js';
import { statRates, statText } from '../track.js';

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

export function tabsList() {
  return [
    { id: 'all', label: '全て' },
    // 「同卓」タブは v1.64.0 でなくした（計測卓で座らせる・卓から詳細を開けるため。ユーザー指定）
    ...memberAffs().map((a) => ({ id: 'aff:' + a.id, label: a.name })), // プライベート（店舗だけ）は出さない（v1.64.0〜）
    { id: 'recent', label: '更新順' },
    { id: 'history', label: '履歴' },
  ];
}

export function filtersActive() {
  const s = state.settings;
  return s.tagFilter.length > 0;
}

/** タブ＋表示設定を適用したプレイヤー */
export function visiblePlayers(tab) {
  const s = state.settings;
  let list = state.players;
  if (tab.startsWith('aff:')) {
    const id = tab.slice(4);
    list = list.filter((p) => p.affiliationIds.includes(id));
  }
  if (s.tagFilter.length) list = list.filter((p) => p.tagIds.some((t) => s.tagFilter.includes(t)));
  list = [...list];
  // 更新順タブ：最終更新の新しい順（更新日時がないものは一番下）。ほかのタブは名前順
  if (tab === 'recent') list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0) || collator.compare(a.name, b.name));
  else list.sort((a, b) => collator.compare(a.name, b.name));
  return list;
}

/*
 * 簡易表示（v60〜。ユーザーが案4を選択）：
 *  - 額（倍率）は1行に「L・2.5・3・s3」（s＝SB。回数は出さない。ユーザー指定）
 *  - ハンドは額と結び付けず、その下の1行にまとめる（新しい順）
 *  - RFI で 3bet を受けたものは、ハンドの横に小さく対応（c / f / 4b）。相手の席（vHJ）は出さない
 *  - v62〜：古い記録（システムの「古い記録を薄くする」より前）の額・ハンドは薄く（.ls-old）。
 *    ハンドの行は新しいものからシステムで選んだ数まで（初期 8）、残りは「+N」（「全部」にもできる）
 */
// 1枚の描画の間だけ使う、薄くする境目の時刻（playerItemHTML の頭で決める）
let oldBefore = 0;
const isOld = (at) => !((Number(at) || 0) >= oldBefore);

const bySizeHTML = (groups) => groups
  .map((g) => `<span class="ls-sz${isOld(g.last) ? ' ls-old' : ''}">${g.mark ? `<i>${esc(g.mark)}</i>` : ''}<b class="ratio">${esc(g.label)}</b></span>`)
  .join('<span class="ls-dot">・</span>');

/** 額の行：レートが2つ以上なら行の頭にレート（sub は IP など、見出しを付けたいとき）。行の額がみな古ければ見出しも薄く */
const sizeRowHTML = (groups, sub = '') => `<div class="grp ls-sizes">${sub ? `<span class="ls-sub${groups.every((g) => isOld(g.last)) ? ' ls-old' : ''}">${esc(sub)}</span>` : ''}${bySizeHTML(groups)}</div>`;

/** 3bet を受けた後の対応（簡易表示）：f / c / 4b。cold 4bet を受けたら「c4 f」など（5bet は 5b）。対応がなければ 3b / c4 */
function rfiRespLabel(e) {
  const c4 = e.vsAct === 'c4';
  const act = { f: 'f', c: 'c', r: c4 ? '5b' : '4b' }[e.myAct] || '';
  return c4 ? (act ? `c4 ${act}` : 'c4') : (act || '3b');
}

/** ハンドの行（新しい順）。rfi=true なら 3bet を受けた記録を対応付きの灰色の箱で（ハンドがなくても出す）
 *  同じ表示（同じハンド＋同じ対応。ハンドはスートを問わず、ペア・スーテッド・オフスートで同じ形）は1つにまとめ、
 *  一番新しいものの位置に残す（v61〜。ユーザー指定。並んでいなくてもまとめるのは AI 判断） */
function handsRowHTML(entries, rfi = false) {
  const seen = new Set();
  const items = entries
    .filter((e) => e.cards?.length || (rfi && rfiFaced(e)))
    .sort((a, b) => (b.at || 0) - (a.at || 0))
    .map((e) => ({ e, h: rfi && rfiFaced(e)
      ? `<span class="vs-chip">${e.cards?.length ? comboHandHTML(e.cards) : ''}<span class="vs-txt">${esc(rfiRespLabel(e))}</span></span>`
      : comboHandHTML(e.cards) }))
    .filter(({ h }) => !seen.has(h) && seen.add(h)) // 簡易表示のハンドはスートを出さない形なので、表示の文字で比べる
    .map(({ e, h }) => (isOld(e.at) ? `<span class="ls-old">${h}</span>` : h)); // まとめたものは一番新しい記録で決める
  if (!items.length) return '';
  // 省略（v62〜）：新しいものからシステムで選んだ数。残りの数を「+N」で（全部は詳細で見る）。0＝全部
  const max = handsMax();
  const cut = max > 0 && items.length > max;
  const shown = cut ? items.slice(0, max) : items;
  return `<div class="grp ls-hands">${shown.join('<span class="comma">,</span>')}${cut ? `<span class="ls-more">+${items.length - max}</span>` : ''}</div>`;
}

/** レートごとに額の行を作り、ハンドはまとめて1行（RFI・iso） */
function rateSizesHTML(entries, grouper) {
  const byRate = splitByRate(entries);
  return byRate.map((rg) => sizeRowHTML(grouper(rg.entries), byRate.length > 1 ? rg.label : '')).join('');
}

// 見出し（RFI・cc など）を押すと、その記録の追加画面を開く（v60〜。v59 まではレンジ表。ユーザー指定）
// add：{ kind, three?, pos? }（pos＝自分の席を最初から入れる。v60・v61 の BBcc・SBcc で使っていた。v62 で cc を1つにまとめたので今は使っていない）。add がない見出し（VPIP・iso）は押せない
const statKey = (key, add) => (add
  ? `<button class="stat-k stat-k-link" data-act="add-sec" data-kind="${add.kind}"${add.three ? ' data-three="1"' : ''}${add.pos ? ` data-pos="${add.pos}"` : ''} aria-label="${key}を追加">${key}</button>`
  : `<span class="stat-k">${key}</span>`);

/** cc・3cc：額の1行とハンドの1行 */
function statLine(key, entries, add = null) {
  if (!entries.length) return '';
  return `<div class="stat">${statKey(key, add)}<div class="stat-v">${sizeRowHTML(groupByRatio(entries, rfiRatio))}${handsRowHTML(entries)}</div></div>`;
}

/** cc（v62〜。v61 までは BBcc・SBcc・cc の3つの欄）：1つの欄にまとめ、SB は「s」、BB は「b」を額の左に付ける（RFI の s と同じ形）。
 *  並びは SB・BB 以外 → s → b（それぞれ倍率の小さい順。席の順に合わせた。AI 判断） */
function ccStatLine(list) {
  if (!list.length) return '';
  const by = (f, mark) => groupByRatio(list.filter(f), rfiRatio).map((g) => (mark ? { ...g, mark } : g));
  const groups = [
    ...by((e) => e.position !== 'SB' && e.position !== 'BB'),
    ...by((e) => e.position === 'SB', 's'),
    ...by((e) => e.position === 'BB', 'b'),
  ];
  return `<div class="stat">${statKey('cc', { kind: 'coldcall' })}<div class="stat-v">${sizeRowHTML(groups)}${handsRowHTML(list)}</div></div>`;
}

/** RFI：額はレートごとに1行（レートが2種類以上あるときは行の頭にレート）、ハンドはまとめて1行 */
function rfiStatLine(rfi) {
  rfi = rfi.filter((e) => !e.iso); // iso は別の欄（v53〜）
  if (!rfi.length) return '';
  return `<div class="stat">${statKey('RFI', { kind: 'rfi' })}<div class="stat-v">${rateSizesHTML(rfi, groupRFI)}${handsRowHTML(rfi, true)}</div></div>`;
}

/** iso（計測卓の自動の記録。v53〜）：RFI の下。RFI と同じ形。手動の入力がないので見出しは押せない（v60〜。v59 までは iso のレンジ表） */
function isoStatLine(list) {
  if (!list.length) return '';
  return `<div class="stat">${statKey('iso')}<div class="stat-v">${rateSizesHTML(list, (es) => groupByRatio(es, rfiRatio))}${handsRowHTML(list, true)}</div></div>`;
}

/** 3bet：IP → OOP → bvb の順に1行ずつ（行の頭に IP など）。席から決まらないもの（BB で相手の席なし・席なし）は最後に「?」。ハンドはまとめて1行 */
const TB_SIDES = ['IP', 'OOP', 'bvb', '?'];
function tbStatLine(p) {
  if (!p.threebet.length) return '';
  const ratio = p.tbView === 'amount' ? (e) => Number(e.amount) : tbRatio;
  const sideOf = (e) => { const sd = tbSide(e); return TB_SIDES.includes(sd) ? sd : '?'; };
  const body = TB_SIDES
    .map((sd) => ({ sd, gs: groupByRatio(p.threebet.filter((e) => sideOf(e) === sd), ratio, { withCC: true }) }))
    .filter((x) => x.gs.length)
    .map(({ sd, gs }) => sizeRowHTML(gs, sd)).join('');
  return `<div class="stat">${statKey('3bet', { kind: 'threebet' })}<div class="stat-v">${body}${handsRowHTML(p.threebet)}</div></div>`;
}

/** 計測卓の数字：VPIP / PFR / 3bet / Ft3（ハンド数）。1ハンドも数えていなければ出さない */
function vpipStatLine(p) {
  const r = statRates(p.stats);
  if (!r.hands) return '';
  return `<div class="stat stat-vpip"><span class="stat-k">VPIP</span><div class="stat-v"><div class="grp"><b class="vp-num">${statText(r)}</b><span class="vp-hands">（${r.hands}ハンド）</span></div></div></div>`;
}

// 同卓の★（ボタン・左の線）は v1.64.0 でなくした（ユーザー指定）。今日卓に座ったかは裏で残す（store.js の seatedDay）
export function playerItemHTML(p, selectedId) {
  oldBefore = fadeBefore();
  const affs = p.affiliationIds.map((id) => `<span class="chip chip-aff">${esc(affName(id))}</span>`).join('');
  const tags = state.tags
    .filter((t) => p.tagIds.includes(t.id))
    .map((t) => `<span class="chip chip-tag">${esc(t.name)}</span>`)
    .join('');
  const traits = p.traits.filter((t) => t.trim()).slice(0, 3);
  const memo1 = (p.memo || '').split('\n').find((l) => l.trim()) || '';
  // 枠の右下の印：[M]＝メモあり、[HH]＝HHあり
  const marks = [
    (p.memo || '').trim() ? '<span class="mark" aria-label="メモあり">[M]</span>' : '',
    p.hh.length ? '<span class="mark" aria-label="HHあり">[HH]</span>' : '',
  ].join('');

  return `
  <article class="pl ${p.id === selectedId ? 'sel' : ''} ${marks ? 'has-marks' : ''}" data-act="open" data-id="${p.id}">
    <div class="pl-head">
      <div class="pl-name-wrap">
        <span class="pl-name">${esc(p.name)}</span>
        <span class="pl-name-btns">
          <button class="hh-btn" data-act="hh" aria-label="HH自動入力"><span>HH</span></button>
        </span>
      </div>
      <div class="pl-acts">
        ${p.threebet.length ? `<button class="tb-view ${p.tbView === 'amount' ? 'is-amount' : ''}" data-act="tbview" aria-label="3betの表示切り替え"><small>3bet</small>${p.tbView === 'amount' ? '額' : 'x'}</button>` : ''}
        <button class="ic" data-act="edit" aria-label="編集">${icon.pen}</button>
        <button class="ic" data-act="del" aria-label="削除">${icon.trash}</button>
      </div>
    </div>
    ${affs || tags ? `<div class="chips">${affs}${tags}</div>` : ''}
    ${vpipStatLine(p)}
    ${rfiStatLine(p.rfi)}
    ${isoStatLine(p.rfi.filter((e) => e.iso))}
    ${ccStatLine(p.coldcall.filter((e) => !e.three))}
    ${statLine('3cc', p.coldcall.filter((e) => e.three), { kind: 'coldcall', three: true })}
    ${tbStatLine(p)}
    ${traits.length ? `<ul class="traits">${traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${memo1 ? `<div class="memo1">${icon.memo}<span>${esc(memo1)}</span></div>` : ''}
    ${marks ? `<span class="pl-marks">${marks}</span>` : ''}
    <button class="pl-range" data-act="ranges" aria-label="レンジ表の一覧">${icon.range}</button>
  </article>`;
}

/** 更新順タブ用：名前の1行だけ（名前・HH・ペン・ゴミ箱） */
function compactItemHTML(p, selectedId) {
  return `
  <article class="pl pl-compact ${p.id === selectedId ? 'sel' : ''}" data-act="open" data-id="${p.id}">
    <div class="pl-head">
      <div class="pl-name-wrap">
        <span class="pl-name">${esc(p.name)}</span>
        <button class="hh-btn" data-act="hh" aria-label="HH自動入力"><span>HH</span></button>
      </div>
      <div class="pl-acts">
        <button class="ic" data-act="edit" aria-label="編集">${icon.pen}</button>
        <button class="ic" data-act="del" aria-label="削除">${icon.trash}</button>
      </div>
    </div>
  </article>`;
}

/**
 * 今計測卓に座っている人（一時離席も）を一番上に（v1.64.0〜。同卓タブの代わり。ユーザー指定）
 * 全て・所属のタブ。座っている人は席の番号順、見出し「同卓者」（v1.64.2〜 ユーザー指定）「そのほか」で分ける（AI 判断）。卓に誰もいなければ今まで通り
 */
function tableIds() {
  const t = state.table;
  if (!t || t.day !== businessDay() || !Array.isArray(t.seats)) return [];
  return t.seats.filter((x) => x?.kind === 'player').map((x) => x.id);
}
function withTableFirst(list, item) {
  const ids = tableIds();
  const at = ids.map((id) => list.find((p) => p.id === id)).filter(Boolean);
  if (!at.length) return list.map(item).join('');
  const rest = list.filter((p) => !ids.includes(p.id));
  return `<div class="day-sep pl-sep pl-sep-tk"><span>同卓者</span><em>${at.length}人</em></div>${at.map(item).join('')}`
    + (rest.length ? `<div class="day-sep pl-sep"><span>そのほか</span><em>${rest.length}人</em></div>${rest.map(item).join('')}` : '');
}

/** 更新順：最終更新の日付ごとに区切る（0時で日付が変わる） */
function recentHTML(selectedId) {
  const list = visiblePlayers('recent');
  if (!list.length) return empty(state.players.length ? '該当するプレイヤーがいません' : 'プレイヤーがいません', filtersActive() ? '表示設定の絞り込みを確認してください' : '');
  const groups = [];
  for (const p of list) {
    const day = p.updatedAt ? ymd(new Date(p.updatedAt)) : '';
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.ps.push(p); else groups.push({ day, ps: [p] });
  }
  return groups
    .map((g) => `<div class="day-sep"><span>${g.day ? dayLabel(g.day) : '更新日時なし'}</span><em>${g.ps.length}人</em></div>${g.ps.map((p) => compactItemHTML(p, selectedId)).join('')}`)
    .join('');
}

function historyHTML(selectedId) {
  const byDay = new Map();
  [...state.history]
    .sort((a, b) => (a.day === b.day ? b.at - a.at : a.day < b.day ? 1 : -1))
    .forEach((h) => {
      const p = findPlayer(h.playerId);
      if (!p) return;
      if (!byDay.has(h.day)) byDay.set(h.day, []);
      byDay.get(h.day).push(p);
    });
  if (!byDay.size) return empty('同卓履歴はまだありません', '計測卓に座らせると、その日の履歴に残ります（90日間保存）');
  return [...byDay.entries()]
    .map(([day, ps]) => `<div class="day-sep"><span>${dayLabel(day)}</span><em>${ps.length}人</em></div>${ps.map((p) => playerItemHTML(p, selectedId)).join('')}`)
    .join('');
}

function empty(title, sub = '') {
  return `<div class="empty"><p>${esc(title)}</p>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
}

export function listPaneHTML(ui) {
  const tabs = tabsList();
  if (!tabs.some((t) => t.id === ui.tab)) ui.tab = 'all';
  const tabHTML = tabs
    .map((t) => {
      let n = '';
      if (t.id !== 'history') n = `<em>${visiblePlayers(t.id).length}</em>`;
      return `<button class="tab ${t.id === ui.tab ? 'active' : ''}" data-act="tab" data-tab="${esc(t.id)}">${esc(t.label)}${n}</button>`;
    })
    .join('');

  let body;
  if (ui.tab === 'history') body = historyHTML(ui.selectedId);
  else if (ui.tab === 'recent') body = recentHTML(ui.selectedId);
  else {
    const list = visiblePlayers(ui.tab);
    if (list.length) body = withTableFirst(list, (p) => playerItemHTML(p, ui.selectedId));
    else if (!state.players.length) body = empty('プレイヤーがいません', '右下の＋から追加できます');
    else body = empty('該当するプレイヤーがいません', filtersActive() ? '表示設定の絞り込みを確認してください' : '');
  }

  return `
    <header class="topbar">
      <h1>Players${IS_BETA ? '<span class="beta-badge" aria-label="テスト用アプリ">β</span>' : ''}</h1>
      <button class="ic tk-entry" data-act="table" aria-label="計測卓">${icon.table}</button>
      <span class="topbar-sp"></span>
      ${infoButtonHTML()}
      <button class="ic ${filtersActive() ? 'has-dot' : ''}" data-act="filter" aria-label="表示設定">${icon.sliders}</button>
      <button class="ic ${backupDue() ? 'has-alert' : ''}" data-act="system" aria-label="システム">${icon.gear}</button>
    </header>
    <nav class="tabs" id="tabs">${tabHTML}</nav>
    <div class="list scroll" id="list">${body}<div class="list-pad"></div></div>
    <button class="fab" data-act="add" aria-label="新規プレイヤー追加">${icon.plus}</button>`;
}
