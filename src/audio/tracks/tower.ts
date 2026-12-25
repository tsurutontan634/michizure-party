import type { FormItem, TrackDef } from '../score.ts';

// 無限塔: 8小節ごとに全音ずつ高くなり、6回で1オクターブ上がる。
// 高い声(hi)をだんだん弱く、1オクターブ下の声(lo)をだんだん強くしておくと、
// 6回目の次に最初へ戻っても高さがつながって聞こえる。いつまでも上り続ける階段。
const step = (n: number, more: Partial<FormItem> = {}): FormItem => {
  const u = n / 6;
  const hi = Math.sqrt(1 - u);
  const lo = Math.sqrt(u);
  return {
    s: 'A',
    key: n * 2,
    to: { mel: ['hi', 'lo'], arp: ['arpHi', 'arpLo'], bass: ['bassHi', 'bassLo'] },
    vol: { hi, lo, arpHi: hi, arpLo: lo, bassHi: hi, bassLo: lo },
    ...more,
  };
};
export const tower: TrackDef = {
  id: 'tower',
  bpm: 132,
  beats: 4,
  div: 4,
  key: -5,
  gain: 0,
  lead: ['hi', 'lo'],
  parts: {
    hi: { i: 'syami', v: 1.05, p: 0.08, r: 0.25 },
    lo: { i: 'syami', v: 1.05, p: -0.08, r: 0.25, o: -12 },
    arpHi: { i: 'tekkin', v: 0.42, p: 0.4, r: 0.35 },
    arpLo: { i: 'tekkin', v: 0.42, p: -0.4, r: 0.35, o: -12 },
    bassHi: { i: 'bass', v: 0.7, s: 0.9, o: 12 },
    bassLo: { i: 'bass', v: 0.7, s: 0.9 },
    fue: { i: 'fue', v: 0.62, p: 0.05, r: 0.45, t: [0.35, 0.75] },
    oo: { i: 'oo', v: 0.95, r: 0.2 },
    shime: { i: 'shime', v: 0.38, p: -0.12, r: 0.1 },
    shime2: { i: 'shime', v: 0.3, p: 0.25, r: 0.1, t: [0.2, 0.55] },
    kane: { i: 'kane', v: 0.2, p: 0.45, r: 0.15, t: [0.45, 0.8] },
    clap: { i: 'clap', v: 0.34, p: 0.15, r: 0.2, t: [0.6, 0.95] },
    sho: { i: 'sho', v: 0.13, r: 0.5 },
  },
  sec: {
    A: {
      bars: 8,
      ch: 'C9 | Am7 | Gs | Gs | Am7 | C9 | F6 C9 | Gs',
      p: {
        mel: `c5:4 e5:2 g5 a5:4 g5 | e5:4 g5:2 a5 c6:8 | d5:4 g5:2 a5 c6:4 a5 | g5:4 a5:2 c6 d6:8
            | e5:4 g5:2 a5 c6:4 a5 | g5:4 a5:2 c6 e6:8 | d6:4 c6:2 a5 g5:4 a5 | g5:8 d5:2 e5 g5 a5`,
        arp: '@c5 1.2.3.4.5.4.3.2.',
        bass: '#c2 1..1..1.1..1..5.',
        oo: 'X.......X..x.... | % | % | X.......X..x..x. | X.......X..x.... | % | X...X...X...X... | X...X...X.x.XxXx',
        shime: 'x.o.x.o.x.o.x.oo',
        shime2: '..oo..oo..oo..oo',
        kane: 'x.k.x.kkx.k.x.kk',
        clap: '....x.......x...',
        sho: '@g4 *...............',
        fue: `r:16 | r:8 e5:4 g5 | r:16 | r:8 g5:4 a5 | r:16 | r:8 c6:4 e6 | a5:8 e5 | d5:16`,
      },
    },
  },
  form: [step(0), step(1), step(2), step(3), step(4), step(5)],
  loop: 0,
};
