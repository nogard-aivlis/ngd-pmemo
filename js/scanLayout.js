// スクショの卓の形（waitinglist・PokerSatellite）：卓（フェルト）の位置を色で探し、そこから席の名札の位置を決める
// 席の位置は「フェルトの枠（左上を 0,0、幅を 1）」に対する割合で持つ。画面の大きさが違っても同じ割合で並ぶ前提
// ※ 新しいアプリや卓の形を足すときは PROFILES に足す（色・席の位置はスクショから測る）
import { state, normName } from './store.js';
import { readLine, readDigits, prepCrop } from './ocr.js';

/**
 * felt：フェルトの色、seats：1番から順に { x, y（名札の中心）, w, h（名札の大きさ）, cx, cy, r（席の丸。空席の番号を読む） }
 * empty：空席の見分け方（'label'＝名札に「空席」と出る、'number'＝丸の中に席の番号が出る）
 */
// waitinglist：1番が左下で時計回り（ディーラーは下の真ん中）。空席は丸の中に席の番号（名札なし）
const WL_NAME = [[0.2414, 0.7531], [-0.0172, 0.5388], [-0.0172, 0.291], [0.1749, 0.0659], [0.5, -0.008], [0.8251, 0.0659], [1.0172, 0.291], [1.0172, 0.5388], [0.7586, 0.7531]];
// waitinglist の10人卓：1番が左下で時計回り（ディーラーは下の真ん中）。[名札の x, y, 丸の x, y]
const WL10 = [[0.242, 0.763, 0.242, 0.645], [-0.014, 0.538, -0.014, 0.423], [-0.074, 0.318, -0.074, 0.2025], [-0.015, 0.093, -0.011, -0.0174], [0.295, 0.002, 0.295, -0.1157],
  [0.705, 0.002, 0.705, -0.1157], [1.015, 0.093, 1.011, -0.0174], [1.074, 0.318, 1.074, 0.2025], [1.014, 0.538, 1.014, 0.423], [0.758, 0.763, 0.758, 0.645]];
// 9人卓と10人卓は卓の色・形が同じなので、席の丸があるはずの場所（probe）で見分ける
// bg は、どちらの卓でも席がない場所（背景の色を取る）
const WL_BG = [[0.12, -0.16], [0.88, -0.16]];
// PokerSatellite：1番が右上で時計回り（ディーラーは上の真ん中）。空席は名札に「空席」
const PS_NAME = [[0.7802, 0.0704], [0.99, 0.2414], [0.99, 0.5115], [0.7802, 0.6839], [0.5, 0.694], [0.2198, 0.6839], [0.01, 0.5115], [0.01, 0.2414], [0.2198, 0.0704]];
export const PROFILES = [
  {
    id: 'wl', label: 'waitinglist', felt: [48, 105, 45], ratio: 0.586, empty: 'number',
    // 丸の中心は名札の 0.1108 上
    seats: WL_NAME.map(([x, y]) => ({ x, y, w: 0.3, h: 0.069, cx: x, cy: y - 0.1108, r: 0.05 })),
    probe: [[0.5, -0.119]], bg: WL_BG,
  },
  {
    id: 'wl10', label: 'waitinglist', felt: [48, 105, 45], ratio: 0.585, empty: 'number',
    seats: WL10.map(([x, y, cx, cy]) => ({ x, y, w: 0.3, h: 0.069, cx, cy, r: 0.05 })),
    probe: [[0.295, -0.116], [0.705, -0.116]], bg: WL_BG,
  },
  {
    id: 'ps', label: 'PokerSatellite', felt: [58, 170, 133], ratio: 0.595, empty: 'label',
    seats: PS_NAME.map(([x, y]) => ({ x, y, w: 0.27, h: 0.075 })),
  },
];

const SAMPLE_W = 360; // 色を調べるときの縮小幅

/** 画像を縮小して画素を取り出す */
function sample(img) {
  const s = Math.min(1, SAMPLE_W / img.naturalWidth);
  const w = Math.max(1, Math.round(img.naturalWidth * s));
  const h = Math.max(1, Math.round(img.naturalHeight * s));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  return { w, h, s, px: g.getImageData(0, 0, w, h).data };
}

const near = (px, i, [r, g, b], tol) => Math.abs(px[i] - r) + Math.abs(px[i + 1] - g) + Math.abs(px[i + 2] - b) <= tol;

/**
 * フェルトの枠を探す：フェルトの色がつながっている一番大きなかたまりの外枠
 * （中の文字は穴になるだけなので外枠は変わらない。席の丸などは白い縁で切れている）
 * 戻り値：元の画像の画素での { left, top, width, height, cover（かたまりの面積の割合） } か null
 */
export function findFelt(sm, color, tol = 36) {
  const { w, h, s, px } = sm;
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (near(px, i * 4, color, tol)) mask[i] = 1;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  let best = null;
  for (let i0 = 0; i0 < n; i0++) {
    if (!mask[i0] || seen[i0]) continue;
    let sp = 0, area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack[sp++] = i0;
    seen[i0] = 1;
    while (sp) {
      const i = stack[--sp];
      const x = i % w, y = (i / w) | 0;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && mask[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; }
      if (x < w - 1 && mask[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; }
      if (y > 0 && mask[i - w] && !seen[i - w]) { seen[i - w] = 1; stack[sp++] = i - w; }
      if (y < h - 1 && mask[i + w] && !seen[i + w]) { seen[i + w] = 1; stack[sp++] = i + w; }
    }
    if (!best || area > best.area) best = { area, x0, x1, y0, y1 };
  }
  if (!best || best.x1 - best.x0 < w * 0.25) return null;
  return {
    left: best.x0 / s, top: best.y0 / s, width: (best.x1 - best.x0 + 1) / s, height: (best.y1 - best.y0 + 1) / s,
    cover: best.area / n,
  };
}

/** 縮小した画像の、丸の範囲の色の平均とばらつき（範囲が画像の外なら null） */
function diskStat(sm, x, y, r) {
  const { w, h, px } = sm;
  if (x - r < 0 || y - r < 0 || x + r >= w || y + r >= h) return null;
  let n = 0;
  const sum = [0, 0, 0], sq = [0, 0, 0];
  for (let yy = Math.round(y - r); yy <= y + r; yy++) {
    for (let xx = Math.round(x - r); xx <= x + r; xx++) {
      if ((xx - x) ** 2 + (yy - y) ** 2 > r * r) continue;
      const i = (yy * w + xx) * 4;
      for (let k = 0; k < 3; k++) { sum[k] += px[i + k]; sq[k] += px[i + k] ** 2; }
      n++;
    }
  }
  if (!n) return null;
  const mean = sum.map((v) => v / n);
  const sd = Math.sqrt(sq.reduce((a, v, k) => a + v / n - mean[k] ** 2, 0) / 3);
  return { mean, sd };
}

/** 席の丸があるはずの場所が、背景とどれだけ違うか（大きいほど席がありそう） */
function probeScore(sm, profile, felt) {
  const k = felt.width * sm.s, r = k * 0.035;
  const at = ([x, y]) => diskStat(sm, felt.left * sm.s + x * k, felt.top * sm.s + y * k, r);
  const bgs = profile.bg.map(at).filter(Boolean);
  if (!bgs.length) return 0;
  const bg = [0, 1, 2].map((c) => bgs.reduce((a, b) => a + b.mean[c], 0) / bgs.length);
  const ps = profile.probe.map(at).filter(Boolean);
  if (!ps.length) return 0;
  return ps.reduce((a, p) => a + Math.abs(p.mean[0] - bg[0]) + Math.abs(p.mean[1] - bg[1]) + Math.abs(p.mean[2] - bg[2]) + p.sd, 0) / ps.length;
}

/** どのアプリのスクショか決めて、フェルトの枠を返す → { profile, felt } か null */
export function detectTable(img) {
  const sm = sample(img);
  const hits = [];
  for (const profile of PROFILES) {
    const felt = findFelt(sm, profile.felt);
    if (!felt) continue;
    // 縦横の比がそのアプリの卓と大きく違うものは別物
    const ratio = felt.height / felt.width;
    if (Math.abs(ratio - profile.ratio) > profile.ratio * 0.35) continue;
    hits.push({ profile, felt });
  }
  if (!hits.length) return null;
  // 一番大きく写っている卓の色のアプリ。同じ色の卓（9人と10人）が複数あれば、席の丸の場所で選ぶ
  hits.sort((a, b) => b.felt.width - a.felt.width);
  const same = hits.filter((h) => h.profile.felt.join() === hits[0].profile.felt.join());
  if (same.length === 1) return same[0];
  let best = same[0], bestScore = -1;
  for (const h of same) {
    const sc = h.profile.probe ? probeScore(sm, h.profile, h.felt) : 0;
    if (sc > bestScore) { best = h; bestScore = sc; }
  }
  return best;
}

/** 席の名札・丸の位置（元の画像の画素） */
export { trimToPill };
export const SCAN_OPT = { trim: true, focus: true };
export function seatBoxes(profile, felt) {
  const k = felt.width;
  return profile.seats.map((st, i) => ({
    no: i + 1,
    name: { x: felt.left + (st.x - st.w / 2) * k, y: felt.top + (st.y - st.h / 2) * k, w: st.w * k, h: st.h * k },
    circle: st.r ? { x: felt.left + (st.cx - st.r) * k, y: felt.top + (st.cy - st.r) * k, w: st.r * 2 * k, h: st.r * 2 * k } : null,
  }));
}

/**
 * 名札（同じ色の横長の札）の左右の端を探して、切り出す範囲を札の中だけに狭める
 * 札の上下の端に近い行（文字がない行）で、真ん中から左右へ、札の色が続くところまで進む
 * 札は半透明で、下が背景・卓の縁・卓と変わると色も少し変わるので、直前の札の色と比べながら進む（境目でくっきり変わるところで止まる）
 * （広めに切り出すと、隣のアイコンや卓の縁が文字として読まれてしまうため）
 */
function trimToPill(img, b) {
  const w = Math.max(1, Math.round(b.w)), h = Math.max(1, Math.round(b.h));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, b.x, b.y, b.w, b.h, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const at = (x, y) => (y * w + x) * 4;
  const rows = [Math.round(h * 0.15), Math.round(h * 0.85)].map((y) => Math.min(h - 1, Math.max(0, y)));
  // 札の色：真ん中あたりの、文字のない行の色の中央値
  const samp = [];
  const cx = w >> 1, span = Math.max(1, Math.round(h * 0.4));
  for (const y of rows) for (let x = cx - span; x <= cx + span; x++) if (x >= 0 && x < w) samp.push([px[at(x, y)], px[at(x, y) + 1], px[at(x, y) + 2]]);
  const med = (k) => samp.map((v) => v[k]).sort((a, z) => a - z)[samp.length >> 1];
  const ref = [med(0), med(1), med(2)];
  // 直前の色から少しずつ変わるのは札の中（tol）、ただし最初の札の色から離れすぎたら札の外（far）
  const tol = 45, far = 100, stop = Math.max(3, Math.round(h * 0.15));
  const edge = (y, dir) => {
    let x = cx, miss = 0, last = cx, cur = ref;
    while (x + dir >= 0 && x + dir < w) {
      x += dir;
      const i = at(x, y);
      if (near(px, i, cur, tol) && near(px, i, ref, far)) { miss = 0; last = x; cur = [px[i], px[i + 1], px[i + 2]]; } else if (++miss >= stop) break;
    }
    return last;
  };
  // 上と下の行で、外側に広い方を使う（札の丸みや文字で片方が短くなることがあるため）
  const x0 = Math.min(...rows.map((y) => edge(y, -1)));
  const x1 = Math.max(...rows.map((y) => edge(y, 1)));
  const pad = h * 0.3; // 札の両端の丸みと、文字のまわりの余白
  const left = Math.max(0, x0 - pad), right = Math.min(w, x1 + 1 + pad);
  if (right - left < h * 0.8) return b; // 札が見つからない（狭すぎる）ときはそのまま
  return { x: b.x + left, y: b.y, w: right - left, h: b.h };
}

/**
 * 画像から席を読む → { profile, felt, seats: [{ no, text, raw, conf, empty, unread }] } か null（卓が見つからない）
 * empty：空席、unread：名前が読めなかった
 * onSeat(k, n)：k 席目を読み終えたら呼ぶ（進み具合の表示用）
 */
export async function readSeats(img, onSeat) {
  const hit = detectTable(img);
  if (!hit) return null;
  const { profile, felt } = hit;
  const boxes = seatBoxes(profile, felt);
  const W = img.naturalWidth, H = img.naturalHeight;
  const clip = (b) => {
    const x = Math.max(0, b.x), y = Math.max(0, b.y);
    const w = Math.min(W, b.x + b.w) - x, h = Math.min(H, b.y + b.h) - y;
    return w > 4 && h > 4 ? { x, y, w, h } : null;
  };
  const seats = [];
  for (const [k, b] of boxes.entries()) {
    const nb = clip(b.name);
    let r = { text: '', raw: '', conf: 0 };
    const tb = nb && (SCAN_OPT.trim ? trimToPill(img, nb) : nb);
    if (tb) r = await readLine(prepCrop(img, tb.x, tb.y, tb.w, tb.h, Math.min(6, Math.max(1, 150 / tb.h)), { focus: SCAN_OPT.focus }));
    let empty = false;
    if (profile.empty === 'label') empty = /空|席/.test(r.text) && r.text.length <= 3;
    else {
      // 丸の中に席の番号があれば空席
      const cb = b.circle && clip(b.circle);
      if (cb) {
        const d = await readDigits(prepCrop(img, cb.x, cb.y, cb.w, cb.h, Math.min(6, Math.max(1, 120 / cb.h))), '7');
        if (d.text === String(b.no)) empty = true;
      }
    }
    // 空席でも名前でもない（文字が読めない）席は unread
    const unread = !empty && !r.text;
    seats.push({ no: b.no, text: empty ? '' : r.text, raw: r.raw, conf: r.conf, empty, unread });
    onSeat?.(k + 1, boxes.length);
  }
  return { profile, felt, seats };
}

// ---------- 照合（名前・アプリ上の名前） ----------
// ひらがな・カタカナの違いは「似ている名前」でだけ無視する
const kanaFold = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
function editDistance(a, b) {
  const A = [...a], B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[B.length];
}

/**
 * 読んだ名前に当てはまる人 → { exact: [候補], similar: [候補] }
 * 候補：{ who: { kind: 'me' } | { kind: 'player', id }, why: 'name' | 'app', by（一致した名前） }
 * exact：名前かアプリ上の名前が照合の形（normName）で一致。similar：一致がないときだけ、1文字違い（3文字以上）・ひらがなカタカナ違い
 */
export function matchName(text) {
  const key = normName(text);
  const out = { exact: [], similar: [] };
  if (!key) return out;
  const people = [
    // 自分の名前は、初期値の「自分」のままなら照合しない
    { who: { kind: 'me' }, names: [['name', ...(state.me.name && state.me.name !== '自分' ? [state.me.name] : [])], ['app', ...(state.me.appNames || [])]] },
    ...state.players.map((p) => ({ who: { kind: 'player', id: p.id }, names: [['name', p.name], ['app', ...(p.appNames || [])]] })),
  ];
  const near = (a, b) => {
    if (kanaFold(a) === kanaFold(b)) return true;
    const n = Math.min([...a].length, [...b].length);
    return n >= 3 && editDistance(kanaFold(a), kanaFold(b)) <= 1;
  };
  for (const { who, names } of people) {
    let ex = null, si = null;
    for (const [why, ...list] of names) {
      for (const nm of list) {
        const k = normName(nm);
        if (!k) continue;
        if (k === key) { ex = ex || { who, why, by: nm }; }
        else if (!si && near(k, key)) si = { who, why, by: nm };
      }
    }
    if (ex) out.exact.push(ex);
    else if (si) out.similar.push(si);
  }
  if (out.exact.length) out.similar = [];
  return out;
}
