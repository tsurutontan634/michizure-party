// 機械の相手(bot)の部品。盤面の計算の中で動くので、決定論。記憶 m は素のデータだけ
/** いま見た値 v を覚えて、n フレーム前に見た値を返す(反応の遅れ)。まだ無ければ、いちばん古い値 */
export function ago<T>(m: any, key: string, v: T, n: number): T {
  const q: T[] = (m['q_' + key] ??= []);
  q.push(v);
  if (q.length > n + 1) q.splice(0, q.length - n - 1);
  return q[0];
}
/** 腕前ごとの値を選ぶ。[下手, ふつう, 上手] */
export const byLv = <T>(lv: number, v: readonly [T, T, T]): T => v[lv < 0 ? 0 : lv > 2 ? 2 : lv];
