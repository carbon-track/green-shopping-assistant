// Run after building both Chrome targets. Every network response is a local fixture.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const {chromium} = createRequire(import.meta.url)('playwright');

for (const preview of [false,true]) {
  const dir = fileURLToPath(new URL('../../dist/extension'+(preview?'-preview':''),import.meta.url));
  const context = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(),'ecopick-ai-')),{
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,channel:'chromium',
    headless:true,chromiumSandbox:true,acceptDownloads:false,
    args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--disable-sync','--no-first-run'],
  });
  try {
    context.setDefaultTimeout(6500);
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const page = context.pages()[0];
    const requests = [], uploads = [];
    const base = preview ? 'http://127.0.0.1:8791/api/v1/' : 'https://ecopick.carbontrackapp.com/api/v1/';
    const visit = n=>page.goto('https://www.amazon.com/dp/ZZLIGHT00'+n);
    await context.route('**/*',async route=>{
      const req = route.request();
      const url = req.url();
      if (url.startsWith('chrome-extension://')) return route.continue();
      if (url.startsWith('https://www.amazon.com/dp/')) {
        const asin = url.slice(-10);
        return route.fulfill({contentType:'text/html',body:`
          <h1 id="productTitle">Soft white LED light bulb</h1>
          <section id="twister"><button data-asin="${asin}" aria-checked="true">Variant</button></section>
          <table id="productDetails_detailBullets_sections1">
          <tr><th>ASIN</th><td>${asin}</td></tr><tr><th>Brand</th><td>Example</td></tr>
          <tr><th>Item model number</th><td>M-001</td></tr>
          <tr><th>Wattage</th><td>9 W</td></tr><tr><th>Account</th><td>PRIVATE</td></tr></table>`});
      }
      if (!url.startsWith(base)) return route.abort();
      const {asin} = req.postDataJSON();
      if (url===base+'matches') {
        if (asin.endsWith('5')) return route.fulfill({status:503,json:{}});
        const match = asin.endsWith('4') ? {asin,category:'led-bulb',brand:'Example',model:'M-001',barcode:'',energy:null} : null;
        return route.fulfill({json:{match}});
      }
      if (url===base+'ai/analysis') {
        requests.push({asin,body:req.postData(),origin:await req.headerValue('origin')});
        if (asin.endsWith('2')) await delay(1200);
        return route.fulfill({json:{advice:{insight:'The bulb draws 9 W during use.',
          check:'Check the rated hours on the package.',compare:'Compare bulbs with the same lumen output.'},
          generated:'2026-12-28T12:00:00Z',cached:false}});
      }
      if (url===base+'submissions') {
        uploads.push(asin);
        return route.fulfill({json:{state:'pending',energy:null}});
      }
      return route.abort();
    });
    await visit(1);
    const side = await context.newPage();
    side.on('pageerror',err=>console.error(err.message));
    await side.goto(new URL('side.html',worker.url()).href);
    await page.bringToFront();
    await side.setViewportSize({width:350,height:780});
    const button = side.locator('#ai button');
    await button.waitFor();
    assert.equal(await side.locator('#auto-ai').count(),Number(preview));
    await delay(1700);
    assert.equal(requests.length,0);
    side.once('dialog',d=>d.dismiss());
    await button.evaluate(el=>el.click());
    assert.equal(requests.length,0);
    side.on('dialog',d=>d.accept());
    if (preview) await side.locator('#auto-ai').evaluate(el=>el.click());
    else await button.evaluate(el=>el.click());
    await side.locator('#ai h3').waitFor();
    await side.locator('#ai details').first().evaluate(el=>el.open=true);
    if (preview) await side.getByText(/Submitted · Pending review/).waitFor();
    assert.deepEqual(uploads,preview?['ZZLIGHT001']:[]);
    assert.equal(requests.length,1);
    assert.doesNotMatch(requests[0].body,/PRIVATE|Soft white|amazon.com/);
    assert.equal(requests[0].origin,new URL(worker.url()).protocol+'//'+new URL(worker.url()).host);
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-'+(preview?'auto':'manual')+'.png',fullPage:true,animations:'disabled'});
    if (preview) {
      await visit(2);
      await side.getByText(/Pico is analyzing/).waitFor();
      await visit(3);
      await side.getByText(/Submitted · Pending review/).waitFor();
      assert.deepEqual(uploads,['ZZLIGHT001','ZZLIGHT003']);
    }
    await visit(4);
    await side.getByText('Identity verified').waitFor();
    assert.ok(await button.isHidden());
    await visit(5);
    await side.getByText('Cloud lookup unavailable.').waitFor();
    assert.ok(await button.isHidden());
    assert.equal(requests.length,preview?3:1);
    console.log(preview?'Preview auto checks passed':'Manual checks passed');
  } finally { await context.close(); }
}
