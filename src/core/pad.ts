// 入力の整数(1フレーム分)と、ゲーム側が読む Pad の相互変換
import { BH, BTN, BW, GRID, PICK_SHIFT, TX_SHIFT, TY_SHIFT } from './types.ts';
import type { Pad } from './types.ts';

const BUTTONS = 127; // bit0〜6(指が触れているか、も含む)
const POS = 511;
const PICKS = 31;

export function makePad(w: number, was: number): Pad {
  const held = w & BUTTONS;
  const old = was & BUTTONS;
  const pressed = held & ~old;
  const released = old & ~held;
  const n = (w >>> PICK_SHIFT) & PICKS;
  return {
    held, pressed, released,
    x: ((held & BTN.RIGHT ? 1 : 0) - (held & BTN.LEFT ? 1 : 0)) as -1 | 0 | 1,
    y: ((held & BTN.DOWN ? 1 : 0) - (held & BTN.UP ? 1 : 0)) as -1 | 0 | 1,
    touch: (held & BTN.TOUCH) !== 0,
    tap: (pressed & BTN.TOUCH) !== 0,
    lift: (released & BTN.TOUCH) !== 0,
    tx: ((w >>> TX_SHIFT) & POS) * GRID,
    ty: ((w >>> TY_SHIFT) & POS) * GRID,
    pick: n && n !== ((was >>> PICK_SHIFT) & PICKS) ? n - 1 : null,
  };
}
export const NO_PAD: Pad = { held: 0, pressed: 0, released: 0, x: 0, y: 0, touch: false, tap: false, lift: false, tx: 0, ty: 0, pick: null };

/** 指の位置を入力に足すビット。on=触れている */
export function touchBits(x: number, y: number, on = true): number {
  const q = (v: number, hi: number): number => Math.max(0, Math.min(Math.floor(hi / GRID), Math.round(v / GRID)));
  return (on ? BTN.TOUCH : 0) | (q(x, BW) << TX_SHIFT) | (q(y, BH) << TY_SHIFT);
}
/** 一覧の n 番目を押したビット */
export const pickBits = (n: number): number => (n + 1) << PICK_SHIFT;
/** 自動操作や試験用。例: word('R', 'A') */
export function word(...keys: string[]): number {
  let w = 0;
  for (const k of keys) w |= { L: BTN.LEFT, R: BTN.RIGHT, U: BTN.UP, D: BTN.DOWN, A: BTN.A, B: BTN.B }[k] ?? 0;
  return w;
}

/** 次の入力がまだ届いていないときの見込み(通信が使う)。押しているボタンと指は「そのまま」とみなし、一瞬だけの物(一覧の番号)はくり返さない */
export const holdOn = (w: number): number => w & ((1 << PICK_SHIFT) - 1);
/** 押した・離したの境目か、一瞬だけの物が入っているか(通信が、まとめて捨ててはいけない入力を見分ける) */
export const isEdge = (w: number, was: number): boolean => ((w ^ was) & BUTTONS) !== 0 || (w >>> PICK_SHIFT !== 0 && w >>> PICK_SHIFT !== was >>> PICK_SHIFT);
