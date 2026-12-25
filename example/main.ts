import {
  createPostalIndex,
  createPostalLookup,
  type PostalPoint,
} from 'jp-postcode-points';
const rows: PostalPoint[] = [
  {
    postcode: '6180000',
    name: '京都府大山崎町',
    lat: 34.90277778,
    lng: 135.6886111,
    precision: 'municipality',
    jis: '26303',
  },
  {
    postcode: '6180000',
    name: '大阪府島本町',
    lat: 34.88388889,
    lng: 135.6627778,
    precision: 'municipality',
    jis: '27301',
  },
];
const lookup = createPostalIndex(rows);
console.log(
  lookup('〒６１８－００００'),
  lookup('6180000', { prefecture: '26' }),
);
// Replace this loader with your file store. Never confuse a network failure with an empty result.
const lazy = createPostalLookup(async (prefix) =>
  rows.filter((p) => p.postcode.startsWith(prefix)),
);
console.log(await lazy('618-0000'));
