# ミチヅレ縁日

集まった2〜4人が、**1人1台のスマホ**で遊ぶ縁日の対戦。だれか1人が部屋をつくり、ほかの人は**QRを読むだけ**。アプリは要りません。

**遊ぶ → https://tsurutontan634.github.io/michizure-party/**

## 遊び方
1. 1人が「部屋をつくる」を押す。QRと4桁の番号が出る。
2. ほかの人は、カメラでQRを読んで「部屋に入る」(番号を打ってもよい)。
3. 「大会をはじめる」。3・5・7軒の屋台をまわり、点を競う(屋台は全部で13軒)。足りない席には機械が座るので、1人でも始められる。

- 縦に持っても、横に持ってもよい。持ち替えると、ボタンの並びが変わる。
- 途中で抜けても、機械が代わりに遊ぶ。ページを開き直せば、続きから戻れる。
- 音は、ふつう部屋をつくった人のスマホからだけ大きく鳴る(4台が同時に鳴ると濁るため)。設定で変えられる。
- つながらないときは、全員を同じ Wi-Fi か、1人のテザリングにつなぐ。店や学校の Wi-Fi は、端末どうしの通信を止めていることがある。

2人で通話しながら遊ぶ、PC用の [ミチヅレ](https://github.com/tsurutontan634/michizure) から分かれた、別のゲームです。

## 開発
```bash
npm install
npm run dev      # http://localhost:8123 で動かす
npm run check    # 型
npm test         # 試験
npm run stall    # 屋台を機械に遊ばせて、公平さと壊れにくさを見る
npm run build    # 公開する index.html を書き出す
```
公開は GitHub Pages(main の直下の index.html)。外の素材は、書体(Google Fonts)だけ。絵も音も、全部プログラムで描いて鳴らしている。
作りの説明は [CLAUDE.md](CLAUDE.md)、屋台の作り方は [docs/STALL.md](docs/STALL.md)、通信は [src/net/README.md](src/net/README.md)。
