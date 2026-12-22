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

// まだ意味を確認していない項目
const TBD = '<span class="info-tbd">（確認中）</span>';

/** 記号と説明の表 */
// 1行（項目＋説明）ごとに div で包み、行単位で縞模様の背景を付ける
const dl = (rows) => `<dl class="info-dl">${rows.map(([k, v]) => `<div class="info-row"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const sec = (title, body) => `<section class="info-sec"><h2>${title}</h2>${body}</section>`;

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
    '一覧の左上の卓のアイコンを押す。9人卓（10人に切り替えられる）の卓が出る',
  ]) + gdScreen(gdTop('table'), 'gd-sc-top')
    + gdSub('② まずは名前なしで座らせる') + gdOl([
      '自分の席の「空席 ＋」を押して「自分」を選ぶ（自分の席がいつも一番下になる）',
      'ほかの人の席は「名前なし（あとで登録できます）」で座らせておけば、すぐ数え始められる',
      '名前はあとから付けられる：席を長押し →「新しく登録する」か「登録済みのプレイヤーに付け替える」。それまでに数えた数字と記録もその人に移る',
      'スクショがあれば、右上のカメラのボタンで名前を読み取って座らせることもできる（waitinglist か神田むさぽのアプリのスクショに対応）',
      'ボタンの席は、席のメニューの「ここをボタンにする」で決める（「次へ」で次の席に動く）',
    ]) + gdScreen(gdFelt(gdSeat(4, '', '', '', { empty: true })) + gdSheet('4番の席', '空席', [
      { sep: '座らせる' }, { label: '自分', cls: 'tk-m-me', n: 1 }, { label: '名前なし（あとで登録できます）', n: 2 }, { label: '新しく登録して座らせる' },
      { sep: 'ボタン' }, { label: 'ここをボタンにする', n: 5 }]))
    + gdSub('③ 店舗を選ぶ') + gdOl([
      '卓の真ん中の「店舗 ?」を押して店舗を選び、組を押す（レートとレーキが入る）。座っている人にはその店舗の所属が付く',
    ]) + gdScreen(gdFelt(`${gdHL(TK.shopUnset)}${TK.rate}`), 'gd-sc-mid')
    + gdSub('④ タップでアクション') + gdOl([
      '席を押すたびに fold → raise → call と変わる',
      'raise にすると額の数字入力が開く。入れなくても先に進める（入れると RFI などの記録に額が入る）',
    ]) + gdScreen(gdFelt(`${gdSeat(5, '？', 'HJ', 'f')}${gdArrow}${gdSeat(5, '？', 'HJ', 'r')}${gdArrow}${gdSeat(5, '？', 'HJ', 'c')}`))
    + gdSub('⑤ 2回目のアクションは 3bet への対応まで') + gdOl([
      '席に入れるのは、1人1つ目のアクションだけ',
      'オープンした人が 3bet されたら、その人の札（「500・3bet に ?」）を押し、数字入力の下の fold / call / 4bet で対応を入れる（cold 4bet を受けたら 5bet）',
      'ここまでで RFI の記録（3bet への対応）と Ft3 に入る。その先のアクションは HH で入れる',
    ]) + gdScreen(`<div class="gd-felt gd-felt-col">${gdSeat(3, '？', 'CO', 'r')}${gdHL('<span class="tk-pill">500・3bet に ?</span>')}
      <div class="tk-pad"><div class="tk-pad-head"><span class="tk-pad-grip">⋮⋮</span><span class="tk-pad-title">3番 ？（CO）</span></div>
        <div class="tk-pad-label">オープン額</div><div class="tk-pad-disp"><small>2.5bb</small><b>500</b></div>
        <div class="tk-pad-label">3bet（6番）に</div>${gdHL('<div class="tk-pad-resp"><button tabindex="-1">fold</button><button tabindex="-1">call</button><button tabindex="-1">4bet</button></div>')}</div></div>`)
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
    // v1.65.3〜 上に押して調べる確認画面（infoTap.js）。今までの説明は下に「すべての説明」として閉じた形で残す（ユーザー指定）
    html: () => tapScreensHTML() + '<details class="ix-all"><summary>すべての説明</summary>' + [
      sec('タブ', dl([
        ['全て', 'すべてのプレイヤー（名前順）'],
        ['所属', '所属ごとのプレイヤー（Club Ace など）。「REG」と「プライベート」は初めからある所属で、削除・名前の変更はできない（プライベートは計測卓の店舗だけに使い、プレイヤーの所属には付けない）'],
        ['更新順', '最後に記録・編集した順。日付は0時区切り。名前だけの1行で表示'],
        ['履歴', '計測卓に座らせた記録（90日分）'],
      ])),
      sec('プレイヤーの枠', dl([
        ['<span class="hh-btn info-ico-hh" aria-label="HH"><span>HH</span></span>', 'HH の自動入力を開く'],
        ['3bet x ／ 3bet 額', '3bet の数字を、倍率と額で切り替え'],
        ['[M]', 'メモがある'],
        ['[HH]', 'HH がある'],
        [`<span class="info-ico" aria-label="格子のアイコン">${icon.range}</span>`, 'レンジ表の一覧を開く'],
        ['見出し', 'RFI・cc・3cc・3bet を押すと、その記録の追加画面。記録がまだない欄は、詳細の「＋ 追加」から入れる。iso は手動で入れないので押せない。レンジ表は詳細の見出しのボタンか右下の格子から'],
      ])),
      sec('数字と記号', dl([
        ['2.5', 'RFI・cc：オープン額（コール額）÷ BB の倍率。簡易表示では額を1行に「・」で並べ（レートが2つ以上あるときはレートごとに1行で、行の頭にレート）、ハンドは額と分けて下の行にまとめる（新しい順。同じハンド・同じ対応は1つだけ。スートは問わず、スーテッドとオフスートは別。初めは新しい8個まで）'],
        ['+5', '簡易表示のハンドの行で、出し切れなかった残りの数（全部は詳細で見る。システムの「ハンドの表示」で数を変えられる・全部も出せる）'],
        ['薄い額・ハンド', '簡易表示で、古い記録（システムの「古い記録を薄くする」より前。初めは1ヶ月）。額は、その額の記録がみな古いとき薄くなる'],
        ['L', 'リンプ'],
        ['s', 'SB のオープン・リンプ（SB 以外の後ろに並ぶ）。簡易表示の cc では SB の cc'],
        ['b', '簡易表示の cc で、BB の cc（cc の欄の一番後ろに並ぶ。SB・BB 以外 → s → b の順）'],
        ['iso', '計測卓の「次へ」で作った、リンパーへのアイソレーションのレイズ。RFI の下に別の欄で出る（記録があるときだけ）。数字は額 ÷ BB の倍率。詳細ではハンドの横にリンプした人の席（vEP&MP）も出る'],
        ['3bet の数字', '3bet 額 ÷ 相手のオープン額の倍率'],
        ['(cc:1)', '3bet の前にコールした人数'],
        ['IP / OOP / bvb', '3bet の位置関係。自分と相手の席から自動で決まる（BB が SB に 3bet したときは bvb）。簡易表示ではこの順に1行ずつ額を並べ、ハンドは最後の行にまとめる'],
        ['?', '簡易表示の 3bet で、位置関係が決まらないもの（席がない・自分が BB で相手の席がない）'],
        ['A♠K♦ f', '簡易表示の RFI で、3bet を受けた後の対応（灰色の帯）。f＝fold、c＝call、4b＝4bet、3b＝対応を入れていない。cold4bet を受けたときは「c4 f」（5bet は 5b）'],
        ['vHJ3 3x f', '詳細の RFI で、HJ から 3bet され、fold した（帯の「詳細」を押したとき）。3＝3bet、c4＝cold4bet、3x＝相手の額の倍率（オープン額に対して）、最後の r / c / f＝プレイヤーが取ったアクション。Jam＝オールイン'],
        ['ハンドの色', '青＝ペア、赤＝スーテッド、黒と赤＝オフスート。「Kx」＝1枚だけ分かっている'],
        ['? のカード', 'ランクを忘れたカード。灰色の ?＝全部不明、スートの色の ?＝スートだけ分かる。カード選びの一番下の ? の行から、ボード・ハンドに何枚でも入れられる（外すときは上の選んだカードを押す）。レンジ表には載らない'],
        ['詳細のまとめ', 'RFI・cc・3cc・3bet の詳細は、ポジション（3bet は IP / OOP / bvb）と額（倍率）が同じ記録を1行にまとめる。2行目にハンドを並べ、横に相手の席（cc は vHJ、3bet は自分の席と相手の席で LJvHJ。帯の「詳細」を押したとき）。まとめた行はハンドを1つずつ押して編集・長押しで削除'],
        ['詳細（帯のボタン）', '詳細の RFI・iso・cc・3cc・3bet の帯のボタン。押すとその枠のハンドの横に相手の席（vHJ・LJvHJ）や 3bet への対応を出す（緑の枠）。もう一度押すと隠す（灰色に取り消し線）。最初は隠している。プレイヤーごと・枠ごとに覚えておく'],
        ['倍率｜額', '詳細の 3bet の帯のボタン。3bet を倍率でまとめるか、額でまとめるか（簡易表示の 3bet の「x / 額」と同じ設定）'],
        ['VPIP', '計測卓で数えた VPIP / PFR / 3bet / Ft3（%）とハンド数。詳細では全体とポジションごとの表（詳しくは「計測卓」タブ）'],
      ])),
      sec('外見', dl([
        ['候補', '性別・年代・体格・髪型・顔の形・鼻の形・目の形・その他（メガネ・髪の色など）。タップで外見の入力欄に「、」で区切って書き足す。もう一度押すと消す。顔・鼻・目は「顔丸」「鼻高」「目細」のように頭に付けて書く'],
        ['1つだけ ／ 複数', '性別・年代・髪型・顔の形・鼻の形・目の形は1つだけ（選び直すと入れ替わる）。体格・その他は複数選べる'],
        ['出る場所', 'プレイヤーの新規・編集と、詳細の外見の「＋ 追加」。外見が空のときは入力欄の下に並び、書いてあるときは「＋ 候補から選ぶ」から開く'],
        ['12/18 更新', '詳細の「外見」の見出しの右。外見を最後に書き換えた日（改行・空白だけの変更では変わらない。今年より前は 2025/12/18 の形）'],
      ])),
    ].join('') + '</details>',
  },
  {
    id: 'hh',
    label: 'HH',
    html: () => hhTapHTML() + '<details class="ix-all"><summary>すべての説明</summary>' + [
      sec('1行表示の並び', `
        <p class="info-ex">SRP LJo BTN /K♥7♦2♣ 9♠ J♥/ A♥Q♥ xb35c-xx-b75c R/mt</p>
        <p class="info-p">シチュエーション → プレイヤーのポジションと PF アクション → 相手のポジション → /ボード/ → ハンド → アクション → 備考</p>`),
      sec('シチュエーション・ポジション', dl([
        ['SRP / 3BP / 4BP+', 'シングルレイズポット／3bet ポット／4bet 以上のポット'],
        ['iso', 'リンパーに対するアイソレーションのレイズ'],
        ['L', 'リンプ（入力ボタンは「Limp」）'],
        ['m', 'シチュエーションの後ろに付く：マルチウェイ（SRPm など）'],
        ['s', 'シチュエーションの後ろに付く：ストラドルがあったハンド（SRPs、SRPms など）。ストラドルの人のポジションは EP として記録'],
        ['o', 'オリジナル（プリフロップのアグレッサー）'],
        ['c', 'コーラー'],
        ['BTN&amp;BB', '相手が複数のとき。同じポジションの相手が2人いれば EP&amp;EP のように人数分'],
      ])),
      sec('アクション', dl([
        ['x', 'チェック'],
        ['b', 'ベット。数字はポットに対する %（5% 単位で切り上げ）。b35＝ポットの 35%'],
        ['c', 'コール'],
        ['r', 'レイズ。数字は（レイズ額 − 直前の額）÷（ポット ＋ そのストリートで出た額 ＋ 自分のコール額）の %'],
        ['f', 'フォールド'],
        ['AI', 'オールイン（b75AI、cAI など）'],
        ['-', 'ストリートの区切り（フロップ-ターン-リバー）'],
        ['[ ]', 'メモしているプレイヤーのアクションで、違和感のないもの（自動入力では、プレイヤーのアクションに自動で付く）'],
        ['{ }', 'メモしているプレイヤーのアクションで、アグレッシブなもの'],
        ['( )', 'メモしているプレイヤーのアクションで、パッシブなもの'],
        ['&lt; &gt;', 'メモしているプレイヤーのアクションで、均衡からの乖離が不明なもの'],
        ['?', '不明な情報（数字ボタンの ?）'],
      ])),
      sec('備考', dl([
        ['F', 'フロップ'],
        ['T', 'ターン'],
        ['R', 'リバー'],
        ['/sn', 'スナップアクション'],
        ['/st', '少考'],
        ['/mt', '中考'],
        ['/lt', '長考'],
        [',', 'データの区切り'],
        ['R/mt', '例：リバーで中考'],
      ])),
      sec('入力', `<ul class="info-ul">
        <li>自動入力（一覧の名前の横・詳細の HH の欄の HH のアイコン）は、順に画面を進めるとアクションの記号と % を自動で作る。オールインやフォールドで決着したら確認画面へ進む。新しい HH はこの自動入力で入れる</li>
        <li>bet・raise の額を忘れたときは、額の画面の「額を忘れた」で先に進める（記号は b? ／ r?。その後のポットは bet を 0、raise を最低 raise 額として計算する）</li>
        <li>自動入力のボードは画面の上の帯（フロップ・ターン・リバー）を押して、どの画面からでも入れられる（ターンはフロップの後、リバーはターンの後）。決着した後の確認画面でも入れられる</li>
        <li>登録済みの HH は、詳細の行を押すと編集画面で直せる。備考・アクション欄は端末のキーボードを出さずにボタンで入力する（⌨ で出し入れ。額が分からなければ ? も入れられる）</li>
        <li>HH の編集画面の「相手側の視点で、別のプレイヤーにコピー」で、[ ] と o / c を入れ替えてコピーできる（ハンド・備考は空になる）。同じポジションの相手が2人いれば「EP（1人目）」のように選ぶ</li>
        <li>計測卓の右上の「HH 入力」からも入力できる（参加者全員にまとめて保存。詳しくは「計測卓」タブ）</li>
      </ul>`),
    ].join('') + '</details>',
  },
  {
    id: 'range',
    label: 'レンジ表',
    html: () => rangeTapHTML() + '<details class="ix-all"><summary>すべての説明</summary>' + [
      sec('場面', dl([
        ['RFI', 'オープン（リンプ込み）。ポジションごと'],
        ['vsRFI', 'オープンを受けたとき。自分の席ごと。cc・3cc・3bet・sqz をまとめた表'],
        ['vs3bet', 'オープンして 3bet を受けたとき。IP / OOP / bvb'],
        ['iso', 'リンパーに対するアイソレーション。bvb / その他。計測卓で作った iso の記録も載る（raise した人とリンプした人がみんなブラインドなら bvb）'],
      ])),
      sec('塗り方', dl([
        ['<i class="info-sw" style="background:var(--act-r)"></i>raise', '赤'],
        ['<i class="info-sw" style="background:var(--act-c)"></i>call', '緑'],
        ['<i class="info-sw" style="background:var(--act-f)"></i>fold', '青'],
        ['タップ／なぞる', '選んだアクションで塗る。同じアクションのマスをもう一度なぞると外れる'],
        ['長押し', 'そのマスの記録の詳細'],
        ['% スライダー', '強い順の上位から塗る（fold だけ下位から）。5% 刻み。call は raise 込みの%で、raise のマスはそのまま残し、上回った分だけ call を塗る（raise は call のマスも raise にする）'],
        ['ひとつ戻す／全部消す', '塗った操作を戻す（50 回まで）／その表を全部消す'],
      ])),
      sec('記録の記号', dl([
        ['● ○ ▲ △ ■', 'RFI・vs3bet・iso：サイズの小さい順。色はアクション'],
        ['vsRFI', '● cc ／ ○ 3cc ／ ▲ 3bet ／ △ sqz ／ ■ HH（サイズは問わない）。色はアクション'],
        ['sqz', '3bet の記録で、前にコールした人がいるもの（cc:1 以上）'],
        ['L', 'リンプ'],
        ['HH', 'HH から拾った記録（長押しの詳細で、オリジナルかコーラーかが分かる）'],
        ['Jam', 'オールイン'],
      ])),
      sec('前のポジションからの反映', `<ul class="info-ul">
        <li>RFI と vsRFI は、前のポジションの raise・call を後ろのポジションの表に暗い色で表示する（見るだけ。保存はしない）</li>
        <li>後ろで raise を塗ると上書き、call・fold を塗ると前のアクションと並べる</li>
        <li>長押しの詳細に「raise（EPから）」のように出る</li>
      </ul>`),
      sec('統合', `<ul class="info-ul">
        <li>全ポジションを重ねて見る（見るだけ）。マスの色は、そのアクションが入っている一番早いポジションの色</li>
        <li>「表示」で平面・段差・斜めを切り替え（RFI・vsRFI）。段差は早いポジションほど高い</li>
      </ul>`),
      sec('画像で共有', '<p class="info-p">表を画像にして共有する。プレイヤー名と記録の記号は入らない。統合は表示中の見た目で作る</p>'),
      sec('計測卓の数字', '<p class="info-p">RFI・vsRFI の各ポジションのタブに、計測卓で数えたその席の VPIP / PFR / 3bet / Ft3 が出る（その席を数えていなければ出ない）。統合・vs3bet・iso には出ない</p>'),
    ].join('') + '</details>',
  },
  {
    id: 'table',
    label: '計測卓',
    // v1.65.3〜 上に押して調べる確認画面（infoTapTable.js）。今までの説明は下に「すべての説明」として閉じた形で残す（ユーザー指定）
    html: () => tableTapHTML() + '<details class="ix-all"><summary>すべての説明</summary>' + [
      sec('使い方', `<ul class="info-ul">
        <li>一覧の「Players」の右の卓のアイコン ${TK.table} で開く。広い画面では、右に卓、左はいつもの画面</li>
        <li>自分の席が一番下（座っていないときは5番が下）。1番と9番（10人なら10番）の間がディーラー ${TK.dealer()}</li>
        <li>空席をタップ：人を座らせる（今日この卓に座った人・自分・名前なし・新しく登録・プレイヤーから選ぶ）か、ボタンを置く（デッドボタン）。プレイヤーから選ぶときは「全て」「所属」「REG」「履歴」のタブで絞れる</li>
        <li>座っている席をタップ：アクションを切り替える</li>
        <li>座っている席を長押し：所属・タグ・特徴・分割の例（プレイヤーだけ。特徴の右の小さな表は RFI の統合レンジ表で、押すと統合レンジ表の画面。名前を押すと詳細。名前の右のカード欄でハンドを記録。右上の画像のアイコンでこのメニューの情報（名前・日時・店舗・レート・所属・タグ・特徴・分割の例・数字）を画像にして共有・保存、格子でレンジ表の一覧（小さな統合レンジ表が出ているときは格子はなく、図を押してレンジ表へ）、ペンでいつもの編集画面）、数字（割合の下に「18/64」のように数えた回数／機会の数）、ボタンの移動、一時離席・再着席、離席。名前なしの人は、新しく登録・登録済みのプレイヤーに付け替え</li>
        <li>${TK.next}：今のハンドを数えて、ボタンを次の席へ動かす</li>
        <li>${TK.back}：「次へ」を5回まで取り消せる（かっこの中は取り消せる回数）</li>
        <li>${TK.size}：足す場所・消す席を選ぶ。席の番号は1番から振り直す。毎日9人卓から始まる</li>
        <li>${TK.reset}：全員を離席にして、ボタン・入力中のもの・「戻る」の記録・今日のハンド数・名前なしの人の仮データを消す（席の数・レート・店舗とレーキは残る。プレイヤーに数えた数字と記録は消えない）</li>
      </ul>`),
      sec('席の表示', dl([
        ['<b class="info-k-box">F</b>', 'fold（初期の状態）。タップで raise → call → fold の順に変わる。前に raise がある席（オープンを受けた人）は call → raise → fold の順'],
        ['<b class="info-k-box">X</b>', 'BB（ストラドルがあるときはストラドル）のチェック。タップで raise → call → fold → check（前に raise があれば call → raise → fold）。誰かが raise するとチェックは fold、誰も raise していなければ call と fold は check として扱う'],
        ['<b class="info-k-box">C</b> <b class="info-k-box">R</b>', 'call ／ raise'],
        [TK.d, 'ボタン（白い丸に D）'],
        [TK.coins(2), `ブラインドのコイン：SB ${TK.coins(1)} 1枚・BB ${TK.coins(2)} 2枚・ストラドル ${TK.coins(4)} 4枚`],
        ['離席 ／ 空席', '一時離席中（数えない）／誰もいない席'],
        [TK.mk('R'), 'RFI のサイズが分かれている人（席の上の赤い丸）。今の卓のレートの記録で、同じポジションにサイズが2種類以上（リンプも1つのサイズ。iso は除く）'],
        [TK.mk('IOB'), '3bet の倍率が分かれている人（青い丸）。今の卓のレートの記録で、I＝IP・O＝OOP・B＝bvb のそれぞれに倍率（小数1桁）が2種類以上（スクイーズは除く）'],
        ['分割の例', '丸がある人の席を長押しすると、メニューにサイズとハンドが出る（RFI はポジションで分けずに全部。3bet は IP・OOP・bvb ごと）'],
        ['丸の大きさ', 'システム →「計測卓」タブ →「計測卓のマーカーの大きさ」で 10〜14px から選べる（見本付き）。丸はボタン・コイン・札などに重ならない場所に出る'],
        ['卓の色', 'システム →「計測卓」タブで、テーブル（緑・青・ワインレッド・紫・チャコール）・プレイヤーの席（濃い灰・紺・明るい灰・黒・茶・白）・ディーラー（茶・黒×金・紺×銀・赤×金・白×黒）の色を選べる（見本付き）。raise・call を入れた席は、席の色に関係なく赤・緑'],
        [TK.clock, '左上：今の時刻と、今日数えたハンド数'],
        ['黄色の点線', 'スクショから仮で座らせた人（まだ確定していない）。右上の印：仮＝候補1人、2人など＝候補が複数、未登録＝候補なし、？＝名前を読めなかった'],
        ['<b class="info-k-pill">額 ?</b>', 'オープン・3bet・cold 4bet した人の札。入れた額がそのまま出る（黄色の枠＝まだ入れていない、黄色の塗り＝入れた）。3bet を受けたオープンの人は「3betに ?」も付く'],
      ])),
      sec('額と卓の中央', dl([
        ['札をタップ', '小さな数字入力が席の反対側に出る（席を raise にしたときも、額がまだならすぐに出る）。上の帯（⋮⋮）を引くとずらせる。額はチップの額で入れ、bb の倍率が横に出る。3bet を受けたオープンの人は fold / call / 4bet（cold 4bet を受けたら 5bet）も選ぶ（もう一度押すと外れる）。OK・✕・スマホの「戻る」で閉じる'],
        ['入れなくてもよい', '額・3bet への行動を入れなくても「次へ」で進める。VPIP / PFR / 3bet の数え方は変わらない'],
        [TK.shop, 'プレイ中の店舗とレーキ。レートの上。タップで「店舗・レート・レーキ」のシート'],
        [`${TK.shopUnset} ${TK.rakeUnset}`, '店舗・レーキがまだ決まっていない（黄色の点線）。営業日が変わると店舗とレーキは消える（リセットでは残る）'],
        [TK.rate, 'レート。卓の中央。タップで店舗・レーキと同じシートを開く。店舗がなければレートだけ選べる（次からの初期値にもなる）'],
        [TK.board, 'ボード。レートの下の5枚。タップでカードを選ぶ。「次へ」でそのハンドに付けて空に戻る'],
      ])),
      sec('店舗・レート・レーキ', dl([
        ['組', '店舗（所属。REG 以外）・レート・レーキの組。システム →「計測卓」タブ →「店舗・レート・レーキ」か、卓のシートの「＋ 組を追加」で作る。1つの店舗に複数のレーキも登録できる。レーキは空のままでも登録でき、あとから ✎ で直せる'],
        ['選び方', 'シートで店舗を選ぶと、その店舗の組が出る。組を押すと、レートとレーキが卓に入る（今の組に ●）。「＋ 新しい店舗」で所属も作れる。「店舗を外す」で未設定に戻る'],
        ['レーキの表示', '% レーキ：「5% 4bb」（上限）と「▲0.5bb」（▲＝切り上げ、▼＝切り捨て）。タイムレーキ：「1000./0.5h」（/h＝1時間、/0.5h＝30分）。点数は「100.」のように「.」を付ける'],
        ['所属の自動追加', '店舗を決めると、座っている人とあとから座った人に、その店舗の所属を足す（自分・名前なし・所属に REG がある人には足さない。名前なしの人は登録・付け替えのときに足す）。卓から新しく登録するときは、所属に最初から入る。店舗を変えた・外したときは、卓が足した所属だけを座っている人から外す（もう席を離れた人には残す）'],
      ])),
      sec('プライベート卓', dl([
        ['店舗', '店舗の「プライベート」は初めからあり、削除・名前の変更はできない。計測卓の店舗をプライベートにするとプライベート卓になる。プレイヤーの所属には付けない（選べない・座った人にも足さない・一覧のタブにも出ない）'],
        ['額', 'raise の額は聞かない（札・数字入力を出さない）。3bet（cold 4bet）があったときだけ、オープンした人の席に札が出て、その後の対応（fold / call / 4bet）を選べる（Ft3 に使う）'],
        ['レート・レーキ', '額を聞かないので使わない。卓の中央にレートを出さず、店舗・レート・レーキの組も作れない'],
        ['記録', '「次へ」で RFI・cc などの記録は作らない。VPIP / PFR / 3bet / Ft3 は数えて、ほかの卓と同じくプレイヤーの数字に足す'],
        ['日付ごとの数字', 'システムの「プライベート卓」タブで、日付ごとに全員（自分・REG の人・名前なしも）の数字を見られる。新しい日付から10日分残る。「コピー」で Excel に貼れる形、「ファイルで保存」で CSV に書き出せる'],
      ])),
      sec('チェックボックス', dl([
        ['ストラドル', 'UTG（BB の次）がストラドル（STR）。外すまで続く'],
        ['ワンビッグ', 'SB なし。「次へ」で外れる'],
      ])),
      sec('数え方', dl([
        ['入力', '各プレイヤーのプリフロップの最初のアクション（額と、3bet を受けたオープンの人の行動は入れてもよい）'],
        ['VPIP', 'call か raise（SB のコンプリートも入る。BB のチェックは入らない）'],
        ['PFR', 'raise'],
        ['3bet', '3bet できた回数のうち 3bet した割合。アクション順で1人目の raise がオープン、2人目が 3bet。できた回数＝オープンの後から 3bet までに順番が来た人と、オープンより前にリンプした人'],
        ['Ft3', '3bet を受けたオープンの人が fold した割合。分母は、3bet を受けた後のアクション（fold / call / 4bet）を入れた回数（入れなかったハンドと、cold 4bet があったハンドは数えない）'],
        ['ウォーク', '最後の BB（ストラドル）以外が全員 fold のときは、その BB（ストラドル）は数えない'],
        ['記録', '「次へ」で、リンプした人に RFI の L、額を入れた分から RFI・cc・3cc・3bet の記録を自動で作る（ハンドは空。同じ記録は1つだけ。自分には作らない）。リンプの後の raise は iso として記録し、そのハンドでは cc・3cc・3bet を作らない。レンジ表は自動では塗らない'],
      ])),
      sec('数字の見方', dl([
        ['43 / 31 / 22 / 50（35ハンド）', 'VPIP / PFR / 3bet / Ft3 の %（四捨五入）と、数えたハンド数。「-」はまだ数える機会がない'],
        ['簡易表示', 'タグの下の「VPIP」の行'],
        ['詳細', '全体と、数えたポジションごとの表（STR＝ストラドル）'],
        ['レンジ表', 'RFI・vsRFI の各ポジションのタブに、その席の数字'],
        ['自分', 'システム →「自分」で見られる。名前もここで変える（初期は「自分」）'],
      ])),
      sec('HH の入力', `<ul class="info-ul">
        <li>右上の ${TK.hh} でハンドのリストが開き、HH を入れるハンドを選ぶ。プレイヤーと相手のポジションの代わりに、オリジナル（raise 側・1人）とコーラー（1人以上）を卓の人から選ぶ</li>
        <li>リスト：「今」＝「次へ」を押す前の入力中のハンド（アクションを入れたときだけ）、1＝1つ前のハンド、2＝その前…（5個まで）、一番下に任意入力。各行にシチュエーション・オリジナル・コーラー（c 席番号と名前。入り切らなければ席番号だけ）。フロップまで行っていないハンドは押せない</li>
        <li>選んだハンドのアクションからシチュエーション・オリジナル・コーラーを決めて、レートとオープン額へ進む（「戻る」で直せる）。SRP＝raise した人とその後に call した人、iso＝raise した人とリンプした人・その後に call した人、Limp＝最初にリンプした人がオリジナルで、ほかのリンプした人と BB がコーラー、3BP＝3bet した人がオリジナルで、3bet に call したオープンの人と cold call した人がコーラー、4BP+＝最後に raise した人（オープンした人が 4bet ならその人）がオリジナル。決まらないところ（「c ?」）は選ぶ画面になる</li>
        <li>選んだハンドで卓に入れたレート・ボード・額が最初から入る（オープン額は SRP・iso＝オープンの額、3BP＝3bet の額、4BP+＝cold 4bet の額。直してもよい）</li>
        <li>任意入力（6つ以上前のハンドなど）：卓の人全員から選び、そのハンドのボタンの席（とストラドル・ワンビッグ）を選ぶ</li>
        <li>ポジションとアクション順は卓から決まる。最後の画面では参加者のタブごとにハンド・アクション・備考を入れられる</li>
        <li>保存すると、参加者それぞれに、その人から見た HH（その人のアクションに [ ]）を追加する。自分には保存しない</li>
        <li>参加者に入れたハンドは、同じハンドで自動で作った RFI・cc・3bet などの記録にも入る（すでに別のハンドがあれば確認。任意入力では入れない）。記録にハンドが入っていれば、最初からそのハンドが入る</li>
        <li>上の「保留」：入れた内容を残して卓に戻る。保留中は卓のボタンが ${TK.held} になり、押すと続きから（保存か破棄で消える。アプリを閉じると消える）</li>
      </ul>`),
      sec('ハンドを記録', `<ul class="info-ul">
        <li>席を長押し → 名前の右のカード欄で、HH を作らずにハンドだけ記録できる（プレイヤーと名前なしの人）</li>
        <li>ハンドのリスト（今・1つ前・その前…）から選び、カードを選ぶと、そのハンドで自動で作った記録（RFI・cc・3bet など）に入る。その人の記録があるハンドだけ選べる</li>
        <li>「今」のハンドは、「次へ」を押して記録ができるときに入る（「戻る」で入力中に戻る）。すでに別のハンドが入っていれば、入れ替えるか確認する</li>
      </ul>`),
      sec('卓の数字の一覧とコピー', `<ul class="info-ul">
        <li>カメラの下の ${TK.data} で、今座っている人の数字（VPIP / PFR / 3bet / Ft3 とハンド数）を一覧で見る</li>
        <li>一覧の「コピー」で、Discord などのチャットに貼る文字をコピーする。1行目に日付・時刻・店舗・レート、2行目から「1番 たけし：28/20/9/50（64h）」（数えていなければ「-」）</li>
        <li>自分と、所属に REG がある人は出さない。一時離席の人もほかの人と同じように出す</li>
      </ul>`),
      sec('スクショの読み取り', `<ul class="info-ul">
        <li>waitinglist（9人・10人卓）と PokerSatellite（9人卓）の卓のスクショから、名前を読んで座らせる</li>
        <li>「HH 入力」の下のカメラのボタン ${TK.cam} で画像を選ぶ。ホーム画面に追加したアプリなら、スクショを共有メニューから「P-Memo」に送っても読める</li>
        <li>初めて読むときは文字認識のデータ（約13MB）を取り込むので時間がかかる（2回目からは端末に保存したものを使う）</li>
        <li>「卓に反映」で、今座っている人と入れ替えて全員を仮で座らせる。自分は、アプリ上の名前が一致した席へ（なければ今の席のまま）。席の数が違えば確認して切り替える</li>
        <li>仮の席もタップでアクションを入れて数えられる。長押しで確定のシート（確定すると、仮の間の数字と HH がその人に移る）</li>
        <li>確定のシート：候補（名前の一致・似ている名前）から選ぶ。候補ごとに「詳細」で詳細画面を見られる。ほかのプレイヤーを選ぶ・未登録のまま（読んだ名前付きの名前なし）・空席にするもできる</li>
        <li>一致した人以外で確定するときは、読んだ名前をその人の「アプリ上の名前」に追加できる（次から一致する）</li>
        <li>下のボタン：「候補1人を全部確定」、「1つずつ確定」（確定すると次の仮の席を開く）</li>
        <li>スクショはそのまま使う（半分くらいに縮小した画像だと、読めない席が出る）。読み間違いは確定のときに直す</li>
      </ul>`),
      sec('アプリ上の名前', `<ul class="info-ul">
        <li>waitinglist などのアプリで使っている名前。スクショの読み取りで、プレイヤー名と一緒に照合する（全角半角・大文字小文字・小さいかなの違いは同じとみなす）</li>
        <li>プレイヤーの編集画面（プレイヤー名の下）と、システム →「自分」で、いくつでも追加できる（× で削除）</li>
      </ul>`),
      sec('名前なし', `<ul class="info-ul">
        <li>登録していない人を座らせて数えられる。数字と HH はその日だけで、営業日が変わると消える</li>
        <li>スクショで読んだ未登録の人は、読んだ名前付きの名前なしになる（卓では名前の先頭2文字、HH 入力では「名前なし（名前）」）。「新しく登録する」では読んだ名前が最初から入る</li>
        <li>長押しで「新しく登録する」か「登録済みのプレイヤーに付け替える」と、数字と HH がそのプレイヤーに移る</li>
        <li>人を座らせると、一覧の「履歴」タブにその日の記録が残る</li>
      </ul>`),
    ].join('') + '</details>',
  },
  {
    id: 'etc',
    label: 'そのほか',
    html: () => etcTapHTML() + '<details class="ix-all"><summary>すべての説明</summary>' + [
      sec('システム', '<p class="info-p">タブで「基本」（自分・タグ・所属・レート・日付の切り替え時刻・バックアップ）、「一覧」（一覧の表示の大きさ・ハンドの表示・古い記録を薄くする）、「計測卓」（店舗・レート・レーキ・マーカーの大きさ・卓の色）、「プライベート卓」（日付ごとの数字の一覧と書き出し）に分かれている。右上はアプリのバージョン。バックアップの時期になると「基本」のタブにも赤い点が付く</p>'),
      sec('営業日', '<p class="info-p">日付の区切りは朝 5 時（システムで変更できる）。計測卓・履歴はこの区切りに従う（更新順タブだけは 0 時区切り）</p>'),
      sec('一覧の表示の大きさ', '<p class="info-p">システムの「一覧の表示の大きさ」（80〜140%）で、一覧の名前・VPIP の行・RFI などの欄（額・ハンド）を、比率はそのままで大きく・小さくできる。下の見本で大きさを確かめられる</p>'),
      sec('ハンドの表示・古い記録を薄くする', '<p class="info-p">システムの「ハンドの表示」で、一覧のハンドの行に出す数（4〜16個・全部。初めは8個）を選べる。残りは「+5」のように数だけ出る。「古い記録を薄くする」（今日・1〜6ヶ月。初めは1ヶ月）より前の記録の額・ハンドは一覧で薄く出る（「今日」は今日より前の記録を全部薄くする）。詳細は薄くしない</p>'),
      sec('バックアップ', dl([
        ['ファイルとして保存', '.json をダウンロード（最終バックアップには数えない）'],
        ['共有して保存', '.txt で共有メニューへ。共有先を選んだ時点で最終バックアップとして記録'],
        ['通知', '最終バックアップより後の更新が 15 営業日以上たまると、赤い点の通知マーカーが表示される'],
        ['アイコンの通知', 'オンにすると、赤い点の条件で音なし通知を出す'],
        ['復元', '.json / .txt どちらでも読める。今のデータは全部置き換わる'],
        ['元に戻す', '復元してから 7 日のあいだは、復元の前のデータに戻せる（戻すと、復元の後に入れた記録は消える）'],
        ['この端末の保存', '「消されない」なら、ブラウザの空きが少なくなってもデータを消されない。「通常」のときはホーム画面に追加して使うと「消されない」になりやすい'],
      ])),
      sec('データ', `<ul class="info-ul">
        <li>データは端末の中だけに保存する（外には送らない）</li>
        <li>完全に同じ記録は追加しない。同じ名前のプレイヤーは別人として追加し、警告を出す</li>
        <li>入力時に選んだレートが、次からの初期値になる</li>
      </ul>`),
    ].join('') + '</details>',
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
