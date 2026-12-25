// 描いた絵が、ブラウザに消されることへの備え。
// 機械によっては、GPU の立て直しで、それまでに描いた canvas が全部まっさらになる(顔・札・背景だけが抜けて、画面が黒くなったり、ちらついたりする)。
// 消えたら作り置きを捨てて描き直し、くり返す機械では、だんだん GPU に頼らない描き方へ替える。決めた描き方は、その機械で覚えておく。
//   0 … ふつう(速い)
//   1 … 作り置きの絵を CPU で描く。場面の変わり目に一度にたくさん描いても、GPU に負担がかからない
//   2 … 見せる画面も CPU で描く。GPU が落ちても、絵は消えない
import { calmBake } from '../art/ink.ts';

export type Level = 0 | 1 | 2;
const KEY = 'michizure-ennichi.calm';
/** 2人用の「ミチヅレ」で、同じことが起きた機械だという印(同じ場所に置かれたゲームなので読める) */
const OLD = 'michizure.calm';
const read = (k: string): number => {
  try {
    return Number(localStorage.getItem(k)) || 0;
  } catch {
    return 0; // 保存が使えない設定
  }
};
/** 指で触る機械か。パソコンは、はじめから 2 にする(絵が消えたりちらついたりしたのは、どれもパソコンだった。CPU だけでも十分に速い) */
const handheld = (): boolean => {
  try {
    return matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};
let level: Level = 0;
export const drawLevel = (): Level => level;
function use(n: number): void {
  level = Math.max(0, Math.min(2, n)) as Level;
  calmBake(level > 0);
}
// 画面を作る前に決まっていないと困るので、読み込んだときにすぐ決める
use(Math.max(read(KEY), read(OLD) ? 1 : 0, handheld() ? 0 : 2));
/** 1段、堅い描き方へ替えて覚える。戻り値: 替わったか */
export function firmer(to: Level = Math.min(2, level + 1) as Level): boolean {
  if (to <= level) return false;
  use(to);
  try {
    localStorage.setItem(KEY, String(level));
  } catch {
    // 覚えられなくても、今回の分は効いている
  }
  return true;
}
