// レンジ表の画面（プレイヤーごと・場面ごと）
// ペンを選んでマスをタップ／なぞって塗る。変更はすぐ保存（ひとつ戻すで取り消せる）
import { findPlayer, state, commit } from '../store.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet, confirmDialog, toast } from '../ui.js';
import { rangeImageBlob } from '../rangeImage.js';
import { rangeMarks, markLegend, symbolSVG } from '../rangeData.js';
import { ACTS, SCENES, sceneOf, rangeKey, handName, getCells, saveCells, actionPercents, ACT_BITS, CELLS, combos, topCells, ALL_POS, posColors, combinedCells, LIGHT_POS_COLORS, inheritedCells, mergeCell, hasCascade } from '../range.js';
import { infoButtonHTML } from './info.js';
import { statRates, statText } from '../track.js';

const ACT_CLASS = ['a-r', 'a-c', 'a-f']; // レイズ系・コール系・フォールド
const ACT_COLOR = ['var(--act-r)', 'var(--act-c)', 'var(--act-f)'];
const ACT_DIM = ['var(--act-r-dim)', 'var(--act-c-dim)', 'var(--act-f-dim)']; // 前のポジションから来たアクション（暗くする）
const HISTORY_MAX = 50;
// 統合の表示：平面・段差（早いポジションほど高い）・斜め（段差を斜めから見下ろす）。選んだ表示は設定に保存
const VIEWS = [{ id: 'flat', label: '平面' }, { id: 'step', label: '段差' }, { id: 'tilt', label: '斜め' }];
const VIEW_SCENES = new Set(['rfi', 'vsrfi']); // 切り替えがあるのはこの場面の統合だけ（ほかは常に平面）
const savedView = () => (VIEWS.some((x) => x.id === state.settings.rangeView) ? state.settings.rangeView : 'flat');

/** マスの背景：アクションが複数なら左から順に縦に塗り分け。dim のビットは暗い色（前のポジションから来た分） */
export function cellBackground(v, dim = 0) {
  const acts = ACT_BITS.map((b, k) => (v & b ? k : -1)).filter((k) => k >= 0);
  if (!acts.length) return '';
  const col = (k) => (dim & ACT_BITS[k] ? ACT_DIM[k] : ACT_COLOR[k]);
  if (acts.length === 1) return col(acts[0]);
  const w = 100 / acts.length;
  return `linear-gradient(90deg, ${acts.map((k, j) => `${col(k)} ${j * w}% ${(j + 1) * w}%`).join(', ')})`;
}

export function openRange({ playerId, scene = 'rfi', pos = null, onClose = null, player = null, htmlOnly = false }) {
  // htmlOnly：画面を開かずに、最初に描く HTML だけを返す（インフォメーションの見本用。v1.65.3〜。player に見本のプレイヤーを渡す）
  const p = player || findPlayer(playerId);
  if (!p || !sceneOf(scene)) return;
  let sc = sceneOf(scene);
  let ps = pos === ALL_POS || sc.pos.some((x) => x.id === pos) ? pos : sc.pos[0].id;
  let pen = 0; // 0..2 = アクション、3 = 消す
  const isAll = () => ps === ALL_POS; // 統合タブ（全ポジションを重ねて見るだけ）
  const hasView = () => isAll() && VIEW_SCENES.has(sc.id); // 表示の切り替えがある
  const curView = () => (hasView() ? savedView() : 'flat');
  const tabs = () => [{ id: ALL_POS, label: '統合' }, ...sc.pos];
  const posLabel = () => tabs().find((x) => x.id === ps).label;
  const loadCells = () => (isAll() ? Array(CELLS).fill('0') : getCells(p, rangeKey(sc.id, ps)).split(''));
  let cells = loadCells();
  // 前のポジションから来るアクション（RFI・cc の2つ目以降のポジション。表示だけで保存しない）
  const loadInh = () => (isAll() ? inheritedCells(p, '', '') : inheritedCells(p, sc.id, ps));
  let inh = loadInh();
  const hasInh = () => inh.bits.some((v) => v);
  const effAt = (i) => mergeCell(Number(cells[i]), inh.bits[i]); // 実際の値（自分の塗り＋前から来た分）
  const dimAt = (i) => effAt(i) & ~Number(cells[i]); // そのうち前から来た分
  const effCells = () => cells.map((_, i) => effAt(i));
  let history = [];
  // 統合：raise / call の切り替え（0 / 1）と、マスごとの色（一番早いポジション）
  let cMode = 0;
  const combo = () => combinedCells(p, sc, ACT_BITS[cMode]);
  // 記録データの重ね表示（統合では全ポジションの記録をまとめる）
  let marks = [], legend = [], markFilter = 'all';
  const loadMarks = () => {
    marks = isAll()
      ? sc.pos.flatMap((x) => rangeMarks(p, sc.id, x.id).map((m) => ({ ...m, src: [x.label, m.src].filter(Boolean).join(' ') })))
      : rangeMarks(p, sc.id, ps);
    legend = markLegend(marks, sc.id); markFilter = 'all';
  };
  loadMarks();
  const symOf = (label) => symbolSVG(legend.find((l) => l.label === label)?.sym || '');
  const shownMarks = () => (markFilter === 'all' ? marks : marks.filter((m) => m.label === markFilter));
  const cellMarksHTML = (i, list) => {
    const seen = new Map();
    for (const m of list) if (m.cell === i) seen.set(`${m.label}|${m.act}`, m);
    if (!seen.size) return '';
    const order = (m) => legend.findIndex((l) => l.label === m.label) * 3 + m.act;
    const ms = [...seen.values()].sort((a, b) => order(a) - order(b));
    // 3つまでは普通の大きさ。4つ以上は数に合わせて小さくし、6つまで並べる（7つ以上は5つと「+」）
    const many = ms.length > 3;
    const max = many ? 6 : 3;
    const shown = ms.length > max ? ms.slice(0, max - 1) : ms;
    const n = shown.length + (ms.length > max ? 1 : 0);
    return `<span class="rg-mks${many ? ' many' : ''}"${many ? ` style="--n:${n}"` : ''}>${shown.map((m) => `<i class="mk mk-${m.act}">${symOf(m.label)}</i>`).join('')}${ms.length > max ? '<i class="mk">+</i>' : ''}</span>`;
  };
  const legendHTML = () => (marks.length ? `<div class="rg-legend">
      <button class="rg-lg ${markFilter === 'all' ? 'on' : ''}" data-act="mf" data-v="all">全て</button>
      ${legend.map((l) => `<button class="rg-lg ${markFilter === l.label ? 'on' : ''}" data-act="mf" data-v="${esc(l.label)}"><b>${symbolSVG(l.sym)}</b>${esc(l.label)}</button>`).join('')}
    </div>` : '');
  const md = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const detailHTML = (i) => {
    const v = effAt(i), dv = dimAt(i);
    const acts = ACT_BITS.map((b, k) => (v & b ? (dv & b ? `${ACTS[k]}（${esc(inh.src[i][b] || '')}から）` : ACTS[k]) : null)).filter(Boolean);
    // 統合：ポジションごとのアクション（例 EP raise ／ CO raise・call）
    const allRange = () => {
      const parts = posColors(sc).map((x) => {
        const pv = Number(getCells(p, rangeKey(sc.id, x.id))[i]);
        const pa = ACT_BITS.map((b, k) => (pv & b ? ACTS[k] : null)).filter(Boolean);
        return pa.length ? `<span class="rg-d-pos"><i style="background:${x.color}"></i>${esc(x.label)} ${pa.join('・')}</span>` : '';
      }).filter(Boolean);
      return parts.length ? `<div class="rg-d-poss">${parts.join('')}</div>` : '';
    };
    const list = marks.filter((m) => m.cell === i);
    const groups = new Map();
    for (const m of list) {
      const k = `${m.label}|${m.act}|${m.src}`;
      if (!groups.has(k)) groups.set(k, { ...m, n: 0, dates: [] });
      const g = groups.get(k); g.n++; if (m.at) g.dates.push(m.at);
    }
    const rows = [...groups.values()].map((g) => `<li><i class="mk mk-${g.act}">${symOf(g.label)}</i><span>${esc(g.label)}</span><span class="rg-d-act ${ACT_CLASS[g.act]}">${ACTS[g.act]}</span><span>×${g.n}</span><small>${esc([g.src, g.dates.sort((a, b) => a - b).map(md).join(', ')].filter(Boolean).join('・'))}</small></li>`).join('');
    return `<div class="rg-d-head"><b>${handName(i)}</b><span>${isAll() ? '' : `レンジ：${acts.length ? acts.join('・') : '未設定'}`}</span><button class="ic ic-sm" data-act="detail-close" aria-label="閉じる">${icon.close}</button></div>
      ${isAll() ? allRange() || '<p class="rg-d-none">どのポジションのレンジにも入っていません</p>' : ''}
      ${rows ? `<ul class="rg-d-list">${rows}</ul>` : '<p class="rg-d-none">このハンドの記録はありません</p>'}`;
  };

  // マスの class：塗ってある（is-set）、前から来た分だけ（is-inh）
  const cellClass = (i) => { const v = effAt(i); return v ? `is-set ${Number(cells[i]) ? '' : 'is-inh'}` : ''; };

  // %スライダー：選んでいるペンのアクションを、強い順の上位（foldは下位）から塗る
  // call は raise 込みの%（raise のマスはそのまま残し、上回った分だけ call を足す。v54〜。ユーザー指定）
  const penPercent = () => {
    if (pen > 2) return 0;
    const mask = pen === 1 ? ACT_BITS[0] | ACT_BITS[1] : ACT_BITS[pen];
    let c = 0;
    cells.forEach((v, i) => { if (Number(v) & mask) c += combos(i); });
    return Math.round(((c / 1326) * 100) / 5) * 5;
  };
  const sliderHTML = () => {
    const off = pen > 2;
    const v = penPercent();
    return `<div class="rg-slider ${off ? 'is-off' : ''}">
      <span class="rg-sl-label">${off ? '%で塗る' : `${pen === 2 ? '下位' : pen === 1 ? '<small>raise込み</small>上位' : '上位'}<b id="rg-sl-v">${v}%</b>`}</span>
      <input type="range" id="rg-sl" min="0" max="100" step="5" value="${v}" ${off ? 'disabled' : ''} aria-label="レンジを%で塗る">
    </div>`;
  };

  const percentsHTML = () => {
    if (isAll()) {
      // 統合：どれかのポジションでそのアクションが入っている組み合わせの%（foldは出さない）
      return [0, 1].map((k) => `<span class="rg-pc ${ACT_CLASS[k]} ${cMode === k ? 'is-cur' : ''}"><i></i>${ACTS[k]} <b>${combinedCells(p, sc, ACT_BITS[k]).pct.toFixed(1)}%</b></span>`).join('');
    }
    const pc = actionPercents(effCells());
    return ACTS.map((a, k) => `<span class="rg-pc ${ACT_CLASS[k]}"><i></i>${esc(a)} <b>${pc[k].toFixed(1)}%</b></span>`).join('');
  };

  // 計測卓の数字：RFI・vsRFI の各ポジションのタブで、その席の数字だけ（全体・統合・vs3bet・iso は出さない。その席を数えていなければ出さない）
  const statsHTML = () => {
    if (isAll() || (sc.id !== 'rfi' && sc.id !== 'vsrfi')) return '';
    const r = statRates(p.stats, ps);
    if (!r.hands) return '';
    return `<div class="rg-stat"><span class="rg-st-k">VPIP / PFR / 3bet / Ft3</span><span class="rg-st-i"><em>${esc(ps)}</em><b>${statText(r)}</b><small>（${r.hands}ハンド）</small></span></div>`;
  };

  // 斜め：表を傾けると上に余白ができるので、その分を詰める（画面の幅が変わったときも）
  function fitTilt() {
    const grid = document.getElementById('rg-grid');
    if (!grid) return;
    grid.style.marginTop = '';
    if (!grid.classList.contains('rg-v-tilt')) return;
    const h = grid.offsetHeight, r = grid.getBoundingClientRect().height;
    grid.style.marginTop = `${-(h - r)}px`;
  }

  const sheet = {
    kind: 'page',
    onClose: () => { window.removeEventListener('resize', fitTilt); onClose?.(); },
    render(el, close) {
      const draw = () => {
        el.innerHTML = `
          <header class="page-bar">
            <button class="ic" data-act="close" aria-label="閉じる">${icon.close}</button>
            <h1>レンジ表<small class="page-sub">${esc(p.name)}</small></h1>
            ${infoButtonHTML('', 'range')}
            <button class="btn btn-sm rg-save" data-act="save-img">${icon.share}<span>画像で共有</span></button>
          </header>
          <div class="page-body scroll">
            <div class="rg-wrap">
              <div class="rg-scenes">${SCENES.map((s) => `<button class="rg-scene ${s.id === sc.id ? 'on' : ''}" data-act="scene" data-v="${s.id}">${esc(s.label)}</button>`).join('')}</div>
              <div class="rg-tabs">${tabs().map((x) => `<button class="rg-tab ${x.id === ALL_POS ? 'rg-tab-all' : ''} ${x.id === ps ? 'on' : ''}" data-act="pos" data-v="${x.id}">${esc(x.label)}</button>`).join('')}</div>
              ${statsHTML()}
              <div class="rg-pcs" id="rg-pcs">${percentsHTML()}</div>
              ${hasView() ? `<div class="rg-view"><span>表示</span><span class="rg-view-seg">${VIEWS.map((x) => `<button class="${x.id === curView() ? 'on' : ''}" data-act="view" data-v="${x.id}">${x.label}</button>`).join('')}</span></div>` : ''}
              ${isAll() ? `<div class="rg-poslg">${posColors(sc).map((x) => `<span><i style="background:${x.color}"></i>${esc(x.label)}</span>`).join('')}</div>` : ''}
              ${legendHTML()}
              <div class="rg-grid ${isAll() ? `rg-v-${curView()}` : ''}" id="rg-grid" ${isAll() ? `style="--n:${posColors(sc).length}"` : ''}>
                ${(() => {
                  const list = shownMarks();
                  if (isAll()) {
                    const pcs = posColors(sc);
                    const { owner } = combo();
                    return owner.map((k, i) => {
                      const col = k >= 0 ? pcs[k].color : '';
                      // --h：高さ（一番早いポジションが最大、塗りなしは0）、--c：側面の色のもと
                      const hc = `--h:${k >= 0 ? pcs.length - k : 0};--c:${col || '#222832'}`;
                      return `<div class="rg-cell ${k >= 0 ? 'is-set' : ''} ${LIGHT_POS_COLORS.has(col) ? 'is-light' : ''}" data-i="${i}" style="background:${col};${hc}"><span>${handName(i)}</span>${cellMarksHTML(i, list)}</div>`;
                    }).join('');
                  }
                  return cells.map((_, i) => `<div class="rg-cell ${cellClass(i)}" data-i="${i}" style="background:${cellBackground(effAt(i), dimAt(i))}"><span>${handName(i)}</span>${cellMarksHTML(i, list)}</div>`).join('');
                })()}
              </div>
              <div class="rg-detail" id="rg-detail" hidden></div>
              ${isAll() ? `
              <div class="rg-pens rg-cmodes">
                ${[0, 1].map((k) => `<button class="rg-pen ${ACT_CLASS[k]} ${cMode === k ? 'on' : ''}" data-act="cmode" data-v="${k}"><i></i>${ACTS[k]}</button>`).join('')}
              </div>
              <p class="hint rg-hint">統合は、${esc(sc.label)} の各ポジションの表を重ねたものです（見るだけ。直すときは各ポジションのタブで）。マスの色は、そのアクションが入っている一番早いポジションの色です。マスをタップすると、ポジションごとのアクションと記録が見られます。${hasView() ? '「表示」で、平面・段差（早いポジションほど高い）・斜めを切り替えられます（画像も今の表示で作ります）。' : ''}</p>` : `
              <div class="rg-pens">
                ${ACTS.map((a, k) => `<button class="rg-pen ${ACT_CLASS[k]} ${pen === k ? 'on' : ''}" data-act="pen" data-v="${k}"><i></i>${esc(a)}</button>`).join('')}
                <button class="rg-pen rg-erase ${pen === 3 ? 'on' : ''}" data-act="pen" data-v="3">消す</button>
              </div>
              ${sliderHTML()}
              <div class="rg-tools">
                <button class="btn" data-act="clear" ${cells.some((v) => v !== '0') ? '' : 'disabled'}>全部消す</button>
                <button class="btn" data-act="undo" ${history.length ? '' : 'disabled'}>↶ ひとつ戻す</button>
              </div>
              <p class="hint rg-hint">ペンを選んで、マスをタップするか、なぞって塗ります。マスを長押しすると、そのハンドの記録が見られます。スライダーでは、選んだアクションを強い順の上位から5%ずつ塗れます（foldは弱い順の下位から）。同じアクションのマスをもう一度なぞると外れます。1つのマスに複数のアクションを入れると、左から ${ACTS.map(esc).join('・')} の順に塗り分けます。</p>
              ${hasCascade(sc.id) && sc.pos[0].id !== ps ? `<p class="hint rg-hint">暗い色のマスは、前のポジションの raise・call です（${hasInh() ? '' : 'まだありません。'}表示だけで、この表には保存しません）。raise を塗るとそちらで上書き、call・fold を塗ると前のアクションと並べて表示します。</p>` : ''}`}
            </div>
          </div>`;
        bindGrid();
        if (!htmlOnly) fitTilt();
      };
      if (!htmlOnly) window.addEventListener('resize', fitTilt);

      let slBase = null; // スライダーを動かし始めたときの状態
      const key = () => rangeKey(sc.id, ps);
      const save = () => saveCells(p, key(), cells.join(''));
      const pushHistory = (snap) => { history.push(snap); if (history.length > HISTORY_MAX) history.shift(); };
      const refreshInfo = () => {
        el.querySelector('#rg-pcs').innerHTML = percentsHTML();
        el.querySelector('[data-act="undo"]').disabled = !history.length;
        el.querySelector('[data-act="clear"]').disabled = !cells.some((v) => v !== '0');
        const sl = el.querySelector('#rg-sl');
        if (sl && pen <= 2 && !slBase) { const v = penPercent(); sl.value = v; el.querySelector('#rg-sl-v').textContent = `${v}%`; }
      };
      const paintCell = (i) => {
        const c = el.querySelector(`.rg-cell[data-i="${i}"]`);
        c.style.background = cellBackground(effAt(i), dimAt(i));
        c.classList.toggle('is-set', effAt(i) !== 0);
        c.classList.toggle('is-inh', effAt(i) !== 0 && cells[i] === '0');
      };

      // タップ：塗る／なぞる：通ったマスを塗る（最初のマスで「入れる／外す」を決める）／長押し：そのマスの記録を見る
      function bindGrid() {
        const grid = el.querySelector('#rg-grid');
        const detail = el.querySelector('#rg-detail');
        let stroke = null;
        const cellAt = (x, y) => {
          const t = document.elementFromPoint(x, y)?.closest('.rg-cell');
          return t && grid.contains(t) ? Number(t.dataset.i) : -1;
        };
        const apply = (i) => {
          if (i < 0 || stroke.seen.has(i)) return;
          stroke.seen.add(i);
          const v = Number(cells[i]);
          let nv = v;
          if (pen === 3) nv = 0;
          else if (stroke.mode === 'add') nv = v | ACT_BITS[pen];
          else nv = v & ~ACT_BITS[pen];
          if (nv !== v) { cells[i] = String(nv); stroke.changed = true; paintCell(i); }
        };
        const begin = () => { stroke.painting = true; clearTimeout(stroke.timer); apply(stroke.first); };
        const showDetail = (i) => {
          detail.innerHTML = detailHTML(i);
          detail.hidden = false;
          el.querySelectorAll('.rg-cell.is-peek').forEach((c) => c.classList.remove('is-peek'));
          el.querySelector(`.rg-cell[data-i="${i}"]`).classList.add('is-peek');
        };
        grid.addEventListener('contextmenu', (e) => e.preventDefault());
        if (isAll()) {
          // 統合は見るだけ：タップ（長押しでも）で詳細
          let downAt = -1;
          grid.addEventListener('pointerdown', (e) => { downAt = cellAt(e.clientX, e.clientY); if (downAt >= 0) e.preventDefault(); });
          grid.addEventListener('pointerup', (e) => { const i = cellAt(e.clientX, e.clientY); if (i >= 0 && i === downAt) showDetail(i); downAt = -1; });
          return;
        }
        grid.addEventListener('pointerdown', (e) => {
          const i = cellAt(e.clientX, e.clientY);
          if (i < 0) return;
          e.preventDefault();
          grid.setPointerCapture?.(e.pointerId);
          const v = Number(cells[i]);
          stroke = { first: i, seen: new Set(), changed: false, painting: false, snap: cells.join(''), mode: pen !== 3 && v & ACT_BITS[pen] ? 'remove' : 'add' };
          stroke.timer = setTimeout(() => { if (stroke && !stroke.painting) { showDetail(i); stroke = null; } }, 450);
        });
        grid.addEventListener('pointermove', (e) => {
          if (!stroke) return;
          const i = cellAt(e.clientX, e.clientY);
          if (!stroke.painting) { if (i === stroke.first || i < 0) return; begin(); }
          apply(i);
        });
        const end = (cancel) => {
          if (!stroke) return;
          clearTimeout(stroke.timer);
          if (!stroke.painting && !cancel) begin(); // タップ
          if (stroke.changed) { pushHistory(stroke.snap); save(); refreshInfo(); }
          stroke = null;
        };
        grid.addEventListener('pointerup', () => end(false));
        grid.addEventListener('pointercancel', () => end(true));
      }

      el.addEventListener('input', (e) => {
        if (e.target.id !== 'rg-sl' || pen > 2) return;
        if (!slBase) slBase = cells.slice();
        const pct = Number(e.target.value);
        const bit = ACT_BITS[pen];
        const sel = topCells(pct, pen === 2);
        cells = slBase.map((v, i) => {
          const n = Number(v);
          if (sel.has(i)) {
            if (pen === 1 && n & ACT_BITS[0]) return String(n); // call：raise のマスは上書きしない（強いハンドは強いアクション）
            return String(n & bit ? n : bit); // 範囲内：すでにそのアクションがあるマスはそのまま、ないマスはそのアクションだけに
          }
          return String(n & ~bit); // 範囲外：そのアクションを外す
        });
        for (let i = 0; i < CELLS; i++) paintCell(i);
        el.querySelector('#rg-sl-v').textContent = `${pct}%`;
        el.querySelector('#rg-pcs').innerHTML = percentsHTML();
      });
      el.addEventListener('change', (e) => {
        if (e.target.id !== 'rg-sl' || !slBase) return;
        const snap = slBase.join('');
        slBase = null;
        if (snap !== cells.join('')) { pushHistory(snap); save(); }
        refreshInfo();
      });

      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b || b.disabled) return;
        const v = b.dataset.v;
        switch (b.dataset.act) {
          case 'close': close(); return;
          case 'scene':
            if (v === sc.id) return;
            sc = sceneOf(v); if (!isAll()) ps = sc.pos[0].id; // 統合を見ていたら、次の場面も統合で
            cells = loadCells(); inh = loadInh(); history = []; loadMarks();
            break;
          case 'pos':
            if (v === ps) return;
            ps = v; cells = loadCells(); inh = loadInh(); history = []; loadMarks();
            break;
          case 'save-img': {
            const cs = getComputedStyle(document.documentElement);
            const actCol = ['--act-r', '--act-c', '--act-f'].map((x) => cs.getPropertyValue(x).trim());
            let opt;
            if (isAll()) {
              const pcs = posColors(sc);
              const { owner, pct } = combo();
              opt = {
                sub: `${ACTS[cMode]} ${pct.toFixed(1)}%`,
                legend: pcs.map((x) => ({ color: x.color, label: x.label })),
                fills: owner.map((k) => (k >= 0 ? [pcs[k].color] : [])),
                dark: LIGHT_POS_COLORS,
                view: curView(),
                heights: owner.map((k) => (k >= 0 ? pcs.length - k : 0)),
                levels: pcs.length,
              };
            } else {
              const ev = effCells(); // 前のポジションから来た分も含めた実際のレンジ（画像では同じ色）
              const pc = actionPercents(ev);
              opt = {
                legend: ACTS.map((a, k) => ({ color: actCol[k], label: a, value: `${pc[k].toFixed(1)}%` })),
                fills: ev.map((v) => ACT_BITS.map((b, k) => (v & b ? actCol[k] : null)).filter(Boolean)),
              };
            }
            const blob = await rangeImageBlob({ title: sc.label, pos: posLabel(), ...opt });
            if (!blob) { toast('画像を作れませんでした'); return; }
            const d = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            const name = `range_${sc.label}_${isAll() ? `all-${ACTS[cMode]}` : posLabel()}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
            // 共有メニューを開く（LINE・Discord・フォトなどへ）。使えない端末ではダウンロード
            const file = new File([blob], name, { type: 'image/png' });
            if (navigator.canShare?.({ files: [file] })) {
              try {
                await navigator.share({ files: [file], title: `${sc.label} ${posLabel()}` });
              } catch (err) {
                if (err?.name !== 'AbortError') toast('共有できませんでした');
              }
              return;
            }
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            toast('画像を保存しました');
            return;
          }
          case 'pen': pen = Number(v); break;
          case 'cmode': cMode = Number(v); break;
          case 'view':
            if (v === curView()) return;
            state.settings.rangeView = v; commit();
            break;
          case 'mf': markFilter = v; break;
          case 'detail-close': {
            const d = el.querySelector('#rg-detail'); d.hidden = true; d.innerHTML = '';
            el.querySelectorAll('.rg-cell.is-peek').forEach((c) => c.classList.remove('is-peek'));
            return;
          }
          case 'undo':
            cells = history.pop().split('');
            save();
            break;
          case 'clear': {
            const ok = await confirmDialog({ title: `${sc.label} ${posLabel()} のレンジを全部消しますか？`, message: '「ひとつ戻す」で元に戻せます。', okText: '全部消す', danger: true });
            if (!ok) return;
            pushHistory(cells.join(''));
            cells = Array(CELLS).fill('0');
            save();
            break;
          }
          default: return;
        }
        draw();
      });

      draw();
    },
  };
  if (htmlOnly) { const div = document.createElement('div'); sheet.render(div, () => {}); return div.innerHTML; }
  openSheet(sheet);
}
