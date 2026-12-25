import type { TrackDef } from '../score.ts';

// 9章 体: ロボの行進。昔のロボットアニメの主題歌ふうの、ヨナ抜き短音階(ラ シ ド ミ ファ)。
// 太い金管が歌い、鉄の足が2拍ごとに地面を踏む。
export const ch9: TrackDef = {
  id: 'ch9',
  bpm: 108,
  beats: 4,
  div: 4,
  key: -2,
  scale: [0, 4, 5, 9, 11],
  gain: 0,
  lead: ['brass', 'fue'],
  parts: {
    brass: { i: 'brass', v: 1, p: 0.05, r: 0.25 },
    brass2: { i: 'brass', v: 0.48, p: -0.35, r: 0.25, h: -2 },
    fue: { i: 'fue', v: 0.7, p: 0.3, r: 0.35, o: 12 },
    tuba: { i: 'tuba', v: 0.85, r: 0.1 },
    syami: { i: 'syami', v: 0.46, p: 0.4, r: 0.12 },
    oo: { i: 'oo', v: 1.05, r: 0.2 },
    shime: { i: 'shime', v: 0.42, p: -0.15, r: 0.12 },
    metal: { i: 'metal', v: 0.42, p: 0.15, r: 0.3 },
    steam: { i: 'steam', v: 0.34, p: -0.35, r: 0.2 },
    chappa: { i: 'chappa', v: 0.3, p: 0.4, r: 0.3 },
    kake: { i: 'kake', v: 0.36, p: -0.1, r: 0.5, t: [0.5, 0.9] },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'A5 | A5 | F | E5',
      p: {
        oo: 'X.......X....... | X.......X....... | X.......X....... | X...X...X.x.xxxx',
        metal: 'L.......l....... | L.......l....... | L.......l....... | L...l...L.......',
        steam: '....x.......x... | ....x.......x...',
        tuba: 'a2:4 r a2:2 a2 r:4 | a2:4 r a2:2 a2 c3:4 | f2:4 r f2:2 f2 a2:4 | e2:4 r e3 e2',
        brass: 'r:16 | r | r | r:8 e4:4 e4:2 e4',
      },
    },
    A: {
      bars: 8,
      ch: 'Am | F | E5 Am | E5 | Am | F Am | F E5 | Am',
      p: {
        brass: `a4:4 a4:3 a4:1 c5:4 e5 | f5:4 e5 c5:8 | b4:4 b4:3 c5:1 e5:4 c5 | b4:12 r:4
              | a4:4 a4:3 a4:1 c5:4 e5 | a5:4 f5 e5:8 | f5:4 e5:2 c5 b4:4 e4 | a4:12 r:4`,
        tuba: '#e2 1...1.1.5...1...',
        syami: '@a4 ..*...*...*...*.',
        oo: 'X.......X....... | X.......X...x.x.',
        shime: 'x..xx.x.x..xx.x. | x..xx.x.x.xxxxxx',
        metal: 'L.......l.......',
        steam: '....x.......x...',
        chappa: 'x............... | ................ | ................ | ................',
        kake: '................ | ................ | ................ | ....H...H.......',
      },
    },
    B: {
      bars: 8,
      ch: 'F | Am | E5:3 F:1 | E5 | F | E5:1 F:1 Am:2 | F Am | E5',
      p: {
        brass: `c5:4 c5:3 e5:1 f5:8 | e5:4 e5:3 c5:1 a4:8 | b4:4 b4:3 c5:1 e5:4 f5 | e5:12 r:4
              | f5:4 f5:3 a5:1 c6:8 | b5:4 a5:3 f5:1 e5:8 | f5:2 e5 c5 b4 a4:4 c5 | b4:4 c5:2 b4 e4:4 r`,
        tuba: '#e2 1...5...1...5...',
        syami: '@a4 1.1.2.2.3.3.2.2.',
        oo: 'X.......X.......',
        shime: 'x.oox.oox.oox.oo',
        metal: 'L.......l.......',
        steam: '....x.......x...',
        chappa: 'x............... | ................',
        kake: '................ | ................ | ................ | ....H...H.......',
      },
    },
    // 足音だけの行進。胴体(低音)と手足(三味線)が別々に動き、最後にそろう
    C: {
      bars: 8,
      ch: 'Am | Am | F | E5 | Am | Am | F | E5',
      p: {
        tuba: `a2:2' a2' r a2 c3:4 b2 | a2:2' a2' r a2 e3:4 c3 | f2:2' f2' r f2 a2:4 c3 | b2:2' b2' r b2 e2:4 r
             | a2:2' a2' r a2 c3:4 b2 | a2:2' a2' r a2 e3:4 c3 | f3:2' e3' c3' b2' a2:4 c3 | e2:4 e2:2 e2 e2:4 r`,
        fue: `r:16 | r:8 a4:2 c5 e5:4 | r:16 | r:8 e5:2 c5 b4:4
            | r:16 | r:8 a4:2 c5 e5:4 | f5:4 e5 c5 a4 | b4:4 b4:2 b4 b4:4 r`,
        syami: 'e5:2 r c5 r e5 c5 b4 r | % | f5:2 r c5 r f5 c5 a4 r | e5:2 r b4 r e5 b4 e5 r',
        oo: 'X.......X....... | X.......X....... | X.......X....... | X...X...X.x.xxxx',
        metal: 'L.......l....... | L.......l....... | L.......l....... | L...l...L.......',
        steam: '..k...k...k...k.',
        shime: '................ | ................ | ....x.......x... | x.x.x.x.xxxxxxxx',
      },
    },
  },
  form: [
    'I',
    'A',
    { s: 'A', to: { brass: ['brass', 'brass2'] } },
    'B',
    { s: 'A', to: { brass: ['brass', 'brass2', 'fue'] } },
    'C',
    'B',
    { s: 'A', to: { brass: ['brass', 'brass2', 'fue'] } },
  ],
  loop: 1,
};
