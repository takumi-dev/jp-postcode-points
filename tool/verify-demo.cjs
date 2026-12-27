const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { readFileSync } = require('node:fs');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 820 },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) errors.push('External request');
    });
    await page.goto(pathToFileURL('docs/index.html').href);
    await page.waitForFunction(
      () => document.querySelector('#code').value.length > 60,
    );
    const first = await page.locator('#code').inputValue();
    await page.locator('#pref').fill('26');
    assert.match(await page.locator('#result').innerText(), /1 件/);
    assert.notEqual(await page.locator('#code').inputValue(), first);
    await page.locator('#copy').click();
    await page.waitForFunction(
      () => document.getElementById('msg').textContent.length > 0,
    );
    await page.locator('#reset').click();
    await page.waitForFunction(
      (first) => document.getElementById('code').value === first,
      first,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    // Try real form interactions with the offline script and the identical
    // npm CDN file served by a local test route (no unpublished network fetch).
    const cdn = 'https://cdn.jsdelivr.net/npm/jp-postcode-points@' + require('../package.json').version + '/dist/browser.js';
    let intercepted = 0;
    await page.route(cdn, async route => {
      intercepted++;
      await route.fulfill({ contentType: 'application/javascript',
        headers: { 'access-control-allow-origin': '*' }, body: readFileSync('dist/browser.js') });
    });
    // Only the single explicitly pinned CDN asset may be requested.
    page.removeAllListeners('request');
    page.on('request', req => {
      if (/^https?:/.test(req.url()) && req.url() !== cdn) errors.push('Unexpected external request');
    });
    for (const filename of ['browser.html', 'browser-cdn.html']) {
      await page.goto(pathToFileURL('docs/' + filename).href);
      assert.match(await page.locator('#summary').innerText(), /2 件/);
      assert.equal(await page.locator('#address').inputValue(), '');
      assert.equal(await page.locator('#latitude').inputValue(), '');
      await page.locator('#candidate').selectOption('1');
      assert.equal(await page.locator('#address').inputValue(), '大阪府島本町');
      assert.equal(await page.locator('#longitude').inputValue(), '135.6627778');
      await page.locator('#street').fill('手入力した町名');
      await page.locator('#pref').selectOption('26');
      assert.match(await page.locator('#summary').innerText(), /1 件/);
      assert.equal(await page.locator('#address').inputValue(), '京都府大山崎町');
      assert.equal(await page.locator('#latitude').inputValue(), '34.90277778');
      await page.locator('#pref').selectOption('');
      assert.equal(await page.locator('#address').inputValue(), '');
      await page.locator('#query').fill('〒１６０－００２３');
      assert.equal(await page.locator('#address').inputValue(), '東京都新宿区');
      await page.locator('#query').fill('invalid');
      assert.match(await page.locator('#summary').innerText(), /形式が不正/);
      assert.equal(await page.locator('#address').inputValue(), '');
      assert.equal(await page.locator('#longitude').inputValue(), '');
      await page.locator('#query').fill('999-9999');
      assert.match(await page.locator('#summary').innerText(), /該当する地点がありません/);
      assert.equal(await page.locator('#address').inputValue(), '');
      assert.equal(await page.locator('#latitude').inputValue(), '');
      assert.equal(await page.locator('#longitude').inputValue(), '');
      assert.equal(await page.locator('#street').inputValue(), '手入力した町名');
      assert.equal(JSON.parse(await page.locator('#result').textContent()).status, 'missing');
      assert.deepEqual(await page.evaluate(() => Object.keys(JpPostcodePoints).sort()),
        ['createPostalIndex', 'createPostalLookup', 'fromJpac', 'normalizePostcode']);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
    }
    assert.equal(intercepted, 1);
    await page.unroute(cdn);
    // If CDN is unavailable, do not fabricate a result and show the offline link.
    await page.route(cdn, route => route.abort());
    await page.goto(pathToFileURL('docs/browser-cdn.html').href);
    assert.match(await page.locator('#summary').innerText(), /読み込めません/);
    assert.equal(await page.locator('#address').inputValue(), '');
    assert.equal(await page.locator('#search').isDisabled(), true);
    assert.deepEqual(errors, []);
    await page.goto(pathToFileURL('docs/index.html').href);
    assert.deepEqual(errors, []);
    await page.setViewportSize({ width: 1120, height: 880 });
    await page.screenshot({
      path: 'jp-postcode-points-demo.png',
      fullPage: true,
    });
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
