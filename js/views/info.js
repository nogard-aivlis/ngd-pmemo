// インフォメーション（使い方・特殊な記号の説明）
// ボタンは各画面の右上に置く（内容はどの画面でも共通）。押したときの処理はここで1つにまとめる
// 画面ごとに、一番関連が深いタブを最初に開く（infoButtonHTML の tab）
import { openSheet } from '../ui.js';
import { icon, dealerSVG } from '../icons.js';
import { cardHTML } from '../cards.js';
import { APP_VERSION } from '../version.js';
import { playerItemHTML } from './list.js';
import { historyHTML } from '../whatsNew.js';
import { tapScreensHTML, bindTap, mountTap } from './infoTap.js';
import { tableTapHTML } from './infoTapTable.js';
import { hhTapHTML } from './infoTapHH.js';
import { rangeTapHTML } from './infoTapRange.js';
import { etcTapHTML } from './infoTapEtc.js';

/** 右上に置くインフォメーションボタン（cls：追加のクラス、tab：最初に開くタブ） */
export const infoButtonHTML = (cls = '', tab = 'list') =>
  `<button class="ic ${cls}" data-info="${tab}" aria-label="インフォメーション">${icon.info}</button>`;

// 計測卓の画面と同じ見た目の小さな見本（v50〜。説明の横に実際のアイコン・ボタンを出す。押しても何も起きない）
export const tk = (html, cls = '') => `<span class="info-tk ${cls}" aria-hidden="true">${html}</span>`;
export const TK = {
  table: `<span class="info-ico info-ico-tk" aria-label="卓のアイコン">${icon.table}</span>`,
  dealer: () => tk(dealerSVG(), 'info-tk-dealer'),
  d: tk('<i class="tk-dbtn">D</i>'),
  coins: (n) => tk(`<span class="tk-coins">${'<i></i>'.repeat(n)}</span>`),
  hh: tk('<span class="tk-hh"><span class="hh-btn"><span>HH</span></span>入力</span>'),
  cam: tk(`<span class="tk-cam">${icon.camera}</span>`),
  data: tk(`<span class="tk-data">${icon.stats}</span>`),
  held: tk('<span class="tk-hh is-held"><span class="hh-btn"><span>HH</span></span>続き</span>'),
  reset: tk('<span class="tk-reset">リセット</span>'),
  size: tk('<span class="tk-size"><span class="on">9人</span><span>10人</span></span>'),
  next: tk('<span class="btn btn-primary tk-next">次へ</span>'),
  back: tk('<span class="btn tk-back">戻る（2/5）</span>'),
  rate: tk('<span class="tk-rate">100-200 ▾</span>'),
  shop: tk('<span class="tk-shop"><b>Club Ace</b><span>5% 4bb</span><span>▲0.5bb</span></span>'),
  shopUnset: tk('<span class="tk-shop is-unset"><span class="tk-q">店舗 ?</span></span>'),
  rakeUnset: tk('<span class="tk-shop"><b>Club Ace</b><span class="tk-q">レーキ ?</span></span>'),
  mk: (cs) => tk(`<span class="tk-mk">${[...cs].map((c) => `<i class="tk-mk-${c}">${c}</i>`).join('')}</span>`),
  clock: tk('<span class="tk-hands"><b class="tk-clock">22:46</b>今日 12ハンド</span>'),
  board: tk(`<span class="tk-board">${[0, 1, 2, 3, 4].map(() => cardHTML(null)).join('')}</span>`),
};

/*
 * はじめに（v63〜。ユーザー指定）：おすすめの初めの設定と使い方の手順。
 * 画面の見本は、アプリと同じ部品（クラス）で小さく描く（画像は使わない。押しても何も起きない inert）。押す所は黄色の枠（.gd-hl）
 */
const gdHL = (html) => `<span class="gd-hl">${html}</span>`;
// 項目がいくつもあるときは、枠の代わりに文の番号と同じ黄色の丸い番号を付ける
const gdNum = (n, html) => `<span class="gd-num"><i class="gd-badge">${n}</i>${html}</span>`;
const gdScreen = (html, cls = '') => `<div class="gd-screen ${cls}" inert aria-hidden="true">${html}</div>`;
const gdStep = (no, title, body) => `<section class="info-sec gd-step"><h2><span class="gd-no">${no}</span>${title}</h2>${body}</section>`;
const gdOl = (items) => `<ol class="gd-ol">${items.map((t) => `<li>${t}</li>`).join('')}</ol>`;
const gdNote = (t) => `<p class="gd-note">${t}</p>`;
// 見本の部品
const gdBtn = (ic, hl = false) => { const h = `<button class="ic" tabindex="-1">${ic}</button>`; return hl ? gdHL(h) : h; };
const gdTop = (hl = '') => `<header class="topbar"><h1>Players</h1>${gdBtn(icon.table, hl === 'table')}<span class="topbar-sp"></span>${gdBtn(icon.info)}${gdBtn(icon.sliders)}${gdBtn(icon.gear, hl === 'gear')}</header>`;
const gdSysBar = (tab) => `<header class="page-bar"><button class="ic" tabindex="-1">${icon.back}</button><h1>システム</h1><span class="sys-head-ver">${APP_VERSION}</span>${gdBtn(icon.info)}</header>
  <nav class="tabs sys-tabs">${[['base', '基本'], ['list', '一覧'], ['table', '計測卓'], ['priv', 'プライベート卓']].map(([id, l]) => `<span class="tab ${id === tab ? 'active' : ''}">${l}</span>`).join('')}</nav>`;
// 計測卓の席・卓のフェルト・席のメニュー（下から出るシート）の見本
const ACT_T = { r: 'R', c: 'C', f: 'F', x: 'X' };
const gdSeat = (no, name, pos, act = '', o = {}) => (o.empty
  ? `<span class="tk-seat is-empty"><i class="tk-no">${no}</i><span>空席 ＋</span></span>`
  : `<span class="tk-seat ${act === 'r' ? 'tk-s-r' : act === 'c' ? 'tk-s-c' : ''} ${o.me ? 'is-me' : ''}"><span class="tk-r1"><i class="tk-no">${no}</i><b>${name}</b></span><span class="tk-r2"><em class="tk-pos">${pos}</em>${act ? `<span class="tk-act tk-a-${act}">${ACT_T[act]}</span>` : ''}</span></span>`);
const gdFelt = (html) => `<div class="gd-felt">${html}</div>`;
const gdArrow = '<span class="gd-arrow">→</span>';
const gdSheet = (title, sub, rows) => `<div class="gd-sheet"><div class="gd-sheet-title">${title}${sub ? `<small>${sub}</small>` : ''}</div>${rows.map((r) => (r.sep
  ? `<div class="tk-m-sep">${r.sep}</div>`
  : (() => { const h = `<button class="pick-row tk-m-row ${r.cls || ''}" tabindex="-1"><span class="pick-name">${r.label}</span></button>`; return r.n ? gdNum(r.n, h) : r.hl ? gdHL(h) : h; })())).join('')}</div>`;
const gdSub = (t) => `<h3 class="gd-sub">${t}</h3>`;
// 空席のメニューの見本（v1.66.1〜。座らせる人のボタン・タブ付きのプレイヤー一覧・ボタンの行を1枚に）
const gdAct = (label, cls = '') => `<span class="tk-es-act ${cls}"><span class="pick-name">${label}</span></span>`;
const gdPRow = (name, aff) => `<span class="pick-row"><span class="pick-name">${name}</span><span class="pp-aff">${aff}</span></span>`;
const gdEmptySheet = () => `<div class="gd-sheet"><div class="gd-sheet-title gd-es-title">4番の席<small>空席</small><span class="tk-es-lead">座らせるプレイヤーを選んでください</span></div>
  <div class="tk-es-acts gd-es-acts">${gdNum(1, gdAct('自分', 'tk-m-me'))}${gdNum(2, gdAct('名前なし'))}${gdAct('＋ 新規登録')}</div>
  <div class="tk-es-box"><nav class="tabs tk-pp-tabs tk-es-tabs">${['全て', 'Club Ace', 'REG', '履歴'].map((x, k) => `<span class="tab ${k === 1 ? 'active' : ''}">${x}</span>`).join('')}</nav>
    <div class="pick-list tk-es-list">${gdNum(3, gdPRow('たけし', 'Club Ace'))}${gdPRow('ゆうこ', 'Club Ace')}</div></div>
  ${gdNum(6, '<span class="tk-es-btn"><span class="pick-name">ここをボタンにする（デッドボタン）</span></span>')}</div>`;
// 記録を見る：一覧の枠の見本（見本のデータ。保存しない）
function gdCardHTML() {
  const r = { sb: 100, bb: 200, ante: 0 }, D = 86400000, now = Date.now();
  const R = (position, amount, cards, days, o = {}) => ({ position, amount, limp: false, cards, rate: r, at: now - days * D, ...o });
  const p = { id: 'gd-sample', name: 'ノガード', affiliationIds: [], tagIds: [], traits: ['3bet に弱い', '', ''], memo: '', seatedDay: null, hh: [], tbView: 'x',
    stats: { CO: { h: 40, v: 12, p: 9, to: 8, t: 2, fo: 3, ff: 2 } },
    rfi: [R('CO', 500, ['As', 'Kd'], 1), R('BTN', 500, ['7s', '6s'], 3, { vsPos: 'SB', vsAct: '3', vsAmount: 2000, myAct: 'f' }), R('HJ', 600, ['Qh', 'Qd'], 10), R('CO', 600, ['9c', '8c'], 60)],
    coldcall: [R('BB', 500, ['5s', '5d'], 2, { villainPos: 'BTN', three: false })],
    threebet: [] };
  return `<div class="gd-card">${playerItemHTML(p, null)}</div>`;
}
const gdRow = (label, sub, em, n = 0) => { const h = `<div class="sys-row"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><em>${em}</em>${icon.chevron}</div>`; return n ? gdNum(n, h) : h; };

const startHTML = () => [
  `<p class="info-p gd-lead">初めて使うときの、おすすめの順番です。黄色の枠のところを押します。設定はあとからいつでも変えられます。</p>`,
  gdStep(1, 'ホーム画面に追加', gdOl([
    'Chrome でこのアプリを開き、右上の ⋮ を押す',
    '「ホーム画面に追加」（または「アプリをインストール」）を押す',
    'ホーム画面のアイコンから開く。オフラインでも使え、スクショを共有メニューから読み取れるようになる',
  ]) + gdScreen(`<div class="gd-chrome"><span class="gd-url">ngd-pmemo</span>${gdHL('<b class="gd-dots">⋮</b>')}</div>
    <div class="gd-menu"><span>新しいタブ</span><span>履歴</span><span>共有…</span>${gdHL('<span>ホーム画面に追加</span>')}<span>設定</span></div>`, 'gd-sc-chrome')),
  gdStep(2, 'システム → 基本', gdOl([
    '一覧の右上の歯車でシステムを開く',
    '<b>自分</b>：名前と、waitinglist などでの自分の名前（アプリ上の名前）。スクショの読み取りで自分の席を見つけるのに使う',
    '<b>タグの編集</b>：プレイヤーに付けたい印（一覧の絞り込みにも使える）',
    '<b>所属の編集</b>：よく行く店舗を入れる（計測卓で店舗を選ぶと、座った人にその所属が付く）。<b>店舗名は短い名前がおすすめ</b>（卓の真ん中や一覧のチップに出るため）',
    '<b>レートの編集</b>：よく遊ぶレート（100-200 など）。押したものが次からの初期値になる',
  ]) + gdScreen(gdTop('gear'), 'gd-sc-top') + gdScreen(`${gdSysBar('base')}<div class="gd-pad"><div class="sys-group">${gdRow('自分', '計測卓の自分の数字', '自分', 2)}</div>
    <div class="sys-group">${gdRow('タグの編集', '', '4件', 3)}${gdRow('所属の編集', '', '3件', 4)}${gdRow('レートの編集', '', '100-200', 5)}</div></div>`)),
  gdStep(3, 'システム → 計測卓', gdOl([
    'システムの「計測卓」のタブ →「店舗・レート・レーキ」',
    '「＋ 組を追加」で、店舗（所属から選ぶ）・レート・レーキを1つの組にして登録する。レーキは空のままでもよく、あとから直せる',
    '計測卓で店舗を選ぶと、その店舗の組が出て、押すとレートとレーキが卓に入る',
  ]) + gdScreen(`${gdSysBar('table')}<div class="gd-pad"><div class="sys-group">${gdRow('店舗・レート・レーキ', '計測卓で店舗を選ぶと出る組', '0件', 1)}</div>
    <div class="gd-center">${gdNum(2, '<button class="btn btn-block rk-add" tabindex="-1">＋ 組を追加</button>')}</div></div>`)),
  gdStep(4, '計測卓で数える', gdSub('① 卓を開く') + gdOl([
    'アプリを開くと計測卓が出る。9人卓（10人に切り替えられる）',
    'プレイヤーの一覧（メモ）へは「計測卓」の右のノートのアイコン、一覧から卓へは左上の卓のアイコンで行き来する',
  ]) + gdScreen(gdTop('table'), 'gd-sc-top')
    + gdSub('② まずは名前なしで座らせる') + gdOl([
      '自分の席の「空席 ＋」を押して「自分」を選ぶ（自分の席がいつも一番下になる）',
      'ほかの人の席は「名前なし」で座らせておけば、すぐ数え始められる',
      '登録済みの人は、その下の一覧から選ぶ（タブで店舗・REG・履歴に絞れる。今日この卓に座った人は一番上）',
      '名前はあとから付けられる：席を長押し →「新しく登録する」か「登録済みのプレイヤーに付け替える」。それまでに数えた数字と記録もその人に移る',
      'スクショがあれば、右上のカメラのボタンで名前を読み取って座らせることもできる（waitinglist か神田むさぽのアプリのスクショに対応）',
      'ボタンの席は、席のメニューの「ここをボタンにする」で決める（「次へ」で次の席に動く）',
    ]) + gdScreen(gdFelt(gdSeat(4, '', '', '', { empty: true })) + gdEmptySheet())
    + gdSub('③ 店舗を選ぶ') + gdOl([
      '卓の真ん中の「店舗 ?」を押して店舗を選び、組を押す（レートとレーキが入る）。座っている人にはその店舗の所属が付く',
    ]) + gdScreen(gdFelt(`${gdHL(TK.shopUnset)}${TK.rate}`), 'gd-sc-mid')
    + gdSub('④ タップでアクション') + gdOl([
      '席を押すたびに fold → raise → call と変わる',
      'raise にすると額の数字入力が開く。入れなくても先に進める（入れると RFI などの記録に額が入る）',
    ]) + gdScreen(gdFelt(`${gdSeat(5, '？', 'HJ', 'f')}${gdArrow}${gdSeat(5, '？', 'HJ', 'r')}${gdArrow}${gdSeat(5, '？', 'HJ', 'c')}`))
    + gdSub('⑤ 2回目のアクションは 3bet への対応まで') + gdOl([
      '席に入れるのは、1人1つ目のアクションだけ',
      'オープンした人が 3bet されたら、その人の札（「500・3bet に ?」）を押し、数字入力の下の fold / call / 4bet で対応を入れる（cold 4bet を受けたら 5bet）。3bet の数字入力で OK を押すと、この入力が自動で開く（プライベート卓は 3bet にしたとき）',
      'ここまでで RFI の記録（3bet への対応）と Ft3 に入る。その先のアクションは HH で入れる',
    ]) + gdScreen(`<div class="gd-felt gd-felt-col">${gdSeat(3, '？', 'CO', 'r')}${gdHL('<span class="tk-pill">500・3bet に ?</span>')}
      <div class="tk-pad"><div class="tk-pad-head"><span class="tk-pad-grip">⋮⋮</span><span class="tk-pad-title">3番 ？（CO）</span></div>
        <div class="tk-pad-label">オープン額</div><div class="tk-pad-disp"><small>2.5bb</small><b>500</b></div>
        <div class="tk-pad-label">3bet（6番）に</div>${gdHL('<div class="tk-pad-resp"><button tabindex="-1">4bet</button><button tabindex="-1">call</button><button tabindex="-1">fold</button></div>')}</div></div>`)
    + gdSub('⑥ 次へ・戻る') + gdOl([
      '1ハンド終わったら「次へ」：数えて保存し、ボタンが次の席へ動く。RFI・cc・3cc・3bet・リンプの記録も自動でできる（ハンドは空）',
      '間違えたら「戻る」（5回まで。そのハンドで作った記録も消える）',
    ]) + gdScreen(gdFelt(`${TK.back}${gdHL(TK.next)}`), 'gd-sc-mid')
    + gdSub('⑦ 長押しで席のメニュー') + gdOl([
      'VPIP / PFR / 3bet / Ft3',
      '名前を押すと詳細、右上のペンで編集、格子でレンジ表',
      '名前の右のカード欄で、そのハンドの記録にハンドを入れられる',
      '名前なしの人は「新しく登録する」「登録済みのプレイヤーに付け替える」で名前を付ける',
    ]) + gdScreen(gdSheet('5番 名前なし', '', [{ label: 'ここをボタンにする' }, { label: '一時離席' }, { sep: '名前なしの人' }, { label: '新しく登録する', n: 4 }, { label: '登録済みのプレイヤーに付け替える', n: 4 }]))),
  gdStep(5, 'HH を卓から入れる', gdOl([
    '卓の右上の「HH 入力」を押すと、ハンドのリストが出る（今＝入力中のハンド、1＝1つ前…5つ前まで。フロップまで行ったハンドだけ押せる）',
    'ハンドを選ぶと、シチュエーション・オリジナル・コーラーが卓から決まった状態で開く（レート・オープン額・ボードも入る）',
    'アクションを順に押していく。bet・raise は額を入れる（忘れたら「額を忘れた」）。ボードは上の帯からいつでも入れられる',
    '最後の画面で、参加者ごとにハンドと備考を入れて保存。参加者全員に、その人から見た HH が入る（自分には入らない。名前なしの人は登録すると移る）',
    '途中で「保留」すると、卓の「HH 入力」が「続き」になり、同じところから続けられる',
  ]) + gdScreen(`<div class="gd-hhbar">${gdNum(1, TK.hh)}</div><div class="gd-sheet"><div class="gd-sheet-title">HH を入力するハンド</div><div class="hl-list">
    ${gdNum(2, '<button class="hl-row" tabindex="-1"><b class="hl-no">今</b><span class="hl-l1"><b>SRP</b><span>オリジナル 名前なし（3番）</span></span><small class="hl-l2">c 6番 自分</small></button>')}
    <button class="hl-row" tabindex="-1"><b class="hl-no">1</b><span class="hl-l1"><b>3BP</b><span>オリジナル 自分</span></span><small class="hl-l2">c 3番 名前なし</small></button>
    <button class="hl-row" tabindex="-1" disabled><b class="hl-no">2</b><span class="hl-l1"><b>SRP</b></span><small class="hl-l2">フロップなし</small></button>
    <button class="hl-free" tabindex="-1">任意入力（卓の人全員から選ぶ）</button></div></div>`)),
  gdStep(6, '記録を見る', gdOl([
    '一覧の枠：VPIP の行と、RFI・cc・3cc・3bet の額（倍率）とハンド。見出し（RFI など）を押すとその記録の追加',
    '枠を押すと詳細：記録の一覧（押すと編集・長押しで削除）、外見・メモ・HH',
    '右下の格子でレンジ表：記録したハンドが記号で重なり、塗って推定レンジを作れる',
    '古い記録は薄く、ハンドは新しい8個まで出る（システム →「一覧」で変えられる）',
  ]) + gdScreen(gdCardHTML(), 'gd-sc-card')),
].join('');

const TABS = [
  { id: 'start', label: 'はじめに', html: startHTML },
  {
    id: 'list',
    label: '詳細', // v63 までは「一覧・詳細」（タブが増えて長くなるため。ユーザー指定）
    // v1.65.3〜 押して調べる確認画面（infoTap.js）。v1.66.0 で下の「すべての説明」（今までの説明）を消した（説明が二重になり食い違うため。ユーザー指定）
    html: tapScreensHTML,
  },
  {
    id: 'hh',
    label: 'HH',
    html: hhTapHTML,
  },
  {
    id: 'range',
    label: 'レンジ表',
    html: rangeTapHTML,
  },
  {
    id: 'table',
    label: '計測卓',
    // v1.65.3〜 押して調べる確認画面（infoTapTable.js）
    html: tableTapHTML,
  },
  {
    id: 'etc',
    label: 'そのほか',
    html: etcTapHTML,
  },
  // バージョンアップの履歴（v64〜。新しい順、最新から5個を開く。それより前は見出しだけで＋で開く。ユーザー指定）
  { id: 'hist', label: '履歴', html: () => `<p class="info-p">バージョンアップの履歴（新しい順）。今のバージョンは ${APP_VERSION}</p>${historyHTML()}` },
];

export function openInfoSheet(tab = 'list') {
  let cur = TABS.some((t) => t.id === tab) ? tab : 'list';
  openSheet({
    kind: 'page',
    render(el, close) {
      el.innerHTML = `
        <header class="page-bar">
          <button class="ic" data-act="close" aria-label="閉じる">${icon.close}</button>
          <h1>インフォメーション</h1>
        </header>
        <nav class="tabs info-tabs" id="info-tabs"></nav>
        <div class="page-body scroll"><div class="page-inner info-body" id="info-body"></div></div>`;
      const tabsEl = el.querySelector('#info-tabs');
      const body = el.querySelector('#info-body');
      const draw = () => {
        tabsEl.innerHTML = TABS.map((t) => `<button class="tab ${t.id === cur ? 'active' : ''}" data-act="info-tab" data-tab="${t.id}">${t.label}</button>`).join('');
        body.innerHTML = TABS.find((t) => t.id === cur).html();
        mountTap(body); // 確認画面を描いた後の処理（計測卓の席を置く。v1.65.3〜）
        body.parentElement.scrollTop = 0;
      };
      draw();
      bindTap(el, body.parentElement); // 「詳細」タブの確認画面を押したときの説明（v1.65.3〜）
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') close();
        else if (b.dataset.act === 'info-tab') { cur = b.dataset.tab; draw(); }
      });
    },
  });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-info]');
  if (b) openInfoSheet(b.dataset.info);
});
