import type { TrackDef } from '../score.ts';

// 速いミニゲーム・競争: 三味線と木琴が同じ旋律をそろって走る。息つぎのたびに拍子木が急かす。
export const mini_fast: TrackDef = {
  id: 'mini_fast',
  bpm: 176,
  beats: 4,
  div: 4,
  key: 2,
  gain: 0,
  lead: ['syami', 'mok', 'fue'],
  parts: {
    syami: { i: 'syami', v: 1, p: -0.2, r: 0.12 },
    mok: { i: 'mokkin', v: 0.8, p: 0.25, r: 0.15 },
    fue: { i: 'fue', v: 0.95, p: 0.05, r: 0.3 },
    mok2: { i: 'mokkin', v: 0.42, p: 0.45, r: 0.15, h: -2, t: [0.4, 0.8] },
    koto: { i: 'koto', v: 0.36, p: -0.4, r: 0.12, s: 0.35 },
    bass: { i: 'bass', v: 0.72, s: 0.8 },
    oo: { i: 'oo', v: 0.95, r: 0.12 },
    shime: { i: 'shime', v: 0.44, p: -0.1, r: 0.08 },
    kane: { i: 'kane', v: 0.2, p: 0.45, r: 0.12, t: [0.2, 0.6] },
    hyoshi: { i: 'hyoshi', v: 0.4, p: 0.2, r: 0.3 },
    clap: { i: 'clap', v: 0.34, p: 0.1, r: 0.15 },
  },
  sec: {
    A: {
      bars: 8,
      ch: 'Am7 | Am7 | C9 | Gs | F6 | C9 | Dm7 Am7 | Am7',
      p: {
        syami: `a4:2 c5 d5 e5 g5:4 e5 | d5:2 e5 d5 c5 a4:4 r | a4:2 c5 d5 e5 g5 a5 g5 e5 | d5:2 e5 g5 e5 d5:4 r
              | a5:4 g5:2 a5 c6:4 a5 | g5:2 e5 d5 e5 g5:4 e5 | d5:2 e5 g5 e5 d5 c5 a4 c5 | a4:4 r a4:2 a4 a4:4`,
        koto: '@e4 ..*...*...*...*.',
        bass: '#a1 1.1.5.1.1.1.5.1.',
        oo: 'X...x...X...x...',
        shime: 'X.xxX.xxX.xxX.xx',
        kane: 'x.k.x.k.x.k.x.kk',
        hyoshi: '................ | ............x.x. | ................ | ............x.x.',
        clap: '....x.......x...',
      },
    },
    B: {
      bars: 8,
      ch: 'F6 | C9 | Dm7 | Am7 | F6 | C9 | Am7 Gs | Es',
      p: {
        fue: `c6:4 c6:2 a5 c6:4 d6 | c6:2 a5 g5 a5 g5:4 r | a5:4 a5:2 g5 a5:4 c6 | a5:2 g5 e5 g5 e5:4 r
            | c6:4 c6:2 a5 c6:4 d6 | e6:2 d6 c6 d6 e6:4 r | e6:2 d6 c6 a5 g5 a5 c6 d6 | e6:4 r e5:2 e5 e5:4`,
        mok: '@c5 1.2.3.2.1.2.3.4.',
        syami: `r:12 f4:2, a4, | r:12 g4:2, e4, | r:12 d4:2, f4, | r:12 e4:2, g4,
              | r:12 f4:2, a4, | r:12 g4:2, c5, | a4:4, r g4, r | b4:4 r b4:2 b4 b4:4`,
        bass: '#a1 1.1.1.1.1.1.1.1.',
        oo: 'X.......X..x..x.',
        shime: 'X.xxX.xxX.xxX.xx',
        kane: 'x.k.x.k.x.k.x.kk',
        clap: '....x.......x...',
      },
    },
    // 追いかけっこ。三味線が逃げて、木琴が1小節おくれで追う
    C: {
      bars: 8,
      ch: 'Am7 | Am7 | Dm7 | Dm7 | F6 | F6 | Gs | Es',
      p: {
        syami: `a4:2 a4 c5 a4 d5 a4 c5 a4 | r:16 | d5:2 d5 e5 d5 a5 d5 g5 d5 | r:16
              | c5:2 c5 d5 c5 a5 c5 g5 c5 | r:16 | d5:2 e5 g5 a5 g5 a5 c6 d6 | e6:4 r e6:2 e6 e6:4`,
        mok: `r:16 | a4:2 a4 c5 a4 d5 a4 c5 a4 | r:16 | d5:2 d5 e5 d5 a5 d5 g5 d5
            | r:16 | c5:2 c5 d5 c5 a5 c5 g5 c5 | d5:2 e5 g5 a5 g5 a5 c6 d6 | e6:4 r e6:2 e6 e6:4`,
        bass: '#a1 1...1...1...1...',
        oo: 'X.......X....... | X.......X....... | % | % | % | % | X.x.X.x.X.x.X.x. | X...X...X.X.XXXX',
        shime: 'x.x.x.x.x.x.x.x. | % | x.xxx.xxx.xxx.xx | % | X.xxX.xxX.xxX.xx | % | XxxxXxxxXxxxXxxx | X.......X.X.XXXX',
        hyoshi: 'X............... | ................',
        clap: '....x.......x...',
        kane: 'x.k.x.k.x.k.x.kk',
      },
    },
  },
  form: [
    { s: 'A', to: { syami: ['syami', 'mok'] } },
    { s: 'A', to: { syami: ['syami', 'mok', 'mok2'] } },
    'B',
    { s: 'A', to: { syami: ['syami', 'mok'] } },
    'C',
    'B',
    { s: 'A', to: { syami: ['syami', 'mok', 'mok2'] } },
    'C',
  ],
  loop: 0,
};
