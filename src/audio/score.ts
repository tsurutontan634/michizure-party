// 譜面の読み取り。文字で書いた旋律・太鼓・伴奏の型を、時刻つきの音の並びに直す。
//
// 旋律   'e5:4 g5:2 a5 d5:8 | …'   音名オクターブ:長さ(1拍を div 個に割った数。省略すると直前と同じ)
//         後ろに付ける印: ! 強く  , 弱く  ' 短く切る  * 細かい飾り  / 直前の音からすべる  _ 終わりを落とす  > 次の音へ抜ける
//         (g5)a5:4 頭に短い飾りの音  [c4,e4,g4]:8 和音  r:4 休み  ~:4 前の音をのばす  % 前の小節をくり返す
// 太鼓   'X..x..x.'  1文字=1刻み。X強 x中 o弱 ,かすか r2連打 ほか楽器ごとの文字(K k T t など)
// 伴奏   '@c4 1.2.3.2.'  和音の音を、c4 から上へ数えた番号で弾く。* は和音をまとめて鳴らす
// 低音   '#c2 1...5...'  和音の根音からの度数(1 2 3 4 5 6 7 8、l=5度下)。- は音を止める
// 小節が足りないときは、書いた分を頭からくり返す。

export type InstId =
  | 'fue'
  | 'shaku'
  | 'noh'
  | 'syami'
  | 'futo'
  | 'koto'
  | 'bass'
  | 'mokkin'
  | 'tekkin'
  | 'dorei'
  | 'tuba'
  | 'brass'
  | 'sho'
  | 'lead'
  | 'pulse'
  | 'oo'
  | 'shime'
  | 'tsuzumi'
  | 'kane'
  | 'clap'
  | 'suzu'
  | 'hyoshi'
  | 'moku'
  | 'metal'
  | 'chappa'
  | 'gong'
  | 'rin'
  | 'steam'
  | 'kake'
  | 'bird';

const DRUM: ReadonlySet<InstId> = new Set<InstId>([
  'oo',
  'shime',
  'tsuzumi',
  'kane',
  'clap',
  'suzu',
  'hyoshi',
  'moku',
  'metal',
  'chappa',
  'gong',
  'rin',
  'steam',
  'kake',
  'bird',
]);
export const isDrum = (i: InstId): boolean => DRUM.has(i);

export interface PartDef {
  i: InstId;
  /** 音量。1=ふつう */
  v: number;
  /** 左右 -1〜1 */
  p?: number;
  /** 残響 */
  r?: number;
  /** 盛り上がり(tension)がこの範囲で、無音から全開になる。無ければいつも鳴る */
  t?: readonly [number, number];
  /** 音程の移動(半音)。12でオクターブ上 */
  o?: number;
  /** こだまの量(曲に echo があるとき) */
  e?: number;
  /** ハモリ。曲の音階の中で何段ずらして弾くか(-2 で2段下) */
  h?: number;
  /** 音の長さの上限(拍)。短く切って軽く聞かせる */
  s?: number;
}
export interface SecDef {
  bars: number;
  /** 和音の流れ。小節ごとに | で区切り、中は等分(C:3 G:2 のように拍数も書ける) */
  ch: string;
  p: Record<string, string>;
}
export interface FormItem {
  s: string;
  /** この回だけの移調(半音) */
  key?: number;
  /** 旋律の行を別のパートに弾かせる。並べると重ねる */
  to?: Record<string, string | readonly string[]>;
  /** この回は休むパート */
  mute?: readonly string[];
  /** この回だけの音量の倍率 */
  vol?: Record<string, number>;
}
export interface TrackDef {
  id: string;
  bpm: number;
  /** 1小節の拍数 */
  beats: number;
  /** 1拍を何個に割って書くか */
  div: number;
  /** はね。[単位(拍), 後ろへずらす量]。[1, 1/6] で三連のはね */
  swing?: readonly [number, number];
  /** 移調(半音) */
  key: number;
  /** ハモリに使う音階(0=ド)。書かなければ ドレミソラ */
  scale?: readonly number[];
  /** 効果音を合わせる五音音階の調(半音)。書かなければ key と同じ */
  penta?: number;
  /** わざと付ける大きさの差(dB)。実測してそろえる分は levels.ts が持つ */
  gain: number;
  /** 主旋律を受け持つパート(検査で使う) */
  lead: readonly string[];
  echo?: { beats: number; fb: number };
  parts: Record<string, PartDef>;
  sec: Record<string, SecDef>;
  form: readonly (string | FormItem)[];
  /** 最後まで行ったら form の何番目に戻るか */
  loop: number;
}

/** 1つの音 */
export interface Ev {
  /** 頭からの拍 */
  b: number;
  /** 長さ(拍) */
  d: number;
  /** パート番号 */
  p: number;
  /** 音の高さ(太鼓は0) */
  m: number;
  /** 太鼓の文字 */
  h: string;
  /** 強さ */
  v: number;
  /** 頭の飾りの音 */
  g: number;
  /** すべり始める高さ(0=なし) */
  s: number;
  /** ' 短く  * 飾り  _ 落とす  > 抜ける をまとめた印 */
  a: string;
  /** 直前の音と切れ目なくつながっているか */
  leg: boolean;
}
export interface ChordSpan {
  b0: number;
  b1: number;
  root: number;
  pcs: number[];
  name: string;
}
export interface Score {
  def: TrackDef;
  /** 全体の拍数と、2周目に戻る拍 */
  beats: number;
  loopB: number;
  parts: string[];
  evs: Ev[];
  secs: { name: string; b0: number; b1: number; key: number }[];
  chords: ChordSpan[];
}

const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function noteNo(s: string): number {
  const m = /^([a-g])([#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error(`音名が読めない: ${s}`);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

const QUAL: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  M7: [0, 4, 7, 11],
  '9': [0, 2, 4, 7],
  m9: [0, 2, 3, 7],
  s: [0, 5, 7],
  s2: [0, 2, 7],
  // 四度を積んだ和音。長調でも短調でもない、和風の響き
  q: [0, 5, 10],
  M79: [0, 2, 4, 7, 11],
};
export interface Chord {
  root: number;
  bass: number;
  iv: number[];
  name: string;
}
export function chordOf(s: string): Chord {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(s);
  const q = m && QUAL[m[3]];
  if (!m || !q) throw new Error(`和音が読めない: ${s}`);
  const acc = (x: string): number => (x === '#' ? 1 : x === 'b' ? -1 : 0);
  const root = (PC[m[1].toLowerCase()] + acc(m[2]) + 12) % 12;
  const bass = m[4] ? (PC[m[4].toLowerCase()] + acc(m[5]) + 12) % 12 : root;
  return { root, bass, iv: q, name: s };
}

/** 小節に分け、% を展開し、足りない分は頭からくり返す */
function barsOf(src: string, bars: number): string[] {
  const raw = src.split('|').map((x) => x.trim());
  const out: string[] = [];
  for (const b of raw) {
    if (b === '%') {
      if (!out.length) throw new Error('先頭の小節に % は使えない');
      out.push(out[out.length - 1]);
    } else out.push(b);
  }
  if (out.length > bars) throw new Error(`小節が多い: ${out.length}/${bars}`);
  if (bars % out.length !== 0) throw new Error(`くり返しが割り切れない: ${out.length}小節を${bars}小節に`);
  const n = out.length;
  for (let i = n; i < bars; i++) out.push(out[i % n]);
  return out;
}

interface Raw {
  s: number;
  l: number;
  m: number[];
  h: string;
  v: number;
  g: number;
  sl: number;
  a: string;
}

function readMelody(bars: string[], per: number, div: number): Raw[] {
  const out: Raw[] = [];
  let len = div;
  let prev = 0;
  bars.forEach((bar, bi) => {
    let at = 0;
    for (const tok of bar.split(/\s+/)) {
      if (!tok) continue;
      const m = /^(?:\(([a-g][#b]?\d)\))?(r|~|\[[^\]]+\]|[a-g][#b]?\d)(?::(\d+))?([!,'*/_>]*)$/.exec(tok);
      if (!m) throw new Error(`${bi + 1}小節目: 読めない「${tok}」`);
      if (m[3]) len = Number(m[3]);
      const s = bi * per + at;
      at += len;
      if (m[2] === 'r') continue;
      if (m[2] === '~') {
        const last = out[out.length - 1];
        if (!last || last.s + last.l !== s) throw new Error(`${bi + 1}小節目: ~ の前に音がない`);
        last.l += len;
        continue;
      }
      const ms = m[2][0] === '[' ? m[2].slice(1, -1).split(',').map((x) => noteNo(x.trim())) : [noteNo(m[2])];
      const f = m[4];
      // 拍の頭をほんの少し強くすると、機械が棒読みしている感じが消える
      const pos = s % per;
      const beat = pos === 0 ? 1 : pos % div === 0 ? 0.94 : 0.86;
      const v = beat * (f.includes('!') ? 1.25 : f.includes(',') ? 0.62 : 1);
      out.push({ s, l: len, m: ms, h: '', v, g: m[1] ? noteNo(m[1]) : 0, sl: f.includes('/') ? prev : 0, a: f.replace(/[!,/]/g, '') });
      prev = ms[ms.length - 1];
    }
    if (at !== per) throw new Error(`${bi + 1}小節目: 長さが ${at}(正しくは ${per})「${bar}」`);
  });
  return out;
}

const LEVEL: Record<string, number> = { X: 1, x: 0.72, o: 0.46, ',': 0.26, r: 0.55 };
function readDrum(bars: string[], per: number): Raw[] {
  const out: Raw[] = [];
  bars.forEach((bar, bi) => {
    const b = bar.replace(/\s+/g, '');
    if (b.length !== per) throw new Error(`${bi + 1}小節目: 刻みが ${b.length}(正しくは ${per})「${bar}」`);
    for (let i = 0; i < per; i++) {
      const c = b[i];
      if (c === '.') continue;
      // 大文字は強く、小文字は弱く
      const v = LEVEL[c] ?? (c === c.toUpperCase() ? 0.9 : 0.55);
      out.push({ s: bi * per + i, l: 1, m: [0], h: c, v, g: 0, sl: 0, a: '' });
      if (c === 'r') out.push({ s: bi * per + i + 0.5, l: 0.5, m: [0], h: 'x', v: v * 0.8, g: 0, sl: 0, a: '' });
    }
  });
  return out;
}

const DEG: Record<string, number> = { '1': 0, '2': 2, '3': 4, '4': 5, '5': 7, '6': 9, '7': 10, '8': 12, l: -5 };
function readPattern(src: string, nbar: number, per: number, div: number, chAt: (step: number) => Chord): Raw[] {
  const m = /^([@#])([a-g][#b]?\d)\s+([\s\S]*)$/.exec(src);
  if (!m) throw new Error(`伴奏の型が読めない: ${src}`);
  const lo = noteNo(m[2]);
  const bars = barsOf(m[3], nbar);
  const out: Raw[] = [];
  const cut: number[] = [];
  bars.forEach((bar, bi) => {
    const b = bar.replace(/\s+/g, '');
    if (b.length !== per) throw new Error(`${bi + 1}小節目: 刻みが ${b.length}(正しくは ${per})「${bar}」`);
    for (let i = 0; i < per; i++) {
      const c = b[i];
      if (c === '.') continue;
      const s = bi * per + i;
      cut.push(s);
      if (c === '-') continue;
      const ch = chAt(s);
      let ms: number[];
      if (m[1] === '#') {
        const root = lo + ((ch.bass - (lo % 12) + 12) % 12);
        const third = ch.iv.includes(3) ? 3 : ch.iv.includes(4) ? 4 : 7;
        ms = [root + (c === '3' ? third : DEG[c])];
        if (DEG[c] === undefined) throw new Error(`低音の型の文字が違う: ${c}`);
      } else {
        const tones: number[] = [];
        for (let n = lo; tones.length < 9; n++) if (ch.iv.includes((((n - ch.root) % 12) + 12) % 12)) tones.push(n);
        if (c === '*') ms = tones.slice(0, 3);
        else if (c >= '1' && c <= '9') ms = [tones[Number(c) - 1]];
        else throw new Error(`伴奏の型の文字が違う: ${c}`);
      }
      const v = i === 0 ? 1 : i % div === 0 ? 0.88 : 0.74;
      out.push({ s, l: 1, m: ms, h: '', v, g: 0, sl: 0, a: '' });
    }
  });
  // 次の音(または止め)まで鳴らす
  cut.push(nbar * per);
  let k = 0;
  for (const r of out) {
    while (cut[k] <= r.s) k++;
    r.l = Math.min(cut[k] - r.s, per);
  }
  return out;
}

/** 音階の中で n 段ずらす。音階の外の音は、すぐ下の段とみなす */
function shift(m: number, n: number, scale: readonly number[]): number {
  const o = Math.floor(m / 12);
  const pc = m - o * 12;
  let i = scale.length - 1;
  while (i > 0 && scale[i] > pc) i--;
  const j = i + n;
  const k = Math.floor(j / scale.length);
  return (o + k) * 12 + scale[j - k * scale.length];
}

/** はねを付けた拍の位置 */
export function warp(b: number, sw?: readonly [number, number]): number {
  if (!sw) return b;
  const [u, a] = sw;
  const n = Math.floor(b / u + 1e-9);
  const f = b / u - n;
  const mid = 0.5 + a;
  const g = f < 0.5 ? (f / 0.5) * mid : mid + ((f - 0.5) / 0.5) * (1 - mid);
  return (n + g) * u;
}

export function compile(def: TrackDef): Score {
  const per = def.beats * def.div;
  const names = Object.keys(def.parts);
  const scale = def.scale ?? [0, 2, 4, 7, 9];
  const evs: Ev[] = [];
  const secs: Score['secs'] = [];
  const chords: ChordSpan[] = [];
  let step0 = 0;
  let loopB = 0;
  def.form.forEach((it0, fi) => {
    const it: FormItem = typeof it0 === 'string' ? { s: it0 } : it0;
    const sec = def.sec[it.s];
    const where = `${def.id} ${it.s}`;
    if (!sec) throw new Error(`${where}: 区画がない`);
    if (fi === def.loop) loopB = step0 / def.div;
    const key = def.key + (it.key ?? 0);
    // 和音を刻みごとに引けるようにする
    const spans: { s0: number; s1: number; c: Chord }[] = [];
    barsOf(sec.ch, sec.bars).forEach((bar, bi) => {
      const toks = bar.split(/\s+/).filter(Boolean);
      let at = 0;
      for (const t of toks) {
        const [nm, bt] = t.split(':');
        const l = bt ? Number(bt) * def.div : per / toks.length;
        spans.push({ s0: bi * per + at, s1: bi * per + at + l, c: chordOf(nm) });
        at += l;
      }
      if (Math.abs(at - per) > 1e-6) throw new Error(`${where}: ${bi + 1}小節目の和音の長さが ${at}/${per}`);
    });
    const chAt = (s: number): Chord => {
      for (const x of spans) if (s < x.s1) return x.c;
      return spans[spans.length - 1].c;
    };
    for (const x of spans)
      chords.push({
        b0: (step0 + x.s0) / def.div,
        b1: (step0 + x.s1) / def.div,
        root: (x.c.root + key + 120) % 12,
        pcs: x.c.iv.map((i) => (x.c.root + i + key + 120) % 12),
        name: x.c.name,
      });
    for (const [line, src] of Object.entries(sec.p)) {
      const to = it.to?.[line] ?? line;
      const targets = typeof to === 'string' ? [to] : to;
      for (const tn of targets) {
        if (it.mute?.includes(line) || it.mute?.includes(tn)) continue;
        const pi = names.indexOf(tn);
        if (pi < 0) throw new Error(`${where}: パート ${tn} がない`);
        const pd = def.parts[tn];
        const drum = isDrum(pd.i);
        let raws: Raw[];
        try {
          raws = drum
            ? readDrum(barsOf(src, sec.bars), per)
            : /^[@#]/.test(src)
              ? readPattern(src, sec.bars, per, def.div, chAt)
              : readMelody(barsOf(src, sec.bars), per, def.div);
        } catch (e) {
          throw new Error(`${where} ${line}: ${(e as Error).message}`);
        }
        const mul = (it.vol?.[line] ?? 1) * (line !== tn ? (it.vol?.[tn] ?? 1) : 1);
        const up = drum ? 0 : key + (pd.o ?? 0);
        const hm = (m: number): number => (pd.h ? shift(m, pd.h, scale) : m) + up;
        let end = -1;
        for (const r of raws) {
          const b = warp((step0 + r.s) / def.div, def.swing);
          const b1 = warp((step0 + r.s + r.l) / def.div, def.swing);
          const leg = Math.abs(end - r.s) < 1e-6;
          end = r.s + r.l;
          for (const m of r.m)
            evs.push({
              b,
              d: Math.min(b1 - b, pd.s ?? 99),
              p: pi,
              m: drum ? 0 : hm(m),
              h: r.h,
              v: r.v * mul,
              g: r.g ? hm(r.g) : 0,
              s: r.sl ? hm(r.sl) : 0,
              a: r.a,
              leg,
            });
        }
      }
    }
    secs.push({ name: it.s, b0: step0 / def.div, b1: (step0 + sec.bars * per) / def.div, key });
    step0 += sec.bars * per;
  });
  evs.sort((a, b) => a.b - b.b || a.p - b.p);
  return { def, beats: step0 / def.div, loopB, parts: names, evs, secs, chords };
}
