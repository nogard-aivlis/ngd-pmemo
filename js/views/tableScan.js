// スクショ（waitinglist・PokerSatellite の卓）から名前を読んで計測卓に座らせる
// 画像の入り口：卓のカメラボタン（手持ちの画像を選ぶ）と、Android の共有メニュー（sw.js の share-target）
// 読んだ人は全員「仮」で座らせ（track.js の applyScan）、使う人が席ごとに確定する（openConfirm）
import { state, findPlayer, affName } from '../store.js';
import { esc } from '../format.js';
import { openSheet, toast } from '../ui.js';
import { ocrWorker } from '../ocr.js';
import { readSeats, matchName } from '../scanLayout.js';
import { myLabel, ensureTable, isTmp, confirmTmp, statRates } from '../track.js';
import { detailHTML } from './detail.js';

// 共有メニューから受け取った画像の置き場所（sw.js の SHARE_CACHE・SHARE_KEY と同じ）
const SHARE_CACHE = 'pmemo-share';
const SHARE_KEY = 'shared-image';

/** 共有メニューから受け取った画像を取り出す（取り出したら消す）。なければ null */
export async function takeSharedImage() {
  try {
    const c = await caches.open(SHARE_CACHE);
    const res = await c.match(SHARE_KEY);
    if (!res) return null;
    await c.delete(SHARE_KEY);
    const blob = await res.blob();
    return blob.size ? blob : null;
  } catch {
    return null;
  }
}

/** 手持ちの画像を選ぶ（Android ではカメラ・写真・ファイルから選べる）。選んだら onFile(file) */
export function chooseImage(onFile) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.addEventListener('change', () => { const f = inp.files?.[0]; if (f) onFile(f); });
  inp.click();
}

/** 画像を読み込む（壊れている・画像でないときは null） */
async function decodeImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img.naturalWidth && img.naturalHeight ? img : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 候補の名前（自分は「自分（名前）」） */
const whoName = (who) => (who.kind === 'me' ? myLabel() : findPlayer(who.id)?.name || '（削除されたプレイヤー）');
const whyText = (c) => (c.why === 'name' ? '名前' : `アプリ上の名前「${c.by}」`);

/** 読み取った結果に照合を足す → seats：[{ no, text, empty, unread, exact, similar }] */
export function withMatches(res) {
  return res.seats.map((st) => ({ ...st, ...(st.empty || st.unread ? { exact: [], similar: [] } : matchName(st.text)) }));
}

/** 結果の一覧（席ごとに1行） */
function resultHTML(res, seats) {
  const row = (st) => {
    let body;
    if (st.empty) body = '<span class="sc-r-empty">空席</span>';
    else if (st.unread) body = '<span class="sc-r-warn">名前を読めませんでした</span>';
    else {
      const read = `<b class="sc-r-read">${esc(st.text)}</b>`;
      let to;
      if (st.exact.length === 1) to = `<span class="sc-r-hit">${esc(whoName(st.exact[0].who))}</span><small>${esc(whyText(st.exact[0]))}が一致</small>`;
      else if (st.exact.length > 1) to = `<span class="sc-r-warn">候補 ${st.exact.length}人</span><small>${st.exact.map((c) => esc(whoName(c.who))).join('・')}</small>`;
      else if (st.similar.length) to = `<span class="sc-r-new">未登録</span><small>似ている名前：${st.similar.map((c) => esc(whoName(c.who))).join('・')}</small>`;
      else to = '<span class="sc-r-new">未登録</span>';
      body = `${read}<span class="sc-r-to">→ ${to}</span>`;
    }
    return `<div class="sc-r"><i class="sc-r-no">${st.no}</i><div class="sc-r-body">${body}</div></div>`;
  };
  return `<div class="sc-r-head">${esc(res.profile.label)} の卓（${seats.length}人）</div>
    <div class="sc-res">${seats.map(row).join('')}</div>`;
}

/**
 * 画像を読み取るシート（卓の上に出す）
 * blob：画像（File / Blob）、onApply(seats)：「卓に反映」を押したとき（seats は withMatches の結果）
 */
export function scanTableImage(blob, { onApply } = {}) {
  let closed = false;
  openSheet({
    cls: 'tk-side',
    onClose: () => { closed = true; },
    render(el, close) {
      const thumb = URL.createObjectURL(blob);
      el.innerHTML = `
        <div class="sheet-grip"></div>
        <h2 class="sheet-title">スクショの読み取り</h2>
        <div class="sc-body">
          <img class="sc-thumb" alt="読み取る画像" src="${esc(thumb)}">
          <div class="sc-side">
            <p class="sc-msg">画像を確認しています…</p>
            <div class="sc-bar" hidden><i></i></div>
            <small class="hint sc-sub"></small>
          </div>
        </div>
        <div class="sc-out"></div>
        <button class="btn btn-primary btn-block sc-apply" data-act="apply" hidden>卓に反映（仮で座らせる）</button>
        <button class="btn btn-block" data-act="close">閉じる</button>`;
      const $ = (s) => el.querySelector(s);
      el.querySelector('.sc-thumb').addEventListener('load', () => URL.revokeObjectURL(thumb), { once: true });
      let result = null;
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="close"]')) close();
        if (e.target.closest('[data-act="apply"]') && result) { close(); onApply?.(result); }
      });
      const msg = (t, sub = '') => { if (closed) return; $('.sc-msg').textContent = t; $('.sc-sub').textContent = sub; };
      const bar = (p) => {
        if (closed) return;
        $('.sc-bar').hidden = p == null;
        if (p != null) $('.sc-bar i').style.width = `${Math.round(p * 100)}%`;
      };

      (async () => {
        const img = await decodeImage(blob);
        if (closed) return;
        if (!img) { msg('画像を読み込めませんでした', 'スクショの画像（PNG・JPEG など）を選んでください'); return; }
        msg('読み取りの準備をしています…', '初めて使うときだけ、文字認識のデータ（約9MB）をダウンロードします');
        bar(0);
        try {
          await ocrWorker((p) => bar(p));
        } catch (e) {
          console.warn('OCR', e);
          bar(null);
          msg('読み取りの準備ができませんでした', '初めて使うときは、インターネットにつないでからもう一度お試しください');
          return;
        }
        msg('名前を読んでいます…');
        bar(0);
        let res;
        try {
          res = await readSeats(img, (k, n) => bar(k / n));
        } catch (e) {
          console.warn('OCR', e);
          bar(null);
          msg('読み取りに失敗しました', 'もう一度お試しください');
          return;
        }
        bar(null);
        if (closed) return;
        if (!res) {
          msg('卓が見つかりませんでした', 'waitinglist か PokerSatellite の、卓（席の並び）が写っている画面のスクショを選んでください');
          return;
        }
        const seats = withMatches(res);
        const people = seats.filter((st) => !st.empty).length;
        msg(`${people}人を読み取りました`, '反映すると全員「仮」で座ります。読み間違いがないか、席ごとに確定してください');
        $('.sc-out').innerHTML = resultHTML(res, seats);
        result = seats;
        $('.sc-apply').hidden = !onApply;
      })();
    },
  });
}

// ---------- 仮の席の確定 ----------
const md = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const sameWho = (a, b) => a.kind === b.kind && (a.kind === 'me' || a.id === b.id);
/** 候補の説明（所属・タグ・最終更新） */
function whoMeta(who) {
  if (who.kind === 'me') return '自分';
  const p = findPlayer(who.id);
  if (!p) return '';
  const tags = state.tags.filter((t) => p.tagIds.includes(t.id)).map((t) => t.name);
  const a = [...p.affiliationIds.map(affName), ...tags].filter(Boolean).join('・');
  return [a, p.updatedAt ? `最終更新 ${md(p.updatedAt)}` : ''].filter(Boolean).join(' ／ ');
}
function whyLabel(c) {
  if (c.list === 'pick') return '選んだプレイヤー';
  if (c.why === 'seat') return '今の自分の席';
  if (c.list === 'similar') return `似ている名前「${c.by}」`;
  return c.why === 'name' ? '名前が一致' : `アプリ上の名前「${c.by}」が一致`;
}

/** 詳細画面を見る（広い画面は左に。狭い画面は卓の上に、見るだけの詳細を重ねる） */
export function showDetail(id, openDetail) {
  if (document.body.classList.contains('tk-wide') && openDetail) { openDetail(id); return; }
  const p = findPlayer(id);
  if (!p) return;
  openSheet({
    kind: 'page',
    cls: 'dt-peek',
    render(el, close) {
      el.innerHTML = detailHTML(p);
      el.addEventListener('click', (e) => { if (e.target.closest('[data-act="back"]')) close(); });
    },
  });
}

/**
 * 仮の席の確定シート
 * aid：仮の人、picked：「ほかのプレイヤーを選ぶ」で選んだ人（候補に足して選んだ状態にする）
 * onDone()：確定したら（卓の保存と再描画）、chain：確定したら次の仮の席を続けて開く
 * openDetail(id)：広い画面で左に詳細を出す、seatMenu(i)：いつもの席のメニュー
 */
export function openConfirm({ aid, picked = null, chain = false, onDone, openDetail, seatMenu }) {
  const t = ensureTable();
  const a = t.anons[aid];
  const i = t.seats.findIndex((s) => s?.kind === 'anon' && s.aid === aid);
  if (!a?.tmp || i < 0) return;
  const { text, unread } = a.tmp;
  const list = [];
  const add = (c, kind) => { if (!list.some((x) => sameWho(x.who, c.who)) && (c.who.kind === 'me' || findPlayer(c.who.id))) list.push({ ...c, list: kind }); };
  a.tmp.cands.forEach((c) => add(c, 'exact'));
  a.tmp.similar.forEach((c) => add(c, 'similar'));
  if (picked) add({ who: picked, why: 'pick' }, 'pick');
  let sel = picked ? list.findIndex((c) => sameWho(c.who, picked)) : list.filter((c) => c.list === 'exact').length === 1 ? 0 : -1;
  const hands = statRates(a.stats).hands;

  openSheet({
    cls: 'tk-side',
    render(el, close) {
      const rowHTML = (c, k) => `
        <div class="cf-c ${k === sel ? 'on' : ''}" data-k="${k}" role="radio" aria-checked="${k === sel}">
          <span class="cf-radio"></span>
          <span class="cf-main"><b>${esc(c.who.kind === 'me' ? myLabel() : findPlayer(c.who.id).name)}</b>
            ${whoMeta(c.who) && c.who.kind !== 'me' ? `<small>${esc(whoMeta(c.who))}</small>` : ''}
            <em class="cf-why cf-why-${c.list}">${esc(whyLabel(c))}</em></span>
          ${c.who.kind === 'player' ? `<button class="cf-det" data-det="${esc(c.who.id)}">詳細</button>` : ''}
        </div>`;
      const draw = () => {
        const c = list[sel];
        const target = c ? (c.who.kind === 'me' ? '自分' : findPlayer(c.who.id).name) : '';
        const exactN = list.filter((x) => x.list === 'exact').length;
        el.innerHTML = `
          <div class="sheet-grip"></div>
          <h2 class="sheet-title">${i + 1}番の席<small class="tk-m-sub">仮</small></h2>
          <div class="cf-read">${unread ? '<span class="cf-warn">名前を読めませんでした</span>' : `読み取った名前 <b class="cf-text">${esc(text)}</b>`}</div>
          ${hands ? `<small class="hint cf-note">仮の間に数えた ${hands}ハンドは、確定した人に移します</small>` : ''}
          ${list.length ? `<div class="cf-list">
            ${exactN > 1 ? `<div class="tk-m-sep">候補 ${exactN}人（選んでください）</div>` : ''}
            ${list.map((x, k) => `${x.list === 'similar' && (k === 0 || list[k - 1].list !== 'similar') ? '<div class="tk-m-sep">似ている名前</div>' : ''}${rowHTML(x, k)}`).join('')}
          </div>` : `<small class="hint cf-note">${unread ? '' : '当てはまるプレイヤーがいません（未登録）。'}ほかのプレイヤーを選ぶか、名前なしで確定してください</small>`}
          ${c && c.list !== 'exact' && text ? `<label class="cf-add"><input type="checkbox" data-act="addapp" ${addApp ? 'checked' : ''}>「${esc(text)}」を${esc(target)}のアプリ上の名前に追加</label>` : ''}
          <button class="btn btn-primary btn-block" data-act="ok" ${c ? '' : 'disabled'}>${c ? `${esc(target)}で確定` : 'この人で確定'}</button>
          <div class="cf-btns">
            <button class="btn" data-act="pick">ほかのプレイヤーを選ぶ</button>
            <button class="btn" data-act="anon">${text && !unread ? '未登録のまま確定' : '名前なしで確定'}</button>
            <button class="btn" data-act="empty">空席にする</button>
            ${seatMenu ? '<button class="btn" data-act="menu">席のメニュー</button>' : ''}
          </div>
          <button class="btn btn-block" data-act="close">あとで</button>`;
      };
      let addApp = true;
      draw();
      const finish = (to) => {
        const c = list[sel];
        confirmTmp(ensureTable(), aid, to, { addApp: to.kind !== 'anon' && to.kind !== 'empty' && !!c && c.list !== 'exact' && addApp });
        close();
        onDone?.();
        if (chain) {
          const tt = ensureTable();
          const n = tt.size;
          for (let k = 1; k <= n; k++) {
            const s = tt.seats[(i + k) % n];
            if (isTmp(tt, s)) { openConfirm({ aid: s.aid, chain, onDone, openDetail, seatMenu }); return; }
          }
        }
      };
      el.addEventListener('change', (e) => { if (e.target.dataset.act === 'addapp') addApp = e.target.checked; });
      el.addEventListener('click', (e) => {
        const det = e.target.closest('[data-det]');
        if (det) { showDetail(det.dataset.det, openDetail); return; }
        const row = e.target.closest('.cf-c');
        if (row) { sel = Number(row.dataset.k); draw(); return; }
        const b = e.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'close': close(); break;
          case 'ok': if (list[sel]) finish(list[sel].who); break;
          case 'anon': finish({ kind: 'anon' }); break;
          case 'empty': finish({ kind: 'empty' }); break;
          case 'menu': close(); seatMenu?.(i, true); break;
          case 'pick':
            close();
            pickPerson(t, (who) => openConfirm({ aid, picked: who, chain, onDone, openDetail, seatMenu }), () => openConfirm({ aid, chain, onDone, openDetail, seatMenu }));
            break;
        }
      });
    },
  });
}

/** 「ほかのプレイヤーを選ぶ」：プレイヤー全員（と、座っていなければ自分）から1人 → onPick(who)。やめたら onCancel() */
function pickPerson(t, onPick, onCancel) {
  const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });
  const seatedIds = new Set(t.seats.filter((s) => s?.kind === 'player').map((s) => s.id));
  const meSeated = t.seats.some((s) => s?.kind === 'me');
  const players = [...state.players].sort((x, y) => collator.compare(x.name, y.name));
  let picked = false;
  openSheet({
    cls: 'tk-side',
    onClose: () => { if (!picked) onCancel?.(); },
    render(el, close) {
      el.innerHTML = `
        <div class="sheet-grip"></div>
        <h2 class="sheet-title">プレイヤーを選ぶ</h2>
        <div class="pick-list tk-m-list">
          ${meSeated ? '' : `<button class="pick-row tk-m-row tk-m-me" data-me="1"><span class="pick-name">${esc(myLabel())}</span></button>`}
          ${players.map((p) => `<button class="pick-row tk-m-row" data-id="${esc(p.id)}"><span class="pick-name">${esc(p.name)}${seatedIds.has(p.id) ? '<small class="cf-seated">（卓にいます）</small>' : ''}</span><span class="pp-aff">${esc(p.affiliationIds.map(affName).join('・'))}</span></button>`).join('')}
        </div>
        <button class="btn btn-block" data-act="close">やめる</button>`;
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="close"]')) { close(); return; }
        const b = e.target.closest('.pick-row');
        if (!b) return;
        picked = true;
        close();
        onPick(b.dataset.me ? { kind: 'me' } : { kind: 'player', id: b.dataset.id });
      });
    },
  });
}

/** 候補が1人の仮の席を全部確定する → 確定した数 */
export function confirmAllSingle() {
  const t = ensureTable();
  let n = 0;
  for (const s of [...t.seats]) {
    if (!isTmp(t, s)) continue;
    const a = t.anons[s.aid];
    const ok = a.tmp.cands.filter((c) => c.who.kind === 'me' || findPlayer(c.who.id));
    if (ok.length === 1 && confirmTmp(t, s.aid, ok[0].who)) n++;
  }
  if (!n) toast('候補が1人の仮の席はありません');
  return n;
}
