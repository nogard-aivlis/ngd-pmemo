// プレイヤー一覧画面
import { state, isSeated, affName, tagName, findPlayer } from '../store.js';
import { esc, groupByRatio, groupRFI, rfiRatio, tbRatio, dayLabel, rfiFaced, rfiVsLabel } from '../format.js';
import { comboHandHTML } from '../cards.js';
import { icon } from '../icons.js';

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

export function tabsList() {
  return [
    { id: 'all', label: '全て' },
    { id: 'seated', label: '同卓' },
    ...state.affiliations.map((a) => ({ id: 'aff:' + a.id, label: a.name })),
    { id: 'history', label: '履歴' },
  ];
}

export function filtersActive() {
  const s = state.settings;
  return s.seatedOnly || s.tagFilter.length > 0;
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
  if (s.seatedOnly) list = list.filter(isSeated);
  if (s.tagFilter.length) list = list.filter((p) => p.tagIds.some((t) => s.tagFilter.includes(t)));
  list = [...list];
  if (s.sort === 'updated') list.sort((a, b) => b.updatedAt - a.updatedAt);
  else list.sort((a, b) => collator.compare(a.name, b.name));
  return list;
}

/** RFIの1エントリ：被3bet記録があればハンドと「vHJ3 f」を灰色背景でまとめる */
const rfiItemHTML = (e) => rfiFaced(e)
  ? `<span class="vs-chip">${e.cards.length ? comboHandHTML(e.cards) : ''}<span class="vs-txt">${esc(rfiVsLabel(e, false))}</span></span>`
  : comboHandHTML(e.cards);

function statLine(key, groups, rfiStyle = false) {
  if (!groups.length) return '';
  const body = groups
    .map((g) => `<div class="grp"><b class="ratio">${esc(g.label)}</b>${(rfiStyle ? (g.items || []).map(rfiItemHTML) : g.hands.map((h) => comboHandHTML(h))).join('<span class="comma">,</span>')}</div>`)
    .join('');
  return `<div class="stat"><span class="stat-k">${key}</span><div class="stat-v">${body}</div></div>`;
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
      </div>
      <div class="pl-acts">
        ${p.threebet.length ? `<button class="tb-view ${p.tbView === 'amount' ? 'is-amount' : ''}" data-act="tbview" aria-label="3betの表示切り替え"><small>3bet</small>${p.tbView === 'amount' ? '額' : 'x'}</button>` : ''}
        <button class="ic star ${seated ? 'on' : ''}" data-act="seat" aria-label="同卓">${icon.star}</button>
        <button class="ic" data-act="edit" aria-label="編集">${icon.pen}</button>
        <button class="ic" data-act="del" aria-label="削除">${icon.trash}</button>
      </div>
    </div>
    ${affs || tags ? `<div class="chips">${affs}${tags}</div>` : ''}
    ${statLine('RFI', groupRFI(p.rfi), true)}
    ${statLine('BBcc', groupByRatio(p.coldcall.filter((e) => !e.three && e.position === 'BB'), rfiRatio))}
    ${statLine('SBcc', groupByRatio(p.coldcall.filter((e) => !e.three && e.position === 'SB'), rfiRatio))}
    ${statLine('cc', groupByRatio(p.coldcall.filter((e) => !e.three && e.position !== 'BB' && e.position !== 'SB'), rfiRatio))}
    ${statLine('3cc', groupByRatio(p.coldcall.filter((e) => e.three), rfiRatio))}
    ${statLine('3bet', groupByRatio(p.threebet, p.tbView === 'amount' ? (e) => Number(e.amount) : tbRatio, { withCC: true }))}
    ${traits.length ? `<ul class="traits">${traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${memo1 ? `<div class="memo1">${icon.memo}<span>${esc(memo1)}</span></div>` : ''}
    ${marks ? `<span class="pl-marks">${marks}</span>` : ''}
  </article>`;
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
      <button class="ic ${filtersActive() ? 'has-dot' : ''}" data-act="filter" aria-label="表示設定">${icon.sliders}</button>
      <button class="ic" data-act="system" aria-label="システム">${icon.gear}</button>
    </header>
    <nav class="tabs" id="tabs">${tabHTML}</nav>
    <div class="list scroll" id="list">${body}<div class="list-pad"></div></div>
    <button class="fab" data-act="add" aria-label="新規プレイヤー追加">${icon.plus}</button>`;
}
