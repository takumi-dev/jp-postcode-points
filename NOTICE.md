# データの出典 / Data sources

コードは MIT。例に使う4自治体の庁舎等の座標は [localgovjp](https://github.com/code4fukui/localgovjp)（CC0 1.0、Git blob ca805dfb60fa9481cb76013cbbad89a5d3211e43）から抽出しました。郵便番号の例は[日本郵便](https://www.post.japanpost.jp/cgi-zip/zipcode.php?zip=6180000)の公開情報を参照しました。町域の重心ではありません。

[JPAC](https://github.com/Retro-Maid/jpac) の全国データは同梱しません。手元のデータの加工・配信にあたっては元データと関連する出典の条件を確認し、必要な表示や手続きを行ってください。

The code is MIT licensed. Example coordinates are municipal reference points from localgovjp (CC0). Additional datasets and their licenses are separate.

## JPACを別途取り込む場合

[JPAC のデータ利用条件](https://github.com/Retro-Maid/jpac/blob/main/DATA_LICENSE.md) と取得版の NOTICE.md、SOURCES.yml を保管してください。デジタル庁、国土交通省、総務省の資料に由来する列は各出典と加工内容の表示を引き継ぎます。日本郵便の郵便番号を含め、どの版のどの列を使用したかを記録してください。別の統計・交通データを追加するときはその出典の条件も確認します。

表示例（使用した版の出典URLと日付を追記）

> JPAC（版・配布URL）をもとに作成。郵便番号を持ち、町域と位置の対応が exact または equivalent の行から項目を抽出し、同一レコードを整理して郵便番号の上3桁で分割しました。座標は町域の代表点です。

Retain the source-specific credits and modification notices from your exact JPAC release. The example above describes the transformation and does not replace the source notices.
