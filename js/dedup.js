// 「完全に同じデータ」を判定する（追加時の重複防止）
// id・入力日時は比べない。ハンドは選んだ順に関係なく同じとみなす。
import { sortCards, sortBoard } from './cards.js';
import { villainList } from './hh.js';

const n = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const rate = (r = {}) => [n(r.sb), n(r.bb), n(r.ante)];
const hand = (cs = []) => sortCards(cs);
const str = (v) => (v == null ? '' : String(v).trim());

const KEY = {
  rfi: (e) => [str(e.position), !!e.limp, e.limp ? null : n(e.amount), hand(e.cards), rate(e.rate),
    str(e.vsPos), str(e.vsAct), e.vsJam ? null : n(e.vsAmount), !!e.vsJam, str(e.myAct),
    // iso（v53〜。計測卓の自動の記録だけ）：リンプした人の席は並びに関係なく同じとみなす
    !!e.iso, e.iso ? (e.vsLimp || []).map(str).sort() : []],
  coldcall: (e) => [str(e.position), str(e.villainPos), n(e.amount), !!e.three, hand(e.cards), rate(e.rate)],
  threebet: (e) => [str(e.position), str(e.villainPos), str(e.side), n(e.openAmount), n(e.amount), n(e.cc) || 0, hand(e.cards), rate(e.rate)],
  hh: (e) => [str(e.situation), !!e.multiway, !!e.straddle, str(e.heroPos), str(e.pfAction), villainList(e),
    sortBoard((e.board || []).filter(Boolean)), hand(e.cards), str(e.action), str(e.note)],
};

export const entryKey = (kind, e) => JSON.stringify(KEY[kind](e));

/** そのプレイヤーに、まったく同じデータがすでにあるか */
export function hasSame(player, kind, e) {
  const k = entryKey(kind, e);
  return (player[kind] || []).some((x) => entryKey(kind, x) === k);
}
