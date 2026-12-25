// 計測卓の画面：卓のまわりに席を並べ、タップでプリフロップの最初のアクションを入れて「次へ」で数える
// 計算と卓の操作は js/track.js
import { state, commit, findPlayer, isSeated, affName, markSize, isPrivAff, isRegAff, isFixedAff } from '../store.js';
import { esc, fmtRatio, rateLabel, compareRate, rakeLines, dayLabel } from '../format.js';
import { cardHTML, comboHandHTML } from '../cards.js';
import { icon, dealerSVG } from '../icons.js';
import { openSheet, toast, confirmDialog, pushLayer, dropLayer } from '../ui.js';
import { splitMarks, splitDetail, ensureTable, layout, actOf, cycleAct, nextHand, undoHand, seatName, UNDO_MAX, sit, sitAnon, leave, setAway, setButton, anonToPlayer, resize, resetTable, statRates, myLabel, isTmp, tmpCount, applyScan, raiseFlow, tableRate, setTableRate, currentHand, handSummary, myName, tableShop, setTableShop, setTableSet, isPrivTable, tableCopyText, tableStatRows, whoOf, findHand, handTargets, cardsConflict, targetLabels, setHandCards } from '../track.js';
import { openCardPicker } from './cardPicker.js';
import { infoButtonHTML } from './info.js';
import { backupDue } from '../backupAlert.js';
import { seatImageBlob } from '../seatImage.js';
import { openEditor } from './editor.js';
import { openRangeList, rfiAllMiniHTML } from './rangeList.js';
import { openRange } from './rangeEditor.js';
import { ALL_POS } from '../range.js';
import { openHHAuto, hhHeld, resumeHH } from './hhAuto.js';
import { chooseImage, scanTableImage, openConfirm, confirmAllSingle, showDetail } from './tableScan.js';
import { shopList, setsOf, setRowHTML, openRakeSetForm, addShop } from './rakeSets.js';
import { openRateForm } from './hhEditor.js';

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

const ACT_TEXT = { r: 'R', c: 'C', f: 'F', x: 'X' };
const SEAT_W = 76, SEAT_H = 48; // 席の大きさ（CSS の .tk-seat と同じ）
const COINS = { SB: 1, BB: 2, STR: 4 };

/** 名前の先頭2文字（自分は「自分」、名前なしは「？」。スクショから読んだ名前があればその先頭2文字） */
const shortName = (s) => (s.kind === 'me' ? '自分' : [...seatName(s)].slice(0, 2).join(''));

/** 仮の席の印：候補1人＝仮、2人以上＝N人、なし＝未登録、読めなかった＝？ */
function tmpBadge(t, s) {
  if (!isTmp(t, s)) return '';
  const m = t.anons[s.aid].tmp;
  const n = m.cands.length;
  const txt = m.unread ? '？' : n === 1 ? '仮' : n > 1 ? `${n}人` : '未登録';
  return `<span class="tk-tmp-tag">${txt}</span>`;
}

/** 分割マーカー（v55〜）：プレイヤーだけ。今の卓のレートの記録で判定。位置は layout で決める（D・コイン・札などに重ならないところ） */
function marksHTML(t, s) {
  if (s?.kind !== 'player') return '';
  const m = splitMarks(findPlayer(s.id), tableRate(t));
  return m.length ? `<span class="tk-mk" aria-label="分割あり ${m.join('・')}">${m.map((c) => `<i class="tk-mk-${c}">${c}</i>`).join('')}</span>` : '';
}

function seatHTML(t, i, L) {
  const s = t.seats[i];
  const no = `<i class="tk-no">${i + 1}</i>`;
  const tmp = isTmp(t, s) ? 'is-tmp' : '';
  if (!s) return `<button class="tk-seat is-empty" data-seat="${i}">${no}<span>空席 ＋</span></button>`;
  if (s.away) {
    return `<button class="tk-seat is-away ${s.kind === 'me' ? 'is-me' : ''} ${tmp}" data-seat="${i}">
      <span class="tk-r1">${no}<b>${esc(shortName(s))}</b></span><span class="tk-r2"><em class="tk-pos"></em><span class="tk-act tk-a-away">離席</span></span>${tmpBadge(t, s)}${marksHTML(t, s)}</button>`;
  }
  const pos = L.labels[i] || '';
  const a = L.ok ? actOf(t, i, L) : null;
  return `<button class="tk-seat ${a ? `tk-s-${a}` : ''} ${s.kind === 'me' ? 'is-me' : ''} ${tmp}" data-seat="${i}">
    <span class="tk-r1">${no}<b>${esc(shortName(s))}</b></span>
    <span class="tk-r2"><em class="tk-pos">${esc(pos)}</em>${a ? `<span class="tk-act tk-a-${a}">${ACT_TEXT[a]}</span>` : ''}</span>
    ${tmpBadge(t, s)}${marksHTML(t, s)}
  </button>`;
}

// ---------- 追加入力（raise した人の額・3bet を受けた後のアクション） ----------
/**
 * 札を出す席：オープン・3bet・cold 4bet した人（額）。オープンした人は 3bet（cold 4bet）されたらその後のアクションも
 * [{ seat, role:'オープン額'|'3bet 額'|'4bet 額', resp:'3'|'c4'|null, vs:相手の席 }]
 */
// プライベート卓（v1.64.0〜。ユーザー指定）：額は聞かない。3bet（cold 4bet）を受けたオープンの人の対応だけ（noAmt）
function pillNeeds(t, L) {
  if (!L.ok) return [];
  const f = raiseFlow(t, L);
  const out = [];
  const add = (i, role, resp = null, vs = null) => { if (i != null && t.seats[i]) out.push({ seat: i, role, resp, vs }); };
  if (isPrivTable(t)) {
    if (f.three != null) add(f.open, '', f.four != null ? 'c4' : '3', f.four ?? f.three);
    out.forEach((n) => { n.noAmt = true; });
    return out;
  }
  add(f.open, 'オープン額', f.four != null ? 'c4' : f.three != null ? '3' : null, f.four ?? f.three);
  add(f.three, '3bet 額');
  add(f.four, '4bet 額');
  return out;
}
const respLabel = (need) => (need.resp === 'c4' ? 'cold 4bet' : '3bet');
const respText = (need, a) => ({ f: 'fold', c: 'call', r: need.resp === 'c4' ? '5bet' : '4bet' }[a]);
const bbText = (amt, rate) => (amt && rate?.bb ? `${fmtRatio(amt / rate.bb)}bb` : '');
function pillHTML(t, need, rate, on) {
  const amt = Number(t.amts[need.seat]) || 0;
  const resp = t.resp[need.seat];
  const a = need.noAmt ? '' : amt ? amt.toLocaleString() : '額 ?'; // 入れた額そのまま（v46〜。bb の倍率は数字入力の中に出す）
  const b = need.resp ? (resp ? `${respLabel(need)}→${respText(need, resp)}` : `${respLabel(need)}に ?`) : '';
  const done = (need.noAmt || amt) && (!need.resp || resp);
  return `<button class="tk-pill ${done ? 'is-done' : ''} ${on ? 'is-on' : ''}" data-pill="${need.seat}">${esc([a, b].filter(Boolean).join('・'))}</button>`;
}
const PAD_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '00', '0', 'del'];

// 開いている計測卓を閉じる関数（2画面表示で、左の一覧からプレイヤーを開いたときに閉じる）
let closeCurrent = null;
let relayoutCurrent = null; // 開いている卓の置き直し（マーカーの大きさを変えたとき）
let redrawCurrent = null;   // 開いている卓の描き直し（HH 入力を保留したとき）

/** マーカーの大きさを画面に反映する（CSS の --tk-mk）。卓が開いていれば置き場所も決め直す */
export function applyMarkSize() {
  document.documentElement.style.setProperty('--tk-mk', `${markSize()}px`);
  relayoutCurrent?.();
}
let scanCurrent = null; // 開いている卓で画像を読み取る関数
export const isTableOpen = () => !!closeCurrent;
export function closeTable() { closeCurrent?.(); }

/**
 * onToggle：開いた・閉じたときに呼ぶ（2画面表示の左側を1画面の動きに切り替えるため）
 * scan：開いたらすぐ読み取る画像（共有メニューから受け取ったとき）
 */
// ---------- 卓から開くシート（2画面表示では右側＝卓の上に出す：.tk-side） ----------
/**
 * 一覧から1つ選ぶシート。rows：[{ v, label, sub?, cls? } | { sep: '見出し' }]。選んだら onPick(v)
 */
/**
 * 席のメニューなどのシートの中身（v1.65.3〜 インフォメーションの見本でも使うので切り出した）
 * onTitle などは「あるかどうか」だけを見る
 */
export function pickSheetHTML({ title, sub = '', head = '', hint = '', rows, onTitle = null, onEdit = null, onRange = null, onCards = null, onImage = null }) {
  // onTitle：名前を押すと詳細へ（v56〜。メニューは閉じない）
  const name = (onTitle ? `<button class="tk-m-name" data-act="title" aria-label="${esc(title)} の詳細を見る">${esc(title)}${icon.chevron}</button>` : esc(title))
    // 名前の右：ハンドを記録の欄（v56〜。ユーザー指定）
    + (onCards ? `<button class="tk-m-cards" data-act="t-cards" aria-label="ハンドを記録">${cardHTML(null)}${cardHTML(null)}</button>` : '');
  // 右上：画像で保存（v57〜）・レンジ表・編集（v56〜。プレイヤーだけ）
  // 小さな統合レンジ表が出ているときは、それを押せばレンジ表へ行けるので格子のアイコンは出さない（v1.65.0〜。ユーザー指定）
  const range = onRange && !head.includes('data-act="t-rg-all"');
  const tools = onEdit || range || onImage ? `<div class="tk-m-tools">
      ${onImage ? `<button class="tk-m-tool" data-act="t-image" aria-label="画像で保存">${icon.image}</button>` : ''}
      ${range ? `<button class="tk-m-tool" data-act="t-range" aria-label="レンジ表">${icon.range}</button>` : ''}
      ${onEdit ? `<button class="tk-m-tool" data-act="t-edit" aria-label="編集">${icon.pen}</button>` : ''}</div>` : '';
  return `
    <div class="sheet-grip"></div>
    <div class="tk-m-headrow"><h2 class="sheet-title">${name}${sub ? `<small class="tk-m-sub">${esc(sub)}</small>` : ''}</h2>${tools}</div>
    ${head}
    ${hint ? `<small class="hint tk-m-hint">${esc(hint)}</small>` : ''}
    <div class="pick-list tk-m-list">
      ${rows.map((r) => (r.sep != null
        ? `<div class="tk-m-sep">${esc(r.sep)}</div>`
        : `<button class="pick-row tk-m-row ${r.cls || ''}" data-v="${esc(r.v)}"><span class="pick-name">${r.html ?? esc(r.label)}</span>${r.sub ? `<span class="pp-aff">${esc(r.sub)}</span>` : ''}</button>`)).join('')}
    </div>
    <button class="btn btn-block" data-act="close">やめる</button>`;
}

function pickSheet({ title, sub = '', head = '', hint = '', rows, onPick, onTitle = null, onEdit = null, onRange = null, onRangeAll = null, onCards = null, onImage = null }) {
  openSheet({
    cls: 'tk-side',
    render(el, close) {
      el.innerHTML = pickSheetHTML({ title, sub, head, hint, rows, onTitle, onEdit, onRange, onCards, onImage });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="close"]')) { close(); return; }
        if (e.target.closest('[data-act="title"]')) { onTitle?.(); return; }
        if (e.target.closest('[data-act="t-range"]')) { onRange?.(); return; }
        if (e.target.closest('[data-act="t-rg-all"]')) { onRangeAll?.(); return; } // 小さな統合レンジ表（メニューは開いたまま）
        if (e.target.closest('[data-act="t-image"]')) { onImage?.(); return; } // メニューは開いたまま
        if (e.target.closest('[data-act="t-cards"]')) { close(); onCards?.(); return; }
        if (e.target.closest('[data-act="t-edit"]')) { close(); onEdit?.(); return; } // 編集で中身が変わるのでメニューは閉じる
        const b = e.target.closest('[data-v]');
        if (!b) return;
        close();
        onPick(b.dataset.v);
      });
    },
  });
}

/**
 * 店舗・レート・レーキのシート（v52〜。卓の中央の店舗・レートから開く）
 * 店舗を選ぶとすぐ卓の店舗になり（座っている人に所属を足す）、その店舗の組が出る。組を押すとレートとレーキが卓に入る。
 * 店舗がなければレートだけ選べる。onChange：卓を保存して描き直す、say：卓のメッセージ
 */
function shopSheet({ onChange, say }) {
  const added = (n, sh) => { if (n && sh) say(`${n}人に所属「${sh.aff.name}」を足しました`); };
  openSheet({
    cls: 'tk-side',
    render(el, close) {
      const draw = () => {
        const t = ensureTable();
        const sh = tableShop(t);
        const rate = tableRate(t);
        const same = (r) => rate && +r.sb === +rate.sb && +r.bb === +rate.bb && +(r.ante || 0) === +(rate.ante || 0);
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <h2 class="sheet-title">店舗・レート・レーキ<small class="tk-m-sub">計測卓</small></h2>
          <div class="rk-lbl">店舗</div>
          <div class="chips chips-pick rk-chips">
            ${shopList().map((a) => `<button class="chip chip-toggle ${sh?.aff.id === a.id ? 'on' : ''}" data-act="shop" data-id="${a.id}">${esc(a.name)}</button>`).join('')}
            <button class="chip chip-toggle chip-add" data-act="shop-new">＋ 新しい店舗</button>
          </div>
          ${sh && isPrivAff(sh.aff) ? `
            <div class="dt-none rk-priv">プライベートは額を聞かないので、レート・レーキはありません</div>` : sh ? `
            <div class="rk-lbl">レート・レーキ（押すと卓に入る）</div>
            <div class="rk-list">${setsOf(sh.aff.id).map((e) => setRowHTML(e, { on: sh.set?.id === e.id, act: 'pick-set', mark: true })).join('') || '<div class="dt-none">まだ組がありません</div>'}</div>
            <button class="btn btn-block rk-add" data-act="set-add">＋ ${esc(sh.aff.name)} の組を追加</button>` : `
            <div class="rk-lbl">レート（店舗を選ばずにレートだけ決める）</div>
            <div class="rk-list">${[...state.rates].sort(compareRate).map((r) => `<div class="rk-row ${same(r) ? 'on' : ''}"><button class="rk-main" data-act="pick-rate" data-id="${r.id}"><span class="rk-mark">${same(r) ? '●' : ''}</span><b class="rk-rate">${esc(rateLabel(r, true))}</b></button></div>`).join('')}</div>
            <button class="btn btn-block rk-add" data-act="rate-new">＋ レートを追加</button>`}
          ${sh && isPrivAff(sh.aff) ? '' : '<small class="hint rk-hint">レートは記録と HH 入力に使います。ほかの入力の「次からのレート」も同じになります</small>'}
          <div class="rk-btns">
            ${sh ? '<button class="btn" data-act="shop-off">店舗を外す</button>' : ''}
            <button class="btn" data-act="close">閉じる</button>
          </div>`;
      };
      draw();
      const pickShop = (id) => {
        const t = ensureTable();
        const n = setTableShop(t, id);
        onChange();
        added(n, tableShop(t));
        // プライベートはレート・レーキを選ばないので、選んだらすぐ閉じる（v1.65.2〜。AI 判断）
        if (isPrivTable(t)) close(); else draw();
      };
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const t = ensureTable();
        switch (b.dataset.act) {
          case 'close': close(); break;
          case 'shop': pickShop(b.dataset.id); break;
          case 'shop-new': { const a = await addShop({ cls: 'tk-side' }); if (a) pickShop(a.id); break; }
          case 'shop-off': setTableShop(t, null); onChange(); draw(); break;
          case 'pick-set': {
            const n = setTableSet(t, b.dataset.id);
            onChange();
            close();
            added(n, tableShop(t));
            break;
          }
          case 'set-edit': {
            const set = state.rakeSets.find((x) => x.id === b.dataset.id);
            if (!set) break;
            const done = () => {
              // 卓で選んでいる組を直したら、レートも合わせ直す
              const tt = ensureTable();
              if (tt.shop?.setId === set.id && state.rakeSets.some((x) => x.id === set.id)) added(setTableSet(tt, set.id), tableShop(tt));
              onChange();
              draw();
            };
            openRakeSetForm({ set, cls: 'tk-side', onSaved: done, onDeleted: done });
            break;
          }
          case 'set-add': {
            const sh = tableShop(t);
            openRakeSetForm({
              affId: sh?.aff.id, cls: 'tk-side',
              onSaved: (set) => { const tt = ensureTable(); const n = setTableSet(tt, set.id); onChange(); close(); added(n, tableShop(tt)); },
            });
            break;
          }
          case 'pick-rate': {
            const r = state.rates.find((x) => x.id === b.dataset.id);
            if (r) { setTableRate(t, r); onChange(); }
            close();
            break;
          }
          case 'rate-new':
            openRateForm((r) => { setTableRate(ensureTable(), r); onChange(); close(); }, { cls: 'tk-side' });
            break;
        }
      });
    },
  });
}

/** 卓から新しく登録するときに最初から入れる所属（卓の店舗。プライベートは所属に付けないので入れない。v1.64.0〜） */
const shopPreset = (t) => { const sh = tableShop(t); return sh && !isPrivAff(sh.aff) ? sh.aff.id : null; };

/** 卓の中央の店舗・レーキ（v52〜）。店舗が未設定なら「店舗 ?」、レーキが未設定なら「レーキ ?」（黄色の点線） */
export function shopHTML(t) {
  const sh = tableShop(t);
  if (!sh) return '<button class="tk-shop is-unset" data-act="shop" aria-label="店舗・レーキを決める"><span class="tk-q">店舗 ?</span></button>';
  const lines = sh.set ? rakeLines(sh.set.rake) : [];
  // プライベートはレーキがないことが多いので「レーキ ?」を出さない（v1.64.0〜。AI 判断）
  const q = isPrivAff(sh.aff) ? '' : '<span class="tk-q">レーキ ?</span>';
  return `<button class="tk-shop" data-act="shop" aria-label="店舗・レーキを変える"><b>${esc(sh.aff.name)}</b>${lines.length ? lines.map((l) => `<span>${esc(l)}</span>`).join('') : q}</button>`;
}

/** 長押しの詳細：VPIP・PFR・3bet・Ft3・ハンド数。割合の下に分子/分母（v54〜。ユーザー指定） */
export const statsHead = (stats) => {
  const r = statRates(stats);
  const f = (x) => (x == null ? '-' : x);
  const box = (v, label, a, b) => `<div><b>${f(v)}</b><em class="tk-st-frac">${b ? `${a}/${b}` : '-'}</em><small>${label}</small></div>`;
  return `<div class="tk-st">
    ${box(r.vpip, 'VPIP', r.v, r.h)}${box(r.pfr, 'PFR', r.p, r.h)}
    ${box(r.tb, '3bet', r.t, r.to)}${box(r.ft3, 'Ft3', r.ff, r.fo)}<div><b>${r.hands}</b><em class="tk-st-frac">&nbsp;</em><small>ハンド</small></div></div>`;
};
/** 長押しの詳細：所属・タグ・特徴（v55〜。ユーザー指定・B 案。プレイヤーだけ）。右に RFI の統合レンジ表の小さな図（v60〜） */
export const profileHead = (s) => {
  if (s?.kind !== 'player') return '';
  const p = findPlayer(s.id);
  if (!p) return '';
  const info = profileInfo(p);
  const rg = rfiAllMiniHTML(p, { act: 't-rg-all', cls: 'tk-m-rg' }); // RFI の統合レンジ表の小さな図（v60〜。ユーザー指定・A 案。押すと統合レンジ表）
  return rg ? `<div class="tk-m-prof"><div class="tk-m-prof-l">${info}</div>${rg}</div>` : info;
};
const profileInfo = (p) => {
  const chips = [
    ...p.affiliationIds.map((id) => `<span class="chip chip-aff">${esc(affName(id))}</span>`),
    ...state.tags.filter((tg) => p.tagIds.includes(tg.id)).map((tg) => `<span class="chip chip-tag">${esc(tg.name)}</span>`),
  ].join('');
  const traits = (p.traits || []).filter((x) => x.trim());
  return `${chips ? `<div class="chips tk-m-chips">${chips}</div>` : ''}${traits.length ? `<ul class="traits tk-m-traits">${traits.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
};
/** 分割の例（v57〜。ユーザー指定・A 案）：R は RFI 全部（ポジションで分けない）、3bet は IP・OOP・bvb ごとに、サイズとハンド（簡易表示と同じ短い形）。今の卓のレートの記録だけ */
export const splitHead = (t, s) => {
  if (s?.kind !== 'player') return '';
  const d = splitDetail(findPlayer(s.id), tableRate(t));
  if (!d.length) return '';
  return `<div class="tk-sp">${d.map((x) => `<div class="tk-sp-item"><div class="tk-sp-h"><i class="tk-mk-${x.mark}">${x.mark}</i>${esc(x.label)}</div>${x.groups.map((g) => `<div class="tk-sp-g"><em>${esc(g.mark)}</em><b>${esc(g.size)}</b><span class="tk-sp-hands">${g.hands.map((h) => comboHandHTML(h)).join('') || '<small>ハンドなし</small>'}</span></div>`).join('')}</div>`).join('')}</div>`;
};
/**
 * 席のメニューの情報を画像にする（v57〜。ユーザー指定）：名前・日時と店舗・レート・所属とタグ・特徴・分割の例・数字。
 * 共有メニューを開く（写真に保存・Discord など）。使えない端末ではダウンロード（レンジ表の画像と同じ）
 */
async function shareSeatImage(t, s) {
  const p = findPlayer(s.id);
  if (!p) return;
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const r = tableRate(t), sh = tableShop(t);
  const st = statRates(p.stats || {});
  const f = (x) => (x == null ? '-' : String(x));
  const frac = (a, b) => (b ? `${a}/${b}` : '-');
  let blob = null;
  try {
    blob = await seatImageBlob({
      name: p.name,
      when: `${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${pad(now.getMinutes())}`,
      where: [sh?.aff.name, r && !isPrivTable(t) ? rateLabel(r) : null].filter(Boolean).join(' '), // プライベートはレートなし（v1.65.2〜。AI 判断）
      chips: [
        ...p.affiliationIds.map((id) => ({ text: affName(id), aff: true })),
        ...state.tags.filter((tg) => p.tagIds.includes(tg.id)).map((tg) => ({ text: tg.name, aff: false })),
      ],
      traits: (p.traits || []).filter((x) => x.trim()),
      splits: splitDetail(p, r),
      stats: [
        { v: f(st.vpip), frac: frac(st.v, st.h), label: 'VPIP' }, { v: f(st.pfr), frac: frac(st.p, st.h), label: 'PFR' },
        { v: f(st.tb), frac: frac(st.t, st.to), label: '3bet' }, { v: f(st.ft3), frac: frac(st.ff, st.fo), label: 'Ft3' },
        { v: String(st.hands), frac: '', label: 'ハンド' },
      ],
    });
  } catch { blob = null; }
  if (!blob) { toast('画像を作れませんでした'); return; }
  const fname = `player_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.png`;
  const file = new File([blob], fname, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: p.name });
    } catch (err) {
      if (err?.name !== 'AbortError') toast('共有できませんでした');
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('画像を保存しました');
}
const statsOfSeat = (t, s) => (s.kind === 'me' ? state.me.stats : s.kind === 'anon' ? t.anons[s.aid]?.stats : findPlayer(s.id)?.stats) || {};
const fullName = (s) => {
  if (s.kind === 'me') return myLabel();
  if (s.kind !== 'anon') return seatName(s);
  const a = state.table?.anons?.[s.aid];
  if (a?.tmp) return a.tmp.unread ? '仮（名前を読めませんでした）' : `仮：${a.tmp.text}`;
  return a?.name ? `名前なし（${a.name}）` : '名前なし';
};

/**
 * HH を入力するハンドのリスト（v47〜。ユーザー指定）：入力中のハンド（「今」）、「次へ」で残したハンド（新しい順に 1・2…。5個まで）、任意入力。
 * 各行はシチュエーション・オリジナル・コーラー（c 席番号と名前。入り切らなければ席番号だけ）。フロップまで行っていないハンドは押せない
 */
function openHHList(t) {
  handListSheet(t, {
    title: 'HH を入力するハンド',
    free: true,
    onPick: (u) => openHHAuto({ table: true, hand: u, onHeld: () => redrawCurrent?.() }),
  });
}

/**
 * ハンドのリスト（HH 入力と、席の長押しのハンドの記録で共通。v56〜）
 * free：一番下に「任意入力」（押すと onPick(null)）。enabled(u, sm)：押せるか（なければフロップまで行ったハンド）。
 * note(u, sm)：2行目を差し替える文字（なければコーラー）
 */
function handListSheet(t, { title, free = false, enabled = null, note = null, hint = '', onPick }) {
  const items = [];
  const now = currentHand(t);
  if (now) items.push({ no: '今', u: now });
  [...t.undo].reverse().forEach((u, k) => items.push({ no: String(k + 1), u }));
  const nm = (w) => {
    if (w?.kind === 'me') return myName();
    if (w?.kind === 'anon') return state.table?.anons?.[w.aid]?.name || '名前なし';
    return findPlayer(w?.id)?.name || '';
  };
  const origName = (r) => (r.who?.kind === 'anon' && !state.table?.anons?.[r.who.aid]?.name ? `名前なし（${r.seat + 1}番）` : r.who?.kind === 'me' ? myLabel() : nm(r.who));
  const rowHTML = (it, i) => {
    const sm = handSummary(it.u);
    const sit = sm.situation ? sm.situation + (sm.callers?.length >= 2 ? 'm' : '') + (it.u.straddle ? 's' : '') : '—';
    const l1 = sm.orig ? `<b>${esc(sit)}</b><span>オリジナル ${esc(origName(sm.orig))}</span>` : `<b>${esc(sit)}</b>`;
    let l2 = 'フロップなし', short = '';
    if (sm.flop) {
      if (!sm.callers) l2 = 'c ?';
      else { l2 = 'c ' + sm.callers.map((r) => `${r.seat + 1}番 ${nm(r.who)}`).join('・'); short = `c ${sm.callers.map((r) => r.seat + 1).join('・')}番`; }
    }
    if (note) { l2 = note(it.u, sm); short = ''; }
    const on = enabled ? enabled(it.u, sm) : sm.flop;
    return `<button class="hl-row ${it.u.cur ? 'is-cur' : ''}" data-hl="${i}" ${on ? '' : 'disabled'}>
      <b class="hl-no">${esc(it.no)}</b><span class="hl-l1">${l1}</span>
      <small class="hl-l2"${short ? ` data-short="${esc(short)}"` : ''}>${esc(l2)}</small></button>`;
  };
  openSheet({
    cls: 'tk-side hl-sheet',
    render(el, close) {
      el.innerHTML = `
        <div class="sheet-grip"></div>
        <h2 class="sheet-title">${esc(title)}</h2>
        ${items.length ? (hint ? `<small class="hint tk-m-hint">${esc(hint)}</small>` : '') : '<small class="hint tk-m-hint">「次へ」を押したハンドがまだありません</small>'}
        <div class="hl-list">${items.map(rowHTML).join('')}
          ${free ? '<button class="hl-free" data-hl="free">任意入力（卓の人全員から選ぶ）</button>' : ''}</div>
        <button class="btn btn-block" data-act="close">やめる</button>`;
      // コーラーが入り切らなければ席番号だけにする
      requestAnimationFrame(() => el.querySelectorAll('.hl-l2[data-short]').forEach((x) => { if (x.scrollWidth > x.clientWidth + 1) x.textContent = x.dataset.short; }));
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="close"]')) { close(); return; }
        const b = e.target.closest('[data-hl]');
        if (!b || b.disabled) return;
        close();
        onPick(b.dataset.hl === 'free' ? null : items[Number(b.dataset.hl)].u);
      });
    },
  });
}

/** 卓に座っていないプレイヤー（seatedOnly：今日の同卓者だけ） */
function freePlayers(t, seatedOnly) {
  const at = new Set(t.seats.filter((s) => s?.kind === 'player').map((s) => s.id));
  return state.players.filter((p) => !at.has(p.id) && (!seatedOnly || isSeated(p))).sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * 座らせるプレイヤーを選ぶシート（v1.64.0〜。ユーザー指定）のタブと中身：タブ「全て」「所属…」「REG」「履歴」。v1.66.1〜 空席のメニューでも使う（playerTabs）
 * 所属のタブ＝プライベート・REG 以外の所属全部（レーキの組がなくても出す。v1.64.2〜 ユーザー指定。v1.64.1 は組がある所属だけだった）。
 * 並びは所属の順、REG は所属の後。最初は今の卓の店舗のタブ（なければ全て。AI 判断）
 * 履歴＝一覧の履歴タブと同じ記録（計測卓に座らせた日。90日分）を新しい日付から。cands：選べるプレイヤー、onPick('p:id')
 */
function playerTabs(t, cands, today = []) {
  const sh = tableShop(t);
  const shops = state.affiliations.filter((a) => !isFixedAff(a));
  const reg = state.affiliations.find(isRegAff);
  const tabs = [{ id: 'all', label: '全て' }, ...shops.map((a) => ({ id: `aff:${a.id}`, label: a.name })), ...(reg ? [{ id: `aff:${reg.id}`, label: reg.name }] : []), { id: 'hist', label: '履歴' }];
  let tab = sh && tabs.some((x) => x.id === `aff:${sh.aff.id}`) ? `aff:${sh.aff.id}` : 'all';
  const ids = new Set(cands.map((p) => p.id));
  const rowHTML = (p) => `<button class="pick-row tk-m-row" data-v="p:${esc(p.id)}"><span class="pick-name">${esc(p.name)}</span><span class="pp-aff">${esc(p.affiliationIds.map(affName).join('・'))}</span></button>`;
  const none = (msg) => `<div class="hint pick-empty">${msg}</div>`;
  const body = () => {
    if (tab === 'hist') {
      const byDay = new Map();
      const hist = [...state.history].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : (b.at || 0) - (a.at || 0)));
      for (const h of hist) {
        if (!ids.has(h.playerId)) continue;
        if (!byDay.has(h.day)) byDay.set(h.day, []);
        const arr = byDay.get(h.day);
        if (!arr.includes(h.playerId)) arr.push(h.playerId);
      }
      if (!byDay.size) return none('履歴がありません');
      return [...byDay].map(([day, pids]) => `<div class="tk-m-sep">${esc(dayLabel(day))}</div>${pids.map((id) => rowHTML(findPlayer(id))).join('')}`).join('');
    }
    // 今日この卓に座った人（今は座っていない人）はどのタブでも一番上に（空席のメニュー。v1.66.1〜。履歴のタブは日付ごとに出るので除く。AI 判断）
    const tIds = new Set(today.map((p) => p.id));
    const list = (tab === 'all' ? cands : cands.filter((p) => p.affiliationIds.includes(tab.slice(4)))).filter((p) => !tIds.has(p.id));
    if (!today.length) return list.length ? list.map(rowHTML).join('') : none('該当するプレイヤーがいません');
    return `<div class="tk-m-sep">今日この卓に座った人</div>${today.map(rowHTML).join('')}`
      + (list.length ? `<div class="tk-m-sep">${esc(tabs.find((x) => x.id === tab)?.label || '')}</div>${list.map(rowHTML).join('')}` : '');
  };
  const tabsHTML = (cls = '') => `<nav class="tabs tk-pp-tabs ${cls}">${tabs.map((x) => `<button class="tab ${x.id === tab ? 'active' : ''}" data-tab="${esc(x.id)}">${esc(x.label)}</button>`).join('')}</nav>`;
  return { body, tabsHTML, setTab: (id) => { tab = id; } };
}

function pickPlayerSheet(t, { title, sub = '', hint = '', cands, onPick }) {
  const pt = playerTabs(t, cands);
  openSheet({
    cls: 'tk-side',
    render(el, close) {
      const draw = () => {
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <div class="tk-m-headrow"><h2 class="sheet-title">${esc(title)}${sub ? `<small class="tk-m-sub">${esc(sub)}</small>` : ''}</h2></div>
          ${hint ? `<small class="hint tk-m-hint">${esc(hint)}</small>` : ''}
          ${pt.tabsHTML()}
          <div class="pick-list tk-m-list tk-pp-list">${pt.body()}</div>
          <button class="btn btn-block" data-act="close">やめる</button>`;
        el.querySelector('.tk-pp-tabs .tab.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      };
      draw();
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="close"]')) { close(); return; }
        const tb = e.target.closest('[data-tab]');
        if (tb) { pt.setTab(tb.dataset.tab); draw(); return; }
        const b = e.target.closest('[data-v]');
        if (!b) return;
        close();
        onPick(b.dataset.v);
      });
    },
  });
}

/**
 * 空席のメニュー（v1.66.1〜。ユーザー指定・A 案）：座らせる人のボタン（自分・名前なし・新規登録）、タブ付きのプレイヤー一覧、
 * ボタンの行を1枚に。どこまでがボタンか分かるよう、それぞれ枠で囲む。「やめる」はなし（シートの外を押すと閉じる。ユーザー指定）
 * onPick：'me' | 'anon' | 'new' | 'button' | 'p:id'
 */
function emptySeatSheet(t, i, onPick) {
  const pt = playerTabs(t, freePlayers(t, false), freePlayers(t, true));
  const hasMe = t.seats.some((x) => x?.kind === 'me');
  const act = (v, label, cls = '') => `<button class="tk-m-row tk-es-act ${cls}" data-v="${v}"><span class="pick-name">${esc(label)}</span></button>`;
  openSheet({
    cls: 'tk-side',
    render(el, close) {
      const draw = () => {
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <div class="tk-m-headrow tk-es-head"><h2 class="sheet-title">${i + 1}番の席<small class="tk-m-sub">空席</small></h2><span class="tk-es-lead">座らせるプレイヤーを選んでください</span></div>
          <div class="tk-es-acts">${hasMe ? '' : act('me', myLabel(), 'tk-m-me')}${act('anon', '名前なし')}${act('new', '＋ 新規登録')}</div>
          <div class="tk-es-box">
            ${pt.tabsHTML('tk-es-tabs')}
            <div class="pick-list tk-m-list tk-pp-list tk-es-list">${pt.body()}</div>
          </div>
          ${t.button === i ? '' : '<button class="tk-m-row tk-es-btn" data-v="button"><span class="pick-name">ここをボタンにする（デッドボタン）</span></button>'}`;
        el.querySelector('.tk-pp-tabs .tab.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      };
      draw();
      el.addEventListener('click', (e) => {
        const tb = e.target.closest('[data-tab]');
        if (tb) { pt.setTab(tb.dataset.tab); draw(); return; }
        const b = e.target.closest('[data-v]');
        if (!b) return;
        close();
        onPick(b.dataset.v);
      });
    },
  });
}

/** 今の時刻「21:35」（v55〜。卓の左上） */
const clockText = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

/**
 * 席・ディーラー・ボタン・コイン・中央・札・分割マーカーを卓のまわりに置く。自分の席（いなければ5番）を一番下に
 * （v1.65.3〜 インフォメーションの見本でも使うので切り出した）。戻り値：{ at:席→位置, cx, cy, w, h, ry, bottom:一番下の席 }
 */
export function placeStage(stage, t) {
  const w = stage.clientWidth, h = stage.clientHeight;
  const cx = w / 2, cy = h / 2;
  const rx = Math.max(60, w / 2 - SEAT_W / 2 - 6), ry = Math.max(80, h / 2 - SEAT_H / 2 - 8);
  const felt = stage.querySelector('.tk-felt');
  Object.assign(felt.style, { left: `${cx - rx}px`, top: `${cy - ry}px`, width: `${rx * 2}px`, height: `${ry * 2}px` });
  // 輪の並び：1番〜最後の席、その後ろ（最後の席と1番の間）にディーラー
  const ring = [...t.seats.keys(), 'D'];
  const me = t.seats.findIndex((s) => s?.kind === 'me');
  const start = ring.indexOf(me >= 0 ? me : 4);
  const M = ring.length;
  // 楕円の周りに同じ間隔で並べる（同じ角度だと縦長の楕円で左右の間が空くので、周の長さで等分）。下から時計回り
  const STEPS = 720, pts = [], len = [0];
  for (let j = 0; j <= STEPS; j++) {
    const th = (Math.PI / 2) + (j / STEPS) * Math.PI * 2;
    pts.push({ x: cx + rx * Math.cos(th), y: cy + ry * Math.sin(th) });
    if (j) len.push(len[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].y - pts[j - 1].y));
  }
  const total = len[STEPS];
  const at = {};
  let j = 0;
  ring.forEach((_, k) => {
    const it = ring[(start + k) % M];
    const target = (total * k) / M;
    while (j < STEPS && len[j + 1] < target) j++;
    at[it] = pts[j];
  });
  const put = (node, p) => { node.style.left = `${p.x}px`; node.style.top = `${p.y}px`; };
  put(stage.querySelector('.tk-dealer-wrap'), at.D);
  stage.querySelectorAll('.tk-seat').forEach((n) => put(n, at[Number(n.dataset.seat)]));
  // 席の外側（卓の中央より）：席の箱の外に出るぶんだけ中央へ寄せる
  const inward = (i, extra) => {
    const p = at[i];
    const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const off = Math.abs(ux) * (SEAT_W / 2) + Math.abs(uy) * (SEAT_H / 2) + 14 + extra;
    return { x: p.x + ux * off, y: p.y + uy * off };
  };
  const btn = stage.querySelector('.tk-dbtn');
  if (btn) put(btn, inward(t.button, 0));
  stage.querySelectorAll('.tk-coins').forEach((n) => {
    const i = Number(n.dataset.for);
    put(n, inward(i, i === t.button ? 24 : 0)); // ヘッズアップでボタンと SB が同じ席なら少しずらす
  });
  put(stage.querySelector('.tk-center'), { x: cx, y: cy });
  // 札：横の席は下、上の席は上（下にコインがあるため）、下の席は卓の中央寄りの横に出す
  const clampX = (x, pw) => Math.min(Math.max(2, x), w - pw - 2);
  stage.querySelectorAll('.tk-pill').forEach((n) => {
    const p = at[Number(n.dataset.pill)];
    if (!p) return;
    const pw = n.offsetWidth, ph = n.offsetHeight, dy = (p.y - cy) / ry;
    let x, y;
    if (dy > 0.55) { y = p.y - ph / 2; x = p.x <= cx ? p.x + SEAT_W / 2 + 4 : p.x - SEAT_W / 2 - 4 - pw; }
    else if (dy < -0.55) {
      // 分割マーカーがある席は、その上に出す（v55〜）
      const mk = stage.querySelector(`.tk-seat[data-seat="${n.dataset.pill}"] .tk-mk`);
      y = p.y - SEAT_H / 2 - 3 - ph - (mk ? mk.offsetHeight + 2 : 0); x = p.x - pw / 2;
      // 一番上の席で上にはみ出す（上の帯に隠れる）ときは席の横。右上の HH 入力のボタンを避けて、なるべく左に出す（v54〜）
      if (y < 2) { y = Math.max(2, p.y - ph / 2); x = p.x >= cx - SEAT_W / 2 ? p.x - SEAT_W / 2 - 4 - pw : p.x + SEAT_W / 2 + 4; }
    }
    else { y = p.y + SEAT_H / 2 + 3; x = p.x - pw / 2; }
    n.style.left = `${clampX(x, pw)}px`; n.style.top = `${y}px`;
  });
  // 分割マーカー：席の上辺の上。D・コイン・札・ディーラー・ほかの席・右上のボタンに重ならない位置を選ぶ（v55〜。AI 判断）
  // 候補：上の中央 → 外側寄せ → 内側寄せ → 外側にはみ出す。上がはみ出す・全部重なるときは上辺に半分重ねて同じ順
  const sr = stage.getBoundingClientRect();
  const rectOf = (node) => { const r = node.getBoundingClientRect(); return { l: r.left - sr.left, t: r.top - sr.top, r: r.right - sr.left, b: r.bottom - sr.top }; };
  const marks = [...stage.querySelectorAll('.tk-mk')];
  if (marks.length) {
    const obst = [...stage.querySelectorAll('.tk-dbtn, .tk-coins, .tk-pill, .tk-dealer-wrap, .tk-hh, .tk-cam, .tk-data, .tk-hands, .tk-size, .tk-tmp-tag')].map(rectOf);
    const seatRects = [...stage.querySelectorAll('.tk-seat')].map((node) => ({ i: Number(node.dataset.seat), ...rectOf(node) }));
    marks.forEach((mk) => {
      const i = Number(mk.closest('.tk-seat').dataset.seat);
      const p = at[i];
      if (!p) return;
      const mw = mk.offsetWidth, mh = mk.offsetHeight;
      const L0 = p.x - SEAT_W / 2, R0 = p.x + SEAT_W / 2, T0 = p.y - SEAT_H / 2;
      const outerLeft = p.x <= cx;
      const xs = [p.x - mw / 2, outerLeft ? L0 + 2 : R0 - 2 - mw, outerLeft ? R0 - 2 - mw : L0 + 2, outerLeft ? L0 - mw / 2 : R0 - mw / 2];
      const others = [...obst, ...seatRects.filter((r) => r.i !== i)];
      const free = (x, y) => {
        if (x < 0 || y < 0 || x + mw > w) return false;
        const b = { l: x - 1, t: y - 1, r: x + mw + 1, b: y + mh + 1 };
        return !others.some((o) => !(o.r < b.l || o.l > b.r || o.b < b.t || o.t > b.b));
      };
      let pos = null;
      for (const y of [T0 - mh - 2, T0 - mh / 2]) { const x = xs.find((xx) => free(xx, y)); if (x != null) { pos = { x, y }; break; } }
      if (!pos) pos = { x: xs[0], y: T0 - mh / 2 };
      mk.style.left = `${pos.x - L0 - 2}px`; mk.style.top = `${pos.y - T0 - 2}px`; // 席の枠（2px）の内側が基準
    });
  }
  return { at, cx, cy, w, h, ry, bottom: ring[start] };
}

/**
 * 卓（#tk-stage）の中身：フェルト・中央・時刻・右上のボタン・ディーラー・席・D・コイン・札（v1.65.3〜 インフォメーションの見本でも使うので切り出した）
 * padSeat：数字入力を開いている席（札の色）、pad：数字入力の HTML。置き場所は placeStage で決める
 */
// 9人／10人の切り替え。卓の左上の時刻の下（v1.67.1〜。全画面でカメラの穴に重ならないように。狭い画面・広い画面とも。ユーザー指定）
export const sizeHTML = (t, cls = '') => `<span class="tk-size ${cls}" role="group" aria-label="席の数"><button class="${t.size === 9 ? 'on' : ''}" data-act="size" data-v="9">9人</button><button class="${t.size === 10 ? 'on' : ''}" data-act="size" data-v="10">10人</button></span>`;
export function stageHTML(t, { padSeat = null, pad = '', size = false } = {}) {
  const L = layout(t);
  const rate = tableRate(t);
  const needs = pillNeeds(t, L);
  return `
            <div class="tk-felt"></div>
            <div class="tk-center">
              ${shopHTML(t)}
              ${isPrivTable(t) ? '' /* プライベートはレートを出さない（v1.65.2〜。額を聞かないため。ユーザー指定） */ : `<button class="tk-rate" data-act="rate" aria-label="レートを切り替える">${rate ? esc(rateLabel(rate)) : 'レート'} ▾</button>`}
              <button class="tk-board" data-act="board" aria-label="ボードを入力">${[0, 1, 2, 3, 4].map((k) => cardHTML(t.board[k])).join('')}</button>
            </div>
            <div class="tk-hands"><b class="tk-clock">${clockText()}</b>今日 ${t.hands}ハンド</div>
            ${size ? sizeHTML(t, 'tk-size-st') : ''}
            <button class="tk-hh ${hhHeld() ? 'is-held' : ''}" data-act="hh" aria-label="${hhHeld() ? '保留中の HH 入力を続ける' : 'HHを入力'}"><span class="hh-btn"><span>HH</span></span>${hhHeld() ? '続き' : '入力'}</button>
            <button class="tk-cam" data-act="cam" aria-label="スクショから名前を読み取る">${icon.camera}</button>
            <button class="tk-data" data-act="stats" aria-label="卓の数字の一覧">${icon.stats}</button>
            ${t.button == null ? '<div class="tk-hint">席を長押しして「ここをボタンにする」でボタンの位置を決めてください</div>' : ''}
            <div class="tk-dealer-wrap" data-slot="D">${dealerSVG()}</div>
            ${t.seats.map((_, i) => seatHTML(t, i, L)).join('')}
            ${t.button != null ? '<i class="tk-dbtn" aria-label="ボタン">D</i>' : ''}
            ${L.ok ? Object.entries(COINS).map(([pos, n]) => { const i = L.labels.indexOf(pos); return i >= 0 ? `<span class="tk-coins" data-for="${i}">${'<i></i>'.repeat(n)}</span>` : ''; }).join('') : ''}
            ${needs.map((n) => pillHTML(t, n, rate, n.seat === padSeat)).join('')}
            ${pad}`;
}


export function openTable({ onToggle, scan: scanBlob = null, openDetail = null, instant = false } = {}) {
  if (closeCurrent) { if (scanBlob) scanCurrent?.(scanBlob); return; }
  let padLayer = null; // 小さな数字入力の「戻る」用のレイヤー（卓を閉じるときに外す）
  let clockTimer = null;
  openSheet({
    kind: 'page',
    instant, // 起動直後はすべらせずにすぐ出す（v1.67.1〜。ユーザー指定）
    cls: 'tk-overlay', // 2画面表示では右側だけに出す（左は1画面のときと同じ動き）
    onClose: () => { closeCurrent = null; relayoutCurrent = null; redrawCurrent = null; scanCurrent = null; clearInterval(clockTimer); if (padLayer) { dropLayer(padLayer); padLayer = null; } onToggle?.(); },
    render(el, close) {
      closeCurrent = close;
      document.documentElement.style.setProperty('--tk-mk', `${markSize()}px`);
      // 時刻は10秒ごとに書き直す（卓を閉じたら止める）
      clockTimer = setInterval(() => {
        if (!el.isConnected) { clearInterval(clockTimer); return; }
        const c = el.querySelector('.tk-clock');
        if (c && c.textContent !== clockText()) c.textContent = clockText();
      }, 10000);
      setTimeout(() => onToggle?.(), 0);
      let ro = null;
      let bottomSeat = 4; // 一番下（手前）に置いた席
      // メッセージは一番下（自分）の席の上に出す（ほかの席に重ならないように）
      const say = (msg) => {
        const r = el.querySelector(`.tk-seat[data-seat="${bottomSeat}"]`)?.getBoundingClientRect();
        toast(msg, { at: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null });
      };
      // 小さな数字入力：開いている席・ずらした位置・入力中の文字
      let padSeat = null, padPos = null;
      const closePad = () => {
        padSeat = null; padPos = null;
        if (padLayer) { dropLayer(padLayer); padLayer = null; }
      };
      const openPad = (i) => {
        if (padSeat === i) return;
        padSeat = i; padPos = null;
        if (!padLayer) padLayer = pushLayer(() => { padLayer = null; padSeat = null; padPos = null; draw(); });
        draw();
      };
      const padHTML = (t, L, need, rate) => {
        const i = need.seat;
        const amt = Number(t.amts[i]) || 0;
        const resp = t.resp[i];
        return `<div class="tk-pad" data-pad="${i}">
          <div class="tk-pad-head"><span class="tk-pad-grip" aria-label="動かす">⋮⋮</span><span class="tk-pad-title">${i + 1}番 ${esc(shortName(t.seats[i]))}（${esc(L.labels[i] || '')}）</span><button class="tk-pad-x" data-pad-act="close" aria-label="閉じる">${icon.close}</button></div>
          ${need.noAmt ? '' : `<div class="tk-pad-label">${need.role}</div>
          <div class="tk-pad-disp"><small>${esc(bbText(amt, rate))}</small><b>${amt ? amt.toLocaleString() : '0'}</b></div>`}
          ${need.resp ? `<div class="tk-pad-label">${respLabel(need)}（${need.vs + 1}番）に</div>
          <div class="tk-pad-resp">${['r', 'c', 'f'].map((a) => `<button class="${resp === a ? 'on' : ''}" data-resp="${a}">${respText(need, a)}</button>`).join('')}</div>` : ''}
          ${need.noAmt ? '' : `<div class="tk-pad-keys">${PAD_KEYS.map((k) => `<button data-key="${k}" ${k === 'del' ? 'aria-label="1文字消す"' : ''}>${k === 'del' ? '⌫' : k}</button>`).join('')}</div>`}
          <button class="tk-pad-ok" data-pad-act="close">OK</button>
        </div>`;
      };
      const draw = () => {
        const t = ensureTable();
        const L = layout(t);
        const rate = tableRate(t);
        const needs = pillNeeds(t, L);
        if (padSeat != null && !needs.some((n) => n.seat === padSeat)) closePad();
        const padNeed = needs.find((n) => n.seat === padSeat);
        el.innerHTML = `
          <header class="page-bar">
            <h1 class="tk-title">計測卓</h1>
            <button class="ic tk-memo" data-act="close" aria-label="メモ（一覧）へ">${icon.notes}</button>
            <button class="tk-reset" data-act="reset">リセット</button>
            ${infoButtonHTML('only-narrow', 'table')}
            <button class="ic only-narrow tk-sys ${backupDue() ? 'has-alert' : ''}" data-act="system" aria-label="システム">${icon.gear}</button>
          </header>
          <div class="tk-stage" id="tk-stage">
            ${stageHTML(t, { padSeat, pad: padNeed ? padHTML(t, L, padNeed, rate) : '', size: true })}
          </div>
          <div class="tk-bottom">
            ${tmpCount(t) ? `<div class="tk-tmpbar"><span>仮の席 <b>${tmpCount(t)}</b></span><button class="btn btn-sm" data-act="tmp-all">候補1人を全部確定</button><button class="btn btn-sm btn-primary" data-act="tmp-one">1つずつ確定</button></div>` : ''}
            <div class="tk-checks">
              <label><input type="checkbox" data-act="straddle" ${t.straddle ? 'checked' : ''}>ストラドル</label>
              <label><input type="checkbox" data-act="onebig" ${t.oneBig ? 'checked' : ''}>ワンビッグ</label>
            </div>
            <div class="tk-btns">
              <button class="btn tk-back" data-act="undo" ${t.undo.length ? '' : 'disabled'}>戻る（${t.undo.length}/${UNDO_MAX}）</button>
              <button class="btn btn-primary tk-next" data-act="next">次へ</button>
            </div>
          </div>`;
        place(t);
        ro?.disconnect();
        ro = new ResizeObserver(() => place(ensureTable()));
        ro.observe(el.querySelector('#tk-stage'));
      };

      relayoutCurrent = () => place(ensureTable());
      redrawCurrent = () => draw();
      /** 席・ディーラー・ボタン・コインを卓のまわりに置く。自分の席（いなければ5番）を一番下に */
      const place = (t) => {
        const stage = el.querySelector('#tk-stage');
        if (!stage) return;
        const { at, cx, cy, w, h, ry, bottom } = placeStage(stage, t);
        bottomSeat = bottom;
        // 小さな数字入力：押した席と反対側（ずらしたらその位置）
        const pad = stage.querySelector('.tk-pad');
        if (pad) {
          const pw = pad.offsetWidth, ph = pad.offsetHeight;
          const p = at[Number(pad.dataset.pad)] || { x: cx, y: cy };
          // 上の方の席は、席と札が隠れないよう席より下に出す（v54〜。AI 判断）
          const top = (p.y - cy) / ry < -0.55;
          const pos = padPos || { x: p.x < cx ? w - pw - 6 : 6, y: top ? p.y + SEAT_H / 2 + 8 : p.y - ph / 2 };
          pad.style.left = `${Math.min(Math.max(0, pos.x), Math.max(0, w - pw))}px`;
          pad.style.top = `${Math.min(Math.max(0, pos.y), Math.max(0, h - ph))}px`;
        }
      };

      // 長押し（席のメニュー）とタップ（アクションの切り替え）
      let pressTimer = null, pressAt = null, longPressed = false;
      const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
      el.addEventListener('pointerdown', (e) => {
        const seat = e.target.closest('.tk-seat');
        if (!seat) return;
        longPressed = false;
        pressAt = { x: e.clientX, y: e.clientY };
        cancelPress();
        pressTimer = setTimeout(() => {
          pressTimer = null;
          longPressed = true;
          navigator.vibrate?.(25);
          seatMenu(Number(seat.dataset.seat));
        }, 500);
      });
      el.addEventListener('pointermove', (e) => { if (pressTimer && pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10) cancelPress(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => el.addEventListener(ev, cancelPress));
      el.addEventListener('contextmenu', (e) => { if (e.target.closest('.tk-seat')) e.preventDefault(); });

      const save = () => { commit(); draw(); };

      /**
       * ハンドを記録（v56〜。ユーザー指定）：席の人の、選んだハンドの自動の記録（RFI・cc・3bet など）にハンドを入れる
       * リスト（今・1・2…）でその人の記録があるハンドだけ押せる →カードを選ぶ → すでに別のハンドが入っていれば確認
       * 「今」のハンドは卓に覚えておき、「次へ」で記録を作るときに入れる
       */
      const recordHand = (i) => {
        const t0 = ensureTable();
        const who = whoOf(t0.seats[i]);
        if (!who || who.kind === 'me') return;
        const name = fullName(t0.seats[i]);
        handListSheet(t0, {
          title: `${name} のハンドを記録`,
          hint: 'その人の記録があるハンドだけ選べます',
          enabled: (u) => handTargets(t0, findHand(t0, u), who).length > 0,
          note: (u) => { const tg = handTargets(t0, findHand(t0, u), who); return tg.length ? `記録：${targetLabels(tg)}${tg[0].cards.length ? `（${tg[0].cards.join(' ')}）` : ''}` : '記録なし'; },
          onPick: (u) => {
            const tg0 = handTargets(ensureTable(), findHand(ensureTable(), u), who);
            if (!tg0.length) return;
            openCardPicker({
              title: `${name} のハンド`, min: 0, max: 2, autoClose: true,
              selected: tg0[0].cards, disabled: (u.board || []).filter(Boolean),
              onDone: async (cards) => {
                const t = ensureTable();
                const tg = handTargets(t, findHand(t, u), who);
                if (!tg.length) { say('そのハンドが見つかりませんでした'); return; }
                if (cards.length && cardsConflict(tg, cards)) {
                  const ok = await confirmDialog({ title: 'ハンドを入れ替えますか？', message: `${name} の記録（${targetLabels(tg)}）には、すでに ${tg.find((x) => x.cards.length).cards.join(' ')} が入っています。`, okText: '入れ替える', cls: 'tk-side' });
                  if (!ok) return;
                }
                setHandCards(t, tg, cards, { who });
                save();
                say(cards.length ? `${name} の${targetLabels(tg)}にハンドを入れました${tg[0].entry ? '' : '（「次へ」で記録に入ります）'}` : `${name} の${targetLabels(tg)}のハンドを外しました`);
              },
            });
          },
        });
      };

      /**
       * 卓の数字の一覧（v56〜。ユーザー指定）：今座っている人（自分・REG の人を除く。一時離席は入れる）の数字。コピーと同じ中身
       * プライベート卓は自分・REG の人も入れて全員、数字は今日のプライベート卓で数えた分（v1.66.2〜。ユーザー指定。自分の行は色付き＝AI 判断）
       * 下の「コピー」で Discord などに貼る文字をクリップボードへ。コピーできなければ、文字を選んでコピーする欄を出す
       */
      const openStatList = () => {
        openSheet({
          cls: 'tk-side',
          render(el2, close) {
            const t = ensureTable();
            const { head, rows, priv } = tableStatRows(t);
            el2.innerHTML = `<div class="sheet-grip"></div>
              <h2 class="sheet-title">卓の数字<small class="tk-m-sub">${esc(head)}</small></h2>
              ${rows.length ? `<div class="tk-dl-wrap"><table class="tk-dl-table">
                  <thead><tr><th class="tk-dl-no">席</th><th class="tk-dl-name">名前</th><th>VPIP</th><th>PFR</th><th>3bet</th><th>Ft3</th><th>ハンド</th></tr></thead>
                  <tbody>${rows.map((x) => `<tr class="${x.me ? 'tk-dl-me' : ''}">
                    <td class="tk-dl-no">${x.seat + 1}</td>
                    <td class="tk-dl-name">${esc(x.name)}</td>
                    ${x.hands ? x.vals.map((v) => `<td>${esc(v)}</td>`).join('') + `<td class="tk-dl-h">${x.hands}</td>` : '<td>-</td><td>-</td><td>-</td><td>-</td><td class="tk-dl-h">0</td>'}</tr>`).join('')}</tbody>
                </table></div>
                <small class="hint tk-m-hint">数字は %（四捨五入）。「-」はまだ数える機会がない。${priv ? 'プライベート卓は、今日この卓で数えた分を全員出します' : '自分と REG の人は出しません'}</small>`
              : `<div class="dt-none">${priv ? '表示する人がいません' : '表示する人がいません（自分と REG の人は出しません）'}</div>`}
              <div class="tk-dl-fallback"></div>
              <div class="rk-btns"><button class="btn" data-act="close">閉じる</button>${rows.length ? `<button class="btn btn-primary tk-dl-copy" data-act="copy">${icon.copy}コピー</button>` : ''}</div>`;
            el2.addEventListener('click', async (e) => {
              if (e.target.closest('[data-act="close"]')) { close(); return; }
              if (!e.target.closest('[data-act="copy"]')) return;
              const { text, n } = tableCopyText(ensureTable());
              try { await navigator.clipboard.writeText(text); close(); say(`${n}人の数字をコピーしました`); return; } catch { /* 下の欄で */ }
              const box = el2.querySelector('.tk-dl-fallback');
              box.innerHTML = `<small class="hint">長押しで選んでコピーしてください</small><textarea class="tk-copy-text" readonly rows="${Math.min(12, n + 1)}">${esc(text)}</textarea>`;
              const ta = box.querySelector('textarea');
              setTimeout(() => { ta.focus(); ta.select(); }, 100);
            });
          },
        });
      };

      /** 席のメニュー：空席は座らせる・ボタン、人がいる席は詳細の数字と、ボタン・一時離席・離席（名前なしは登録・付け替え） */
      const confirmOpts = { onDone: () => save(), openDetail, seatMenu: (k, plain) => seatMenu(k, plain) };
      const seatMenu = (i, plain = false) => {
        const t = ensureTable();
        const s = t.seats[i];
        const L = layout(t);
        // 仮の席は確定のシート（plain：確定のシートの「席のメニュー」から開いたとき）
        if (!plain && isTmp(t, s)) { openConfirm({ aid: s.aid, ...confirmOpts }); return; }
        const btnRow = t.button === i ? [] : [{ v: 'button', label: s && !s.away ? 'ここをボタンにする' : 'ここをボタンにする（デッドボタン）' }];
        if (!s) {
          // 座らせる人のボタン・タブ付きのプレイヤー一覧・ボタンの行を1枚に（v1.66.1〜。v1.66.0 までは「プレイヤーから選ぶ」で別のシート）
          emptySeatSheet(t, i, (v) => onEmptyPick(i, v));
          return;
        }
        const rows = [
          ...btnRow,
          { v: s.away ? 'back' : 'away', label: s.away ? '再着席' : '一時離席' },
          { v: 'leave', label: '離席（席を空ける）', cls: 'tk-m-danger' },
          ...(isTmp(t, s) ? [{ sep: '仮の席' }, { v: 'confirm', label: '確定する（候補から選ぶ）' }] : []),
          ...(s.kind === 'anon' ? [{ sep: '名前なしの人' }, { v: 'register', label: '新しく登録する' }, { v: 'attach', label: '登録済みのプレイヤーに付け替える' }] : []),
        ];
        pickSheet({
          title: fullName(s),
          sub: `${i + 1}番${L.labels[i] ? `・${L.labels[i]}` : ''}${s.away ? '・一時離席中' : ''}`,
          head: profileHead(s) + splitHead(t, s) + statsHead(statsOfSeat(t, s)),
          rows,
          onPick: (v) => onSeatPick(i, v),
          // プレイヤーは名前から詳細へ（狭い画面は卓の上に見るだけの詳細、広い画面は左に詳細。v56〜）
          onTitle: s.kind === 'player' && findPlayer(s.id) ? () => showDetail(s.id, openDetail) : null,
          // 右上のペンでいつもの編集画面、格子でレンジ表の一覧（v56〜。ユーザー指定）
          onEdit: s.kind === 'player' && findPlayer(s.id) ? () => openEditor({ playerId: s.id, onSaved: () => draw() }) : null,
          onRange: s.kind === 'player' && findPlayer(s.id) ? () => openRangeList({ playerId: s.id }) : null,
          // 特徴の右の小さな図：RFI の統合レンジ表（v60〜。ユーザー指定）
          onRangeAll: s.kind === 'player' && findPlayer(s.id) ? () => openRange({ playerId: s.id, scene: 'rfi', pos: ALL_POS }) : null,
          // 右上の画像のアイコン：このメニューの情報を画像にして共有メニューへ（v57〜。ユーザー指定）
          onImage: s.kind === 'player' && findPlayer(s.id) ? () => shareSeatImage(t, s) : null,
          // 名前の右のカード欄：ハンドを選んで、そのハンドで自動で作った記録にハンドを入れる（v56〜。プレイヤーと名前なし）
          onCards: s.kind === 'player' || s.kind === 'anon' ? () => recordHand(i) : null,
        });
      };

      const onEmptyPick = (i, v) => {
        const t = ensureTable();
        if (v === 'button') { setButton(t, i); save(); return; }
        if (v === 'me') { sit(t, i, { kind: 'me' }); save(); return; }
        if (v === 'anon') { sitAnon(t, i); save(); return; }
        if (v.startsWith('p:')) { sit(t, i, { kind: 'player', id: v.slice(2) }); save(); return; }
        if (v === 'new') {
          // 卓の店舗の所属を最初から入れる（v52〜）
          openEditor({ presetAffId: shopPreset(t), onSaved: (id) => { const tt = ensureTable(); if (!tt.seats[i]) sit(tt, i, { kind: 'player', id }, { shop: false }); save(); } });
          return;
        }
      };

      const onSeatPick = async (i, v) => {
        const t = ensureTable();
        const s = t.seats[i];
        if (!s) return;
        if (v === 'button') { setButton(t, i); save(); return; }
        if (v === 'confirm' && isTmp(t, s)) { openConfirm({ aid: s.aid, ...confirmOpts }); return; }
        if (v === 'away') { setAway(t, i, true); save(); return; }
        if (v === 'back') { setAway(t, i, false); save(); return; }
        if (v === 'leave') {
          // 名前なしの人の計測・HH は、登録しないまま離席すると使えなくなるので確認する
          if (s.kind === 'anon' && (statRates(t.anons[s.aid]?.stats).hands > 0 || t.anons[s.aid]?.hh?.length)) {
            const ok = await confirmDialog({ title: '名前なしの人を離席にしますか？', message: 'この人の計測と HH は、登録しないと使えなくなります。', okText: '離席にする', danger: true, cls: 'tk-side' });
            if (!ok) return;
          }
          leave(t, i); save(); return;
        }
        if (v === 'register' && s.kind === 'anon') {
          const aid = s.aid;
          openEditor({ presetName: t.anons?.[aid]?.name || '', presetAffId: shopPreset(t), onSaved: (id) => { anonToPlayer(ensureTable(), aid, id, { shop: false }); save(); } });
          return;
        }
        if (v === 'attach' && s.kind === 'anon') {
          const aid = s.aid;
          pickPlayerSheet(t, {
            title: '付け替えるプレイヤー', sub: `${i + 1}番の名前なしの人`, hint: 'この人の計測と HH は、選んだプレイヤーに足されます',
            cands: freePlayers(t, false),
            onPick: (pv) => { anonToPlayer(ensureTable(), aid, pv.slice(2)); save(); },
          });
        }
      };

      /** 9人 ⇄ 10人：足す場所・消す席を選ぶ */
      const changeSize = async (size) => {
        const t = ensureTable();
        if (size === t.size) return;
        const hint = '席の番号は1番から振り直します。入力中のアクションと「戻る」の記録は消えます';
        if (size === 10) {
          const rows = t.seats.map((_, k) => ({ v: String(k), label: k === t.size - 1 ? `${k + 1}番とディーラーの間（10番になる）` : `${k + 1}番と${k + 2}番の間` }));
          pickSheet({ title: '10人卓にする', sub: '席を足す場所', hint, rows, onPick: (v) => { resize(ensureTable(), 10, Number(v)); save(); } });
          return;
        }
        const rows = t.seats.map((x, k) => ({ v: String(k), label: `${k + 1}番　${x ? fullName(x) : '空席'}` }));
        pickSheet({
          title: '9人卓にする', sub: '消す席', hint, rows,
          onPick: async (v) => {
            const k = Number(v);
            const tt = ensureTable();
            const x = tt.seats[k];
            if (x) {
              const ok = await confirmDialog({ title: `${k + 1}番の席を消しますか？`, message: `座っている「${fullName(x)}」は離席になります。`, okText: '消す', danger: true, cls: 'tk-side' });
              if (!ok) return;
            }
            resize(ensureTable(), 9, k); save();
          },
        });
      };

      // 卓を全部リセット（席の数とレートは残す）
      const resetAll = async () => {
        const t = ensureTable();
        const anon = Object.values(t.anons || {}).some((x) => Object.keys(x.stats || {}).length || x.hh?.length || x.rfi?.length || x.coldcall?.length || x.threebet?.length);
        const ok = await confirmDialog({
          title: '卓を全部リセットしますか？',
          message: `全員を離席にして、ボタン・ストラドル・入力中のアクションと額・ボード・「戻る」の記録・今日のハンド数を消します。${anon ? '名前なしの人の計測・記録・HH も消えます。' : ''}プレイヤーに数えた数字と作った記録はそのまま残ります。席の数とレートは変わりません。`,
          okText: 'リセット', danger: true, cls: 'tk-side',
        });
        if (!ok) return;
        closePad();
        resetTable(ensureTable()); save();
        say('卓をリセットしました');
      };

      /** 席 i の 3bet（cold 4bet）に対応する、オープンの人の席（対応がまだのときだけ。なければ null） */
      const respNext = (t, i) => pillNeeds(t, layout(t)).find((n) => n.resp && n.vs === i && n.seat !== i && !t.resp[n.seat])?.seat ?? null;

      /** 小さな数字入力のボタン */
      const onPad = (e) => {
        const t = ensureTable();
        const i = padSeat;
        if (i == null) return false;
        const k = e.target.closest('[data-key]');
        if (k) {
          let v = String(Number(t.amts[i]) || '');
          const key = k.dataset.key;
          if (key === 'del') v = v.slice(0, -1);
          else if (v.length < 9 && !(v === '' && key[0] === '0')) v = (v + key).slice(0, 9);
          if (Number(v) > 0) t.amts[i] = Number(v); else delete t.amts[i];
          save();
          return true;
        }
        const r = e.target.closest('[data-resp]');
        if (r) {
          if (t.resp[i] === r.dataset.resp) delete t.resp[i]; else t.resp[i] = r.dataset.resp;
          save();
          return true;
        }
        if (e.target.closest('[data-pad-act="close"]')) {
          // 3bet（cold 4bet）の数字入力で OK を押したら、オープンの人の対応（fold / call / 4bet）の入力をすぐ開く（v1.66.2〜。ユーザー指定。額が空でも開く）
          // × で閉じたとき・対応がもう入っているときは開かない（AI 判断）
          if (e.target.closest('.tk-pad-ok')) {
            const next = respNext(t, i);
            if (next != null) { padSeat = null; padPos = null; openPad(next); return true; }
          }
          closePad(); draw(); return true;
        }
        return !!e.target.closest('.tk-pad');
      };
      // 小さな数字入力を ⋮⋮（上の帯）でずらす
      el.addEventListener('pointerdown', (e) => {
        const head = e.target.closest('.tk-pad-head');
        if (!head || e.target.closest('button')) return;
        const pad = head.closest('.tk-pad');
        const sx = e.clientX, sy = e.clientY, ox = pad.offsetLeft, oy = pad.offsetTop;
        const stage = el.querySelector('#tk-stage');
        head.setPointerCapture?.(e.pointerId);
        const move = (ev) => {
          const x = Math.min(Math.max(0, ox + ev.clientX - sx), stage.clientWidth - pad.offsetWidth);
          const y = Math.min(Math.max(0, oy + ev.clientY - sy), stage.clientHeight - pad.offsetHeight);
          pad.style.left = `${x}px`; pad.style.top = `${y}px`;
          padPos = { x, y };
        };
        const up = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up); };
        head.addEventListener('pointermove', move);
        head.addEventListener('pointerup', up);
        head.addEventListener('pointercancel', up);
        e.preventDefault();
      });

      el.addEventListener('click', (e) => {
        if (onPad(e)) return;
        const pill = e.target.closest('[data-pill]');
        if (pill) { const i = Number(pill.dataset.pill); if (padSeat === i) { closePad(); draw(); } else openPad(i); return; }
        const seat = e.target.closest('.tk-seat');
        if (seat) {
          if (longPressed) { longPressed = false; return; }
          const t = ensureTable();
          const i = Number(seat.dataset.seat);
          const s = t.seats[i];
          if (!s || s.away) { seatMenu(i); return; } // 空席・一時離席はメニュー
          if (!layout(t).ok) { say(t.button == null ? '先にボタンの位置を決めてください（席を長押し）' : '参加している人が2人以上必要です'); return; }
          cycleAct(t, i);
          // raise にして額がまだなら、すぐに小さな数字入力を開く（v54〜。ユーザー指定。札が出る席＝オープン・3bet・cold 4bet だけ）
          // プライベート卓は額を聞かないので開かない（v1.64.0〜）
          if (t.acts[i] === 'r' && !(Number(t.amts?.[i]) > 0) && pillNeeds(t, layout(t)).some((n) => n.seat === i && !n.noAmt)) { commit(); openPad(i); }
          // プライベート卓は 3bet（cold 4bet）にしたら、オープンの人の対応の入力をすぐ開く（v1.66.2〜。ユーザー指定）
          else if (t.acts[i] === 'r' && isPrivTable(t) && respNext(t, i) != null) { commit(); padSeat = null; padPos = null; openPad(respNext(t, i)); }
          else save();
          return;
        }
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const t = ensureTable();
        switch (b.dataset.act) {
          case 'close': close(); break;
          case 'next': {
            const r = nextHand(t);
            if (r.error) { say(r.error); break; }
            closePad();
            save();
            break;
          }
          case 'undo': if (undoHand(t)) { closePad(); save(); } break;
          case 'rate':
          case 'shop':
            // 店舗・レート・レーキ（v52〜。レートのボタンも同じシート。店舗がなければレートだけ選べる）
            shopSheet({ onChange: save, say });
            break;
          case 'board':
            openCardPicker({
              title: 'ボード', min: 0, max: 5, selected: t.board,
              onDone: (cards) => { const tt = ensureTable(); tt.board = [...cards]; save(); },
            });
            break;
          case 'size': changeSize(Number(b.dataset.v)); break;
          case 'reset': resetAll(); break;
          // システム（v1.67.1〜。ユーザー指定。狭い画面だけ＝広い画面は左の一覧にある）。計測卓のタブから開き、閉じたら卓を描き直す（店舗・色などの変更を出すため。AI 判断）
          case 'system':
            closePad();
            import('./system.js').then(({ openSystem }) => openSystem({ tab: 'table', onClose: () => redrawCurrent?.() }));
            break;
          case 'hh':
            // 保留中の HH 入力があれば続きから（v56〜）
            if (hhHeld()) { resumeHH(); draw(); break; }
            // HH を入力するハンドをリストから選ぶ（v47〜。オリジナル・コーラーを卓の人から選ぶ）
            if (t.seats.filter(Boolean).length < 2) { say('卓に2人以上座らせてください'); break; }
            openHHList(t);
            break;
          case 'cam': chooseImage((f) => scan(f)); break;
          case 'stats': openStatList(); break;
          case 'tmp-all': { const n = confirmAllSingle(); if (n) { save(); say(`${n}人を確定しました`); } break; }
          case 'tmp-one': {
            const k = t.seats.findIndex((x) => isTmp(t, x));
            if (k >= 0) openConfirm({ aid: t.seats[k].aid, chain: true, ...confirmOpts });
            break;
          }
        }
      });
      el.addEventListener('change', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const t = ensureTable();
        // 強制ベットの席が変わるので、入力中のアクションはやり直し
        if (b.dataset.act === 'straddle') { t.straddle = b.checked; t.acts = {}; t.amts = {}; t.resp = {}; save(); }
        if (b.dataset.act === 'onebig') { t.oneBig = b.checked; t.acts = {}; t.amts = {}; t.resp = {}; save(); }
      });
      // スクショを読み取り、「卓に反映」で全員を仮で座らせる
      const applyResult = async (seats) => {
        const t = ensureTable();
        const n = seats.length;
        if (n !== t.size) {
          const ok = await confirmDialog({ title: `${n}人卓に切り替えますか？`, message: `スクショは${n}人卓です。計測卓を${n}人卓にして反映します（入力中のアクションと「戻る」の記録は消えます）。`, okText: '切り替えて反映', cls: 'tk-side' });
          if (!ok) return;
          resize(t, n, t.size - 1);
        } else {
          const others = t.seats.filter((x) => x && x.kind !== 'me' && !isTmp(t, x));
          if (others.length) {
            const lost = others.some((x) => x.kind === 'anon' && (statRates(t.anons[x.aid]?.stats).hands > 0 || t.anons[x.aid]?.hh?.length));
            const ok = await confirmDialog({
              title: '卓の人を入れ替えますか？',
              message: `今座っている${others.length}人は、スクショの内容に入れ替わります。${lost ? '登録していない名前なしの人の計測と HH は使えなくなります。' : '数えた数字はそのまま残ります。'}`,
              okText: '入れ替える', cls: 'tk-side',
            });
            if (!ok) return;
          }
        }
        applyScan(ensureTable(), seats);
        save();
        if (tmpCount(ensureTable())) say('仮で座らせました。席を長押しするか、下のボタンで確定してください');
      };
      const scan = (blob) => scanTableImage(blob, { onApply: applyResult });
      scanCurrent = scan;
      draw();
      if (scanBlob) setTimeout(() => scan(scanBlob), 0);
    },
  });
}
