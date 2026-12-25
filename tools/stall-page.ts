// 屋台の試し撮り用のページ(tools/stall-shot.mjs が開く)。機械に遊ばせて、指定したフレームをスマホの形で並べる
import { drawHero } from '../src/art/hero.ts';
import { createParts } from '../src/art/parts.ts';
import { loadFonts } from '../src/art/ui.ts';
import { drawControls } from '../src/app/controls.ts';
import { makePad } from '../src/core/pad.ts';
import { clone } from '../src/core/state.ts';
import { BH, BTN, BW } from '../src/core/types.ts';
import type { Seat, View } from '../src/core/types.ts';
import { clearPops } from '../src/stalls/kit.ts';
import { stallOf } from '../src/stalls/index.ts';

const lcg = (seed: number): (() => number) => {
  let r = (seed * 7919 + 17) >>> 0;
  return () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
};
export interface ShotOpt { id: string; at: number[]; me: number; seed: number; lv: number[]; who: number[]; w: number; h: number; px: number; cols: number; icon?: boolean; demo?: boolean }
async function run(o: ShotOpt): Promise<string> {
  await loadFonts();
  await document.fonts.ready;
  document.body.innerHTML = '';
  document.body.style.cssText = 'margin:0;background:#333;display:grid;gap:6px;overflow:visible;height:auto;grid-template-columns:repeat(' + o.cols + ',' + o.w + 'px)';
  const d = stallOf(o.id)!;
  if (o.icon) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 240;
    cv.style.cssText = 'width:240px;height:240px;background:#e6cfa4';
    document.body.append(cv);
    const c = cv.getContext('2d')!;
    c.translate(120, 120);
    d.icon(c, 100, 1.2);
    return '札の絵';
  }
  const who = o.who;
  // --demo: 遊び方の見本(src/app/demo.ts)と、同じ種・同じ乱数・同じ腕前で進める
  let r7 = 7;
  if (o.demo) {
    const { seed = 1, from = 0, len = 420 } = d.demo ?? {};
    o = { ...o, seed, lv: [0, 1, 2, 3].map((i) => (i === o.me ? 2 : 1)), at: [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => Math.round(from + (len - 1) * k)), cols: 6 };
  }
  let s = d.init({ who: [...who], seed: o.seed, ...(o.demo ? { demo: true } : {}) });
  let prev = clone(s);
  const mem: any[] = [{}, {}, {}, {}];
  const r = o.demo ? (): number => (r7 = (Math.imul(r7, 1103515245) + 12345) >>> 0) / 4294967296 : lcg(o.seed * 3 + 1);
  let p = [0, 0, 0, 0];
  const parts = createParts();
  let shake = 0;
  const v: View = {
    c: null as any, w: BW, h: BH, px: (o.w / BW) * o.px, me: o.me as Seat, loud: false, bots: [true, true, true, true], time: 0, dt: 1 / 60, a: 1, parts,
    names: ['タビ', 'ミチ', 'ヅレ', 'ナサケ'], looks: [0, 1, 2, 3].map(() => ({ hat: 0, color: 0 })), shake: (n) => (shake = Math.max(shake, n)),
  };
  if (o.demo) v.demo = true;
  clearPops();
  const note: string[] = [];
  const scratch = document.createElement('canvas');
  scratch.width = BW;
  scratch.height = BH;
  const paint = (cv: HTMLCanvasElement, full: boolean): void => {
    const c = cv.getContext('2d')!;
    v.c = c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (!full) {
      d.draw(v, s, prev); // 粒や言葉の時間を進めるため、撮らないコマも描く
      return;
    }
    const k = (o.w / BW) * o.px;
    c.fillStyle = '#14121f';
    c.fillRect(0, 0, cv.width, cv.height);
    c.save();
    c.setTransform(k, 0, 0, k, 0, 0);
    c.beginPath();
    c.rect(0, 0, BW, BH);
    c.clip();
    d.draw(v, s, prev);
    c.restore();
    // 指の印(機械が触っている所)
    const q = makePad(p[o.me] ?? 0, 0);
    if (q.touch) {
      c.setTransform(k, 0, 0, k, 0, 0);
      c.strokeStyle = '#fff';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(q.tx, q.ty, 20, 0, 7);
      c.stroke();
    }
    c.setTransform(o.px, 0, 0, o.px, 0, 0);
    const top = (BH * o.w) / BW;
    drawControls(c, [{ x: 0, y: top, w: o.w, h: o.h - top }], { ctl: d.ctl, how: d.how, btn: d.btnOf?.(s, o.me) ?? d.btn }, { hot: d.hot?.(s, o.me), word: p[o.me] ?? 0, seat: o.me as Seat, t: v.time });
  };
  let f = 0;
  let over = '';
  for (const at of o.at) {
    while (f < at) {
      const out = d.result(s);
      if (out) {
        over = `終わり ${f} 順位 ${out.rank} 点 ${out.score} 一言 ${JSON.stringify(d.awards?.(s, out) ?? [])}`;
        break;
      }
      prev = s;
      s = clone(s);
      const w = [0, 1, 2, 3].map((i) => (who.includes(i) ? d.bot(s, i, mem[i], r, o.lv[i]) | 0 : 0));
      d.step(s, w.map((x, i) => makePad(x, p[i])), (n, x = 0, y = 0, a = 0, b = 0) => {
        v.c ??= scratch.getContext('2d')!;
        if (at - f < 150) d.onFx?.(v, n, x, y, a, b);
        if (note.length < 400) note.push(n);
      });
      p = w;
      f++;
      v.time += 1 / 60;
      parts.update(1 / 60);
      if (at - f < 100 && at - f > 0) paint(scratch, false);
    }
    const cv = document.createElement('canvas');
    cv.width = Math.round(o.w * o.px);
    cv.height = Math.round(o.h * o.px);
    cv.style.cssText = `width:${o.w}px;height:${o.h}px`;
    document.body.append(cv);
    paint(cv, true);
    const c = cv.getContext('2d')!;
    c.setTransform(o.px, 0, 0, o.px, 0, 0);
    c.fillStyle = 'rgba(0,0,0,.6)';
    c.fillRect(o.w - 62, o.h - 18, 62, 18);
    c.fillStyle = '#fff';
    c.font = '12px sans-serif';
    c.fillText(`${f}f`, o.w - 56, o.h - 5);
    if (over) break;
  }
  void drawHero;
  void BTN;
  const count = new Map<string, number>();
  for (const n of note) count.set(n, (count.get(n) ?? 0) + 1);
  return `${over || 'まだ途中 ' + f}\n出来事: ${[...count].map(([n, k]) => `${n}×${k}`).join(' ')}`;
}
(window as any).shot = run;
