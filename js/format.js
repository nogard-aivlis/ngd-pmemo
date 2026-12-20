// 表示用の整形

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 小数第2位を四捨五入して第1位まで。第1位が0なら整数表示 */
export function fmtRatio(x) {
  if (!Number.isFinite(x)) return '-';
  const r = Math.round(x * 10 + 1e-9) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export const rfiRatio = (e) => (e.rate?.bb ? Number(e.amount) / e.rate.bb : NaN);
export const tbRatio = (e) => (Number(e.openAmount) ? Number(e.amount) / Number(e.openAmount) : NaN);

/**
 * 簡易表示用：倍率ごとにまとめる
 * 戻り値 [{ label:'2.5', hands:[['As','Ks'], ['Qh','Qd']], last }, ...]（倍率の小さい順。last＝一番新しい記録の時刻。一覧で古いものを薄くするのに使う。v62〜）
 */
export function groupByRatio(entries, ratioFn, { withCC = false } = {}) {
  const map = new Map();
  for (const e of entries) {
    const cc = withCC ? Number(e.cc) || 0 : 0;
    const label = fmtRatio(ratioFn(e)) + (cc > 0 ? `(cc:${cc})` : '');
    if (!map.has(label)) map.set(label, { label, value: Math.round(ratioFn(e) * 10 + 1e-9) / 10, cc, hands: [], last: 0 });
    map.get(label).last = Math.max(map.get(label).last, Number(e.at) || 0);
    if (e.cards?.length) map.get(label).hands.push(e.cards);
    if (e.cards?.length || rfiFaced(e)) (map.get(label).items ||= []).push(e);
  }
  // 倍率の小さい順、同じ倍率なら cc の小さい順
  return [...map.values()].sort((a, b) => (a.value || 0) - (b.value || 0) || a.cc - b.cc);
}

/**
 * RFIの簡易表示用グループ：リンプは「L」（SB以外）と「s L」（SB）に分けて先頭に置き、
 * それ以外はオープン額の倍率ごと（小さい順）。SBのオープンは「s」を付けて最後にまとめる
 */
export function groupRFI(entries) {
  const limpGroup = (label, list, mark) => {
    if (!list.length) return [];
    const g = { label, mark, value: 0, cc: 0, hands: [], items: [], last: 0 };
    list.forEach((e) => { if (e.cards?.length) g.hands.push(e.cards); if (e.cards?.length || rfiFaced(e)) g.items.push(e); g.last = Math.max(g.last, Number(e.at) || 0); });
    return [g];
  };
  return [
    ...limpGroup('L', entries.filter((e) => e.limp && e.position !== 'SB')),
    ...limpGroup('L', entries.filter((e) => e.limp && e.position === 'SB'), 's'),
    ...groupByRatio(entries.filter((e) => !e.limp && e.position !== 'SB'), rfiRatio),
    // SBのオープンは「s」マーク付き（数字の左に別の列で表示）で、SB以外のオープンより後ろに置く（SB同士は倍率の小さい順）
    ...groupByRatio(entries.filter((e) => !e.limp && e.position === 'SB'), rfiRatio).map((g) => ({ ...g, mark: 's' })),
  ];
}

/**
 * レートごとに分ける（bb → sb → ante の小さい順）
 * 戻り値 [{ key, label, rate, entries }]
 */
export function splitByRate(entries) {
  const map = new Map();
  for (const e of entries) {
    const r = e.rate || {};
    const key = rateLabel(r, true);
    if (!map.has(key)) map.set(key, { key, label: rateLabel(r), rate: r, entries: [] });
    map.get(key).entries.push(e);
  }
  return [...map.values()].sort((a, b) => compareRate(a.rate, b.rate));
}

/** レートの並び順：BB → SB → アンティ の小さい順 */
export const compareRate = (a, b) => (Number(a.bb) || 0) - (Number(b.bb) || 0) || (Number(a.sb) || 0) - (Number(b.sb) || 0) || (Number(a.ante) || 0) - (Number(b.ante) || 0);

/** 額と単位の表示（bb は「4bb」、点数は「100.」） */
export const unitAmt = (v, unit) => `${Number(v)}${unit === 'pt' ? '.' : 'bb'}`;
/**
 * レーキの表示（行ごと。v52〜）。未入力は []
 * % レーキ：['5% 4bb', '▲0.5bb']（上限・切り上げ▲/切り捨て▼はあるときだけ）、タイムレーキ：['1000./0.5h']
 */
export function rakeLines(r) {
  if (!r) return [];
  if (r.kind === 'time') return [`${unitAmt(r.v, r.unit)}/${r.per === '0.5h' ? '0.5h' : 'h'}`];
  if (r.kind !== 'pct') return [];
  const out = [`${Number(r.pct)}%` + (r.cap ? ` ${unitAmt(r.cap.v, r.cap.unit)}` : '')];
  if (r.round) out.push(`${r.round.dir === 'down' ? '▼' : '▲'}${unitAmt(r.round.v, r.round.unit)}`);
  return out;
}

/** RFIで3betなどを受けた記録があるか */
export const rfiFaced = (e) => !!(e.vsPos || e.vsAct || e.vsJam || e.vsAmount || e.myAct);

/**
 * RFIの被3bet表示
 * withSize=true（詳細）: vHJ3 3x f ／ false（簡易表示）: vHJ3 f
 * 倍率は「相手の額 ÷ 自分のオープン額」。Jam のときは Jam
 */
export function rfiVsLabel(e, withSize = true) {
  const v = e.vsPos || e.vsAct ? `v${e.vsPos || ''}${e.vsAct || ''}` : '';
  const base = e.limp ? e.rate?.bb : e.amount; // リンプのときは1bbを基準にする
  const size = !withSize ? '' : e.vsJam ? 'Jam' : e.vsAmount && base ? `${fmtRatio(e.vsAmount / base)}x` : '';
  return [v, size, e.myAct || ''].filter(Boolean).join(' ');
}

/** レート表示。ante が0なら省略（full=true なら常に表示） */
export const rateLabel = (r, full = false) => `${r.sb}-${r.bb}` + (full || Number(r.ante) ? `/${r.ante}` : '');

const WD = ['日', '月', '火', '水', '木', '金', '土'];
export function dayLabel(day) {
  const [y, m, d] = day.split('-').map(Number);
  const wd = WD[new Date(y, m - 1, d).getDay()];
  return `${y}/${m}/${d}（${wd}）`;
}
