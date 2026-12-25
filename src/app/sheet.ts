// 盤面の上に重ねる紙(HTML)。番号の入力・名前とかぶり物・設定・知らせ。iPhone でも確実に押せるように、ここは本物のボタンを使う
import { HATS, drawHero } from '../art/hero.ts';
import { audio } from '../audio/index.ts';
import type { Look, Seat } from '../core/types.ts';

const root = (): HTMLElement => document.getElementById('ui') as HTMLElement;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', s = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (s) e.textContent = s;
  return e;
}
export function button(s: string, cls: string, go: () => void, sound = 'ui_ok'): HTMLButtonElement {
  const b = el('button', 'btn ' + cls, s);
  b.type = 'button';
  b.onclick = () => {
    audio.unlock();
    audio.sfx(sound);
    go();
  };
  return b;
}
let open: HTMLElement | null = null;
/** 開いている紙を閉じる */
export function closeSheet(): void {
  if (open?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); // 消すだけでは blur が来ないので、キーボードをしまった合図が出ない
  open?.remove();
  open = null;
}
export const sheetOpen = (): boolean => !!open;
/** 紙を1枚開く。外側を押すと閉じる(lock なら閉じない) */
export function sheet(title: string, lock = false): HTMLElement {
  closeSheet();
  const shade = el('div', 'shade');
  const box = el('div', 'sheet');
  if (title) box.append(el('h2', '', title));
  shade.append(box);
  if (!lock) shade.onclick = (e) => e.target === shade && closeSheet();
  root().append(shade);
  open = shade;
  return box;
}

/** 4桁の番号を、自前の数字の盤で打つ(文字の盤が出ると、画面がずれる機種があるため) */
export function askDigits(done: (code: string) => void): void {
  const box = sheet('部屋の番号');
  const row = el('div', 'digits');
  const cells = [0, 1, 2, 3].map(() => el('span'));
  row.append(...cells);
  const keys = el('div', 'keys');
  let s = '';
  const show = (): void => cells.forEach((c, i) => ((c.textContent = s[i] ?? ''), c.classList.toggle('now', i === s.length)));
  const put = (d: string): void => {
    if (s.length >= 4) return;
    s += d;
    show();
    if (s.length === 4) setTimeout(() => box.isConnected && (closeSheet(), done(s)), 160);
  };
  const rub = (): void => {
    if (s.length < 4) (s = s.slice(0, -1)), show(); // 4桁そろったら、もう入り始めている
  };
  for (const d of '123456789') keys.append(button(d, '', () => put(d), 'ui_move'));
  keys.append(button('やめる', 'word', closeSheet, 'ui_back'), button('0', '', () => put('0'), 'ui_move'), button('消す', 'word', rub, 'ui_back'));
  box.append(row, keys);
  // パソコンで開いた人は、キーボードでも打てる
  const key = (e: KeyboardEvent): void => {
    if (!box.isConnected) return removeEventListener('keydown', key);
    if (/^\d$/.test(e.key)) put(e.key);
    else if (e.key === 'Backspace') rub();
  };
  addEventListener('keydown', key);
  show();
}

/** 名前とかぶり物。決めるたびに save が呼ばれる */
export function askMe(seat: Seat, name: string, look: Look, save: (name: string, look: Look) => void): void {
  const box = sheet('あなた');
  const cv = el('canvas');
  const px = Math.min(3, devicePixelRatio || 1);
  cv.width = 180 * px;
  cv.height = 130 * px;
  cv.style.cssText = 'width:180px;height:130px';
  let hat = look.hat;
  const cap = el('p');
  cap.style.textAlign = 'center';
  const draw = (): void => {
    const c = cv.getContext('2d')!;
    c.setTransform(px, 0, 0, px, 0, 0);
    c.clearRect(0, 0, 180, 130);
    drawHero(c, { who: seat, x: 90, y: 122, face: 1, act: 'cheer', t: 0.3, vx: 0, vy: 0, scale: 2, mood: 'happy', outfit: { hat, color: 0 } });
    cap.textContent = HATS[hat].name;
  };
  const input = el('input');
  input.type = 'text';
  input.maxLength = 8;
  input.placeholder = '8文字まで(なくてもよい)';
  input.value = name;
  input.autocomplete = 'off';
  input.enterKeyHint = 'done';
  const turn = (n: number): void => {
    hat = (hat + n + HATS.length) % HATS.length;
    draw();
  };
  const row = el('div', 'two');
  row.append(button('◀', '', () => turn(-1), 'ui_move'), button('▶', '', () => turn(1), 'ui_move'));
  const lab = el('label', '', '名前');
  lab.append(input);
  const ok = (): void => {
    save(input.value, { hat, color: 0 });
    closeSheet();
  };
  input.onkeydown = (e) => e.key === 'Enter' && !e.isComposing && ok();
  box.append(cv, cap, row, lab, button('これでよし', 'red', ok));
  draw();
}

/** 入/切の行 */
export function toggle(s: string, note: string, on: boolean, go: (on: boolean) => void): HTMLElement {
  const row = el('div', 'set');
  const t = el('div', '', s);
  t.append(el('small', '', note));
  const b = el('button', 'switch' + (on ? ' on' : ''));
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', s);
  b.setAttribute('aria-checked', String(on));
  b.onclick = () => {
    on = !on;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
    go(on);
    audio.sfx('ui_move');
  };
  row.append(t, b);
  return row;
}
/** 知らせと、選べる道 */
export function tell(title: string, body: string, ways: [string, string, () => void][]): void {
  const box = sheet(title, true);
  if (body) box.append(el('p', '', body));
  for (const [s, cls, go] of ways) box.append(button(s, cls, () => (closeSheet(), go())));
}
