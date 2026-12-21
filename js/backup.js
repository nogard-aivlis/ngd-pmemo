// バックアップ（JSONファイルの書き出し・読み込み）
import { state, replaceKeeping, commit } from './store.js';

const APP = 'NGD P-Memo';

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// lastBackupAt を「このファイルの時刻」にして書き出すか（共有して保存のときだけ）
function makeFile({ asBackup, ext, type }) {
  const at = Date.now();
  const st = asBackup ? { ...state, settings: { ...state.settings, lastBackupAt: at } } : state;
  const data = { app: APP, format: 1, exportedAt: at, state: st };
  const name = `ngd-pmemo_${stamp(new Date(at))}.${ext}`;
  const blob = new Blob([JSON.stringify(data, null, 1)], { type });
  return { name, blob, at };
}

/** 端末にファイルとして保存（ダウンロード）。最終バックアップには数えない */
export function downloadBackup() {
  const { name, blob } = makeFile({ asBackup: false, ext: 'json', type: 'application/json' });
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

// Chrome の共有は JSON ファイルを受け付けないので、中身は JSON のまま .txt で共有する
export function canShareFile() {
  try {
    return !!navigator.canShare?.({ files: [new File(['{}'], 'x.txt', { type: 'text/plain' })] });
  } catch { return false; }
}

/** 共有メニューから保存（Googleドライブなど）。共有先を選んだら最終バックアップとして記録 */
export async function shareBackup() {
  const { name, blob, at } = makeFile({ asBackup: true, ext: 'txt', type: 'text/plain' });
  const file = new File([blob], name, { type: 'text/plain' });
  await navigator.share({ files: [file], title: `${APP} バックアップ` }); // キャンセルは AbortError
  state.settings.lastBackupAt = at;
  commit();
  return name;
}

/** ファイルを読んで中身を確認する（まだ置き換えない） */
export async function readBackup(file) {
  const text = await file.text();
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('バックアップファイルとして読み込めませんでした'); }
  const s = obj?.app === APP ? obj.state : obj;
  if (!s || !Array.isArray(s.players) || !Array.isArray(s.rates)) throw new Error(`${APP}のバックアップファイルではないようです`);
  return { state: s, exportedAt: obj.exportedAt || null };
}

/** 復元する（置き換える前のデータは「元に戻す」用に残す。v1.64.0〜） */
export function applyBackup(s) {
  return replaceKeeping(s, 'restore');
}
