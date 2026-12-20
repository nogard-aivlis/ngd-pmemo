// HHを「相手側の視点」に入れ替える（別のプレイヤーのメモとしてコピーするため）
// 例）SRP BBc BTN … x[b25]c-x[x]-b35[c]
//  → SRP BTNo BB … [x]b25[c]-[x]x-[b35]c
import { sortPositions } from './hh.js';
import { orderInfo, seatList } from './hhEngine.js';

// アクション1つ分（b25AI・r60・cAI・c・x・f など。額を忘れた b?・r? も。v59〜）
const ACT_RE = /^(?:[br][\d?]*(?:AI)?|c(?:AI)?|x|f)/;

/** アクション文字列を「アクション」と「それ以外の文字（- や { } など）」に分ける */
export function parseAction(str = '') {
  const segs = [];
  const scan = (text, hero) => {
    let i = 0;
    while (i < text.length) {
      const m = text.slice(i).match(ACT_RE);
      if (m) { segs.push({ tok: m[0], hero }); i += m[0].length; } else { segs.push({ lit: text[i] }); i += 1; }
    }
  };
  let i = 0;
  let plain = '';
  const flush = () => { if (plain) { scan(plain, false); plain = ''; } };
  while (i < str.length) {
    if (str[i] === '[') {
      const j = str.indexOf(']', i + 1);
      if (j < 0) { plain += str.slice(i); break; }
      flush();
      scan(str.slice(i + 1, j), true); // [ ] の中はプレイヤーのアクション
      i = j + 1;
    } else { plain += str[i]; i += 1; }
  }
  flush();
  return segs;
}

/**
 * 各アクションが誰のものかを、アクション順に沿って割り当てる（マルチウェイ用）
 * 割り当てられないときは null
 */
function assignSeats(segs, seats) {
  const n = seats.length;
  const folded = new Array(n).fill(false);
  const allIn = new Array(n).fill(false);
  const canAct = () => seats.map((_, i) => i).filter((i) => !folded[i] && !allIn[i]);
  const out = [];
  // ストリートごと（- で区切る）
  const streets = [[]];
  segs.forEach((s, idx) => { if (s.lit === '-') streets.push([]); else if (s.tok) streets[streets.length - 1].push(idx); });
  for (const st of streets) {
    if (!st.length) continue;
    let need = new Set(canAct());
    let last = -1;
    for (const idx of st) {
      let actor = null;
      for (let k = 1; k <= n; k++) { const i = (last + k + n) % n; if (need.has(i)) { actor = i; break; } }
      if (actor == null) return null;
      const t = segs[idx];
      if (t.hero !== seats[actor].hero) return null; // [ ] の付き方と順番が合わない
      const a = t.tok[0];
      if (t.tok.endsWith('AI')) allIn[actor] = true;
      if (a === 'b' || a === 'r') need = new Set(canAct().filter((j) => j !== actor));
      else { if (a === 'f') folded[actor] = true; need.delete(actor); }
      out[idx] = actor;
      last = actor;
    }
  }
  return out;
}

/**
 * HHを、newHeroPos の相手の視点に入れ替える
 * 戻り値 { entry, actionOk }  actionOk=false のときはアクションの [ ] を付け替えられなかった
 */
export function swapHH(h, newHeroPos, nth = 0) {
  // nth：同じポジションの相手が複数いるとき、アクション順で何人目か（0始まり）
  const villains = sortPositions(Array.isArray(h.villainPos) ? h.villainPos : h.villainPos ? [h.villainPos] : []);
  const segs = parseAction(h.action || '');
  let action = h.action || '';
  let actionOk = true;

  if (villains.length <= 1) {
    // ヘッズアップ：[ ] の有無を入れ替えるだけ
    action = segs.map((s) => (s.lit != null ? s.lit : s.hero ? s.tok : `[${s.tok}]`)).join('');
  } else {
    // マルチウェイ：アクション順をたどって、誰のアクションかを割り当ててから付け替える
    const info = orderInfo(h.heroPos, villains);
    let result = null;
    for (const slot of info.slots) {
      const seats = seatList(h.heroPos, villains, slot);
      const asg = assignSeats(segs, seats);
      if (asg) { result = { seats, asg }; break; }
    }
    if (result) {
      const target = result.seats.map((s, i) => (!s.hero && s.pos === newHeroPos ? i : -1)).filter((i) => i >= 0)[nth] ?? -1;
      action = segs.map((s, idx) => (s.lit != null ? s.lit : result.asg[idx] === target ? `[${s.tok}]` : s.tok)).join('');
    } else {
      actionOk = false; // 自動で入れ替えられないときは [ ] を外してそのまま
      action = segs.map((s) => (s.lit != null ? s.lit : s.tok)).join('');
    }
  }

  // 相手：新しいプレイヤーのポジションを1人分だけ外し、元のプレイヤーを足す（同じポジションは人数分残す）
  const others = [...villains];
  others.splice(others.indexOf(newHeroPos), others.includes(newHeroPos) ? 1 : 0);
  if (h.heroPos) others.push(h.heroPos);
  const swapPF = { o: 'c', c: 'o' };
  return {
    actionOk,
    entry: {
      situation: h.situation || null,
      multiway: !!h.multiway,
      straddle: !!h.straddle,
      heroPos: newHeroPos,
      pfAction: h.pfAction ? swapPF[h.pfAction] || h.pfAction : null,
      villainPos: sortPositions(others),
      board: [...(h.board || [])],
      cards: [], // ハンドは後から入力
      action,
      note: '', // 備考は視点で意味が変わるので、コピー先では空にする
    },
  };
}
