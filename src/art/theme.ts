// 舞台ごとの色。背景・地形・小物は、どれもここの色から組み立てる(1つの舞台の中で色がばらけないように)。
// 決めごと:
//  - 主役の朱 #f04e2e と青緑 #16a79b は、背景にも地面にも置かない。似た色を使うときは、くすませるか暗くする。
//  - 背景(sky far mid near)は彩度と対比が低い。奥ほど空の色に近い。
//  - 地面は背景との明るさの差で読ませる。明るい舞台では地面を暗く、暗い舞台では縁(top)を明るくする。
//  - つかめない壁(slick)は、どの舞台でも「青〜紫の、釉薬をかけた焼き物」。地面の色相から離す。

export interface Theme {
  id: string;
  /** 背景の空の上・中・下 */
  sky: [string, string, string];
  /** 遠景・中景・近景 */
  far: string;
  mid: string;
  near: string;
  /** 地面の縁(芝・瓦・雪など)、面、影の面、模様の線 */
  ground: { top: string; face: string; shade: string; line: string };
  /** 差し色と、灯りの色 */
  accent: string;
  light: string;
  /** つかめない壁 */
  slick: { face: string; shine: string };
  /** 落ちたらやられる所。top=水際の線 body=中身 glow=照り返し */
  liquid: { kind: 'lava' | 'river' | 'poison' | 'cloud' | 'ink'; top: string; body: string; glow: string };
  motif: 'seigaiha' | 'asanoha' | 'ichimatsu';
  /** 地面の上端の飾り */
  edge: 'grass' | 'snow' | 'tile' | 'wood' | 'stone' | 'cloud' | 'metal' | 'moss' | 'cloth';
  /** 0〜1。暗い舞台で、灯り以外を沈める強さ */
  dark?: number;
  /** bg.ts のどの情景を使うか */
  bgKey: string;
}

export const THEMES: Record<string, Theme> = {
  // 序章・ハブ: 神社の境内、のどかな昼
  keidai: {
    id: 'keidai',
    sky: ['#8cc3d6', '#c6e0da', '#f3ead1'],
    far: '#b4d0c6',
    mid: '#8fb5a3',
    near: '#668f7d',
    ground: { top: '#83ad58', face: '#a37c58', shade: '#6e4d3b', line: '#bd9670' },
    accent: '#c8502f',
    light: '#ffd27a',
    slick: { face: '#6179ad', shine: '#e2ecfa' },
    liquid: { kind: 'river', top: '#e6f6f2', body: '#2f7f9f', glow: '#7cc7d6' },
    motif: 'seigaiha',
    edge: 'grass',
    bgKey: 'keidai',
  },
  // 1章 跳ね: 正月遊びの里の朝。畳と木の縁
  hane: {
    id: 'hane',
    sky: ['#a5d0e2', '#e4dfe6', '#f8d3c9'],
    far: '#dcccd8',
    mid: '#bfaec6',
    near: '#94829f',
    ground: { top: '#4a4f86', face: '#c3b67c', shade: '#857648', line: '#d8cd98' },
    accent: '#d9a53a',
    light: '#ffe2a0',
    slick: { face: '#6f74b8', shine: '#eceafd' },
    liquid: { kind: 'river', top: '#f2f7f5', body: '#46799f', glow: '#a9d3df' },
    motif: 'asanoha',
    edge: 'cloth',
    bgKey: 'hane',
  },
  // 2章 縄: 注連縄を巻いた岩山の断崖。雲海と雪の峰
  nawa: {
    id: 'nawa',
    sky: ['#86abc6', '#bfd4df', '#ece9e0'],
    far: '#c6d4dd',
    mid: '#9fb4c4',
    near: '#758da0',
    ground: { top: '#f3f6f8', face: '#6f8096', shade: '#465469', line: '#8798ad' },
    accent: '#d3a958',
    light: '#ffe0a0',
    slick: { face: '#474a86', shine: '#d3dbf8' },
    liquid: { kind: 'cloud', top: '#f4f3f4', body: '#717c9b', glow: '#d2d8e8' },
    motif: 'seigaiha',
    edge: 'snow',
    bgKey: 'nawa',
  },
  // 3章 目: 霧の夜の竹林。霧が明るく、地面が暗い
  me: {
    id: 'me',
    sky: ['#14223f', '#25445a', '#4c7378'],
    far: '#40646c',
    mid: '#2f505b',
    near: '#213b49',
    ground: { top: '#92a75a', face: '#414a63', shade: '#232a40', line: '#566079' },
    accent: '#d9b24a',
    light: '#ffe08a',
    slick: { face: '#5563a6', shine: '#ccd8ff' },
    liquid: { kind: 'poison', top: '#e07ad0', body: '#4b2257', glow: '#b04bb0' },
    motif: 'asanoha',
    edge: 'moss',
    dark: 0.35,
    bgKey: 'me',
  },
  // 4章 重さ: ムスビさまの巨大な台所。煮えたぎる大釜
  omosa: {
    id: 'omosa',
    sky: ['#8a6547', '#c69a63', '#e6c88e'],
    far: '#c79f6c',
    mid: '#a67c52',
    near: '#805a40',
    ground: { top: '#deb074', face: '#8a5a3b', shade: '#573428', line: '#a4714b' },
    accent: '#c9912f',
    light: '#ffd488',
    slick: { face: '#5a789b', shine: '#e6f0f6' },
    liquid: { kind: 'lava', top: '#fff0b8', body: '#c9742a', glow: '#ffc25e' },
    motif: 'ichimatsu',
    edge: 'wood',
    bgKey: 'omosa',
  },
  // 5章 磁: たたら場とからくり工場。溶けた鉄の明かり
  ji: {
    id: 'ji',
    sky: ['#2b1d2b', '#4c2e33', '#865046'],
    far: '#66403f',
    mid: '#4d3136',
    near: '#35232c',
    ground: { top: '#a9b7c3', face: '#53616f', shade: '#303b48', line: '#6b7a89' },
    accent: '#d98a3c',
    light: '#ffb45e',
    slick: { face: '#5c4a7d', shine: '#ddd0f7' },
    liquid: { kind: 'lava', top: '#ffe07a', body: '#d2431f', glow: '#ff9433' },
    motif: 'ichimatsu',
    edge: 'metal',
    dark: 0.2,
    bgKey: 'ji',
  },
  // 6章 天地: 雲の上。上からも下からも塔が伸びる空の御殿
  tenchi: {
    id: 'tenchi',
    sky: ['#b7a8d4', '#e9ccd9', '#f7e2c6'],
    far: '#d9c4dc',
    mid: '#bca4c8',
    near: '#927ea9',
    ground: { top: '#4f588f', face: '#8b7399', shade: '#594a74', line: '#a68fb4' },
    accent: '#d9a441',
    light: '#ffe6a8',
    slick: { face: '#4f7cab', shine: '#eaf7ff' },
    liquid: { kind: 'cloud', top: '#fff3ea', body: '#7d6ba0', glow: '#e3c9e0' },
    motif: 'seigaiha',
    edge: 'tile',
    bgKey: 'tenchi',
  },
  // 7章 荷: 夜祭りの町。提灯の列と川
  ni: {
    id: 'ni',
    sky: ['#161b40', '#2c3160', '#5a4c72'],
    far: '#3b3f6c',
    mid: '#2e3259',
    near: '#212547',
    ground: { top: '#c3bcc6', face: '#686480', shade: '#3d3b56', line: '#807c98' },
    accent: '#e89a3e',
    light: '#ffb347',
    slick: { face: '#3f5fa8', shine: '#c9dcff' },
    liquid: { kind: 'river', top: '#d5e4f2', body: '#23457f', glow: '#f0a95c' },
    motif: 'seigaiha',
    edge: 'stone',
    dark: 0.25,
    bgKey: 'ni',
  },
  // 8章 穴: 白い蔵の並ぶ墨絵の世界。白・灰・墨だけ
  ana: {
    id: 'ana',
    sky: ['#d3d3d4', '#e6e5e2', '#f3f1ea'],
    far: '#d0d0d1',
    mid: '#b4b4b8',
    near: '#8d8d94',
    ground: { top: '#34343c', face: '#65656e', shade: '#3b3b44', line: '#8a8a92' },
    accent: '#a8483a',
    light: '#fff3d8',
    slick: { face: '#23242f', shine: '#ffffff' },
    liquid: { kind: 'ink', top: '#6d6d7a', body: '#16161d', glow: '#4b4b58' },
    motif: 'ichimatsu',
    edge: 'tile',
    bgKey: 'ana',
  },
  // 9章 体: 夕焼けの小さな町。模型の盤のような地面
  karada: {
    id: 'karada',
    sky: ['#7565a0', '#c98d9b', '#f3c696'],
    far: '#c2909f',
    mid: '#94718f',
    near: '#6c5679',
    ground: { top: '#a99b50', face: '#71495a', shade: '#432a42', line: '#8c626e' },
    accent: '#d98b3a',
    light: '#ffd089',
    slick: { face: '#555c9e', shine: '#e6e4ff' },
    liquid: { kind: 'river', top: '#ffe9cf', body: '#4d4f86', glow: '#f0a27c' },
    motif: 'ichimatsu',
    edge: 'grass',
    bgKey: 'karada',
  },
  // 終章: ほどけた縁の世界。金の雲の足場
  shusho: {
    id: 'shusho',
    sky: ['#2b1838', '#552a51', '#96566a'],
    far: '#6b3a5c',
    mid: '#52294d',
    near: '#3a1c3d',
    ground: { top: '#dbb050', face: '#6a3d63', shade: '#3a1f41', line: '#855679' },
    accent: '#c6384a',
    light: '#ffd98a',
    slick: { face: '#454f98', shine: '#ced5ff' },
    liquid: { kind: 'poison', top: '#ff8f9f', body: '#46123a', glow: '#c0385f' },
    motif: 'asanoha',
    edge: 'cloud',
    dark: 0.2,
    bgKey: 'shusho',
  },
  // 無限塔: 雲を抜けて伸びる木組みの塔。空の色は背景が高さで変える(ここは一番下の夕暮れ)
  tower: {
    id: 'tower',
    sky: ['#4a4c7e', '#a07a94', '#eab48f'],
    far: '#a17f95',
    mid: '#7c6382',
    near: '#5a4a6b',
    ground: { top: '#d3a874', face: '#80594b', shade: '#4d3338', line: '#99705c' },
    accent: '#d3a03c',
    light: '#ffd48a',
    slick: { face: '#4d6796', shine: '#deebf8' },
    liquid: { kind: 'cloud', top: '#ffeadb', body: '#64597f', glow: '#d9b3b6' },
    motif: 'asanoha',
    edge: 'wood',
    bgKey: 'tower',
  },
  // 縁日の夜の広場。幕を張ったやぐら舞台
  ennichi: {
    id: 'ennichi',
    sky: ['#1b1a3d', '#3a2d5b', '#74506d'],
    far: '#4a3a66',
    mid: '#3a2d54',
    near: '#292142',
    ground: { top: '#86406f', face: '#765660', shade: '#432e42', line: '#90707a' },
    accent: '#e0a040',
    light: '#ffc061',
    slick: { face: '#455aa6', shine: '#d0dcff' },
    liquid: { kind: 'river', top: '#d9ecf0', body: '#28507c', glow: '#f2b266' },
    motif: 'ichimatsu',
    edge: 'cloth',
    dark: 0.25,
    bgKey: 'ennichi',
  },
};
/** 舞台の色。知らない名前なら境内 */
export function getTheme(id: string): Theme {
  return THEMES[id] ?? THEMES.keidai;
}
