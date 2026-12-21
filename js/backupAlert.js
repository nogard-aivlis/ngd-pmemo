// バックアップのお知らせ（赤ドット・通知）
import { state, businessDay } from './store.js';
import { lsKey } from './channel.js';

export const BACKUP_DAYS = 15;
const TAG = 'backup-due';
const NOTIFIED_KEY = lsKey('ngd-pmemo-backup-notified'); // 通知を出した営業日（この端末だけの記録）

const dayNum = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };

/**
 * 最終バックアップ（共有して保存）より後に更新されたプレイヤーのうち、
 * 一番古い更新から BACKUP_DAYS 営業日以上たっていれば true。
 * 更新日時が記録されていないプレイヤーは日数がわからないので対象外。
 */
export function backupDue(now = Date.now()) {
  const last = state.settings.lastBackupAt || 0;
  let oldest = null;
  for (const p of state.players) {
    if (p.updatedAt && p.updatedAt > last && (oldest == null || p.updatedAt < oldest)) oldest = p.updatedAt;
  }
  if (oldest == null) return false;
  return dayNum(businessDay(new Date(now))) - dayNum(businessDay(new Date(oldest))) >= BACKUP_DAYS;
}

// ---------- 通知（Android はアプリアイコンのドット = 未読の通知） ----------
export const notifySupported = () => 'Notification' in window && 'serviceWorker' in navigator;

async function registration() {
  try { return await navigator.serviceWorker.getRegistration(); } catch { return null; }
}
const getLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const setLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 保存できなくても動作は続ける */ } };

/** 状態に合わせて通知を出す・消す。何度呼んでもよい */
export async function syncBackupNotice() {
  if (!notifySupported()) return;
  const reg = await registration();
  if (!reg) return;
  let shown = [];
  try { shown = await reg.getNotifications({ tag: TAG }); } catch { /* 取れなければ出ていない扱い */ }
  const want = state.settings.backupNotify && Notification.permission === 'granted' && backupDue();
  if (!want) { shown.forEach((n) => n.close()); return; }
  if (shown.length) return;
  // 消された通知は、同じ営業日のうちは出し直さない
  const day = businessDay();
  if (getLS(NOTIFIED_KEY) === day) return;
  try {
    await reg.showNotification('NGD P-Memo', {
      body: `前回のバックアップから${BACKUP_DAYS}日以上たっています。設定の「バックアップ」から「共有して保存」してください。`,
      tag: TAG,
      icon: 'icons/icon-192.png',
      silent: true,
    });
    setLS(NOTIFIED_KEY, day);
  } catch { /* 通知できない環境では何もしない */ }
}

/** 通知のオン・オフ。オンにするときは許可を求める。結果のオン・オフを返す */
export async function setBackupNotify(on) {
  if (on) {
    if (!notifySupported()) return { on: false, reason: 'unsupported' };
    let perm = Notification.permission;
    if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch { perm = 'denied'; } }
    if (perm !== 'granted') return { on: false, reason: 'denied' };
  }
  state.settings.backupNotify = on;
  setLS(NOTIFIED_KEY, ''); // オンにしたら、今日すでに出していても出し直せるように
  return { on };
}
