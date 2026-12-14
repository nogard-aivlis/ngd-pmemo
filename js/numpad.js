// 金額入力用の数字ボタン（電卓の並び）。端末のキーボードは出さない
const BS_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M17 9l-5 6M12 9l5 6"/></svg>';

export function numpadHTML() {
  const key = (v, label = v, cls = '') => `<button type="button" class="np-key ${cls}" data-np="${v}" aria-label="${v === 'BS' ? '1文字消す' : v}">${label}</button>`;
  return `<div class="numpad">${['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((v) => key(v)).join('')}<span></span>${key('0')}${key('BS', BS_ICON, 'np-bs')}</div>`;
}

/** 入力欄にボタンの数字を入れる（カーソル位置。フォーカスがなければ末尾）。input イベントを出す */
export function numpadPress(input, k) {
  if (!input || input.disabled) return;
  const focused = document.activeElement === input;
  const start = focused ? input.selectionStart : input.value.length;
  const end = focused ? input.selectionEnd : input.value.length;
  if (k === 'BS') input.setRangeText('', start === end && start > 0 ? start - 1 : start, end, 'end');
  else input.setRangeText(k, start, end, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
