# jp-postcode-points

日本の郵便番号を、手元の地点データに照合するTypeScriptライブラリです。複数候補を保持し、町域代表点と庁舎の座標を区別します。全国の住所データは含みません。

[English](README.en.md) ・ [体験デモ](https://takumi-dev.github.io/jp-postcode-points/) ・ [サンプル](example/main.ts) ・ [MIT](LICENSE)

```sh
npm install github:takumi-dev/jp-postcode-points#v0.1.0
```

```ts
import { createPostalIndex } from 'jp-postcode-points'
const lookup = createPostalIndex([
  { postcode: '6180000', name: '京都府大山崎町', jis: '26303',
    lat: 34.90277778, lng: 135.6886111, precision: 'municipality' },
  { postcode: '6180000', name: '大阪府島本町', jis: '27301',
    lat: 34.88388889, lng: 135.6627778, precision: 'municipality' },
])
lookup('〒６１８－００００') // multiple
lookup('6180000', { prefecture: '26' }) // unique
```

`invalid` は書式不正、`missing` はデータ内に該当なし、`unique` は候補が1件、`multiple` は複数。先頭ゼロを守るため文字列で入力してください。自治体コード `jis` は5桁です。位置の粒度は `town`（町域）、`municipality`（自治体）、`postcode`（郵便番号の代表点）です。正式な配達先や建物位置の確定には使用できません。

## 一括データを使う場合

[JPAC](https://github.com/Retro-Maid/jpac) の `jp_address_crosswalk.csv.gz` を別途用意し、リポジトリのルートで次を実行します。ファイルは同梱も自動送信もしません。出力先は新しいディレクトリを指定してください。

```sh
npm ci
node tool/import.mjs jp_address_crosswalk.csv.gz ./shards
```

`mlit_relation_type` が exact または equivalent で、郵便番号と座標を持つ行だけを使用し、上3桁ごとに分割します。1行1レコードの圧縮CSV向けです。除外された行や事業所の個別番号などは検索できないことがあります。変換テストには合成CSVを使用しています。データを配信する前に[利用条件](NOTICE.md)を確認してください。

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
