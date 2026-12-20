import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// Isolated Chrome profile and synthetic HTML only. API calls intercepted by chromium.mjs.
export async function checkDiscovery({context, page, session, worker, expectLabel, calls, visit}) {
  const queue = await context.newPage();
  queue.setDefaultTimeout(5000);
  queue.on('pageerror',error => console.error(error));
  await queue.goto(new URL('records.html',worker.url()).href);
  const auto = queue.getByRole('checkbox');
  await queue.waitForSelector('#auto:enabled');
  assert.equal(await auto.isChecked(),false);
  const cards = queue.locator('article');
  const rows = (asin,name,field,value) => `
    <h1 id="productTitle">${name}</h1>
    <section id="twister"><button data-asin="${asin}" aria-checked="true">Variant</button></section>
    <table id="productDetails_detailBullets_sections1">
    <tr><th>ASIN</th><td id="id">${asin}</td></tr>
    <tr><th>Brand</th><td>Example</td></tr>
    <tr><th>Item model number</th><td id="model">M-${asin}</td></tr>
    <tr><th>${field}</th><td>${value}</td></tr>
    <tr><th>Account</th><td>PRIVATE</td></tr></table>`;
  await visit('ZZLIGHT001',rows('ZZLIGHT001','LED light bulb','Wattage','8 W'));
  await expectLabel(/LED bulb/);
  await delay(1100);
  assert.equal(await cards.count(),0);
  // Locate closed-root controls by their accessible names.
  async function press(pattern) {
    const {nodes} = await session.send('Accessibility.getFullAXTree');
    const button = nodes.find(n => n.role?.value === 'button' && pattern.test(n.name?.value));
    assert.ok(button, String(pattern));
    await session.send('DOM.focus',{backendNodeId:button.backendDOMNodeId});
    await page.keyboard.press('Enter');
  }
  await press(/^EcoPick/);
  await press(/Save on this device/);
  await cards.first().waitFor({timeout:3000});
  assert.match(await cards.first().innerText(),/8 W/);
  await auto.check();
  await page.bringToFront();
  await page.locator('#twister button').evaluate(el => { el.dataset.asin = 'ZZLIGHT002'; });
  await expectLabel(/Check identity/);
  await delay(1150);
  assert.equal(await cards.count(),1);
  await page.locator('#id').evaluate(el => {
    el.textContent = 'ZZLIGHT002';
    document.querySelector('#model').textContent = 'New bulb';
  });
  await expectLabel(/LED bulb/);
  await cards.nth(1).waitFor({timeout:3500});
  await page.locator('#model').evaluate(el => { el.textContent = 'Wrong model'; });
  await delay(1300);
  assert.doesNotMatch(await queue.locator('main').innerText(),/Wrong model/);
  for (const [i,[name,field,value,expected]] of [
    ['Portable Monitor','Screen Size','24 Inches','Screen 24 in'],
    ['Refrigerator','Annual Energy Consumption','350 kWh','350 kWh/yr'],
    ['Washing machine','Capacity','4.5 cu ft','4.5 ft³'],
    ['Air purifier','Smoke CADR','200 CFM','200 cfm'],
    ['White copy paper, Letter, 20 lb, 92 Bright, 500 Sheets','Sheet Count','500','500 sheets'],
  ].entries()) {
    const asin = 'ZZSAMPLE0' + i;
    await visit(asin,rows(asin,name,field,value));
    await cards.filter({hasText:expected}).first().waitFor({timeout:4000});
  }
  assert.equal(await cards.count(),7);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'https://ecopick.carbontrackapp.com/api/v1/analyses');
  assert.doesNotMatch(calls[0][1],/PRIVATE|Example|model|brand/i);
  await auto.uncheck();
  await queue.reload();
  await queue.waitForSelector('#auto:enabled');
  assert.equal(await cards.count(),7);
  await queue.locator('select').selectOption('led-bulb');
  assert.equal(await cards.count(),2);
  await queue.getByRole('searchbox').fill('new bulb');
  assert.equal(await cards.count(),1);
  // Inspect the generated export without leaving a download on the machine.
  await queue.evaluate(() => {
    HTMLAnchorElement.prototype.click = function () {
      window.exported = fetch(this.href).then(response => response.json());
    };
  });
  await queue.getByRole('button',{name:'Export JSON'}).click();
  const exported = await queue.evaluate(() => window.exported);
  assert.equal(exported.length,1);
  assert.equal(exported[0].asin,'ZZLIGHT002');
  assert.equal(exported[0].status,'pending');
  const stored = await queue.evaluate(() => chrome.storage.local.get(null));
  assert.doesNotMatch(JSON.stringify(stored), /PRIVATE|Wrong model|https:|grade/);
  queue.once('dialog',dialog => dialog.accept());
  await queue.getByRole('button',{name:'Remove ZZLIGHT002'}).click();
  await cards.first().waitFor({state:'detached',timeout:3000});
  await page.bringToFront();
  await press(/^EcoPick/);
  await press(/Open side panel/);
  await delay(800);
  const contexts = await worker.evaluate(async()=> (await chrome.runtime.getContexts({})).map(c=>c.contextType));
  console.log('Extension contexts after native open',contexts);
  assert.ok(contexts.includes('SIDE_PANEL'));
  console.log('6 categories, manual and automatic save, variant delay, conflict, offline paper, filters, export, removal, privacy passed.');
}

// --cloud only. Use an isolated local Wrangler instance with the documented test-only review key.
export async function checkCloud({context,page,worker,expectLabel,calls,visit}) {
  const side = await context.newPage();
  side.setDefaultTimeout(7000);
  side.on('pageerror',error => console.error(error));
  await side.goto(new URL('side.html',worker.url()).href);
  const asin = 'ZZ' + String(Date.now()).slice(-8);
  await page.bringToFront();
  await visit(asin,`<h1 id="productTitle">Portable Monitor</h1>
    <table id="productDetails_detailBullets_sections1">
    <tr><th>ASIN</th><td>${asin}</td></tr><tr><th>Brand</th><td>Eco Test</td></tr>
    <tr><th>Model Number</th><td>M-123</td></tr><tr><th>Screen Size</th><td>27 Inches</td></tr></table>`);
  await expectLabel(/Monitor/);
  await side.getByText('No reviewed identity yet.').waitFor();
  assert.equal(calls.length,0);
  assert.match(await side.locator('#item').innerText(), /Screen 27 in/);
  const submit = side.locator('#submit');
  side.once('dialog',d=>d.dismiss());
  await submit.click();
  assert.equal(calls.length,0);
  side.once('dialog',d=>d.accept());
  await submit.click();
  await side.getByText(/Submitted · Pending review/).waitFor();
  assert.deepEqual(calls,[{asin,brand:'Eco Test',model:'M-123',barcode:'',category:'monitor',specs:{inches:27}}]);
  const admin = await context.newPage();
  admin.setDefaultTimeout(7000);
  await admin.goto('http://127.0.0.1:8791/review');
  await side.getByText(/Open a supported/).waitFor();
  await admin.locator('input[name=token]').fill('local-review-only-change-me');
  await admin.getByText('Open queue').click();
  const card = admin.locator('article').filter({hasText:asin});
  await card.locator('input').fill('Fixture only');
  await card.getByText('Verify identity').click();
  await card.waitFor({state:'detached'});
  await page.bringToFront();
  await side.getByText('Identity verified').waitFor();
  assert.equal(calls.length,1);
  side.once('dialog',d=>d.accept());
  await side.locator('#automatic').check();
  const second = 'ZY' + asin.slice(2);
  await page.locator('table').evaluate((el,id) => {
    el.querySelector('td').textContent = id;
    history.pushState({},'', '/dp/' + id);
  },second);
  await side.getByText(/Submitted · Pending review/).waitFor();
  assert.equal(calls.length,2);
  assert.equal(calls[1].asin,second);
  await side.locator('#automatic').uncheck();
  await page.locator('h1').evaluate(el=>{el.textContent='Unrelated item';});
  await side.getByText(/Open a supported/).waitFor();
  console.log('Toolbar behavior, side document, opt-in, D1 queue, review UI, reuse, tab and product changes passed.');
}
