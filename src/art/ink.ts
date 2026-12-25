// 色と、形の下ごしらえ。絵の部品はすべてここから色を取る(画面全体の色をそろえるため)。
// 読み込んだだけでは何も作らない(Node の試験からも読めるように、canvas は使うときに作る)。

/** 共通の色。末尾 D=影の面 L=光の面 X=いちばん暗い所 */
export const PAL = {
  // 主役(席の順は タビ・ミチ・ヅレ・ナサケ。色は SEAT_COL で引ける)
  tabi: '#ffbe1a',
  tabiD: '#c77f0c',
  tabiL: '#ffe27a',
  tabiX: '#6b3d08',
  nasake: '#ab7ce2',
  nasakeD: '#6d42ac',
  nasakeL: '#d8b8f8',
  nasakeX: '#3b1d66',
  michi: '#f04e2e',
  michiD: '#b92a2f',
  michiL: '#ff8f5e',
  michiX: '#6d1528',
  zure: '#16a79b',
  zureD: '#0b6c7c',
  zureL: '#6be0c2',
  zureX: '#073d51',
  // 紙と墨
  paper: '#fff4dd',
  paperD: '#ead6b0',
  paperL: '#fffcf3',
  paperX: '#bf9f74',
  ink: '#2b1d2e',
  inkL: '#5a4658',
  white: '#ffffff',
  // おむすび
  rice: '#fffaf0',
  riceD: '#e3d9cb',
  riceX: '#c5b5a8',
  nori: '#1f2d2a',
  noriL: '#3b5147',
  noriX: '#111a1a',
  ume: '#d9304f',
  umeD: '#9c1a3c',
  umeL: '#ff7383',
  // 祭り
  gold: '#f6b93b',
  goldD: '#c67a1e',
  goldL: '#ffe69a',
  red: '#d92b3a',
  redD: '#98172f',
  redL: '#ff6b62',
  lantern: '#ffb347',
  glow: '#ffe2a0',
  orange: '#f58a2c',
  pink: '#ff9eb0',
  purple: '#7a4fa3',
  purpleD: '#4a2d73',
  purpleL: '#b48ad6',
  // 夜と空と水
  night: '#1a1838',
  nightL: '#322d63',
  nightX: '#0e0c22',
  indigo: '#2c4a8c',
  indigoD: '#1b2d5e',
  indigoL: '#5f86cf',
  sky: '#8fd0e6',
  water: '#3f9fd0',
  waterD: '#256a9e',
  waterL: '#a4e3f2',
  // 山と木と石
  leaf: '#5aa845',
  leafD: '#2f7040',
  leafL: '#a5d65c',
  pine: '#1f5a4c',
  wood: '#a96d3f',
  woodD: '#6f4029',
  woodL: '#d79c62',
  woodX: '#45261f',
  straw: '#e2b765',
  strawD: '#ad7c36',
  strawL: '#f8dd9c',
  stone: '#8f8a99',
  stoneD: '#5f5a70',
  stoneL: '#c3bfca',
  // 紙を重ねたときに落ちる影
  shadow: 'rgba(28,12,40,0.28)',
} as const;

// ---- 席と主役 ----
/** 席の番号。0=タビ 1=ミチ 2=ヅレ 3=ナサケ(「旅は道連れ、世は情け」の順) */
export type Seat = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const SEAT_NAME: readonly [string, string, string, string] = ['タビ', 'ミチ', 'ヅレ', 'ナサケ'];
/** 1人ぶんの色。base=体 dark=影 light=光 deep=字の縁などに使う、いちばん暗い所 */
export interface SeatCol {
  base: string;
  dark: string;
  light: string;
  deep: string;
}
/** 席の番号から、その人の色を引く。例: SEAT_COL[seat].base */
export const SEAT_COL: readonly [SeatCol, SeatCol, SeatCol, SeatCol] = [
  { base: PAL.tabi, dark: PAL.tabiD, light: PAL.tabiL, deep: PAL.tabiX },
  { base: PAL.michi, dark: PAL.michiD, light: PAL.michiL, deep: PAL.michiX },
  { base: PAL.zure, dark: PAL.zureD, light: PAL.zureL, deep: PAL.zureX },
  { base: PAL.nasake, dark: PAL.nasakeD, light: PAL.nasakeL, deep: PAL.nasakeX },
];

/** 角丸の四角のパスを作る(beginPath から始める。塗りは呼ぶ側) */
export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  addRoundRect(c, x, y, w, h, r);
}
/** いま作っているパスに角丸の四角を足す(beginPath しない) */
export function addRoundRect(c: CanvasRenderingContext2D | Path2D, x: number, y: number, w: number, h: number, r: number): void {
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  c.moveTo(x + q, y);
  c.lineTo(x + w - q, y);
  c.arcTo(x + w, y, x + w, y + q, q);
  c.lineTo(x + w, y + h - q);
  c.arcTo(x + w, y + h, x + w - q, y + h, q);
  c.lineTo(x + q, y + h);
  c.arcTo(x, y + h, x, y + h - q, q);
  c.lineTo(x, y + q);
  c.arcTo(x, y, x + q, y, q);
  c.closePath();
}

// ---- 色の計算 ----
type RGBA = readonly [number, number, number, number];
const parsed = new Map<string, RGBA>();
/** #rgb #rrggbb #rrggbbaa rgb() rgba() を読む。読めない色は墨色にする */
export function rgba(s: string): RGBA {
  let v = parsed.get(s);
  if (v) return v;
  let r = 43;
  let g = 29;
  let b = 46;
  let a = 1;
  if (s.charCodeAt(0) === 35) {
    const h = s.length < 7 ? s.slice(1).replace(/./g, '$&$&') : s.slice(1);
    r = parseInt(h.slice(0, 2), 16);
    g = parseInt(h.slice(2, 4), 16);
    b = parseInt(h.slice(4, 6), 16);
    if (h.length >= 8) a = parseInt(h.slice(6, 8), 16) / 255;
  } else {
    const m = s.match(/[\d.]+/g);
    if (m && m.length >= 3) {
      r = +m[0];
      g = +m[1];
      b = +m[2];
      if (m.length > 3) a = +m[3];
    }
  }
  v = [r, g, b, a];
  if (parsed.size > 2000) parsed.clear(); // 毎フレーム違う色を渡されても太り続けないように
  parsed.set(s, v);
  return v;
}
function css(r: number, g: number, b: number, a: number): string {
  const R = Math.round(r);
  const G = Math.round(g);
  const B = Math.round(b);
  if (a >= 0.999) return '#' + ((1 << 24) | (R << 16) | (G << 8) | B).toString(16).slice(1);
  return `rgba(${R},${G},${B},${Math.round(a * 1000) / 1000})`;
}
const mixed = new Map<string, string>();
/** 色 a と b を混ぜる。t=0 で a、t=1 で b */
export function mix(a: string, b: string, t: number): string {
  const k = Math.round(Math.max(0, Math.min(1, t)) * 64); // 段階を区切って作り置きを効かせる
  if (k === 0) return a;
  if (k === 64) return b;
  const key = a + b + k;
  let v = mixed.get(key);
  if (v) return v;
  const p = rgba(a);
  const q = rgba(b);
  const u = k / 64;
  v = css(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u, p[3] + (q[3] - p[3]) * u);
  if (mixed.size > 2000) mixed.clear();
  mixed.set(key, v);
  return v;
}
const faded = new Map<string, string>();
/** 色の透け具合だけを変える */
export function fade(color: string, alpha: number): string {
  const k = Math.round(Math.max(0, Math.min(1, alpha)) * 100);
  const key = color + '/' + k;
  let v = faded.get(key);
  if (v) return v;
  const p = rgba(color);
  v = css(p[0], p[1], p[2], (p[3] * k) / 100);
  if (faded.size > 2000) faded.clear();
  faded.set(key, v);
  return v;
}

// ---- 焼き置き ----
/**
 * true なら、焼き置きを CPU で描かせる。場面の変わり目に一度にたくさん焼いても、GPU に負担がかからない。
 * ふだんは false(速い)。焼き置きを一度でも失った端末では true にし、次に開いたときも覚えておく(client.ts)
 */
let calm = false;
export function calmBake(on: boolean): void {
  calm = on;
}
/** 焼き置き用の canvas の筆 */
export const brushOf = (cv: HTMLCanvasElement, alpha = true): CanvasRenderingContext2D => cv.getContext('2d', { alpha, willReadFrequently: calm })!;

// ブラウザは、GPU を立て直すときに、それまでの canvas を全部まっさらにすることがある。
// 焼き置きを使い続けると、空・地面・顔だけが抜けて、画面が真っ黒や真っ白のまま戻らない。
// そこで、焼き置きを覚えておく所は、忘れ方を whenLost に登録する。失われたら全部忘れて、次に使うときに焼き直す。
const forgets: (() => void)[] = [];
/** 失われた回数。場面ごとに作る物(地形)は、これが変わったら作り直す */
export let lostNo = 0;
export function whenLost(forget: () => void): void {
  forgets.push(forget);
}
export function forgetBaked(): void {
  lostNo++;
  for (const f of forgets) f();
}
/** 見張りの小さな canvas。[CPU に置いた物, 焼き置きと同じ所に置いた物] */
let guard: [CanvasRenderingContext2D, CanvasRenderingContext2D] | null = null;
/**
 * 焼き置きがまだ残っているか。小さな見張りの中身で確かめる(失われたと知らせてこないブラウザもある)。
 * deep なら、焼き置きと同じ所に置いた物まで見る。GPU からの読み戻しで少し待つので、場面の変わり目だけにする
 */
export function bakedAlive(deep = false): boolean {
  if (!guard) {
    stand();
    return true;
  }
  const [a, b] = guard;
  let n = 0;
  try {
    if (deep) {
      a.clearRect(0, 0, 2, 2);
      a.drawImage(b.canvas, 0, 0);
    }
    n = a.getImageData(0, 0, 1, 1).data[3];
  } catch {
    // 失われている間は読めないことがある
  }
  // すぐに立て直す。空けておくと、続けて2回消えたときに、2回目に気づけない
  if (!n) stand();
  return n > 0;
}
/** 見張りを立てる */
function stand(): void {
  const mk = (cpu: boolean): CanvasRenderingContext2D => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 2;
    const c = cv.getContext('2d', { willReadFrequently: cpu })!;
    c.fillRect(0, 0, 2, 2);
    return c;
  };
  guard = [mk(true), mk(calm)];
}
/** 論理サイズ w×h の canvas を px 倍の細かさで作り、draw で1回だけ描く。貼るときは drawImage(cv, x, y, w, h) */
export function bake(w: number, h: number, px: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w * px));
  cv.height = Math.max(1, Math.ceil(h * px));
  const c = brushOf(cv);
  c.scale(cv.width / w, cv.height / h);
  draw(c);
  return cv;
}

/** 座標などの整数から作る、毎回同じ 0〜1 の数。Math.random の代わり(ちらつかない) */
export function hash(a: number, b = 0): number {
  let t = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---- 和柄 ----
export type PatternKind = 'seigaiha' | 'asanoha' | 'ichimatsu' | 'shima';
const patterns = new Map<string, CanvasPattern>();
whenLost(() => patterns.clear());
/**
 * 和柄のくり返し塗り。地は透明で、柄だけを color で描く。scale=1 のとき1つの柄がおよそ16px。
 * 同じ引数なら作り置きを返すので、毎フレーム呼んでよい。
 */
export function pattern(c: CanvasRenderingContext2D, kind: PatternKind, color: string, scale: number): CanvasPattern {
  // 画面の実際の拡大率に近い細かさで焼く(粗いとぼけ、細かすぎると縞になる)
  const m = c.getTransform();
  const q = Math.max(1, Math.min(8, Math.ceil(Math.sqrt(m.a * m.a + m.b * m.b) - 0.05)));
  const key = kind + color + '/' + scale + '/' + q;
  let p = patterns.get(key);
  if (p) return p;
  // 1マスの論理サイズ。くり返しの継ぎ目が出ないよう、焼く画素数は必ず整数にする
  const w = 16;
  const h = kind === 'asanoha' ? 27.7128 : 16;
  const cw = Math.max(4, Math.round(w * scale * q));
  const ch = Math.max(4, Math.round(h * scale * q));
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const k = brushOf(cv);
  k.scale(cw / w, ch / h);
  k.fillStyle = k.strokeStyle = color;
  if (kind === 'ichimatsu') {
    k.fillRect(0, 0, w / 2, h / 2);
    k.fillRect(w / 2, h / 2, w / 2, h / 2);
  } else if (kind === 'shima') {
    // 縦縞。太い筋と細い筋(子持ち縞)
    k.fillRect(0, 0, w * 0.34, h);
    k.fillRect(w * 0.6, 0, w * 0.12, h);
  } else if (kind === 'seigaiha') {
    // 下の段ほど手前。扇を上から順に重ね、内側をくり抜いて上の段の線を隠す
    k.lineWidth = 1.05;
    for (let row = -1; row <= 5; row++) {
      const y = row * 4 + 4;
      for (let col = -1; col <= 2; col++) {
        const x = col * 16 + (row & 1 ? 8 : 0);
        k.globalCompositeOperation = 'destination-out';
        k.beginPath();
        k.arc(x, y, 8, 0, Math.PI * 2);
        k.fill();
        k.globalCompositeOperation = 'source-over';
        for (const r of [7.4, 5, 2.6]) {
          k.beginPath();
          k.arc(x, y, r, 0, Math.PI * 2);
          k.stroke();
        }
      }
    }
  } else {
    // 麻の葉。正三角形の網目に、中心から3方向の筋を入れる
    k.lineWidth = 0.95;
    k.lineCap = 'round';
    const line = (x0: number, y0: number, x1: number, y1: number): void => {
      k.beginPath();
      k.moveTo(x0, y0);
      k.lineTo(x1, y1);
      k.stroke();
    };
    const H = h / 2;
    for (let j = -1; j <= 2; j++) {
      for (let i = -1; i <= 2; i++) {
        const x = i * w + (j & 1 ? w / 2 : 0);
        const y = j * H;
        const tri = (ax: number, ay: number, bx: number, by: number, dx: number, dy: number): void => {
          const mx = (ax + bx + dx) / 3;
          const my = (ay + by + dy) / 3;
          line(ax, ay, mx, my);
          line(bx, by, mx, my);
          line(dx, dy, mx, my);
        };
        line(x, y, x + w, y);
        line(x, y, x + w / 2, y + H);
        line(x, y, x - w / 2, y + H);
        tri(x, y, x + w / 2, y + H, x - w / 2, y + H);
        tri(x, y, x + w, y, x + w / 2, y + H);
      }
    }
  }
  const made = tiled(c, cv);
  // 画面が描けない間(GPU の立て直し中など)は、柄を作れない。落ちずに、薄い色で塗っておき、次のコマでまた試す
  if (!made) return fade(color, 0.3) as unknown as CanvasPattern;
  p = made;
  p.setTransform(new DOMMatrix([(w * scale) / cw, 0, 0, (h * scale) / ch, 0, 0]));
  if (patterns.size > 200) patterns.clear();
  patterns.set(key, p);
  return p;
}
/** くり返しの塗りを作る。作れなければ null */
export function tiled(c: CanvasRenderingContext2D, cv: HTMLCanvasElement): CanvasPattern | null {
  try {
    return c.createPattern(cv, 'repeat');
  } catch {
    return null;
  }
}

// ---- 切り絵の塗り ----
// 紙を重ねたように見せるための共通の筆。使う前に pen.c と光の向きを決める。
// pen.edge > 0 の間は「台紙」描きになり、形の外側に縁が出るよう、どの形も太い線でなぞるだけになる。
export const pen = {
  c: null as unknown as CanvasRenderingContext2D,
  /** 台紙の線の太さ。0 なら普通に塗る */
  edge: 0,
  edgeCol: '#fffcf3',
  /** 光の来る向き(描く座標で)。画面の左上 */
  lx: -0.55,
  ly: -0.83,
};
/** 描いている途中でつまずいたとき、筆を最初の状態へ戻す */
export function resetPen(): void {
  Object.assign(pen, { edge: 0, edgeCol: '#fffcf3', lx: -0.55, ly: -0.83 });
}
/** いまの道が、台紙の縁の分だけ先に太らせてあるか。太らせて塗る方が、太い線でなぞるより軽い */
let grown = false;

/** 新しい形を始める。このあと道を作って paint で塗る */
export function begin(): void {
  grown = false;
  pen.c.beginPath();
}
/** いまの形を塗る(台紙のときは縁をなぞる) */
export function paint(col: string): void {
  const c = pen.c;
  if (pen.edge > 0 && !grown) {
    c.lineWidth = pen.edge;
    c.strokeStyle = pen.edgeCol;
    c.stroke();
  } else {
    c.fillStyle = pen.edge > 0 ? pen.edgeCol : col;
    c.fill();
  }
  grown = false;
}
export function oval(x: number, y: number, rx: number, ry: number, rot = 0): void {
  const c = pen.c;
  const g = pen.edge / 2;
  grown = true;
  c.beginPath();
  c.ellipse(x, y, rx + g, ry + g, rot, 0, 6.283185307);
}
/** 曲がった管の輪郭を道に足す。太い線でなぞるより、形にして塗る方が軽い */
export function tube(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, r: number): void {
  const c = pen.c;
  let ax = cx - x0;
  let ay = cy - y0;
  let bx = x1 - cx;
  let by = y1 - cy;
  let al = Math.sqrt(ax * ax + ay * ay);
  let bl = Math.sqrt(bx * bx + by * by);
  if (al < 0.01) {
    ax = bx;
    ay = by;
    al = bl;
  }
  if (bl < 0.01) {
    bx = ax;
    by = ay;
    bl = al;
  }
  if (al < 0.01) {
    ax = bx = al = bl = 1;
    ay = by = 0;
  }
  ax /= al;
  ay /= al;
  bx /= bl;
  by /= bl;
  // 曲がり角は、2つの向きの真ん中へずらす
  let mx = ax + bx;
  let my = ay + by;
  const ml = Math.sqrt(mx * mx + my * my) || 1;
  mx /= ml;
  my /= ml;
  const q = r / Math.max(0.4, mx * ax + my * ay);
  const a = Math.atan2(ay, ax);
  const b = Math.atan2(by, bx);
  c.moveTo(x0 + ay * r, y0 - ax * r);
  c.quadraticCurveTo(cx + my * q, cy - mx * q, x1 + by * r, y1 - bx * r);
  c.arc(x1, y1, r, b - 1.5708, b + 1.5708);
  c.quadraticCurveTo(cx - my * q, cy + mx * q, x0 - ay * r, y0 + ax * r);
  c.arc(x0, y0, r, a + 1.5708, a + 4.7124);
  c.closePath();
}
/** 手足。影の色の管の上に、光の側へ寄せた細い管を重ねる */
export function limb(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number, col: string, dark: string): void {
  const c = pen.c;
  c.beginPath();
  tube(x0, y0, cx, cy, x1, y1, (w + pen.edge) / 2);
  c.fillStyle = pen.edge > 0 ? pen.edgeCol : dark;
  c.fill();
  if (pen.edge > 0) return;
  const x = pen.lx * w * 0.16;
  const y = pen.ly * w * 0.16;
  c.beginPath();
  tube(x0 + x, y0 + y, cx + x, cy + y, x1 + x, y1 + y, w * 0.35);
  c.fillStyle = col;
  c.fill();
}

interface Shape {
  p: Path2D;
  inv: Path2D; // 形の外側。影の面を作るのに使う
}
const shapes = new Map<string, Shape>();
/** SVG と同じ書き方の形。1回作ったら使い回す(毎回違う文字列を渡さないこと) */
export function shape(d: string): Shape {
  let v = shapes.get(d);
  if (!v) {
    const p = new Path2D(d);
    const inv = new Path2D();
    inv.rect(-200, -200, 400, 400);
    inv.addPath(p);
    v = { p, inv };
    shapes.set(d, v);
  }
  return v;
}
/** 光の側に明るい面、反対側に影の面がつく塗り。k は影の幅、kl は明るい面の幅 */
export function solid(d: string, base: string, dark: string, light = '', k = 2.2, kl = 1): void {
  const c = pen.c;
  const v = shape(d);
  if (pen.edge > 0) {
    c.lineWidth = pen.edge;
    c.strokeStyle = pen.edgeCol;
    c.stroke(v.p);
    return;
  }
  const x = pen.lx;
  const y = pen.ly;
  c.save();
  c.clip(v.p);
  c.fillStyle = light || base;
  c.fill(v.p);
  if (light) {
    c.translate(-x * kl, -y * kl);
    c.fillStyle = base;
    c.fill(v.p);
    c.translate(x * kl, y * kl);
  }
  c.translate(x * k, y * k);
  c.fillStyle = dark;
  c.fill(v.inv, 'evenodd');
  c.restore();
}
/** 1色だけの形 */
export function flat(d: string, col: string): void {
  const c = pen.c;
  if (pen.edge > 0) {
    c.lineWidth = pen.edge;
    c.strokeStyle = pen.edgeCol;
    c.stroke(shape(d).p);
  } else {
    c.fillStyle = col;
    c.fill(shape(d).p);
  }
}
/** 内側の模様。台紙の縁には出ない */
export function deco(d: string, col: string): void {
  if (pen.edge > 0) return;
  pen.c.fillStyle = col;
  pen.c.fill(shape(d).p);
}
/** solid の、形の内側に収まる版。台紙の縁には関係しないので、そのときは何もしない */
export function inlay(d: string, base: string, dark: string, light = '', k = 2.2, kl = 1): void {
  if (pen.edge <= 0) solid(d, base, dark, light, k, kl);
}
/** 線。台紙にも縁をつけたいとき(串など、形の外へ出る線)は edged=true */
export function line(d: string, col: string, w: number, edged = false): void {
  const c = pen.c;
  if (pen.edge > 0) {
    if (!edged) return;
    c.strokeStyle = pen.edgeCol;
    c.lineWidth = w + pen.edge;
  } else {
    c.strokeStyle = col;
    c.lineWidth = w;
  }
  c.stroke(shape(d).p);
}

// ---- 焼き印 ----
const stamps = new Map<string, HTMLCanvasElement>();
let stampArea = 0;
whenLost(() => {
  stamps.clear();
  stampArea = 0;
});
/**
 * 動かない絵を1回だけ焼き、あとは貼る。左上 (x0,y0)、大きさ w×h の範囲を、いまの変換のまま描く。
 * density は1単位が画面の何画素か。約12%刻みに丸めるので、ゆっくり拡大しても毎フレーム焼き直さない。
 * key には、絵を変える値を全部入れること。
 */
export function stamp(c: CanvasRenderingContext2D, key: string, x0: number, y0: number, w: number, h: number, density: number, draw: (k: CanvasRenderingContext2D) => void): void {
  const q = Math.ceil(Math.log2(Math.max(0.2, density)) * 6 - 0.01);
  const id = key + '@' + q;
  let cv = stamps.get(id);
  if (cv) stamps.delete(id); // 使ったものを後ろへ回し、古いものから捨てる
  else {
    cv = bake(w, h, 2 ** (q / 6), (k) => {
      const old = { ...pen };
      pen.c = k;
      pen.edge = 0;
      k.lineCap = k.lineJoin = 'round';
      k.translate(-x0, -y0);
      draw(k);
      Object.assign(pen, old);
    });
    stampArea += cv.width * cv.height;
    for (const [a, v] of stamps) {
      if (stampArea < 16e6) break;
      stampArea -= v.width * v.height;
      stamps.delete(a);
    }
  }
  stamps.set(id, cv);
  c.drawImage(cv, x0, y0, w, h);
}
