import type { TrackDef } from '../score.ts';

// 終章: 決戦前の高まり。1〜9章の旋律の断片が、順番に思い出のように通りすぎる。
// 最後にぜんぶがそろって、主題(ミソラレ)が1段ずつ高くなりながら押し寄せる。
export const shusho: TrackDef = {
  id: 'shusho',
  bpm: 108,
  beats: 4,
  div: 4,
  key: 0,
  gain: 0,
  lead: ['mok', 'futo', 'shaku', 'tuba', 'lead', 'fue', 'tekkin', 'brass'],
  parts: {
    mok: { i: 'mokkin', v: 0.95, p: 0.25, r: 0.3 },
    futo: { i: 'futo', v: 0.95, p: -0.2, r: 0.25 },
    shaku: { i: 'shaku', v: 0.95, p: 0.1, r: 0.55 },
    tuba: { i: 'tuba', v: 0.95, r: 0.2 },
    lead: { i: 'lead', v: 0.8, p: 0.4, r: 0.3 },
    lead2: { i: 'lead', v: 0.6, p: -0.4, r: 0.3 },
    tekkin: { i: 'tekkin', v: 0.9, p: -0.25, r: 0.45 },
    fue: { i: 'fue', v: 1, p: 0.05, r: 0.4 },
    brass: { i: 'brass', v: 0.95, r: 0.3 },
    brass2: { i: 'brass', v: 0.45, p: -0.35, r: 0.3, h: -2 },
    bass: { i: 'bass', v: 0.75, s: 0.45 },
    koto: { i: 'koto', v: 0.36, p: -0.4, r: 0.3 },
    oo: { i: 'oo', v: 1, r: 0.3 },
    shime: { i: 'shime', v: 0.36, p: -0.1, r: 0.12 },
    kane: { i: 'kane', v: 0.17, p: 0.45, r: 0.2, t: [0.4, 0.8] },
    sho: { i: 'sho', v: 0.15, r: 0.5 },
    kake: { i: 'kake', v: 0.35, p: -0.1, r: 0.5 },
    chappa: { i: 'chappa', v: 0.3, p: 0.4, r: 0.35 },
    clap: { i: 'clap', v: 0.3, p: 0.2, r: 0.2, t: [0.5, 0.9] },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'A5 | A5 | F6 | E5',
      p: {
        sho: '[a4,e5]:16 | ~:16 | [a4,c5]:16 | [b4,e5]:16',
        bass: '#a1 1.1.1.1.1.1.1.1.',
        oo: 'X..x............ | X..x........x... | X..x............ | X..x....x.x.xxxx',
        brass: 'e4:4, g4:2, a4, d4:8, | r:16 | e4:4, g4:2, a4, d5:8, | r:16',
      },
    },
    // 跳ね・縄
    P: {
      bars: 4,
      ch: 'C9 | F6 | Dm7 | Am7',
      p: {
        mok: 'c5:2 g5 r g5 a5 g5 e5:4 | c5:2 g5 r g5 a5 c6 a5:4 | r:16 | r:16',
        futo: 'r:16 | r | d5:2 d5:1 d5 e5:2 d5 a5:4 g5:2 e5 | e5:2 g5 a5 g5 e5:8',
        koto: '@c4 ..*...*...*...*.',
        bass: '#a1 1.1.1.1.1.1.1.1.',
        oo: 'X.......X.......',
        shime: 'x.o.x.o.x.o.x.oo',
        clap: '....x.......x...',
      },
    },
    // 目・重さ
    Q: {
      bars: 4,
      ch: 'E5:3 F:1 | E5:2 Am:2 | Am7 Gs | C9 Gs',
      p: {
        shaku: 'e4:12 f4:4 | b4:8 a4 | r:16 | r:16',
        tuba: 'r:16 | r | a2:4 c3 d3 e3 | g3:6 e3:2 d3:8',
        koto: '@c4 1.2.3.2.1.2.3.2.',
        bass: '#a1 1.1.1.1.1.1.1.1. | 1.1.1.1.1.1.1.1. | ................ | ................',
        oo: 'X.......X....... | X.......X....... | X...X...X...X... | X.......X.......',
        shime: 'x.o.x.o.x.o.x.oo',
        sho: '[b4,e5]:12 [a4,c5]:4 | [b4,e5]:8 [a4,e5] | [g4,c5]:8 [g4,d5] | [g4,c5]:8 [g4,d5]',
      },
    },
    // 磁・天地
    R: {
      bars: 4,
      ch: 'Am | Am F | C9 | F6 Gs',
      p: {
        lead: 'e5:3 e5 c5:2 b4:4 r | c5:3 c5 b4:2 a4:4 r | r:16 | r:16',
        lead2: 'b3:3 b3 c4:2 e4:4 r | c4:3 c4 e4:2 f4:4 r | r:16 | r:16',
        tekkin: 'r:16 | r | c5:2 e5 g5 c6 e6 c6 g5 e5 | a5:2 f5 c5 f5 g5 d5 g5 d6',
        bass: '#a1 1.1.1.1.1.1.1.1.',
        oo: 'X...x...X...x...',
        shime: 'x.oox.oox.oox.oo',
        kane: '..k...k...k...k.',
      },
    },
    // 荷・体
    S: {
      bars: 4,
      ch: 'Dm7 | Am7 | Am7 | F6',
      p: {
        fue: 'a5:4 a5:2 c6 a5:4 g5 | e5:2 g5 a5 g5 e5:4 d5 | r:16 | r:16',
        brass: 'r:16 | r | a4:4 a4:3 a4:1 c5:4 e5 | f5:4 e5 c5:8',
        kake: 'W...S...W...S... | W...S...W...S... | ................ | ................',
        bass: '#a1 1.1.1.1.1.1.1.1.',
        oo: 'X...X...X...X...',
        shime: 'X.xxX.xxX.xxX.xx',
        kane: 'x.kkx.kkx.kkx.kk',
        clap: 'x...x...x...x...',
      },
    },
    // 主題が、1段ずつ高くなって押し寄せる
    T: {
      bars: 8,
      ch: 'Am7 Gs | Am7 Gs | F6 C9 | F6 C9 | Dm7 Am7 | F6 Gs | Am7 | Es',
      p: {
        brass: `e4:4 g4:2 a4 d4:8 | e4:4 g4:2 a4 d5:8 | g4:2' a4' c5:4 e5:8 | a4:2' c5' d5:4 g5:8
              | a4:4 c5:2 d5 e5:8 | c5:4 d5:2 e5 g5:8 | e5:4 g5:2 a5 c6:4 a5 | b5:16`,
        fue: `r:16 | r:8 r:2 a5 c6 a5 | r:16 | r:8 r:2 g5 a5 c6
            | a5:4 c6:2 d6 e6:8 | c6:4 d6:2 e6 d6:8 | e6:4 d6:2 c6 a5:4 e6 | e6:16`,
        tekkin: '@c5 1.2.3.2.1.2.3.2.',
        koto: '@c4 1.2.3.2.1.2.3.2.',
        bass: '#a1 1.1.1.1.1.1.1.1.',
        sho: '@g4 *.......*.......',
        oo: 'X..x..x.X..x..x. | % | % | % | % | % | X.x.X.x.X.x.X.x. | XxxxXxxxXXXXXXXX',
        shime: 'x.oox.oox.oox.oo | % | % | % | X.xxX.xxX.xxX.xx | % | XxxxXxxxXxxxXxxx | XXXXXXXXXXXXXXXX',
        chappa: 'x............... | ................',
        kane: 'x.kkx.kkx.kkx.kk',
        clap: '....x.......x...',
      },
    },
  },
  form: [
    'I',
    'P',
    'Q',
    'R',
    'S',
    { s: 'T', to: { brass: ['brass', 'brass2'] } },
    { s: 'P', to: { mok: ['mok', 'fue'], futo: ['futo', 'brass'] }, vol: { fue: 0.6, brass: 0.6 } },
    'S',
    { s: 'T', key: 2, to: { brass: ['brass', 'brass2'] } },
  ],
  loop: 0,
};
