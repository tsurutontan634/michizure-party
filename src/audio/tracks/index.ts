// 全曲の一覧。names.ts の TRACKS と1対1で対応する(欠けていると型検査で分かる)。
import type { TrackId } from '../names.ts';
import type { TrackDef } from '../score.ts';
import { title } from './title.ts';
import { keidai } from './keidai.ts';
import { ch1 } from './ch1.ts';
import { ch2 } from './ch2.ts';
import { ch3 } from './ch3.ts';
import { ch4 } from './ch4.ts';
import { ch5 } from './ch5.ts';
import { ch6 } from './ch6.ts';
import { ch7 } from './ch7.ts';
import { ch8 } from './ch8.ts';
import { ch9 } from './ch9.ts';
import { shusho } from './shusho.ts';
import { boss } from './boss.ts';
import { final } from './final.ts';
import { ennichi } from './ennichi.ts';
import { mini_fast } from './mini_fast.ts';
import { mini_groove } from './mini_groove.ts';
import { tower } from './tower.ts';
import { result } from './result.ts';
import { ending } from './ending.ts';

export const TRACK_DEFS: Record<TrackId, TrackDef> = {
  title,
  keidai,
  ch1,
  ch2,
  ch3,
  ch4,
  ch5,
  ch6,
  ch7,
  ch8,
  ch9,
  shusho,
  boss,
  final,
  ennichi,
  mini_fast,
  mini_groove,
  tower,
  result,
  ending,
};
