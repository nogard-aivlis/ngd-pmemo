// 計測卓の席のメニュー（プレイヤーの情報）を画像（PNG）にする（v57〜。ユーザー指定）
// 名前・日時と店舗・レート・所属とタグ・特徴・分割の例・数字。メニューのボタン類は入れない
import { sortCards, isUnknown } from './cards.js';

const SUITS = ['s', 'h', 'd', 'c'];

/**
 * name：プレイヤー名、when：'12/20 23:07'、where：'Club Ace 100-200'（店舗がなければレートだけ）
 * chips：[{ text, aff }]（aff＝所属。ほかはタグ）、traits：['…']
 * splits：track.js の splitDetail の戻り値、stats：[{ v:'28', frac:'18/64', label:'VPIP' }, …]
 */
export function seatImageBlob({ name, when, where, chips = [], traits = [], splits = [], stats = [] }) {
  // レンジ表の画像と同じく、横1080の座標で描いて 720 に縮小
  const OUT_W = 720;
  const W = 1080, PAD = 44;
  const S = OUT_W / W;
  const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif`;

  // 1回目は高さを測るだけ（draw=false）、2回目で描く
  const paint = (g, draw) => {
    const rr = (x, y, w, h, r, fill, stroke) => {
      if (!draw) return;
      g.beginPath(); g.roundRect(x, y, w, h, r);
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); }
    };
    const text = (s, x, y, f, color, align = 'left') => {
      g.font = f;
      if (draw) { g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); }
      return g.measureText(s).width;
    };
    // 長い文字は幅で折り返す（1文字ずつ）
    const wrap = (s, f, maxW) => {
      g.font = f;
      const lines = [];
      let cur = '';
      for (const ch of s) {
        if (cur && g.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch;
      }
      if (cur) lines.push(cur);
      return lines;
    };
    g.textBaseline = 'alphabetic';
    if (draw) { g.fillStyle = '#101317'; g.fillRect(0, 0, W, 100000); }

    // 見出し：名前（左）と日時・店舗・レート（右）
    let y = PAD;
    g.font = font(500, 30);
    const rightW = Math.max(g.measureText(when).width, where ? g.measureText(where).width : 0);
    const nameLines = wrap(name, font(800, 60), W - PAD * 2 - rightW - 30);
    nameLines.forEach((ln, k) => text(ln, PAD, y + 58 + k * 70, font(800, 60), '#e9edf2'));
    text(when, W - PAD, y + 30, font(500, 30), '#8b95a4', 'right');
    if (where) text(where, W - PAD, y + 70, font(500, 30), '#8b95a4', 'right');
    y += Math.max(nameLines.length * 70, where ? 84 : 44) + 22;

    // 所属・タグのチップ（入り切らなければ次の行）
    if (chips.length) {
      const CH = 50;
      let x = PAD;
      for (const c of chips) {
        g.font = font(500, 28);
        const w = g.measureText(c.text).width + 40;
        if (x > PAD && x + w > W - PAD) { x = PAD; y += CH + 12; }
        if (c.aff) rr(x, y, w, CH, CH / 2, null, '#4fb3a9');
        else rr(x, y, w, CH, CH / 2, '#222832');
        text(c.text, x + 20, y + 35, font(500, 28), c.aff ? '#4fb3a9' : '#c3cad5');
        x += w + 12;
      }
      y += CH + 26;
    }

    // 特徴（箇条書き。長い行は折り返す）
    if (traits.length) {
      for (const t of traits) {
        const lines = wrap(t, font(500, 34), W - PAD * 2 - 30);
        if (draw) { g.fillStyle = '#8b95a4'; g.beginPath(); g.arc(PAD + 7, y + 22, 5, 0, Math.PI * 2); g.fill(); }
        lines.forEach((ln, k) => text(ln, PAD + 30, y + 34 + k * 48, font(500, 34), '#e9edf2'));
        y += lines.length * 48;
      }
      y += 24;
    }

    // 分割の例：枠ごとに見出しの帯と、サイズ・ハンドの行
    for (const sp of splits) {
      const bx = PAD, bw = W - PAD * 2, HEAD = 60;
      const top = y;
      // 行の高さ（ハンドが入り切らなければ折り返す）を先に決める
      const HAND_H = 46, HAND_GAP = 10, SIZE_W = 120;
      const handW = (cards) => (cards.length === 1 ? 2 : cards.length) * 34 + 4;
      const rows = sp.groups.map((gr) => {
        const lines = [[]];
        let x = 0;
        const maxW = bw - SIZE_W - 40;
        for (const h of gr.hands) {
          const w = handW(h);
          if (x > 0 && x + w > maxW) { lines.push([]); x = 0; }
          lines[lines.length - 1].push(h); x += w + HAND_GAP;
        }
        return { gr, lines, h: Math.max(1, lines.length) * (HAND_H + 10) + 14 };
      });
      const total = HEAD + rows.reduce((a, r) => a + r.h, 0);
      if (draw) {
        g.save(); g.beginPath(); g.roundRect(bx, top, bw, total, 16); g.clip();
        g.fillStyle = '#2a313c'; g.fillRect(bx, top, bw, HEAD);
        g.restore();
      }
      rr(bx, top, bw, total, 16, null, '#5a6678');
      // 見出し：丸の印と「RFI」「3bet IP」
      const red = sp.mark === 'R';
      if (draw) {
        g.beginPath(); g.arc(bx + 38, top + HEAD / 2, 18, 0, Math.PI * 2);
        g.fillStyle = red ? '#ff1f3d' : '#3949ab'; g.fill();
        if (!red) { g.strokeStyle = '#9fa8da'; g.lineWidth = 2; g.stroke(); }
      }
      text(sp.mark, bx + 38, top + HEAD / 2 + 9, font(800, 24), '#ffffff', 'center');
      text(sp.label, bx + 70, top + HEAD / 2 + 12, font(700, 32), '#e9edf2');
      let ry = top + HEAD;
      for (const r of rows) {
        if (draw) { g.fillStyle = '#2b323d'; g.fillRect(bx + 2, ry, bw - 4, 2); }
        if (r.gr.mark) text(r.gr.mark, bx + 34, ry + 44, font(500, 26), '#8b95a4', 'center');
        text(r.gr.size, bx + SIZE_W - 6, ry + 46, font(800, 36), '#e9edf2', 'right');
        if (!r.gr.hands.length) text('ハンドなし', bx + SIZE_W + 16, ry + 44, font(500, 26), '#8b95a4');
        r.lines.forEach((ln, k) => {
          let hx = bx + SIZE_W + 16;
          const hy = ry + 12 + k * (HAND_H + 10);
          for (const h of ln) { comboHand(g, draw, h, hx, hy, HAND_H, font); hx += handW(h) + HAND_GAP; }
        });
        ry += r.h;
      }
      y = top + total + 18;
    }
    if (splits.length) y += 8;

    // 数字の箱（VPIP / PFR / 3bet / Ft3 / ハンド）
    if (stats.length) {
      const GAP = 14, n = stats.length;
      const bw = (W - PAD * 2 - GAP * (n - 1)) / n, BH = 150;
      stats.forEach((st, k) => {
        const x = PAD + k * (bw + GAP);
        rr(x, y, bw, BH, 16, '#222832');
        text(st.v, x + bw / 2, y + 58, font(800, 46), '#e9edf2', 'center');
        text(st.frac || '', x + bw / 2, y + 98, font(500, 26), '#8b95a4', 'center');
        text(st.label, x + bw / 2, y + 134, font(500, 26), '#8b95a4', 'center');
      });
      y += BH + 20;
    }
    // 右下にアプリ名
    text('NGD P-Memo', W - PAD, y + 34, font(600, 24), '#5c6573', 'right');
    return y + 60;
  };

  const measure = document.createElement('canvas').getContext('2d');
  const H = paint(measure, false);
  const c = document.createElement('canvas');
  c.width = OUT_W; c.height = Math.round(H * S);
  const g = c.getContext('2d');
  g.scale(S, S);
  paint(g, true);
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}

/** 簡易表示と同じ短いハンド（cards.js の comboHandHTML と同じ色分け：ペア青・スーテッド赤・オフ黒と赤、1枚は「7x」） */
function comboHand(g, draw, cards, x, y, h, font) {
  const cs = sortCards(cards);
  let chars, colors;
  if (cs.length === 1) { chars = [cs[0][0], 'x']; colors = ['k', 'r']; } else {
    chars = cs.map((c) => c[0]);
    if (cs.length === 2 && cs[0][0] === cs[1][0] && !isUnknown(cs[0])) colors = ['b', 'b'];
    else if (cs.length === 2 && cs[0][1] === cs[1][1] && SUITS.includes(cs[0][1])) colors = ['r', 'r'];
    else colors = ['k', 'r'];
  }
  const CW = 34;
  const fill = { b: '#2e6fdc', r: '#e23d45', k: '#15181d' };
  chars.forEach((ch, i) => {
    const cx = x + i * CW, col = colors[i] || 'k';
    if (draw) {
      const first = i === 0, last = i === chars.length - 1;
      const rad = [first ? 6 : 0, last ? 6 : 0, last ? 6 : 0, first ? 6 : 0];
      g.beginPath(); g.roundRect(cx, y, CW, h, rad);
      g.fillStyle = fill[col]; g.fill();
      if (col === 'k') { g.strokeStyle = '#5d6674'; g.lineWidth = 2; g.stroke(); }
      g.font = font(700, 28); g.fillStyle = '#ffffff'; g.textAlign = 'center';
      g.fillText(ch, cx + CW / 2, y + h / 2 + 10);
    }
  });
}
