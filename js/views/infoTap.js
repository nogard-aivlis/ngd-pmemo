// インフォメーションの「詳細」タブ：押して調べる確認画面（v1.65.3〜。ユーザー指定）
// 見本のプレイヤーで、一覧の枠と詳細画面をアプリと同じ部品で描く。知りたい所を押すと、下から説明が出る
// 見本のデータは保存しない。押しても本当の操作が起きないよう、data-act などの名前を変えてから入れる
import { state } from '../store.js';
import { playerItemHTML } from './list.js';
import { detailHTML } from './detail.js';
import { icon } from '../icons.js';
import { comboHandHTML, handHTML } from '../cards.js';
import { hhLineHTML } from '../hh.js';

const D = 86400000;

/** 見本のプレイヤー（一覧・詳細のいろいろな表示が出るように記録を入れる） */
export function samplePlayer() {
  const now = Date.now();
  const r1 = { sb: 100, bb: 200, ante: 0 }, r2 = { sb: 200, bb: 400, ante: 0 };
  let n = 0;
  const id = () => `ix${++n}`;
  const R = (position, amount, cards, days, o = {}) => ({ id: id(), position, amount, limp: false, cards, rate: r1, at: now - days * D, ...o });
  const C = (position, amount, villainPos, cards, days, o = {}) => ({ id: id(), position, amount, villainPos, three: false, cards, rate: r1, at: now - days * D, ...o });
  const T = (position, villainPos, openAmount, amount, cards, days, o = {}) => ({ id: id(), position, villainPos, openAmount, amount, cc: 0, cards, rate: r1, at: now - days * D, ...o });
  return {
    id: 'ix-sample', name: 'ノガード', affiliationIds: ['ix-aff'], tagIds: ['ix-tag'],
    traits: ['3bet に弱い', 'リンプが多い', ''], memo: 'ショートになると粘る', appearance: '男性、30代、メガネ', appearanceAt: now - 3 * D,
    seatedDay: null, tbView: 'x', dtShow: { rfi: true, iso: true, cc: true, tb: true }, // 3cc は隠したまま（「詳細」のボタンの両方の見た目を見せるため）
    createdAt: now - 90 * D, updatedAt: now,
    stats: { CO: { h: 40, v: 12, p: 9, to: 8, t: 2, fo: 3, ff: 2 }, BTN: { h: 24, v: 9, p: 7, to: 5, t: 1, fo: 1, ff: 1 } },
    rfi: [
      R('EP', 0, [], 0, { limp: true }),
      R('CO', 500, ['As', 'Kd'], 0),
      R('BTN', 500, ['7s', '6s'], 1, { vsPos: 'SB', vsAct: '3', vsAmount: 1800, myAct: 'f' }),
      R('HJ', 600, ['Qh', 'Qd'], 2, { vsPos: 'BTN', vsAct: '3', vsAmount: 2000, myAct: 'r' }),
      R('CO', 600, ['??', 'Kd'], 3),
      R('SB', 600, ['9c', '8c'], 4),
      R('HJ', 500, ['Jh', 'Th'], 5, { vsPos: 'CO', vsAct: '3', vsAmount: 1500, myAct: 'c' }),
      R('LJ', 500, ['Ah', '5h'], 6),
      R('CO', 500, ['Kc', 'Qc'], 7),
      R('BTN', 500, ['8d', '8s'], 8),
      R('LJ', 500, ['Ad', 'Jc'], 9),
      R('MP', 500, ['6h', '6c'], 11),
      R('CO', 1000, ['Ac', 'Qd'], 12, { rate: r2 }),
      R('HJ', 700, ['Ts', '9s'], 80),
      R('CO', 800, ['Kh', 'Jh'], 1, { iso: true, vsLimp: ['EP'] }),
      R('MP', 500, [], 1, { vsPos: 'CO', vsAct: '3', vsAmount: 1500 }), // 3bet を受けて対応なし（3b）
      R('LJ', 500, [], 2, { vsPos: 'BTN', vsAct: 'c4', vsAmount: 4000, myAct: 'f' }), // cold 4bet を受けて fold（c4 f）
    ],
    coldcall: [
      C('CO', 500, 'HJ', ['Td', 'Tc'], 0),
      C('SB', 500, 'BTN', ['5s', '5d'], 2),
      C('BB', 600, 'CO', ['Ks', '9s'], 3),
      C('BTN', 1800, 'LJ', ['Jd', 'Js'], 4, { three: true }),
    ],
    threebet: [
      T('BTN', 'CO', 500, 1500, ['Ah', 'Kh'], 0),
      T('SB', 'BTN', 500, 2000, ['Qs', 'Qc'], 2),
      T('BB', 'SB', 600, 1800, ['Ad', '5d'], 3),
      T('CO', 'HJ', 500, 2000, ['Kd', 'Ks'], 5, { cc: 1 }),
      T(null, null, 500, 1500, ['Ac', 'Jc'], 60, { side: null }), // 古い記録（薄いハンドの見本）
    ],
    // 詳細の見本は短く（種類ごとに1〜2行。種類の違いは一覧の見本で見る。ユーザー指定）
    detail: {
      rfi: [
        R('EP', 0, [], 0, { limp: true }),
        R('CO', 500, ['As', 'Kd'], 0),
        R('CO', 500, ['Kc', 'Qc'], 7, { vsPos: 'BTN', vsAct: '3', vsAmount: 1800, myAct: 'f' }),
        R('HJ', 600, ['??', 'Kd'], 3),
        R('CO', 800, ['Kh', 'Jh'], 1, { iso: true, vsLimp: ['EP'] }),
      ],
      coldcall: [C('CO', 500, 'HJ', ['Td', 'Tc'], 0), C('BTN', 1800, 'LJ', ['Jd', 'Js'], 4, { three: true })],
      threebet: [T('CO', 'HJ', 500, 2000, ['Kd', 'Ks'], 5, { cc: 1 }), T('BB', 'SB', 600, 1800, ['Ad', '5d'], 3)],
    },
    hh: [
      { id: id(), situation: 'SRP', multiway: false, straddle: false, heroPos: 'LJ', pfAction: 'o', villainPos: ['BTN'], board: ['Kh', '7d', '2c', '9s', 'Jh'], cards: ['Ah', 'Qh'], action: 'xb35c-xx-b75c', note: 'R/mt', at: now - D },
    ],
    ranges: {},
  };
}

/** 見本を描くあいだだけ、所属・タグ・表示の設定を見本用にする（描いたらすぐ元に戻す。保存しない） */
export function withSample(fn) {
  const st = state.settings;
  const keep = { handsMax: st.handsMax, fadeMonths: st.fadeMonths };
  state.affiliations.push({ id: 'ix-aff', name: 'Club Ace' });
  state.tags.push({ id: 'ix-tag', name: 'タイト' });
  st.handsMax = 8; st.fadeMonths = 1;
  try { return fn(samplePlayer()); } finally {
    state.affiliations = state.affiliations.filter((a) => a.id !== 'ix-aff');
    state.tags = state.tags.filter((t) => t.id !== 'ix-tag');
    Object.assign(st, keep);
  }
}

/** 詳細の見本：記録は短い組（detail）に入れ替える */
const forDetail = (p) => ({ ...p, ...p.detail });

/** 押しても本当の操作が起きないよう、操作の目印の名前を変える */
export const tame = (html) => html
  .replace(/\sdata-act=/g, ' data-ix-act=')
  .replace(/\sdata-info=/g, ' data-ix-info=')
  .replace(/\sdata-id=/g, ' data-ix-id=')
  .replace(/\sdata-scroll-key="[^"]*"/g, '')
  .replace(/\sid="[^"]*"/g, '');

/** 一覧の確認画面：上の帯・タブ・プレイヤーの枠 */
function listScreen(p) {
  const tabs = [['全て', 8, true], ['Club Ace', 5], ['REG', 2], ['更新順', 8], ['履歴']]
    .map(([l, c, on]) => `<button class="tab ${on ? 'active' : ''}" data-act="tab">${l}${c != null ? `<em>${c}</em>` : ''}</button>`).join('');
  return `
    <header class="topbar">
      <h1>Players</h1>
      <button class="ic tk-entry" data-act="table" aria-label="計測卓">${icon.table}</button>
      <span class="topbar-sp"></span>
      <button class="ic" data-act="info" aria-label="インフォメーション">${icon.info}</button>
      <button class="ic" data-act="filter" aria-label="表示設定">${icon.sliders}</button>
      <button class="ic" data-act="system" aria-label="システム">${icon.gear}</button>
    </header>
    <nav class="tabs">${tabs}</nav>
    <div class="list ix-list">${playerItemHTML(p, null)}</div>`;
}

/** 「詳細」タブの上の部分：説明の文と、一覧・詳細の確認画面（黄色い枠） */
export function tapScreensHTML() {
  return withSample((p) => `
    <p class="info-p ix-lead">知りたい箇所をタップしてください</p>
    <h3 class="gd-sub ix-sub">一覧の確認画面</h3>
    <div class="ix-screen ix-screen-list" data-ix-screen="list">${tame(listScreen(p))}</div>
    <h3 class="gd-sub ix-sub">詳細の確認画面</h3>
    <div class="ix-screen ix-screen-detail" data-ix-screen="detail">${tame(detailHTML(forDetail(p)))}</div>`);
}

// ---------- 押した所の説明（関連する項目は1つの説明にまとめる。ユーザー指定） ----------
// 1行＝[見本の HTML（なければ null）, 項目の文字, 説明]。見本はアプリと同じ部品で小さく描く（v1.65.3〜。ユーザー指定）
// 各行の id（L1-1 など）は、ユーザーに説明の文を見てもらうときの番号（tipList）
export const smp = (h) => `<span class="ix-smp">${h}</span>`;
export const ico = (i) => `<span class="info-ico">${i}</span>`;
export const hhIco = '<span class="hh-btn info-ico-hh"><span>HH</span></span>';
export const combo = (cs) => comboHandHTML(cs);
const sz = (label, mark = '', old = false) => `<span class="ls-sz${old ? ' ls-old' : ''}">${mark ? `<i>${mark}</i>` : ''}<b class="ratio">${label}</b></span>`;
const dot = '<span class="ls-dot">・</span>';
const sub = (t) => `<span class="ls-sub">${t}</span>`;
const vs = (cs, t) => `<span class="vs-chip">${cs ? combo(cs) : ''}<span class="vs-txt">${t}</span></span>`;
const tab = (l, n, on = false) => `<span class="tab ${on ? 'active' : ''}">${l}${n != null ? `<em>${n}</em>` : ''}</span>`;
export const chipAff = (t) => `<span class="chip chip-aff">${t}</span>`;
export const chipTag = (t) => `<span class="chip chip-tag">${t}</span>`;
const statK = (t, link = true) => `<span class="stat-k ${link ? 'stat-k-link' : ''}">${t}</span>`;
const dvs = (t) => `<span class="dt-vs">${t}</span>`;
const SAMPLE_HH = { situation: 'SRP', multiway: false, straddle: false, heroPos: 'LJ', pfAction: 'o', villainPos: ['BTN'], board: ['Kh', '7d', '2c'], cards: ['Ah', 'Qh'], action: 'xb35c', note: 'R/mt' };

const TIP_DEFS = () => ({
  'l-top': { no: 'L1', t: '上の帯のボタン', rows: [
    [ico(icon.table), '計測卓', '計測卓を開く（VPIP などを数える卓）。システムの「左右のフリックで切り替え」をオンにすると、一覧で右から左へはらっても開く'],
    [ico(icon.info), 'インフォメーション', 'この画面'],
    [ico(icon.sliders), '表示設定', 'タグでの絞り込み'],
    [ico(icon.gear), 'システム', '設定画面。バックアップを取っていないと赤い点がつく'],
  ] },
  'l-tabs': { no: 'L2', t: 'タブ', rows: [
    [tab('全て', 8, true), '全て', '全てのプレイヤー表示'],
    [tab('Club Ace', 5), '所属', '所属ごとのプレイヤー。<br>［特殊な所属：REG］計測卓のVPIP一覧に表示されないなど特殊なプレイヤー用'],
    [tab('更新順', 8), '更新順', '最後に記録・編集した順。日付は0時区切り'],
    [tab('履歴'), '履歴', '計測卓に座らせた記録（90日分）'],
  ] },
  'l-head': { no: 'L3', t: '名前の行', rows: [
    [null, '名前', '枠を押すと詳細を開く'],
    [hhIco, 'HH', 'HH の自動入力を開く'],
    ['<span class="tb-view"><small>3bet</small>x</span> <span class="tb-view is-amount"><small>3bet</small>額</span>', '3bet x ／ 3bet 額', '3bet の数字を、倍率と額で切り替え'],
    [ico(icon.pen) + ico(icon.trash), '編集・削除', 'プレイヤーの編集・削除'],
  ] },
  'l-chips': { no: 'L4', t: '所属・タグ', rows: [
    [chipAff('Club Ace'), '所属', 'プレイヤーの所属。計測卓で店舗を選ぶと、座った人に店舗の所属が自動で付く（REGには自動付与なし）'],
    [chipTag('タイト'), 'タグ', 'プレイヤーの分類。プレイヤー編集でつけられる'],
  ] },
  'l-vpip': { no: 'L5', t: 'VPIP の行', rows: [
    ['<b class="vp-num">33 / 25 / 23 / 75</b>', 'VPIP / PFR / 3bet / Ft3', '計測卓で数えたプリフロップでのアクション率<br>《VPIP》callとraiseでの参加率<br>《PFR》raiseでの参加率<br>《3bet》raiseに対してのraiseでの参加率<br>《Ft3》raiseで参加をして3betを受けた時のfold率'],
    ['<span class="vp-hands">（64ハンド）</span>', 'ハンド数', '計測卓で数えたハンド数'],
  ] },
  'l-k': { no: 'L6', t: '見出し', rows: [
    [statK('RFI') + ' ' + statK('cc'), 'RFI・cc・3cc・3bet', '見出しをタップで記録の追加。詳細からも追加可能'],
    [statK('iso', false), 'iso', 'リンパーへのraise。計測卓からの自動入力のみ'],
    [statK('VPIP', false), 'VPIP', '押せない'],
  ] },
  'l-sizes': { no: 'L7', t: '額の行', rows: [
    [sz('2.5'), '倍率', 'オープン額のbb表記'],
    [sub('100-200') + sz('2.5'), 'レート', '各レートの見出し'],
    [sz('L'), 'L', 'リンプ'],
    [sz('3', 's'), 's', 'SB関連のアクション'],
    [sz('3', 'b'), 'b', 'BB関連のアクション'],
    [sz('2.5') + dot + sz('3.5', '', true), '薄い額', '古い記録。システムで期間を設定可能'],
  ] },
  'l-hands': { no: 'L8', t: 'ハンド', rows: [
    // 見出しに種類、内容に色と見本と書き方（ユーザー指定）
    [null, 'ポケットペア', `青　${combo(['8d', '8s'])}`],
    [null, 'スーテッド', `赤　${combo(['Ah', 'Kh'])}　AKs`],
    [null, 'オフスート', `黒赤　${combo(['As', 'Kd'])}　AKo`],
    [combo(['??', 'Kd']), '? のカード', 'ランクを忘れたカード（K? ＝ 1枚だけ分かっている）。カード選びの一番下の ? の行から入れる。レンジ表には載らない'],
    [null, '並び', '新しい順。重複する記録は表示なし'],
    ['<span class="ls-more">+5</span>', '+5', '省略されたハンド数（詳細で全て確認できる。システムで表示数を変えられる）'],
    [`<span class="ls-old">${combo(['Ts', '9s'])}</span>`, '薄いハンド', '古い記録。システムで期間を設定可能'],
  ] },
  'l-vs': { no: 'L9', t: '3bet を受けた後の対応', rows: [
    [vs(['7s', '6s'], 'f') + ' ' + vs(['Jh', 'Th'], 'c') + ' ' + vs(['Qh', 'Qd'], '4b'), 'f / c / 4b', 'RFI で 3bet を受けた後に、fold / call / 4bet した'],
    [vs(null, '3b'), '3b', '3bet を受けたが、対応を入れていない'],
    [vs(null, 'c4 f') + ' ' + vs(null, '5b'), 'c4 f ／ 5b', 'cold 4bet を受けた後の対応（5b＝5bet）'],
  ] },
  'l-tb': { no: 'L10', t: '3bet の行', rows: [
    [sub('IP') + sub('OOP') + sub('bvb'), 'IP / OOP / bvb', '3bet の位置関係。自分と相手の席から自動で決まる（BB が SB に 3bet したときは bvb）'],
    [sub('?'), '?', '位置関係が決まらないもの（席がない・自分が BB で相手の席がない）'],
    [sz('3'), '倍率', '3bet 額 ÷ 相手のオープン額の倍率（名前の行の「3bet x ／ 額」で額にも切り替えられる）'],
    [sz('4(cc:1)'), '(cc:1)', '3bet の前にコールした人数'],
  ] },
  'l-foot': { no: 'L11', t: '枠の下の部分', rows: [
    ['<ul class="traits"><li>3bet に弱い</li></ul>', '特徴', '3つまで'],
    [`<span class="memo1">${icon.memo}<span>ショートになると粘る</span></span>`, 'メモ', 'メモの1行目'],
    ['<span class="pl-marks"><span class="mark">[M]</span> <span class="mark">[HH]</span></span>', '[M] ／ [HH]', 'メモがある ／ HH がある'],
    [ico(icon.range), 'レンジ表', 'レンジ表の一覧を開く'],
  ] },
  'd-top': { no: 'D1', t: '上の帯のボタン', rows: [
    [hhIco, 'HH', 'HH の自動入力を開く'],
    [ico(icon.pen), '編集', 'プレイヤーの編集（名前・所属・タグ・特徴・外見・メモなど）'],
    [ico(icon.trash), '削除', 'プレイヤーの削除'],
  ] },
  'd-prof': { no: 'D2', t: '所属・タグ・特徴', rows: [
    [chipAff('Club Ace') + ' ' + chipTag('タイト'), '所属・タグ', '《所属》計測卓で店舗を選ぶと、座った人に店舗の所属が自動で付く（REGには自動付与なし）<br>《タグ》プレイヤーの分類。プレイヤー編集でつけられる'],
    ['<ul class="traits"><li>3bet に弱い</li></ul>', '特徴', '編集画面で3つまで書ける'],
  ] },
  'd-app': { no: 'D3', t: '外見', rows: [
    ['<small class="dt-app-at">12/19 更新</small>', '更新日', '外見を最後に書き換えた日'],
    [`<span class="link dt-add">${icon.plus}<span>追加</span></span>`, '＋ 追加', '外見に書き足す。候補（性別・年代・体格・髪型・顔の形・鼻の形・目の形・その他）をタップで「、」で区切って書き足せる。もう一度押すと消す'],
    [null, '1つだけ ／ 複数', '性別・年代・髪型・顔・鼻・目は1つだけ（選び直すと入れ替わる）。体格・その他は複数選べる'],
  ] },
  'd-vpip': { no: 'D4', t: 'VPIP / PFR / 3bet / Ft3', rows: [
    [null, '全体', '計測卓で数えた数字の合計（%）とハンド数'],
    [null, 'CO など', '数えたポジションごと（詳しくは「計測卓」タブ）'],
  ] },
  'd-btns': { no: 'D5', t: '帯のボタン', rows: [
    [ico(icon.range), 'レンジ表', 'その記録のレンジ表へ'],
    ['<span class="dt-vt on">詳細</span> <span class="dt-vt">詳細</span>', '詳細', 'ハンド横に相手の席や 3bet への対応表示／非表示'],
    ['<span class="dt-seg"><button class="on" tabindex="-1">倍率</button><button tabindex="-1">額</button></span>', '倍率｜額', '3bet を倍率でまとめるか、額でまとめるか（一覧の「3bet x ／ 額」と同じ設定）'],
    [`<span class="link dt-add">${icon.plus}<span>追加</span></span>`, '＋ 追加', 'その記録を手で追加する'],
  ] },
  'd-row': { no: 'D6', t: '記録の行', rows: [
    [null, 'まとめ方', 'ポジション（3bet は IP / OOP / bvb）と額（倍率）が同じ記録を1行にまとめる。2行目にハンドを並べる'],
    ['<span class="dt-rate-sub">100-200</span>', 'レート', 'レートの見出し（RFI・iso）。cc・3cc・3bet は行の右にレート'],
    [null, '編集・削除', '記録1つの行は行ごと押して編集、長押しで削除。まとめた行はハンドを1つずつ押して編集・長押しで削除（ハンドがない記録は「なし」）'],
    [handHTML(['As', 'Kh', 'Qd', 'Jc']), 'カードの色', 'スートの色（スペード黒・ハート赤・ダイヤ青・クラブ緑）'],
    [handHTML(['??', 'Kd']), '? のカード', 'ランクを忘れたカード。灰色の ? はランクもスートも不明、スートの色の ? はスートだけ分かる'],
  ] },
  'd-vs': { no: 'D7', t: 'ハンドの横の文字（帯の「詳細」を押したとき）', rows: [
    [dvs('vBTN3 3.6x f'), 'RFI', 'BTN から 3bet され（3）、相手の額はオープン額の 3.6倍、fold した。c4＝cold 4bet、最後の r / c / f＝取ったアクション、Jam＝オールイン'],
    [dvs('vHJ'), 'cc・3cc', 'オープンした相手の席'],
    [dvs('LJvHJ'), '3bet', '自分の席と相手の席'],
    [dvs('vEP'), 'iso', 'リンプした人の席'],
  ] },
  'd-hh': { no: 'D8', t: 'HH', rows: [
    [`<span class="ix-hh">${hhLineHTML(SAMPLE_HH)}</span>`, '1行の並び', 'シチュエーション → ポジションと PF アクション → 相手のポジション → /ボード/ → ハンド → アクション → 備考（詳しくは「HH」タブ）'],
    [hhIco, 'HH', 'HH の自動入力を開く'],
    [null, '行', '押すと編集（相手側の視点で別のプレイヤーにコピーもできる）、長押しで削除'],
  ] },
  'd-memo': { no: 'D9', t: 'メモ', rows: [
    [null, 'メモ', '自由に書けるメモ。「＋ 追加」で書き足す。一覧には1行目が出る'],
  ] },
});
// 確認画面の登録（v1.65.3〜。計測卓のタブなども同じ仕組みで足す）：画面の名前 → { map：押す所, tips：説明, mount：描いた後の処理 }
const SCREENS = {};
export function addScreens(names, { map, tips: defs, mount = null }) {
  names.forEach((n) => { SCREENS[n] = { map: map[n], defs, mount }; });
  tipsCache = null;
}
let tipsCache = null;
const tips = () => (tipsCache ||= Object.assign({}, ...[...new Set(Object.values(SCREENS).map((x) => x.defs))].map((f) => f())));
/** 描いた後の処理（計測卓の席を置くなど。info.js の draw から） */
export function mountTap(body) {
  body.querySelectorAll('[data-ix-screen]').forEach((el) => SCREENS[el.dataset.ixScreen]?.mount?.(el));
}

/** 説明の文の一覧（ユーザーに見てもらう用・テスト用）：[{ id:'L8-1', where, t, k, v }] */
export function tipList() {
  const text = (h) => h.replace(/<[^>]*>/g, '');
  // sm＝説明の行の見本の HTML（監修用の一覧に見本も出すため。v1.65.3〜）
  return Object.values(tips()).flatMap((g) => g.rows.map(([sm, k, v], i) => ({ id: `${g.no}-${i + 1}`, t: g.t, k, v: text(v), vh: v, sm: sm || '' })));
}

/** 押す所の表で、押した要素から行を決める関数（keys＝返しうる値。押しても出ない行がないかのテスト用） */
// 例外（ユーザー指定）：ハンド・アクション・HH の部品など、決まった場所になく見たいものを探しにくいものは、関連する説明をまとめて1つに出す
export const by = (keys, f) => Object.assign(f, { keys });
const txt = (el) => el.textContent.replace(/\s+/g, '').trim();
const is3bet = (el) => el.closest('.stat')?.querySelector('.stat-k')?.textContent.trim() === '3bet';
/** 押した所から、出す説明の行と枠を付ける要素を決める（細かいものから順に見る） */
const LIST_MAP = [
  ['.tk-entry', 'l-top:1'], ['[data-ix-act="info"]', 'l-top:2'], ['[data-ix-act="filter"]', 'l-top:3'], ['[data-ix-act="system"]', 'l-top:4'],
  ['.tab', by(['l-tabs:1', 'l-tabs:2', 'l-tabs:3', 'l-tabs:4'], (el) => {
    const t = txt(el).replace(/\d+$/, '');
    return t === '全て' ? 'l-tabs:1' : t === '更新順' ? 'l-tabs:3' : t === '履歴' ? 'l-tabs:4' : 'l-tabs:2';
  })],
  // ハンド・3bet への対応は探しにくいので、まとめて出す
  ['.vs-chip', 'l-vs'], ['.ls-hands', 'l-hands'],
  ['.vp-num', 'l-vpip:1'], ['.vp-hands', 'l-vpip:2'],
  ['.stat-k', by(['l-k:1', 'l-k:2', 'l-k:3'], (el) => (txt(el) === 'iso' ? 'l-k:2' : txt(el) === 'VPIP' ? 'l-k:3' : 'l-k:1'))],
  // 行の頭（レート・IP など）は薄くても、その意味の行を先に（薄いときは「薄い額」の行も）
  ['.ls-sizes .ls-sub', by(['l-sizes:2', 'l-tb:1', 'l-tb:2'], (el) => {
    const k = !is3bet(el) ? 'l-sizes:2' : txt(el) === '?' ? 'l-tb:2' : 'l-tb:1';
    return el.classList.contains('ls-old') ? `${k}+l-sizes:6` : k;
  })],
  // 額（倍率・L・s・b・薄い額）は探しにくいので、レート以外をまとめて出す
  ['.ls-sizes .ls-sz', by(['l-sizes:1,3,4,5,6', 'l-tb:3,4'], (el) => (is3bet(el) ? 'l-tb:3,4' : 'l-sizes:1,3,4,5,6'))],
  ['.pl-name-wrap .hh-btn', 'l-head:2'], ['.tb-view', 'l-head:3'], ['.pl-acts .ic', 'l-head:4'], ['.pl-name-wrap', 'l-head:1'],
  ['.chip-aff', 'l-chips:1'], ['.chip-tag', 'l-chips:2'],
  ['.traits', 'l-foot:1'], ['.memo1', 'l-foot:2'], ['.pl-marks', 'l-foot:3'], ['.pl-range', 'l-foot:4'],
  ['.stat-vpip', 'l-vpip:1,2'], // VPIP の行の空いた所
];
const DETAIL_MAP = [
  ['.dt-bar .hh-btn', 'd-top:1'], ['.dt-bar [data-ix-act="edit"]', 'd-top:2'], ['.dt-bar [data-ix-act="del"]', 'd-top:3'],
  ['.dt-top .chips', 'd-prof:1'], ['.dt-top .traits', 'd-prof:2'],
  ['.dt-app-at', 'd-app:1'], ['.dt-sec[data-sec="app"] .dt-add, .dt-sec[data-sec="app"] .dt-sec-body', 'd-app:2,3'],
  ['.dt-sec[data-sec="vpip"] .st-all', 'd-vpip:1'], ['.dt-sec[data-sec="vpip"] tbody tr', 'd-vpip:2'], ['.dt-sec[data-sec="vpip"]', 'd-vpip:1,2'],
  ['.dt-sec[data-sec="memo"]', 'd-memo:1'],
  ['.dt-sec[data-sec="hh"] .hh-btn', 'd-hh:2'], ['.dt-sec[data-sec="hh"] .dt-row-hh', 'd-hh:1,3'],
  ['.dt-range', 'd-btns:1'], ['.dt-vt', 'd-btns:2'], ['.dt-seg', 'd-btns:3'], ['.dt-add', 'd-btns:4'],
  ['.dt-vs, .dt-vtag', 'd-vs'],
  ['.dt-rate-sub, .dt-meta', 'd-row:2'],
  ['.dt-row .hand', 'd-row:4,5'],
  ['.dt-row', 'd-row:1,3'], ['.dt-hint', 'd-row:3'],
];
addScreens(['list', 'detail'], { map: { list: LIST_MAP, detail: DETAIL_MAP }, tips: TIP_DEFS });

/**
 * 押す所の表の値：'a-seats'（まとまり全部）か 'a-seats:1'・'t-seat:1,5'（その行だけ。1 から数える）。
 * 別のまとまりの行も一緒に出すときは '+' でつなぐ（'m-rg:1+m-tools:2'。題は最初のまとまり）。関数なら押した要素からこの形を返す
 * v1.65.3〜 押した部品に当たる行だけ出す（ユーザー指定）。押す部品がない行は、関係の深い行と一緒に出す（ユーザーが A 案を選択）
 */
const parseKey = (k) => String(k).split('+').map((part) => { const [key, rows] = part.split(':'); return { key, rows: rows ? rows.split(',').map(Number) : null }; });
function hitOf(target) {
  const scr = target.closest('[data-ix-screen]');
  if (!scr) return null;
  for (const [sel, k] of SCREENS[scr.dataset.ixScreen]?.map || []) {
    const el = target.closest(sel);
    if (!el || !scr.contains(el)) continue;
    const v = typeof k === 'function' ? k(el) : k;
    if (v) return { el, parts: parseKey(v) };
  }
  return null;
}
/** 押す所の表を全部たどって、出る行の ID を集める（テスト用：押しても出ない行がないか） */
export function tapRowIds() {
  const ids = new Set();
  const all = tips();
  Object.values(SCREENS).forEach(({ map }) => (map || []).forEach(([, k]) => {
    (typeof k === 'function' ? (k.keys || []) : [k]).forEach((v) => {
      parseKey(v).forEach(({ key, rows }) => {
        const g = all[key];
        if (g) (rows || g.rows.map((_, i) => i + 1)).forEach((n) => { if (g.rows[n - 1]) ids.add(`${g.no}-${n}`); });
      });
    });
  }));
  return [...ids];
}

/** 見本の文字だけ（項目名と同じなら項目名を出さない＝同じ文字が2回並ばないように） */
const plainOf = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const popHTML = (tip) => `<div class="ix-pop" role="dialog" aria-label="${tip.t}">
  <div class="ix-pop-head"><b>${tip.t}</b><button class="ic ix-pop-x" data-ix="close" aria-label="閉じる">${icon.close}</button></div>
  <dl class="info-dl ix-dl">${tip.rows.map(([sm, k, v, id]) => `<div class="info-row" data-ix-row="${id}"><dt>${sm ? smp(sm) : ''}${sm && plainOf(sm) === plainOf(k) ? '' : `<span class="ix-k">${k}</span>`}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;

/**
 * 確認画面を押したときの処理（info.js の openInfoSheet から。page＝インフォメーションの画面、scroller＝スクロールする所）
 * 押した所に黄色の枠を付け、説明を画面の下から出す。説明の × か、確認画面の外を押すと閉じる
 */
export function bindTap(page, scroller) {
  const clear = () => {
    page.querySelector('.ix-pop')?.remove();
    page.querySelectorAll('.ix-hl').forEach((e) => e.classList.remove('ix-hl'));
    scroller.classList.remove('ix-open');
  };
  page.addEventListener('click', (e) => {
    if (e.target.closest('[data-ix="close"]')) { clear(); return; }
    if (e.target.closest('.ix-pop')) return;
    const hit = hitOf(e.target);
    if (!hit) { clear(); return; }
    e.preventDefault();
    clear();
    const all = tips();
    const gs = hit.parts.map((x) => ({ ...x, g: all[x.key] })).filter((x) => x.g);
    if (!gs.length) return;
    // 各行に ID（L8-1 など）を付けて出す（テストで、どの行が出たかを見るため）
    const pick = (g, n) => (g.rows[n - 1] ? [...g.rows[n - 1].slice(0, 3), `${g.no}-${n}`] : null);
    const tip = { t: gs[0].g.t, rows: gs.flatMap(({ g, rows }) => (rows || g.rows.map((_, i) => i + 1)).map((n) => pick(g, n)).filter(Boolean)) };
    hit.el.classList.add('ix-hl');
    page.insertAdjacentHTML('beforeend', popHTML(tip));
    scroller.classList.add('ix-open');
    // 押した所が説明に隠れるときは、見える所までずらす
    const pop = page.querySelector('.ix-pop').getBoundingClientRect();
    const r = hit.el.getBoundingClientRect();
    const top = scroller.getBoundingClientRect().top;
    if (r.bottom > pop.top - 8) scroller.scrollTop += Math.min(r.bottom - pop.top + 16, r.top - top - 8);
  });
  return clear;
}
