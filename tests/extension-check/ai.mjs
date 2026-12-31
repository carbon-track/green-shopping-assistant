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
    const requests = [], uploads = [], polls = [];
    const keyboard = 'B0DCVPGB9N';
    const base = preview ? 'http://127.0.0.1:8791/api/v1/' : 'https://ecopick.carbontrackapp.com/api/v1/';
    const visit = n=>page.goto('https://www.amazon.com/dp/ZZLIGHT00'+n);
    await context.route('**/*',async route=>{
      const req = route.request();
      const url = req.url();
      if (url.startsWith('chrome-extension://')) return route.continue();
      if (url.startsWith('https://www.amazon.com/dp/')) {
        const asin = url.slice(-10);
        if (asin==='ZZEXTRA001' || asin==='ZZEXTRA002') {
          const keys=asin.endsWith('2');
          return route.fulfill({contentType:'text/html',body:`
            <nav id="wayfinding-breadcrumbs_feature_div"><a>Private parent</a>
            <a>${keys?'Gaming Keyboards':'Garden Tools'}</a></nav>
            <h1 id="productTitle">${keys?'Acme K80':'Beechwood garden dibber'}</h1>
            <input type="hidden" id="ASIN" name="ASIN" value="${asin}">
            <table id="productDetails_detailBullets_sections1"><tr><th>Brand</th><td>Acme</td></tr>
            <tr><th>Model</th><td>K80</td></tr><tr><th>Account</th><td>PRIVATE</td></tr></table>`});
        }
        if (asin===keyboard) return route.fulfill({contentType:'text/html',body:`
          <h1 id="productTitle">Keychron K2 HE Wireless Magnetic Hall Effect Custom Keyboard 75% Layout</h1>
          <section id="twister"><button data-asin="${asin}" aria-checked="true">Black</button></section>
          <table id="productDetails_detailBullets_sections1">
          <tr><th>ASIN</th><td>${asin}</td></tr><tr><th>Brand</th><td>Keychron</td></tr>
          <tr><th>Model Name</th><td>K2 HE</td></tr><tr><th>Account</th><td>PRIVATE</td></tr></table>`});
        const pods = asin.endsWith('9');
        return route.fulfill({contentType:'text/html',body:`
          <h1 id="productTitle">${pods?'Apple AirPods Pro 3 Wireless Earbuds':'Soft white LED light bulb'}</h1>
          <section id="twister"><button data-asin="${asin}" aria-checked="true">Variant</button></section>
          <table id="productDetails_detailBullets_sections1">
          <tr><th>ASIN</th><td>${asin}</td></tr><tr><th>Brand</th><td>${pods?'Apple':'Example'}</td></tr>
          <tr><th>Item model number</th><td>${pods?'MFHP4LL/A':'M-001'}</td></tr>
          ${pods ? '<tr><th>Color</th><td>White</td></tr>' : '<tr><th>Wattage</th><td>9 W</td></tr>'}
          <tr><th>Account</th><td>PRIVATE</td></tr></table>`});
      }
      if (!url.startsWith(base)) return route.abort();
      const {asin} = req.postDataJSON();
      if (url===base+'matches') {
        if (asin.endsWith('5')) return route.fulfill({status:503,json:{}});
        const match = asin.endsWith('4') ? {asin,category:'led-bulb',brand:'Example',model:'M-001',barcode:'',energy:null} : null;
        return route.fulfill({json:{match}});
      }
      if (url===base+'ai/analysis/status') {
        polls.push({asin,client:await req.headerValue('x-ecopick-client'),body:req.postData()});
        if (asin!==keyboard) return route.fulfill({status:410,json:{error:{code:'analysis-ended'}}});
        if (polls.length===1) return route.fulfill({status:202,json:{pending:true}});
        return route.fulfill({headers:{'X-EcoPick-Limit':'30','X-EcoPick-Remaining':'28'},json:{advice:{
          insight:'The listing doesn’t specify keyboard battery access.',
          check:'Does the service manual show how to replace the battery?',
          compare:'Compare the availability of spare switches for similar keyboards.'},
          generated:'2026-12-28T12:00:00Z',cached:true}});
      }
      if (url===base+'ai/analysis') {
        requests.push({asin,client:await req.headerValue('x-ecopick-client'),body:req.postData(),origin:await req.headerValue('origin'),auto:await req.headerValue('x-ecopick-auto')});
        if (asin==='ZZEXTRA001') return route.fulfill({json:{suggestedCategory:'Garden dibbers',advice:{
          insight:'The title mentions wood but does not specify its origin.',
          check:'Look for the wood source on the packaging.',
          compare:'Compare tools with replaceable handles.'},generated:'2026-12-28T12:00:00Z',cached:false}});
        if (asin===keyboard || asin.endsWith('0')) return route.fulfill({status:409,json:{error:{code:'busy'}}});
        if (asin.endsWith('6')) return route.fulfill({status:429,headers:{'X-EcoPick-Limit':'30','X-EcoPick-Remaining':'0'},json:{error:{code:'budget'}}});
        if (asin.endsWith('7') && requests.at(-1).auto) return route.fulfill({json:{skipped:'source'}});
        if (asin.endsWith('8')) return route.fulfill({status:503,json:{error:{code:'ai-disabled'}}});
        if (asin.endsWith('2')) await delay(1200);
        return route.fulfill({headers:{'X-EcoPick-Limit':'30','X-EcoPick-Remaining':'29'},json:{advice:{insight:'The bulb draws 9 W during use.',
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
    const toggle = side.locator('#auto-ai');
    await side.locator('#ai h3').waitFor();
    assert.match(await side.locator('#ai h3').innerText(),/AI analysis/);
    assert.equal((await side.locator('#ai-quota').textContent()).includes('Local preview'),preview);
    assert.equal(await toggle.isChecked(),true);
    assert.equal(requests.length,1);
    assert.equal(requests[0].auto,'1');
    assert.match(requests[0].client,/^[a-f0-9-]{36}$/);
    assert.doesNotMatch(requests[0].body,/PRIVATE|Soft white|amazon.com/);
    assert.equal(requests[0].origin,new URL(worker.url()).protocol+'//'+new URL(worker.url()).host);
    assert.equal(await side.locator('#automatic').isChecked(),false);
    assert.deepEqual(uploads,[]);
    assert.match(await side.locator('#ai-quota').textContent(),/29 of 30/);
    await side.locator('#settings').evaluate(el=>el.open=true);
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-'+(preview?'preview':'standard')+'.png',fullPage:true,animations:'disabled'});
    await visit(2);
    await side.getByText(/Pico is analyzing/).waitFor();
    await side.locator('#ai .pico[data-pose=loading]').waitFor();
    await visit(3);
    await side.locator('.ai-off').evaluate(el=>el.click());
    await side.waitForFunction(async()=>(await chrome.storage.local.get('ecopick-auto-ai'))['ecopick-auto-ai']===false);
    await side.reload();
    await page.bringToFront();
    await button.waitFor();
    await delay(2300);
    assert.equal(await toggle.isChecked(),false);
    assert.equal(requests.length,2);
    assert.equal(await button.innerText(),'Analyze with AI');
    side.once('dialog',d=>d.dismiss());
    await button.evaluate(el=>el.click());
    assert.equal(requests.length,2);
    side.on('dialog',d=>d.accept());
    await button.evaluate(el=>el.click());
    await side.locator('#ai h3').waitFor();
    assert.equal(requests.length,3);
    assert.equal(requests.at(-1).auto,null);
    assert.equal(requests.at(-1).client,requests[0].client);
    await side.evaluate(async()=>chrome.storage.local.set({'ecopick-ai-daily-client':{day:'2020-01-01',token:'11111111-1111-4111-8111-111111111111'}}));
    await toggle.evaluate(el=>el.click());
    for (const [n,hint] of [[6,/Daily AI limit/],[7,/Matching source found/],[8,/AI analysis is unavailable/]]) {
      await visit(n);
      await side.getByText(hint).waitFor();
      if (n===6) assert.match(await side.locator('#ai-quota').textContent(),/0 of 30/);
      if (n===7) {
        assert.equal(await button.innerText(),'Analyze with AI');
        await button.evaluate(el=>el.click());
        await side.locator('#ai h3').waitFor();
        assert.equal(requests.at(-1).auto,null);
      }
    }
    assert.notEqual(requests.at(-1).client,requests[0].client);
    assert.equal(requests.at(-1).client,requests.at(-2).client);
    assert.deepEqual(uploads,[]);
    await visit(4);
    await side.getByText('Identity verified').waitFor();
    assert.match(await side.locator('#ai').innerText(),/already reviewed/);
    assert.ok(await button.isHidden());
    await visit(5);
    await side.getByText('Cloud lookup unavailable.').waitFor();
    assert.ok(await button.isHidden());
    assert.match(await side.locator('#ai').innerText(),preview?/8791/:/lookup unavailable/);
    assert.equal(requests.length,7);
    await visit(9);
    await side.getByText(/Source found · Automatic analysis skipped/).waitFor();
    await toggle.evaluate(el=>el.click());
    await toggle.evaluate(el=>el.click());
    await delay(2300);
    assert.equal(await toggle.isChecked(),true);
    assert.equal(requests.length,7);
    assert.equal(await button.innerText(),'Analyze with AI');
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-pods.png',animations:'disabled'});
    await button.evaluate(el=>el.click());
    await side.locator('#ai h3').waitFor();
    assert.equal(requests.length,8);
    assert.equal(requests.at(-1).auto,null);
    await page.goto('https://www.amazon.com/dp/'+keyboard);
    await side.locator('#item').getByText(/Computer keyboard/).waitFor();
    await side.getByText(/Waiting for Pico/).waitFor();
    assert.equal(await button.count(),0);
    assert.equal(await side.locator('.pico').count(),1);
    assert.equal(await side.locator('#ai .pico-dots circle').count(),3);
    assert.ok(await side.locator('.ai-working').evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.animationName==='ai-sway')));
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-waiting.png'});
    await side.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await side.locator('.ai-working').evaluate(el=>el.getAnimations({subtree:true}).length),0);
    await side.emulateMedia({reducedMotion:'no-preference'});
    await side.locator('#ai').getByText(/keyboard battery access/).waitFor();
    assert.equal(await side.locator('.ai-working').count(),0);
    assert.equal(await side.locator('.pico').count(),1);
    assert.match(await side.locator('#ai-quota').textContent(),/28 of 30/);
    assert.equal(polls.length,2);
    assert.ok(polls.every(p=>p.body===requests.at(-1).body && p.client===requests.at(-1).client));
    assert.equal(requests.length,9);
    assert.equal(requests.at(-1).auto,'1');
    assert.deepEqual(JSON.parse(requests.at(-1).body),{
      asin:keyboard,category:'keyboard',brand:'Keychron',model:'K2 HE',barcode:'',specs:{},
    });
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-keyboard.png',animations:'disabled'});
    assert.deepEqual(uploads,[]);
    await page.goto('https://www.amazon.com/dp/ZZEXTRA002');
    await side.locator('#item').getByText(/Computer keyboard/).waitFor();
    await side.locator('#ai h3').waitFor();
    assert.equal(JSON.parse(requests.at(-1).body).category,'keyboard');
    await page.goto('https://www.amazon.com/dp/ZZEXTRA001');
    await side.locator('#ai').getByText(/Suggested category · Garden dibbers/).waitFor();
    assert.equal(requests.length,11);
    assert.equal(requests.at(-1).auto,'1');
    assert.deepEqual(JSON.parse(requests.at(-1).body),{asin:'ZZEXTRA001',category:'unknown',
      title:'Beechwood garden dibber',breadcrumb:'Garden Tools'});
    assert.equal(await side.locator('.score').count(),0);
    assert.equal(await side.locator('#local').isVisible(),false);
    assert.deepEqual(uploads,[]);
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-general.png',animations:'disabled'});
    await side.locator('#automatic').evaluate(el=>el.click());
    await side.getByText(/Submitted · Pending review/).waitFor();
    assert.deepEqual(uploads,['ZZEXTRA001']);
    await page.locator('h1').evaluate(el=>el.textContent='Garden dibber customer@example.com');
    await side.getByText(/without contact details/).waitFor();
    assert.equal(await side.locator('#ai').isVisible(),false);
    assert.equal(requests.length,11);
    await side.locator('#automatic').evaluate(el=>el.click());
    await visit(0);
    await side.getByText(/Waiting for Pico/).waitFor();
    await toggle.evaluate(el=>el.click());
    await button.waitFor();
    await delay(1200);
    assert.equal(polls.length,2);
    assert.equal(await button.innerText(),'Analyze with AI');
    await button.evaluate(el=>el.click());
    await side.getByText(/ended without a result/).waitFor();
    assert.equal(polls.length,3);
    assert.equal(await button.innerText(),'Retry AI analysis');
    assert.equal(requests.length,13);
    console.log(preview?'Preview checks passed':'Standard checks passed');
  } finally { await context.close(); }
}
