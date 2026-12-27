import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import * as api from '../dist/index.js';
import { examplePoints as rows } from '../tool/fixtures.mjs';
const script = readFileSync(new URL('../dist/browser.js', import.meta.url), 'utf8');
function browserApi() {
  const context = {};
  runInNewContext(script, context);
  assert.deepEqual(Object.keys(context), ['JpPostcodePoints']);
  assert.ok(Object.isFrozen(context.JpPostcodePoints));
  return context.JpPostcodePoints;
}
const plain = value => JSON.parse(JSON.stringify(value));
test('CDN classic script is the exact versioned Pages file, with the ESM public API', () => {
  const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(readFileSync(new URL('../docs/v' + version + '/jp-postcode-points.js', import.meta.url), 'utf8'), script);
  assert.deepEqual(Object.keys(browserApi()).sort(), Object.keys(api).sort());
});
test('browser lookup has identical invalid, missing, multiple and unique results', () => {
  const b = browserApi();
  assert.equal(b.normalizePostcode('〒０６０－０００１'), '0600001');
  const find = b.createPostalIndex(rows), expected = api.createPostalIndex(rows);
  for (const [input, options] of [['bad'], ['0000000'], ['6180000'], ['〒６１８－００００', {prefecture:'26'}], ['6180000', {jis:'27301'}]]) {
    assert.deepEqual(plain(find(input, options)), expected(input, options));
  }
});
test('browser shard loader and JPAC conversion preserve ESM behavior without implicit networking', async () => {
  let calls = 0;
  const b = browserApi();
  const lookup = b.createPostalLookup(async prefix => {
    calls++;
    return rows.filter(row => row.postcode.startsWith(prefix));
  });
  const [first, second] = await Promise.all([lookup('6180000'), lookup('6180000', { prefecture:'26' })]);
  assert.equal(calls, 1);
  assert.equal(first.status, 'multiple');
  assert.equal(second.point.jis, '26303');
  const row = {postal_code:'0600001', mlit_latitude:'43.06', mlit_longitude:'141.35', jis_city_code:'01101', mlit_relation_type:'exact', town_name:'サンプル町'};
  assert.deepEqual(plain(b.fromJpac(row)), api.fromJpac(row));
});

test('practical CDN form pins the exact classic script version and integrity', () => {
  const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const page = readFileSync(new URL('../docs/browser-cdn.html', import.meta.url), 'utf8');
  const local = readFileSync(new URL('../docs/browser.html', import.meta.url), 'utf8');
  const integrity = 'sha384-' + createHash('sha384').update(script).digest('base64');
  assert.ok(page.includes('src="https://cdn.jsdelivr.net/npm/jp-postcode-points@' + version + '/dist/browser.js" integrity="' + integrity + '" crossorigin="anonymous"'));
  assert.ok(local.includes('src="v' + version + '/jp-postcode-points.js"'));
  assert.equal((page.match(/<script src=/g) || []).length, 1);
  assert.equal((local.match(/<script src=/g) || []).length, 1);
});
