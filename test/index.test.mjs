import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPostalIndex,
  createPostalLookup,
  normalizePostcode,
  fromJpac,
} from '../dist/index.js';
import { examplePoints as rows } from '../tool/fixtures.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
const lookup = createPostalIndex([...rows, ...rows]);
test('width, leading zero and hyphen', () =>
  assert.equal(normalizePostcode('〒 ０６０－０００１'), '0600001'));
test('strict input', () => {
  for (const x of [600001, null, '100−1', '12-34567', '12345678', 'a0000000'])
    assert.equal(lookup(x).status, 'invalid');
});
test('multiple municipalities and dedupe', () => {
  assert.equal(lookup('6180000').points.length, 2);
  assert.equal(lookup('618-0000', { prefecture: '26' }).point.jis, '26303');
  assert.equal(lookup('6180000', { jis: '27301' }).point.name, '大阪府島本町');
});
test('missing data is explicit', () =>
  assert.equal(lookup('0000000').status, 'missing'));
test('validates row order', () =>
  assert.throws(() => createPostalIndex([{ ...rows[0], lat: 139, lng: 35 }])));
test('parallel requests share a shard', async () => {
  let calls = 0;
  const find = createPostalLookup(async (p) => {
    calls++;
    return rows.filter((x) => x.postcode.startsWith(p));
  });
  await Promise.all([find('6180000'), find('6180001'), find('bad')]);
  assert.equal(calls, 1);
});
test('bad shard can be retried', async () => {
  let calls = 0;
  const find = createPostalLookup(async () => (++calls === 1 ? rows : []));
  await assert.rejects(find('9991234'));
  assert.equal((await find('9991234')).status, 'missing');
});
test('unresolved positions are skipped', () =>
  assert.equal(
    fromJpac({ postal_code: '1000001', mlit_relation_type: 'unresolved' }),
    undefined,
  ));
test('import a compressed crosswalk and keep leading zeros', () => {
  const dir = mkdtempSync(tmpdir() + '/postcode-');
  try {
    const file = dir + '/sample.gz';
    writeFileSync(
      file,
      gzipSync(
        'postal_code,mlit_latitude,mlit_longitude,mlit_relation_type,jis_city_code,town_name,pref_name,city_name\n0600001,43,141,exact,01101,"sample, A",北海道,札幌市\n',
      ),
    );
    execFileSync(process.execPath, ['tool/import.mjs', file, dir + '/out']);
    const p = JSON.parse(readFileSync(dir + '/out/060.json', 'utf8'))[0];
    assert.equal(p.name, '北海道札幌市sample, A');
    assert.equal(p.jis, '01101');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
