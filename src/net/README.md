# 通信(src/net)

親1台+子3台までの星形。サーバーは持たず、公開の待ち合わせ場所で出会い、WebRTC で直接つなぐ。
送るのは入力だけで、全員が同じ盤面を計算する。ふつうは `party.ts` の `Party` だけを使えばよい。

## 使い方(そのまま動く例)

```ts
import { codeToHash, hashToCode, LocalParty, Party, savedRoom } from './net/party.ts';
import type { Cue, Fx, Sim } from './core/types.ts';
import { makePad } from './core/pad.ts';

// 盤面(素のデータ)と、その計算
interface World { rng: number; last: number[]; x: number[]; human: boolean[]; names: string[] }
const init = (): World => ({ rng: 1, last: [0, 0, 0, 0], x: [0, 0, 0, 0], human: [false, false, false, false], names: ['', '', '', ''] });
const sim: Sim<World> = {
  step(w: World, inputs: readonly number[], fx: Fx, cues: readonly Cue[]): void {
    for (const q of cues) {
      if (q.kind === 'join' || q.kind === 'back') w.human[q.seat] = true;
      if (q.kind === 'leave' || q.kind === 'away') w.human[q.seat] = false; // CPU に替える
      if (q.kind === 'join' || q.kind === 'name') w.names[q.seat] = q.name!;
    }
    for (let i = 0; i < 4; i++) {
      const p = makePad(inputs[i], w.last[i]);
      w.x[i] += w.human[i] ? p.x : 1; // CPU の動きは、ここで作る
      if (p.pressed) fx('push', w.x[i], 0, i);
    }
    w.last = [...inputs];
  },
};

// 読み込み直しなら前の部屋へ、リンク(#r=…)から来たなら子、どちらでもなければ部屋を作る
const code = hashToCode(location.hash);
const old = savedRoom();
const again = old && (!code || code === old.key || code === old.digits) ? old : null;
const party = new Party<World>({
  sim, init, build: '2026-12-25a',
  host: again ? again.host : !code,
  code: again?.key ?? code ?? undefined,
  me: { name: 'さくら', look: { hat: 0, color: 0 } },
  fx: (name, x, y, seat) => console.log('音と粒', name, x, y, seat),
});
party.subscribe((p) => {
  console.log(p.state, p.reason, p.message); // message は、そのまま画面に出せる
  console.log(p.digits, codeToHash(p.key)); // 数字4桁と、QR に入れる #r=…
  console.log(p.peers); // [{ seat, name, look, me, away, rtt, route }]
});
party.start();

requestAnimationFrame(function loop(): void {
  requestAnimationFrame(loop);
  party.tick(0 /* 今の自分の入力(pad.ts の word や touchBits で作る) */);
  if (!party.ready) return;
  // party.prev → party.world を party.alpha で補間して描く
});

// 1台だけ(練習・試験)。同じ形で使える
const solo = new LocalParty<World>({ sim, init, me: { name: 'ひとり' } });
solo.tick(0);
```

## 約束

- **tick は、画面の更新のたびに1回呼ぶだけ**。30回/秒でも120回/秒でも、中で時計を見て、盤面を1秒に60フレーム進める(0〜数フレーム進む)。
- `world` と `prev` は書き換えない。次の `tick` までに読む。`ready` が false の間は読まない。
- 盤面は素のデータ。計算は決定論。盤面を作る人は `record.ts` の `rollbackTest(sim, world, rows)` で、ズレないかを通信なしで確かめられる(問題がなければ空の配列)。
- `inputs` は4席ぶん。人のいない席・留守の席は 0。**ボタンを押した瞬間は、盤面が前のフレームの入力を覚えておき、`makePad(今, 前)` で見つける**。
- 先読みは外れることがある。world の新しい方から `ahead` フレームの間に起きたことは、まだ変わるかもしれない。勝ち負けなど、間違って鳴ると困る音は、`wait: (name, a, b) => name === 'win'` のように渡すと、確かになってから鳴る(待つのは `ahead` フレーム。同じ Wi-Fi で0.1秒ほど、遅い回線で0.2秒ほど)。a は席のことが多いので、`a !== 自分の席` を足せば、自分の動きの音だけはすぐ鳴らせる。どの出来事が外れやすいかは `node tools/net-stalls.ts` で数えられる。
- 一覧の番号(`pickBits`)は、続けて出している間は1回と数える。画面が30回/秒の端末(iPhone の低電力モード)でも、包みが遅れても、間は空かない。同じ番号をもう1回押すときは、間に番号なしの入力をはさむ。
- 親の席はいつも 0。子は 1〜3。席は4つ固定。

### 指図(cues)

全員の盤面に、同じフレームで届く。`{ frame, seat, kind, name?, look?, data? }`

| kind | いつ | 盤面がすること |
|---|---|---|
| join | 人が座った。親自身も、最初のフレームで届く | 席を人にする。name と look を入れる |
| away | 線が切れた、または1.5秒入力が届かない | CPU が代わる |
| back | 留守の人が戻った | 人に戻す |
| leave | 出て行った(または外された) | CPU にする |
| name | 名前か見た目が変わった | 入れ替える |
| order | 親が `party.order(data)` を呼んだ | 好きに使う(次の屋台、設定など)。data は JSON で600文字まで |

盤面に関係ないやりとりは `party.send(m, seat?)` と `party.onMessage = (m, seat) => …`(子 → 親、親 → 全員か1人)。

### 状態(state)と理由(reason)

| state | reason | 意味 |
|---|---|---|
| open | (なし) | 親。部屋が開いている。1人でもすぐ盤面が動く |
| open | signal | 親。遊べるが、待ち合わせの場につながらず、新しい人が入れない |
| waiting / connecting / connected | (なし) | 子。親を探している / つないでいる / 遊べる |
| lost | host | 親の画面が消えている、または親がいない。戻れば続きから |
| lost | net | 自分の回線が切れた。つなぎ直している |
| failed | nohost / ice / signal | 部屋がない / 回線がつながらない / 待ち合わせの場につながらない。**裏で試し続け、つながれば connected になる** |
| failed | build / full / kicked / twin / closed / webrtc | 版が違う / 満員 / 外された / 別の画面で同じ席に入った / 親が閉じた / 使えないブラウザ。もう試さない(closed と kicked は、前の部屋の記憶も消す) |

- 画面に出す知らせは、failed でも**裏で試し続ける3つ(nohost / ice / signal)のときは、state が変わったら閉じる**こと。閉じないと、つながった後の画面をふさぐ。
- 親の `open / signal` も画面に出すこと。QR を見せていても、だれも入れない。

- 親だけの物: `order(data)` `kick(seat)`。だれでも: `setMe({ name, look })` `leave()`。
- 名前は16文字まで(長い分は切る。盤面の側の `director.ts` は、さらに8文字に切る)。見た目(look)は小さな JSON。
- 数字4桁は、よその部屋と重なると自動で変わる(subscribe で知らせる)。QR には、変わらない `key` を使う(いまの画面は `?r=合言葉` の形。`main.ts` が読む)。
- 数字は1万通りしかないので、知らない人が当てて入ることがありうる。`kick` で外せる。

## 中身

| ファイル | 役目 |
|---|---|
| party.ts | 入口。部屋・つなぎ直し・道の乗り換え・状態 |
| host.ts / guest.ts | 親と子の同期。host.ts に LocalBoard(1台だけ)もある |
| board.ts | 盤面の計算係。確定・先読み・計算し直し |
| packet.ts | 速い線の包みの形 |
| fxlog.ts | 計算し直しても、同じ音を1回だけ鳴らす |
| record.ts | 入力の記録・再生・ズレの調査。盤面を文字列にする pack / unpack |
| link.ts | 「線」の形と、作り直しても文字列を必ず届ける SafePipe |
| rtc.ts | WebRTC の線(Wire)と、それを取り替えながら1本に見せる RtcLink |
| relay.ts | 直接つながらないときの細い道(公開の MQTT) |
| signal.ts / mqtt.ts | 待ち合わせ |
| token.ts | タブごとの札と、最後の部屋の記憶 |

### 同期のしくみ

- 盤面 f は入力を f 個適用した状態。入力 i は、盤面 i を i+1 に進める。
- 親は、4席ぶんの入力をそろえて「確定」し、全員に配る。6フレーム(`DEADLINE`)待っても届かない分は、押しっぱなしとみなして確定する。親の画面はその間も先読みで進む。遅れて届いた入力は、押した・離したの境目だけを残して次の確定に入れるので、押したことは消えない。
- 0.25秒なにも届かない席と、いつも間に合わない席は、待たない。
- 子の時計は、親が「何フレーム早く(遅く)届いたか」を返すのを見て、±5% の速さで合わせる。ふだんは自分の入力がすぐ効く。先読みが約11フレームより深くなる回線では、深くなる分の6割を「入力の遅れ」に回す(上限24フレーム)。
- 見込みが外れたら、確定した盤面から計算し直す。計算の速さを測り、1回の tick が約3ミリ秒(`budget`)に収まるよう、何コマかに分ける。
- 60フレームごとに盤面の指紋を比べ、違えば親の盤面で直す。`onDesync` に、違っていた場所の一覧が届く。
- 親が読み込み直すと、子が持っている確定した盤面のうち、いちばん進んだものをもらって続ける。

### 道

`peers[i].route` / `party.route`: direct(直接)、relay(WebRTC の中継)、mqtt(細い道)、local(自分)、?(切れている)。
直接の線が4秒開かなければ細い道で始め、直接の線は裏で試し続けて(5・15・30・60秒おき)、開いたら乗り換える。
細い道の話題の名前は乱数から作るが、中身は暗号化していない(入力・名前・盤面だけが流れる)。

## 試験

```
node --test tests/net-party.test.ts    # 4台の同期(模擬の時計と線。10秒)
node --test tests/net-room.test.ts     # 部屋・つなぎ直し・細い道(40秒)
node --test tests/net-signal.test.ts   # 待ち合わせ(本物のサーバーを手元で動かす。30秒)
node --test tests/net-play.test.ts     # 本物の進行役と屋台を、模擬の遅い回線の4台で遊ばせる(30秒)
node tests/e2e-party.mjs               # 本物の Chromium 4枚(2分。playwright が要る)
node tests/e2e-stalls.mjs <id> <id>    # 本物の画面4枚で、屋台を部屋づくりから結果まで(1組1分。--slow で遅い回線)
node tests/e2e-lines.mjs               # 本物の画面で、満員・閉店・画面が消えた・回線が切れた(2分)
node tools/net-stalls.ts [id]          # 遅い回線で、先読みの外れで鳴ってしまう出来事を数える
node tools/net-cost.mjs                # 遅いスマホのまねで、計算し直しの重さを測る
```

試すときは、URL に `?signal=ws://127.0.0.1:9000&mqtt=ws://127.0.0.1:9001` を付けると、手元のサーバーを使う(公開のサーバーへは出ていかない)。
