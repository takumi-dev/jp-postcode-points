# jp-postcode-points

入力された郵便番号を手元の地点データと照合します。1つの番号が複数の自治体にまたがる場合は、候補を残して利用者に選んでもらえます。全国の住所データは含みません。

[English](README.en.md) ・ [体験デモ](https://takumi-dev.github.io/jp-postcode-points/) ・ [サンプル](example/main.ts) ・ [MIT](LICENSE)

## 使用例　配送先の入力で同じ郵便番号の自治体を選ぶ

サンプルデータでは、618-0000に京都府と大阪府の2地点が登録されています。都道府県コードに26を入力すると京都府の地点だけが表示されます。手元の [docs/index.html](docs/index.html) をブラウザで開くと試せます。

候補が複数あれば、住所の確認後に代表点を選びます。「スマホ幅の要約を見る」で、表示中の結果を最大3件まで確認できます。全項目を見るには通常表示に戻してください。

<img src="docs/views/compact.svg" width="360" alt="郵便番号の候補 · jp-postcode-points">

## 使い方

```sh
npm install github:takumi-dev/jp-postcode-points#v0.1.0
```

手元のソースから使う場合は、リポジトリ直下で `npm ci`、`npm pack` の順に実行します。アプリのフォルダで `npm install /path/to/jp-postcode-points-0.1.0.tgz` を実行してください。

配送先フォームで自治体の候補を絞ります。都道府県が未選択なら両方の候補を表示し、京都府が選ばれていれば大山崎町だけを表示できます。

```ts
import { createPostalIndex } from 'jp-postcode-points'
const lookup = createPostalIndex([
  { postcode: '6180000', name: '京都府大山崎町', jis: '26303',
    lat: 34.90277778, lng: 135.6886111, precision: 'municipality' },
  { postcode: '6180000', name: '大阪府島本町', jis: '27301',
    lat: 34.88388889, lng: 135.6627778, precision: 'municipality' },
])

function towns(postcode: string, prefecture?: string) {
  const result = lookup(postcode, { prefecture })
  if (result.status === 'multiple') return result.points.map(p => p.name)
  if (result.status === 'unique') return [result.point.name]
  return []
}
console.log(towns('〒６１８－００００').length, towns('618-0000', '26')[0]) // => 2 京都府大山崎町
```

`invalid` は書式不正、`missing` はデータ内に該当なし、`unique` は候補が1件、`multiple` は複数。先頭ゼロを守るため文字列で入力してください。自治体コード `jis` は5桁です。位置の粒度は `town`（町域）、`municipality`（自治体）、`postcode`（郵便番号の代表点）です。正式な配達先や建物位置の確定には使用できません。

## CSVの1行を検索用のデータに変換する

`normalizePostcode` で全角数字やハイフンを含む入力を7桁にそろえます。変換できなければ `undefined` です。`fromJpac` にはCSVを解析した後の1行を渡します。郵便番号・緯度・経度・自治体コードが欠けている行や、対応関係が `exact`、`equivalent` 以外の行は `undefined` になります。値の形式や座標の範囲が不正な場合は例外になります。

検索結果が `unique` なら `point`、`multiple` なら `points` を使います。候補を絞るには `prefecture` に都道府県コード2桁、または `jis` に自治体コード5桁を文字列で指定します。次は架空のデータです。

次の例をアプリのフォルダに `example.mts` として保存し、Node.js 22.18以降で `node example.mts` を実行すると、末尾のコメントと同じ結果になります。

```ts
import { normalizePostcode, fromJpac, createPostalIndex } from 'jp-postcode-points'

const row = fromJpac({
  postal_code: '0600001', mlit_latitude: '43.06', mlit_longitude: '141.35',
  jis_city_code: '01101', mlit_relation_type: 'exact', town_name: 'サンプル町',
})
const lookup = createPostalIndex(row ? [row] : [])
const result = lookup('060-0001', { jis: '01101' })
console.log(normalizePostcode('〒０６０－０００１'), result.status) // => 0600001 unique
```

## 一括データを使う場合

[JPAC](https://github.com/Retro-Maid/jpac) の `jp_address_crosswalk.csv.gz` を別途用意し、リポジトリのルートで次を実行します。ファイルは同梱も自動送信もしません。出力先は新しいディレクトリを指定してください。

```sh
npm ci
node tool/import.mjs jp_address_crosswalk.csv.gz ./shards
```

`mlit_relation_type` が exact または equivalent で、郵便番号と座標を持つ行だけを使用し、上3桁ごとに分割します。1行1レコードの圧縮CSV向けです。除外された行や事業所の個別番号などは検索できないことがあります。既定では配布元の要確認行も候補になります。郵便番号と位置の両方が自動判定済みで一意に対応する行に限定する場合は、末尾に `--auto-only` を指定してください。判定用の4列が欠けたCSVはエラーになります。1行ずつ処理する場合は `fromJpac(row, { autoOnly: true })` を使えます。この場合、判定情報の不足した行は除外されます。絞り込み後も1つの郵便番号に複数の町域が対応し得ます。

データを配信する前に[利用条件](NOTICE.md)を確認してください。

```ts
import { createPostalLookup } from 'jp-postcode-points'
const lookup = createPostalLookup(async prefix => {
  const response = await fetch('/shards/' + prefix + '.json')
  if (response.status === 404) return []
  if (!response.ok) throw new Error('読み込み失敗')
  return response.json()
})
const result = await lookup('160-0023')
```

同じ上3桁への同時要求はまとめます。失敗時は再試行でき、データ更新時には検索関数を作り直します。配信サーバーには上3桁が伝わります。通信を避ける場合はローカルデータを渡してください。

開発時は Node.js 22.18 以降で `npm test`、`npm run check:examples`、`node example/main.ts` を実行してください。
