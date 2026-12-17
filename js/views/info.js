// インフォメーション（使い方・特殊な記号の説明）
// ボタンは各画面の右上に置く（内容はどの画面でも共通）。押したときの処理はここで1つにまとめる
// 画面ごとに、一番関連が深いタブを最初に開く（infoButtonHTML の tab）
import { openSheet } from '../ui.js';
import { icon } from '../icons.js';

/** 右上に置くインフォメーションボタン（cls：追加のクラス、tab：最初に開くタブ） */
export const infoButtonHTML = (cls = '', tab = 'list') =>
  `<button class="ic ${cls}" data-info="${tab}" aria-label="インフォメーション">${icon.info}</button>`;

// まだ意味を確認していない項目
const TBD = '<span class="info-tbd">（確認中）</span>';

/** 記号と説明の表 */
// 1行（項目＋説明）ごとに div で包み、行単位で縞模様の背景を付ける
const dl = (rows) => `<dl class="info-dl">${rows.map(([k, v]) => `<div class="info-row"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const sec = (title, body) => `<section class="info-sec"><h2>${title}</h2>${body}</section>`;

const TABS = [
  {
    id: 'list',
    label: '一覧・詳細',
    html: () => [
      sec('タブ', dl([
        ['全て', 'すべてのプレイヤー（名前順）'],
        ['同卓', '★を付けたプレイヤー。一日の切り替わり（営業日の区切り）でリセットされる'],
        ['所属', '所属ごとのプレイヤー（Club Ace など）'],
        ['更新順', '最後に記録・編集した順。日付は0時区切り。名前だけの1行で表示'],
        ['履歴', '同卓した記録（90日分）'],
      ])),
      sec('プレイヤーの枠', dl([
        ['★', '同卓マーク。付けると同卓タブに表示される。一日が終わると OFF になる'],
        ['<span class="hh-btn info-ico-hh" aria-label="HH"><span>HH</span></span>', 'HH の自動入力を開く'],
        ['<b class="info-k-box">RFI</b> <b class="info-k-box">cc</b>', 'RFI・cc の記録を追加'],
        ['3bet x ／ 3bet 額', '3bet の数字を、倍率と額で切り替え'],
        ['[M]', 'メモがある'],
        ['[HH]', 'HH がある'],
        [`<span class="info-ico" aria-label="格子のアイコン">${icon.range}</span>`, 'レンジ表の一覧を開く'],
        ['見出し', 'RFI を押すと RFI の、BBcc・SBcc・cc・3cc・3bet を押すと vsRFI のレンジ表を開く'],
      ])),
      sec('数字と記号', dl([
        ['2.5', 'RFI・cc：オープン額（コール額）÷ BB の倍率。レートが2つ以上あるときはレートごとに見出しを付ける'],
        ['L', 'リンプ'],
        ['s', 'SB のオープン・リンプ（SB 以外の後ろに並ぶ）'],
        ['3bet の数字', '3bet 額 ÷ 相手のオープン額の倍率'],
        ['(cc:1)', '3bet の前にコールした人数'],
        ['IP / OOP / bvb', '3bet の位置関係。自分と相手の席から自動で決まる（BB が SB に 3bet したときは bvb）。簡易表示ではこの順に見出しを付けて分ける'],
        ['?', '簡易表示の 3bet で、位置関係が決まらないもの（席がない・自分が BB で相手の席がない）'],
        ['vHJ3 f', 'RFI のあと HJ から 3bet され、fold した（灰色の帯）。3＝3bet、c4＝cold4bet、最後の r / c / f＝プレイヤーが取ったアクション。詳細では「vHJ3 3x f」のように相手の額の倍率（オープン額に対して）も出る。Jam＝オールイン'],
        ['ハンドの色', '青＝ペア、赤＝スーテッド、黒と赤＝オフスート。「Kx」＝1枚だけ分かっている'],
        ['VPIP', '計測卓で数えた VPIP / PFR / 3bet（%）とハンド数。詳細では全体とポジションごとの表（詳しくは「計測卓」タブ）'],
      ])),
    ].join(''),
  },
  {
    id: 'hh',
    label: 'HH',
    html: () => [
      sec('1行表示の並び', `
        <p class="info-ex">SRP LJo BTN /K♥7♦2♣ 9♠ J♥/ A♥Q♥ xb33c-xx-b75c R/mt</p>
        <p class="info-p">シチュエーション → プレイヤーのポジションと PF アクション → 相手のポジション → /ボード/ → ハンド → アクション → 備考</p>`),
      sec('シチュエーション・ポジション', dl([
        ['SRP / 3BP / 4BP+', 'シングルレイズポット／3bet ポット／4bet 以上のポット'],
        ['iso', 'リンパーに対するアイソレーションのレイズ'],
        ['L', 'リンプ（入力ボタンは「Limp」）'],
        ['m', 'シチュエーションの後ろに付く：マルチウェイ（SRPm など）'],
        ['o', 'オリジナル（プリフロップのアグレッサー）'],
        ['c', 'コーラー'],
        ['BTN&amp;BB', '相手が複数のとき'],
      ])),
      sec('アクション', dl([
        ['x', 'チェック'],
        ['b', 'ベット。数字はポットに対する %（5% 単位で切り上げ）。b33＝ポットの 33%'],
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
        <li>AUTO（自動入力）は、順に画面を進めるとアクションの記号と % を自動で作る。ターンまでにオールインで決着したら、残りのボードは飛ばす</li>
        <li>手動入力の備考・アクション欄は、端末のキーボードを出さずにボタンで入力する（⌨ で出し入れ）</li>
        <li>HH の編集画面の「相手側の視点で、別のプレイヤーにコピー」で、[ ] と o / c を入れ替えてコピーできる（ハンド・備考は空になる）</li>
      </ul>`),
    ].join(''),
  },
  {
    id: 'range',
    label: 'レンジ表',
    html: () => [
      sec('場面', dl([
        ['RFI', 'オープン（リンプ込み）。ポジションごと'],
        ['vsRFI', 'オープンを受けたとき。自分の席ごと。cc・3cc・3bet・sqz をまとめた表'],
        ['vs3bet', 'オープンして 3bet を受けたとき。IP / OOP / bvb'],
        ['iso', 'リンパーに対するアイソレーション。bvb / その他'],
      ])),
      sec('塗り方', dl([
        ['<i class="info-sw" style="background:var(--act-r)"></i>raise', '赤'],
        ['<i class="info-sw" style="background:var(--act-c)"></i>call', '緑'],
        ['<i class="info-sw" style="background:var(--act-f)"></i>fold', '青'],
        ['タップ／なぞる', '選んだアクションで塗る。同じアクションのマスをもう一度なぞると外れる'],
        ['長押し', 'そのマスの記録の詳細'],
        ['% スライダー', '強い順の上位から塗る（fold だけ下位から）。5% 刻み'],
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
      sec('計測卓の数字', '<p class="info-p">RFI・vsRFI の各ポジションのタブに、計測卓で数えたその席の VPIP / PFR / 3bet が出る（その席を数えていなければ出ない）。統合・vs3bet・iso には出ない</p>'),
    ].join(''),
  },
  {
    id: 'table',
    label: '計測卓',
    html: () => [
      sec('使い方', `<ul class="info-ul">
        <li>一覧の「Players」の右の卓のアイコンで開く。広い画面では、右に卓、左はいつもの画面</li>
        <li>自分の席が一番下（座っていないときは5番が下）。1番と9番（10人なら10番）の間がディーラー</li>
        <li>空席をタップ：人を座らせる（同卓者・自分・名前なし・新しく登録・同卓者以外）か、ボタンを置く（デッドボタン）</li>
        <li>座っている席をタップ：アクションを切り替える</li>
        <li>座っている席を長押し：数字、ボタンの移動、一時離席・再着席、離席。名前なしの人は、新しく登録・登録済みのプレイヤーに付け替え</li>
        <li>次へ：今のハンドを数えて、ボタンを次の席へ動かす。戻る：5回まで取り消せる</li>
        <li>9人 / 10人：足す場所・消す席を選ぶ。席の番号は1番から振り直す。毎日9人卓から始まる</li>
      </ul>`),
      sec('席の表示', dl([
        ['<b class="info-k-box">F</b>', 'fold（初期の状態）。タップで call → raise → fold の順に変わる'],
        ['<b class="info-k-box">X</b>', 'BB（ストラドルがあるときはストラドル）のチェック。タップで call → raise → check。誰かが raise するとチェックは fold、誰も raise していなければ call は check として扱う'],
        ['<b class="info-k-box">C</b> <b class="info-k-box">R</b>', 'call ／ raise'],
        ['D', '白い丸：ボタン'],
        ['コイン', 'SB 1枚・BB 2枚・ストラドル 4枚'],
        ['離席 ／ 空席', '一時離席中（数えない）／誰もいない席'],
      ])),
      sec('チェックボックス', dl([
        ['ストラドル', 'UTG（BB の次）がストラドル（STR）。外すまで続く'],
        ['ワンビッグ', 'SB なし。「次へ」で外れる'],
      ])),
      sec('数え方', dl([
        ['入力', '各プレイヤーのプリフロップの最初のアクションだけ'],
        ['VPIP', 'call か raise（SB のコンプリートも入る。BB のチェックは入らない）'],
        ['PFR', 'raise'],
        ['3bet', '3bet できた回数のうち 3bet した割合。アクション順で1人目の raise がオープン、2人目が 3bet。できた回数＝オープンの後から 3bet までに順番が来た人と、オープンより前にリンプした人'],
        ['ウォーク', '最後の BB（ストラドル）以外が全員 fold のときは、その BB（ストラドル）は数えない'],
        ['記録', 'RFI・cc・3bet などの記録やレンジ表は、自動では作らない'],
      ])),
      sec('数字の見方', dl([
        ['43 / 31 / 22（35ハンド）', 'VPIP / PFR / 3bet の %（四捨五入）と、数えたハンド数。「-」はまだ数える機会がない'],
        ['簡易表示', 'タグの下の「VPIP」の行'],
        ['詳細', '全体と、数えたポジションごとの表（STR＝ストラドル）'],
        ['レンジ表', 'RFI・vsRFI の各ポジションのタブに、その席の数字'],
        ['自分', 'システム →「自分」で見られる。名前もここで変える（初期は「自分」）'],
      ])),
      sec('名前なし', `<ul class="info-ul">
        <li>登録していない人を座らせて数えられる。数字はその日だけで、営業日が変わると消える</li>
        <li>長押しで「新しく登録する」か「登録済みのプレイヤーに付け替える」と、数字がそのプレイヤーに移る</li>
        <li>人を座らせると、そのプレイヤーの★（同卓）が ON になる</li>
      </ul>`),
    ].join(''),
  },
  {
    id: 'etc',
    label: 'そのほか',
    html: () => [
      sec('営業日', '<p class="info-p">日付の区切りは朝 5 時（システムで変更できる）。同卓・履歴はこの区切りに従う（更新順タブだけは 0 時区切り）</p>'),
      sec('バックアップ', dl([
        ['ファイルとして保存', '.json をダウンロード（最終バックアップには数えない）'],
        ['共有して保存', '.txt で共有メニューへ。共有先を選んだ時点で最終バックアップとして記録'],
        ['通知', '最終バックアップより後の更新が 15 営業日以上たまると、赤い点の通知マーカーが表示される'],
        ['アイコンの通知', 'オンにすると、赤い点の条件で音なし通知を出す'],
        ['復元', '.json / .txt どちらでも読める。今のデータは全部置き換わる'],
      ])),
      sec('データ', `<ul class="info-ul">
        <li>データは端末の中だけに保存する（外には送らない）</li>
        <li>完全に同じ記録は追加しない。同じ名前のプレイヤーは別人として追加し、警告を出す</li>
        <li>入力時に選んだレートが、次からの初期値になる</li>
      </ul>`),
    ].join(''),
  },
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
        body.parentElement.scrollTop = 0;
      };
      draw();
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
