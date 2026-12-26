import { createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { fromJpac } from '../dist/index.js';
import { pipeline } from 'node:stream/promises';
import { PassThrough } from 'node:stream';
const [file, out, flag, ...extra] = process.argv.slice(2);
const autoOnly = flag === '--auto-only';
if (!file || !out || out.startsWith('--') || (flag !== undefined && !autoOnly) || extra.length)
  throw Error(
    'Usage: node tool/import.mjs jp_address_crosswalk.csv.gz NEW_DIRECTORY [--auto-only]',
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
let header, fields,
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
      if (new Set(header).size !== header.length) throw Error('Duplicate column');
      const required = [
        'postal_code',
        'mlit_latitude',
        'mlit_longitude',
        'mlit_relation_type',
        'jis_city_code',
        'town_name',
        'pref_name',
        'city_name',
      ];
      if (autoOnly)
        required.push('postal_status', 'mlit_status', 'postal_is_unique', 'mlit_is_unique');
      for (const key of required)
        if (!header.includes(key)) throw Error('Missing ' + key);
      // Ignore unrelated crosswalk columns once, rather than allocating them per row.
      fields = [...required, 'ward_name'].filter(k => header.includes(k))
        .map(key => [key, header.indexOf(key)]);
      continue;
    }
    total++;
    if (row.length !== header.length)
      throw Error('Unexpected field count on line ' + (total + 1));
    const record = {};
    for (const [key, index] of fields) record[key] = row[index];
    const p = fromJpac(record, { autoOnly });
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
const unique = [...buckets.values()].reduce((n, group) => n + group.size, 0);
console.log({ total, skipped, unique, duplicates: total - skipped - unique, shards: buckets.size });
