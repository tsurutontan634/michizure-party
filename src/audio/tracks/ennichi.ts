import type { TrackDef } from '../score.ts';

// 縁日の広場: にぎやか。毎小節「レミソラ」と駆け上がる、覚えやすい囃子。チャンチキと手拍子が休まない。
export const ennichi: TrackDef = {
  id: 'ennichi',
  bpm: 122,
  beats: 4,
  div: 4,
  swing: [0.5, 0.12],
  key: 3,
  gain: 0,
  lead: ['fue', 'syami', 'mok'],
  parts: {
    fue: { i: 'fue', v: 1, p: 0.05, r: 0.3 },
    fue2: { i: 'fue', v: 0.42, p: 0.4, r: 0.3, h: -2, t: [0.3, 0.7] },
    syami: { i: 'syami', v: 1, p: -0.12, r: 0.15 },
    mok: { i: 'mokkin', v: 0.6, p: 0.35, r: 0.2 },
    koto: { i: 'koto', v: 0.34, p: -0.4, r: 0.15, s: 0.4 },
    bass: { i: 'bass', v: 0.65 },
    oo: { i: 'oo', v: 0.85, r: 0.2 },
    shime: { i: 'shime', v: 0.42, p: -0.15, r: 0.1 },
    kane: { i: 'kane', v: 0.23, p: 0.45, r: 0.15 },
    tsu: { i: 'tsuzumi', v: 0.42, p: -0.35, r: 0.2 },
    clap: { i: 'clap', v: 0.32, p: 0.25, r: 0.2 },
    kake: { i: 'kake', v: 0.34, p: 0.1, r: 0.45 },
  },
  sec: {
    I: {
      bars: 2,
      ch: 'D5 | D5',
      p: {
        shime: 'X.xxX.xxX.X.xxx. | X.xxX.xxXxxxXXXX',
        kane: 'X.k.X...X.k.X... | X.k.X...XkkkXkkk',
        oo: 'X.......X....... | X...X...X.x.xxxx',
        kake: '................ | ........H...H...',
      },
    },
    A: {
      bars: 8,
      ch: 'Gs C9 | Gs | Gs F6 | C9 | F6 C9 | C9 Am7 | Am7 Gs | D5',
      p: {
        fue: `d5:2 e5 g5 a5 g5:4 e5 | d5:2 e5 g5 e5 d5:4 r | d5:2 e5 g5 a5 c6:4 a5 | g5:2 a5 g5 e5 g5:4 r
            | a5:4 c6:2 a5 g5:4 a5 | g5:2 e5 d5 e5 g5:4 a5 | c6:2 a5 g5 a5 g5 e5 d5 e5 | d5:4 d5:2 d5 d5:4 r`,
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.....1.1...5...',
        oo: 'X.......x..x.... | X.......x.x.x...',
        shime: 'X.xxX.xxX.X.xxx. | X.xxX.xxX.xxX.x.',
        kane: 'x.kkx.kkx.kkx.kk',
        clap: '....x.......x... | ....x.......x... | ....x.......x... | ....x...x.x.x...',
        tsu: 'x.....p...p..... | ............X.p.',
      },
    },
    B: {
      bars: 8,
      ch: 'Dm7 | Am7 | F6 C9 | C9 | Dm7 | Gs | C9 Am7 | C9 D5',
      p: {
        fue: `d6:4 d6:2 c6 a5:4 c6 | a5:2 g5 a5 c6 a5:4 r | c6:4 c6:2 a5 g5:4 a5 | g5:2 e5 g5 a5 g5:4 r
            | d6:4 d6:2 c6 a5:4 c6 | d6:2 e6 d6 c6 d6:4 r | e6:2 d6 c6 a5 c6 a5 g5 e5 | g5:2 a5 g5 e5 d5:4 r`,
        mok: '@c5 1.2.3.2.1.2.3.4.',
        koto: '@e4 ..*...*...*...*.',
        bass: '#c2 1.....1.1...5...',
        oo: 'X...x...X...x... | X...x...X.x.x...',
        shime: 'X.xxX.xxX.xxX.x.',
        kane: 'x.kkx.kkx.kkx.kk',
        clap: '....x.......x...',
        tsu: '............X.p.',
        kake: '................ | ............Y...',
      },
    },
    // 三味線のひとり舞台。店の人が合いの手を入れる
    C: {
      bars: 8,
      ch: 'D5 | D5 | Dm7 | Gs | Am7 | Am7 | C9 Gs | D5',
      p: {
        syami: `d4:2 d4:1 d4 g4:2 d4 a4 g4 e4 d4 | d4:2 d4:1 d4 g4:2 a4 c5 a4 g4 a4 | d5:2 d5:1 d5 c5:2 a4 c5 a4 g4 e4 | g4:2 a4 g4 e4 d4:4 r
              | a4:2 a4:1 a4 c5:2 a4 d5 c5 a4 g4 | a4:2 a4:1 a4 c5:2 d5 e5 d5 c5 d5 | e5:2 d5 c5 a4 g4 a4 g4 e4 | d4:4 d4:2 d4 d4:4 r`,
        bass: '#c2 1...............',
        oo: 'X.......X.......',
        clap: 'x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x.x.x...',
        kane: '..k...k...k...k.',
        shime: '................ | ................ | ................ | ........xxxxXXXX',
        kake: '................ | ............Y... | ................ | ............H...',
        tsu: 'x.......p....... | x.......p.p.....',
      },
    },
  },
  form: [
    'I',
    'A',
    { s: 'A', to: { fue: ['fue', 'fue2'] } },
    'B',
    { s: 'A', to: { fue: ['syami', 'mok'] } },
    'C',
    'B',
    { s: 'A', to: { fue: ['fue', 'fue2', 'mok'] } },
  ],
  loop: 1,
};
