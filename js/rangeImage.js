// レンジ表を画像（PNG）にする：見出し、凡例（色・名前・%）、13×13の表
import { CELLS, handName } from './range.js';

/**
 * title: 'RFI'、pos: 'CO' / '統合'、sub: 見出しの後ろに小さく（統合の 'raise' など）
 * legend: [{ color, label, value }]（value は '27.9%' など。なくてもよい）
 * fills: 169個の [色...]（空ならそのマスは未設定）、dark: 文字を黒にする色の Set
 */
export function rangeImageBlob({ title, pos, sub = '', legend, fills, dark = new Set() }) {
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

  const cw = (W - PAD * 2 - GAP * 12) / 13;
  const gridTop = 158 + rows.length * 52;
  const H = gridTop + cw * 13 + GAP * 12 + 70;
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

  // 表
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < CELLS; i++) {
    const cx = PAD + (i % 13) * (cw + GAP), cy = gridTop + Math.floor(i / 13) * (cw + GAP);
    const cols = fills[i] || [];
    g.save();
    g.beginPath(); g.roundRect(cx, cy, cw, cw, 6); g.clip();
    if (!cols.length) { g.fillStyle = '#222832'; g.fillRect(cx, cy, cw, cw); }
    cols.forEach((col, j) => { g.fillStyle = col; g.fillRect(cx + (j * cw) / cols.length, cy, cw / cols.length + 0.5, cw); });
    g.restore();
    g.font = font(700, Math.round(cw * 0.33));
    // 影は付けない（画像が重くなるため）
    g.fillStyle = !cols.length ? '#6f7886' : cols.length === 1 && dark.has(cols[0]) ? '#101317' : '#ffffff';
    g.fillText(handName(i), cx + cw / 2, cy + cw / 2 + 1);
  }

  // フッター
  g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#5c6573'; g.font = font(600, 24);
  g.fillText('NGD P-Memo', W - PAD, H - 26);

  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
