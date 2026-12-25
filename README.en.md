# jp-postcode-points

Look up Japanese postal codes offline while preserving leading zeroes and one-to-many mappings. Bring your own dataset. The [demo](docs/index.html) contains only three postcodes with four municipal reference points.

```ts
import { createPostalIndex } from 'jp-postcode-points'
const lookup = createPostalIndex([
  { postcode: '1000001', jis: '13101', name: 'Chiyoda',
    lat: 35.69388889, lng: 139.7536111, precision: 'municipality' }
])
lookup('100-0001')
```

The result discriminates invalid, missing, unique and multiple. Use createPostalLookup with a loader function for lazy three-digit prefix shards. The optional import tool accepts a gzipped JPAC CSV with matching town coordinates. Check [data terms](NOTICE.md) and [examples](example/main.ts).
