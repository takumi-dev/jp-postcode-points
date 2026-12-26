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

test('equivalent matches, BOM, quoted fields, duplicates and skipped rows', () => {
  const dir = mkdtempSync(tmpdir() + '/postal-suite-');
  const header = 'postal_code,mlit_latitude,mlit_longitude,mlit_relation_type,jis_city_code,town_name,pref_name,city_name,ward_name,other';
  const row = '0600001,43,141,equivalent,01101,"A, ""B""",北海道,札幌市,中央区,ignore';
  const run = (text) => {
    writeFileSync(dir+'/input.gz',gzipSync(text));
    return execFileSync(process.execPath,['tool/import.mjs',dir+'/input.gz',dir+'/out'],{encoding:'utf8',stdio:'pipe'});
  };
  try {
    assert.throws(()=>run(header+',postal_code'),/Duplicate column/);
    assert.throws(()=>run(header+'\n'+row+',extra'),/Unexpected field count/);
    assert.throws(()=>run(header+'\n"bad'),/Unclosed CSV/);
    const csv = '\uFEFF'+[header,row,row,row.replace('equivalent','unresolved')].join('\r\n');
    const result = run(csv);
    for(const key of ['unique','duplicates','skipped']) assert.match(result,new RegExp(key+': 1'));
    const points = JSON.parse(readFileSync(dir+'/out/060.json','utf8'));
    assert.equal(points.length,1);
    assert.equal(points[0].name,'北海道札幌市中央区A, "B"');
    assert.equal(points[0].other,undefined);
    assert.throws(()=>run(csv),/EEXIST/);
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
});

test('auto-only requires each status and uniqueness field without changing legacy imports', () => {
  const row = {
    postal_code: '0600001', jis_city_code: '01101', town_name: 'Sample',
    mlit_relation_type: 'exact', mlit_latitude: '43', mlit_longitude: '141',
    postal_status: 'auto', mlit_status: 'auto', postal_is_unique: 'true', mlit_is_unique: 'true',
  };
  const strict = { autoOnly: true };
  assert.deepEqual(fromJpac(row, strict), fromJpac(row));
  for (const key of ['postal_status', 'mlit_status', 'postal_is_unique', 'mlit_is_unique']) {
    const pending = { ...row, [key]: key.endsWith('status') ? 'review_required' : 'false' };
    assert.ok(fromJpac(pending));
    assert.equal(fromJpac(pending, strict), undefined);
    delete pending[key];
    assert.equal(fromJpac(pending, strict), undefined);
  }
});

test('strict CLI checks the schema and filters review rows', () => {
  const dir = mkdtempSync(tmpdir() + '/jpac-');
  try {
    const file = dir + '/sample.gz';
    const run = (flag) => execFileSync(process.execPath,
      ['tool/import.mjs', file, dir + '/out', flag], { stdio: 'pipe' });
    const header = 'postal_code,mlit_latitude,mlit_longitude,mlit_relation_type,jis_city_code,town_name,pref_name,city_name';
    writeFileSync(file, gzipSync(header));
    assert.throws(() => run('--auto'), /Usage/);
    assert.throws(() => run('--auto-only'), /Missing postal_status/);
    const row = '0600001,43,141,equivalent,01101,Town,Pref,City,auto,auto,true,true';
    writeFileSync(file, gzipSync([header + ',postal_status,mlit_status,postal_is_unique,mlit_is_unique',
      row, row.replace('Town', 'Other').replace('auto', 'review_required')].join('\n')));
    run('--auto-only');
    const points = JSON.parse(readFileSync(dir + '/out/060.json', 'utf8'));
    assert.deepEqual(points.map(p => p.name), ['PrefCityTown']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
