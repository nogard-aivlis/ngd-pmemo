// 店舗・レート・レーキの組（v52〜）：一覧の行・組の追加と修正の画面・新しい店舗
// 組は state.rakeSets（store.js の冒頭のコメント）。システム画面と計測卓のシートから使う
import { state, commit, uid, normName, isRegAff, isRegName, isPrivAff, cleanRake } from '../store.js';
import { esc, rateLabel, compareRate, rakeLines } from '../format.js';
import { openSheet, confirmDialog, promptDialog, toast } from '../ui.js';
import { openRateForm } from './hhEditor.js';
import { icon } from '../icons.js';

const sameRate = (a, b) => a && b && +a.sb === +b.sb && +a.bb === +b.bb && +(a.ante || 0) === +(b.ante || 0);

/** 店舗として選べる所属（REG 以外。所属の並び順） */
export const shopList = () => state.affiliations.filter((a) => !isRegAff(a));
/** 組（レート・レーキ）を作れる店舗（プライベートは額を聞かないのでレート・レーキは要らない。v1.65.2〜。ユーザー指定） */
export const setShopList = () => shopList().filter((a) => !isPrivAff(a));

/** その店舗の組（レートの小さい順。同じレートは登録順） */
export const setsOf = (affId) => state.rakeSets.filter((e) => e.affId === affId).sort((a, b) => compareRate(a.rate, b.rate));

/** レーキの1行の表示（未入力は null） */
export const rakeText = (rake) => (rake ? rakeLines(rake).join(' ') : null);

/** 組の行（レート・レーキ・✎）。on＝今卓で選んでいる組。act＝行を押したときの data-act */
export function setRowHTML(set, { on = false, act = 'set-edit', mark = false } = {}) {
  const rk = rakeText(set.rake);
  return `<div class="rk-row ${on ? 'on' : ''}">
    <button class="rk-main" data-act="${act}" data-id="${set.id}">
      ${mark ? `<span class="rk-mark">${on ? '●' : ''}</span>` : ''}
      <b class="rk-rate">${esc(rateLabel(set.rate))}</b>
      <span class="rk-rake ${rk ? '' : 'none'}">${rk ? esc(rk) : 'レーキ ?（未入力）'}</span>
    </button>
    <button class="ic ic-sm rk-edit" data-act="set-edit" data-id="${set.id}" aria-label="組を直す">${icon.pen}</button>
  </div>`;
}

/**
 * 新しい店舗（所属）を作る。同じ名前の所属があればそれを使う。REG は店舗にできない
 * 戻り値：所属 | null（キャンセル）
 */
export async function addShop({ cls = '' } = {}) {
  const name = await promptDialog({ title: '新しい店舗', placeholder: '店舗の名前（所属に追加されます）', okText: '追加', cls });
  if (name == null) return null;
  if (!name) { toast('名前を入力してください'); return null; }
  if (isRegName(name)) { toast('REG は店舗にできません'); return null; }
  const hit = state.affiliations.find((a) => normName(a.name) === normName(name));
  if (hit) return hit;
  const a = { id: uid('a'), name };
  state.affiliations.push(a);
  commit();
  return a;
}

const NUM = (v) => String(v ?? '').replace(/[^\d.]/g, '');
const UNIT = [['bb', 'bb'], ['pt', '点']];

/**
 * 組の追加・修正（下から出るシート）
 * set：直す組（なければ追加）、affId：追加のときに最初から選ぶ店舗
 * onSaved(set)：保存した後、onDeleted(id)：消した後。cls：シートのクラス（計測卓からは 'tk-side'＝2画面表示で卓の上に出す）
 */
export function openRakeSetForm({ set = null, affId = null, onSaved, onDeleted, cls = '' } = {}) {
  const r = set?.rake;
  const f = {
    affId: set?.affId || affId || null,
    rate: set ? { ...set.rate } : null,
    kind: r?.kind || 'none',
    pct: r?.kind === 'pct' ? String(r.pct) : '',
    capV: r?.cap ? String(r.cap.v) : '', capU: r?.cap?.unit || 'bb',
    roundDir: r?.round ? r.round.dir : 'none', roundV: r?.round ? String(r.round.v) : '', roundU: r?.round?.unit || 'bb',
    timeV: r?.kind === 'time' ? String(r.v) : '', timeU: r?.kind === 'time' ? r.unit : 'bb', per: r?.kind === 'time' ? r.per : 'h',
  };
  const rakeOf = () => {
    if (f.kind === 'pct') return { kind: 'pct', pct: f.pct, cap: { v: f.capV, unit: f.capU }, round: f.roundDir === 'none' ? null : { dir: f.roundDir, v: f.roundV, unit: f.roundU } };
    if (f.kind === 'time') return { kind: 'time', v: f.timeV, unit: f.timeU, per: f.per };
    return null;
  };
  const preview = () => {
    const shop = state.affiliations.find((a) => a.id === f.affId);
    const rk = rakeText(cleanRake(rakeOf()));
    return `${shop ? esc(shop.name) : '店舗 ?'}：${f.rate ? esc(rateLabel(f.rate)) + ' ' : ''}${rk ? esc(rk) : 'レーキ ?'}`;
  };
  const seg = (key, items) => `<div class="seg rk-seg">${items.map(([v, t]) => `<button class="${f[key] === v ? 'on' : ''}" data-act="seg" data-k="${key}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const inp = (key, ph = '') => `<input class="rk-inp" type="text" inputmode="decimal" autocomplete="off" data-k="${key}" value="${esc(f[key])}" placeholder="${ph}">`;

  openSheet({
    cls,
    render(el, close) {
      const draw = () => {
        const rates = [...state.rates].sort(compareRate);
        const extra = f.rate && !rates.some((x) => sameRate(x, f.rate)); // 一覧から消えたレート（直すときだけ）
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <h2 class="sheet-title">${set ? '組の修正' : '組の追加'}</h2>
          <div class="rk-lbl">店舗</div>
          <div class="chips chips-pick rk-chips">
            ${setShopList().map((a) => `<button class="chip chip-toggle ${f.affId === a.id ? 'on' : ''}" data-act="shop" data-id="${a.id}">${esc(a.name)}</button>`).join('')}
            <button class="chip chip-toggle chip-add" data-act="shop-new">＋ 新しい店舗</button>
          </div>
          <div class="rk-lbl">レート</div>
          <div class="chips chips-pick rk-chips">
            ${extra ? `<button class="chip chip-toggle on" data-act="rate-keep">${esc(rateLabel(f.rate))}</button>` : ''}
            ${rates.map((x) => `<button class="chip chip-toggle ${sameRate(x, f.rate) ? 'on' : ''}" data-act="rate" data-id="${x.id}">${esc(rateLabel(x))}</button>`).join('')}
            <button class="chip chip-toggle chip-add" data-act="rate-new">＋ レートを追加</button>
          </div>
          <div class="rk-lbl">レーキの種類</div>
          ${seg('kind', [['none', '未入力'], ['pct', '%'], ['time', 'タイム']])}
          ${f.kind === 'pct' ? `
            <div class="rk-lbl">レーキ</div>
            <div class="rk-line">${inp('pct', '5')}<span>%</span></div>
            <div class="rk-lbl">上限（空なら上限なし）</div>
            <div class="rk-line">${inp('capV')}${seg('capU', UNIT)}</div>
            <div class="rk-lbl">端数</div>
            ${seg('roundDir', [['none', 'なし'], ['up', '▲切り上げ'], ['down', '▼切り捨て']])}
            ${f.roundDir !== 'none' ? `<div class="rk-line rk-line2">${inp('roundV')}${seg('roundU', UNIT)}</div>` : ''}` : ''}
          ${f.kind === 'time' ? `
            <div class="rk-lbl">タイムレーキ</div>
            <div class="rk-line rk-wrap">${inp('timeV')}${seg('timeU', UNIT)}${seg('per', [['h', '/h'], ['0.5h', '/0.5h']])}</div>` : ''}
          ${f.kind === 'none' ? '<p class="hint rk-hint">レーキはあとから ✎ で入れられます</p>' : ''}
          <div class="rk-preview"><small>表示</small><b id="rk-prev">${preview()}</b></div>
          <div class="rk-btns">
            ${set ? '<button class="btn btn-danger-ghost" data-act="del">削除</button>' : ''}
            <button class="btn" data-act="cancel">キャンセル</button>
            <button class="btn btn-primary" data-act="save">保存</button>
          </div>`;
      };
      draw();
      el.addEventListener('input', (e) => {
        const k = e.target.dataset?.k;
        if (!k) return;
        const v = NUM(e.target.value);
        if (v !== e.target.value) e.target.value = v;
        f[k] = v;
        el.querySelector('#rk-prev').innerHTML = preview();
      });
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'shop': f.affId = b.dataset.id; break;
          case 'shop-new': { const a = await addShop({ cls }); if (!a) return; if (isPrivAff(a)) { toast('プライベートはレート・レーキの組を作れません'); return; } f.affId = a.id; break; }
          case 'rate': { const x = state.rates.find((y) => y.id === b.dataset.id); if (x) f.rate = { sb: x.sb, bb: x.bb, ante: x.ante }; break; }
          case 'rate-keep': return;
          case 'rate-new':
            openRateForm((x) => { f.rate = { sb: x.sb, bb: x.bb, ante: x.ante }; draw(); }, { cls });
            return;
          case 'seg': f[b.dataset.k] = b.dataset.v; break;
          case 'cancel': close(); return;
          case 'save': if (save()) close(); return;
          case 'del': {
            const ok = await confirmDialog({ title: 'この組を削除しますか？', message: preview().replace(/<[^>]+>/g, ''), okText: '削除', danger: true });
            if (!ok) return;
            state.rakeSets = state.rakeSets.filter((x) => x.id !== set.id);
            commit();
            close();
            onDeleted?.(set.id);
            return;
          }
          default: return;
        }
        draw();
      });
      const save = () => {
        if (!f.affId || !state.affiliations.some((a) => a.id === f.affId && !isRegAff(a) && !isPrivAff(a))) { toast('店舗を選んでください'); return false; }
        if (!f.rate) { toast('レートを選んでください'); return false; }
        if (f.kind === 'pct' && !(Number(f.pct) > 0)) { toast('レーキの % を入れてください'); return false; }
        if (f.kind === 'pct' && f.roundDir !== 'none' && !(Number(f.roundV) > 0)) { toast('端数の額を入れてください（なければ「なし」）'); return false; }
        if (f.kind === 'time' && !(Number(f.timeV) > 0)) { toast('タイムレーキの額を入れてください'); return false; }
        const rake = cleanRake(rakeOf());
        const same = state.rakeSets.find((x) => x.id !== set?.id && x.affId === f.affId && sameRate(x.rate, f.rate) && JSON.stringify(x.rake) === JSON.stringify(rake));
        if (same) { toast('同じ組があります'); return false; }
        const rate = { sb: Number(f.rate.sb) || 0, bb: Number(f.rate.bb), ante: Number(f.rate.ante) || 0 };
        let out;
        if (set) {
          out = state.rakeSets.find((x) => x.id === set.id);
          if (!out) { toast('この組は削除されています'); return false; }
          Object.assign(out, { affId: f.affId, rate, rake });
        } else {
          out = { id: uid('k'), affId: f.affId, rate, rake };
          state.rakeSets.push(out);
        }
        commit();
        onSaved?.(out);
        return true;
      };
    },
  });
}
