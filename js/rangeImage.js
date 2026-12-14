// レンジ表を画像（PNG）にする：場面・ポジション、各アクションの%（凡例を兼ねる）、13×13の表
import { ACTS, ACT_BITS, CELLS, handName, actionPercents } from './range.js';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** cells: 169文字、title: 'RFI'、pos: 'CO' → PNG の Blob */
export function rangeImageBlob({ cells, title, pos }) {
  // レイアウトは横1080の座標で描き、OUT_W に縮小して出力（スマホで見るのに十分で、約160KBと軽い）
  const OUT_W = 720;
  const W = 1080, PAD = 44, GAP = 4;
  const S = OUT_W / W;
  const colors = [css('--act-r'), css('--act-c'), css('--act-f')];
  const cw = (W - PAD * 2 - GAP * 12) / 13;
  const gridTop = 210;
  const H = gridTop + cw * 13 + GAP * 12 + 70;
  const c = document.createElement('canvas');
  c.width = OUT_W; c.height = Math.round(H * S);
  const g = c.getContext('2d');
  g.scale(S, S);
  const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif`;

  g.fillStyle = '#101317';
  g.fillRect(0, 0, W, H);

  // 見出し：場面 ＋ ポジション
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#e9edf2';
  g.font = font(800, 64);
  g.fillText(title, PAD, 96);
  const tw = g.measureText(title).width;
  g.fillStyle = '#4fb3a9';
  g.fillText(pos, PAD + tw + 26, 96);

  // 凡例：■ raise 27.9%  ■ call 3.2%  ■ fold 0.0%
  const pc = actionPercents(cells);
  let x = PAD;
  ACTS.forEach((a, k) => {
    g.fillStyle = colors[k];
    g.beginPath(); g.roundRect(x, 132, 34, 34, 7); g.fill();
    x += 48;
    g.fillStyle = '#c9d1db'; g.font = font(600, 34);
    g.fillText(a, x, 161); x += g.measureText(a).width + 12;
    g.fillStyle = '#ffffff'; g.font = font(800, 36);
    const t = `${pc[k].toFixed(1)}%`;
    g.fillText(t, x, 161); x += g.measureText(t).width + 44;
  });

  // 表
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < CELLS; i++) {
    const cx = PAD + (i % 13) * (cw + GAP), cy = gridTop + Math.floor(i / 13) * (cw + GAP);
    const v = Number(cells[i]);
    const acts = ACT_BITS.map((b, k) => (v & b ? k : -1)).filter((k) => k >= 0);
    g.save();
    g.beginPath(); g.roundRect(cx, cy, cw, cw, 6); g.clip();
    if (!acts.length) { g.fillStyle = '#222832'; g.fillRect(cx, cy, cw, cw); }
    acts.forEach((k, j) => { g.fillStyle = colors[k]; g.fillRect(cx + (j * cw) / acts.length, cy, cw / acts.length + 0.5, cw); });
    g.restore();
    g.font = font(700, Math.round(cw * 0.33));
    // 影は付けない（画像が重くなるため）
    g.fillStyle = acts.length ? '#ffffff' : '#6f7886';
    g.fillText(handName(i), cx + cw / 2, cy + cw / 2 + 1);
  }

  // フッター
  g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#5c6573'; g.font = font(600, 24);
  g.fillText('NGD P-Memo', W - PAD, H - 26);

  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
