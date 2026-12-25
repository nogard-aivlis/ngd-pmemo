// システム画面
import { state, commit, businessDay, isFixedAff, isPrivAff, isRegName, isPrivName, MARK_SIZES, markSize, LIST_SCALES, listScale, HANDS_MAXES, handsMax, FADE_MONTHS, fadeMonths, TK_COLORS, tkColor, applyTkColors } from '../store.js';
import { playerItemHTML } from './list.js';
import { applyMarkSize } from './table.js';
import { esc, rateLabel, compareRate } from '../format.js';
import { icon, dealerSVG } from '../icons.js';
import { openSheet, confirmDialog, promptDialog, toast } from '../ui.js';
import { openRateForm } from './hhEditor.js';
import { APP_VERSION } from '../version.js';
import { IS_BETA, BUILD } from '../channel.js';
import { readProdState, replaceKeeping, undoReplace, prevInfo, PREV_DAYS } from '../store.js';
import { downloadBackup, canShareFile, shareBackup, readBackup, applyBackup } from '../backup.js';
import { backupDue, syncBackupNotice, setBackupNotify, notifySupported, BACKUP_DAYS } from '../backupAlert.js';
import { infoButtonHTML } from './info.js';
import { appNamesHTML, addAppName, removeAppName } from './appNames.js';
import { statRates, statLineText, statsTableHTML, myName, privDayRows, privDayLabel, privExportText, privSheetText } from '../track.js';
import { setShopList, setsOf, setRowHTML, openRakeSetForm } from './rakeSets.js';

const up = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
const down = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

// tabs：上のタブの HTML を返す関数（トップだけ。v62〜）。head：見出しの右に出すもの（トップのバージョン。v62〜）
function page(title, renderBody, onClick, onMount, { tabs = null, head = '', onClose = null } = {}) {
  openSheet({
    kind: 'page',
    onClose,
    render(el, close) {
      el.innerHTML = `
        <header class="page-bar">
          <button class="ic" data-act="close" aria-label="戻る">${icon.back}</button>
          <h1>${title}</h1>
          ${head}
          ${infoButtonHTML('', 'etc')}
        </header>
        ${tabs ? '<nav class="tabs sys-tabs" id="sys-tabs"></nav>' : ''}
        <div class="page-body scroll"><div class="page-inner" id="sys-body"></div></div>`;
      const body = el.querySelector('#sys-body');
      const tabsEl = el.querySelector('#sys-tabs');
      const draw = () => { if (tabsEl) tabsEl.innerHTML = tabs(); body.innerHTML = renderBody(); };
      draw();
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { close(); return; }
        await onClick(b, draw);
      });
      onMount?.(el, close, draw);
    },
  });
}

// ---------- トップ ----------
// タブ（v62〜。ユーザーが A 案を選択）：基本／一覧／計測卓。システム画面を開いている間は、下の画面から戻っても同じタブ
// v1.64.0〜「プライベート卓」（ユーザー指定）
const SYS_TABS = [{ id: 'base', label: '基本' }, { id: 'list', label: '一覧' }, { id: 'table', label: '計測卓' }, { id: 'priv', label: 'プライベート卓' }];
let sysTab = 'base';
export const sysTabsHTML = (cur = sysTab) => SYS_TABS.map((t) => `<button class="tab ${t.id === cur ? 'active' : ''}" data-act="sys-tab" data-tab="${t.id}">${t.label}${t.id === 'base' && backupDue() ? '<i class="alert-dot"></i>' : ''}</button>`).join('');

/** システムのタブの中身（v1.65.3〜 インフォメーションの見本でも使う。privDay＝プライベート卓の見本で出す日付） */
export function sysBodyHTML(tab, { privDay = null } = {}) {
  return ({
    base: () => `${betaGroupHTML()}
    <div class="sys-group">
      <button class="sys-row" data-act="me"><span>自分<small>${statRates(state.me.stats).hands ? `VPIP ${statLineText(statRates(state.me.stats))}` : '計測卓の自分の数字'}</small></span><em>${esc(myName())}</em>${icon.chevron}</button>
    </div>
    <div class="sys-group">
      <button class="sys-row" data-act="tags"><span>タグの編集</span><em>${state.tags.length}件</em>${icon.chevron}</button>
      <button class="sys-row" data-act="affs"><span>所属の編集</span><em>${state.affiliations.length}件</em>${icon.chevron}</button>
      <button class="sys-row" data-act="rates"><span>レートの編集</span><em>${esc(rateLabel(state.rates.find((r) => r.id === state.defaultRateId), true))}</em>${icon.chevron}</button>
    </div>
    <div class="sys-group">
      <div class="sys-row sys-row-static">
        <span>日付の切り替え時刻<small>計測卓と履歴の日付区切り</small></span>
        <div class="stepper">
          <button data-act="hour" data-v="-1" aria-label="早く">−</button>
          <span class="stepper-val">${state.settings.dayStartHour}:00</span>
          <button data-act="hour" data-v="1" aria-label="遅く">＋</button>
        </div>
      </div>
    </div>
    <div class="sys-group">
      <button class="sys-row" data-act="backup"><span>バックアップ${backupDue() ? '<i class="alert-dot"></i>' : ''}<small>最終：${fmtDateTime(state.settings.lastBackupAt)}</small></span><em>書き出し・読み込み</em>${icon.chevron}</button>
    </div>
    <p class="sys-foot">NGD P-Memo ／ データはこの端末の中だけに保存されています</p>`,
    list: () => `
    <div class="sys-group">
      <div class="sys-row sys-row-static">
        <span>一覧の表示の大きさ<small>名前・VPIP・額・ハンド（比率はそのまま）</small></span>
        <div class="stepper">
          <button data-act="ls" data-v="-1" aria-label="小さく" ${listScale() <= LIST_SCALES[0] ? 'disabled' : ''}>−</button>
          <span class="stepper-val">${listScale()}%</span>
          <button data-act="ls" data-v="1" aria-label="大きく" ${listScale() >= LIST_SCALES[LIST_SCALES.length - 1] ? 'disabled' : ''}>＋</button>
        </div>
      </div>
      <div class="sys-row sys-row-static">
        <span>ハンドの表示<small>新しいものからこの数まで。残りは「+5」のように数だけ</small></span>
        <div class="stepper">
          <button data-act="hm" data-v="-1" aria-label="減らす" ${handsMax() === HANDS_MAXES[0] ? 'disabled' : ''}>−</button>
          <span class="stepper-val">${handsMax() ? `${handsMax()}個` : '全部'}</span>
          <button data-act="hm" data-v="1" aria-label="増やす" ${handsMax() === HANDS_MAXES[HANDS_MAXES.length - 1] ? 'disabled' : ''}>＋</button>
        </div>
      </div>
      <div class="sys-row sys-row-static">
        <span>古い記録を薄くする<small>これより前の額・ハンドを薄く表示</small></span>
        <div class="stepper">
          <button data-act="fm" data-v="-1" aria-label="短く" ${fadeMonths() <= FADE_MONTHS[0] ? 'disabled' : ''}>−</button>
          <span class="stepper-val">${fadeMonths() ? `${fadeMonths()}ヶ月` : '今日'}</span>
          <button data-act="fm" data-v="1" aria-label="長く" ${fadeMonths() >= FADE_MONTHS[FADE_MONTHS.length - 1] ? 'disabled' : ''}>＋</button>
        </div>
      </div>
      ${listSampleHTML()}
    </div>
`,
    table: () => `
    <div class="sys-group">
      <button class="sys-row" data-act="shops"><span>店舗・レート・レーキ<small>計測卓で店舗を選ぶと出る組</small></span><em>${state.rakeSets.length}件</em>${icon.chevron}</button>
    </div>
    <div class="sys-group">
      <div class="sys-row sys-row-static sys-flick-row">
        <span>左右のフリックで切り替え<small>計測卓で左→右にはらうと一覧、一覧で右→左にはらうと計測卓（狭い画面だけ。画面の端からは使えません）</small></span>
        <button class="switch ${state.settings.flick ? 'on' : ''}" data-act="flick" role="switch" aria-checked="${!!state.settings.flick}"><i></i></button>
      </div>
    </div>
    <div class="sys-group">
      <div class="sys-row sys-row-static">
        <span>計測卓のマーカーの大きさ<small>分割ある人の R・I・O・B の丸</small></span>
        <div class="stepper">
          <button data-act="mk" data-v="-1" aria-label="小さく" ${markSize() <= MARK_SIZES[0] ? 'disabled' : ''}>−</button>
          <span class="stepper-val">${markSize()}px</span>
          <button data-act="mk" data-v="1" aria-label="大きく" ${markSize() >= MARK_SIZES[MARK_SIZES.length - 1] ? 'disabled' : ''}>＋</button>
        </div>
      </div>
      ${tkColorRowsHTML()}
      ${tkSampleHTML()}
    </div>
`,
    priv: () => privTabHTML(privDay),
  })[tab]();
}

// tab：最初に開くタブ（計測卓から開くときは 'table'。v1.67.1〜）。onClose：閉じたとき（計測卓の描き直し）
export function openSystem({ tab = 'base', onClose = null } = {}) {
  sysTab = SYS_TABS.some((x) => x.id === tab) ? tab : 'base';
  page('システム', () => sysBodyHTML(sysTab),
  async (b, draw) => {
    switch (b.dataset.act) {
      case 'tags': openNameList('tags', draw); break;
      case 'affs': openNameList('affs', draw); break;
      case 'rates': openRates(draw); break;
      case 'shops': openShops(draw); break;
      case 'hour': {
        const before = businessDay();
        state.settings.dayStartHour = (state.settings.dayStartHour + Number(b.dataset.v) + 24) % 24;
        // 切り替え時刻の変更で営業日が変わっても、今日の★は維持する
        const after = businessDay();
        if (before !== after) {
          state.players.forEach((p) => { if (p.seatedDay === before) p.seatedDay = after; });
          state.history.forEach((h) => { if (h.day === before) h.day = after; });
          (state.privDays || []).forEach((d) => { if (d.day === before && !state.privDays.some((x) => x.day === after)) d.day = after; });
        }
        commit();
        draw();
        break;
      }
      case 'flick': state.settings.flick = !state.settings.flick; commit(); draw(); break;
      case 'mk': {
        const n = MARK_SIZES.indexOf(markSize()) + Number(b.dataset.v);
        if (n < 0 || n >= MARK_SIZES.length) return;
        state.settings.markSize = MARK_SIZES[n];
        commit();
        applyMarkSize();
        draw();
        break;
      }
      case 'tkc': { // 計測卓の色（v1.64.3〜）
        const k = b.dataset.k;
        if (!TK_COLORS[k] || tkColor(k) === b.dataset.v) return;
        state.settings.tkColor = { ...(state.settings.tkColor || {}), [k]: b.dataset.v };
        applyTkColors(); // 見本・卓にすぐ反映
        commit();
        draw();
        break;
      }
      case 'ls': {
        const n = LIST_SCALES.indexOf(listScale()) + Number(b.dataset.v);
        if (n < 0 || n >= LIST_SCALES.length) return;
        state.settings.listScale = LIST_SCALES[n];
        document.documentElement.style.setProperty('--pl-z', String(LIST_SCALES[n] / 100)); // 見本にもすぐ反映
        commit();
        draw();
        break;
      }
      case 'hm': case 'fm': { // ハンドの数・古い記録を薄くする期間（v62〜）
        const [list, key, cur] = b.dataset.act === 'hm' ? [HANDS_MAXES, 'handsMax', handsMax()] : [FADE_MONTHS, 'fadeMonths', fadeMonths()];
        const n = list.indexOf(cur) + Number(b.dataset.v);
        if (n < 0 || n >= list.length) return;
        state.settings[key] = list[n];
        commit();
        draw();
        break;
      }
      case 'backup': openBackup(draw); break;
      case 'priv-day': privSel = b.dataset.day; draw(); break;
      case 'priv-copy': await privCopy(b); break;
      case 'priv-sheet': await privCopy(b, true); break;
      case 'priv-csv': privCsv(); break;
      case 'beta-copy': copyFromProd(draw); break;
      case 'undo-replace': undoPrev(draw); break;
      case 'me': openMe(draw); break;
      case 'sys-tab':
        if (b.dataset.tab === sysTab) return;
        sysTab = b.dataset.tab;
        draw();
        b.closest('.sys-tabs')?.nextElementSibling?.scrollTo?.(0, 0); // タブを変えたら一番上から
        break;
    }
  }, null, { tabs: () => sysTabsHTML(), head: `<span class="sys-head-ver" aria-label="バージョン">${APP_VERSION}${IS_BETA ? ' β' : ''}</span>`, onClose });
}

/**
 * 計測卓の色（v1.64.3〜。ユーザー指定）：テーブル・プレイヤー・ディーラーを色の丸から選ぶ。
 * 丸は data-tk-felt などをその丸に付けて、CSS の同じ色で描く
 * v1.65.1〜 色の名前は出さない（丸だけ。名前は読み上げ用の aria-label に。ユーザー指定）
 */
function tkColorRowsHTML() {
  const row = (k, label, chip) => `<div class="sys-row sys-row-static tkc-row">
    <span>${label}</span>
    <div class="tkc-sws" role="radiogroup" aria-label="${label}">${TK_COLORS[k].map(([id, name]) => `<button class="tkc-sw${tkColor(k) === id ? ' on' : ''}" data-act="tkc" data-k="${k}" data-v="${id}" role="radio" aria-checked="${tkColor(k) === id}" aria-label="${name}">${chip(id)}</button>`).join('')}</div>
  </div>`;
  return row('felt', '計測卓のテーブルの色', (id) => `<i class="tkc-chip tkc-chip-felt" data-tk-felt="${id}"></i>`)
    + row('seat', '計測卓のプレイヤー（席）の色', (id) => `<i class="tkc-chip tkc-chip-seat" data-tk-seat="${id}"></i>`)
    + row('dealer', '計測卓のディーラーの色', (id) => `<i class="tkc-chip tkc-chip-dealer" data-tk-dealer="${id}">&#9824;</i>`);
}

/**
 * 計測卓の見本（v1.65.1〜。マーカーの大きさと卓の色の見本を1つにまとめた。ユーザー指定）：
 * 今の色のテーブルに、席・ディーラー・今の大きさのマーカー（見るだけ。名前はユーザー指定。卓と同じく先頭2文字）
 */
function tkSampleHTML() {
  const seat = (no, name, pos, act, marks) => `<div class="tk-seat ${act === 'R' ? 'tk-s-r' : ''}">
    <span class="tk-r1"><i class="tk-no">${no}</i><b>${[...name].slice(0, 2).join('')}</b></span>
    <span class="tk-r2"><em class="tk-pos">${pos}</em><span class="tk-act tk-a-${act === 'R' ? 'r' : 'f'}">${act}</span></span>
    <span class="tk-mk">${marks.map((c) => `<i class="tk-mk-${c}">${c}</i>`).join('')}</span>
  </div>`;
  return `<div class="sys-tkc-sample sys-tk-sample" aria-hidden="true">${seat(3, 'ノガード', 'CO', 'F', ['R'])}${dealerSVG()}${seat(6, 'アイヴリス', 'BB', 'R', ['R', 'I', 'O', 'B'])}</div>`;
}

/**
 * 一覧の表示の大きさの見本（v60〜）：一覧と同じプレイヤーの枠を、見本のデータで（見るだけ。押しても何も起きない inert）。
 * 見本のデータは保存しない
 */
function listSampleHTML() {
  const r = { sb: 100, bb: 200, ante: 0 };
  // 日時は今からの日数（古い記録を薄くする見本に、2か月前・半年前のものも入れる。v62〜）
  const D = 86400000, now = Date.now();
  const R = (position, amount, cards, o = {}) => ({ position, amount, limp: false, cards, rate: r, ...o, at: now - (o.at || 0) * D });
  const sample = {
    id: 'sys-sample', name: 'サンプル', affiliationIds: [], tagIds: [], traits: ['', '', ''], memo: '', seatedDay: null, hh: [], tbView: 'x',
    stats: { CO: { h: 40, v: 12, p: 9, to: 8, t: 2, fo: 3, ff: 2 }, BTN: { h: 38, v: 15, p: 12, to: 6, t: 2, fo: 2, ff: 1 } },
    rfi: [R('CO', 500, ['As', 'Kd'], { at: 1 }), R('BTN', 500, ['7s', '6s'], { at: 3, vsPos: 'SB', vsAct: '3', vsAmount: 2000, myAct: 'c' }), R('HJ', 600, ['Qh', 'Qd'], { at: 20 }),
      R('CO', 500, ['Ah', 'Jh'], { at: 25 }), R('BTN', 0, ['9c', '8c'], { at: 40, limp: true }), R('HJ', 600, ['Kc', 'Td'], { at: 60 }),
      R('CO', 500, ['5h', '5c'], { at: 90 }), R('BTN', 700, ['As', 'Qd'], { at: 120 }), R('HJ', 600, ['8h', '7h'], { at: 150 }), R('CO', 500, ['Ks', 'Js'], { at: 180 })],
    coldcall: [R('BB', 500, ['5s', '5d'], { at: 2, villainPos: 'BTN', three: false }), R('SB', 600, ['Td', '9d'], { at: 70, villainPos: 'CO', three: false })],
    threebet: [{ position: 'BTN', villainPos: 'CO', openAmount: 500, amount: 1500, cc: 0, cards: ['Ah', 'Kh'], rate: r, at: now - 2 * D }],
  };
  return `<div class="sys-ls-sample" inert aria-hidden="true">${playerItemHTML(sample, null)}</div>`;
}

// ---------- 自分（名前と、計測卓で数えた自分の数字） ----------
function openMe(refreshParent) {
  page('自分', () => `
    <div class="sys-group">
      <button class="sys-row" data-act="name"><span>名前<small>計測卓の席のメニューなどに出ます</small></span><em>${esc(myName())}</em>${icon.pen}</button>
    </div>
    <h2 class="sys-sub">アプリ上の名前</h2>
    <div class="sys-app-names">${appNamesHTML(state.me.appNames)}</div>
    <p class="hint sys-note">waitinglist などでの自分の名前です。スクショの読み取りで、自分の席を見つけるのに使います。</p>
    <h2 class="sys-sub">VPIP / PFR / 3bet / Ft3</h2>
    ${statRates(state.me.stats).hands ? statsTableHTML(state.me.stats) : '<div class="dt-none">まだ計測していません（計測卓で自分の席に座ると数えます）</div>'}
    <p class="hint sys-note">数字は %（四捨五入）です。3bet は、3bet できた回数のうち 3bet した割合です。</p>`,
  async (b, draw) => {
    if (b.dataset.act === 'app-add' || b.dataset.act === 'app-del') {
      if (b.dataset.act === 'app-add') {
        if (!(await addAppName(state.me.appNames, { ownName: state.me.name, isMe: true }))) return;
      } else removeAppName(state.me.appNames, b);
      commit();
      draw();
      return;
    }
    if (b.dataset.act !== 'name') return;
    const input = await promptDialog({ title: '自分の名前', value: myName(), okText: '保存' });
    if (input == null) return;
    const name = input || '自分'; // 空にしたら「自分」に戻す
    if (name === state.me.name) return;
    state.me.name = name;
    commit();
    draw();
    refreshParent();
  });
}

// ---------- タグ・所属の編集（名前変更・並び替え・削除） ----------
function openNameList(type, refreshParent) {
  const isTag = type === 'tags';
  const label = isTag ? 'タグ' : '所属';
  const list = () => (isTag ? state.tags : state.affiliations);
  const field = isTag ? 'tagIds' : 'affiliationIds';
  const usage = (id) => state.players.filter((p) => p[field].includes(id)).length;

  page(`${label}の編集`, () => {
    const items = list();
    return `
      <p class="hint sys-note">名前をタップで変更、矢印で表示順を変更できます。${isTag ? '' : 'この順番で一覧のタブに並びます。'}</p>
      <div class="sys-group">
        ${items.length ? items.map((it, i) => `
          <div class="sys-row sys-item">
            <button class="sys-name" data-act="rename" data-id="${it.id}"><span>${esc(it.name)}</span><em>${!isTag && isPrivAff(it) ? '店舗だけ' /* プライベートはプレイヤーに付けない（v1.64.0〜） */ : `${usage(it.id)}人`}</em></button>
            <button class="ic ic-sm" data-act="up" data-id="${it.id}" ${i === 0 ? 'disabled' : ''} aria-label="上へ">${up}</button>
            <button class="ic ic-sm" data-act="down" data-id="${it.id}" ${i === items.length - 1 ? 'disabled' : ''} aria-label="下へ">${down}</button>
            ${!isTag && isFixedAff(it)
              ? '<i class="ic ic-sm" aria-hidden="true"></i>' /* REG・プライベートは削除できないのでゴミ箱を出さない（矢印の位置はそろえる） */
              : `<button class="ic ic-sm" data-act="del" data-id="${it.id}" aria-label="削除">${icon.trash}</button>`}
          </div>`).join('') : `<div class="dt-none">${label}はまだありません（プレイヤーの追加・編集画面で作れます）</div>`}
      </div>`;
  }, async (b, draw) => {
    const arr = list();
    const i = arr.findIndex((x) => x.id === b.dataset.id);
    if (i < 0) return;
    const it = arr[i];
    switch (b.dataset.act) {
      case 'rename': {
        if (!isTag && isFixedAff(it)) { toast(`${it.name} は名前を変えられません`); return; }
        const name = await promptDialog({ title: `${label}名の変更`, value: it.name, okText: '変更' });
        if (name == null || name === it.name) return;
        if (!name) { toast('名前を入力してください'); return; }
        if (arr.some((x) => x.name === name) || (!isTag && (isRegName(name) || isPrivName(name)))) { toast(`同じ名前の${label}があります`); return; }
        it.name = name;
        break;
      }
      case 'up': if (i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; break;
      case 'down': if (i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; break;
      case 'del': {
        if (!isTag && isFixedAff(it)) { toast(`${it.name} は削除できません`); return; }
        const n = usage(it.id);
        if (!isTag) {
          // 所属は0個にできないので、その所属しか持たない人がいたら削除しない
          const only = state.players.filter((p) => p.affiliationIds.length === 1 && p.affiliationIds[0] === it.id);
          if (only.length) {
            await confirmDialog({
              title: `「${it.name}」は削除できません`,
              message: `この所属しか持っていないプレイヤーが${only.length}人います（${only.slice(0, 3).map((p) => p.name).join('、')}${only.length > 3 ? ' など' : ''}）。先にそのプレイヤーの所属を変更してください。`,
              okText: 'OK',
              alert: true,
            });
            return;
          }
        }
        const sets = isTag ? 0 : state.rakeSets.filter((e) => e.affId === it.id).length; // 店舗・レート・レーキの組（v52〜）
        const ok = await confirmDialog({
          title: `「${it.name}」を削除しますか？`,
          message: [n ? `${n}人のプレイヤーからこの${label}が外れます。` : '', sets ? `この店舗の組（レート・レーキ）も${sets}件消えます。` : ''].join(''),
          okText: '削除',
          danger: true,
        });
        if (!ok) return;
        arr.splice(i, 1);
        if (sets) state.rakeSets = state.rakeSets.filter((e) => e.affId !== it.id);
        state.players.forEach((p) => { p[field] = p[field].filter((x) => x !== it.id); });
        if (isTag) state.settings.tagFilter = state.settings.tagFilter.filter((x) => x !== it.id);
        toast('削除しました');
        break;
      }
    }
    commit();
    draw();
    refreshParent();
  });
}

// ---------- レートの編集 ----------
function openRates(refreshParent) {
  page('レートの編集', () => `
    <p class="hint sys-note">「SB-BB/BBante」の組み合わせです。タップした行がデフォルトになり、HH編集画面で最初に選ばれます。</p>
    <div class="sys-group">
      ${[...state.rates].sort(compareRate).map((r) => `
        <div class="sys-row sys-item">
          <button class="sys-name" data-act="default" data-id="${r.id}">
            <span class="radio ${r.id === state.defaultRateId ? 'on' : ''}"></span>
            <span>${esc(rateLabel(r, true))}</span>
            ${r.id === state.defaultRateId ? '<em class="badge">デフォルト</em>' : ''}
          </button>
          <button class="ic ic-sm" data-act="del" data-id="${r.id}" ${state.rates.length <= 1 ? 'disabled' : ''} aria-label="削除">${icon.trash}</button>
        </div>`).join('')}
    </div>
    <button class="btn btn-block" data-act="add">＋ レートを追加</button>`,
  async (b, draw) => {
    const id = b.dataset.id;
    switch (b.dataset.act) {
      case 'default': state.defaultRateId = id; break;
      case 'add':
        openRateForm(() => { draw(); refreshParent(); });
        return;
      case 'del': {
        if (state.rates.length <= 1) return;
        const r = state.rates.find((x) => x.id === id);
        const ok = await confirmDialog({
          title: `「${rateLabel(r, true)}」を削除しますか？`,
          message: '入力済みのRFI・3betの倍率は変わりません。',
          okText: '削除',
          danger: true,
        });
        if (!ok) return;
        state.rates = state.rates.filter((x) => x.id !== id);
        if (state.defaultRateId === id) state.defaultRateId = [...state.rates].sort(compareRate)[0].id; // 一番上のレートをデフォルトに
        break;
      }
    }
    commit();
    draw();
    refreshParent();
  });
}

// ---------- 店舗・レート・レーキの組（v52〜） ----------
function openShops(refreshParent) {
  page('店舗・レート・レーキ', () => {
    const shops = setShopList().filter((a) => setsOf(a.id).length);
    return `
    <p class="hint sys-note">計測卓で店舗を選ぶと、その店舗の組（レートとレーキ）が出ます。押すと修正・削除できます。店舗は所属から選びます（REG・プライベート以外）。</p>
    ${shops.length ? shops.map((a) => `
      <h2 class="sys-sub">${esc(a.name)}</h2>
      <div class="rk-list">${setsOf(a.id).map((e) => setRowHTML(e)).join('')}</div>`).join('') : '<div class="dt-none">まだありません</div>'}
    <button class="btn btn-block rk-add" data-act="add">＋ 組を追加</button>`;
  },
  async (b, draw) => {
    const done = () => { draw(); refreshParent(); };
    if (b.dataset.act === 'add') openRakeSetForm({ onSaved: done });
    else if (b.dataset.act === 'set-edit') {
      const set = state.rakeSets.find((e) => e.id === b.dataset.id);
      if (set) openRakeSetForm({ set, onSaved: done, onDeleted: done });
    }
  });
}

// ---------- テスト用アプリ（P-Memo β。v64〜。ユーザー指定） ----------
// 基本のタブの一番上。テスト用アプリだけに出す
const betaGroupHTML = () => (IS_BETA ? `
    <div class="sys-group sys-beta">
      <div class="sys-row sys-row-static"><span>テスト用アプリ（P-Memo β）<small>本番のアプリとは別のデータです。本番のデータには書き込みません</small></span>${BUILD ? `<em>配信 ${esc(BUILD)}</em>` : ''}</div>
      <button class="sys-row" data-act="beta-copy"><span>本番のデータをコピー<small>このテスト用アプリのデータを、本番のアプリのデータで置き換えます</small></span>${icon.chevron}</button>
      ${undoRowHTML()}
    </div>` : '');

/** 本番のアプリのデータを読んで、テスト用アプリのデータを置き換える（本番のデータは読むだけ） */
async function copyFromProd(refresh) {
  const s = await readProdState();
  if (!s || !Array.isArray(s.players)) {
    await confirmDialog({ title: '本番のデータがありません', message: 'この端末の本番のアプリ（NGD P-Memo）に、データが見つかりませんでした。', okText: 'OK', alert: true });
    return;
  }
  const ok = await confirmDialog({
    title: '本番のデータをコピーしますか？',
    message: `本番のプレイヤー：${s.players.length}人\n\nこのテスト用アプリのデータ（${state.players.length}人）は、本番のデータで置き換わります。本番のデータは変わりません。\n${PREV_DAYS}日のあいだは「元に戻す」で、コピーの前のデータに戻せます。`,
    okText: 'コピー',
    danger: true,
  });
  if (!ok) return;
  await replaceKeeping(s, 'copy');
  refresh();
  toast(`本番のデータをコピーしました（${s.players.length}人）`);
}

// ---------- プライベート卓（v1.64.0〜。ユーザー指定） ----------
// 店舗が「プライベート」の計測卓で数えた数字を、日付ごとに一覧で見る・書き出す（新しい日付から10日分。track.js の privDayRows）
// 自分・REG の人・名前なしも含めて全員出す（ユーザー指定。卓の数字の一覧・コピーとは違う）
let privSel = null; // 選んでいる日付（なければ一番新しい日）
const privDaysList = () => (state.privDays || []).map((d) => d.day);
function privTabHTML(fixed = null) {
  const days = privDaysList();
  // fixed：見本で出す日付（選んでいる日付 privSel は変えない）
  if (!fixed && !days.includes(privSel)) privSel = days[0] || null;
  const sel = fixed || privSel;
  const rows = sel ? privDayRows(sel) : [];
  const f = (x) => (x == null ? '-' : String(x));
  return `
    <p class="hint sys-note">店舗が「プライベート」の計測卓で数えた数字を、日付ごとに残します（新しい日付から10日分）。自分・REG の人・名前なしも含めて全員出します。プライベート卓では額を聞かず、RFI などの記録も作りません。</p>
    ${days.length ? `
    <div class="pv-days" role="group" aria-label="日付">${days.map((d) => `<button class="chip chip-toggle ${d === sel ? 'on' : ''}" data-act="priv-day" data-day="${d}">${privDayLabel(d)}</button>`).join('')}</div>
    <div class="tk-dl-wrap pv-wrap"><table class="tk-dl-table pv-table">
      <thead><tr><th class="tk-dl-name">名前</th><th>VPIP</th><th>PFR</th><th>3bet</th><th>Ft3</th><th>ハンド</th></tr></thead>
      <tbody>${rows.map((r) => `<tr${r.me ? ' class="pv-me"' : ''}>
        <td class="tk-dl-name">${esc(r.name)}</td>${[r.vpip, r.pfr, r.tb, r.ft3].map((v) => `<td>${f(v)}</td>`).join('')}<td class="tk-dl-h">${r.hands}</td></tr>`).join('')}</tbody>
    </table></div>
    <small class="hint pv-hint">数字は %（四捨五入）。「-」はまだ数える機会がない</small>
    <div class="pv-fallback"></div>
    <div class="rk-btns pv-btns">
      <button class="btn" data-act="priv-csv">ファイルで保存（CSV）</button>
      <button class="btn btn-primary" data-act="priv-copy">${icon.copy}コピー</button>
    </div>
    <button class="btn btn-primary pv-sheet" data-act="priv-sheet">${icon.copy}スプレッドシート用にコピー</button>
    <small class="hint pv-hint">コピーは Excel にそのまま貼れる形（1行目が見出し）。割合と回数（VPIP・PFR の回数、3bet と Ft3 の回数と機会）を書き出します。スプレッドシート用は見出しなしで、日付・名前・ハンド数・コール回数・レイズ回数・3bet機会・3bet回数・被3bet回数・3betへのfold の順</small>`
    : '<div class="dt-none">まだありません（計測卓の店舗を「プライベート」にして数えると、ここに日付ごとに出ます）</div>'}`;
}
// sheet：スプレッドシート用（見出しなし・回数だけ。track.js の privSheetText。v1.66.3〜）
async function privCopy(b, sheet = false) {
  if (!privSel) return;
  const text = sheet ? privSheetText(privSel) : privExportText([privSel], '\t');
  try { await navigator.clipboard.writeText(text); toast(`${privDayLabel(privSel)}の数字をコピーしました${sheet ? '（スプレッドシート用）' : ''}`); return; } catch { /* 下の欄で */ }
  const box = b.closest('.page-inner')?.querySelector('.pv-fallback');
  if (!box) return;
  box.innerHTML = `<small class="hint">長押しで選んでコピーしてください</small><textarea class="tk-copy-text" readonly rows="6">${esc(text)}</textarea>`;
  const ta = box.querySelector('textarea');
  setTimeout(() => { ta.focus(); ta.select(); }, 100);
}
function privCsv() {
  if (!privSel) return;
  // Excel で文字化けしないよう BOM 付きの UTF-8
  const blob = new Blob(['\ufeff' + privExportText([privSel], ',')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `private_${privSel}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('保存しました');
}

// ---------- 元に戻す（v1.64.0〜。ユーザー指定） ----------
// 復元・本番のデータのコピーで置き換える前のデータに戻す（store.js の replaceKeeping / undoReplace）
const PREV_KIND = { restore: '復元', copy: '本番のデータのコピー' };
const undoRowHTML = () => (prevInfo ? `
      <button class="sys-row" data-act="undo-replace"><span>元に戻す<small>${fmtDateTime(prevInfo.at)} の${PREV_KIND[prevInfo.kind] || '置き換え'}の前のデータ（${prevInfo.players}人）に戻します。${fmtDate(prevInfo.at + PREV_DAYS * 864e5)} まで</small></span>${icon.chevron}</button>` : '');
const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

async function undoPrev(refresh) {
  const info = prevInfo;
  if (!info) return;
  const what = PREV_KIND[info.kind] || '置き換え';
  const ok = await confirmDialog({
    title: `${what}の前に戻しますか？`,
    message: `${fmtDateTime(info.at)} の${what}の前のデータ（${info.players}人）に戻します。\n\n今のデータ（${state.players.length}人）は置き換わります。${what}の後に入れた記録も消えます。`,
    okText: '元に戻す',
    danger: true,
  });
  if (!ok) return;
  const done = await undoReplace();
  refresh();
  toast(done ? `${what}の前に戻しました` : '戻せるデータがありませんでした');
}

// この端末の保存が「消されない設定」になっているか（navigator.storage.persisted。v1.64.0〜）
// お願い（persist）は起動のたびに store.js の load でしている。Chrome は確認を出さずに、ホーム画面に追加したかなどで決める
let persisted = null;
const persistRowHTML = () => (persisted === null ? '' : `
      <${persisted ? 'div' : 'button'} class="sys-row${persisted ? ' sys-row-static' : ''}"${persisted ? '' : ' data-act="persist"'}><span>この端末の保存<small>${persisted
        ? 'ブラウザの空きが少なくなっても、このアプリのデータは消されません'
        : 'ブラウザの空きが少なくなると、データが消されることがあります。ホーム画面に追加して使うと「消されない」になりやすくなります。押すともう一度お願いします'}</small></span><em>${persisted ? '消されない' : '通常'}</em>${persisted ? '' : icon.chevron}</${persisted ? 'div' : 'button'}>`);

// ---------- バックアップ ----------
function fmtDateTime(t) {
  if (!t) return 'まだありません';
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function openBackup(refreshParent) {
  page('バックアップ', () => `
    <div class="sys-group">
      <div class="sys-row sys-row-static"><span>最終バックアップ${backupDue() ? '<i class="alert-dot"></i>' : ''}<small>「共有して保存」をした日時</small></span><em>${fmtDateTime(state.settings.lastBackupAt)}</em></div>
      <div class="sys-row sys-row-static"><span>プレイヤー数</span><em>${state.players.length}人</em></div>
      ${persistRowHTML()}
    </div>
    <h3 class="sys-h">書き出し</h3>
    <div class="sys-group">
      <button class="sys-row" data-act="download"><span>ファイルとして保存<small>端末の「ダウンロード」フォルダに保存します</small></span>${icon.chevron}</button>
      ${canShareFile() ? `<button class="sys-row" data-act="share"><span>共有して保存<small>Googleドライブなど、共有先のアプリに保存します（.txt）</small></span>${icon.chevron}</button>` : ''}
    </div>
    ${notifySupported() ? `<div class="sys-group">
      <div class="sys-row sys-row-static">
        <span>アプリアイコンでも知らせる<small>最終バックアップ後の更新から${BACKUP_DAYS}日以上たったら通知を出します（アイコンにドットが付きます）</small></span>
        <button class="switch ${state.settings.backupNotify ? 'on' : ''}" data-act="notify" role="switch" aria-checked="${!!state.settings.backupNotify}"><i></i></button>
      </div>
    </div>` : ''}
    <h3 class="sys-h">読み込み</h3>
    <div class="sys-group">
      <label class="sys-row" for="backup-file"><span>バックアップから復元<small>今入っているデータは、ファイルの内容に置き換わります</small></span>${icon.chevron}</label>
      <input type="file" id="backup-file" accept=".json,.txt,application/json,text/plain" hidden>
      ${undoRowHTML()}
    </div>
    <p class="hint sys-note">最終バックアップから${BACKUP_DAYS}日以上たっている更新があると、設定ボタンに赤い点が付きます（「共有して保存」で消えます）。<br>機種変更やアプリの入れ直しのときは、書き出したファイルを新しい端末で読み込むと元に戻せます。<br><b class="warn">注意：復元すると、今入っている元のデータはすべて置き換わります。</b>${PREV_DAYS}日のあいだは「元に戻す」で復元の前に戻せますが、必要なら先に「ファイルとして保存」で書き出してください。</p>`,
  async (b, draw) => {
    try {
      if (b.dataset.act === 'download') { downloadBackup(); toast('保存しました'); }
      if (b.dataset.act === 'share') { await shareBackup(); toast('バックアップしました'); syncBackupNotice(); }
      if (b.dataset.act === 'undo-replace') await undoPrev(() => {});
      if (b.dataset.act === 'persist') {
        const v = await navigator.storage?.persist?.().catch(() => false);
        persisted = !!v;
        toast(v ? '消されない設定になりました' : 'ブラウザが許可しませんでした（ホーム画面に追加して使うと許可されやすくなります）');
      }
      if (b.dataset.act === 'notify') {
        const r = await setBackupNotify(!state.settings.backupNotify);
        if (r.reason === 'denied') toast('通知が許可されていません（端末の設定で許可してください）');
        commit();
        syncBackupNotice();
      }
    } catch (e) {
      if (e?.name !== 'AbortError') toast('書き出しに失敗しました');
    }
    draw();
    refreshParent();
  },
  // ファイル選択は change で拾う
  (el, close, draw) => {
    persisted = null;
    navigator.storage?.persisted?.().then((v) => { persisted = !!v; draw(); }).catch(() => {});
    el.addEventListener('change', async (e) => {
      if (e.target.id !== 'backup-file') return;
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const { state: s, exportedAt } = await readBackup(file);
        const ok = await confirmDialog({
          title: 'このバックアップで置き換えますか？',
          message: `ファイル：${file.name}\n書き出し日時：${fmtDateTime(exportedAt)}\nプレイヤー：${s.players.length}人\n\n今入っている元のデータ（${state.players.length}人）は置き換わります。${PREV_DAYS}日のあいだは「元に戻す」で今のデータに戻せます。`,
          okText: '置き換える',
          danger: true,
        });
        if (!ok) return;
        await applyBackup(s);
        refreshParent();
        close();
        toast('復元しました');
      } catch (err) {
        await confirmDialog({ title: '読み込めませんでした', message: err.message, okText: 'OK', alert: true });
      }
    });
  });
}
