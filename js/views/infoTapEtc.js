// インフォメーションの「そのほか」タブ：押して調べる確認画面（v1.65.3〜。ユーザー指定。「詳細」タブ infoTap.js と同じ仕組み）
// システムの画面そのもの（system.js の sysBodyHTML・sysTabsHTML）で、4つのタブを描く。プライベート卓は見本の数字（描くあいだだけ足して戻す。保存しない）
import { state } from '../store.js';
import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';
import { IS_BETA } from '../channel.js';
import { sysBodyHTML, sysTabsHTML } from './system.js';
import { addScreens, tame, ico, by } from './infoTap.js';

const PRIV_DAY = '2026-12-20';
const R = (name, h, v, p, to, t, fo, ff, kind = 'anon') => ({ who: kind === 'me' ? { kind: 'me' } : { kind: 'anon', aid: `ix-${name}` }, name, h, v, p, to, t, fo, ff });
const PRIV_SAMPLE = [
  { day: PRIV_DAY, rows: { me: R('自分', 64, 15, 11, 9, 2, 3, 2, 'me'), a: R('ノガード', 64, 21, 16, 13, 3, 4, 3), b: R('アイヴリス', 58, 30, 9, 12, 1, 2, 0), c: R('サンプル', 22, 12, 2, 4, 0, 0, 0) } },
  { day: '2026-12-13', rows: { me: R('自分', 40, 9, 7, 6, 1, 1, 1, 'me') } },
];

/** システムの画面（見本）。tab＝基本・一覧・計測卓・プライベート卓 */
function sysScreen(tab) {
  const keep = state.privDays;
  state.privDays = PRIV_SAMPLE;
  try {
    const html = tame(`<header class="page-bar">
        <span class="ic">${icon.back}</span><h1>システム</h1>
        <span class="sys-head-ver">${APP_VERSION}${IS_BETA ? ' β' : ''}</span>${ico(icon.info)}
      </header>
      <nav class="tabs sys-tabs">${sysTabsHTML(tab)}</nav>
      <div class="page-inner">${sysBodyHTML(tab, { privDay: PRIV_DAY })}</div>`).replace(/\sinert(?=[\s>])/g, ''); // 一覧の見本も押して調べられるように
    const box = document.createElement('div');
    box.innerHTML = html;
    box.querySelectorAll('.sys-beta').forEach((el) => el.remove()); // テスト用アプリの欄は出さない（開発者しか使わないため。ユーザー指定）
    return box.innerHTML;
  } finally { state.privDays = keep; }
}

export function etcTapHTML() {
  const scr = (tab, label) => `<h3 class="gd-sub ix-sub">システムの確認画面（${label}）</h3><div class="ix-screen ix-screen-sys" data-ix-screen="sys-${tab}">${sysScreen(tab)}</div>`;
  return `<p class="info-p ix-lead">知りたい箇所をタップしてください</p>
    <p class="info-p">一覧の右上の歯車（システム）の画面です。タブごとに並べています</p>
    ${scr('base', '基本')}${scr('list', '一覧')}${scr('table', '計測卓')}${scr('priv', 'プライベート卓')}`;
}

const stepper = (v) => `<span class="stepper"><button tabindex="-1">−</button><span class="stepper-val">${v}</span><button tabindex="-1">＋</button></span>`;

// 押したときの説明（ID：S）。各行は［見本・項目・説明］
const TIP_DEFS = () => ({
  's-top': { no: 'S1', t: '上の帯とタブ', rows: [
    [ico(icon.back), '戻る', '一覧に戻る'],
    [`<span class="sys-head-ver">${APP_VERSION}</span>`, 'バージョン', '今のアプリのバージョン（テスト用アプリは β が付く）'],
    [null, 'タブ', '基本（自分・タグ・所属・レート・日付の切り替え時刻・バックアップ）／一覧（表示の大きさ・ハンドの表示・古い記録を薄くする）／計測卓（店舗・レート・レーキ・マーカーの大きさ・卓の色）／プライベート卓（日付ごとの数字）'],
    ['<i class="alert-dot"></i>', '赤い点', 'バックアップの時期（「基本」のタブとバックアップの行にも付く）'],
  ] },
  's-me': { no: 'S2', t: '自分', rows: [
    [null, '自分', '自分の名前'],
    [null, 'アプリ上の名前', 'waitinglist、PokerSatelliteでの表示名（複数可）。スクリーンショットの読み取りで計測卓に自動着席させる。<br>［照合］全角半角・大文字小文字・小さいかなの違いは同じとみなす'],
  ] },
  's-names': { no: 'S3', t: 'タグ・所属・レート', rows: [
    [null, 'タグの編集', 'プレイヤーに付けるタグを足す・名前を変える・並べ替える・消す'],
    [null, '所属の編集', '店舗などの所属。REGは削除不可。プライベートは計測卓での使用のみ'],
    [null, 'レートの編集', 'レートを足す・消す。右は今の初期値'],
  ] },
  's-hour': { no: 'S4', t: '日付の切り替え時刻（営業日）', rows: [
    [stepper('5:00'), '切り替え時刻', '日付の区切り（初めは朝 5 時）。計測卓・履歴・古い記録を薄くするの「今日」はこの区切りに従う（更新順タブだけは 0 時区切り）'],
  ] },
  's-backup': { no: 'S5', t: 'バックアップ', rows: [
    [null, '最終', '最後に「共有して保存」した日時'],
    [null, 'ファイルとして保存', '.json をダウンロード（最終バックアップには数えない）'],
    [null, '共有して保存', '.txt で共有メニューへ。共有先を選んだ時点で最終バックアップとして記録'],
    ['<i class="alert-dot"></i>', '通知', '最終バックアップより後の更新が 15 営業日以上たまると、赤い点が付く'],
    [null, 'アイコンの通知', 'オンにすると、赤い点の条件で音なし通知を出す'],
    [null, '復元', '.json / .txt どちらでも読める。今のデータは全部置き換わる'],
    [null, '元に戻す', '復元してから 7 日のあいだは、復元の前のデータに戻せる（戻すと、復元の後に入れた記録は消える）'],
    [null, 'この端末の保存', '「消されない」なら、ブラウザの空きが少なくなってもデータを消されない。「通常」のとき意図しないタイミングで消される可能性があります'],
  ] },
  's-data': { no: 'S6', t: 'データ', rows: [
    [null, 'この端末の中だけ', 'データは端末の中だけに保存する（外には送らない）'],
    [null, '同じ記録', '完全に同じ記録は追加しない。同じ名前のプレイヤーは別人として追加し、警告を出す'],
  ] },
  's-scale': { no: 'S8', t: '一覧の表示の大きさ', rows: [
    [stepper('100%'), '大きさ', '一覧の名前・VPIP の行・RFI などの欄'],
  ] },
  's-hands': { no: 'S9', t: 'ハンドの表示', rows: [
    [stepper('8個'), 'ハンドの数', '一覧のハンドの行に出す数。残りは「+5」のように数だけ出す'],
  ] },
  's-fade': { no: 'S10', t: '古い記録を薄くする', rows: [
    [stepper('1ヶ月'), '期間', 'これより前の記録の額・ハンドを一覧で薄く出す'],
  ] },
  's-lsample': { no: 'S11', t: '一覧の見本', rows: [
    [null, '見本', '設定の確認見本'],
  ] },
  's-shops': { no: 'S12', t: '店舗・レート・レーキ', rows: [
    [null, '組', '店舗ごとに、レートとレーキの組を登録する。計測卓で店舗を選ぶと、その店舗の組が出る（押すとレートとレーキが卓に入る）'],
    [null, 'レーキ', '% レーキ（上限・端数の切り上げ／切り捨て）か、タイムレーキ（/h・/0.5h）。単位は bb か点数'],
  ] },
  's-flick': { no: 'S17', t: '左右のフリックで切り替え', rows: [
    ['<span class="switch on"><i></i></span>', 'オン・オフ', '左右のフリック入力で、計測卓とメモを行き来できます。画面の端では反応しません'],
  ] },
  's-mark': { no: 'S13', t: '計測卓のマーカーの大きさ', rows: [
    [stepper('12px'), '大きさ', '分割マーカー（R・I・O・B）の丸の大きさ'],
  ] },
  's-color': { no: 'S14', t: '計測卓の色', rows: [
    [null, 'テーブル', '緑・青・ワインレッド・紫・チャコール'],
    [null, 'プレイヤー（席）', '濃い灰・紺・明るい灰・黒・茶・白'],
    [null, 'ディーラー', '茶・黒×金・紺×銀・赤×金・白×黒'],
  ] },
  's-tsample': { no: 'S15', t: '計測卓の見本', rows: [
    [null, '見本', '設定の確認見本'],
  ] },
  's-priv': { no: 'S16', t: 'プライベート卓', rows: [
    [null, '日付', '店舗が「プライベート」の計測卓で数えた日（新しい日付から10日分）。押すとその日の表'],
    [null, '表', 'その日の1人1行の合計（ポジションは分けない）。自分・REG の人・名前なしも出す。ハンドの多い順'],
    [null, 'コピー', 'Excel にそのまま貼れる形（タブ区切り・1行目が見出し）'],
    [null, 'ファイルで保存（CSV）', 'その日の数字を CSV で保存。割合と回数（VPIP・PFR の回数、3bet と Ft3 の回数と機会）'],
    [null, 'スプレッドシート用にコピー', 'その日の全員を、見出しなし・タブ区切りでコピー。列は日付・名前・ハンド数・コール回数・レイズ回数・3bet機会・3bet回数・被3bet回数・3betへのfold。被3bet回数と 3betへのfold は、3bet への対応を入れたハンドだけ数える'],
  ] },
});

// 押す所 → 説明の行（上から順に調べる。細かいものを先に。v1.65.3〜 押した部品の行だけ。押す部品がない行は関係の深い行と一緒に）
// 赤い点は見本に出ないことがあるので、タブの説明と一緒に
const HEAD = [['.page-bar .ic', 's-top:1'], ['.sys-head-ver', 's-top:2'], ['.sys-tabs', 's-top:3,4']];
/** 段階の −／＋ の行：中の操作の目印で決める */
const stepRow = by(['s-hour:1', 's-scale:1', 's-hands:1', 's-fade:1', 's-mark:1'], (el) => {
  const act = el.querySelector('.stepper [data-ix-act]')?.dataset.ixAct;
  return { hour: 's-hour:1', ls: 's-scale:1', hm: 's-hands:1', fm: 's-fade:1', mk: 's-mark:1' }[act] || null;
});
const MAPS = {
  'sys-base': [...HEAD, ['[data-ix-act="me"]', 's-me'], ['[data-ix-act="tags"]', 's-names:1'], ['[data-ix-act="affs"]', 's-names:2'], ['[data-ix-act="rates"]', 's-names:3'],
    // バックアップの中の項目は、この画面では押す所がないので、バックアップの行でまとめて出す（「最終」だけは分ける）
    ['[data-ix-act="backup"] small', 's-backup:1'], ['[data-ix-act="backup"]', 's-backup'],
    ['.sys-row-static:not(.tkc-row)', stepRow], ['.sys-foot', 's-data:1,2']],
  'sys-list': [...HEAD, ['.sys-ls-sample', 's-lsample:1'], ['.sys-row-static', stepRow]],
  'sys-table': [...HEAD, ['[data-ix-act="shops"]', 's-shops:1,2'], ['.sys-flick-row', 's-flick:1'], ['.sys-tk-sample', 's-tsample:1'],
    ['.tkc-row', by(['s-color:1', 's-color:2', 's-color:3'], (el) => `s-color:${{ felt: 1, seat: 2, dealer: 3 }[el.querySelector('[data-k]')?.dataset.k] || 1}`)],
    ['.sys-row-static', stepRow]],
  'sys-priv': [...HEAD, ['.pv-days, .sys-note, .dt-none', 's-priv:1'], ['[data-ix-act="priv-copy"]', 's-priv:3'], ['[data-ix-act="priv-csv"]', 's-priv:4'], ['[data-ix-act="priv-sheet"]', 's-priv:5'],
    ['.pv-hint', by(['s-priv:2', 's-priv:3,4,5'], (el) => (el.textContent.includes('コピー') ? 's-priv:3,4,5' : 's-priv:2'))], ['.pv-wrap', 's-priv:2']],
};
addScreens(Object.keys(MAPS), { map: MAPS, tips: TIP_DEFS });
