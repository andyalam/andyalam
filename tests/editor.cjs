// Run with Node and Playwright (Chrome channel) from the portfolio root.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [390, 1440]) {
      const p = await browser.newPage({ viewport: { width, height: 860 } });
      p.setDefaultTimeout(5000);
      await p.goto(pathToFileURL(process.cwd() + '/index.html').href + '#engine');
      const ready = () => p.waitForSelector('#reviewMix:enabled');
      const frames = () =>
        p.evaluate(() => ['inFrame', 'outFrame', 'dip'].map((id) => +document.getElementById(id).value));
      const samples = async () => {
        await ready();
        await p.click('#reviewMix');
        const bytes = await p.evaluate(async () =>
          Array.from(
            new Uint8Array(await (await fetch(document.querySelector('#reviewClip').src)).arrayBuffer()),
          ),
        );
        await p.keyboard.press('Escape');
        await p.waitForSelector('#gallery', { state: 'hidden' });
        return Buffer.from(bytes);
      };
      await ready();
      const original = await samples();
      assert.equal(original.length, 44 + 224469 * 2);
      await p.click('.splice summary');
      await p.fill('#outFrame', '205000');
      await p.fill('#inFrame', '185000');
      await p.fill('#dip', '40');
      await p.click('#splice');
      await p.click('.splice summary');
      assert.match(await p.innerText('.splice summary'), /cut/);
      const edited = await samples();
      assert.ok(!original.equals(edited));
      await p.click('#clean');
      assert.deepEqual(await frames(), [66150, 132300, 100]);
      await p.click('.splice summary');
      await p.fill('#dip', '20');
      await p.click('#raw');
      assert.deepEqual(await frames(), [185000, 205000, 40]);
      assert.ok(edited.equals(await samples()));
      await p.click('#splice');
      await p.click('.splice summary');
      assert.match(await p.innerText('.splice summary'), /40%/);
      await p.click('#clean');
      assert.deepEqual(await frames(), [66150, 132300, 20]);
      await p.click('#raw');
      await p.click('.splice summary');
      await p.click('#undoEdit');
      assert.ok(original.equals(await samples()));
      console.log('Selection, mix review and byte restoration passed at', width);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
