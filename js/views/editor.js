// 新規プレイヤー追加画面／編集画面（共通）
import { state, uid, commit, findPlayer, sameText, isRegName, isPrivName, memberAffs } from '../store.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { openSheet, confirmDialog, toast } from '../ui.js';
import { attachLooks } from './looks.js';
import { openPicker } from './picker.js';
import { infoButtonHTML } from './info.js';
import { appNamesHTML, addAppName, removeAppName } from './appNames.js';

/**
 * playerId: 編集するプレイヤー（null なら新規）
 * presetAffId: 新規時にあらかじめ選んでおく所属
 * presetName: 新規時にあらかじめ入れておく名前（スクショで読んだ名前なしの人を登録するとき）
 * onSaved(id): 保存後に呼ばれる
 */
export function openEditor({ playerId = null, presetAffId = null, presetName = '', onSaved } = {}) {
  const src = playerId ? findPlayer(playerId) : null;
  const draft = {
    name: src ? src.name : presetName,
    appNames: src ? [...(src.appNames || [])] : [],
    affiliationIds: src ? [...src.affiliationIds] : presetAffId ? [presetAffId] : [],
    tagIds: src ? [...src.tagIds] : [],
    traits: src ? [0, 1, 2].map((i) => src.traits[i] ?? '') : ['', '', ''],
    appearance: src?.appearance ?? '',
    memo: src?.memo ?? '',
  };
  // この画面で新規作成した所属・タグ（保存するまで本体には入れない）
  const newAffs = [];
  const newTags = [];
  const initial = JSON.stringify(draft);
  const isDirty = () => JSON.stringify(draft) !== initial;

  const allAffs = () => [...memberAffs(), ...newAffs]; // プライベート（店舗だけ）は選べない（v1.64.0〜）
  const allTags = () => [...state.tags, ...newTags];
  const canSave = () => draft.name.trim() !== '' && draft.affiliationIds.length > 0;

  const createIn = (list, pending, prefix) => (name) => {
    // プライベートは店舗だけに使うので、所属には作れない（v1.64.0〜。ユーザー指定）
    if (prefix === 'a' && isPrivName(name)) { toast('プライベートは店舗だけに使います（所属には付けられません）'); return null; }
    // 所属の REG は reg・ＲＥＧ と書いても今の REG を使う（v51）
    const hit = list().find((x) => x.name === name) || (prefix === 'a' ? list().find((x) => isRegName(x.name) && isRegName(name)) : null);
    if (hit) return hit;
    const it = { id: uid(prefix), name };
    pending.push(it);
    return it;
  };

  openSheet({
    kind: 'page',
    dirty: isDirty,
    guard: async () =>
      !isDirty() ||
      confirmDialog({ title: '編集内容を破棄しますか？', message: '保存していない変更は失われます。', okText: '破棄', danger: true }),
    render(el, close) {
      el.innerHTML = `
        <header class="page-bar">
          <button class="ic" data-act="cancel" aria-label="キャンセル">${icon.close}</button>
          <h1>${src ? 'プレイヤー編集' : '新規プレイヤー'}</h1>
          ${infoButtonHTML()}
          <button class="btn btn-primary btn-sm" data-act="save">保存</button>
        </header>
        <div class="page-body scroll">
          <div class="page-inner">
            <label class="field">
              <span class="field-label">プレイヤー名<em class="req">必須</em></span>
              <input id="f-name" type="text" autocomplete="off" enterkeyhint="done" placeholder="名前を入力">
              <small class="field-note" id="n-name"></small>
            </label>

            <div class="field">
              <span class="field-label">アプリ上の名前<small>（waitinglist などでの名前。スクショの読み取りで使います）</small></span>
              <div id="b-app"></div>
            </div>

            <div class="field">
              <span class="field-label">所属<em class="req">1つ以上</em></span>
              <button class="picker-btn" data-act="pick-aff" id="b-aff"></button>
            </div>

            <div class="field">
              <span class="field-label">タグ</span>
              <button class="picker-btn" data-act="pick-tag" id="b-tag"></button>
            </div>

            <div class="field">
              <span class="field-label">特徴<small>（1行ずつ・最大3つ）</small></span>
              <div class="trait-inputs">
                ${[0, 1, 2].map((i) => `<input data-trait="${i}" type="text" autocomplete="off" enterkeyhint="${i < 2 ? 'next' : 'done'}" placeholder="特徴${i + 1}">`).join('')}
              </div>
            </div>

            <label class="field">
              <span class="field-label">外見</span>
              <textarea id="f-app" rows="2" placeholder="服装・髪型・アイコンなど"></textarea>
            </label>
            <div class="lk-wrap" id="lk-app"></div>

            <label class="field">
              <span class="field-label">メモ</span>
              <textarea id="f-memo" rows="5" placeholder="自由にメモ（1行目が一覧に表示されます）"></textarea>
            </label>
          </div>
        </div>`;

      const $ = (s) => el.querySelector(s);
      const nameInput = $('#f-name');
      const appInput = $('#f-app');
      const memoInput = $('#f-memo');
      const saveBtn = $('[data-act="save"]');

      nameInput.value = draft.name;
      appInput.value = draft.appearance;
      attachLooks($('#lk-app'), appInput); // 外見の候補（v47〜）
      memoInput.value = draft.memo;
      el.querySelectorAll('[data-trait]').forEach((inp) => { inp.value = draft.traits[+inp.dataset.trait]; });

      const autoGrow = (ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };

      const chipsOrPlaceholder = (ids, list, cls, placeholder) => {
        const items = list().filter((x) => ids.includes(x.id));
        return `<span class="chips">${items.length ? items.map((x) => `<span class="chip ${cls}">${esc(x.name)}</span>`).join('') : `<span class="placeholder">${placeholder}</span>`}</span>${icon.chevron}`;
      };

      const refresh = () => {
        $('#b-aff').innerHTML = chipsOrPlaceholder(draft.affiliationIds, allAffs, 'chip-aff', 'タップして選択');
        $('#b-tag').innerHTML = chipsOrPlaceholder(draft.tagIds, allTags, 'chip-tag', 'タップして選択');
        $('#b-app').innerHTML = appNamesHTML(draft.appNames);
        $('#b-aff').classList.toggle('invalid', draft.affiliationIds.length === 0 && !!src);
        saveBtn.disabled = !canSave();
        // 同名チェック（保存はできる）
        const nm = draft.name.trim();
        const dup = nm && state.players.some((p) => p.id !== playerId && p.name === nm);
        $('#n-name').textContent = dup ? '同じ名前のプレイヤーがいます（別人として保存されます）' : '';
      };
      refresh();
      autoGrow(appInput);
      autoGrow(memoInput);

      el.addEventListener('input', (e) => {
        const t = e.target;
        if (t === nameInput) draft.name = t.value;
        else if (t === appInput) { draft.appearance = t.value; autoGrow(t); }
        else if (t === memoInput) { draft.memo = t.value; autoGrow(t); }
        else if (t.dataset.trait) draft.traits[+t.dataset.trait] = t.value.replace(/\n/g, ' ');
        refresh();
      });

      // Enter で次の入力欄へ
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.isComposing) return;
        e.preventDefault();
        if (e.target === nameInput) e.target.blur();
        else if (e.target.dataset.trait) {
          const next = el.querySelector(`[data-trait="${+e.target.dataset.trait + 1}"]`);
          if (next) next.focus(); else e.target.blur();
        }
      });

      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'cancel': close(); break;
          case 'app-add':
            if (await addAppName(draft.appNames, { ownName: draft.name, playerId })) refresh();
            break;
          case 'app-del': removeAppName(draft.appNames, b); refresh(); break;
          case 'pick-aff':
            openPicker({
              title: '所属',
              newLabel: '所属名',
              hint: '複数選べます（1つ以上必須）',
              getItems: allAffs,
              selected: draft.affiliationIds,
              onCreate: createIn(allAffs, newAffs, 'a'),
              onChange: refresh,
            });
            break;
          case 'pick-tag':
            openPicker({
              title: 'タグ',
              newLabel: 'タグ名',
              getItems: allTags,
              selected: draft.tagIds,
              onCreate: createIn(allTags, newTags, 't'),
              onChange: refresh,
            });
            break;
          case 'save': {
            if (!canSave()) {
              toast(!draft.name.trim() ? 'プレイヤー名を入力してください' : '所属を1つ以上選んでください');
              break;
            }
            const now = Date.now();
            const data = {
              name: draft.name.trim(),
              appNames: [...draft.appNames],
              affiliationIds: allAffs().filter((a) => draft.affiliationIds.includes(a.id)).map((a) => a.id),
              tagIds: allTags().filter((t) => draft.tagIds.includes(t.id)).map((t) => t.id),
              traits: draft.traits.map((t) => t.trim()),
              appearance: draft.appearance,
              memo: draft.memo,
              updatedAt: now,
            };
            // 外見の更新日（v47〜）：改行・空白だけの変更では変えない
            const oldApp = playerId ? findPlayer(playerId)?.appearance : '';
            const oldAt = playerId ? findPlayer(playerId)?.appearanceAt ?? null : null;
            data.appearanceAt = sameText(oldApp, draft.appearance) ? oldAt : now;
            // 新規作成した所属・タグのうち、選ばれているものだけ本体に追加
            state.affiliations.push(...newAffs.filter((a) => draft.affiliationIds.includes(a.id)));
            state.tags.push(...newTags.filter((t) => draft.tagIds.includes(t.id)));
            let id = playerId;
            const target = playerId && findPlayer(playerId);
            if (target) Object.assign(target, data);
            else {
              id = uid('p');
              state.players.push({ id, ...data, seatedDay: null, rfi: [], coldcall: [], threebet: [], hh: [], ranges: {}, stats: {}, createdAt: now });
            }
            commit();
            close({ force: true });
            const sameName = state.players.some((x) => x.id !== id && x.name === data.name);
            if (sameName) {
              confirmDialog({
                title: '同じ名前のプレイヤーがいます',
                message: `「${data.name}」という名前のプレイヤーがすでにいます。${target ? '' : '別のプレイヤーとして追加しました。'}`,
                okText: 'OK',
                alert: true,
              });
            } else toast(target ? '保存しました' : `「${data.name}」を追加しました`);
            onSaved?.(id);
            break;
          }
        }
      });

      if (!src) setTimeout(() => nameInput.focus(), 250);
    },
  });
}
