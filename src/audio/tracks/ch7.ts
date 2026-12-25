import type { TrackDef } from '../score.ts';

// 7章 荷: わっしょい。神輿をかつぐ速さの祭り囃子。レを中心にした陽音階(レ ミ ソ ラ ド)。
// 笛が1小節呼ぶと、かつぎ手が「わっしょい」と答える。
export const ch7: TrackDef = {
  id: 'ch7',
  bpm: 152,
  beats: 4,
  div: 4,
  swing: [0.5, 0.09],
  key: -2,
  gain: 0,
  lead: ['fue'],
  parts: {
    fue: { i: 'fue', v: 1.05, p: 0.05, r: 0.35 },
    fue2: { i: 'fue', v: 0.45, p: -0.35, r: 0.35, h: -2, t: [0.3, 0.7] },
    syami: { i: 'syami', v: 0.52, p: -0.35, r: 0.12 },
    bass: { i: 'bass', v: 0.6 },
    oo: { i: 'oo', v: 1, r: 0.25 },
    shime: { i: 'shime', v: 0.46, p: -0.12, r: 0.12 },
    kane: { i: 'kane', v: 0.24, p: 0.4, r: 0.2 },
    kake: { i: 'kake', v: 0.5, p: 0.15, r: 0.45 },
    clap: { i: 'clap', v: 0.34, p: 0.3, r: 0.2, t: [0.4, 0.8] },
    chappa: { i: 'chappa', v: 0.26, p: 0.45, r: 0.3 },
    hyoshi: { i: 'hyoshi', v: 0.5, p: -0.2, r: 0.4 },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'D5 | D5 | D5 | D5',
      p: {
        hyoshi: 'X.......X....... | X...X...X.X.XXXX | ................ | ................',
        oo: '................ | ................ | X...x...X...x... | X.x.X.x.X.xxXXXX',
        kake: '................ | ................ | W...S...W...S... | W...S...H.......',
        shime: '................ | ................ | X.xxX.xxX.xxX.xx | XxxxXxxxXxxxXXXX',
        fue: 'r:16 | r | r | r:8 r:2 a5:1 c6 d6:4',
      },
    },
    A: {
      bars: 8,
      ch: 'Dm7 | Am7 | Dm7 | Am7 | Gs | F6 | C9 Am7 | D5',
      p: {
        fue: `a5:4 a5:2 c6 a5:4 g5 | e5:2 g5 a5 g5 e5:4 d5 | a5:4 a5:2 c6 d6:4 c6 | a5:2 c6 a5 g5 a5:8
            | d6:4 d6:2 e6 d6:4 c6 | a5:2 c6 d6 c6 a5:4 g5 | e5:2 g5 a5 c6 a5 g5 e5 g5 | d5:4 d5:2 d5 d5:4 r`,
        syami: '@d4 1..11.1.1..11.1.',
        bass: '#c2 1.....1.1...5...',
        oo: 'X...x...X...x.x. | X...x...X.x.x...',
        shime: 'X.xxX.xxX.X.xxx. | X.xxX.xxX.xxX.x.',
        kane: 'X.kkx.kkX.kkx.kk',
        clap: '....x.......x...',
        chappa: 'x............... | ................ | ................ | ................',
      },
    },
    // 笛が呼び、わっしょいが答える
    B: {
      bars: 8,
      ch: 'Dm7 | Am7 | F6 C9 | Am7 | Dm7 | C9 | Am7 | D5',
      p: {
        fue: `d6:6 c6:2 a5:4 c6 | a5:4 r r:8 | c6:6 a5:2 g5:4 a5 | e5:4 r r:8
            | d6:6 c6:2 a5:4 c6 | e6:6 d6:2 c6:4 d6 | a5:2 c6 a5 g5 e5 g5 a5 c6 | d6:4 r d6:2 d6 d6:4`,
        kake: `................ | W...S...W...S... | ................ | W...S...W...S...
             | ................ | ................ | W...S...W...S... | ................`,
        syami: '@d4 1..11.1.1..11.1. | 1..1..1.1..1..1.',
        bass: '#c2 1.....1.1...5...',
        oo: 'X.......X....... | X...X...X...X...',
        shime: 'X.xxX.xxX.X.xxx.',
        kane: 'X.kkx.kkX.kkx.kk',
        clap: '................ | x...x...x...x...',
        chappa: 'x............... | x.......x.......',
      },
    },
    // 太鼓の見せ場。笛は細かく指を打つ
    C: {
      bars: 8,
      ch: 'D5 | D5 | D5 | D5 | Gs | Am7 | Am7 | D5',
      p: {
        fue: `a5:6* g5:2 a5:8 | c6:2 a5 g5 a5 d6:4 c6 | a5:6* g5:2 a5:8 | g5:2 a5 g5 e5 d5:8
            | d6:6* c6:2 d6:8 | e6:2 d6 c6 d6 a5:4 c6 | c6:2 a5 g5 a5 g5 e5 d5 e5 | d5:4 d5:2 d5 d5:4 r`,
        bass: '#c2 1...............',
        oo: 'X..x..x.X..x..x. | X..x..x.X.x.X.xx',
        shime: 'X.oxo.oxX.oxo.ox | X.oxo.oxXxXxXxXx',
        kane: 'X.k.X...X.k.X... | X.k.X...XkkkXkkk',
        chappa: 'x............... | ................',
        kake: '................ | ............H... | ................ | ............H... | ................ | ............H... | ................ | ................',
      },
    },
  },
  form: [
    'I',
    'A',
    { s: 'A', to: { fue: ['fue', 'fue2'] } },
    'B',
    'A',
    'C',
    'B',
    { s: 'A', to: { fue: ['fue', 'fue2'] } },
  ],
  loop: 1,
};
