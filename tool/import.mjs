import { createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { fromJpac } from '../dist/index.js';
import { pipeline } from 'node:stream/promises';
import { PassThrough } from 'node:stream';
const [file, out] = process.argv.slice(2);
if (!file || !out)
  throw Error(
    'Usage: node tool/import.mjs jp_address_crosswalk.csv.gz NEW_DIRECTORY',
  );
// The crosswalk uses one record per line. Reject multiline fields rather than joining addresses.
function parse(line) {
  const fields = [];
  let value = '',
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else value += c;
  }
  if (quoted) throw Error('Unclosed CSV field');
  fields.push(value);
  return fields;
}
const data = new PassThrough();
const done = pipeline(createReadStream(file), createGunzip(), data);
const buckets = new Map();
let header,
  total = 0,
  skipped = 0;
const consume = async () => {
  for await (const line of createInterface({
    input: data,
    crlfDelay: Infinity,
  })) {
    if (!line) continue;
    const row = parse(line.replace(/^\uFEFF/, ''));
    if (!header) {
      header = row;
      for (const key of [
        'postal_code',
        'mlit_latitude',
        'mlit_longitude',
        'mlit_relation_type',
        'jis_city_code',
        'town_name',
        'pref_name',
        'city_name',
      ])
        if (!header.includes(key)) throw Error('Missing ' + key);
      continue;
    }
    total++;
    if (row.length !== header.length)
      throw Error('Unexpected field count on line ' + (total + 1));
    const p = fromJpac(Object.fromEntries(header.map((k, i) => [k, row[i]])));
    if (!p) {
      skipped++;
      continue;
    }
    const prefix = p.postcode.slice(0, 3);
    if (!buckets.has(prefix)) buckets.set(prefix, new Set());
    buckets.get(prefix).add(JSON.stringify(p));
  }
};
await Promise.all([done, consume()]);
if (!buckets.size) throw Error('No usable records');
mkdirSync(out);
for (const [prefix, items] of buckets)
  writeFileSync(
    out + '/' + prefix + '.json',
    '[' + [...items].sort().join(',') + ']\n',
  );
console.log({ total, skipped, shards: buckets.size });
