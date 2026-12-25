// 盤面の上に置くボタンや札。描くのと同時に、押せる場所として登録する。座標は盤面(540x600)
import { SEAT_COL, drawFace } from '../art/hero.ts';
import type { HeroMood } from '../art/hero.ts';
import { PAL, fade } from '../art/ink.ts';
import { panel, text } from '../art/ui.ts';
import type { Seat } from '../core/types.ts';
import type { Hit, Touch } from './touch.ts';

export type C2D = CanvasRenderingContext2D;
export interface BtnOpt {
  color?: string;
  dark?: string;
  size?: number;
  sub?: string;
  /** 押してほしいとき、ゆっくり脈を打つ */
  hot?: boolean;
  off?: boolean;
  /** 押したあと(返事ずみ) */
  done?: boolean;
  /** 画面の座標(CSS px)で置く */
  screen?: boolean;
}
export class Ui {
  t = 0;
  private readonly touch: Touch;
  constructor(touch: Touch) {
    this.touch = touch;
  }
  /** 描き始めに呼ぶ。前の絵の押せる場所を捨てる */
  begin(t: number): void {
    this.t = t;
    this.touch.hits = [];
  }
  hit(key: string, x: number, y: number, w: number, h: number, go: () => void, screen = false): void {
    const pad = screen ? 6 : 8; // 指は太いので、絵より少し広く受ける
    const it: Hit = { key, x: x - pad, y: y - pad, w: w + pad * 2, h: h + pad * 2, onBoard: !screen, go };
    this.touch.hits.push(it);
  }
  /** いま指が乗っているか */
  down(key: string): boolean {
    return this.touch.pressing === key;
  }
  /** 紙のボタン。go が無ければ、押せない札になる */
  button(c: C2D, key: string, s: string, x: number, y: number, w: number, h: number, go: (() => void) | null, o: BtnOpt = {}): void {
    const down = go && !o.off && this.down(key) ? 1 : 0;
    if (go && !o.off) this.hit(key, x, y, w, h, go, o.screen);
    const face = o.off ? PAL.stoneL : o.done ? PAL.leafL : (o.color ?? PAL.paper);
    const side = o.off ? PAL.stoneD : o.done ? PAL.leafD : (o.dark ?? PAL.paperX);
    const light = o.color ? PAL.paperL : PAL.ink;
    const z = o.hot && !down ? 1 + 0.018 * (0.5 + 0.5 * Math.sin(this.t * 5)) : 1;
    const lift = Math.min(7, h * 0.11);
    const r = Math.min(16, h * 0.28);
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.scale(z, z);
    c.lineJoin = 'round';
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.roundRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + lift + 6, r + 3);
    c.fill();
    c.fillStyle = side;
    c.beginPath();
    c.roundRect(-w / 2, -h / 2 + lift, w, h, r);
    c.fill();
    c.translate(0, down * lift);
    c.fillStyle = face;
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, r);
    c.fill();
    c.strokeStyle = fade(PAL.white, 0.55);
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, Math.max(3, r - 4));
    c.stroke();
    const size = o.size ?? Math.min(30, h * 0.44);
    const ink = o.off ? PAL.stoneD : o.done ? PAL.ink : light;
    const edge = light === PAL.paperL && !o.off && !o.done ? { stroke: o.dark ?? PAL.ink, strokeW: Math.max(2.5, size * 0.12) } : {};
    text(c, s, 0, o.sub ? -size * 0.36 : 1, { size, font: 'head', align: 'center', base: 'middle', color: ink, max: w - 22, ...edge });
    if (o.sub) text(c, o.sub, 0, size * 0.74, { size: Math.max(12, size * 0.6), align: 'center', base: 'middle', color: ink, weight: 800, max: w - 20 });
    c.restore();
  }
}

/** 席の顔。丸い台紙つき。off=薄く */
export function chip(c: C2D, seat: number, x: number, y: number, r: number, o: { mood?: HeroMood; ring?: string; off?: boolean; check?: boolean } = {}): void {
  c.save();
  if (o.off) c.globalAlpha *= 0.42;
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(x, y, r + 3, 0, 7);
  c.fill();
  c.fillStyle = o.ring ?? SEAT_COL[seat as Seat].light;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
  drawFace(c, seat as Seat, x, y + r * 0.2, r * 0.66, o.mood ?? 'normal');
  c.restore();
  if (o.check) tick(c, x + r * 0.72, y + r * 0.62, r * 0.42);
}
/** 「すんだ」の印 */
export function tick(c: C2D, x: number, y: number, r: number): void {
  c.fillStyle = PAL.leafD;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = Math.max(2, r * 0.22);
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
  c.stroke();
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - r * 0.45, y + r * 0.02);
  c.lineTo(x - r * 0.1, y + r * 0.38);
  c.lineTo(x + r * 0.5, y - r * 0.34);
  c.stroke();
}
/** 見出しの札。中央に字 */
export function head(c: C2D, s: string, y: number, o: { size?: number; w?: number; sub?: string } = {}): void {
  const size = o.size ?? 32;
  const w = o.w ?? 460;
  panel(c, 270 - w / 2, y, w, size * 1.75, { kind: 'dark', r: 14 });
  text(c, s, 270, y + size * 0.9, { size, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: w - 36 });
}
