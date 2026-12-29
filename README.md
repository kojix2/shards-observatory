# Shards Observatory

[シミュレーターを開く](https://kojix2.github.io/shards-observatory/)

[Crystal Observatory](https://github.com/kojix2/crystal-observatory) の入力編集・記録再生・状態観察を、Crystal の依存解決に応用しました。実際の Shards と Molinillo を WebAssembly で実行し、候補集合、スタック、依存グラフの変化を一手ずつ追えます。編集した YAML はブラウザ内で処理します。

## 起動

公開サイトは標準の WebAssembly 例外処理に対応するブラウザで利用できます。手元で動かす場合は、同梱の `web/` を静的 HTTP サーバーで配信します。Python 3 と make があれば次のコマンドで起動できます。

```sh
make serve
```

[http://127.0.0.1:8731/](http://127.0.0.1:8731/) を開きます。ポートは `make serve PORT=9000` で変更できます。

GitHub Pages は main への push 時に同梱の Wasm をテストし、`web/` を配信します。

## 観察方法

- 最初の例は5周目の衝突で止まります。「スタック」の ↶ が復元先です。一手進めて「巻き戻し」でグラフの取り消し順を確認します。さらに進めると canvas 1.0.0 では font が必要なくなります。
- 「連続する候補の束」で3周目と7周目を比較します。同じ要求、同じ候補で、仮採用中の集合が異なります。
- 「install と update」で update を選ぶとロックを外して全体を再計算します。「解決結果」で前回の版と比較し、先頭のイベントと「Shards 呼び出し」でロック適用前後を確認できます。
- 矢印キーで1イベントずつ、Shift と矢印キーで試行の先頭に移動します。イベント番号と LOOP はそれぞれ観測時点と Molinillo の主ループの周回数です。グラフの頂点を選択するとその頂点の依存条件を確認できます。

## 入力と計測範囲

実験用 YAML は1ファイルで複数パッケージのリリースを表します。記法は [7つの例](web/examples.json) を参照してください。

```yaml
dependencies:
  app: "*"
lock:
  app: 1.0.0
catalog:
  app:
    1.0.0: {lib: "~> 1.0"}
    2.0.0: {lib: ">= 2"}
  lib:
    1.2.0: {}
    2.0.0: {}
```

`dependencies`、`development_dependencies`、`overrides`、`lock` は省略可能です。版要求は数値から始まる版、比較演算子、~>、*、カンマ区切りの積を扱います。lock には catalog にある版を指定します。全体の update、install のロック選択を再現し、メモリ上の Resolver から Shards::Spec を構築します。Git 等の取得、CLI の全オプション、インストール、スクリプト実行は対象外です。出力は仮想取得元 catalog を使ったプレビューです。

Web Worker がコンパイル済みモジュールを保持し、実験ごとに新しい Wasm インスタンスを作ります。入力上限は32 KiB（JSON 化後）、24パッケージ、各20版、記録400イベント、6秒です。編集内容と実行記録はページ内だけで保持します。

[build.py](build.py) が埋め込むフックと [engine.cr](engine.cr) が実際の探索状態を記録します。試行は候補を pop した直後、仮採用は辺の追加後かつ次の並べ替え前、衝突は復元先の決定直後、復元は候補を絞り直した直後です。スタックの D は DependencyState、P は PossibilityState です。Shards への4種類の問い合わせは次のイベントにまとめ、取り消し一覧には衝突復元中の操作を表示します。探索中の一時的な適合判定に使う swap の取り消しとタグは一覧から省略しています。

## 開発と再ビルド

- `npm test` は同梱の Wasm を検証します。Node 24 または 26 を使います。
- `make test` はネイティブ版をビルドし、28通りの実験でイベントを含む出力全体を Wasm 版と比較します。
- `make wasm` は WebAssembly を再生成してテストします。エンジンや観測用コードを変更した場合は再生成後に `make test` を実行し、更新した `web/engine.wasm` もコミットします。

ビルドには Git、Python 3.12 以降、make、Crystal、Node、curl、patch、LLVM 22（clang、llvm-config、llvm-ar、llc）、wasm-ld 22 を使います。macOS ARM64、Crystal 1.22.3、Node 26 で確認しました。Homebrew での例です。

```sh
PATH="/opt/homebrew/opt/llvm@22/bin:$PATH" WASM_LD=/opt/homebrew/opt/lld@22/bin/wasm-ld make wasm
make test
```

[Shards 7db0af7](https://github.com/crystal-lang/shards/tree/7db0af7a0b098f3da62c3b180ebf03a9be293d12)、[Molinillo v0.2.2](https://github.com/crystal-lang/crystal-molinillo/tree/v0.2.2)、[Crystal Observatory 2d4fe29](https://github.com/kojix2/crystal-observatory/tree/2d4fe29950dfde8e599ec6fd247dc0045d4d22fb) の固定コミットを使用します。既定の参照先は順に ../../shards、../crystal-molinillo、../../crystal-observatory です。存在しなければ .build/repos にクローンします。SHARDS_DIR、MOLINILLO_DIR、OBSERVATORY_DIR で参照先を変更できます。

[toolchain.py](toolchain.py) は Crystal 1.22.0 に Crystal Observatory の browser-crystal パッチを適用し、例外処理に対応したコンパイラをビルドします。YAML は libyaml 0.2.5 を WASI 向けにビルドしてリンクします。[使用ライブラリとライセンス](web/licenses/index.html)
