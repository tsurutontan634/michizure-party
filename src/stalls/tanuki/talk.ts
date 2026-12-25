// 狸はだれだ: ひやかしのカラス。見えている絵だけをもとに、言いがかりをつける(お題や狸の席は、けっして見ない)
import { hash } from '../../art/ink.ts';
import { text, textWidth } from '../../art/ui.ts';
import { clamp } from '../../core/dmath.ts';
import type { View } from '../../core/types.ts';
import { PAL } from '../kit.ts';
import { INK, blank } from './board.ts';
import type { S } from './board.ts';
import type { C2D } from './brush.ts';
import { nameOf } from './who.ts';

const ANY = ['それ、食べ物か?', 'それ、生き物か?', '足が 生えてる?', '本気で 描いたか?', '画伯だ!', '目が 泳いでるぞ', 'なにかに 似てる…', 'どこが 頭だ?', '自信 あるか?', '説明 してみろ!'];
function remark(s: S, i: number, n: number): string {
  if (blank(s, i)) return '白紙じゃないか!';
  let l = 999;
  let r = 0;
  let t = 999;
  let b = 0;
  for (const q of s.$ink[i])
    for (let k = 0; k < q.length; k += 2) {
      l = Math.min(l, q[k]);
      r = Math.max(r, q[k]);
      t = Math.min(t, q[k + 1]);
      b = Math.max(b, q[k + 1]);
    }
  const list: string[] = [];
  if (r - l < 190 && b - t < 170) list.push('ちっちゃいな!');
  if (s.m[i] <= 2) list.push('もう 終わりか?');
  if (s.m[i] >= 12) list.push('描きすぎだろ!');
  if (s.n[i] > INK * 0.7) list.push('墨が もったいない!');
  if (r - l > (b - t) * 1.7) list.push('ほそ長いな…');
  if (b - t > (r - l) * 1.7) list.push('のっぽだな…');
  if (list.length && hash(s.salt, n + 40) < 0.6) return list[Math.floor(hash(s.salt, n + 50) * list.length)];
  return ANY[Math.floor(hash(s.salt, n * 7 + i) * ANY.length)];
}
function crow(c: C2D, x: number, y: number, open: number, hop: number): void {
  c.save();
  c.translate(x, y - hop);
  const body = (): void => {
    c.beginPath();
    c.moveTo(-22, 16);
    c.quadraticCurveTo(-26, -8, -6, -14);
    c.quadraticCurveTo(-4, -30, 12, -27);
    c.quadraticCurveTo(24, -24, 22, -10);
    c.quadraticCurveTo(22, 12, 2, 18);
    c.lineTo(-34, 24);
    c.closePath();
  };
  body();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = '#2d2a4a';
  c.fill();
  c.fillStyle = PAL.gold;
  c.beginPath();
  c.moveTo(20, -22);
  c.lineTo(40, -16 - open * 7);
  c.lineTo(21, -13);
  c.moveTo(20, -14);
  c.lineTo(37, -9 + open * 6);
  c.lineTo(18, -7);
  c.fill();
  c.fillStyle = PAL.white;
  c.beginPath();
  c.arc(12, -17, 5, 0, 7);
  c.fill();
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(13.5, -17, 2.4, 0, 7);
  c.fill();
  c.restore();
}
const EACH = 200;
export function heckle(v: View, s: S, t: number): void {
  if (s.fast || t < 50) return;
  const n = Math.floor((t - 50) / EACH);
  const p = t - 50 - n * EACH;
  // 毎回ちがう人に言う
  const i = (Math.floor(hash(s.salt, 3) * 4) + n * (s.salt % 2 ? 1 : 3)) % 4;
  const say = p < EACH - 40;
  const talk = say && p < 60 ? Math.abs(Math.sin(p * 0.35)) : 0;
  crow(v.c, 212, 574, talk, talk * 5);
  if (!say) return;
  const c = v.c;
  const line = `${nameOf(v, s, i)}! ${remark(s, i, n)}`;
  const k = clamp(p / 8, 0, 1) * clamp((EACH - 40 - p) / 8, 0, 1);
  const w = Math.min(268, textWidth(c, line, { size: 22 }) + 24);
  c.save();
  c.globalAlpha *= k;
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(264, 557, w, 38, 13);
  c.moveTo(267, 568);
  c.lineTo(254, 572);
  c.lineTo(267, 580);
  c.fill();
  text(c, line, 264 + w / 2, 577, { size: 22, align: 'center', base: 'middle', color: PAL.ink, max: w - 18 });
  c.restore();
}
