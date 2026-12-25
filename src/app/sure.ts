// 確かになるまで待ってから知らせる出来事。
// ほかの人の動きは少し遅れて届くので、画面は先を見込んで進み、外れたら直す。見込みのうちに「押しつけた!」などと知らせると、
// 起きていない事が鳴ったり、字が一瞬出たりする。間違えると困る物だけ、確かになってから出す(Wi-Fi で約0.06秒おくれる)。
// 数え方: node tools/net-stalls.ts(遅い回線をまねて、「鳴ったのに起きていなかった」回数を屋台ごとに出す)

/** だれの事でも待つ */
export const SURE = new Set([
  'sys_stop', 'sys_final',
  'hanabi_pass', 'hanabi_swell', 'bake_pon', 'bake_miss', 'bon_hit', 'bon_kill', 'bon_giri', 'gyoretsu_gon', 'gyoretsu_open', 'gyoretsu_goal',
  'kingyo_ride', 'kingyo_twin', 'kingyo_eat', 'kingyo_heave', 'daruma_slip', 'daruma_back', 'daruma_close', 'nyokki_out',
]);
/** 自分の事はすぐ、ほかの人の事だけ待つ */
export const SURE_OTHER = new Set([
  'hanabi_candy', 'gyoretsu_trip', 'gyoretsu_fall', 'gyoretsu_coin', 'gyoretsu_touch', 'bake_eat', 'bake_press', 'bon_bocha', 'bon_aa', 'bon_ton',
  'kingyo_rip', 'kingyo_multi', 'kingyo_get', 'kingyo_lift', 'kingyo_dive', 'wasabi_sweat', 'wasabi_burn', 'daruma_hit', 'daruma_punch',
]);
/** a は出来事の席、me は自分の席 */
export const waits = (n: string, a: number | undefined, me: number): boolean => SURE.has(n) || (a !== me && SURE_OTHER.has(n));
