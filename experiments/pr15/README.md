# Shards Observatory の小規模な全探索と Lean による検査

[PR #15](https://github.com/crystal-lang/crystal-molinillo/pull/15) の候補除外を調べるローカル実験。アプリ本体の書き換えや公開は不要です。

## 仮定

直接依存は a と b の両方です。a は 1.0.0 だけ、b に子依存はありません。
b のプレリリース版は、完成したグラフ上で b の要求のどれかがプレリリースを明示するときだけ許可します。直接・推移の全要求を満たす必要があります。数値比較では 2.0.0.beta は 1.0.0 以上です。これは本実験の仕様仮説です。

| パラメータ | 値 |
| --- | --- |
| 直接依存の順 | ab、ba |
| b の公開版 | 安定版だけ、βだけ、両方 |
| ルートから b への要求 | >= 1.0.0、= 1.0.0、= 2.0.0.beta |
| a から b への要求 | なし、または上記の3種 |

2 × 3 × 3 × 4 = 72 入力です。install、開発依存なし、ロックなし、上書きなし。Git 参照・循環・複数の解がある場合の優先順位などは対象外です。

## 結果

| 直接依存が b → a、b は >= 1.0.0、a が b = 2.0.0.beta を要求 | 完成グラフ上の解 | v0.2.2 | v0.2.2 + PR 差分 |
| --- | --- | --- | --- |
| b の公開版が安定版と β | β | 失敗 | β |
| b の公開版が β のみ | β | 失敗 | 失敗 |

ほかの70入力は両版とも参照判定と一致しました。2例とも直接依存の順を a → b にすると成功します。β だけのときは最初の候補束に今すぐ許可される版がなく、最初のループで失敗します。PR の説明でも、既に却下した束の再検討は対象外とされています。

## 検証の境界

Check.lean は観測した結果を定数として取り込み、入力網羅性・重複なし・参照判定の順序不変性・不一致集合を検査します。Crystal のプログラム、計測器、データ変換、仕様自体の正しさは証明の外にあります。結果は failure、stable、beta の3値です。WebAssembly は同梱の旧版だけで照合しました。PR 側は v0.2.2 の観測用コピーに resolution.cr の差分を適用したネイティブ版です。

## 再現手順

リポジトリのルートで実行します。最初のコマンドだけで記録済みの結果を検査できます。

```sh
lean +leanprover/lean4:v4.19.0 experiments/pr15/Check.lean
python3 build.py
python3 experiments/pr15/reproduce.py
npm test
```

[reproduce.py](reproduce.py) は観測用の Molinillo を一時ディレクトリにコピーして差分を適用し、元の版と合わせて実行します。再計測した72組と [Check.lean](Check.lean) の記録を照合します。ブラウザのエンジンは変更しません。`npm test` には同じ入力範囲を同梱の Wasm と独立した列挙器で調べる [テスト](../../test-audit.mjs) が含まれます。

[pr15.diff](pr15.diff) は [crystal-molinillo #15](https://github.com/crystal-lang/crystal-molinillo/pull/15) の [740ef39](https://github.com/crystal-lang/crystal-molinillo/commit/740ef3972cdb6f8b4be68ed6f2f8cc6cadcf2df9) 時点の resolution.cr の差分です。[Molinillo のライセンス](../../web/licenses/molinillo.txt) が適用されます。
