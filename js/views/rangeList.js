// プレイヤーのレンジ表の一覧（場面ごとにポジションを並べる。作った表は小さな図で表示）
import { findPlayer } from '../store.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet } from '../ui.js';
import { SCENES, rangeKey, getCells, hasRange, ACT_BITS, CELLS } from '../range.js';
import { rangeMarks } from '../rangeData.js';
import { openRange } from './rangeEditor.js';

// 表と同じ色（CSS の --act-r / --act-c / --act-f）
const actColors = () => { const cs = getComputedStyle(document.documentElement); return ['--act-r', '--act-c', '--act-f'].map((v) => cs.getPropertyValue(v).trim()); };

/** 小さな表（canvas）を描く */
function drawThumb(canvas, cells) {
  const dpr = window.devicePixelRatio || 1;
  const size = canvas.clientWidth || 64;
  canvas.width = size * dpr; canvas.height = size * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const cw = size / 13;
  const COLORS = actColors();
  for (let i = 0; i < CELLS; i++) {
    const x = (i % 13) * cw, y = Math.floor(i / 13) * cw;
    const v = Number(cells[i]);
    const acts = ACT_BITS.map((b, k) => (v & b ? k : -1)).filter((k) => k >= 0);
    if (!acts.length) { ctx.fillStyle = '#262c36'; ctx.fillRect(x + 0.3, y + 0.3, cw - 0.6, cw - 0.6); continue; }
    acts.forEach((k, j) => { ctx.fillStyle = COLORS[k]; ctx.fillRect(x + 0.3 + (j * (cw - 0.6)) / acts.length, y + 0.3, (cw - 0.6) / acts.length, cw - 0.6); });
  }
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
          </header>
          <div class="page-body scroll">
            <div class="rg-wrap">
              ${SCENES.map((sc) => `
                <section class="rl-sec">
                  <h2>${esc(sc.label)}</h2>
                  <div class="rl-tiles">
                    ${sc.pos.map((x) => {
                      const key = rangeKey(sc.id, x.id);
                      const made = hasRange(p, key);
                      const n = rangeMarks(p, sc.id, x.id).length;
                      return `<button class="rl-tile ${made ? 'is-made' : ''}" data-act="open-range" data-scene="${sc.id}" data-pos="${x.id}">
                        <span class="rl-pos">${esc(x.label)}</span>
                        ${made ? `<canvas class="rl-thumb" data-key="${key}"></canvas>` : '<span class="rl-thumb rl-empty">未作成</span>'}
                        <span class="rl-n">${n ? `記録 ${n}` : '&nbsp;'}</span>
                      </button>`;
                    }).join('')}
                  </div>
                </section>`).join('')}
              <p class="hint">作った表は小さな図で表示します。「記録」は、その表に重ねて表示できるハンドの数です。</p>
            </div>
          </div>`;
        el.querySelectorAll('canvas.rl-thumb').forEach((c) => drawThumb(c, getCells(p, c.dataset.key)));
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
