// プレイヤー一覧画面
import { state, isSeated, affName, tagName, findPlayer, ymd, tbSide } from '../store.js';
import { esc, groupByRatio, groupRFI, splitByRate, rfiRatio, tbRatio, dayLabel, rfiFaced, rfiVsLabel } from '../format.js';
import { comboHandHTML } from '../cards.js';
import { icon } from '../icons.js';
import { backupDue } from '../backupAlert.js';
import { infoButtonHTML } from './info.js';
import { statRates, statText } from '../track.js';

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

export function tabsList() {
  return [
    { id: 'all', label: '全て' },
    { id: 'seated', label: '同卓' },
    ...state.affiliations.map((a) => ({ id: 'aff:' + a.id, label: a.name })),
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
  if (tab === 'seated') list = list.filter(isSeated);
  else if (tab.startsWith('aff:')) {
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

/** RFIの1エントリ：被3bet記録があればハンドと「vHJ3 f」を灰色背景でまとめる */
const rfiItemHTML = (e) => rfiFaced(e)
  ? `<span class="vs-chip">${e.cards.length ? comboHandHTML(e.cards) : ''}<span class="vs-txt">${esc(rfiVsLabel(e, false))}</span></span>`
  : comboHandHTML(e.cards);

// markCol=true：数字の左に「s」マークの列を作り、数字の頭をそろえる
const groupsHTML = (groups, rfiStyle = false, markCol = false) => groups
  .map((g) => `<div class="grp">${markCol ? `<i class="ratio-mark">${esc(g.mark || '')}</i>` : ''}<b class="ratio">${esc(g.label)}</b>${(rfiStyle ? (g.items || []).map(rfiItemHTML) : g.hands.map((h) => comboHandHTML(h))).join('<span class="comma">,</span>')}</div>`)
  .join('');

// 見出し（RFI・BBcc など）を押すと、その場面のレンジ表を開く
const statKey = (key, range) => (range
  ? `<button class="stat-k stat-k-link" data-act="range" data-scene="${range.scene}"${range.pos ? ` data-pos="${range.pos}"` : ''}${range.kind ? ` data-rkind="${range.kind}"` : ''}${range.noBlinds ? ' data-noblinds="1"' : ''} aria-label="${key}のレンジ表">${key}</button>`
  : `<span class="stat-k">${key}</span>`);

function statLine(key, groups, rfiStyle = false, range = null) {
  if (!groups.length) return '';
  return `<div class="stat">${statKey(key, range)}<div class="stat-v">${groupsHTML(groups, rfiStyle)}</div></div>`;
}

/** RFI：レートごとに分けて表示（レートが2種類以上あるときは、レート名の見出しを付ける） */
function rfiStatLine(rfi) {
  rfi = rfi.filter((e) => !e.iso); // iso は別の欄（v53〜）
  if (!rfi.length) return '';
  const byRate = splitByRate(rfi);
  const groups = byRate.map((rg) => ({ rg, gs: groupRFI(rg.entries) }));
  const markCol = groups.some(({ gs }) => gs.some((g) => g.mark)); // SBのオープンがあるときだけ「s」の列を作る
  const body = groups.map(({ rg, gs }) => `${byRate.length > 1 ? `<div class="rate-sub">${esc(rg.label)}</div>` : ''}${groupsHTML(gs, true, markCol)}`).join('');
  return `<div class="stat">${statKey('RFI', { scene: 'rfi' })}<div class="stat-v">${body}</div></div>`;
}

/** iso（計測卓の自動の記録。v53〜）：RFI の下。レートごと・倍率ごと。見出しは iso のレンジ表へ */
function isoStatLine(list) {
  if (!list.length) return '';
  const byRate = splitByRate(list);
  const body = byRate.map((rg) => `${byRate.length > 1 ? `<div class="rate-sub">${esc(rg.label)}</div>` : ''}${groupsHTML(groupByRatio(rg.entries, rfiRatio), true)}`).join('');
  return `<div class="stat">${statKey('iso', { scene: 'iso' })}<div class="stat-v">${body}</div></div>`;
}

/** 3bet：IP → OOP → bvb の順に分けて小見出しを付ける。席から決まらないもの（BB で相手の席なし・席なし）は最後に「?」 */
const TB_SIDES = ['IP', 'OOP', 'bvb', '?'];
function tbStatLine(p) {
  if (!p.threebet.length) return '';
  const ratio = p.tbView === 'amount' ? (e) => Number(e.amount) : tbRatio;
  const sideOf = (e) => { const sd = tbSide(e); return TB_SIDES.includes(sd) ? sd : '?'; };
  const body = TB_SIDES
    .map((sd) => ({ sd, gs: groupByRatio(p.threebet.filter((e) => sideOf(e) === sd), ratio, { withCC: true }) }))
    .filter((x) => x.gs.length)
    .map(({ sd, gs }) => `<div class="rate-sub">${sd}</div>${groupsHTML(gs)}`).join('');
  return `<div class="stat">${statKey('3bet', { scene: 'vsrfi', kind: '3bet' })}<div class="stat-v">${body}</div></div>`;
}

/** 計測卓の数字：VPIP / PFR / 3bet / Ft3（ハンド数）。1ハンドも数えていなければ出さない */
function vpipStatLine(p) {
  const r = statRates(p.stats);
  if (!r.hands) return '';
  return `<div class="stat stat-vpip"><span class="stat-k">VPIP</span><div class="stat-v"><div class="grp"><b class="vp-num">${statText(r)}</b><span class="vp-hands">（${r.hands}ハンド）</span></div></div></div>`;
}

export function playerItemHTML(p, selectedId) {
  const seated = isSeated(p);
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
  <article class="pl ${p.id === selectedId ? 'sel' : ''} ${seated ? 'is-seated' : ''} ${marks ? 'has-marks' : ''}" data-act="open" data-id="${p.id}">
    <div class="pl-head">
      <div class="pl-name-wrap">
        <span class="pl-name">${esc(p.name)}</span>
        <button class="hh-btn" data-act="hh" aria-label="HH自動入力"><span>HH</span></button>
        <button class="quick-add" data-act="add-sec" data-kind="rfi" aria-label="RFIを追加">RFI</button>
        <button class="quick-add" data-act="add-sec" data-kind="coldcall" aria-label="ccを追加">cc</button>
      </div>
      <div class="pl-acts">
        ${p.threebet.length ? `<button class="tb-view ${p.tbView === 'amount' ? 'is-amount' : ''}" data-act="tbview" aria-label="3betの表示切り替え"><small>3bet</small>${p.tbView === 'amount' ? '額' : 'x'}</button>` : ''}
        <button class="ic star ${seated ? 'on' : ''}" data-act="seat" aria-label="同卓">${icon.star}</button>
        <button class="ic" data-act="edit" aria-label="編集">${icon.pen}</button>
        <button class="ic" data-act="del" aria-label="削除">${icon.trash}</button>
      </div>
    </div>
    ${affs || tags ? `<div class="chips">${affs}${tags}</div>` : ''}
    ${vpipStatLine(p)}
    ${rfiStatLine(p.rfi)}
    ${isoStatLine(p.rfi.filter((e) => e.iso))}
    ${statLine('BBcc', groupByRatio(p.coldcall.filter((e) => !e.three && e.position === 'BB'), rfiRatio), false, { scene: 'vsrfi', pos: 'BB' })}
    ${statLine('SBcc', groupByRatio(p.coldcall.filter((e) => !e.three && e.position === 'SB'), rfiRatio), false, { scene: 'vsrfi', pos: 'SB' })}
    ${statLine('cc', groupByRatio(p.coldcall.filter((e) => !e.three && e.position !== 'BB' && e.position !== 'SB'), rfiRatio), false, { scene: 'vsrfi', kind: 'cc', noBlinds: true })}
    ${statLine('3cc', groupByRatio(p.coldcall.filter((e) => e.three), rfiRatio), false, { scene: 'vsrfi', kind: '3cc' })}
    ${tbStatLine(p)}
    ${traits.length ? `<ul class="traits">${traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${memo1 ? `<div class="memo1">${icon.memo}<span>${esc(memo1)}</span></div>` : ''}
    ${marks ? `<span class="pl-marks">${marks}</span>` : ''}
    <button class="pl-range" data-act="ranges" aria-label="レンジ表の一覧">${icon.range}</button>
  </article>`;
}

/** 更新順タブ用：名前の1行だけ（名前・HH・★・ペン・ゴミ箱） */
function compactItemHTML(p, selectedId) {
  const seated = isSeated(p);
  return `
  <article class="pl pl-compact ${p.id === selectedId ? 'sel' : ''} ${seated ? 'is-seated' : ''}" data-act="open" data-id="${p.id}">
    <div class="pl-head">
      <div class="pl-name-wrap">
        <span class="pl-name">${esc(p.name)}</span>
        <button class="hh-btn" data-act="hh" aria-label="HH自動入力"><span>HH</span></button>
      </div>
      <div class="pl-acts">
        <button class="ic star ${seated ? 'on' : ''}" data-act="seat" aria-label="同卓">${icon.star}</button>
        <button class="ic" data-act="edit" aria-label="編集">${icon.pen}</button>
        <button class="ic" data-act="del" aria-label="削除">${icon.trash}</button>
      </div>
    </div>
  </article>`;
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
  if (!byDay.size) return empty('同卓履歴はまだありません', '★をONにすると、その日の履歴に残ります（90日間保存）');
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
    if (list.length) body = list.map((p) => playerItemHTML(p, ui.selectedId)).join('');
    else if (!state.players.length) body = empty('プレイヤーがいません', '右下の＋から追加できます');
    else if (ui.tab === 'seated') body = empty('今日の同卓者はいません', '★をタップすると同卓になります');
    else body = empty('該当するプレイヤーがいません', filtersActive() ? '表示設定の絞り込みを確認してください' : '');
  }

  return `
    <header class="topbar">
      <h1>Players</h1>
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
