const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await b.newContext();
    const url = (process.argv[2] || 'http://127.0.0.1:8843/') + '#workloads';
    const errors = [];
    async function open() {
      const p = await context.newPage();
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(url);
      await p.waitForSelector('#bounce:enabled');
      return p;
    }
    const p = await open();
    const entries = () =>
      p.evaluate(async () => Array.fromAsync((await navigator.storage.getDirectory()).keys()));
    const started = () => p.waitForFunction(() => document.querySelector('#writeMeter').value > 0);
    await p.selectOption('#windowSize', '4096');
    await p.click('#bounce');
    await started();
    const [active] = await entries();
    assert.match(active, /tg-export-v1-/);
    const q = await open();
    assert.ok((await entries()).includes(active));
    await p.reload();
    await p.waitForSelector('#bounce:enabled');
    await p.waitForFunction(
      async (name) =>
        !(await Array.fromAsync((await navigator.storage.getDirectory()).keys())).includes(name),
      active,
    );
    console.log('Reload reclaimed interrupted job. Other tab preserved its live lock.');
    await p.selectOption('#windowSize', '32768');
    await p.click('#bounce');
    await started();
    await p.click('#narrator');
    await p.waitForSelector('#wavLink:visible');
    assert.match(await p.innerText('#wavLink'), /Earlier WAV · r1/);
    assert.match(await p.innerText('#fileStatus'), /r2.*r1/);
    assert.equal(await p.innerText('#bounce'), 'Export latest');
    if (process.env.SHOTS) await p.locator('#workloads').screenshot({ path: '../stale16.png' });
    const old = await p.getAttribute('#wavLink', 'href');
    await q.reload();
    await q.waitForSelector('#bounce:enabled');
    assert.equal(await p.evaluate(async (u) => (await (await fetch(u)).blob()).size, old), 448982);
    await p.click('#bounce');
    await p.click('#cancelExport');
    await p.waitForSelector('#bounce:enabled');
    assert.equal(await p.getAttribute('#wavLink', 'href'), old);
    await p.selectOption('#sinkDelay', '0');
    await p.click('#bounce');
    await p.waitForSelector('#bounce:enabled');
    assert.match(await p.innerText('#wavLink'), /Save WAV · r2/);
    assert.notEqual(await p.getAttribute('#wavLink', 'href'), old);
    assert.equal((await entries()).length, 1);
    await p.reload();
    await p.waitForSelector('#bounce:enabled');
    const result = await p.evaluate(
      () =>
        new Promise((resolve) => {
          const w = new Worker('export-worker.js');
          w.onmessage = (e) => {
            w.terminate();
            resolve(e.data);
          };
          w.postMessage({ testFree: 0, total: 10000, size: 4096, n: 2, voice: Int16Array.of(44, 100) });
        }),
    );
    assert.match(result.message, /storage/);
    assert.deepEqual(await entries(), []);
    assert.deepEqual(errors, []);
    console.log('Stale revision, download lifetime, cancel/retry, quota rejection and cleanup passed');
  } finally {
    await b.close();
  }
})();
