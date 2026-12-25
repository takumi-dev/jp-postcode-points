# jp-postcode-points

## 変更を提案するには

先頭のゼロ、同じ郵便番号に複数候補がある例、該当なしの例を、架空の入力で確認してください。住所録・購入者情報・配布条件が不明な全国データは添付しないでください。

修正前に現象を再現するテストを追加し、変更後に次のコマンドを実行します。プルリクエストには再現手順と期待結果、実行結果を書き、生成されたデモの差分も確認してください。

## Contributing

Use synthetic postal codes. Cover leading zeros, multiple candidates and missing values. Keep address books and third-party datasets out of fixtures. Add a regression test, run the checks below and include the expected and actual results in the pull request. Review any changes to the generated demo before committing.

### Node.js 22.18+

```sh
npm ci
npm test
npm run check:examples
node example/main.ts
```
