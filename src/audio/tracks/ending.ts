import type { TrackDef } from '../score.ts';

// エンディング: 仲直り。はじめは笛(ミチ)が歌い、半拍おくれて尺八(ヅレ)が追いかける。
// 途中から2人の声がぴったりそろい、ハモって帰り道を歩く。題名曲と同じ調で終わる。
export const ending: TrackDef = {
  id: 'ending',
  bpm: 84,
  beats: 4,
  div: 4,
  key: 0,
  gain: 0,
  lead: ['fue', 'solo'],
  parts: {
    fue: { i: 'fue', v: 0.95, p: 0.18, r: 0.45 },
    solo: { i: 'shaku', v: 1, p: -0.15, r: 0.5 },
    zure: { i: 'shaku', v: 0.55, p: -0.3, r: 0.5 },
    duo: { i: 'shaku', v: 0.62, p: -0.25, r: 0.45, h: -2 },
    koto: { i: 'koto', v: 0.5, p: -0.3, r: 0.35 },
    tekkin: { i: 'tekkin', v: 0.26, p: 0.4, r: 0.45 },
    sho: { i: 'sho', v: 0.2, r: 0.5 },
    bass: { i: 'bass', v: 0.65 },
    syami: { i: 'syami', v: 0.32, p: 0.35, r: 0.25 },
    oo: { i: 'oo', v: 0.55, r: 0.35 },
    shime: { i: 'shime', v: 0.2, p: -0.1, r: 0.2 },
    suzu: { i: 'suzu', v: 0.22, p: 0.4, r: 0.5 },
    rin: { i: 'rin', v: 0.26, p: -0.2, r: 0.5 },
  },
  sec: {
    I: {
      bars: 4,
      ch: 'C9 | F6 | C9 | Gs',
      p: {
        koto: '@c4 1.3.4.5.6.5.4.3. | 1.3.4.5.6.5.4.3. | 1.3.4.5.6.5.4.3. | 1.2.3.4.5.4.3.2.',
        sho: '@g4 *...............',
        bass: '#c2 1.......1.......',
        rin: 'x............... | ................ | ................ | ................',
      },
    },
    // ミチの歌を、ヅレが半拍おくれて追いかける
    A: {
      bars: 8,
      ch: 'C9 Gs | C9 F6 | C9:3 Gs:1 | Am7 | C9 Gs | F6 C9 | C9:3 Gs:1 | C9',
      p: {
        fue: `e5:4 g5:2 a5 d5:8 | e5:4 g5:2 a5 c6:4 a5 | g5:4 a5:2 g5 e5:4 d5 | c5:4 d5 e5:8
            | e5:4 g5:2 a5 d6:8 | c6:2 d6 c6 a5 g5:4 e5 | g5:4 a5:2 g5 e5:4 d5 | c5:12 r:4`,
        zure: `r:10 e4:4 g4:2 | a4:2 d4:8 r:6 | r:16 | r:10 c4:4 d4:2
            | e4:6 r:4 e4:4 g4:2 | a4:2 d5:8 r:6 | r:16 | r:4 e4 g4:8`,
        koto: '@c4 1.3.4.5.6.5.4.3.',
        sho: '@g4 *.......*.......',
        bass: '#c2 1.......1...5...',
        oo: 'x.......o.......',
        suzu: 'x............... | ................',
      },
    },
    B: {
      bars: 8,
      ch: 'F6 | C9 Am7 | F6 Gs | Am7 C9 | Dm7 Gs | F6 C9 | Am7 Gs | Dm7 Gs',
      p: {
        fue: `a5:6 c6:2 a5:4 g5 | e5:4 g5 a5:8 | a5:6 c6:2 d6:4 c6 | a5:4 g5 e5:8
            | d5:6 e5:2 g5:4 a5 | c6:4 a5 g5:8 | e5:4 g5:2 a5 d6:4 c6 | a5:4 g5 d5:8`,
        koto: '@c4 1.2.4.5.6.5.4.2.',
        syami: '@c4 ....2...4...2...',
        sho: '@g4 *.......*.......',
        bass: '#c2 1.....5.1.......',
        oo: 'X.......o..o....',
        shime: 'o...o.o.o...o.oo',
        suzu: 'x............... | ................',
        tekkin: '@c5 ....3.......4...',
      },
    },
    // 帰り道
    C: {
      bars: 8,
      ch: 'F6 | C9 Gs | Am7 | Gs | F6 | F6 Am7 | Dm7 | Gs',
      p: {
        fue: `c6:6 a5:2 g5:4 a5 | g5:6 e5:2 d5:4 e5 | a5:6 g5:2 e5:4 g5 | d5:12 r:4
            | c6:6 a5:2 g5:4 a5 | c6:4 d6 e6:8 | d6:6 c6:2 a5:4 c6 | d6:12 r:4`,
        koto: '@c4 1.2.4.5.6.5.4.2.',
        syami: '@c4 ....2...4...2...',
        sho: '@g4 *.......*.......',
        bass: '#c2 1.....5.1...5...',
        oo: 'X.......o..o....',
        shime: 'o...o.o.o...o.oo',
        suzu: 'x............... | ................',
        tekkin: '@c5 ....3.......4...',
      },
    },
  },
  form: [
    'I',
    'A',
    { s: 'A', to: { fue: 'solo' }, mute: ['zure'] },
    { s: 'B', to: { fue: ['fue', 'duo'] } },
    { s: 'A', to: { fue: ['fue', 'duo'] }, mute: ['zure'] },
    { s: 'C', to: { fue: ['fue', 'duo'] } },
    { s: 'A', key: 2, to: { fue: ['fue', 'duo'] }, mute: ['zure'] },
    { s: 'B', key: 2, to: { fue: ['fue', 'duo'] } },
    { s: 'A', key: 2, to: { fue: ['fue', 'duo'] }, mute: ['zure'] },
  ],
  loop: 0,
};
