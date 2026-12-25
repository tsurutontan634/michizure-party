// 題名の画面のボタン(HTML)。絵は client.ts が盤面に描く
import { audio } from '../audio/index.ts';
import type { Room } from '../net/token.ts';
import type { Client } from './client.ts';
import { prefs, savePrefs } from './prefs.ts';
import { askDigits, button, el } from './sheet.ts';

let box: HTMLElement | null = null;
let unplace: (() => void) | null = null;
/** code … リンクやQRで開いたときの部屋。saved … 読み込み直す前にいた部屋 */
export function showTitle(cl: Client, code: string | null, saved: Room | null): void {
  hideTitle();
  audio.enable(prefs.sound);
  const t = (box = el('div'));
  t.id = 'title';
  const place = (): void => {
    t.classList.toggle('wide', cl.st.wide);
    t.style.setProperty('--side', `${Math.max(150, cl.st.areas[cl.st.areas.length - 1].w - 8)}px`);
  };
  place();
  cl.st.onFit = place;
  unplace = () => (cl.st.onFit = null);
  const back = saved && (!code || code === saved.key || code === saved.digits) ? saved : null;
  const make = button('部屋をつくる', code || back ? '' : 'red big', () => cl.host());
  const num = button('番号で入る', '', () => askDigits((c) => cl.join(c)));
  const solo = button('1人でためす', '', () => cl.practice());
  if (back) t.append(button(`部屋 ${back.digits} に戻る`, 'red big', () => (back.host ? cl.host(back.key) : cl.join(back.key))));
  else if (code) t.append(button('部屋に入る', 'red big', () => cl.join(code)));
  else t.append(make);
  const row = el('div', 'row');
  if (code || back) make.classList.add('mid'), row.append(make);
  num.classList.add('mid');
  solo.classList.add('mid');
  if (!code && !back) row.append(num, solo);
  else row.append(num);
  t.append(row);
  const pill = el('button', 'pill quiet');
  pill.type = 'button';
  const say = (): void => {
    pill.textContent = prefs.sound ? '音あり(押すと音なし)' : '音なし(押すと音あり)';
    pill.classList.toggle('on', prefs.sound);
  };
  pill.onclick = () => {
    savePrefs({ sound: !prefs.sound });
    audio.enable(prefs.sound);
    say();
  };
  say();
  t.append(pill);
  document.getElementById('ui')!.append(t);
}
export function hideTitle(): void {
  unplace?.();
  unplace = null;
  box?.remove();
  box = null;
}
