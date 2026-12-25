import type { TrackDef } from '../score.ts';

// ボス戦: 速い太鼓と笛。主題のソをファに下げた、暗い形(ミファラレ)で始まる。
// 太鼓は 3+3+2 で前のめりに走り、太棹が低い音を刻み続ける。
export const boss: TrackDef = {
  id: 'boss',
  bpm: 168,
  beats: 4,
  div: 4,
  key: 0,
  scale: [2, 4, 5, 9, 10],
  penta: 5,
  gain: 0,
  lead: ['fue', 'brass'],
  parts: {
    fue: { i: 'fue', v: 1.1, p: 0.05, r: 0.35 },
    fue2: { i: 'fue', v: 0.5, p: -0.35, r: 0.35, h: -2, t: [0.4, 0.8] },
    brass: { i: 'brass', v: 0.95, p: -0.05, r: 0.25 },
    futo: { i: 'futo', v: 0.62, p: -0.35, r: 0.12, s: 0.3 },
    syami: { i: 'syami', v: 0.42, p: 0.4, r: 0.12, s: 0.3, t: [0.15, 0.5] },
    bass: { i: 'bass', v: 0.75, s: 0.5 },
    oo: { i: 'oo', v: 1.1, r: 0.2 },
    shime: { i: 'shime', v: 0.46, p: -0.1, r: 0.1 },
    kane: { i: 'kane', v: 0.2, p: 0.45, r: 0.15 },
    chappa: { i: 'chappa', v: 0.32, p: 0.35, r: 0.3 },
    kake: { i: 'kake', v: 0.4, p: -0.1, r: 0.45 },
    gong: { i: 'gong', v: 0.6, r: 0.35 },
    sho: { i: 'sho', v: 0.13, r: 0.5, t: [0.5, 0.9] },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'D5 | D5 | D5 | A5',
      p: {
        gong: 'X............... | ................ | ................ | ................',
        oo: 'X..x..x.X..x..x. | X..x..x.X..x..x. | X..x..x.X..x..x. | X.x.X.x.XxxxXXXX',
        shime: '................ | ................ | x..xx..xx..xx..x | xxxxxxxxXXXXXXXX',
        futo: '@d3 1.1.1.1.1.1.1.1. | 1.112.1.1.112.1. | % | %',
        kake: '................ | ............H... | ................ | ................',
        fue: 'r:16 | r | r | r:8 r:2 a5:2 bb5 d6',
      },
    },
    A: {
      bars: 8,
      ch: 'Dm | Dm Bb | Dm | A5 | Dm | Bb | F A5 | Dm',
      p: {
        fue: `e5:4 f5:2 a5 d5:8 | e5:4 f5:2 a5 bb5:4 a5 | f5:2 e5 f5 a5 f5 e5 d5 f5 | e5:12 r:4
            | e5:4 f5:2 a5 d6:8 | bb5:2 a5 f5 a5 bb5 d6 bb5 a5 | f5:2 a5 f5 d5 e5 f5 e5 a4 | d5:8 r:4 d5:2' d5'`,
        futo: '@d3 1.112.1.1.112.3.',
        syami: '@d4 1.2.3.1.2.3.2.1.',
        bass: '#d2 1..1..1.1..1..1.',
        oo: 'X..x..x.X..x..x. | X..x..x.X.x.X.x.',
        shime: 'X.xxX.xxX.xxX.xx',
        kane: 'x..k..k.x..k..k.',
        chappa: 'X............... | ................ | ................ | ................',
      },
    },
    // 低い金管が迫る。1小節おきに「ハッ!」
    B: {
      bars: 8,
      ch: 'Dm | Dm | Bb | Bb | Dm | F | A5 | A5',
      p: {
        brass: `d4:6 e4:2 f4:4 a4 | d4:8 r | d4:6 f4:2 bb4:4 a4 | f4:8 r
              | d4:6 e4:2 f4:4 a4 | c5:6 a4:2 f4:4 a4 | e4:4 a4 e5 a4 | e5:12 r:4`,
        fue: `r:16 | r:8 a5:2 f5 e5 d5 | r:16 | r:8 bb5:2 a5 f5 d5
            | r:16 | r:8 c6:2 a5 f5 a5 | r:16 | r:4 e5:2 f5 a5 bb5 d6 e6`,
        futo: '@d3 1.112.1.1.112.3.',
        syami: '@d4 1.2.3.1.2.3.2.1.',
        bass: '#d2 1..1..1.1..1..1.',
        oo: 'X..x..x.X....... | X..x..x.X...X...',
        shime: 'X.xxX.xxX.xxX.xx | X.xxX.xxX...x...',
        kane: 'x..k..k.x..k..k.',
        kake: '................ | ............H...',
        chappa: 'X............... | ................',
      },
    },
    // 畳みかけ。同じ形を高さを変えて4回
    C: {
      bars: 8,
      ch: 'Dm | Dm | Bb | Bb | F | F | A5 | A5',
      p: {
        fue: `d6:2 a5 f5 a5 d6 a5 f5 a5 | d6:4 e6:2 d6 a5:8 | d6:2 bb5 f5 bb5 d6 bb5 f5 bb5 | d6:4 e6:2 d6 bb5:8
            | c6:2 a5 f5 a5 c6 a5 f5 a5 | c6:4 d6:2 c6 a5:8 | e6:2 a5 e5 a5 e6 a5 e5 a5 | e6:4' e6' e6:2' e6' e6:4`,
        brass: 'd4:12 r:4 | a4:12 r:4 | bb3:12 r:4 | bb4:12 r:4 | f4:12 r:4 | c5:12 r:4 | a4:12 r:4 | a4:4\' a4\' a4:2\' a4\' a4:4',
        futo: '@d3 1.1.1.1.1.1.1.1.',
        syami: '@d4 1.2.3.1.2.3.2.1.',
        bass: '#d2 1.1.1.1.1.1.1.1.',
        oo: 'X...X...X...X... | % | % | % | % | % | X.x.X.x.X.x.X.x. | X...X...X.X.X...',
        shime: 'X.xxX.xxX.xxX.xx | % | % | % | % | % | XxxxXxxxXxxxXxxx | X...X...X.X.Xxxx',
        kane: 'x.k.x.k.x.k.x.k.',
        sho: '@d4 *...............',
        chappa: 'X............... | ................',
      },
    },
  },
  form: [
    'I',
    'A',
    'B',
    { s: 'A', to: { fue: ['fue', 'fue2'] } },
    'C',
    'B',
    { s: 'A', to: { fue: ['fue', 'brass'] }, vol: { brass: 0.7 } },
    'C',
  ],
  loop: 1,
};
