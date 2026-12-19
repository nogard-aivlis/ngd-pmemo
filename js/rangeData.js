// レンジ表に重ねる「記録済みのハンド」を集める
// 1件 = { cell, act: 0=レイズ系 / 1=コール系 / 2=フォールド, label: '2.5' | 'L' | 'Jam' | 'HH', at, src }
// vsRFI だけは label がサイズではなく記録の種類（'cc' | '3cc' | '3bet' | 'sqz' | 'HH'）
import { fmtRatio, rfiRatio } from './format.js';
import { PF_LABEL } from './store.js';
import { cellOfCards, SCENES } from './range.js';

const SCENE_POS = Object.fromEntries(SCENES.map((s) => [s.id, s.pos.map((x) => x.id)]));

const BLINDS = ['SB', 'BB'];
const isBlind = (p) => BLINDS.includes(p);

/** オープンした人から見た、3betしてきた相手との位置関係 */
export function openerSide(opener, threeBettor) {
  if (!opener || !threeBettor) return null;
  if (opener === 'SB' && threeBettor === 'BB') return 'bvb';
  return isBlind(threeBettor) && !isBlind(opener) ? 'IP' : 'OOP';
}

const size = (x) => { const s = fmtRatio(x); return s === '-' ? '?' : s; };
/** iso の表のポジション：raise した人とリンプした人がみんなブラインドなら bvb、ほかは「その他」 */
const isoPos = (hero, others) => ([hero, ...others].every(isBlind) ? 'bvb' : 'other');

/** そのプレイヤーの、場面・ポジションに当てはまる記録を集める */
export function rangeMarks(p, scene, pos) {
  const out = [];
  const add = (e, act, label, src) => {
    const cell = cellOfCards(e.cards);
    if (cell >= 0) out.push({ cell, act, label, at: e.at || null, src });
  };
  if (scene === 'rfi') {
    for (const e of p.rfi || []) if (!e.iso && e.position === pos) add(e, e.limp ? 1 : 0, e.limp ? 'L' : size(rfiRatio(e)), 'RFI');
  }
  if (scene === 'iso') {
    // 計測卓で自動で作った iso（v53〜）。サイズは iso の額が 1bb の何倍か
    for (const e of p.rfi || []) if (e.iso && isoPos(e.position, e.vsLimp || []) === pos) add(e, 0, size(rfiRatio(e)), 'iso');
  }
  if (scene === 'vs3') {
    // RFIの記録で「3betされた後のアクション」があるもの。サイズは3bet額がオープンの何倍か
    for (const e of p.rfi || []) {
      if (e.limp || e.iso || e.vsAct !== '3' || !['r', 'c', 'f'].includes(e.myAct)) continue;
      if (openerSide(e.position, e.vsPos) !== pos) continue;
      add(e, { r: 0, c: 1, f: 2 }[e.myAct], e.vsJam ? 'Jam' : size(Number(e.vsAmount) / Number(e.amount)), 'RFI');
    }
  }
  if (scene === 'vsrfi') {
    // 自分の席で分ける（サイズは問わない）。3bet の前にコールした人がいれば sqz
    // 種類は label に出るので、src（出どころ）は空にする
    for (const e of p.coldcall || []) if (e.position === pos) add(e, 1, e.three ? '3cc' : 'cc', '');
    for (const e of p.threebet || []) if (e.position === pos) add(e, 0, Number(e.cc) > 0 ? 'sqz' : '3bet', '');
  }
  // HH（オープン額は記録していないので、サイズの代わりに「HH」）
  for (const h of p.hh || []) {
    const hero = h.heroPos, vil = (h.villainPos || [])[0];
    let ok = false, act = 0;
    switch (scene) {
      case 'rfi':
        if (h.situation === 'SRP' && h.pfAction === 'o' && hero === pos) ok = true;
        if (h.situation === 'L' && hero === pos && hero !== 'BB') { ok = true; act = 1; }
        break;
      case 'vsrfi':
        // SRP のコーラー → call、3BP のオリジナル → raise（3BP のコーラーは 3cc の場合もあるので載せない）
        if (h.situation === 'SRP' && h.pfAction === 'c' && hero === pos) { ok = true; act = 1; }
        if (h.situation === '3BP' && h.pfAction === 'o' && hero === pos) ok = true;
        break;
      case 'vs3': if (h.situation === '4BP+' && h.pfAction === 'o' && openerSide(hero, vil) === pos) ok = true; break;
      case 'iso':
        if (h.situation === 'iso' && h.pfAction === 'o') {
          ok = isoPos(hero, h.villainPos || []) === pos;
        }
        break;
      default: break;
    }
    // 長押しの詳細で、オリジナルかコーラーか分かるように（例「HH SRP コーラー」）
    if (ok) add(h, act, 'HH', `HH ${h.situation}${PF_LABEL[h.pfAction] ? ` ${PF_LABEL[h.pfAction]}` : ''}`);
  }
  return out;
}

// サイズの記号：小さいサイズから順に5種類まで（それ以降は記号なしの小さな点）
// 文字だと端末のフォントで大きさがばらつくので、図形で描く
export const MARK_SYMBOLS = ['●', '◯', '▲', '△', '■'];
const SVG = {
  '●': '<circle cx="5" cy="5" r="4"/>',
  '◯': '<circle cx="5" cy="5" r="3.3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  '▲': '<path d="M5 .8 9.4 9H.6Z"/>',
  '△': '<path d="M5 2.4 8.1 8.1H1.9Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  '■': '<rect x="1.2" y="1.2" width="7.6" height="7.6" rx=".6"/>',
  '': '<circle cx="5" cy="5" r="0.8"/>', // 6つ目以降：ごく小さな点
};
/** 記号の図形（色は親の文字色） */
export const symbolSVG = (sym) => `<svg class="sym${SVG[sym] && sym ? '' : ' sym-dot'}" viewBox="0 0 10 10" fill="currentColor" aria-label="${sym || '・'}">${SVG[sym] ?? SVG['']}</svg>`;
const TAIL = ['L', 'Jam', 'HH', '?'];

// vsRFI：記号は記録の種類で決まっている（その表にない種類は凡例に出さない）
const KIND_SYMBOLS = [['cc', '●'], ['3cc', '◯'], ['3bet', '▲'], ['sqz', '△'], ['HH', '■']];

/** 表に出てくるサイズの並び（数字の小さい順 → L → Jam → HH）と記号。vsRFI は種類ごとの決まった記号 */
export function markLegend(marks, sceneId) {
  if (sceneId === 'vsrfi') {
    const has = new Set(marks.map((m) => m.label));
    return KIND_SYMBOLS.filter(([label]) => has.has(label)).map(([label, sym]) => ({ label, sym }));
  }
  const labels = [...new Set(marks.map((m) => m.label))];
  labels.sort((a, b) => {
    const ta = TAIL.indexOf(a), tb = TAIL.indexOf(b);
    if (ta >= 0 || tb >= 0) return (ta < 0 ? -1 : ta) - (tb < 0 ? -1 : tb);
    return Number(a) - Number(b);
  });
  return labels.map((label, i) => ({ label, sym: MARK_SYMBOLS[i] || '' }));
}

/**
 * 入口から開くときのポジション：その場面の記録・レンジ表のうち、いちばん新しいもの。なければ先頭
 * vsRFI は kind（'cc' | '3cc' | '3bet'）で、その種類の記録だけを見る。記録がなければレンジ表を見る
 */
export function defaultRangePos(p, sceneId, { exclude = [], kind = null } = {}) {
  const sc = SCENE_POS[sceneId];
  if (!sc) return null;
  const ok = (pos) => pos && sc.includes(pos) && !exclude.includes(pos);
  let best = null, bestT = -1;
  const consider = (pos, t) => { if (ok(pos) && (t || 0) > bestT) { best = pos; bestT = t || 0; } };
  const vsrfi = {
    cc: (p.coldcall || []).filter((e) => !e.three),
    '3cc': (p.coldcall || []).filter((e) => e.three),
    '3bet': p.threebet || [],
  };
  const src = sceneId === 'rfi' ? (p.rfi || []).filter((e) => !e.iso)
    : sceneId === 'vsrfi' ? (kind ? vsrfi[kind] || [] : [...vsrfi.cc, ...vsrfi['3cc'], ...vsrfi['3bet']])
    : [];
  src.forEach((e) => consider(e.position, e.at));
  if (sceneId === 'iso') for (const e of p.rfi || []) if (e.iso) consider(isoPos(e.position, e.vsLimp || []), e.at);
  if (best) return best;
  Object.entries(p.ranges || {}).forEach(([k, v]) => { const [s, pos] = k.split(':'); if (s === sceneId) consider(pos, v.updatedAt); });
  return best || sc.find((x) => !exclude.includes(x)) || sc[0];
}
