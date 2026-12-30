const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await browser.newPage();
    await p.goto(pathToFileURL(process.cwd() + '/index.html').href + '#workloads');
    const click = (s) => p.locator(s).click(),
      val = (s) => p.locator(s).innerText();
    await p.locator('#verify14').evaluate((b) => (b.closest('details').open = true));
    await click('#verify14');
    await p.waitForSelector('#verify14:enabled');
    console.log(await val('#result14'));
    assert.match(await val('#result14'), /1,323,000 samples matched/);

    for (let i = 0; i < 3; i++) {
      await p.selectOption('#size14', { index: i });
      await p.fill('#block14', await p.locator('#block14').getAttribute('max'));
      console.log(await val('#trade14'));
    }
    await click('[data-layer=raceLayer]');
    for (const [mode, end] of [
      ['same', 'B · base 8'],
      ['none', 'No pending edits'],
      ['other', 'B · base 7 · tab 2'],
      ['new', 'B · base 9'],
    ]) {
      await p.selectOption('#writer14', mode);
      for (let j = 0; j < (mode === 'none' ? 2 : 3); j++) await click('#step14');
      assert.equal(await val('#draft14'), end);
    }
  } finally {
    await browser.close();
  }
})();
