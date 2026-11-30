// バックアップ（JSONファイルの書き出し・読み込み）
import { state, replaceState, commit } from './store.js';

const APP = 'NGD P-Memo';

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function makeFile() {
  state.settings.lastBackupAt = Date.now();
  commit();
  const data = { app: APP, format: 1, exportedAt: state.settings.lastBackupAt, state };
  const name = `ngd-pmemo_${stamp()}.json`;
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  return { name, blob };
}

/** 端末にファイルとして保存（ダウンロード） */
export function downloadBackup() {
  const { name, blob } = makeFile();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return name;
}

export function canShareFile() {
  try {
    return !!navigator.canShare?.({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] });
  } catch { return false; }
}

/** 共有メニューから保存（Googleドライブなど） */
export async function shareBackup() {
  const { name, blob } = makeFile();
  const file = new File([blob], name, { type: 'application/json' });
  await navigator.share({ files: [file], title: `${APP} バックアップ` });
  return name;
}

/** ファイルを読んで中身を確認する（まだ置き換えない） */
export async function readBackup(file) {
  const text = await file.text();
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('JSONファイルとして読み込めませんでした'); }
  const s = obj?.app === APP ? obj.state : obj;
  if (!s || !Array.isArray(s.players) || !Array.isArray(s.rates)) throw new Error(`${APP}のバックアップファイルではないようです`);
  return { state: s, exportedAt: obj.exportedAt || null };
}

export function applyBackup(s) {
  replaceState(s, { persist: true });
}
