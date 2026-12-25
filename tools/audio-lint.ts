// 曲の譜面を、鳴らさずに音楽の決まりで点検する。耳の代わりに数で見るための道具。
// 見ていること: 旋律の音域と跳躍、強い拍で和音に合っているか、半音でぶつかる長さ、同じリズムのくり返し(覚えやすさ)。
import { isDrum } from '../src/audio/score.ts';
import type { Ev, Score } from '../src/audio/score.ts';

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const nm = (m: number): string => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

export interface Lint {
  id: string;
  seconds: number;
  loopSeconds: number;
  bars: number;
  sections: string;
  /** 主旋律 */
  lo: number;
  hi: number;
  perSec: number;
  /** 強い拍の音が和音の中にある割合 */
  fit: number;
  /** 隣の音へ1オクターブを超えて跳ぶ回数 */
  leaps: number;
  /** 半音でぶつかっている時間の割合 */
  clash: number;
  /** 小節のリズムのうち、曲の中で2回以上出てくる割合 */
  repeat: number;
  /** 旋律(高さとリズム)がまったく同じ小節の割合 */
  same: number;
  warn: string[];
}

/** 余韻の長さの目安(秒)。ぶつかりを調べるときに使う */
const RING: Record<string, number> = { koto: 0.7, tekkin: 0.8, syami: 0.3, futo: 0.3, mokkin: 0.2, dorei: 0.25 };

export function lint(s: Score): Lint {
  const { def } = s;
  const spb = 60 / def.bpm;
  const per = def.beats;
  const leadIdx = new Set(def.lead.map((n) => s.parts.indexOf(n)));
  if (leadIdx.has(-1)) throw new Error(`${def.id}: lead に無いパートがある`);
  const lead = s.evs.filter((e) => leadIdx.has(e.p) && e.m > 0);
  const warn: string[] = [];
  const at = (b: number): string => {
    const x = s.secs.find((c) => b < c.b1 - 1e-6) ?? s.secs[s.secs.length - 1];
    return `${x.name}(${s.secs.indexOf(x)})の${Math.floor((b - x.b0) / per) + 1}小節${(((b - x.b0) % per) + 1).toFixed(2)}拍`;
  };
  // 旋律は高い方の1本として見る
  const line: Ev[] = [];
  for (const e of lead) {
    const last = line[line.length - 1];
    if (last && Math.abs(last.b - e.b) < 0.02) {
      if (e.m > last.m) line[line.length - 1] = e;
    } else line.push(e);
  }
  const ms = line.map((e) => e.m);
  const chordAt = (b: number) => s.chords.find((c) => b >= c.b0 - 0.02 && b < c.b1 - 0.02);
  let ok = 0;
  let all = 0;
  const miss = new Map<string, number>();
  for (const e of line) {
    const onBeat = Math.abs(e.b - Math.round(e.b)) < 0.02;
    if (!onBeat || e.d < 0.45) continue;
    const c = chordAt(e.b);
    if (!c) continue;
    all += e.d;
    if (c.pcs.includes(e.m % 12)) ok += e.d;
    else miss.set(`${at(e.b)} ${nm(e.m)} / ${c.name}`, e.d);
  }
  let leaps = 0;
  for (const p of leadIdx) {
    const one = lead.filter((e) => e.p === p);
    for (let i = 1; i < one.length; i++) {
      const gap = one[i].b - (one[i - 1].b + one[i - 1].d);
      if (gap < 0.3 && Math.abs(one[i].m - one[i - 1].m) > 12) {
        leaps++;
        warn.push(`跳びすぎ ${at(one[i].b)} ${nm(one[i - 1].m)}→${nm(one[i].m)}`);
      }
    }
  }
  // 半音のぶつかり(短2度・長7度・短9度)。低い方の音量も考えて重みをつける
  const pit = s.evs
    .filter((e) => e.m > 0 && !isDrum(def.parts[s.parts[e.p]].i))
    .map((e) => {
      const pd = def.parts[s.parts[e.p]];
      const ring = pd.s === undefined && !e.a.includes("'") ? RING[pd.i] : 0;
      const d = ring ? Math.min(ring / spb, Math.max(e.d, ring / spb)) : e.d;
      return { b: e.b, e: e.b + d, m: e.m, v: pd.v * e.v, p: e.p };
    });
  let clash = 0;
  const bad = new Map<string, number>();
  for (let i = 0; i < pit.length; i++)
    for (let j = i + 1; j < pit.length && pit[j].b < pit[i].e; j++) {
      const iv = Math.abs(pit[i].m - pit[j].m);
      const ic = iv % 12;
      if ((ic === 1 && iv < 14) || (ic === 11 && iv < 12)) {
        const ov = Math.min(pit[i].e, pit[j].e) - pit[j].b;
        const w = Math.min(pit[i].v, pit[j].v) / 0.5;
        const x = ov * Math.min(1, w);
        clash += x;
        const k = `${at(pit[j].b)} ${s.parts[pit[i].p]}:${nm(pit[i].m)} × ${s.parts[pit[j].p]}:${nm(pit[j].m)}`;
        if (ov > 0.4) bad.set(k, x);
      }
    }
  // 小節ごとの形
  const bars = Math.round(s.beats / per);
  const rh: string[] = [];
  const full: string[] = [];
  for (let i = 0; i < bars; i++) {
    const es = line.filter((e) => e.b >= i * per - 0.02 && e.b < (i + 1) * per - 0.02);
    if (!es.length) continue;
    const r = es.map((e) => `${(e.b - i * per).toFixed(2)}`).join(',');
    rh.push(r);
    const key = s.secs.find((c) => i * per < c.b1 - 1e-6)!.key;
    full.push(es.map((e) => `${(e.b - i * per).toFixed(2)}/${e.m - key}`).join(','));
  }
  const rate = (xs: string[]): number => {
    const c = new Map<string, number>();
    for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
    let n = 0;
    for (const v of c.values()) if (v > 1) n += v;
    return n / Math.max(1, xs.length);
  };
  const top = (m: Map<string, number>, n: number): string[] => {
    const seen = new Set<string>();
    const o: string[] = [];
    for (const [k] of [...m].sort((a, b) => b[1] - a[1])) {
      const kk = k.replace(/\(\d+\)/, '');
      if (seen.has(kk)) continue;
      seen.add(kk);
      o.push(k);
      if (o.length >= n) break;
    }
    return o;
  };
  for (const x of top(miss, 12)) warn.push(`和音の外 ${x}`);
  for (const x of top(bad, 12)) warn.push(`半音 ${x}`);
  const soundT = line.reduce((a, e) => a + e.d, 0) * spb;
  return {
    id: def.id,
    seconds: s.beats * spb,
    loopSeconds: (s.beats - s.loopB) * spb,
    bars,
    sections: s.secs.map((x) => x.name).join(''),
    lo: Math.min(...ms),
    hi: Math.max(...ms),
    perSec: line.length / soundT,
    fit: ok / Math.max(1e-6, all),
    leaps,
    clash: clash / s.beats,
    repeat: rate(rh),
    same: rate(full),
    warn,
  };
}
export function lintLine(l: Lint): string {
  return (
    `${l.id.padEnd(11)} ${l.seconds.toFixed(0).padStart(4)}秒(周期${l.loopSeconds.toFixed(0)}) ${String(l.bars).padStart(3)}小節 ${l.sections.padEnd(12)} ` +
    `音域${nm(l.lo)}〜${nm(l.hi)}(${l.hi - l.lo}) ${l.perSec.toFixed(1)}音/秒 和音${(l.fit * 100).toFixed(0)}% 跳躍${l.leaps} 半音${(l.clash * 100).toFixed(1)}% ` +
    `リズム反復${(l.repeat * 100).toFixed(0)}% 旋律反復${(l.same * 100).toFixed(0)}%`
  );
}
