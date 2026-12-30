const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 0.55 });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto((process.argv[2] || 'http://127.0.0.1:8843/') + '#workloads');
    const click = (id) => p.click('#' + id);
    const dirs = () =>
      p.evaluate(async () => {
        let a = [];
        for await (const k of (await navigator.storage.getDirectory()).keys()) a.push(k);
        return a;
      });
    await p.waitForSelector('#bounce:enabled');
    if (process.env.SHOTS) await p.locator('#workloads').screenshot({ path: '../screen16.png' });
    await click('bounce');
    await p.waitForFunction(() => document.querySelector('#writeMeter').value > 0);
    await click('cancelExport');
    await p.waitForSelector('#bounce:enabled');
    assert.match(await p.innerText('#fileStatus'), /Cancelled/);
    assert.deepEqual(await dirs(), []);
    await p.click('.splice summary');
    await click('splice');
    await p.selectOption('#sinkDelay', '0');
    await click('bounce');
    await p.waitForSelector('#wavLink:visible');
    const exported = await p.evaluate(async () =>
      Array.from(
        new Uint8Array(await (await fetch(document.querySelector('#wavLink').href)).arrayBuffer()),
      ),
    );
    await click('reviewMix');
    const expected = await p.evaluate(async () =>
      Array.from(
        new Uint8Array(await (await fetch(document.querySelector('#reviewClip').src)).arrayBuffer()),
      ),
    );
    assert.equal(exported.length, 448982);
    assert.ok(Buffer.from(exported).equals(Buffer.from(expected)));
    await p.keyboard.press('Escape');
    await click('undoEdit');
    const failure = await p.evaluate(
      () =>
        new Promise((resolve) => {
          const w = new Worker('export-worker.js');
          w.onmessage = ({ data }) => {
            if (data.type !== 'progress') {
              w.terminate();
              resolve(data);
            }
          };
          w.postMessage({ voice: Int16Array.of(1, 2, 3, 4), total: 20000, n: 2, size: 4096, failAt: 1 });
        }),
    );
    assert.equal(failure.type, 'failed');
    assert.match(failure.message, /Injected/);
    assert.equal((await dirs()).length, 1);
    assert.match(await p.innerText('#wavLink'), /Earlier/);
    for (const width of [320, 390, 768, 1024]) {
      await p.setViewportSize({ width, height: 840 });
      assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
      if (width === 390 && process.env.SHOTS)
        await p.locator('#workloads').screenshot({ path: '../mobile16.png' });
    }
    await p.selectOption('#windowSize', '4096');
    await click('bounce');
    await p.waitForSelector('#wavLink:visible');
    const download = p.waitForEvent('download');
    await click('wavLink');
    assert.equal(await (await download).failure(), null);
    assert.deepEqual(errors, []);
    console.log('WAV exact, cancelled, failed write cleanup, mobile download passed');
  } finally {
    await b.close();
  }
})();
