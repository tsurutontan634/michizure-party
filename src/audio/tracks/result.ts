import type { TrackDef } from '../score.ts';

// 結果発表: 軽い。主題を木琴がつまみ弾きして、小鼓が「ぽん」と茶化す。
export const result: TrackDef = {
  id: 'result',
  bpm: 112,
  beats: 4,
  div: 4,
  swing: [1, 0.15],
  key: 0,
  gain: 0,
  lead: ['mok', 'fue'],
  parts: {
    mok: { i: 'mokkin', v: 1, p: 0.1, r: 0.25 },
    mok2: { i: 'mokkin', v: 0.42, p: 0.45, r: 0.25, h: -2 },
    fue: { i: 'fue', v: 0.85, p: -0.05, r: 0.35 },
    koto: { i: 'koto', v: 0.38, p: -0.38, r: 0.2, s: 0.4 },
    bass: { i: 'bass', v: 0.65 },
    tsu: { i: 'tsuzumi', v: 0.55, p: -0.25, r: 0.3 },
    moku: { i: 'moku', v: 0.28, p: 0.35, r: 0.1 },
    clap: { i: 'clap', v: 0.3, p: 0.25, r: 0.2 },
    shime: { i: 'shime', v: 0.26, p: -0.1, r: 0.1 },
    kane: { i: 'kane', v: 0.13, p: 0.5, r: 0.15, t: [0.4, 0.8] },
    oo: { i: 'oo', v: 0.6, r: 0.2 },
  },
  sec: {
    A: {
      bars: 8,
      ch: 'C9 Gs | C9 | F6 C9 | Gs | C9 Gs | F6 | C9 Gs | C9',
      p: {
        mok: `e5:2' r g5' a5' d5:4' r | r:16 | c6:2' r a5' c6' g5:4' r | r:16
            | e5:2' r g5' a5' d6:4' r | c6:2 d6 c6 a5 c6:4 r | e5:2 g5 e5 d5 r d5' e5' d5' | c5:2' r c5' r c5:4 r`,
        tsu: '................ | X...p...X.p.X... | ................ | X...p...X...p... | ................ | ............X.p. | ................ | ............X...',
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.-.5.-.1.-.5.-.',
        moku: 'x...k...x...k...',
        shime: 'o...o.o.o...o.oo',
        kane: 'x...k.k.x...k.k.',
        oo: 'X............... | ................',
        clap: '....x.......x...',
      },
    },
    B: {
      bars: 8,
      ch: 'F6 | C9 | Dm7 | Am7 | F6 | C9 | Dm7 Gs | Gs',
      p: {
        fue: `a5:4 c6:2 a5 g5:4 a5 | g5:4 e5 g5:8 | a5:4 g5:2 e5 d5:4 e5 | e5:12 r:4
            | a5:4 c6:2 d6 c6:4 a5 | g5:4 a5:2 g5 e5:8 | d5:4 e5:2 g5 a5:4 c6 | d6:8 r:4 g5:2' g5'`,
        mok: '@c5 1.2.3.2.1.2.3.2.',
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.-.5.-.1.-.5.-.',
        moku: 'x...k...x...k...',
        shime: 'o...o.o.o...o.oo',
        kane: 'x...k.k.x...k.k.',
        oo: 'X.......o.......',
        tsu: '................ | ............X.p.',
        clap: '....x.......x...',
      },
    },
  },
  form: [
    'A',
    { s: 'A', to: { mok: ['mok', 'mok2'] } },
    'B',
    { s: 'A', to: { mok: ['mok', 'mok2'] } },
    'B',
    { s: 'A', key: 2, to: { mok: ['mok', 'mok2'] } },
    { s: 'B', key: 2 },
  ],
  loop: 0,
};
