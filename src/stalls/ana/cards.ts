// 花札ふうの6枚の床札(松・梅・月・波・鶴・亀)と、扇子・小判。形・柄・色・字の、どれでも見分けられるように
import { bake, whenLost } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import { PAL, fade } from '../kit.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 札の大きさ */
export const CW = 80;
export const CH = 104;
export const NAME = ['松', '梅', '月', '波', '鶴', '亀'] as const;
/** 字の板の色 */
export const TONE = ['#1f6b3f', '#c22348', '#232a63', '#1f6fb0', '#c95a12', '#5c3796'] as const;
const GROUND = ['#f8e8bf', '#ffd0d3', '#3a4392', '#d8f0f7', '#f9a13a', '#b79ae0'] as const;

function dot(c: C2D, x: number, y: number, r: number, col: string): void {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function path(c: C2D, d: string, fill: string, stroke = '', w = 2): void {
  const p = new Path2D(d);
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke(p);
  }
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
}
const ART: readonly ((c: C2D) => void)[] = [
  // 松: 扇の形の葉が3つ
  (c) => {
    path(c, 'M36,74 C38,60 30,50 40,36 C46,28 42,20 46,12 L52,14 C50,24 54,30 48,40 C42,50 50,60 48,74Z', PAL.woodD);
    path(c, 'M42,52 L20,44 M46,36 L62,30', '', PAL.woodD, 5);
    const clump = (x: number, y: number, r: number): void => {
      c.fillStyle = PAL.paperL;
      c.beginPath();
      c.arc(x, y, r + 2, Math.PI, 0);
      c.closePath();
      c.fill();
      c.fillStyle = '#1f7a45';
      c.beginPath();
      c.arc(x, y - 1, r, Math.PI, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = '#8fd07a';
      c.lineWidth = 1.7;
      c.beginPath();
      for (let i = 1; i < 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        c.moveTo(x + Math.cos(a) * 4, y - 2 + Math.sin(a) * 4);
        c.lineTo(x + Math.cos(a) * (r - 2.5), y - 1 + Math.sin(a) * (r - 2.5));
      }
      c.stroke();
    };
    clump(23, 50, 19);
    clump(59, 46, 17);
    clump(42, 28, 21);
  },
  // 梅: 赤い花が3つ
  (c) => {
    path(c, 'M4,74 C20,62 24,48 40,44 C54,40 60,28 78,22', '', PAL.woodD, 6);
    path(c, 'M34,48 C32,36 28,28 22,18 M52,40 C58,50 62,56 72,60', '', PAL.woodD, 4);
    const bloom = (x: number, y: number, r: number, rot: number): void => {
      for (const [k, col] of [[1.16, PAL.paperL], [1, '#e23a5c']] as const)
        for (let i = 0; i < 5; i++) {
          const a = rot + (i / 5) * TAU;
          dot(c, x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.5 * k, col);
        }
      dot(c, x, y, r * 0.42, '#b41d42');
      c.strokeStyle = PAL.goldL;
      c.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) {
        const a = rot + ((i + 0.5) / 5) * TAU;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
        c.stroke();
        dot(c, x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, 1.7, PAL.goldL);
      }
    };
    bloom(23, 24, 16, 0.3);
    bloom(55, 34, 20, -0.3);
    bloom(27, 56, 14, 0.9);
    dot(c, 70, 60, 5, '#e23a5c');
    dot(c, 66, 17, 4.5, '#e23a5c');
  },
  // 月: 夜空の満月とすすき
  (c) => {
    dot(c, 42, 33, 26, '#fff6cf');
    dot(c, 42, 33, 24, '#ffd84a');
    dot(c, 35, 28, 5, '#f3bf30');
    dot(c, 49, 41, 7, '#f3bf30');
    dot(c, 51, 25, 3, '#f3bf30');
    path(c, 'M0,74 L0,62 C20,48 56,50 80,66 L80,74Z', '#171b45');
    path(c, 'M14,70 C16,56 14,46 8,36 M22,70 C24,58 26,50 34,44 M62,70 C62,58 66,50 74,44', '', '#e9d59a', 2);
    path(c, 'M8,36 C2,40 2,48 6,54 M34,44 C40,46 42,52 41,58 M74,44 C78,48 78,54 76,58', '', '#fff2c4', 3.4);
  },
  // 波: 青い大波としぶき
  (c) => {
    path(c, 'M0,74 L0,40 C10,18 34,8 56,18 C70,25 72,40 62,46 C54,50 46,44 49,37 C38,40 38,56 52,60 C62,62 72,58 80,52 L80,74Z', '#2f86c9', PAL.paperL, 5);
    path(c, 'M0,74 L0,54 C12,30 28,22 42,24 C28,32 26,58 46,68 L50,74Z', '#1c5a9c');
    path(c, 'M6,62 C12,44 20,36 30,32 M14,70 C16,56 20,48 25,42', '', '#9fd8f2', 2.6);
    path(c, 'M52,17 C62,19 70,25 71,34 C70,42 66,47 60,47', '', PAL.paperL, 5);
    dot(c, 70, 18, 4, PAL.paperL);
    dot(c, 61, 9, 3, PAL.paperL);
    dot(c, 74, 30, 3, PAL.paperL);
    path(c, 'M0,74 C12,62 22,64 30,70 C42,60 54,62 62,70 C68,64 74,62 80,64 L80,76 L0,76Z', '#7cc4ea', PAL.paperL, 3);
  },
  // 鶴: 赤い頭、黒い首、白いつばさ
  (c) => {
    dot(c, 58, 22, 16, '#ff6a3a');
    path(c, 'M34,56 L31,74 M42,56 L45,74', '', '#3a2b38', 2.8);
    path(c, 'M12,42 C20,34 36,34 48,40 C56,46 52,58 40,60 C28,62 16,56 6,58 C10,54 8,48 12,42Z', PAL.white, '#8a3c10', 2.4);
    path(c, 'M20,50 C12,48 6,54 2,64 C10,60 14,64 22,60 C28,58 28,53 20,50Z', '#2b2433');
    path(c, 'M44,42 C56,40 58,30 50,24 C46,20 48,14 54,13', '', PAL.white, 10);
    path(c, 'M50,40 C59,36 58,28 51,23 C48,20 49,16 53,14', '', '#2b2433', 5.4);
    dot(c, 55, 13, 6, PAL.white);
    path(c, 'M49,11 C51,4 60,4 61,11Z', '#e0242f');
    path(c, 'M60,12 L76,17 L60,17Z', '#e8c24a', '#7a4a10', 1.2);
    dot(c, 57, 13, 1.5, '#2b2433');
    path(c, 'M18,42 C26,46 36,48 46,46 M20,50 C28,53 36,54 44,52', '', '#d9c7b5', 2);
  },
  // 亀: 六角もようの甲羅
  (c) => {
    path(c, 'M6,60 C-2,64 2,70 -2,74 M12,62 C6,68 10,72 8,76', '', '#f6e3a4', 4);
    path(c, 'M18,56 C8,58 8,68 16,70 C24,70 26,62 26,58Z M54,58 C54,68 60,72 66,70 C72,66 68,58 62,56Z', '#58a04a', '#28431f', 2);
    path(c, 'M60,48 C62,34 76,32 78,42 C80,52 70,58 60,58Z', '#6dbb58', '#28431f', 2);
    dot(c, 72, 42, 2, '#1d2417');
    path(c, 'M66,50 C70,52 74,51 76,48', '', '#28431f', 1.8);
    path(c, 'M10,58 C8,30 24,16 38,16 C54,16 66,32 64,58 C48,64 26,64 10,58Z', '#2f7d4a', '#1b3f28', 3);
    path(c, 'M37,26 L48,32 L48,45 L37,51 L26,45 L26,32Z', '#f0c94c', '#1b3f28', 2.6);
    path(c, 'M37,26 L37,17 M48,32 L57,28 M48,45 L58,51 M37,51 L37,61 M26,45 L15,51 M26,32 L17,28', '', '#1b3f28', 2.6);
    path(c, 'M37,32 L43,35.5 L43,42 L37,45.5 L31,42 L31,35.5Z', '#f8e08a');
  },
];
let sheet: HTMLCanvasElement | null = null;
whenLost(() => (sheet = null));
const PADX = 4;
const CELL = CW + PADX * 2;
const CELLH = CH + PADX * 2;
/** 札を描く。左上が (x,y)、z は大きさ */
export function card(c: C2D, mark: number, x: number, y: number, z = 1): void {
  sheet ??= bake(CELL * 6, CELLH, 3, (g) => {
    for (let i = 0; i < 6; i++) {
      g.save();
      g.translate(i * CELL + PADX, PADX);
      g.fillStyle = PAL.ink;
      g.beginPath();
      g.roundRect(-1.5, -1.5, CW + 3, CH + 3, 9);
      g.fill();
      g.fillStyle = PAL.paperL;
      g.beginPath();
      g.roundRect(0, 0, CW, CH, 8);
      g.fill();
      g.beginPath();
      g.roundRect(4, 4, CW - 8, CH - 8, 5);
      g.clip();
      g.fillStyle = GROUND[i];
      g.fillRect(0, 0, CW, 76);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      ART[i](g);
      g.fillStyle = TONE[i];
      g.fillRect(0, 71, CW, 40);
      g.fillStyle = PAL.paperL;
      g.fillRect(0, 70, CW, 2);
      g.restore();
    }
  });
  const k = sheet.width / (CELL * 6);
  c.drawImage(sheet, mark * CELL * k, 0, CELL * k, CELLH * k, x - PADX * z, y - PADX * z, CELL * z, CELLH * z);
  // 字は焼き込まない(書体があとから届いても、きれいな字に替わるように)
  text(c, NAME[mark], x + (CW / 2) * z, y + 86.5 * z, { size: 28 * z, font: 'head', align: 'center', base: 'middle', color: PAL.paperL });
}
/** ひび。自分だけに見える「ここが落ちる」のしるし */
export function cracks(c: C2D, x: number, y: number, z = 1): void {
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const p = new Path2D('M34,2 L42,18 L32,30 L46,44 L36,58 L44,70 M42,18 L58,24 L70,18 M32,30 L16,34 L6,28 M46,44 L62,50 L74,46 M36,58 L20,60 L8,68');
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 7;
  c.stroke(p);
  c.strokeStyle = PAL.ink;
  c.lineWidth = 3.4;
  c.stroke(p);
  c.restore();
}

/** 開いた扇子。(x,y) が要、r が骨の長さ */
export function fan(c: C2D, x: number, y: number, r: number, rot: number, col: string = PAL.red): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  const a0 = -Math.PI / 2 - 1.12;
  const a1 = -Math.PI / 2 + 1.12;
  const leaf = (r0: number, r1: number, fill: string, d = 0): void => {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(0, 0, r1, a0 - d, a1 + d);
    c.arc(0, 0, r0, a1 + d, a0 - d, true);
    c.closePath();
    c.fill();
  };
  c.strokeStyle = PAL.ink;
  c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = a0 + ((a1 - a0) * i) / 6;
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
  }
  c.stroke();
  leaf(r * 0.38, r + 3, PAL.paperL, 0.05);
  leaf(r * 0.42, r, col);
  dot(c, 0, -r * 0.72, r * 0.2, PAL.goldL);
  c.strokeStyle = fade(PAL.ink, 0.28);
  c.lineWidth = 1.6;
  c.beginPath();
  for (let i = 1; i < 6; i++) {
    const a = a0 + ((a1 - a0) * i) / 6;
    c.moveTo(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44);
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.stroke();
  dot(c, 0, 0, 3.2, PAL.gold);
  c.restore();
}

/** 小判。turn は回り具合(ラジアン) */
export function koban(c: C2D, x: number, y: number, z: number, turn = 0): void {
  c.save();
  c.translate(x, y);
  const w = Math.max(0.16, Math.abs(Math.cos(turn)));
  c.scale(z * w, z);
  const o = (rx: number, ry: number, col: string): void => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, 0, rx, ry, 0, 0, TAU);
    c.fill();
  };
  o(15.5, 21.5, PAL.ink);
  o(13.5, 19.5, PAL.goldL);
  o(11.5, 17.5, PAL.gold);
  c.strokeStyle = PAL.goldD;
  c.lineWidth = 2;
  c.beginPath();
  for (const y0 of [-11, -7.5, 7.5, 11]) {
    c.moveTo(-5.5, y0);
    c.lineTo(5.5, y0);
  }
  c.stroke();
  c.fillStyle = PAL.goldD;
  c.beginPath();
  c.roundRect(-4, -4.5, 8, 9, 2);
  c.fill();
  c.restore();
}
