# jp-postcode-points

Match a Japanese postal code against your own data. Keep all matching municipalities so the user can select the right one.

[日本語](README.md) · [Example](example/main.ts) · [MIT](LICENSE)

## What you can build

- **Suggest shipping destinations.** Match a postal code against your own data and let users choose when it covers several municipalities.
- **Review a customer list.** Separate malformed postal codes from valid codes missing from your dataset.
- **Center a map by postal code.** Use a reference point in your own dataset to open a delivery area map at the selected location.

## Example · Resolve a shipping address with two possible towns

The sample has two municipalities for 618-0000. Filter by prefecture code 26 to get the Kyoto match. The demo contains only four reference points.

For multiple matches, check the address before selecting a representative point. Select **スマホ幅の要約を見る** for a narrow preview of up to three results. Switch back for all fields.

<img src="docs/views/compact.svg" width="360" alt="郵便番号の候補 · jp-postcode-points">

## Quick start

```sh
npm install jp-postcode-points
```

Populate the municipality field from a postal code and an optional prefecture. Pass 26 for Kyoto to narrow the list to one town.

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

## Use in a browser (CDN / JavaScript)

Load a single version-pinned classic script, without npm or a build tool. The global `JpPostcodePoints` exposes the same public API. Supply your own reference-point dataset; national address data is not bundled.

```html
<script src="https://cdn.jsdelivr.net/npm/jp-postcode-points@0.1.0/dist/browser.js"></script>
<script>
  const lookup = JpPostcodePoints.createPostalIndex([
    { postcode: '6180000', name: '京都府大山崎町', jis: '26303',
      lat: 34.90277778, lng: 135.6886111, precision: 'municipality' },
  ]);
  console.log(lookup('〒６１８－００００').status); // unique
</script>
```

Try the [shipping-address form using the actual CDN script](https://takumi-dev.github.io/jp-postcode-points/browser-cdn.html), or the [equivalent offline form](https://takumi-dev.github.io/jp-postcode-points/browser.html). Enter a postal code, choose a candidate for multiple matches, and see the municipality name and coordinates populate form fields. Invalid or missing codes clear previous results. The sample contains just four points for 618-0000, 100-0001 and 160-0023. Copy the [CDN HTML source](docs/browser-cdn.html) to integrate it. Once the npm package is published, [unpkg](https://unpkg.com/jp-postcode-points@0.1.0/dist/browser.js) also works. The [versioned GitHub Pages script](https://takumi-dev.github.io/jp-postcode-points/v0.1.0/jp-postcode-points.js) is an equivalent alternative. For native ES Modules, import from `https://cdn.jsdelivr.net/npm/jp-postcode-points@0.1.0/dist/index.js`.

After loading the script, `createPostalIndex()` performs lookups locally without sending postal codes or results to a CDN. If you provide a remote loader to `createPostalLookup()`, consider what that loader sends (see below). Download and self-host the classic script if preferred.

## Result structure

The `lookup()` function from `createPostalIndex()` returns a `LookupResult`. A function from `createPostalLookup()` returns a `Promise<LookupResult>`. Use `await` before checking the same `status` field.

| `status` | Other fields | Meaning |
| --- | --- | --- |
| `invalid` | — | Invalid input. Only `status` is present |
| `missing` | `postcode: string` | Valid code with no matching point |
| `unique` | `postcode`, `point: PostalPoint` | Exactly one point |
| `multiple` | `postcode`, `points: readonly PostalPoint[]` | Choose among multiple points |

A `PostalPoint` has a seven-digit `postcode` string, a `name`, numeric latitude `lat` and longitude `lng` in degrees, and an optional five-digit municipality code `jis`. The `precision` field is `town`, `municipality` or `postcode`. Keep codes as strings to preserve leading zeros.

Here is the result of `lookup('618-0000')` above.

```json
{
  "status": "multiple",
  "postcode": "6180000",
  "points": [
    {
      "postcode": "6180000",
      "name": "京都府大山崎町",
      "lat": 34.90277778,
      "lng": 135.6886111,
      "precision": "municipality",
      "jis": "26303"
    },
    {
      "postcode": "6180000",
      "name": "大阪府島本町",
      "lat": 34.88388889,
      "lng": 135.6627778,
      "precision": "municipality",
      "jis": "27301"
    }
  ]
}
```

Use createPostalLookup with a loader function for lazy three-digit prefix shards. The optional import tool accepts a gzipped JPAC CSV with matching town coordinates. Check [data terms](NOTICE.md) and [examples](example/main.ts).

## Convert a JPAC row and inspect a match

`normalizePostcode` returns seven digits or undefined. Pass a parsed CSV record to `fromJpac`. Missing postal codes, coordinates or municipal codes and relations other than `exact` or `equivalent` return undefined. Invalid values or out-of-range coordinates can throw.

Use `point` for a `unique` match and `points` for `multiple`. Filter by two-digit `prefecture` or five-digit `jis` strings. This example uses synthetic data.

Save the following block as `example.mts` in your app and run `node example.mts` with Node.js 22.18 or later. The last comment shows the expected output.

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

## Load one prefix at a time

Download the [JPAC](https://github.com/Retro-Maid/jpac) crosswalk separately. Run `npm ci` and `node tool/import.mjs jp_address_crosswalk.csv.gz ./shards` from the checkout. The destination must be new. Check the [data terms](NOTICE.md) before serving the JSON files.

The default includes review candidates. Append `--auto-only` to require both postal and MLIT links to be automatic and unique. The command checks for all four status and uniqueness columns. For individual rows, `fromJpac(row, { autoOnly: true })` skips records with missing or inconclusive flags. A postcode can still cover multiple towns.

In a browser, serve this directory at `/shards/`. The server sees the first three digits. Concurrent requests for the same prefix share a load, failed loads can be retried and successful loads are cached. Recreate the lookup when the files change.

```ts
import { createPostalLookup } from 'jp-postcode-points'
const lookup = createPostalLookup(async prefix => {
  const response = await fetch('/shards/' + prefix + '.json')
  if (response.status === 404) return []
  if (!response.ok) throw new Error('Could not load prefix')
  return response.json()
})
const result = await lookup('160-0023')
```
