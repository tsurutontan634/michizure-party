import type { TrackDef } from '../score.ts';

// 8章 穴: 7拍子で走り続け、こだまが返ってくる。
// 区画が替わるたびに短3度ずれた調へ「抜ける」。4回抜けると元の調に戻る(穴を通ったら別の場所、でも道はつながっている)。
export const ch8: TrackDef = {
  id: 'ch8',
  bpm: 290,
  beats: 7,
  div: 2,
  key: 0,
  scale: [0, 4, 5, 9, 11],
  gain: 0,
  echo: { beats: 3, fb: 0.42 },
  lead: ['tekkin', 'fue'],
  parts: {
    tekkin: { i: 'tekkin', v: 1, p: 0.1, r: 0.35, e: 0.42 },
    fue: { i: 'fue', v: 0.85, p: -0.05, r: 0.45, e: 0.35 },
    riff: { i: 'dorei', v: 0.55, p: -0.35, r: 0.3, e: 0.18, s: 1 },
    bass: { i: 'pulse', v: 0.62 },
    oo: { i: 'oo', v: 0.85, r: 0.15 },
    shime: { i: 'shime', v: 0.32, p: 0.15, r: 0.12 },
    kane: { i: 'kane', v: 0.16, p: 0.5, r: 0.25, e: 0.3 },
    sho: { i: 'sho', v: 0.13, r: 0.5 },
    syami: { i: 'syami', v: 0.42, p: 0.4, r: 0.15, t: [0.3, 0.7], s: 0.9 },
    clap: { i: 'clap', v: 0.3, p: -0.2, r: 0.3, t: [0.55, 0.95] },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'Am9 | Am9 | Am9 | E5',
      p: {
        riff: '@a4 1.4.2.4.3.4.2.',
        oo: 'X............. | X............. | X...x...X..... | X...X...X.x.xx',
        shime: '.............. | .............. | x.x.x.x.x.x.x. | x.x.x.x.xxxxxx',
        sho: '[a4,b4,e5]:14',
      },
    },
    A: {
      bars: 8,
      ch: 'Am9 | Am | F | E5 | Am9 | Am:4 E5:3 | F:4 E5:3 | E5',
      p: {
        tekkin: `e5:4 b5 a5:6 | c6:4 b5 e5:6 | f5:4 a5 c6:6 | b5:8 r:6
               | e5:4 b5 a5:6 | c6:4 e6 b5:6 | a5:4 f5 b5:6 | e5:8 r:6`,
        riff: '@a4 1.4.2.4.3.4.2.',
        bass: '#a1 1...1...1...5.',
        oo: 'X.......X...x.',
        shime: 'x.o.x.o.x.o.o. | x.o.x.o.x.oxox',
        kane: 'x.k.k.k.x.k.k.',
        sho: '@e5 *.............',
        syami: '@a3 1.2.1.2.1.2.3.',
        clap: '....x.......x.',
      },
    },
    B: {
      bars: 8,
      ch: 'F | F | Am | Am | F | E5 | Am:4 E5:3 | Am',
      p: {
        fue: `c6:4 a5:2 c6 e6:6 | c6:4 b5:2 a5 f5:6 | a5:4 b5:2 c6 e6:6 | c6:4 a5:4 e5:6
            | c6:4 a5:2 c6 f6:6 | e6:4 c6:2 b5 e5:6 | a5:2 b5 c6 e6 b5 c6 b5 | a5:8 r:6`,
        riff: '@a4 1.3.2.3.4.3.2.',
        bass: '#a1 1.1.1.1.1.1.1.',
        oo: 'X...x...X.....',
        shime: 'x.o.x.o.x.o.o. | x.o.x.o.x.oxox',
        kane: '..k...k...k.k.',
        sho: '@e5 *.............',
        syami: '@a3 1.2.1.2.1.2.3.',
        clap: '....x.......x.',
      },
    },
    // 落ちている途中。短い合図だけを投げて、こだまと掛け合う
    C: {
      bars: 8,
      ch: 'Am9 | Am9 | F | F | Am9 | Am9 | E5 | E5',
      p: {
        tekkin: `e5:2 a5 b5:4 r:6 | r:14 | f5:2 a5 c6:4 r:6 | r:14
               | e5:2 a5 b5:4 r:6 | c6:2 b5 e5:4 r:6 | e5:2 b5 e6:4 r:6 | b5:2' b5' b5' b5' e5:6`,
        riff: `r:14 | a4:2 e5 b4 e5 c5 e5 b4 | r:14 | a4:2 f5 c5 f5 a4 f5 c5
             | r:14 | a4:2 e5 b4 e5 c5 e5 b4 | r:14 | e5:2 b4 e5 b4 e5 b4 b4`,
        bass: '#a1 1.............',
        oo: 'X............. | ........x...x. | X............. | ........x...x. | X............. | ........x...x. | X...X...X..... | X.X.X.X.XxXxXx',
        shime: '.............. | x.o.x.o.x.o.o.',
        kane: '..k...k...k.k.',
        sho: '@e5 *.............',
      },
    },
  },
  form: [
    'I',
    'A',
    'B',
    { s: 'A', key: 3 },
    { s: 'B', key: 3 },
    { s: 'C', key: 3 },
    { s: 'A', key: -6 },
    { s: 'B', key: -6 },
    { s: 'A', key: -3, to: { tekkin: ['tekkin', 'fue'] }, vol: { fue: 0.7 } },
    { s: 'C', key: -3 },
  ],
  loop: 1,
};
