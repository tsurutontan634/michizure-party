import type { TrackDef } from '../score.ts';

// 2章 縄: 山登り。太棹の三味線が、同じ形を1段ずつ高くくり返して登っていく。大太鼓が一歩ずつ地面を踏む。
export const ch2: TrackDef = {
  id: 'ch2',
  bpm: 112,
  beats: 4,
  div: 4,
  swing: [0.5, 0.05],
  key: -2,
  gain: 0,
  lead: ['futo', 'fue'],
  parts: {
    futo: { i: 'futo', v: 1.05, p: 0.06, r: 0.18 },
    fue: { i: 'fue', v: 0.9, p: -0.1, r: 0.45 },
    syami: { i: 'syami', v: 0.4, p: -0.4, r: 0.15, s: 0.35 },
    bass: { i: 'bass', v: 0.62 },
    oo: { i: 'oo', v: 0.95, r: 0.25 },
    shime: { i: 'shime', v: 0.3, p: 0.2, r: 0.1, t: [0.2, 0.55] },
    kane: { i: 'kane', v: 0.13, p: 0.45, r: 0.2, t: [0.55, 0.95] },
    kake: { i: 'kake', v: 0.3, p: -0.25, r: 0.5 },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'A5 | A5 | A5 | A5',
      p: {
        futo: 'r:16 | r | a4:4! r a4:2 a4 r:4 | a4:4! r a4:1, a4, a4, a4, c5:1 c5 d5 e5',
        oo: 'X.......X....... | X.......X...x... | X.......X....... | X...x...X.x.xxxx',
        kake: '................ | ............Y... | ................ | ............H...',
        bass: '#a1 1...............',
      },
    },
    A: {
      bars: 8,
      ch: 'Am7 | C9 | Dm7 | Am7 | F6 | C9 | Gs Am7 | Am7',
      p: {
        futo: `a4:2 a4:1 a4 c5:2 a4 e5:4 d5:2 c5 | c5:2 c5:1 c5 d5:2 c5 g5:4 e5:2 d5
             | d5:2 d5:1 d5 e5:2 d5 a5:4 g5:2 e5 | e5:2 g5 a5 g5 e5:4 d5:2 e5
             | a5:2 a5:1 a5 g5:2 a5 c6:4 a5:2 g5 | e5:2 e5:1 e5 d5:2 e5 g5:4 e5:2 d5
             | d5:2 e5 d5 c5 a4 g4 a4 c5 | a4:6 r:2 a4:2 a4:1 a4 a4:4`,
        syami: '@a3 ..*...*...*...*.',
        bass: '#a1 1.....1.1...5...',
        oo: 'X.......X..x.... | X.......X..x..k.',
        shime: 'x.oox.oox.oox.oo | x.oox.oox.oox.xx',
        kane: 'x.k.x.kkx.k.x.kk',
      },
    },
    // 尾根に出て、景色がひらける
    B: {
      bars: 8,
      ch: 'Am7 | C9 F6 | F6 C9 | Am7 | Am7 | C9 F6 | Gs Dm7 | Am7',
      p: {
        fue: `e5:12 d5:2 e5 | g5:8 a5 | c6:6 a5:2 g5:4 a5 | e5:16
            | e5:12 d5:2 e5 | g5:8 a5:4 c6 | d6:6 c6:2 a5:4 g5 | a5:14 r:2`,
        syami: '@a3 1.232.1.1.232.1.',
        bass: '#a1 1.......1...5...',
        oo: 'X.......x.....x.',
        shime: 'x.oox.oox.oox.oo',
        kane: 'x...k...x...k...',
      },
    },
    // 縄を引く。よいしょ、で全員が止まる
    C: {
      bars: 8,
      ch: 'Am7 | Am7 | Dm7 | Am7 | F6 | C9 | Gs | Am7',
      p: {
        futo: `a4:4! r a4:2 c5 d5 e5 | a4:4! r e5:2 d5 c5 a4 | d5:4! r d5:2 e5 g5 a5 | g5:2 e5 d5 e5 a4:8
             | c6:4! r a5:2 g5 a5 c6 | g5:4! r e5:2 d5 e5 g5 | d5:2 e5 g5 a5 g5 e5 d5 c5 | a4:4 r a4:1 a4 a4 a4 a4:4`,
        bass: '#a1 1...-...1...5...',
        oo: 'X.......x.x.x... | X.......x.x.x... | X.......x.x.x... | X...x...X.......',
        kake: '....Y........... | ....Y........... | ....Y........... | ............H...',
        shime: '........x.oox.oo',
        kane: '........x.kkx.kk',
        syami: '@a3 ........*.*.*...',
      },
    },
  },
  form: [
    'I',
    'A',
    { s: 'A', to: { futo: ['futo', 'fue'] }, vol: { fue: 0.7 } },
    'B',
    'A',
    'C',
    'B',
    { s: 'A', to: { futo: ['futo', 'fue'] }, vol: { fue: 0.7 } },
  ],
  loop: 1,
};
