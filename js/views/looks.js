// 外見の入力支援：用意した候補をタップして、外見の入力欄に書き足す（v47〜）
// プレイヤーの編集画面と、詳細の外見の「＋ 追加」で使う。
// 外見が空のとき（初回）は入力欄の下に候補を全部並べ、書いてあるときは「＋ 候補から選ぶ」ボタン（押すと下から候補が出る）
import { esc } from '../format.js';
import { openSheet } from '../ui.js';

/**
 * 候補（multi=false の分類は1つだけ。選び直すと入れ替える）
 * pre がある分類は、入力欄に「pre＋言葉」で書く（例「顔丸」「鼻高」。「丸」だけでは何のことか分からず、顔と鼻で同じ言葉になるため）
 */
export const LOOKS = [
  { name: '性別', multi: false, words: ['男性', '女性'] },
  { name: '年代', multi: false, words: ['20代', '30代', '40代', '50代', '60代〜'] },
  { name: '体格', multi: true, words: ['細身', '普通', 'がっちり', '太め', '背が高い', '背が低い'] },
  { name: '髪型', multi: false, words: ['短髪', 'ツーブロック', '長髪', '坊主', 'スキンヘッド', 'ショート', 'ボブ', 'セミロング', 'ロング', 'ポニーテール'] },
  { name: '顔の形', multi: false, pre: '顔', words: ['丸', '四角', '長い', '△', '▽'] },
  { name: '鼻の形', multi: false, pre: '鼻', words: ['丸', '高', '低', 'スッキリ'] },
  { name: '目の形', multi: false, pre: '目', words: ['細', 'パッチリ', '大'] },
  { name: 'その他', multi: true, words: ['メガネ', 'サングラス', 'ひげ', 'マスク', '帽子', 'ヘッドホン', 'イヤホン', '金髪', '茶髪', '白髪', 'イケメン', '美人', '猫', '初心者', '無口', 'おしゃべり', 'イキリ'] },
];
/** 入力欄に書く文字（pre＋言葉） */
const tokenOf = (c, w) => (c.pre || '') + w;
const tokensOf = (c) => c.words.map((w) => tokenOf(c, w));
const SEP = /([、,，])/; // 区切り（書き足すときは「、」）

/** 入力欄の文字に、その言葉が区切りの1つとして入っているか（「銀縁メガネ」は「メガネ」に数えない） */
export function hasWord(text, word) {
  return String(text || '').split('\n').some((line) => line.split(SEP).some((tok, k) => k % 2 === 0 && tok.trim() === word));
}

/** その言葉を消す（前の区切りごと。行の先頭なら後ろの区切りごと。空になった行は消す） */
export function removeWord(text, word) {
  const all = String(text || '').split('\n');
  const lines = all.map((line, i) => {
    const parts = line.split(SEP); // [言葉, 区切り, 言葉, …]
    let changed = false;
    for (let k = 0; k < parts.length; k += 2) {
      if (parts[k].trim() !== word) continue;
      changed = true;
      if (k > 0) parts.splice(k - 1, 2); else { parts.splice(0, parts.length > 1 ? 2 : 1); if (parts.length) parts[0] = parts[0].replace(/^[ \t　]+/, ''); } // 先頭なら次の言葉の前の空白も消す
      k -= 2;
    }
    const s = parts.join('');
    if (changed && !s.trim()) return i === all.length - 1 ? '' : null; // 最後の行は改行を残す
    return s;
  });
  return lines.filter((l) => l !== null).join('\n');
}

/** 末尾に書き足す（空ならそのまま、改行で終わっていればその行に、そうでなければ「、」で区切る） */
export function appendWord(text, word) {
  const t = String(text || '');
  if (!t.trim()) return word;
  if (t.endsWith('\n')) return t + word;
  return `${t.replace(/[ \t]+$/, '')}、${word}`;
}

/** タップしたときの文字：入っていれば消す。入っていなければ書き足す（1つだけの分類は、ほかの言葉を消してから） */
export function toggleWord(text, word) {
  if (hasWord(text, word)) return removeWord(text, word);
  const cat = LOOKS.find((c) => tokensOf(c).includes(word));
  let t = text;
  if (cat && !cat.multi) for (const w of tokensOf(cat)) if (w !== word && hasWord(t, w)) t = removeWord(t, w);
  return appendWord(t, word);
}

/** 候補を分類ごとに並べた HTML（入力欄に入っている言葉は色付き） */
function listHTML(text) {
  return LOOKS.map((c) => `
    <div class="lk-cat"><span class="lk-name">${esc(c.name)}${c.multi ? '<small>複数</small>' : ''}</span>
      <div class="lk-chips">${c.words.map((w) => { const tk = tokenOf(c, w); return `<button type="button" class="chip chip-toggle ${hasWord(text, tk) ? 'on' : ''}" data-look="${esc(tk)}">${esc(w)}</button>`; }).join('')}</div>
    </div>`).join('');
}
const HINT = '<small class="lk-hint">タップで入力欄に書き足す（もう一度押すと消す）</small>';

/**
 * 外見の入力欄に候補を付ける。box：候補を入れる要素（入力欄の外に置く。label の中だとキーボードが出るため）
 * ta：入力欄。書き換えたら input イベントを出す（呼ぶ側の保存・高さ合わせはそのまま動く）
 */
export function attachLooks(box, ta) {
  const inline = !ta.value.trim(); // 開いたときに空なら、候補を並べたまま（途中で切り替えない）
  const set = (word) => {
    ta.value = toggleWord(ta.value, word);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const draw = () => {
    box.innerHTML = inline
      ? `<div class="lk-box">${listHTML(ta.value)}${HINT}</div>`
      : '<button type="button" class="lk-open" data-look-open>＋ 候補から選ぶ</button>';
  };
  draw();
  ta.addEventListener('input', () => { if (inline) draw(); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-look]');
    if (b) { set(b.dataset.look); return; }
    if (!e.target.closest('[data-look-open]')) return;
    openSheet({
      cls: 'lk-sheet',
      render(el, close) {
        const paint = () => {
          el.innerHTML = `<div class="sheet-grip"></div><h2 class="sheet-title">外見の候補</h2>${HINT}
            <div class="lk-box">${listHTML(ta.value)}</div>
            <button class="btn btn-block" data-act="close">閉じる</button>`;
        };
        paint();
        el.addEventListener('click', (ev) => {
          const w = ev.target.closest('[data-look]');
          if (w) { set(w.dataset.look); paint(); return; }
          if (ev.target.closest('[data-act="close"]')) close();
        });
      },
    });
  });
}
