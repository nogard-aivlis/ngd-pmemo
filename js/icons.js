// インラインSVGアイコン
const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;

export const icon = {
  // レンジ表：格子状に区切った□
  range: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>'),
  // 共有（3つの点をつないだ形）
  share: svg('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.9l7.6-4.2M8.2 13.1l7.6 4.2"/>'),
  // 画像で保存（下向きの矢印とトレイ）
  download: svg('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>'),
  star: svg('<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.2 9.6l6.1-.8z"/>'),
  pen: svg('<path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  trash: svg('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  // インフォメーション（○の中に i）
  table: svg('<ellipse cx="12" cy="12" rx="6" ry="4.2"/><circle cx="12" cy="4.2" r="1.3"/><circle cx="12" cy="19.8" r="1.3"/><circle cx="3.6" cy="12" r="1.3"/><circle cx="20.4" cy="12" r="1.3"/><circle cx="5.6" cy="6.2" r="1.3"/><circle cx="18.4" cy="6.2" r="1.3"/><circle cx="5.6" cy="17.8" r="1.3"/><circle cx="18.4" cy="17.8" r="1.3"/>'),
  camera: svg('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.5-2.2h5.4L16.2 7h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.4"/>'),
  // 卓の数字の一覧（行の並んだ表）
  stats: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v15"/>'),
  // コピー（重なった2枚の紙）
  image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="M4 17.5l5-5 4 4 2.5-2.5 4.5 4.5"/>'),
  copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/>'),
  sliders: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.4"'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="2.6" width="16" height="16"'),
  chevron: svg('<path d="M9 6l6 6-6 6"/>', 'width="18" height="18"'),
  // メモ（一覧）へ：リングの付いたノート（v1.66.3〜。計測卓の上の帯）
  notes: svg('<rect x="5.5" y="3.5" width="14" height="17" rx="2"/><path d="M3.5 7.5h4M3.5 12h4M3.5 16.5h4M10.5 8.5h5.5M10.5 12h5.5M10.5 15.5h3.5"/>'),
  memo: svg('<path d="M5 4h14v16H5z"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4"/>', 'width="15" height="15"'),
};

// 計測卓のディーラーの席（飾り）：丸に沿って DEALER、中央に ♠（卓とインフォメーションで使う）
let dealerId = 0;
export const dealerSVG = () => {
  const id = `tk-dl${dealerId++}`;
  return `<svg class="tk-dealer" viewBox="0 0 62 62" aria-hidden="true">
    <circle class="dl-o" cx="31" cy="31" r="29" fill="#2b2320" stroke="#7a5c40" stroke-width="2.5"/>
    <circle class="dl-i" cx="31" cy="31" r="22.5" fill="none" stroke="#5a4636" stroke-width="1" stroke-dasharray="2 2"/>
    <path id="${id}" d="M 13 33 A 18 18 0 0 1 49 33" fill="none"/>
    <text class="dl-t" font-size="9" font-weight="800" fill="#d9b48c" letter-spacing="1.4"><textPath href="#${id}" startOffset="50%" text-anchor="middle">DEALER</textPath></text>
    <text class="dl-t" x="31" y="33" font-size="22" text-anchor="middle" dominant-baseline="central" fill="#d9b48c">&#9824;</text>
  </svg>`;
};
