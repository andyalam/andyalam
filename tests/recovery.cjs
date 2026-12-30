const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 0.55 });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(7000);
    await p.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          if (String(args[0]).includes('export-worker')) window.exportThread = this;
        }
      };
    });
    await p.goto((process.argv[2] || 'http://127.0.0.1:8843/') + '#workloads');
    const ready = () => p.waitForSelector('#bounce:enabled');
    await ready();
    if (process.env.SHOTS) {
      await p.locator('#workloads').screenshot({ path: '../desk17.png' });
      for (const width of [320, 390, 768, 1024]) {
        await p.setViewportSize({ width, height: 844 });
        assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
        if (width === 390) await p.locator('#workloads').screenshot({ path: '../phone17.png' });
      }
    }
    const dirs = () =>
      p.evaluate(async () => Array.fromAsync((await navigator.storage.getDirectory()).keys()));
    await p.selectOption('#windowSize', '4096');
    for (const cancel of [true, false]) {
      await p.click('#bounce');
      await p.waitForFunction(() => document.querySelector('#writeMeter').value > 0);
      await p.evaluate(() => exportThread.terminate());
      if (cancel) await p.click('#cancelExport');
      await p.waitForSelector('#bounce:enabled', { timeout: cancel ? 4500 : 16000 });
      const note = await p.innerText('#fileStatus');
      console.log(note);
      assert.match(note, cancel ? /Cancelled/ : /No progress/);
      assert.deepEqual(await dirs(), []);
      assert.equal(
        await p.evaluate(
          async () =>
            (await navigator.locks.query()).held.filter((l) => l.name.startsWith('tg-export')).length,
        ),
        0,
      );
    }
    await p.selectOption('#sinkDelay', '0');
    await p.click('#bounce');
    await p.waitForSelector('#wavLink:visible');
    const jobs = await p.evaluate(async () => {
      const root = await navigator.storage.getDirectory(),
        names = [];
      for (const kind of ['ok', 'busy', 'changed', 'foreign', 'nested', 'fresh']) {
        const name = 'mix-' + crypto.randomUUID();
        names.push(name);
        const d = await root.getDirectoryHandle(name, { create: true });
        const h = await d.getFileHandle(kind === 'foreign' ? 'notes.txt' : 'lane0', { create: true });
        if (kind === 'nested') await d.getDirectoryHandle('keep', { create: true });
        const w = await h.createWritable();
        await w.write(new Uint8Array(448938));
        await w.close();
      }
      return names;
    });
    await p.reload();
    await ready();
    assert.equal(await p.isVisible('#legacyExports'), false);
    await p.addInitScript(() => {
      const now = Date.now;
      Date.now = () => now() + 90000000;
    });
    await p.reload();
    await ready();
    await p.waitForSelector('#legacyExports:visible');
    await p.click('#legacyExports summary');
    const old = (name) =>
      p
        .locator('#oldJobs div')
        .filter({ hasText: name.slice(4, 12) })
        .locator('button');
    assert.equal(await p.locator('#oldJobs button').count(), 4);
    const [ok, busy, change, foreign, nested] = jobs;
    await p.evaluate(
      (name) =>
        new Promise((resolve) =>
          navigator.locks.request(
            name,
            () =>
              new Promise((release) => {
                window.unlock = release;
                resolve();
              }),
          ),
        ),
      busy,
    );
    await p.evaluate(async (name) => {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(name);
      await d.getFileHandle('lane1', { create: true });
    }, change);
    p.once('dialog', (d) => d.dismiss());
    await old(ok).click();
    assert.ok((await dirs()).includes(ok));
    p.on('dialog', (d) => d.accept());
    for (const name of [busy, change, ok]) {
      await old(name).click();
      await p.waitForFunction(
        (id) => {
          const row = Array.from(document.querySelectorAll('#oldJobs div')).find((n) =>
            n.textContent.includes(id),
          );
          return !row || row.querySelector('button').disabled;
        },
        name.slice(4, 12),
      );
    }
    await p.waitForFunction(() => document.querySelector('#oldNotice').textContent.includes('removed'));
    const rest = await dirs();
    assert.ok(!rest.includes(ok));
    for (const name of [busy, change, foreign, nested]) assert.ok(rest.includes(name));
    assert.deepEqual(errors, []);
    console.log('Retry and legacy age, confirmation, lock, change and unrelated-file checks passed.');
  } finally {
    await b.close();
  }
})();
