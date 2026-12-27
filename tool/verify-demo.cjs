const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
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
    // Exercise the separate versioned, dependency-free browser script.
    await page.goto(pathToFileURL('docs/browser.html').href);
    assert.match(await page.locator('#summary').innerText(), /2 件/);
    await page.locator('#pref').fill('26');
    await page.getByRole('button', { name: '検索' }).click();
    assert.match(await page.locator('#summary').innerText(), /1 件/);
    assert.equal(JSON.parse(await page.locator('#result').innerText()).point.name, '京都府大山崎町');
    await page.locator('#pref').fill('');
    await page.locator('#query').fill('invalid');
    await page.getByRole('button', { name: '検索' }).click();
    assert.match(await page.locator('#summary').innerText(), /形式が不正/);
    assert.equal(JSON.parse(await page.locator('#result').innerText()).status, 'invalid');
    await page.locator('#query').fill('100-0001');
    await page.getByRole('button', { name: '検索' }).click();
    assert.equal(JSON.parse(await page.locator('#result').innerText()).status, 'missing');
    assert.deepEqual(await page.evaluate(() => Object.keys(JpPostcodePoints).sort()),
      ['createPostalIndex', 'createPostalLookup', 'fromJpac', 'normalizePostcode']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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
