// アプリ上の名前（waitinglist などでの名前。複数可）の表示と追加・削除
// プレイヤーの編集画面と、システム →「自分」で使う
import { state, normName } from '../store.js';
import { esc } from '../format.js';
import { promptDialog, confirmDialog, toast } from '../ui.js';
import { myName } from '../track.js';

const X = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** 名前の一覧（それぞれ × で消せる）と「＋ 追加」ボタン */
export function appNamesHTML(list) {
  return `<div class="app-names">
    ${list.map((n, i) => `<span class="app-name">${esc(n)}<button class="app-name-del" data-act="app-del" data-i="${i}" aria-label="${esc(n)}を削除">${X}</button></span>`).join('')}
    <button class="chip chip-toggle chip-add app-name-add" data-act="app-add">＋ 追加</button>
  </div>`;
}

// 名前・アプリ上の名前が同じになる、ほかの人（自分も含む）
function othersWith(key, { playerId = null, isMe = false } = {}) {
  const hit = [];
  if (!isMe && [state.me.name, ...(state.me.appNames || [])].some((n) => normName(n) === key)) hit.push(myName());
  for (const p of state.players) {
    if (p.id === playerId) continue;
    if ([p.name, ...(p.appNames || [])].some((n) => normName(n) === key)) hit.push(p.name);
  }
  return hit;
}

/**
 * 名前を1つ入力して list に追加する（追加したら true）
 * ownName：その人の名前（同じなら足さなくても見つかるので足さない）
 * playerId / isMe：ほかの人と同じ名前かを調べるときに自分を除くため
 */
export async function addAppName(list, { ownName = '', playerId = null, isMe = false } = {}) {
  const input = await promptDialog({ title: 'アプリ上の名前を追加', placeholder: 'waitinglist などでの名前', okText: '追加' });
  if (!input) return false;
  const key = normName(input);
  if (list.some((n) => normName(n) === key)) { toast('同じ名前がすでにあります'); return false; }
  if (ownName && normName(ownName) === key) { toast('名前と同じなので、追加しなくても見つかります'); return false; }
  const others = othersWith(key, { playerId, isMe });
  if (others.length) {
    const ok = await confirmDialog({
      title: 'ほかの人と同じ名前です',
      message: `「${input}」は ${others.map((n) => `「${n}」`).join('・')} と同じ名前です。読み取りのときは、どちらにするか選び直せます。追加しますか？`,
      okText: '追加',
    });
    if (!ok) return false;
  }
  list.push(input);
  return true;
}

/** 削除ボタン（data-act="app-del"）から list の1つを消す */
export function removeAppName(list, btn) {
  const i = +btn.dataset.i;
  if (i >= 0 && i < list.length) list.splice(i, 1);
}
