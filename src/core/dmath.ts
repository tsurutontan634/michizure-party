// 決定論の数学。ブラウザやCPUが違っても1ビットもズレない計算だけを使う。
// 盤面の計算では Math.sin / cos / atan2 / pow / exp / hypot / random を使わず、必ずここを使う。
// (四則演算・Math.sqrt・floor・round・abs・min・max は、どの環境でも同じ結果になるので使ってよい)

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF_PI = 1.5707963267948966;

/** 度数法に頼らない決定論のsin。誤差は1e-9程度 */
export function dsin(x: number): number {
  x = x - Math.floor(x / TAU) * TAU; // 0..TAU
  let s = 1;
  if (x > PI) {
    x -= PI;
    s = -1;
  }
  if (x > HALF_PI) x = PI - x;
  const z = x * x;
  // 0..PI/2 のテイラー展開(13次まで)
  return (
    s *
    x *
    (1 +
      z *
        (-0.16666666666666666 +
          z *
            (0.008333333333333333 +
              z * (-0.0001984126984126984 + z * (0.0000027557319223985893 + z * (-2.505210838544172e-8 + z * 1.6059043836821613e-10))))))
  );
}
export function dcos(x: number): number {
  return dsin(x + HALF_PI);
}
/** 決定論のatan2。誤差は1e-6程度 */
export function datan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  const big = ax > ay ? ax : ay;
  const small = ax > ay ? ay : ax;
  let t = small / big; // 0..1
  // tan(pi/8) で折り返して精度を上げる
  let base = 0;
  if (t > 0.4142135623730951) {
    t = (t - 1) / (t + 1);
    base = 0.7853981633974483;
  }
  const z = t * t;
  let a = base + t * (1 + z * (-0.3333333333333333 + z * (0.2 + z * (-0.14285714285714285 + z * (0.1111111111111111 + z * (-0.09090909090909091 + z * 0.07692307692307693))))));
  if (ay > ax) a = HALF_PI - a;
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}
export function len(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}
export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
/** v を target へ最大 d だけ近づける */
export function approach(v: number, target: number, d: number): number {
  if (v < target) return v + d > target ? target : v + d;
  return v - d < target ? target : v - d;
}
export function sign(v: number): -1 | 0 | 1 {
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}
/** 角度の差を -PI..PI に直す */
export function angDiff(a: number, b: number): number {
  let d = a - b;
  d = d - Math.floor((d + PI) / TAU) * TAU;
  return d;
}
/** 0..1 → なめらかな 0..1 */
export function smooth(t: number): number {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}
