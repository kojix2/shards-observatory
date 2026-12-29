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
- 矢印キーで1ステップずつ、Shift と矢印キーで試行の先頭に移動します。イベント番号と LOOP はそれぞれ観測時点と Molinillo の主ループの周回数です。グラフの頂点を選択するとその頂点の依存条件を確認できます。

### 実行トレースからコードまでたどる

「実行トレース」で行を選ぶと、同じイベントを3つの図で観察できます。再生位置の分母は選んだ図のステップ数です。

| 図 | 1ステップで見るもの | 選べる要素 |
| --- | --- | --- |
| 依存グラフ | 記録時点の候補と依存関係 | 頂点を押すと要求と版を表示 |
| Shards 連携 | Molinillo からの問い合わせと応答。問い合わせのない区間も1ステップで表示 | Shards を押すと問い合わせ履歴を表示 |
| Molinillo 内部 | 操作の実行元と対象。破線は今回の実行で観測した関係 | クラスを押すと関係するステップの一覧を表示 |

「処理」タブや履歴で行を選ぶと該当箇所に移動します。内部図の数字は各クラスが登場するステップ数です。1回の処理から呼び出しとデータの変更を別々に示す場合があります。図の下のメソッド名や `</>` ボタンで、計測用コードを挿入する前の Crystal の定義と行番号を確認できます。

トレースの絞り込みは一覧だけに適用されます。「JSON」タブでは現在のイベントを確認できます。トレースの保存ボタンでは直近の実行に使った YAML、設定、全イベントと結果をまとめて保存します。共有の前に入力の内容を確認してください。

### 実行画面に UML を並べる

上部の「UML を並べる」で実験設定の場所に UML が現れます。再生中に切り替えても、同じイベントを追い続けます。PC では上部でシナリオを変更し、× で YAML 編集に戻れます。スマホでは「UML」を押すと再生バーの下に図が現れます。

- [アクティビティ図](https://kojix2.github.io/shards-observatory/?uml=activity)で「巻き戻す」を押すと、次の復元に進みます。最後まで進んだら最初の該当箇所に戻ります。
- [PR #15 のシーケンス図](https://kojix2.github.io/shards-observatory/?uml=sequence#pr15)で行を選ぶと「Shards 連携」が開き、問い合わせごとに進めます。「LOOP 3 の false を見る」で除外した時点と衝突時点を比較してください。図鑑のシーケンス図は成功経路の模式図です。
- [クラス図・内部](https://kojix2.github.io/shards-observatory/?uml=internals)のクラスを押すと、次に関わる操作に移ります。[オブジェクト図](https://kojix2.github.io/shards-observatory/?uml=objects)で頂点を押すと、依存グラフでその候補と条件を確認できます。
- [コンポーネント図](https://kojix2.github.io/shards-observatory/?uml=components)はその時点の処理や問い合わせの応答を示します。

再生の単位は主画面で選んだ図に従います。イベント単位の再生では、その区間の代表的な内部操作や問い合わせを表示します。記録上の区間より細かい時刻の対応は推定していません。

### UML 図鑑

UML 欄の「図鑑」から 8 種類・9 枚の図を開けます。図の要素を選ぶと、役割と対応するソースへのリンクが表示されます。小さな画面では図をスクロールするか「全体」で縮小してください。

| 見たいもの | 図 |
| --- | --- |
| Shards と Molinillo の 2 つの Resolver、両者をつなぐ MolinilloSolver | [クラス図](https://kojix2.github.io/shards-observatory/#uml/classes) |
| 候補束を管理するスタック、依存グラフ、変更履歴 | [内部クラス図](https://kojix2.github.io/shards-observatory/#uml/internals) |
| 各頂点の payload と親からの要求 | [オブジェクト図](https://kojix2.github.io/shards-observatory/#uml/objects) |
| 解決時に Molinillo から Shards に問い合わせる順序 | [シーケンス図](https://kojix2.github.io/shards-observatory/#uml/sequence) |
| 候補の試行、衝突、巻き戻し | [アクティビティ図](https://kojix2.github.io/shards-observatory/#uml/activity) |
| 未採用から仮採用、確定までの頂点の変化 | [状態マシン図](https://kojix2.github.io/shards-observatory/#uml/states) |
| Observatory の使い方、Worker の役割、配信と実行の場所 | [ユースケース図](https://kojix2.github.io/shards-observatory/#uml/usecases)・[コンポーネント図](https://kojix2.github.io/shards-observatory/#uml/components)・[配置図](https://kojix2.github.io/shards-observatory/#uml/deployment) |

緑の丸が付く 4 枚は直近の実行記録と連動します。再生速度は 0.5〜4 倍で、左右キーで 1 ステップずつ進めたり戻したりできます。「記録へ移動」で本画面の位置も変わります。閉じるだけなら元の位置を保ちます。リンクは図の種類だけを指定し、編集中の YAML や再生位置は含みません。

### Molinillo の内部を追う

[内部クラス図](https://kojix2.github.io/shards-observatory/#uml/internals) では 12 クラスの連携を再生します。クラスを選ぶと一時停止し、「次の登場へ」でそのクラスが関わる操作を順に追えます。

- **主な連携** では Resolution が DependencyState から候補束を取り出し、PossibilityState で試し、DependencyGraph に反映する流れを追います。
- **全操作をたどる** では記録したタグの作成、Log と Action による変更の適用・取り消しも表示します。
- **衝突と巻き戻し** では衝突と復元の記録に絞ります。最初の例は LOOP 5 で palette の条件が衝突します。候補を一時的に入れ替える `tag(:swap)` と、復元先を決めてスタックを 10 段から 1 段に縮める `states.delete_at` の違いを確認できます。衝突のない例では選択できません。
- **静止クラス図** では継承関係と主なメンバーを確認できます。

Wasm の観測点で操作順を記録し、呼び出しや変更対象との関係を矢印で示します。表示する頂点数とスタックは各イベントの記録時点の値です。D は DependencyState、P は PossibilityState です。1 回の操作を複数の矢印に分けることがあります。内部操作の記録は 1 イベントにつき 256 件までで、超えた件数は図中に表示します。

### コンポーネントの動きを追う

[コンポーネント図](https://kojix2.github.io/shards-observatory/#uml/components) を開くと、青い送信元から緑の受信先へデータが移動します。赤は不適合や衝突などを示します。要素を選ぶと一時停止して役割とソースを確認できます。端末で動きを減らす設定を有効にしている場合は手動で再生します。

- **依存解決** では画面、解決用 Worker、WASI、Shards、Molinillo の順に入力を渡します。イベントごとに問い合わせをまとめ、仮採用、衝突、復元と、その時点の頂点数やスタックの大きさを表示します。
- **問い合わせを詳しく** では、記録に残った個々のメソッドと引数、戻り値を順に表示します。「記録へ移動」で問い合わせ直後の観測点に移ります。
- **全探索で検証** では、同じ入力の検証結果があれば再利用し、なければ検証用 Worker を起動します。独立した列挙、元の記録との照合、順序を変えた再実行を表示し、反例縮小の反復はまとめて示します。「検証結果へ」で詳細を開けます。

探索イベントと問い合わせは Wasm の記録を使います。コンポーネント間の受け渡しは実装の呼び出し順と記録・検証結果をもとに再構成した模式図です。再生時間は実際の所要時間とは異なります。

### PR #15 を再現する

[順序比較を開く](https://kojix2.github.io/shards-observatory/#pr15)と、[crystal-molinillo #15](https://github.com/crystal-lang/crystal-molinillo/pull/15) の例を Molinillo 0.2.2 で2回実行します。直接依存の記述順だけを入れ替え、同じカタログと設定を使います。ブラウザでは PR 適用前の版を使います。

| 記述順 | LOOP 3 | LOOP 4 | LOOP 5 |
| --- | --- | --- | --- |
| `c → a` | b の仮採用で β を除外 | d が β を要求 | 共通部分が空になり衝突 |
| `a → c` | d が β を要求 | b の仮採用で β を保持 | β に絞り込み、解決成功 |

失敗側で「Shards 連携」を開き、「LOOP 3 の false を見る」と「LOOP 5 の true を見る」で同じ `b (>= 1.0.0) ← 2.0.0.beta` の判定を往復できます。`requirement_satisfied_by?` を押すと判定の実装を読めます。

比較表のセルを選ぶと、その時点のグラフと実行記録に移動します。失敗側の衝突で「候補と条件」を開くと、同じ要求と版への適合判定が `false` から `true` に変わったことを確認できます。「LOOP 3 で除外」で当時の記録に戻り、「Shards 呼び出し」で `requirement_satisfied_by?` を確認してください。

この判定の変化は、同じ探索経路で、仮採用時に除外した版が衝突調査時の同じ問い合わせに通った場合に表示します。これだけで解の存在は確定しません。この例では、逆順の実行が実際に `b 2.0.0.beta` を選ぶことも確認できます。YAML を変更して実行すると通常の単独実験に戻り、「元に戻す」で比較を再開できます。

## 全探索で検証

画面上部の「全探索で検証」で、編集中の YAML と現在のコマンド・開発依存の設定を検査します。別の Web Worker で動作し、ダイアログを閉じると中止できます。入力を外部には送信しません。

1. **正解集合**　[独立した JavaScript の列挙器](web/reference.js) が直接要求から到達するパッケージについて、版の組み合わせを列挙します。選んだ版の子依存を追加し、すべての有効な要求を満たして循環がない割り当てを解とします。上書きと install 時に対象となるロックも加味します。プレリリースは、完成時に同じパッケージの要求が少なくとも1つプレリリースを明示する場合に許可します。これは検証用の仕様仮説です。「全探索で見つけた解を表示」で一覧を開けます。
2. **順序の検査**　通常依存と有効な開発依存をそれぞれのグループ内で並べ替え、元の順序と逆順を優先して実際の Wasm を実行します。全解のどれかを返せば有効です。解があるのに失敗した場合と、不正な解を返した場合を区別します。推移依存の記述順は探索対象外です。
3. **候補除外の検査**　試行直前の仮採用と試行中の候補束に合う完成解を数え、仮採用・絞り込み・衝突によって失う解を表示します。ループ番号で当時の記録へ移動できます。数は試行中の枝に限定されます。別の枝への巻き戻しで正しく解決できる場合もあります。
4. **反例の自動縮小**　[縮小器](web/audit.js) は要求・ロック・上書き・リリース・辺の削除、到達不能なパッケージの除去、1版で子が1つの直接依存をその子に置き換える短縮を試します。同じ種類の不一致を残し、成否が順序で変わる場合は反対の結果の順序も確認します。要素数はパッケージ・版・辺・直接要求・ロック・上書きの件数の合計です。最小性の対象は、発見した順序からこれらの操作で要素数を減らして到達できる入力です。任意の版番号や条件への書き換えは行いません。再生前の YAML と設定は「検証前の入力へ」で復元できます。

PR #15 の例では LOOP 3 の除外が見つかります。縮小結果では、仮採用時の部分的な除外を残した例と、安定版も削除して最初の束ごと却下される例を比較できます。

上限は1回の列挙で10万状態・1万解、順序120通り、縮小の探索ループ5,000回・Wasm 再実行160回、全体30秒です。列挙の打ち切りは「判定不能」とし、部分的な順序検査や縮小は未検査範囲があると明示します。ここで検査するのは入力された個々のカタログです。[Lean 4 による72通りの検査と PR 差分の再計測](experiments/pr15/) はローカルで実行できます。

## 入力と計測範囲

実験用 YAML は1ファイルで複数パッケージのリリースを表します。記法は [8つの例](web/examples.json) を参照してください。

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

- `npm test` は同梱の Wasm と全探索・順序検査・縮小・候補除外を検証します。プレリリースに関する2パッケージの有限モデル72通りも含みます。Node 24 または 26 を使います。
- `make test` はネイティブ版をビルドし、36通りの実験でイベントを含む出力全体を Wasm 版と比較します。
- 参照する版や表示対象のメソッドを変えたら、ソース取得後に `python3 bundle_sources.py` で `web/methods.json` を再生成します。
- `make wasm` は WebAssembly を再生成してテストします。エンジンや観測用コードを変更した場合は再生成後に `make test` を実行し、更新した `web/engine.wasm` もコミットします。

ビルドには Git、Python 3.12 以降、make、Crystal、Node、curl、patch、LLVM 22（clang、llvm-config、llvm-ar、llc）、wasm-ld 22 を使います。macOS ARM64、Crystal 1.22.3、Node 26 で確認しました。Homebrew での例です。

```sh
PATH="/opt/homebrew/opt/llvm@22/bin:$PATH" WASM_LD=/opt/homebrew/opt/lld@22/bin/wasm-ld make wasm
make test
```

[Shards 7db0af7](https://github.com/crystal-lang/shards/tree/7db0af7a0b098f3da62c3b180ebf03a9be293d12)、[Molinillo v0.2.2](https://github.com/crystal-lang/crystal-molinillo/tree/v0.2.2)、[Crystal Observatory 2d4fe29](https://github.com/kojix2/crystal-observatory/tree/2d4fe29950dfde8e599ec6fd247dc0045d4d22fb) の固定コミットを使用します。既定の参照先は順に ../../shards、../crystal-molinillo、../../crystal-observatory です。存在しなければ .build/repos にクローンします。SHARDS_DIR、MOLINILLO_DIR、OBSERVATORY_DIR で参照先を変更できます。

[toolchain.py](toolchain.py) は Crystal 1.22.0 に Crystal Observatory の browser-crystal パッチを適用し、例外処理に対応したコンパイラをビルドします。YAML は libyaml 0.2.5 を WASI 向けにビルドしてリンクします。[使用ライブラリとライセンス](web/licenses/index.html)
