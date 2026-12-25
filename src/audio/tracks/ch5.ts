import type { TrackDef } from '../score.ts';

// 5章 磁: 機械の拍子。右の声(N・朱)と左の声(S・青緑)が、鏡のように逆へ動く。
// 近づいて同じ音に「くっつき」、次の頭で上下に「弾ける」。音階の中で対称に動かすので、いつも澄んで重なる。
export const ch5: TrackDef = {
  id: 'ch5',
  bpm: 126,
  beats: 4,
  div: 4,
  key: 3,
  scale: [0, 4, 5, 9, 11],
  gain: 0,
  lead: ['n'],
  parts: {
    n: { i: 'lead', v: 0.9, p: 0.45, r: 0.2 },
    s: { i: 'lead', v: 0.72, p: -0.45, r: 0.2 },
    bass: { i: 'pulse', v: 0.78 },
    syami: { i: 'syami', v: 0.5, p: -0.15, r: 0.15, t: [0.2, 0.6] },
    oo: { i: 'oo', v: 0.9, r: 0.08 },
    metal: { i: 'metal', v: 0.36, p: 0.2, r: 0.3 },
    steam: { i: 'steam', v: 0.3, p: -0.3, r: 0.15 },
    shime: { i: 'shime', v: 0.26, p: 0.15, r: 0.05, t: [0.3, 0.7] },
    clap: { i: 'clap', v: 0.34, r: 0.2, t: [0.5, 0.9] },
    sho: { i: 'sho', v: 0.13, r: 0.4 },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'A5 | A5 | A5 | E5',
      p: {
        bass: '#a1 1..1..1.1.1.5.1.',
        oo: 'X...x...X...x...',
        metal: '....x..k....x... | ....x..k....x.k.',
        steam: 'k.k.k.k.k.k.k.k. | k.k.k.k.k.k.x...',
        n: 'r:16 | r | r | r:8 e4:2 a4 b4 e5',
        s: 'r:16 | r | r | r:8 b4:2 a4 e4 b3',
      },
    },
    A: {
      bars: 8,
      ch: 'Am | Am F | E5:3 F:1 | E5 Am | F E5 | F Am | E5 | Am',
      p: {
        n: `e5:3 e5 c5:2 b4:4 r | c5:3 c5 b4:2 a4:4 r | b4:3 c5 e5:2 f5:4 e5 | e5:2' r e5' r a4:4 r
          | a5:3 a5 f5:2 e5:4 r | f5:3 f5 e5:2 c5:4 r | e5:2 f5 e5 c5 b4 c5 b4 e4 | a4:4 r a5:2' a5' a5:4`,
        s: `b3:3 b3 c4:2 e4:4 r | c4:3 c4 e4:2 f4:4 r | e4:3 c4 b3:2 a3:4 b3 | b3:2' r b3' r a4:4 r
          | f3:3 f3 a3:2 b3:4 r | a3:3 a3 b3:2 c4:4 r | b3:2 a3 b3 c4 e4 c4 e4 b4 | a4:4 r a3:2' a3' a3:4`,
        bass: '#a1 1..1..1.1.1.5.1.',
        syami: '@a3 1.2.3.2.1.2.3.2.',
        oo: 'X...x...X...x...',
        metal: '....x..k....x... | ....x..k....x.k.',
        steam: 'k.k.k.k.k.k.k.k. | k.k.k.k.k.k.x...',
        shime: 'x.oox.oox.oox.oo',
        clap: '....x.......x...',
      },
    },
    // 交互に引き合う。1小節ずつ右、左
    B: {
      bars: 8,
      ch: 'F | E5 | Am | E5 | F | Am | E5 | E5',
      p: {
        n: `a5:6 f5:2 a5:4 c6 | b5:8 r | r:16 | r
          | a5:6 f5:2 a5:4 c6 | e6:8 r | b5:4 c6:2 b5 a5:4 f5 | e5:12 r:4`,
        s: `r:16 | r | c4:6 a3:2 c4:4 e4 | b3:8 r
          | f3:6 a3:2 f3:4 c4 | a3:8 r | e4:4 c4:2 e4 f4:4 a4 | b4:12 r:4`,
        bass: '#a1 1.1.1.1.1.1.1.1.',
        syami: '@a3 1.2.3.2.1.2.3.2.',
        sho: '@a4 *...............',
        oo: 'X.......X.......',
        metal: '........x......k',
        steam: 'k.k.k.k.k.k.k.k.',
        shime: 'x.oox.oox.oox.oo',
        clap: '....x.......x...',
      },
    },
    // 部品だけが残って、組み上がっていく
    C: {
      bars: 8,
      ch: 'Am | Am | F | E5 | Am | Am | F | E5',
      p: {
        bass: '#a1 1..1..1.1.1.5.1.',
        metal: 'x..x..k.x..x..k. | % | % | x..x..k.L.......',
        steam: 'k...k...k...k... | k...k...k...x...',
        oo: 'X............... | X............... | X...X...X...X... | X.x.X.x.X.xxXxxx | X...x...X...x...| X...x...X...x...|X...x...X...x...| X.x.X.x.XxxxXxxx',
        n: `r:16 | r | r | r | a4:2' a4' c5' a4' e5:4 r | a4:2' a4' c5' a4' f5:4 r | a4:2' a4' c5' a4' e5' c5' f5' e5' | e5:2' r b5' r e6:4 r`,
        s: `r:16 | r | r | r | f4:2' f4' c4' f4' b3:4 r | f4:2' f4' c4' f4' a3:4 r | f4:2' f4' c4' f4' b3' c4' a3' b3' | b3:2' r e3' r b2:4 r`,
        syami: '@a3 1.2.3.2.1.2.3.2.',
        shime: '................ | ................ | ....o.......o... | x.x.x.x.xxxxxxxx',
      },
    },
  },
  form: ['I', 'A', 'B', 'A', 'C', 'B', 'A', { s: 'A', mute: ['oo'] }],
  loop: 1,
};
