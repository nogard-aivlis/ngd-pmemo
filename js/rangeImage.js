// レンジ表を画像（PNG）にする：見出し、凡例（色・名前・%）、13×13の表
import { CELLS, handName } from './range.js';

/**
 * title: 'RFI'、pos: 'CO' / '統合'、sub: 見出しの後ろに小さく（統合の 'raise' など）
 * legend: [{ color, label, value }]（value は '27.9%' など。なくてもよい）
 * fills: 169個の [色...]（空ならそのマスは未設定）、dark: 文字を黒にする色の Set
 * view: 'flat' 平面 / 'step' 段差 / 'tilt' 斜め（統合の表示）。heights: 169個の高さ（0=塗りなし）、levels: 一番高い段
 */
export function rangeImageBlob({ title, pos, sub = '', legend, fills, dark = new Set(), view = 'flat', heights = null, levels = 0 }) {
  // レイアウトは横1080の座標で描き、OUT_W に縮小して出力（スマホで見るのに十分で、約160KBと軽い）
  const OUT_W = 720;
  const W = 1080, PAD = 44, GAP = 4;
  const S = OUT_W / W;
  const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif`;

  // 凡例の行分け（幅に収まらなければ折り返す）
  const measure = document.createElement('canvas').getContext('2d');
  const itemW = (it) => {
    measure.font = font(600, 34); let w = 48 + measure.measureText(it.label).width;
    if (it.value) { measure.font = font(800, 36); w += 12 + measure.measureText(it.value).width; }
    return w + 44;
  };
  const rows = [[]];
  let rowW = 0;
  for (const it of legend) {
    const w = itemW(it);
    if (rowW + w > W - PAD * 2 + 44 && rows[rows.length - 1].length) { rows.push([]); rowW = 0; }
    rows[rows.length - 1].push(it); rowW += w;
  }

  const stepped = (view === 'step' || view === 'tilt') && heights;
  const gap = stepped ? GAP * 1.5 : GAP;
  const cw = (W - PAD * 2 - gap * 12) / 13;
  const gridTop = 158 + rows.length * 52;
  // 表の部分（段差のときは、上に一番高い段の分の余白）
  const STEP = cw * 0.08; // 1段の高さ（画面の 2.2px と同じ比率）
  const GW = W - PAD * 2;
  const top0 = stepped ? levels * STEP + 8 : 0;
  const GH = top0 + cw * 13 + gap * 12;
  // 斜め：画面と同じ perspective(900px) rotateX(28deg)（下の辺を軸に傾ける）。距離は表の幅に合わせて換算
  const TH = (28 * Math.PI) / 180, DIST = GW * (900 / 390);
  const tiltScale = (y) => DIST / (DIST - y * Math.sin(TH)); // y：下の辺からの位置（上がマイナス）
  const tiltY = (y) => y * Math.cos(TH) * tiltScale(y);
  const shownH = view === 'tilt' && stepped ? -tiltY(-GH) : GH;
  const H = gridTop + shownH + 70;
  const c = document.createElement('canvas');
  c.width = OUT_W; c.height = Math.round(H * S);
  const g = c.getContext('2d');
  g.scale(S, S);

  g.fillStyle = '#101317';
  g.fillRect(0, 0, W, H);

  // 見出し：場面 ＋ ポジション（＋ 小さく補足）
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#e9edf2';
  g.font = font(800, 64);
  g.fillText(title, PAD, 96);
  let x = PAD + g.measureText(title).width + 26;
  g.fillStyle = '#4fb3a9';
  g.fillText(pos, x, 96);
  x += g.measureText(pos).width + 22;
  if (sub) { g.fillStyle = '#c9d1db'; g.font = font(700, 40); g.fillText(sub, x, 94); }

  // 凡例：■ 名前 値
  rows.forEach((row, r) => {
    let lx = PAD;
    const y = 132 + r * 52;
    for (const it of row) {
      g.fillStyle = it.color;
      g.beginPath(); g.roundRect(lx, y, 34, 34, 7); g.fill();
      lx += 48;
      g.fillStyle = '#c9d1db'; g.font = font(600, 34);
      g.fillText(it.label, lx, y + 29); lx += g.measureText(it.label).width + 12;
      if (it.value) { g.fillStyle = '#ffffff'; g.font = font(800, 36); g.fillText(it.value, lx, y + 29); lx += g.measureText(it.value).width; }
      lx += 32;
    }
  });

  // 表（別のキャンバスに描いてから、そのまま／傾けて貼る）
  const gc = document.createElement('canvas');
  gc.width = Math.round(GW * S); gc.height = Math.round(GH * S);
  const t = gc.getContext('2d');
  t.scale(S, S);
  t.textAlign = 'center'; t.textBaseline = 'middle';
  const shade = (hex) => { // 側面の色（元の色を 45% に暗く）
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * 0.45)).join(',')})`;
  };
  for (let i = 0; i < CELLS; i++) {
    const cols = fills[i] || [];
    const lift = stepped ? (heights[i] || 0) * STEP : 0;
    const cx = (i % 13) * (cw + gap), cy0 = top0 + Math.floor(i / 13) * (cw + gap);
    const cy = cy0 - lift;
    if (lift) { // 下に見える厚み（元の位置に暗い色）
      t.fillStyle = 'rgba(0,0,0,.6)';
      t.beginPath(); t.roundRect(cx, cy0 + 2, cw, cw, 6); t.fill();
      t.fillStyle = cols.length ? shade(cols[0]) : '#111';
      t.beginPath(); t.roundRect(cx, cy0, cw, cw, 6); t.fill();
    }
    t.save();
    t.beginPath(); t.roundRect(cx, cy, cw, cw, 6); t.clip();
    if (!cols.length) { t.fillStyle = '#222832'; t.fillRect(cx, cy, cw, cw); }
    cols.forEach((col, j) => { t.fillStyle = col; t.fillRect(cx + (j * cw) / cols.length, cy, cw / cols.length + 0.5, cw); });
    t.restore();
    t.font = font(700, Math.round(cw * 0.33));
    // 影は付けない（画像が重くなるため）
    t.fillStyle = !cols.length ? '#6f7886' : cols.length === 1 && dark.has(cols[0]) ? '#101317' : '#ffffff';
    t.fillText(handName(i), cx + cw / 2, cy + cw / 2 + 1);
  }
  if (view === 'tilt' && stepped) {
    // 横1行ずつ、傾けたときの位置と幅で貼る（rotateX なので横の線は横のまま）
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingQuality = 'high';
    const base = (gridTop + shownH) * S, mid = (PAD + GW / 2) * S;
    for (let r = 0; r < gc.height; r++) {
      const y0 = (r - gc.height) / S, y1 = (r + 1 - gc.height) / S;
      const sc = tiltScale(y0);
      const dy0 = base + tiltY(y0) * S, dy1 = base + tiltY(y1) * S;
      g.drawImage(gc, 0, r, gc.width, 1, mid - (gc.width * sc) / 2, dy0, gc.width * sc, Math.max(1, dy1 - dy0 + 0.5));
    }
    g.restore();
  } else {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(gc, Math.round(PAD * S), Math.round(gridTop * S));
    g.restore();
  }

  // フッター
  g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#5c6573'; g.font = font(600, 24);
  g.fillText('NGD P-Memo', W - PAD, H - 26);

  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
