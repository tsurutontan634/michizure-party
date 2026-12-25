// 入力の記録と再生。端末どうしの計算がズレたときの調査と、ズレない盤面を作れているかの試験に使う。
import type { Fx, Sim } from '../core/types.ts';
import { clone, hashState } from '../core/state.ts';
import type { Row } from './packet.ts';

/** 開始の盤面と、確定した入力の列。JSON にして保存できる */
export interface Recording<W> {
  /** 開始の盤面番号 */
  frame: number;
  world: W;
  /** rows[i] は、盤面 frame + i を1つ進めたときの、4席ぶんの入力と指図 */
  rows: Row[];
}

/** 区切りの長さ(1分)。長く遊んでも記録が太り続けないよう、直近の2区切りだけ残す */
const SPAN = 3600;

export class Recorder<W> {
  private old: Recording<W> | null = null;
  private cur: Recording<W> | null = null;

  /** 盤面をもらい直した。前の記録とは続いていないので捨てる */
  start(frame: number, world: W): void {
    this.old = null;
    this.cur = { frame, world: clone(world), rows: [] };
  }
  /** 盤面 w を row で進める直前に呼ぶ */
  push(w: W, row: Row): void {
    const c = this.cur;
    if (!c) return;
    if (c.rows.length >= SPAN) {
      this.old = c;
      this.cur = { frame: c.frame + c.rows.length, world: clone(w), rows: [row] };
    } else c.rows.push(row);
  }
  get(): Recording<W> | null {
    const { old, cur } = this;
    if (!cur) return null;
    return { frame: (old ?? cur).frame, world: clone((old ?? cur).world), rows: [...(old?.rows ?? []), ...cur.rows] };
  }
}

const quiet: Fx = () => {};
const NONE: readonly [] = [];

/** 記録を頭から計算し直す。each は1フレーム進むたびに呼ばれる */
export function replay<W>(sim: Sim<W>, rec: Recording<W>, each?: (frame: number, w: W) => void): W {
  const w = clone(rec.world);
  rec.rows.forEach((r, i) => {
    sim.step(w, r.in, quiet, r.cues ?? NONE);
    each?.(rec.frame + i + 1, w);
  });
  return w;
}

/** 2つの盤面で中身が違う場所を、道順の形(例 .players[1].x: 3 / 4)で最大 max 個返す */
export function diffState(a: any, b: any, max = 8): string[] {
  const out: string[] = [];
  const show = (v: any): string => (JSON.stringify(v) ?? 'undefined').slice(0, 40);
  const walk = (p: any, q: any, at: string): void => {
    if (out.length >= max || Object.is(p, q) || (p === 0 && q === 0)) return;
    if (p === null || q === null || typeof p !== 'object' || typeof q !== 'object' || Array.isArray(p) !== Array.isArray(q)) {
      out.push(`${at || '(全体)'}: ${show(p)} / ${show(q)}`);
      return;
    }
    if (Array.isArray(p)) {
      if (p.length !== q.length) out.push(`${at}.length: ${p.length} / ${q.length}`);
      for (let i = 0; i < Math.min(p.length, q.length); i++) walk(p[i], q[i], `${at}[${i}]`);
      return;
    }
    const kp = Object.keys(p);
    const kq = Object.keys(q);
    for (const k of new Set([...kp, ...kq])) if (k[0] !== '$') walk(p[k], q[k], `${at}.${k}`);
    // 項目を足す順番が違っても照合値は変わる
    if (out.length === 0 && kp.join() !== kq.join()) out.push(`${at || '(全体)'}: 項目の順番が違う ${kp.join()} / ${kq.join()}`);
  };
  walk(a, b, '');
  return out;
}

/**
 * 1台だけで、わざと外れた先読みと計算し直しを繰り返し、まっすぐ計算した場合と同じになるかを確かめる。
 * 遊びを作る人が、通信なしで「ズレない盤面か」を試すためのもの。問題がなければ空の配列。
 * rows[i] は i フレーム目の4席ぶんの入力。
 */
export function rollbackTest<W>(sim: Sim<W>, world: W, rows: readonly (readonly number[])[], depth = 7): string[] {
  const straight = clone(world);
  let sure = clone(world); // 計算し直しの起点
  // 送り直し(文字列にして戻す)でも変わらないこと
  const sent = unpack<W>(pack(world));
  if (hashState(sent) !== hashState(world)) return ['文字列にすると中身が変わる: ' + diffState(world, sent).join(' , ')];
  for (let i = 0; i < rows.length; i++) {
    // ほかの人の入力が届く前の、外れた見込みでの先読み。ここで何をしても sure は汚れないはず
    const guess = clone(sure);
    for (let k = 0; k < depth; k++) sim.step(guess, rows[(i + k * 3) % rows.length], quiet, NONE);
    sim.step(straight, rows[i], quiet, NONE);
    sure = clone(sure);
    sim.step(sure, rows[i], quiet, NONE);
    if (hashState(straight) !== hashState(sure)) return [`${i + 1}フレーム目でズレた`, ...diffState(straight, sure)];
    sim.step(sent, rows[i], quiet, NONE);
    if (hashState(straight) !== hashState(sent)) return [`文字列で送った盤面が ${i + 1}フレーム目でズレた`, ...diffState(straight, sent)];
  }
  return [];
}

// ---- 盤面を文字列にして送る ----

/** JSON にすると変わってしまう値(-0, NaN, 無限, undefined)が入っているか */
function odd(v: any): boolean {
  if (typeof v === 'number') return v === 0 ? 1 / v < 0 : !Number.isFinite(v);
  if (v === undefined) return true;
  if (v === null || typeof v !== 'object') return false;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) if (odd(v[i])) return true;
    return false;
  }
  for (const k in v) if (odd(v[k])) return true;
  return false;
}
const MARK = '\u0001'; // 盤面の文字列には出てこない印
/** 盤面 → 文字列。受け取った側が、1ビットも違わない盤面を作れる。改行は含まない */
export function pack(w: unknown): string {
  if (!odd(w)) return JSON.stringify(w);
  return JSON.stringify(w, (_, v) => (typeof v === 'number' && (v === 0 ? 1 / v < 0 : !Number.isFinite(v)) ? MARK + (v === 0 ? '-0' : String(v)) : v === undefined ? MARK : v));
}
export function unpack<W>(s: string): W {
  if (!s.includes('\\u0001')) return JSON.parse(s);
  const fix = (v: any): any => {
    if (typeof v === 'string' && v[0] === MARK) return v.length > 1 ? Number(v.slice(1)) : undefined;
    if (v !== null && typeof v === 'object') for (const k in v) v[k] = fix(v[k]);
    return v;
  };
  return fix(JSON.parse(s));
}
