// Local files and a synthetic Amazon fixture only. Build the web and Chrome targets first.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const extension = resolve('dist/extension');
const site = resolve(process.env.ECOPICK_WEB_BUILD ?? 'dist/web');
const capture = process.env.ECOPICK_CAPTURE;
const manifest = JSON.parse(await readFile(join(extension,'manifest.json'),'utf8'));
const mark = await readFile(join(site,'leaf.svg'),'utf8');
assert.deepEqual(await readFile(join(site,'leaf.png')),await readFile(join(extension,'icons/leaf.png')));
assert.ok(mark.includes('d="M'));
assert.equal((await readFile(join(site,'favicon.svg'),'utf8')).match(/ d="([^"]+)"/)[1],mark.match(/ d="([^"]+)"/)[1]);

for (const dpr of [1,1.25,2]) {
  const context = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(),'ecopick-brand-')),{
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,channel:'chromium',headless:true,
    chromiumSandbox:true,deviceScaleFactor:dpr,viewport:{width:1024,height:720},
    args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--disable-sync','--no-first-run'],
  });
  try {
    context.setDefaultTimeout(6000);
    const worker=context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const page=context.pages()[0];
    const origin='https://ecopick.example';
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if (url.protocol==='chrome-extension:') return route.continue();
      if (url.href==='https://www.amazon.com/dp/ZZLIGHT003') return route.fulfill({contentType:'text/html',body:`
        <h1 id="productTitle">Soft white LED light bulb</h1>
        <section id="twister"><button data-asin="ZZLIGHT003" aria-checked="true">Variant</button></section>
        <table id="productDetails_detailBullets_sections1">
        <tr><th>ASIN</th><td>ZZLIGHT003</td></tr><tr><th>Brand</th><td>Example</td></tr>
        <tr><th>Item model number</th><td>M-001</td></tr>
        <tr><th>Wattage</th><td>9 W</td></tr><tr><th>Brightness</th><td>800 lm</td></tr></table>`});
      if (url.origin!==origin || url.pathname.startsWith('/api/')) return route.abort();
      return route.fulfill({path:join(site,url.pathname==='/'?'index.html':url.pathname)});
    });
    await page.goto(origin);
    const brand=page.locator('header .brand').first();
    await brand.waitFor();
    assert.match(await brand.locator('.brand-mark').evaluate(el=>getComputedStyle(el).backgroundImage),/leaf\.png/);
    assert.equal(await page.locator('link[rel="icon"]').count(),2);
    if (capture) await brand.screenshot({path:capture+'-web-'+dpr+'.png'});
    for (const name of ['records','side']) {
      await page.goto(new URL(name+'.html',worker.url()).href);
      const image=page.locator('header img');
      await image.evaluate(el=>el.decode());
      assert.equal(await image.getAttribute('src'),'icons/leaf.png');
      assert.equal(await image.evaluate(el=>el.naturalWidth),224);
      const box=await image.boundingBox();
      if (capture) await page.screenshot({path:capture+'-'+name+'-'+dpr+'.png',
        clip:{x:Math.max(0,box.x-16),y:Math.max(0,box.y-14),width:160,height:56}});
    }
    const size=16*dpr;
    const path=manifest.action.default_icon[size];
    assert.equal(path,manifest.icons[size]);
    const width=await page.evaluate(async file=>{
      const icon=new Image();
      icon.src=chrome.runtime.getURL(file);
      await icon.decode();
      return icon.naturalWidth;
    },path);
    assert.equal(width,size);
    await page.goto('https://www.amazon.com/dp/ZZLIGHT003');
    const cdp=await context.newCDPSession(page);
    const until=Date.now()+5000;
    let label;
    do {
      const {nodes}=await cdp.send('Accessibility.getFullAXTree');
      label=nodes.find(n=>n.role?.value==='button' && n.name?.value?.startsWith('EcoPick · LED bulb'));
      if (!label) await page.waitForTimeout(100);
    } while (!label && Date.now()<until);
    assert.ok(label);
    await page.waitForTimeout(400);
    if (capture) await page.screenshot({path:capture+'-trigger-'+dpr+'.png',clip:{x:930,y:208,width:94,height:98},animations:'disabled'});
    await page.mouse.click(995,257);
    await page.waitForTimeout(350);
    if (capture) await page.screenshot({path:capture+'-popup-'+dpr+'.png',clip:{x:644,y:214,width:380,height:150},animations:'disabled'});
    console.log('Web, extension and toolbar assets passed',dpr+'x');
  } finally {await context.close();}
}
