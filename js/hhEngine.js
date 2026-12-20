// HH自動入力の計算部分（画面に依存しない純粋な関数だけ）

/** フロップ以降のアクション順：SB→BB→EP→MP→LJ→HJ→CO→BTN */
export const POSTFLOP_ORDER = ['SB', 'BB', 'EP', 'MP', 'LJ', 'HJ', 'CO', 'BTN'];
const ord = (pos) => POSTFLOP_ORDER.indexOf(pos);

/**
 * 参加者のアクション順を決める
 * heroPos：メモしているプレイヤーのポジション、villains：相手のポジション（重複なし）
 * 戻り値：
 *   unique  … 順番が1通りに決まるか
 *   slots   … プレイヤーが入れる順番（0始まり）の候補
 *   total   … 参加人数
 */
export function orderInfo(heroPos, villains) {
  const vs = [...villains].sort((a, b) => ord(a) - ord(b));
  const before = vs.filter((v) => ord(v) < ord(heroPos)).length;
  const same = vs.filter((v) => v === heroPos).length; // EP同士・MP同士など
  const slots = [];
  for (let i = before; i <= before + same; i++) slots.push(i);
  return { unique: slots.length === 1, slots, total: vs.length + 1, villainsSorted: vs };
}

/**
 * アクション順に並べた参加者
 * heroSlot：プレイヤーの順番（0始まり）。省略時は候補の先頭
 */
export function seatList(heroPos, villains, heroSlot = null) {
  const info = orderInfo(heroPos, villains);
  const slot = info.slots.includes(heroSlot) ? heroSlot : info.slots[0];
  const list = info.villainsSorted.map((pos) => ({ pos, hero: false }));
  list.splice(slot, 0, { pos: heroPos, hero: true });
  return list.map((s, i) => ({ ...s, idx: i }));
}

/**
 * プリフロップのポット
 * 「オープン額×人数」＋「アンティ」＋「SB額」＋「BB額」＋「デッドマネー」
 * ただし参加者にSBがいればSB額は足さない（BBも同様）
 */
export function preflopPot({ open, rate, positions, dead = 0 }) {
  const n = positions.length;
  const sb = positions.includes('SB') ? 0 : Number(rate.sb) || 0;
  const bb = positions.includes('BB') ? 0 : Number(rate.bb) || 0;
  return (Number(open) || 0) * n + (Number(rate.ante) || 0) + sb + bb + (Number(dead) || 0);
}

/** ％を5％刻みで切り上げ（44.4→45、52.9→55、50.0→50） */
export function roundUp5(percent) {
  return Math.ceil(percent / 5 - 1e-6) * 5; // 割り算の誤差（45.0000000001など）は切り上げない
}

// ---------------------------------------------------------------
// フロップ以降のアクション進行
// 入力されたアクション（events）を最初から順に再生して、今の状態を求める。
// 「戻る」は events の最後を1つ消すだけで済む。
//
// seats  : アクション順に並んだ参加者 [{ pos, hero }]
// pot0   : フロップ開始時のポット
// events : [{ street: 0|1|2, a: 'x'|'b'|'c'|'r'|'f', amt, ai, unk }]
//          bet・raise の amt は合計額（raise は raise 後の額）
//          unk：額を忘れた bet・raise（v59〜。ユーザー指定）。bet は 0、raise は最低raise額（今の bet 額＋直前の上げ幅）として
//          ポットを計算し、記号は「b?」「r?」。額が 0 の bet でも、後の人は call / raise / fold で答える
// ---------------------------------------------------------------
export function runHand({ seats, pot0, events }) {
  const n = seats.length;
  const folded = new Array(n).fill(false);
  const allIn = new Array(n).fill(false);
  const alive = () => seats.map((_, i) => i).filter((i) => !folded[i]);
  const canAct = () => alive().filter((i) => !allIn[i]);
  let pot = Number(pot0) || 0;
  const streets = [];
  const result = { streets, folded, allIn, handOver: false, street: 3, toAct: null, options: null };

  for (let s = 0; s < 3; s++) {
    // lastInc：直前の上げ幅（bet ならその額、raise なら上がった額）。最低raise額の計算に使う
    // live：このストリートで bet / raise があった（額を忘れた bet は 0 なので、額では分からない）
    const st = { pot, tokens: [], committed: new Array(n).fill(0), currentBet: 0, lastInc: 0, live: false, skipped: false, done: false };
    streets.push(st);
    if (alive().length <= 1) { result.handOver = true; break; }
    const evs = events.filter((e) => e.street === s);
    // アクションできる人が2人未満（オールインで決着）ならこのストリートは入力しない
    if (canAct().length < 2) { st.skipped = true; st.done = true; continue; }

    let need = new Set(canAct()); // まだアクションが必要な人
    let last = -1;                // 直前にアクションした人
    const nextActor = () => {
      for (let k = 1; k <= n; k++) {
        const i = (last + k + n) % n;
        if (need.has(i)) return i;
      }
      return null;
    };
    const committedSum = () => st.committed.reduce((a, b) => a + b, 0);

    for (const e of evs) {
      const i = nextActor();
      if (i == null) break;
      // 額を忘れた bet は 0、raise は最低raise額
      const amt = e.unk ? (e.a === 'r' ? st.currentBet + st.lastInc : 0) : Number(e.amt) || 0;
      let tok = '';
      if (e.a === 'x') {
        need.delete(i);
        tok = 'x';
      } else if (e.a === 'b') {
        const pct = roundUp5((amt / (st.pot + committedSum())) * 100);
        st.committed[i] = amt;
        st.currentBet = amt;
        st.lastInc = amt;
        st.live = true;
        if (e.ai) allIn[i] = true;
        need = new Set(canAct().filter((j) => j !== i));
        tok = `b${e.unk ? '?' : pct}${e.ai ? 'AI' : ''}`;
      } else if (e.a === 'r') {
        // （raise額 − 直前のbet/raise額）÷（ポット ＋ このストリートで出た額 ＋ 自分のコール額）
        const toCall = st.currentBet - st.committed[i];
        const pct = roundUp5(((amt - st.currentBet) / (st.pot + committedSum() + toCall)) * 100);
        st.lastInc = Math.max(st.lastInc, amt - st.currentBet); // 足りないオールインは上げ幅を更新しない
        st.committed[i] = amt;
        st.currentBet = amt;
        st.live = true;
        if (e.ai) allIn[i] = true;
        need = new Set(canAct().filter((j) => j !== i));
        tok = `r${e.unk ? '?' : pct}${e.ai ? 'AI' : ''}`;
      } else if (e.a === 'c') {
        st.committed[i] = st.currentBet;
        if (e.ai) allIn[i] = true;
        need.delete(i);
        tok = `c${e.ai ? 'AI' : ''}`;
      } else if (e.a === 'f') {
        folded[i] = true;
        need.delete(i);
        tok = 'f';
      }
      st.tokens.push({ seat: i, hero: seats[i].hero, tok });
      last = i;
      if (alive().length <= 1) { need.clear(); result.handOver = true; break; }
    }

    if (result.handOver) { st.done = true; pot += committedSum(); st.potEnd = pot; break; }
    if (need.size) {
      // このストリートの入力中
      const i = nextActor();
      const toCall = st.currentBet - st.committed[i];
      const others = canAct().filter((j) => j !== i).length; // 自分以外でまだチップがある人
      result.street = s;
      result.toAct = i;
      result.options = toCall > 0 || st.live // 額を忘れた bet（0）にも call / raise / fold で答える
        // 最低raise額：今のbet額＋直前の上げ幅（bet500→1000、bet500・raise1250→2000）
        ? { facing: true, toCall, currentBet: st.currentBet, minRaise: st.currentBet + st.lastInc, call: true, fold: true, raise: others > 0 }
        : { facing: false, toCall: 0, currentBet: 0, check: true, bet: true };
      result.potNow = st.pot + committedSum();
      return result;
    }
    st.done = true;
    pot += committedSum();
    st.potEnd = pot;
  }
  result.potNow = pot;
  return result;
}

/** 記録用の文字列：プレイヤーのアクションは [ ] で囲み、ストリートの間は - */
export function actionString(streets) {
  return streets
    .filter((st) => st.tokens.length)
    .map((st) => st.tokens.map((t) => (t.hero ? `[${t.tok}]` : t.tok)).join(''))
    .join('-');
}

/** 今の状態から、次に何を入力するか（画面の判断用） */
export function nextStep(r) {
  if (r.handOver) return 'final';
  if (r.toAct != null) return `act${r.street}`;
  return 'final';
}
