// 指で押す場所。絵と当たりの判定を同じ所に書いて、ずれないようにする。座標は CSS px、画面の左上から。
// 縦持ちなら盤面の下の1か所(areas[0])、横持ちなら盤面の両脇(areas[0]=左 areas[1]=右)
import { SEAT_COL } from '../art/hero.ts';
import { PAL, fade } from '../art/ink.ts';
import { text, touchButton, wrapText } from '../art/ui.ts';
import { BTN } from '../core/types.ts';
import type { Seat } from '../core/types.ts';
import type { Ctl, Stall } from '../stalls/index.ts';
import type { Box } from './stage.ts';

type C2D = CanvasRenderingContext2D;
/** 十字の棒: 指を置いた所が中心になる */
export interface Stick { x0: number; y0: number; x: number; y: number }
const DEAD = 9;
/** 棒の傾きを、上下左右のビットに直す(8方向) */
export function stickBits(s: Stick | null): number {
  if (!s) return 0;
  const dx = s.x - s.x0;
  const dy = s.y - s.y0;
  const d = Math.hypot(dx, dy);
  if (d < DEAD) return 0;
  const [u, v] = [dx / d, dy / d];
  return (u > 0.38 ? BTN.RIGHT : u < -0.38 ? BTN.LEFT : 0) | (v > 0.38 ? BTN.DOWN : v < -0.38 ? BTN.UP : 0);
}

/** 指が押している所のビット。'stick' は十字の棒を動かす指。board は盤面の場所 */
export function zoneOf(ctl: Ctl, x: number, y: number, areas: readonly Box[], board: Box): number | 'stick' {
  if (ctl === 'touch') return 0;
  if (ctl === 'jump') return BTN.A; // どこを押してもよい
  if (areas.length > 1) {
    // 横持ち。盤面のふちへ少しはみ出した親指も受ける
    const left = x < board.x + 34;
    if (!left && x < board.x + board.w - 34) return 0;
    if (!left) return BTN.A;
    if (ctl === 'two') return BTN.B;
    if (ctl === 'xy') return 'stick';
    return x < areas[0].x + areas[0].w * 0.5 ? BTN.LEFT : BTN.RIGHT;
  }
  const a = areas[0];
  if (y < a.y - 14) return 0;
  const u = (x - a.x) / a.w;
  if (ctl === 'move') return u < 0.285 ? BTN.LEFT : u < 0.585 ? BTN.RIGHT : BTN.A;
  if (ctl === 'xy') return u < 0.585 ? 'stick' : BTN.A;
  return u < 0.5 ? BTN.B : BTN.A;
}

export interface PadLook {
  /** 今押しているビット */
  word: number;
  seat: Seat | -1;
  t: number;
  stick?: Stick | null;
  /** 「ここを押して」と光らせるビット */
  hot?: number;
  /** 使えないとき */
  off?: boolean;
}
/** 設定のボタン(≡)の置き場所。操作の場所の左上から */
export const MENU = { x: 8, y: 7, w: 38, h: 26 };

export function drawControls(c: C2D, areas: readonly Box[], d: Pick<Stall, 'ctl' | 'btn' | 'how'>, o: PadLook): void {
  const seat = o.seat < 0 ? undefined : (o.seat as Seat);
  const pulse = 0.5 + 0.5 * Math.sin(o.t * 6);
  const wide = areas.length > 1;
  const L = areas[0];
  const R = areas[wide ? 1 : 0];
  /** 場所 a の中の割合 u に、半径 r のボタンを置く */
  const put = (a: Box, u: number, r: number, bit: number, kind: 'left' | 'right' | 'jump' | 'act', label?: string): void =>
    touchButton(c, a.x + a.w * u, cy, r, kind, { seat, off: o.off, press: o.word & bit ? 1 : 0, hot: (o.hot ?? 0) & bit ? pulse : 0, label });
  const small = Math.min(43, wide ? L.w * 0.2 : L.w * 0.112, L.h * 0.3);
  const big = Math.min(58, wide ? R.w * 0.33 : L.w * 0.145, L.h * 0.37);
  const pair = Math.min(66, wide ? L.w * 0.36 : L.w * 0.17, L.h * 0.4);
  // 縦持ちの背の低い機種では、左上の設定のボタンと左の丸が重ならない所まで下げる(下は切れない所まで)
  const [near, tall] = d.ctl === 'move' ? [small, big] : d.ctl === 'two' ? [pair, pair] : [0, big];
  const cy = wide ? L.y + L.h * 0.62 : L.y + Math.min(Math.max(Math.min(L.h * 0.5, L.h - 62), near ? MENU.y + MENU.h + 10 + near : 0), L.h - tall * 1.13 - 1);
  const jump = (a: Box, u: number, r: number): void => put(a, u, r, BTN.A, d.btn?.A ? 'act' : 'jump', d.btn?.A);
  switch (d.ctl) {
    case 'move':
      put(L, wide ? 0.26 : 0.15, small, BTN.LEFT, 'left');
      put(L, wide ? 0.74 : 0.42, small, BTN.RIGHT, 'right');
      jump(R, wide ? 0.5 : 0.8, big);
      break;
    case 'xy': {
      const r = Math.min(62, wide ? L.w * 0.36 : L.w * 0.16, L.h * 0.4);
      const s = o.stick;
      drawStick(c, s ? s.x0 : L.x + L.w * (wide ? 0.5 : 0.28), s ? s.y0 : cy, r, o, seat);
      jump(R, wide ? 0.5 : 0.8, big);
      break;
    }
    case 'two': {
      put(L, wide ? 0.5 : 0.26, pair, BTN.B, 'act', d.btn?.B ?? 'B');
      jump(R, wide ? 0.5 : 0.74, pair);
      break;
    }
    case 'jump':
      if (wide) jump(L, 0.5, Math.min(66, L.w * 0.38)), jump(R, 0.5, Math.min(66, R.w * 0.38));
      else jump(L, 0.5, Math.min(74, L.h * 0.4));
      break;
    default: {
      const w = L.w - 24;
      const size = wide ? 15 : 17;
      const ls = d.how ? wrapText(c, d.how, w, size, { weight: 800 }) : [];
      const x = L.x + L.w / 2;
      text(c, wide ? '絵を指でさわる' : '上の絵を、指でさわる', x, cy - (d.how ? 26 : 0), { size: d.how ? 14 : 18, align: 'center', base: 'middle', color: fade(PAL.paperL, 0.7), max: w });
      ls.forEach((s, i) => text(c, s, x, cy + i * size * 1.5, { size, weight: 800, align: 'center', base: 'middle', color: PAL.goldL, max: w }));
    }
  }
}
function drawStick(c: C2D, x: number, y: number, r: number, o: PadLook, seat: Seat | undefined): void {
  c.save();
  c.fillStyle = fade(PAL.paperL, 0.1);
  c.strokeStyle = fade(PAL.paperL, 0.5);
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  [BTN.RIGHT, BTN.DOWN, BTN.LEFT, BTN.UP].forEach((bit, k) => {
    const a = (k * Math.PI) / 2;
    c.save();
    c.translate(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74);
    c.rotate(a);
    c.fillStyle = o.word & bit ? PAL.gold : fade(PAL.paperL, 0.75);
    c.beginPath();
    c.moveTo(-6, -9);
    c.lineTo(8, 0);
    c.lineTo(-6, 9);
    c.closePath();
    c.fill();
    c.restore();
  });
  const dx = o.stick ? o.stick.x - o.stick.x0 : 0;
  const dy = o.stick ? o.stick.y - o.stick.y0 : 0;
  const l = Math.hypot(dx, dy) || 1;
  const m = Math.min(l, r * 0.5);
  c.fillStyle = seat === undefined ? PAL.indigoL : SEAT_COL[seat].base;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(x + (dx / l) * m, y + (dy / l) * m, r * 0.42, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
}
