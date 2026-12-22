// インフォメーションの「HH」タブ：押して調べる確認画面（v1.65.3〜。ユーザー指定。「詳細」タブ infoTap.js と同じ仕組み）
// HH の1行表示はアプリと同じ部品（hh.js の hhLineHTML）で描く。HH 自動入力の画面は、hhAuto.js と同じクラスで形だけ描く（入力の処理は持たない）
import { icon } from '../icons.js';
import { hhLineHTML, actionHTML, tokHTML, kbdButtonHTML, ACTION_TOKENS, DIGIT_TOKENS, NOTE_TOKENS } from '../hh.js';
import { cardHTML, handHTML } from '../cards.js';
import { addScreens, tame, hhIco, by } from './infoTap.js';

// 見本の HH（ノガードから見た HH）
const HH1 = { situation: 'SRP', heroPos: 'LJ', pfAction: 'o', villainPos: ['BTN'], board: ['Kh', '7d', '2c', '9s', 'Jh'], cards: ['Ah', 'Qh'], action: '[x]b35[c]-[x]x-b75(c)', note: 'R/mt' };
const HH2 = { situation: '3BP', multiway: true, heroPos: 'BB', pfAction: 'o', villainPos: ['CO', 'BTN'], board: ['As', 'Td', '4h', '4c'], cards: ['Qs', 'Qd'], action: '{b25}cr80[f]c-xb50AIc', note: 'F/st,F/lt' };
const HH3 = { situation: 'SRP', straddle: true, heroPos: 'EP', pfAction: 'c', villainPos: ['EP'], board: ['8c', '5c', '2h', '?h'], cards: ['??', 'Kc'], action: 'b?<c>-x?', note: 'F/sn' };

/** 1行表示：ポジションと相手のポジションに目印のクラスを付ける（hhLineHTML で飾りのない span はこの2つだけ） */
const line = (h) => hhLineHTML(h).replace('<span>', '<span class="ix-hh-hero">').replace('<span>', '<span class="ix-hh-vil">');
const lineSample = (h) => `<span class="ix-hh">${hhLineHTML(h)}</span>`;
const em = (t) => `<span class="hh-act">${actionHTML(t)}</span>`;
const mono = (t, cls = 'hh-act') => `<span class="${cls}">${t}</span>`;

function lineScreen() {
  const row = (h, d) => `<div class="dt-row dt-row-hh">${line(h)}<span class="dt-date">${d}</span></div>`;
  return `<section class="dt-sec" data-sec="hh">
      <header class="dt-sec-head"><h2>HH</h2><span class="dt-hh-btns">${hhIco}</span></header>
      <div class="dt-sec-body">${row(HH1, '12/21')}${row(HH2, '12/19')}${row(HH3, '12/18')}</div>
    </section>`;
}

/** HH 自動入力：アクションの画面（hhAuto.js の actBody と同じクラス） */
function autoActScreen() {
  const seat = (pos, amt = '', cls = '') => `<span class="seat ${cls}">${pos}${amt ? `<span class="seat-amt">${amt}</span>` : ''}</span>`;
  const st = (k, cs, has) => `<span class="ab-st ${has ? 'has' : ''}"><small>${k}</small><span class="hand">${cs.map((c) => cardHTML(c)).join('')}</span></span>`;
  return `<div class="ix-auto">
      <header class="auto-bar">
        <span class="auto-nav">${icon.back}<span>戻る</span></span>
        <div class="auto-title">HH 自動入力<small>ノガード</small></div>
        <span class="auto-nav auto-quit"><span>破棄</span>${icon.close}</span>
      </header>
      <div class="auto-summary">SRP　LJo　BTN　100-200・open 500</div>
      <div class="auto-boardbar">${st('フロップ', ['Kh', '7d', '2c'], true)}${st('ターン', ['9s'], true)}${st('リバー', [null], false)}</div>
      <div class="auto-inner">
        <div class="auto-head"><h2 class="auto-q">ターンのアクション</h2></div>
        <div class="act-board"><span class="act-pot">ポット <b>1700</b></span></div>
        <div class="seat-row act-seats">${seat('LJ', '', 'is-active')}${seat('BTN', '1200')}</div>
        <div class="act-who"><b>LJ</b> のアクション<small>コール額 1200（1200 に対して）</small></div>
        <div class="act-ai-row"><span class="check ai-check"><span class="pick-box">${icon.check}</span>AI（call をオールインにする）</span></div>
        <div class="act-btns"><span class="act-btn act-fold">fold</span><span class="act-btn">call</span><span class="act-btn">raise</span></div>
        <div class="act-log"><span>ここまで</span><code>[x]b35[c]-[x]b75</code></div>
      </div>
    </div>`;
}

/** HH 自動入力：最後の画面（ハンドと確認。hhAuto.js の screens.final と同じクラス。カードの表は省く） */
function autoFinalScreen() {
  const toks = (title, list, extra) => `<div class="tok-group"><div class="tok-title">${title}</div><div class="tokens">${list.map(tokHTML).join('')}${extra}</div></div>`;
  return `<div class="ix-auto">
      <div class="auto-inner">
        <div class="auto-head"><h2 class="auto-q">ハンドと確認</h2><span class="btn btn-primary auto-next">保存</span></div>
        <div class="auto-sub ix-sub-hand">プレイヤーのハンド</div>
        <div class="act-board ix-auto-hand"><span class="hand">${cardHTML('Ah', 'lg')}${cardHTML('Qh', 'lg')}</span><span class="hint">0〜2枚（わからなければ空のままでOK。押すと外す）</span></div>
        <div class="auto-sub">最終出力</div>
        <div class="auto-preview">${hhLineHTML(HH1)}</div>
        <div class="tf-row"><span class="tf-label">アクション</span><span class="ix-input mono is-target">${HH1.action}</span></div>
        <div class="tf-row"><span class="tf-label">備考</span><span class="ix-input mono">${HH1.note}</span></div>
        <div class="tf-hint-row"><p class="tf-hint">ボタンは、選んでいる欄（緑の枠）に入力されます</p>${kbdButtonHTML(false)}</div>
        ${toks('アクション', ACTION_TOKENS, '<span class="tok-arrows"><button class="tok tok-arrow">◀</button><button class="tok tok-arrow">▶</button></span>')}
        ${toks('数字', DIGIT_TOKENS, '')}
        ${toks('備考', NOTE_TOKENS, '<button class="tok tok-bs">⌫</button>')}
      </div>
    </div>`;
}

export function hhTapHTML() {
  return `<p class="info-p ix-lead">知りたい箇所をタップしてください</p>
    <h3 class="gd-sub ix-sub">HH の1行表示の確認画面（詳細の HH の欄）</h3>
    <div class="ix-screen ix-screen-hh" data-ix-screen="hhline">${tame(lineScreen())}</div>
    <h3 class="gd-sub ix-sub">HH 自動入力の確認画面（アクション）</h3>
    <div class="ix-screen ix-screen-auto" data-ix-screen="hhact">${tame(autoActScreen())}</div>
    <h3 class="gd-sub ix-sub">HH 自動入力の確認画面（最後の画面）</h3>
    <div class="ix-screen ix-screen-auto" data-ix-screen="hhfinal">${tame(autoFinalScreen())}</div>`;
}

// 押したときの説明（ID：H＝1行表示、A＝自動入力）。各行は［見本・項目・説明］
const TIP_DEFS = () => ({
  'h-line': { no: 'H1', t: '1行表示の並び', rows: [
    [lineSample(HH1), '並び', 'シチュエーション → プレイヤーのポジションと PF アクション → 相手のポジション → /ボード/ → ハンド → アクション → 備考'],
    [null, '行', '押すと編集（相手側の視点で、別のプレイヤーにコピーもできる）、長押しで削除。右は入れた日'],
    [hhIco, 'HH', 'HH の自動入力を開く'],
  ] },
  'h-sit': { no: 'H2', t: 'シチュエーション', rows: [
    [mono('SRP / 3BP / 4BP+', 'hh-sit'), 'SRP / 3BP / 4BP+', 'シングルレイズポット／3bet ポット／4bet 以上のポット'],
    [mono('iso', 'hh-sit'), 'iso', 'リンパーに対するアイソレーションのレイズ'],
    [mono('L', 'hh-sit'), 'L', 'リンプ（入力ボタンは「Limp」）'],
    [mono('3BPm', 'hh-sit'), 'm', '後ろに付く：マルチウェイ（3人以上）'],
    [mono('SRPs', 'hh-sit'), 's', '後ろに付く：ストラドルがあったハンド（SRPms など）。ストラドルの人のポジションは EP として記録'],
  ] },
  'h-hero': { no: 'H3', t: 'プレイヤーのポジションと PF アクション', rows: [
    [mono('LJo', ''), 'o', 'オリジナル（プリフロップのアグレッサー）。入力ボタンは「オリジナル」'],
    [mono('EPc', ''), 'c', 'コーラー。入力ボタンは「コーラー」'],
    [null, 'ポジション', 'このメモのプレイヤーの席（EP・MP・LJ・HJ・CO・BTN・SB・BB）'],
  ] },
  'h-vil': { no: 'H4', t: '相手のポジション', rows: [
    [mono('BTN', ''), '1人', 'ヘッズアップの相手の席'],
    [mono('CO&amp;BTN', ''), '&amp;', '相手が複数のとき'],
    [mono('EP&amp;EP', ''), '同じ席', '同じポジションの相手が2人いれば人数分（9〜10人卓で EP が2人など）'],
  ] },
  'h-board': { no: 'H5', t: 'ボード', rows: [
    [hhLineHTML({ board: HH1.board.slice(0, 4) }), '/ボード/', 'フロップ・ターン・リバー'],
    [`<span class="hand">${cardHTML('??')}${cardHTML('?h')}</span>`, '?', 'ランクを忘れたカード（?♥ ＝ スートだけ分かる）'],
  ] },
  'h-hand': { no: 'H6', t: 'ハンド', rows: [
    [handHTML(['Ah', 'Qh']), 'ハンド', 'このメモのプレイヤーのハンド（分からなければ空）'],
    [handHTML(['??', 'Kc']), '?', 'ランクを忘れたカード'],
  ] },
  'h-act': { no: 'H7', t: 'アクション', rows: [
    [em('x'), 'x', 'チェック'],
    [em('b35'), 'b', 'ベット。数字はポットに対する %（5% 単位で切り上げ）。b35＝ポットの 35%'],
    [em('c'), 'c', 'コール'],
    [em('r'), 'r', 'レイズ。数字は（レイズ額 − 直前の額）÷（ポット ＋ そのストリートで出た額 ＋ 自分のコール額）の %'],
    [em('f'), 'f', 'フォールド'],
    [em('b50AI'), 'AI', 'オールイン（b75AI、cAI など）'],
    [em('-'), '-', 'ストリートの区切り（フロップ-ターン-リバー）'],
    [em('b?'), 'b? ／ r?', '額を忘れた bet ／ raise（自動入力の額の画面の「額を忘れた」）'],
    [em('?'), '?', '不明な情報（数字ボタンの ?）'],
    // かっこ＝メモしているプレイヤーのアクション
    [em('[c]'), '[ ]', 'メモしているプレイヤーの、違和感のないアクション（自動入力では、プレイヤーのアクションに自動で付く）'],
    [em('{b25}'), '{ }', 'メモしているプレイヤーの、アグレッシブなアクション'],
    [em('(c)'), '( )', 'メモしているプレイヤーの、パッシブなアクション'],
    [em('<c>'), '&lt; &gt;', 'メモしているプレイヤーの、均衡からの乖離が不明なアクション'],
  ] },
  'h-note': { no: 'H8', t: '備考', rows: [
    [mono('F / T / R', 'hh-note'), 'F / T / R', 'フロップ／ターン／リバー'],
    [mono('/sn', 'hh-note'), '/sn', 'スナップアクション'],
    [mono('/st', 'hh-note'), '/st', '少考'],
    [mono('/mt', 'hh-note'), '/mt', '中考'],
    [mono('/lt', 'hh-note'), '/lt', '長考'],
    [mono(',', 'hh-note'), ',', 'データの区切り'],
    [mono('R/mt', 'hh-note'), '例', 'リバーで中考'],
  ] },
  'a-bar': { no: 'A1', t: '上の帯', rows: [
    [`<span class="auto-nav">${icon.back}<span>戻る</span></span>`, '戻る', '前の画面に戻る（アクションは1つずつ取り消す）'],
    [`<span class="auto-nav auto-quit"><span>破棄</span>${icon.close}</span>`, '破棄', '入れた内容を捨てて閉じる（確認あり）'],
    [`<span class="auto-nav auto-hold"><span>保留</span></span>`, '保留', '計測卓から開いたときだけ。内容を残して閉じ、卓の「続き」で開き直す（アプリを閉じると消える）'],
    [null, '題の下', 'メモしているプレイヤー（計測卓から開いたときは「計測卓」）'],
  ] },
  'a-summary': { no: 'A2', t: 'ここまでに選んだもの', rows: [
    [`<span class="auto-summary ix-inline">SRP　LJo　BTN　100-200・open 500</span>`, '緑の文字', 'シチュエーション・ポジション・相手・レートとオープン額'],
  ] },
  'a-board': { no: 'A3', t: 'ボード', rows: [
    [null, 'フロップ／ターン／リバー', 'タップでボードのカードを選ぶ'],
  ] },
  'a-seats': { no: 'A4', t: 'ポットと席', rows: [
    ['<span class="act-pot">ポット <b>1700</b></span>', 'ポット', '今のポット'],
    [`<span class="seat is-active">LJ</span>`, '緑の席', '今アクションする人'],
    [`<span class="seat">BTN<span class="seat-amt">1200</span></span>`, '小さな数字', 'このストリートで出した額'],
    ['<span class="act-who"><small>コール額 1200（1200 に対して）</small></span>', 'コール額', 'コールに必要な額（黄色の文字）。かっこの中は今の bet の額'],
  ] },
  'a-btns': { no: 'A5', t: 'アクションのボタン', rows: [
    ['<span class="act-btns ix-act-btns"><span class="act-btn act-fold">fold</span><span class="act-btn">call</span><span class="act-btn">raise</span></span>', 'fold / call / raise', 'bet を受けたとき。受けていないときは check / bet'],
    [null, 'raise / bet', '額の画面に進む（電卓の並びの数字ボタン。% は自動で計算）。「額を忘れた」で額なしで進める（b? ／ r?。その後のポットは bet を 0、raise を最低 raise 額として計算）'],
    [`<span class="check ai-check"><span class="pick-box">${icon.check}</span>AI</span>`, 'AI', 'オールイン。call の画面では call をオールインにする。額の画面では、最低 raise 額に足りなくてもオールインなら raise できる'],
    [null, '決着', 'オールインやフォールドで決着したら、残りを飛ばして最後の画面へ'],
  ] },
  'a-log': { no: 'A6', t: 'ここまで', rows: [
    ['<span class="act-log ix-act-log"><code>[x]b35[c]-[x]b75</code></span>', 'ここまで', 'ここまでのアクションの記号（[ ] はプレイヤーのアクションに自動で付く）'],
  ] },
  'a-hand': { no: 'A7', t: 'ハンドと保存', rows: [
    [`<span class="hand">${cardHTML('Ah')}${cardHTML('Qh')}</span>`, 'ハンド', '下のカードの表から 0〜2 枚（分からなければ空のまま）。上のカードを押すと外す。一番下の ? の行でランクを忘れたカード'],
    ['<span class="btn btn-primary auto-next ix-save">保存</span>', '保存', 'このプレイヤーに HH を追加。計測卓から開いたときは、参加者のタブごとに入れて全員に保存（自分には保存しない）'],
  ] },
  'a-out': { no: 'A8', t: '最終出力と手直し', rows: [
    [null, '最終出力', '保存される HH の1行表示（緑の枠）'],
    [null, 'アクション／備考', '押した欄（緑の枠）に下のボタンで書き足して手直しする。端末のキーボードは出さない'],
    [kbdButtonHTML(false), '⌨ キーボード', '端末のキーボードを出し入れする'],
  ] },
  'a-toks': { no: 'A9', t: '記号のボタン', rows: [
    [`<span class="tokens">${['x', 'b', 'c', 'r', 'f'].map(tokHTML).join('')}</span>`, 'アクション', '記号（意味は上の「アクション」と同じ）。◀ ▶ で書く位置を動かす'],
    [`<span class="tokens">${['1', '?'].map(tokHTML).join('')}</span>`, '数字', '数字と ?（不明）'],
    [`<span class="tokens">${['/sn', '/st', '/mt', '/lt'].map(tokHTML).join('')}</span>`, '備考', '1回で「/」ごと入る。⌫ で1文字消す'],
  ] },
});

// 押す所 → 説明の行（上から順に調べる。細かいものを先に。v1.65.3〜 押した部品の行だけ。押す部品がない行は関係の深い行と一緒に）
const txt = (el) => el.textContent.replace(/\s+/g, '').trim();
// HH の部品（シチュエーション・ポジション・ボード・ハンド・アクション・備考）は探しにくいので、その部品の説明をまとめて出す（ユーザー指定）
const LINE_MAP = [
  ['.hh-sit', 'h-sit'], ['.ix-hh-hero', 'h-hero'], ['.ix-hh-vil', 'h-vil'], ['.hh-board', 'h-board'],
  ['.hh-line > .hand', 'h-hand'], ['.hh-act', 'h-act'], ['.hh-note', 'h-note'],
  ['.dt-sec-head .dt-hh-btns', 'h-line:3'], ['.dt-row-hh', 'h-line:1,2'],
];
const ACT_MAP = [
  ['.auto-bar .auto-quit', 'a-bar:2,3'], ['.auto-bar .auto-nav', 'a-bar:1'], ['.auto-title', 'a-bar:4'],
  ['.auto-summary', 'a-summary:1'], ['.auto-boardbar', 'a-board:1'],
  ['.act-pot', 'a-seats:1'], ['.seat-amt', 'a-seats:3'], ['.seat.is-active', 'a-seats:2'], ['.seat', 'a-seats:3'], ['.act-who small', 'a-seats:4'], ['.act-who', 'a-seats:2'],
  ['.act-ai-row', 'a-btns:3'],
  ['.act-btn', by(['a-btns:1,4', 'a-btns:1,2', 'a-btns:1'], (el) => { const t = txt(el); return t === 'fold' ? 'a-btns:1,4' : t === 'raise' ? 'a-btns:1,2' : 'a-btns:1'; })],
  ['.act-log', 'a-log:1'],
];
const FINAL_MAP = [
  ['.auto-next', 'a-hand:2'], ['.ix-auto-hand, .ix-sub-hand', 'a-hand:1'],
  ['.tok-kbd', 'a-out:3'], ['.tf-row, .tf-hint-row', 'a-out:2'], ['.auto-preview, .auto-sub', 'a-out:1'],
  ['.tok-group', by(['a-toks:1', 'a-toks:2', 'a-toks:3'], (el) => { const t = el.querySelector('.tok-title')?.textContent.trim(); return t === '数字' ? 'a-toks:2' : t === '備考' ? 'a-toks:3' : 'a-toks:1'; })],
];
addScreens(['hhline', 'hhact', 'hhfinal'], { map: { hhline: LINE_MAP, hhact: ACT_MAP, hhfinal: FINAL_MAP }, tips: TIP_DEFS });
