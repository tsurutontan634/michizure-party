// 遊び方の見本。本物の盤面を、この端末の中だけで機械に遊ばせて見せる(通信には乗らない)
import { createParts } from '../art/parts.ts';
import { makePad } from '../core/pad.ts';
import { clone } from '../core/state.ts';
import { BH, BW, FPS } from '../core/types.ts';
import type { Look, View } from '../core/types.ts';
import { stallOf } from '../stalls/index.ts';
import type { Stall } from '../stalls/index.ts';

const NOFX = (): void => {};
export class Demo {
  readonly id: string;
  readonly d: Stall;
  /** 見本の中の「あなた」が、いま押しているボタン(下の操作の場所を光らせる) */
  word = 0;
  private readonly who: number[];
  private readonly me: number;
  private s: any;
  private prev: any;
  private mem: any[] = [];
  private p = [0, 0, 0, 0];
  private f = 0;
  private r = 1;
  private acc = 0;
  private readonly v: View;
  private readonly from: number;
  private readonly len: number;

  constructor(id: string, me: number, who: readonly number[], names: string[], looks: Look[]) {
    this.id = id;
    this.d = stallOf(id)!;
    this.who = who.length > 1 ? [...who] : [0, 1, 2, 3];
    this.me = this.who.includes(me) ? me : this.who[0];
    this.from = this.d.demo?.from ?? 0;
    this.len = this.d.demo?.len ?? 420;
    this.v = {
      c: null as unknown as CanvasRenderingContext2D, w: BW, h: BH, px: 1, me: this.me as View['me'], demo: true, loud: false, bots: [true, true, true, true],
      time: 0, dt: 1 / 60, a: 1, parts: createParts(), names, looks, shake: () => {},
    };
    this.reset();
  }
  private reset(): void {
    this.s = this.d.init({ who: [...this.who], seed: this.d.demo?.seed ?? 1, demo: true });
    this.prev = this.s;
    this.mem = [{}, {}, {}, {}];
    this.p = [0, 0, 0, 0];
    this.f = 0;
    this.r = 7;
    this.v.parts.clear();
  }
  private rnd = (): number => (this.r = (Math.imul(this.r, 1103515245) + 12345) >>> 0) / 4294967296;
  private step(show: boolean): void {
    this.prev = this.s;
    this.s = show ? clone(this.s) : this.s;
    const w = this.p.map((_, i) => (this.who.includes(i) ? this.d.bot(this.s, i, this.mem[i], this.rnd, i === this.me ? 2 : 1) | 0 : 0));
    this.d.step(this.s, w.map((x, i) => makePad(x, this.p[i])), show ? (n, x = 0, y = 0, a = 0, b = 0) => this.d.onFx?.(this.v, n, x, y, a, b) : NOFX);
    this.p = w;
    this.word = w[this.me];
    this.f++;
  }
  /** dt 秒ぶん進める。始めは、見せたい場面まで、何コマかに分けて早送りする */
  tick(dt: number): void {
    const t0 = performance.now();
    while (this.f < this.from && performance.now() - t0 < 8) this.step(false);
    if (this.f < this.from) return;
    this.v.dt = dt;
    this.v.time += dt;
    this.v.parts.update(dt);
    this.acc = Math.min(this.acc + dt * FPS, 6);
    while (this.acc >= 1) {
      this.acc--;
      if (this.f >= this.from + this.len || this.d.result(this.s)) this.reset();
      if (this.f >= this.from) this.step(true);
      else break;
    }
    this.v.a = Math.min(1, this.acc);
  }
  get btn(): { A?: string; B?: string } | undefined {
    return this.d.btnOf?.(this.s, this.me) ?? this.d.btn;
  }
  get ready(): boolean {
    return this.f >= this.from;
  }
  /** (x,y) を左上に、幅 w で描く。px は、盤面の座標の1が何画素か */
  draw(c: CanvasRenderingContext2D, x: number, y: number, w: number, px: number): void {
    const k = w / BW;
    c.save();
    c.beginPath();
    c.rect(x, y, w, BH * k);
    c.clip();
    c.translate(x, y);
    c.scale(k, k);
    this.v.c = c;
    this.v.px = px * k;
    if (this.ready) this.d.draw(this.v, this.s, this.prev);
    // 盤面をさわる屋台では、指の印を出す
    const q = makePad(this.word, 0);
    if (this.d.ctl === 'touch' && q.touch) finger(c, q.tx, q.ty);
    c.restore();
  }
}
/** 見本で動く指 */
function finger(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.35);
  c.lineJoin = 'round';
  c.fillStyle = '#fff4dd';
  c.strokeStyle = '#2b1d2e';
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(-15, -6, 30, 92, 15);
  c.fill();
  c.stroke();
  c.fillStyle = '#ff9eb0';
  c.beginPath();
  c.roundRect(-9, -1, 18, 20, 8);
  c.fill();
  c.restore();
}
