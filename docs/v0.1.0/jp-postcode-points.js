/*! jp-postcode-points v0.1.0
MIT License

Copyright (c) 2026 Takumi (takumi-dev)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

# データの出典 / Data sources

コードは MIT。例に使う4自治体の庁舎等の座標は [localgovjp](https://github.com/code4fukui/localgovjp)（CC0 1.0、Git blob ca805dfb60fa9481cb76013cbbad89a5d3211e43）から抽出しました。郵便番号の例は[日本郵便](https://www.post.japanpost.jp/cgi-zip/zipcode.php?zip=6180000)の公開情報を参照しました。町域の重心ではありません。

[JPAC](https://github.com/Retro-Maid/jpac) の全国データは同梱しません。手元のデータの加工・配信にあたっては元データと関連する出典の条件を確認し、必要な表示や手続きを行ってください。

The code is MIT licensed. Example coordinates are municipal reference points from localgovjp (CC0). Additional datasets and their licenses are separate.

## JPACを別途取り込む場合

[JPAC のデータ利用条件](https://github.com/Retro-Maid/jpac/blob/main/DATA_LICENSE.md) と取得版の NOTICE.md、SOURCES.yml を保管してください。デジタル庁、国土交通省、総務省の資料に由来する列は各出典と加工内容の表示を引き継ぎます。日本郵便の郵便番号を含め、どの版のどの列を使用したかを記録してください。別の統計・交通データを追加するときはその出典の条件も確認します。

表示例（使用した版の出典URLと日付を追記）

> JPAC（版・配布URL）をもとに作成。郵便番号を持ち、町域と位置の対応が exact または equivalent の行から項目を抽出し、同一レコードを整理して郵便番号の上3桁で分割しました。座標は町域の代表点です。

Retain the source-specific credits and modification notices from your exact JPAC release. The example above describes the transformation and does not replace the source notices.
 */
(() => {
  "use strict";
/** Preserve leading zeros. Reject ambiguous numeric inputs and partial postcodes.
 * @example
 * normalizePostcode('〒０６０－０００１') // '0600001'
 */
function normalizePostcode(input) {
    if (typeof input !== 'string')
        return;
    const match = /^〒?\s*([0-9]{3})\s*[-‐‑−ー]?\s*([0-9]{4})$/.exec(input.normalize('NFKC').trim());
    return match ? match[1] + match[2] : undefined;
}
function checked(p) {
    const postcode = normalizePostcode(p.postcode);
    if (!postcode ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lng) ||
        p.lat < 18 ||
        p.lat > 48 ||
        p.lng < 120 ||
        p.lng > 156)
        throw new RangeError('Invalid Japanese postcode or coordinate pair');
    if (typeof p.name !== 'string' ||
        !p.name.trim() ||
        !['town', 'municipality', 'postcode'].includes(p.precision))
        throw new TypeError('Invalid name or precision');
    if (p.jis !== undefined &&
        (typeof p.jis !== 'string' || !/^\d{5}$/.test(p.jis)))
        throw new TypeError('Invalid municipality code');
    return Object.freeze({
        postcode,
        name: p.name.trim(),
        lat: p.lat,
        lng: p.lng,
        precision: p.precision,
        ...(p.jis === undefined ? {} : { jis: p.jis }),
    });
}
/** Create a reusable offline lookup. Exact duplicate records are collapsed.
 * @example
 * const lookup = createPostalIndex(rows)
 * lookup('618-0000', { prefecture: '26' })
 */
function createPostalIndex(records) {
    const buckets = new Map();
    for (const raw of records) {
        const p = checked(raw), bucket = buckets.get(p.postcode) ?? new Map();
        bucket.set(JSON.stringify(p), p);
        buckets.set(p.postcode, bucket);
    }
    return (input, { prefecture, jis } = {}) => {
        const postcode = normalizePostcode(input);
        if (!postcode)
            return { status: 'invalid' };
        if (prefecture !== undefined &&
            !/^(0[1-9]|[1-3][0-9]|4[0-7])$/.test(prefecture))
            throw new RangeError('Expected a two-digit prefecture code');
        if (jis !== undefined && !/^\d{5}$/.test(jis))
            throw new RangeError('Expected a five-digit municipality code');
        const points = Array.from(buckets.get(postcode)?.values() ?? []).filter((p) => (prefecture === undefined || p.jis?.startsWith(prefecture)) &&
            (jis === undefined || p.jis === jis));
        if (!points.length)
            return { status: 'missing', postcode };
        return points.length === 1
            ? { status: 'unique', postcode, point: points[0] }
            : { status: 'multiple', postcode, points: Object.freeze(points) };
    };
}
/** Load one prefix shard on demand. Failed requests can be retried.
 * Use one instance per dataset revision. The cache is local to each instance.
 */
function createPostalLookup(load) {
    const cache = new Map();
    return async (input, options) => {
        const postcode = normalizePostcode(input);
        if (!postcode)
            return { status: 'invalid' };
        const prefix = postcode.slice(0, 3);
        let pending = cache.get(prefix);
        if (!pending) {
            pending = load(prefix)
                .then((rows) => {
                if (rows.some((p) => !normalizePostcode(p.postcode)?.startsWith(prefix)))
                    throw new RangeError('Wrong shard');
                return createPostalIndex(rows);
            })
                .catch((error) => {
                cache.delete(prefix);
                throw error;
            });
            cache.set(prefix, pending);
        }
        return (await pending)(postcode, options);
    };
}
/** Project one jpac CSV record onto public fields. Skip missing or unresolved positions. */
function fromJpac(record, { autoOnly = false } = {}) {
    // A unique crosswalk link does not imply a unique town per postcode.
    if (autoOnly &&
        (record.postal_status !== 'auto' ||
            record.mlit_status !== 'auto' ||
            record.postal_is_unique !== 'true' ||
            record.mlit_is_unique !== 'true'))
        return;
    const { postal_code, mlit_latitude, mlit_longitude, jis_city_code, mlit_relation_type, } = record;
    if (!postal_code?.trim() ||
        !mlit_latitude?.trim() ||
        !mlit_longitude?.trim() ||
        !jis_city_code ||
        !['exact', 'equivalent'].includes(mlit_relation_type ?? ''))
        return;
    return checked({
        postcode: postal_code,
        jis: jis_city_code,
        lat: Number(mlit_latitude),
        lng: Number(mlit_longitude),
        precision: 'town',
        name: [
            record.pref_name,
            record.city_name,
            record.ward_name,
            record.town_name,
        ]
            .filter(Boolean)
            .join(''),
    });
}

  globalThis.JpPostcodePoints = Object.freeze({normalizePostcode, createPostalIndex, createPostalLookup, fromJpac});
})();
