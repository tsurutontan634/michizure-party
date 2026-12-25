import type { TrackDef } from '../score.ts';

// 拍子に合わせるミニゲーム用。120BPM 固定(1拍=30フレーム)。はねを付けず、4つの拍を大太鼓が全部踏む。
// 1拍目だけ鈴が鳴るので、小節の頭が耳で分かる。前奏なしで、始まった瞬間が拍0。
export const mini_groove: TrackDef = {
  id: 'mini_groove',
  bpm: 120,
  beats: 4,
  div: 4,
  key: -3,
  gain: 0,
  lead: ['mok', 'fue'],
  parts: {
    mok: { i: 'mokkin', v: 1.05, p: 0.1, r: 0.18 },
    fue: { i: 'fue', v: 0.9, p: -0.05, r: 0.3 },
    mok2: { i: 'mokkin', v: 0.42, p: 0.45, r: 0.18, h: -2, t: [0.25, 0.6] },
    koto: { i: 'koto', v: 0.4, p: -0.4, r: 0.15, s: 0.35 },
    bass: { i: 'bass', v: 0.85, s: 0.45 },
    oo: { i: 'oo', v: 1.05, r: 0.08 },
    clap: { i: 'clap', v: 0.5, p: 0.15, r: 0.15 },
    suzu: { i: 'suzu', v: 0.32, p: -0.3, r: 0.2 },
    moku: { i: 'moku', v: 0.3, p: 0.35, r: 0.05 },
    shime: { i: 'shime', v: 0.34, p: -0.15, r: 0.08, t: [0.15, 0.5] },
    kane: { i: 'kane', v: 0.16, p: 0.45, r: 0.12, t: [0.5, 0.85] },
    kake: { i: 'kake', v: 0.38, r: 0.35, t: [0.35, 0.75] },
  },
  sec: {
    A: {
      bars: 8,
      ch: 'C9 | F6 C9 | Am7 C9 | Gs C9 | C9 | F6 C9 | Am7:3 Gs:1 | C9',
      p: {
        mok: `c5:4 c5 e5 g5 | a5:4 g5:2 e5 g5:4 r | a5:4 a5 g5 e5 | d5:4 e5:2 d5 c5:4 r
            | c5:4 c5 e5 g5 | a5:4 c6:2 a5 g5:4 r | a5:4 g5 e5 d5 | c5:4 c5 c5 r`,
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.8.1.8.1.8.1.8.',
        oo: 'X...x...x...x...',
        clap: '....x.......x...',
        suzu: 'X...............',
        moku: 'x.k.x.k.x.k.x.k.',
        shime: 'x.oox.oox.oox.oo',
        kane: 'x.k.k.k.x.k.k.k.',
        kake: '................ | ................ | ................ | ............H...',
      },
    },
    // 1小節の呼びかけに、手拍子で「タン・タン・タタ・タン」と返す
    B: {
      bars: 8,
      ch: 'C9 | C9 | Am7 | Am7 | F6 C9 | C9 | Gs | Gs',
      p: {
        mok: `e5:4 e5:2 g5 e5:4 r | r:16 | a5:4 a5:2 g5 e5:4 r | r:16
            | c6:4 c6:2 a5 g5:4 r | r:16 | d5:4 e5 g5 a5 | g5:4 g5 g5 r`,
        clap: '....x.......x... | X...X...X.X.X... | ....x.......x... | X...X...X.X.X... | ....x.......x... | X...X...X.X.X... | ....x.......x... | X...X...X.......',
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.8.1.8.1.8.1.8.',
        oo: 'X...x...x...x...',
        suzu: 'X...............',
        moku: 'x.k.x.k.x.k.x.k.',
        shime: 'x.oox.oox.oox.oo',
        kane: 'x.k.k.k.x.k.k.k.',
      },
    },
    C: {
      bars: 8,
      ch: 'C9 | F6 | C9 Gs | C9 | F6 | Gs | Am7:3 Gs:1 | C9',
      p: {
        fue: `g5:6 e5:2 g5:4 a5 | c6:8 a5 | g5:6 e5:2 d5:4 e5 | g5:12 r:4
            | a5:6 g5:2 a5:4 c6 | d6:8 c6 | a5:4 g5 e5 d5 | c5:12 r:4`,
        mok2: '@c5 1.2.3.2.1.2.3.2.',
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.8.1.8.1.8.1.8.',
        oo: 'X...x...x...x...',
        clap: '....x.......x...',
        suzu: 'X...............',
        moku: 'x.k.x.k.x.k.x.k.',
        shime: 'x.oox.oox.oox.oo',
        kane: 'x.k.k.k.x.k.k.k.',
      },
    },
  },
  form: [
    'A',
    { s: 'A', to: { mok: ['mok', 'mok2'] } },
    'B',
    { s: 'A', to: { mok: ['mok', 'mok2'] } },
    'C',
    'B',
    { s: 'A', to: { mok: ['mok', 'mok2', 'fue'] }, vol: { fue: 0.6 } },
    'C',
  ],
  loop: 0,
};
