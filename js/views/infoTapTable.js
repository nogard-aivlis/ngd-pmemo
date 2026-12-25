// インフォメーションの「計測卓」タブ：押して調べる確認画面（v1.65.3〜。ユーザー指定。「詳細」タブ infoTap.js と同じ仕組み）
// 見本の卓と席のメニューを、計測卓と同じ部品（table.js の stageHTML・placeStage・pickSheetHTML）で描く。見本は保存しない
import { state } from '../store.js';
import { newTable, layout } from '../track.js';
import { icon } from '../icons.js';
import { stageHTML, placeStage, pickSheetHTML, profileHead, splitHead, statsHead } from './table.js';
import { addScreens, tame, withSample, samplePlayer, ico, hhIco, chipAff, chipTag, combo, by } from './infoTap.js';
import { TK, tk } from './info.js';
import { cardHTML } from '../cards.js';
import { rfiAllMiniHTML } from './rangeList.js';

const D = 86400000;
const RATE = { sb: 100, bb: 200, ante: 0 };

/** 見本の卓に座らせるプレイヤー（ノガード＝RFI のサイズが分かれている人、アイヴリス＝3bet の倍率が分かれている人、サンプル＝一時離席） */
function samplePlayers() {
  const now = Date.now();
  const nogard = samplePlayer();
  // 小さな統合レンジ表が出るように RFI のレンジ表を少し塗る（1＝raise。並びは range.js のマスの順）
  const cells = Array(169).fill('0');
  [0, 1, 2, 3, 4, 13, 14, 15, 26, 27, 39, 52].forEach((k) => { cells[k] = '1'; });
  nogard.ranges = { 'rfi:CO': { c: cells.join(''), updatedAt: now } };
  let n = 0;
  const T = (position, villainPos, openAmount, amount, days) => ({ id: `ixa${++n}`, position, villainPos, openAmount, amount, cc: 0, cards: [], rate: RATE, at: now - days * D });
  const aivlis = {
    id: 'ix-p2', name: 'アイヴリス', affiliationIds: ['ix-aff'], tagIds: [], traits: ['', '', ''], memo: '', seatedDay: null, tbView: 'x',
    createdAt: now - 30 * D, updatedAt: now, hh: [], ranges: {}, rfi: [], coldcall: [],
    stats: { MP: { h: 30, v: 9, p: 6, to: 10, t: 3, fo: 0, ff: 0 } },
    threebet: [T('BTN', 'CO', 500, 1500, 1), T('BTN', 'CO', 500, 2000, 2), T('SB', 'BTN', 500, 2000, 3), T('SB', 'BTN', 500, 2500, 4)],
  };
  const away = { ...aivlis, id: 'ix-p3', name: 'サンプル', threebet: [], stats: {} };
  return [nogard, aivlis, away];
}

/** 見本の卓（9人卓。ボタンは7番。1番がオープン・2番が 3bet・自分が call、ほかは fold。3番は空席、4番は一時離席） */
function sampleTable() {
  return {
    ...newTable(9),
    seats: [
      { kind: 'player', id: 'ix-sample' }, { kind: 'player', id: 'ix-p2' }, null, { kind: 'player', id: 'ix-p3', away: true },
      { kind: 'me' }, { kind: 'anon', aid: 'ixn1' }, { kind: 'anon', aid: 'ixn2' }, { kind: 'anon', aid: 'ixn3' }, { kind: 'anon', aid: 'ixn4' },
    ],
    anons: {
      ixn1: { stats: {} }, ixn2: { stats: {}, name: 'Hiiro', tmp: { name: 'Hiiro', cands: ['ix-p3'] } }, ixn3: { stats: {} }, ixn4: { stats: {} },
    },
    button: 6, acts: { 0: 'r', 1: 'r', 4: 'c' }, amts: { 0: 500 }, resp: {}, board: ['Kh', '7d', '2c'], cards: {}, hid: 'ix-hand',
    shop: { affId: 'ix-aff', setId: 'ix-set' }, shopAdded: [], rate: { id: null, ...RATE }, hands: 23,
  };
}

/** 見本を描くあいだだけ、プレイヤー・店舗の組を足す（描いたらすぐ消す。保存しない） */
function withTable(fn) {
  return withSample(() => {
    const ps = samplePlayers();
    state.players.push(...ps);
    state.rakeSets.push({ id: 'ix-set', affId: 'ix-aff', rate: RATE, rake: { kind: 'pct', pct: 5, cap: { v: 4, unit: 'bb' }, round: { dir: 'up', v: 0.5, unit: 'bb' } } });
    try { return fn(ps); } finally {
      const ids = new Set(ps.map((p) => p.id));
      state.players = state.players.filter((p) => !ids.has(p.id));
      state.rakeSets = state.rakeSets.filter((e) => e.id !== 'ix-set');
    }
  });
}

let lastTable = null; // 置き場所を決めるときに使う見本の卓

/** 卓の確認画面：上の帯・卓・下のボタン（計測卓と同じ部品） */
function tableScreen(t) {
  return `
    <header class="page-bar">
      <h1 class="tk-title">計測卓</h1>
      <button class="ic tk-memo" data-act="close" aria-label="メモ（一覧）へ">${icon.notes}</button>
      <button class="tk-reset" data-act="reset">リセット</button>
      <button class="ic tk-sys" data-act="system" aria-label="システム">${icon.gear}</button>
    </header>
    <div class="tk-stage">${stageHTML(t, { size: true }) /* 9人／10人は狭い画面と同じく時刻の下（v1.67.1〜） */}</div>
    <div class="tk-bottom">
      <div class="tk-checks">
        <label><input type="checkbox" tabindex="-1">ストラドル</label>
        <label><input type="checkbox" tabindex="-1">ワンビッグ</label>
      </div>
      <div class="tk-btns">
        <button class="btn tk-back" data-act="undo">戻る（3/5）</button>
        <button class="btn btn-primary tk-next" data-act="next">次へ</button>
      </div>
    </div>`;
}

/** 席のメニューの確認画面（1番のノガードを長押ししたとき） */
function menuScreen(t) {
  const s = t.seats[0];
  return `<div class="sheet ix-sheet">${pickSheetHTML({
    title: 'ノガード', sub: `1番・${layout(t).labels[0] || ''}`,
    head: profileHead(s) + splitHead(t, s) + statsHead(state.players.find((p) => p.id === 'ix-sample').stats),
    rows: [{ v: 'button', label: 'ここをボタンにする' }, { v: 'away', label: '一時離席' }, { v: 'leave', label: '離席（席を空ける）', cls: 'tk-m-danger' }],
    onTitle: true, onEdit: true, onRange: true, onCards: true, onImage: true,
  })}</div>`;
}

/** 「計測卓」タブの上の部分：説明の文と、卓・席のメニューの確認画面（黄色い枠） */
export function tableTapHTML() {
  return withTable(() => {
    const t = sampleTable();
    lastTable = t;
    return `
    <p class="info-p ix-lead">知りたい箇所をタップしてください</p>
    <h3 class="gd-sub ix-sub">卓の確認画面</h3>
    <div class="ix-screen ix-screen-table" data-ix-screen="table">${tame(tableScreen(t))}</div>
    <h3 class="gd-sub ix-sub">席のメニューの確認画面（席を長押し）</h3>
    <div class="ix-screen ix-screen-menu" data-ix-screen="menu">${tame(menuScreen(t))}</div>`;
  });
}

/** 描いた後：席などを卓のまわりに置く（画面の幅が変わったら置き直す） */
function mountTable(el) {
  const stage = el.querySelector('.tk-stage');
  if (!stage || !lastTable) return;
  const t = lastTable;
  const ro = new ResizeObserver(() => { if (stage.isConnected) placeStage(stage, t); else ro.disconnect(); });
  placeStage(stage, t);
  ro.observe(stage);
}

// ---------- 押した所の説明（関連する項目は1つの説明にまとめる。各行＝[見本, 項目, 説明]。ID は T＝卓・M＝席のメニュー） ----------
const box = (a) => tk(`<span class="tk-act tk-a-${a.toLowerCase()}">${a}</span>`); // 席のアクションと同じ見た目
const seat = (no, name, pos, act, cls = '') => tk(`<span class="tk-seat ${act === 'R' ? 'tk-s-r' : act === 'C' ? 'tk-s-c' : ''} ${cls}"><span class="tk-r1"><i class="tk-no">${no}</i><b>${name}</b></span><span class="tk-r2"><em class="tk-pos">${pos}</em>${act ? `<span class="tk-act tk-a-${act === '離席' ? 'away' : act.toLowerCase()}">${act}</span>` : ''}</span></span>`);
const pill = (t, done = false) => tk(`<span class="tk-pill ${done ? 'is-done' : ''}">${t}</span>`);

const TIP_DEFS = () => ({
  't-top': { no: 'T1', t: '上の帯', rows: [
    [TK.reset, 'リセット', '席を全て空席にする。計測した数値は残る'],
    [ico(icon.notes), 'メモ', 'プレイヤーの一覧（メモ）に行く。卓の状態は残り、一覧の左上の卓のアイコンで戻れる。アプリを開くと最初に計測卓が出る。システムの「左右のフリックで切り替え」をオンにすると、卓で左から右へはらっても行ける'],
    [ico(icon.gear), 'システム', 'システム（設定）を開く。'],
  ] },
  't-clock': { no: 'T2', t: '時刻・ハンド数・席の数', rows: [
    [TK.clock, '時刻', '今の時刻と、今日数えたハンド数'],
    [TK.size, '9人 ／ 10人', '席の数の切り替え'],
  ] },
  't-btns': { no: 'T3', t: '右上のボタン', rows: [
    [TK.hh, 'HH 入力', '5個前のハンドから選んでハンドヒストリーを入力できる。入力したHHは、参加者のデータに追加される'],
    [TK.held, '続き', 'HH 入力を「保留」したとき。押すと続きから（保存か破棄で消える。アプリを閉じると消える）'],
    [TK.cam, 'スクショ', 'waitinglist・PokerSatellite の卓のスクショから名前を読んで、仮で座らせる'],
    [TK.data, '数字の一覧', '今座っている人の VPIP / PFR / 3bet / Ft3 とハンド数の表。「コピー」で Discord などに貼る文字をコピー（自分と REG の人は出さない）<br>［プライベート卓］自分・REG の人も入れて全員、今日この卓で数えた分を出す'],
  ] },
  't-dealer': { no: 'T4', t: 'ディーラー', rows: [
    [TK.dealer(), 'ディーラー', '1番と最後の席の間（飾り）。色はシステム →「計測卓」タブで選べる'],
  ] },
  't-seat': { no: 'T5', t: '席', rows: [
    [seat(1, 'ノガ', 'MP', 'R'), '席の表示', '席の番号・名前の先頭2文字・ポジション・アクション。自分の席が一番下（座っていないときは5番が下）'],
    [box('F'), 'F（fold）', '初めの状態。タップで raise → call → fold の順に変わる。前に raise がある席（オープンを受けた人）は call → raise → fold'],
    [box('X'), 'X（check）', 'BB（ストラドルがあるときはストラドル）。タップで raise → call → fold → check'],
    [box('R') + box('C'), 'R ／ C', 'raise（赤） ／ call（緑）'],
    [null, '長押し', '席のメニュー（下の「席のメニューの確認画面」）'],
    [null, '?', '名前なしの人（その日だけの仮データ。長押しで新しく登録・登録済みのプレイヤーに付け替えできる）'],
  ] },
  't-empty': { no: 'T6', t: '空席', rows: [
    [tk('<span class="tk-seat is-empty"><i class="tk-no">3</i><span>空席 ＋</span></span>'), '空席', 'タップで人を座らせるか、ボタンを置く（デッドボタン）'],
  ] },
  't-away': { no: 'T7', t: '一時離席', rows: [
    [seat(4, 'サン', '', '離席', 'is-away'), '離席', '一時離席中（数えない）。タップでメニュー（再着席・離席）'],
  ] },
  't-tmp': { no: 'T8', t: '仮の席（黄色の点線）', rows: [
    [tk('<span class="tk-seat is-tmp"><span class="tk-r1"><i class="tk-no">7</i><b>?</b></span><span class="tk-r2"><em class="tk-pos">BTN</em><span class="tk-act tk-a-f">F</span></span><span class="tk-tmp-tag">仮</span></span>'), '右上の印', 'スクショから仮で座らせた人。仮＝候補1人、2人など＝候補が複数、未登録＝候補なし、？＝名前を読めなかった'],
    [null, 'タップ ／ 長押し', 'タップはいつも通りアクション（仮のまま数えられる）。長押しで確定のシート（確定すると、仮の間の数字と HH がその人に移る）'],
  ] },
  't-mark': { no: 'T9', t: '分割マーカー', rows: [
    [TK.mk('R'), 'R', 'RFI のサイズが分かれている人。今の卓のレートの記録で、同じポジションにサイズが2種類以上（リンプも1つのサイズ。iso は除く）'],
    [TK.mk('IOB'), 'I ／ O ／ B', '3bet の倍率が分かれている人。I＝IP・O＝OOP・B＝bvb のそれぞれに倍率（小数1桁）が2種類以上（スクイーズは除く）'],
    [null, '分割の例', '席を長押しすると、メニューにサイズとハンドが出る'],
    [null, '大きさ', 'システム →「計測卓」タブで 10〜14px から選べる'],
  ] },
  't-dcoin': { no: 'T10', t: 'ボタンとブラインド', rows: [
    [TK.d, 'D', 'ボタン。「次へ」で次の席へ。席を長押し →「ここをボタンにする」で動かせる'],
    [TK.coins(1) + TK.coins(2) + TK.coins(4), 'コイン', 'SB 1枚・BB 2枚・ストラドル 4枚'],
  ] },
  't-pill': { no: 'T11', t: '額の札', rows: [
    [pill('額 ?'), '額 ?', 'raiseした人の詳細入力'],
    [pill('500・3betに ?'), '3betに ?', '3bet を受けたオープンの人は、その後の対応（fold / call / 4bet）も選ぶ。3bet の数字入力で OK を押すと、オープンの人の入力が自動で開く（プライベート卓は 3bet にしたとき）'],
    [pill('500・3bet→fold', true), '入れた', '黄色の塗り＝入れた。額はチップの額のまま出る'],
    [null, '入れなくてもよい', '額・対応を入れなくても「次へ」で進める（入れた分から RFI などの記録を自動で作る）'],
  ] },
  't-shop': { no: 'T12', t: '店舗とレーキ', rows: [
    [TK.shop, '店舗・レーキ', 'プレイ中の店舗とレーキ。タップで変更できる。▲はレーキの切り上げ、▼は切り捨て'],
    [TK.shopUnset + TK.rakeUnset, '?', 'まだ決まっていない（黄色の点線）。営業日が変わると消える（リセットでは残る）'],
    [null, '所属の自動追加', '店舗を決めると、座っている人とあとから座った人に、その店舗の所属を足す（自分・名前なし・REG の人には足さない）'],
    [null, 'プライベート', '店舗をプライベートにすると、額を聞かず記録も作らない（スタッツの計測用）'],
  ] },
  't-rate': { no: 'T13', t: 'レート', rows: [
    [TK.rate, 'レート', 'タップでレートを変更できる'],
  ] },
  't-board': { no: 'T14', t: 'ボード', rows: [
    [tk(`<span class="tk-board">${['Kh', '7d', '2c', null, null].map((c) => cardHTML(c)).join('')}</span>`), 'ボード', 'タップでカードを選ぶ。HHへの入力補助用'],
  ] },
  't-checks': { no: 'T15', t: 'チェックボックス', rows: [
    [null, 'ストラドル', 'UTG（BB の次）がストラドル（STR）。外すまで続く'],
    [null, 'ワンビッグ', 'SB なし。「次へ」で外れる'],
  ] },
  't-next': { no: 'T16', t: '次へ・戻る', rows: [
    [TK.next, '次へ', '今のハンドを数えて、ボタンを次の席へ。入れた額から RFI・cc・3cc・3bet・リンプの記録を自動で作る（自分には作らない）'],
    [TK.back, '戻る', '「次へ」を5回まで取り消せる（かっこの中は取り消せる回数）。自動で作った記録も消える'],
  ] },
  'm-name': { no: 'M1', t: '名前', rows: [
    [tk(`<span class="tk-m-name">ノガード${icon.chevron}</span>`), '名前', 'タップで詳細画面へ'],
    [tk('<span class="tk-m-sub">1番・MP</span>'), '番号・ポジション', '席の番号とポジション'],
  ] },
  'm-cards': { no: 'M2', t: 'ハンドを記録', rows: [
    [tk(`<span class="tk-m-cards">${cardHTML(null)}${cardHTML(null)}</span>`), 'カード欄', 'HH を作らずにハンドだけ記録する。ハンドのリスト（今・1つ前…）から選び、カードを選ぶと、そのハンドで自動で作った記録に入る（その人の記録があるハンドだけ選べる）'],
  ] },
  'm-tools': { no: 'M3', t: '右上のボタン', rows: [
    [ico(icon.image), '画像で保存', '名前・日時・店舗・レート・所属・タグ・特徴・分割の例・数字を画像にして共有・保存'],
    [ico(icon.range), 'レンジ表', 'レンジ表の一覧へ'],
    [ico(icon.pen), '編集', '編集画面へ'],
  ] },
  'm-prof': { no: 'M4', t: '所属・タグ・特徴', rows: [
    [chipAff('Club Ace') + chipTag('タイト'), '所属・タグ', 'プレイヤーの所属とタグ'],
    [null, '特徴', 'プレイヤーの特徴（メモと外見は出さない）'],
  ] },
  'm-rg': { no: 'M5', t: '小さな統合レンジ表', rows: [
    [tame(rfiAllMiniHTML(samplePlayers()[0], { act: 'x', cls: 'tk-m-rg' })), '図', 'RFI の統合レンジ表。タップで統合レンジ表の画面へ'],
  ] },
  'm-split': { no: 'M6', t: '分割の例', rows: [
    [TK.mk('R'), 'RFI', '分割マーカーが出る人だけ。今の卓のレートの RFI を、ポジションで分けずにサイズごとにハンドを並べる（L が先頭、s＝SB）'],
    [TK.mk('IOB'), '3bet', 'IP・OOP・bvb ごとに、倍率とハンド'],
    [null, 'ハンドなし', 'そのサイズにハンドが入っていない'],
  ] },
  'm-stats': { no: 'M7', t: '数字', rows: [
    [null, '33 ／ 21/64', 'VPIP / PFR / 3bet / Ft3 の %（四捨五入）と、その下に数えた回数'],
    [null, 'ハンド', '数えたハンド数'],
    [null, '数え方', '《VPIP》SBのcallは入る。BB のチェックは入らない<br>《3bet》機会は、オープンの後から 3bet までに順番が来た人と、オープンより前にリンプした人<br>《Ft3》3bet を受けた後のアクション（fold / call / 4bet）を入れたハンドだけ数える。cold 4bet があったハンドは数えない<br>《ウォーク》全員 fold の場合は、最後のプレイヤーは数えない'],
  ] },
  'm-rows': { no: 'M8', t: 'メニューの行', rows: [
    [null, 'ここをボタンにする', 'この席にボタンを動かす'],
    [null, '一時離席 ／ 再着席', '一時離席の間は数えない'],
    [null, '離席', '席を空ける'],
    [null, '名前なしの人', '「新しく登録する」「登録済みのプレイヤーに付け替える」で、数字と HH がそのプレイヤーに移る'],
  ] },
});

/** 押した所から出す説明の行を決める（細かいものから順に見る。v1.65.3〜 押した部品の行だけ。押す部品がない行は関係の深い行と一緒に） */
const txt = (el) => el.textContent.replace(/\s+/g, '').trim();
const TABLE_MAP = [
  // マーカー・アクション・D とコイン・札・分割の例は、決まった場所になく探しにくいので、まとめて出す（ユーザー指定）
  ['.tk-mk', 't-mark'],
  ['.tk-seat.is-tmp', 't-tmp:1,2'], ['.tk-seat.is-empty', 't-empty:1'], ['.tk-seat.is-away', 't-away:1'],
  ['.tk-seat .tk-act', 't-seat:2,3,4'],
  // 名前なしの人（？）は、席のメニューの「名前なしの人」の行も一緒に
  ['.tk-seat', by(['t-seat:1,5,6+m-rows:4', 't-seat:1,5'], (el) => (el.querySelector('.tk-r1 b')?.textContent.trim() === '？' ? 't-seat:1,5,6+m-rows:4' : 't-seat:1,5'))],
  ['.tk-pill', 't-pill'],
  ['.tk-dbtn, .tk-coins', 't-dcoin'],
  ['.tk-shop b', 't-shop:1,3,4'], ['.tk-shop', 't-shop:1,2'], ['.tk-rate', 't-rate:1'], ['.tk-board', 't-board:1'],
  ['.tk-hands', 't-clock:1'], ['.tk-hh', 't-btns:1,2'], ['.tk-cam', 't-btns:3'], ['.tk-data', 't-btns:4'], ['.tk-dealer-wrap', 't-dealer:1'],
  ['.tk-checks label', by(['t-checks:1', 't-checks:2'], (el) => (txt(el).includes('ストラドル') ? 't-checks:1' : 't-checks:2'))],
  ['.tk-next', 't-next:1'], ['.tk-back', 't-next:2'],
  ['.tk-reset', 't-top:1'], ['.tk-size', 't-clock:2'], ['.page-bar [data-ix-act="close"]', 't-top:2'], ['.page-bar [data-ix-act="system"]', 't-top:3'],
];
const MENU_MAP = [
  ['.tk-m-name', 'm-name:1'], ['.tk-m-sub', 'm-name:2'], ['.tk-m-cards', 'm-cards:1'],
  ['[data-ix-act="t-image"]', 'm-tools:1'], ['[data-ix-act="t-range"]', 'm-tools:2'], ['[data-ix-act="t-edit"]', 'm-tools:3'],
  // 小さな統合レンジ表があるときは格子のボタンが出ないので、その説明も一緒に
  ['.tk-m-rg', 'm-rg:1+m-tools:2'],
  ['.tk-m-chips', 'm-prof:1'], ['.tk-m-traits', 'm-prof:2'],
  ['.tk-sp', 'm-split'],
  ['.tk-st > div', by(['m-stats:2', 'm-stats:1,3'], (el) => (el.querySelector('small')?.textContent.trim() === 'ハンド' ? 'm-stats:2' : 'm-stats:1,3'))],
  ['.tk-m-row', by(['m-rows:1', 'm-rows:2', 'm-rows:3'], (el) => ({ button: 'm-rows:1', away: 'm-rows:2', back: 'm-rows:2' }[el.dataset.v] || 'm-rows:3'))],
];

addScreens(['table', 'menu'], { map: { table: TABLE_MAP, menu: MENU_MAP }, tips: TIP_DEFS, mount: (el) => { if (el.dataset.ixScreen === 'table') mountTable(el); } });
