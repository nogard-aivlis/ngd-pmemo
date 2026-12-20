// プレイヤーのレンジ表の一覧（場面ごとにポジションを並べる。作った表は小さな図で表示）
import { findPlayer } from '../store.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet } from '../ui.js';
import { SCENES, rangeKey, hasRange, ACT_BITS, CELLS, ALL_POS, posColors, combinedCells, effectiveCells } from '../range.js';
import { rangeMarks } from '../rangeData.js';
import { openRange } from './rangeEditor.js';
import { infoButtonHTML } from './info.js';

// 表と同じ色（CSS の --act-r / --act-c / --act-f）
const actColors = () => { const cs = getComputedStyle(document.documentElement); return ['--act-r', '--act-c', '--act-f'].map((v) => cs.getPropertyValue(v).trim()); };

/** 小さな表（canvas）を描く。fills: 169個の [色...] */
function drawThumb(canvas, fills) {
  const dpr = window.devicePixelRatio || 1;
  const size = canvas.clientWidth || 64;
  canvas.width = size * dpr; canvas.height = size * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const cw = size / 13;
  for (let i = 0; i < CELLS; i++) {
    const x = (i % 13) * cw, y = Math.floor(i / 13) * cw;
    const cols = fills[i];
    if (!cols.length) { ctx.fillStyle = '#262c36'; ctx.fillRect(x + 0.3, y + 0.3, cw - 0.6, cw - 0.6); continue; }
    cols.forEach((col, j) => { ctx.fillStyle = col; ctx.fillRect(x + 0.3 + (j * (cw - 0.6)) / cols.length, y + 0.3, (cw - 0.6) / cols.length, cw - 0.6); });
  }
}
const actFills = (cells) => { const C = actColors(); return Array.from({ length: CELLS }, (_, i) => ACT_BITS.map((b, k) => (Number(cells[i]) & b ? C[k] : null)).filter(Boolean)); };
/** 統合（raise）の小さな図：マスの色は一番早いポジション */
const allFills = (p, sc) => { const pcs = posColors(sc); return combinedCells(p, sc, ACT_BITS[0]).owner.map((k) => (k >= 0 ? [pcs[k].color] : [])); };

/**
 * RFI の統合レンジ表の小さな図（v60〜。計測卓の席のメニューと一覧の枠の右上で共通）：raise のマスを一番早いポジションの色で
 * （レンジ表の一覧の小さな図と同じ）。押すと統合レンジ表の画面（data-act は呼ぶ側で決める）。raise のマスが1つもなければ ''
 */
export function rfiAllMiniHTML(p, { act, cls = '' }) {
  const sc = SCENES.find((s) => s.id === 'rfi');
  const pcs = posColors(sc);
  const { owner } = combinedCells(p, sc, ACT_BITS[0]);
  if (!owner.some((k) => k >= 0)) return '';
  return `<button class="rg-mini ${cls}" data-act="${act}" aria-label="RFI の統合レンジ表">${owner.map((k) => `<i${k >= 0 ? ` style="background:${pcs[k].color}"` : ''}></i>`).join('')}</button>`;
}

export function openRangeList({ playerId }) {
  const p = findPlayer(playerId);
  if (!p) return;
  openSheet({
    kind: 'page',
    render(el, close) {
      const draw = () => {
        el.innerHTML = `
          <header class="page-bar">
            <button class="ic" data-act="close" aria-label="閉じる">${icon.close}</button>
            <h1>レンジ表の一覧<small class="page-sub">${esc(p.name)}</small></h1>
            ${infoButtonHTML('', 'range')}
          </header>
          <div class="page-body scroll">
            <div class="rg-wrap">
              ${SCENES.map((sc) => `
                <section class="rl-sec">
                  <h2>${esc(sc.label)}</h2>
                  <div class="rl-tiles">
                    ${(() => {
                      const any = sc.pos.some((x) => hasRange(p, rangeKey(sc.id, x.id)));
                      return `<button class="rl-tile rl-tile-all ${any ? 'is-made' : ''}" data-act="open-range" data-scene="${sc.id}" data-pos="${ALL_POS}">
                        <span class="rl-pos">統合</span>
                        ${any ? `<canvas class="rl-thumb" data-all="${sc.id}"></canvas>` : '<span class="rl-thumb rl-empty">なし</span>'}
                        <span class="rl-n">raise</span>
                      </button>`;
                    })()}
                    ${sc.pos.map((x) => {
                      const made = effectiveCells(p, sc.id, x.id).some((v) => v); // 前のポジションから来た分だけでも図を出す
                      const n = rangeMarks(p, sc.id, x.id).length;
                      return `<button class="rl-tile ${made ? 'is-made' : ''}" data-act="open-range" data-scene="${sc.id}" data-pos="${x.id}">
                        <span class="rl-pos">${esc(x.label)}</span>
                        ${made ? `<canvas class="rl-thumb" data-scene="${sc.id}" data-pos="${x.id}"></canvas>` : '<span class="rl-thumb rl-empty">未作成</span>'}
                        <span class="rl-n">${n ? `記録 ${n}` : '&nbsp;'}</span>
                      </button>`;
                    }).join('')}
                  </div>
                </section>`).join('')}
              <p class="hint">作った表は小さな図で表示します。「記録」は、その表に重ねて表示できるハンドの数です。</p>
            </div>
          </div>`;
        el.querySelectorAll('canvas.rl-thumb').forEach((c) => drawThumb(c, c.dataset.all ? allFills(p, SCENES.find((s) => s.id === c.dataset.all)) : actFills(effectiveCells(p, c.dataset.scene, c.dataset.pos))));
      };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') close();
        if (b.dataset.act === 'open-range') openRange({ playerId, scene: b.dataset.scene, pos: b.dataset.pos, onClose: draw });
      });
      draw();
    },
  });
}
