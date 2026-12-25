import type { TrackDef } from '../score.ts';

// 1章 跳ね: 木琴が低い音と高い音を行ったり来たりして、ずっと跳んでいる。裏拍の琴と手拍子で弾ませる。
export const ch1: TrackDef = {
  id: 'ch1',
  bpm: 138,
  beats: 4,
  div: 4,
  swing: [1, 0.15],
  key: 5,
  gain: 0,
  lead: ['mok', 'fue'],
  parts: {
    mok: { i: 'mokkin', v: 1, p: 0.08, r: 0.2 },
    mok2: { i: 'mokkin', v: 0.42, p: 0.4, r: 0.2, h: -2 },
    fue: { i: 'fue', v: 0.85, p: 0.05, r: 0.35 },
    koto: { i: 'koto', v: 0.34, p: -0.35, r: 0.15, s: 0.4 },
    bass: { i: 'bass', v: 0.7 },
    clap: { i: 'clap', v: 0.36, p: 0.25, r: 0.2 },
    tsu: { i: 'tsuzumi', v: 0.45, p: -0.3, r: 0.2 },
    oo: { i: 'oo', v: 0.55, r: 0.15 },
    shime: { i: 'shime', v: 0.3, p: -0.15, r: 0.1, t: [0.15, 0.5] },
    kane: { i: 'kane', v: 0.15, p: 0.45, r: 0.15, t: [0.5, 0.9] },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'C9 | C9 | F6 | Gs',
      p: {
        mok: 'r:16 | r | r | r:8 g5:2 a5 c6 d6',
        bass: '#c2 1.-.5.-.1.-.5.-.',
        clap: "....x.......x... | % | ....x.......x.x. | x...x...x.x.xx..",
        tsu: 'X.....p...p..... | % | X.....p...p.....| X...p...X.p.pp..',
        koto: '@e4 ..*...*...*...*.',
        oo: 'X.......X.......',
      },
    },
    A: {
      bars: 8,
      ch: 'C9 | Am7 | Dm7 | Gs | C9 | F6 | Am7 Gs | C9',
      p: {
        mok: `c5:2 g5 r g5 a5 g5 e5:4 | c5:2 g5 r g5 a5 c6 a5:4 | d5:2 a5 r a5 c6 a5 g5:4 | d5:2 e5 g5 e5 d5:4 r
            | c5:2 g5 r g5 a5 g5 e5:4 | c5:2 g5 r g5 a5 c6 d6:4 | e6:2 d6 c6 a5 g5 a5 e5 d5 | c5:2 r c6 r c5:4 r`,
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.-.5.-.1.-.5.-. | 1.-.5.-.1.-.3.5.',
        clap: '....x.......x...',
        tsu: 'X.....p...p..... | X.....p...p...t.',
        oo: 'X.......X.......',
        shime: 'x.o.x.o.x.o.x.oo',
        kane: 'x...k.k.x...k.k.',
      },
    },
    // 木琴が呼び、手拍子と小鼓が答える
    B: {
      bars: 8,
      ch: 'F6 | C9 | Am7 | Gs | F6 | C9 | Dm7 Gs | Gs',
      p: {
        mok: `a5:4 a5:2 c6 a5:4 r | g5:4 g5:2 a5 g5:4 r | e5:2 g5 a5 g5 e5 d5 c5 e5 | d5:4 g5:2 r r:8
            | a5:4 a5:2 c6 d6:4 r | c6:4 a5:2 g5 e5:4 r | d5:2 e5 d5 a5 c6 a5 g5 e5 | g5:4 d5:2 e5 g5:4 r`,
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.-.5.-.1.-.5.-.',
        clap: '............x... | ............x... | ....x.......x... | ........x...x.x.',
        tsu: 'X...........X.p. | % | X.....p...p..... | ........X.p.X.p.',
        oo: 'X.......X.......',
        shime: 'x.o.x.o.x.o.x.oo',
        kane: 'x...k.k.x...k.k.',
      },
    },
    // いちばん高いところ。笛が伸びて、時間がゆっくりになる
    C: {
      bars: 8,
      ch: 'C9 | F6 | Am7 | C9 | F6 | Gs | Dm7 | Gs',
      p: {
        fue: 'e5:8 g5 | a5:12 g5:4 | c6:8 a5 | g5:16 | a5:8 c6 | d6:12 e6:4 | d6:8 c6:4 a5 | g5:12 r:4',
        mok2: '@e5 1.2.3.4.5.4.3.2.',
        koto: '@c4 1.......3.......',
        bass: '#c2 1...........5...',
        tsu: 'X............... | ........p.p.....',
        clap: '............x...',
        oo: 'X...............',
        shime: '....o.......o...',
      },
    },
  },
  form: [
    'I',
    'A',
    { s: 'A', to: { mok: ['mok', 'mok2'] } },
    'B',
    'A',
    'C',
    { s: 'B', to: { mok: ['mok', 'mok2'] } },
    { s: 'A', to: { mok: ['mok', 'mok2', 'fue'] }, vol: { fue: 0.55 } },
  ],
  loop: 1,
};
