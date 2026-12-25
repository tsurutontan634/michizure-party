// 端末(タブ)ごとの札と、最後にいた部屋を覚えておく所。読み込み直しても、同じ席に戻るため。
import { randomId } from './link.ts';

export interface Room {
  /** リンクの長い合言葉と、数字4桁 */
  key: string;
  digits: string;
  host: boolean;
  /** 親: ほかの人が入ったことがある(読み込み直したら、その人たちから盤面をもらう) */
  guests: boolean;
  /** 自分の席 */
  seat: number;
  at: number;
}
export interface Memory {
  token: string;
  room?: Room;
}
const NAME = 'michizure-ennichi';
/** これより前の部屋には戻らない(ミリ秒) */
const OLD = 3 * 3600 * 1000;
type Shelf = 'sessionStorage' | 'localStorage';

function read(shelf: Shelf): Memory | null {
  try {
    const m = JSON.parse(globalThis[shelf].getItem(NAME) ?? 'null');
    return typeof m?.token === 'string' ? m : null;
  } catch {
    return null; // 壊れているか、保存が使えない設定
  }
}
export function write(m: Memory): void {
  for (const shelf of ['sessionStorage', 'localStorage'] as const) {
    try {
      globalThis[shelf].setItem(NAME, JSON.stringify(m));
    } catch {
      // 保存が使えない設定。読み込み直すと別人として入り直すだけ
    }
  }
}

/** このタブが最後にいた部屋。読み込み直したとき、部屋を作り直すか入り直すかを画面の側が決めるため */
export function savedRoom(): Room | null {
  const r = read('sessionStorage')?.room;
  return r && Date.now() - r.at < OLD ? r : null;
}

let recalled: Promise<Memory> | undefined;
/**
 * タブの記憶を読む。ブラウザが落ちてタブが新しくなったときのために、端末の記憶も見る。
 * ただし、2つ目のタブやタブの複製は別人なので、ほかのタブが使っている札は避ける。
 */
export function recall(): Promise<Memory> {
  recalled ??= (async () => {
    const locks = globalThis.navigator?.locks as LockManager | undefined;
    const own = read('sessionStorage');
    if (own && (!locks || (await claim(locks, own.token, 700)))) return own;
    const last = locks && read('localStorage');
    if (last && last.token !== own?.token && (await claim(locks, last.token, 0))) return last;
    const m = { token: randomId(16) };
    if (locks) void claim(locks, m.token, 0);
    write(m);
    return m;
  })();
  return recalled;
}
/**
 * この札を使う権利を、ページが閉じるまで持つ。
 * wait が 0 なら、いま空いているかだけを見る。読み込み直しの直後は、前のページが手放すまで少し待つ(ミリ秒)。
 * (「短い時間だけ待つ」で代用すると、機械が混んでいるときに、空いている札を取りそこねる)
 */
function claim(locks: LockManager, token: string, wait: number): Promise<boolean> {
  return new Promise((ok) => {
    locks
      .request(`${NAME}-${token}`, wait ? { signal: AbortSignal.timeout(wait) } : { ifAvailable: true }, (lock) => {
        ok(!!lock);
        return lock ? new Promise(() => {}) : undefined;
      })
      .catch((e) => ok(e?.name !== 'TimeoutError' && e?.name !== 'AbortError')); // 鍵の仕組み自体が使えないなら、気にせず使う
  });
}
