// 画像の文字認識（Tesseract.js。vendor/ に同梱）
// - 初めて使うときに読み込む（合計 約9MB。Service Worker が別のキャッシュに保存するので、2回目からは通信なし）
// - 名札など「1行の文字」を読む用（ページの分け方 PSM 7 = 1行）
// - 読み方：日本語＋英語（日本語だけだとローマ字が崩れるため）

const BASE = new URL('../vendor/', import.meta.url).href;
const LIB = `${BASE}tesseract-5.1.1/`;
const LANG = `${BASE}tessdata-4.0.0_best_int`;

let workerP = null; // 準備中・準備済みの読み取り係（1つだけ作って使い回す）
let progressFn = null; // 準備の進み具合を知らせる先

// 準備の進み具合（0〜1）。読み込み・学習データ・初期化の3段階をまとめる
function onLog(m) {
  if (!progressFn || typeof m.progress !== 'number') return;
  const s = m.status || '';
  const [a, b] = s.includes('core') ? [0, 0.4] : s.includes('traineddata') ? [0.4, 0.95] : s.includes('initializ') ? [0.95, 1] : [null];
  if (a == null) return;
  progressFn(a + (b - a) * m.progress);
}

// 読み取り係を用意する（onProgress(0〜1) で準備の進み具合を受け取れる）
export function ocrWorker(onProgress) {
  progressFn = onProgress || null;
  if (!workerP) {
    workerP = (async () => {
      const { default: Tesseract } = await import(`${LIB}tesseract.esm.min.js`);
      const w = await Tesseract.createWorker(['jpn', 'eng'], 1, {
        workerPath: `${LIB}worker.min.js`,
        corePath: LIB, // 端末に合わせて simd-lstm か lstm の .wasm.js を選んで読む
        langPath: LANG,
        workerBlobURL: false, // 同じサイトのファイルとして動かす（Service Worker のキャッシュを使うため）
        cacheMethod: 'none', // 学習データは Service Worker が保存するので、二重に保存しない
        gzip: true,
        logger: onLog,
      });
      await w.setParameters({ tessedit_pageseg_mode: '7' });
      return w;
    })().catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

// 読み取り係を片付ける（メモリを空ける）
export async function ocrEnd() {
  const p = workerP;
  workerP = null;
  if (p) { try { await (await p).terminate(); } catch { /* 片付けの失敗は無視 */ } }
}

// 画像の一部を切り出し、拡大して白黒にした canvas を返す（名札用）
// src：img か canvas、(x, y, w, h)：切り出す範囲、scale：拡大率
// 白黒の境目は大津の方法で決め、文字（面積の少ない方の色）を黒・背景を白にそろえる
// 切り出した範囲の縁にくっついている黒（札の角・隣のアイコンなど）は消し、まわりに白い余白を付ける（読み間違いを減らすため）
export function prepCrop(src, x, y, w, h, scale = 3, { focus = false } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  const n = c.width * c.height;
  const lum = new Uint8Array(n);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < n; i++) {
    const v = (0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2]) | 0;
    lum[i] = v;
    hist[v]++;
  }
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = -1, th = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += i * hist[i];
    const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
    if (v > best) { best = v; th = i; }
  }
  let bright = 0;
  for (let i = 0; i < n; i++) if (lum[i] > th) bright++;
  const textBright = bright < n / 2;
  const W = c.width, H = c.height;
  const ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = (textBright ? lum[i] > th : lum[i] <= th) ? 1 : 0;
  // 縁から黒をたどって消す
  const stack = [];
  const push = (i) => { if (ink[i]) { ink[i] = 0; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (i >= W) push(i - W);
    if (i < n - W) push(i + W);
  }
  // focus（名札用）：上下の端だけにある小さな点（隣のアイコンのはみ出しなど）を消し、
  // 真ん中に一番近い文字のかたまりだけを残す（文字の間のすき間が高さの 0.6 倍より広いところで区切る）
  if (focus) {
    const seen = new Uint8Array(n);
    for (let i0 = 0; i0 < n; i0++) {
      if (!ink[i0] || seen[i0]) continue;
      const comp = [i0];
      seen[i0] = 1;
      let y0 = H, y1 = 0;
      for (let k = 0; k < comp.length; k++) {
        const i = comp[k], x = i % W, y = (i / W) | 0;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
          if (j >= 0 && j < n && ink[j] && !seen[j]) { seen[j] = 1; comp.push(j); }
        }
      }
      if (y1 < H * 0.2 || y0 > H * 0.8) for (const i of comp) ink[i] = 0;
    }
    const col = new Uint8Array(W);
    for (let i = 0; i < n; i++) if (ink[i]) col[i % W] = 1;
    const runs = [];
    for (let x = 0; x < W; x++) {
      if (!col[x]) continue;
      if (runs.length && runs[runs.length - 1][1] === x - 1) runs[runs.length - 1][1] = x;
      else runs.push([x, x]);
    }
    if (runs.length) {
      const cx = W / 2;
      const dist = (rn) => (cx < rn[0] ? rn[0] - cx : cx > rn[1] ? cx - rn[1] : 0);
      let k0 = 0;
      runs.forEach((rn, k) => { if (dist(rn) < dist(runs[k0])) k0 = k; });
      const gap = H * 0.6;
      let a = k0, b = k0;
      while (a > 0 && runs[a][0] - runs[a - 1][1] <= gap) a--;
      while (b < runs.length - 1 && runs[b + 1][0] - runs[b][1] <= gap) b++;
      const x0 = runs[a][0], x1 = runs[b][1];
      for (let i = 0; i < n; i++) { const x = i % W; if (x < x0 || x > x1) ink[i] = 0; }
    }
  }
  for (let i = 0; i < n; i++) {
    const v = ink[i] ? 0 : 255;
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v;
    p[i * 4 + 3] = 255;
  }
  const pad = Math.round(H * 0.3);
  const out = document.createElement('canvas');
  out.width = W + pad * 2;
  out.height = H + pad * 2;
  const og = out.getContext('2d');
  og.fillStyle = '#fff';
  og.fillRect(0, 0, out.width, out.height);
  g.putImageData(d, 0, 0);
  og.drawImage(c, pad, pad);
  return out;
}

// 1行を読む → { text（前後の記号・空白を除いたもの）, raw（読んだまま）, conf（自信 0〜100） }
export async function readLine(canvas) {
  const w = await ocrWorker(progressFn);
  const { data } = await w.recognize(canvas);
  const raw = (data.text || '').trim();
  return { text: cleanText(raw), raw, conf: Math.round(data.confidence || 0) };
}

// 名札の枠が記号として読まれたものを取り除く（前後の括弧・記号と、文字の間の空白）
export function cleanText(s) {
  return String(s || '')
    .replace(/\s+/g, '')
    .replace(/^[()[\]{}「」『』【】〔〕<>|!！:：;；,.、。・'"`’”_\-ー~〜]+/, '')
    .replace(/[()[\]{}「」『』【】〔〕<>|!！:：;；,.、。・'"`’”_\-~〜]+$/, '');
}

/** 数字だけを読む（空席の丸の中の番号用）→ { text, conf } */
export async function readDigits(canvas, psm = '8') {
  const w = await ocrWorker(progressFn);
  await w.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: psm });
  try {
    const { data } = await w.recognize(canvas);
    return { text: (data.text || '').replace(/\D/g, ''), conf: Math.round(data.confidence || 0) };
  } finally {
    await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '7' });
  }
}
