// Optional Chromium integration check. Local fixtures by default. Only --live reads Amazon.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const cloud = process.argv.includes('--cloud');
const discovery = process.argv.includes('--discovery');
assert.ok(process.argv.length <= 3 && process.argv.slice(2).every(arg => ['--live','--discovery','--cloud'].includes(arg)));
const extension = fileURLToPath(new URL(discovery ? '../../dist/extension' : '../../dist/extension-preview', import.meta.url));
const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'));
assert.deepEqual(manifest.host_permissions, [discovery ? 'https://ecopick.carbontrackapp.com/*' : 'http://127.0.0.1/*']);
const extensions = discovery
  ? [extension, fileURLToPath(new URL('companion/',import.meta.url))].join(',')
  : extension;
const profile = await mkdtemp(join(tmpdir(), 'ecopick-chromium-'));
const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  channel: 'chromium', headless: true, chromiumSandbox: true, acceptDownloads: false,
  args: ['--disable-extensions-except=' + extensions, '--load-extension=' + extensions, '--disable-sync', '--no-first-run'],
});

const snapshotUrl = 'http://127.0.0.1:8792/api/extension-air';
const paperUrl = 'http://127.0.0.1:8791/api/v1/analyses';
const local = [];
const calls = [];
let online = false;
let activeURL = '';
let fixture = '';
let blockReason = '';
let publicReads = 0;
async function run() {
  const page = context.pages()[0] ?? await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send('Accessibility.enable');
  // The real extension uses a closed shadow root. Read its accessibility tree.
  async function label() {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    return nodes.find(n => n.role?.value === 'button' && /^EcoPick( ·|$)/.test(n.name?.value))?.name.value ?? '';
  }
  async function expectLabel(pattern) {
    const until = Date.now() + 8000;
    let actual;
    do {
      actual = await label();
      if (pattern.test(actual)) return actual;
      await delay(80);
    } while (Date.now() < until);
    assert.match(actual,pattern);
  }
  context.on('response', response => {
    if ([snapshotUrl,paperUrl].includes(response.url())) local.push([response.request().method(),response.status()]);
  });
  await context.route('**/*', async route => {
    const req = route.request();
    const url = req.url();
    if (cloud && url.startsWith('http://127.0.0.1:8791/')) {
      if (url.endsWith('/submissions') && url.includes('/v1/submissions')) calls.push(JSON.parse(req.postData()));
      return route.continue();
    }
    if ((discovery || cloud) && url.startsWith('chrome-extension://')) return route.continue();
    if (discovery && url === 'https://ecopick.carbontrackapp.com/api/v1/matches') {
      assert.deepEqual(Object.keys(req.postDataJSON()),['asin']);
      if (req.postDataJSON().asin === 'ZZEPA00004') return route.fulfill({json:{match:{
        asin:'ZZEPA00004',category:'bath-faucet',brand:'Moen',model:'84216',barcode:'',energy:null,
        evidence:[{kind:'watersense',tier:'certification',url:'https://certificate.example/faucet',checkedAt:new Date().toISOString()}],
      }}});
      if (req.postDataJSON().asin === 'ZZCLAIM001') return route.fulfill({json:{match:{
        asin:'ZZCLAIM001',category:'t-shirt',brand:'Example',model:'Trail Tee',barcode:'',energy:null,
        evidence:[{kind:'recycled-polyester',percent:80,tier:'manufacturer',
          url:'https://brand.example/trail-tee',checkedAt:new Date().toISOString()}],
      }}});
      if (req.postDataJSON().asin === 'ZZAIR00001') return route.fulfill({json:{match:{
        asin:'ZZAIR00001',category:'air-cleaner',brand:'Example',model:'M-ZZAIR00001',barcode:'689122023021',
        energy:{id:'12345',dataset:'gaa3-swy6',updated:'2026-12-25',metrics:['193 kWh/year'],air:{pm25:283,ief:8.4}},
      }}});
      return route.fulfill({json:{match:null}});
    }
    if (discovery && req.serviceWorker()) {
      calls.push([url,req.postData()]);
      if (url.endsWith('/analyses') && req.postDataJSON().asin === 'ZZPAPER001') {
        return route.fulfill({ json:{asin:'ZZPAPER001',marketplace:'amazon-us',state:'rated',
          rating:{profileName:'Copy Paper Materials & Packaging Rating',profileVersion:'1.0.0',
            score:{min:36,max:46},grade:'C',upperGrade:'B',provisional:false},recommendations:[]} });
      }
      return route.fulfill({status:503,body:'Unavailable'});
    }
    if (req.serviceWorker()) {
      if ((url === snapshotUrl && req.method() === 'GET' && !req.postData()) ||
          (!online && url === paperUrl && req.method() === 'POST')) return route.continue();
      return route.abort();
    }
    if (url !== activeURL || !req.isNavigationRequest() || req.frame() !== page.mainFrame() || req.method() !== 'GET') {
      return route.abort();
    }
    if (!online) return route.fulfill({ contentType:'text/html', body:fixture });
    // Only the exact guest product document. No redirects, credentials, subresources or page scripts.
    activeURL = '';
    publicReads++;
    try {
      const response = await route.fetch({ maxRedirects:0, timeout:15000, headers:{cookie:'',authorization:''} });
      if (response.status() !== 200) blockReason = 'HTTP ' + response.status();
      else {
        const html = await response.text();
        if (!/id=["']productTitle["']/.test(html)) blockReason = 'product details unavailable';
        else return route.fulfill({status:200, headers:{
          'content-type':'text/html; charset=utf-8', 'cache-control':'no-store',
          'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'",
        }, body:html});
      }
    } catch { blockReason = 'public request unavailable'; }
    return route.fulfill({ contentType:'text/plain', body:'No product document.' });
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker',{timeout:10000});
  assert.ok(worker.url().startsWith('chrome-extension://') && worker.url().endsWith('/background.js'));
  console.log('Chromium', context.browser()?.version(), 'MV3 worker ready');
  assert.equal(await worker.evaluate(async () => (await chrome.sidePanel.getPanelBehavior()).openPanelOnActionClick),true);
  if (discovery || cloud) {
    const { checkDiscovery, checkCloud } = await import('./discovery.mjs');
    await (cloud ? checkCloud : checkDiscovery)({context, page, session, worker, expectLabel, calls,
      async visit(asin, html, path = '/dp/') {
        fixture = html;
        activeURL = 'https://www.amazon.com' + path + asin;
        await page.goto(activeURL);
      },
    });
    return;
  }

  const html = await readFile(new URL('index.html',import.meta.url),'utf8');
  fixture = html.replace('<script src="./replay.js"></script>', '');
  activeURL = 'https://www.amazon.com/dp/ZZCLEAN001';
  await page.goto(activeURL);
  console.log('Fixture Blueair', await expectLabel(/193 kWh\/year/));
  // Only the synthetic fixture is changed. The live branch never interacts with page controls.
  await page.locator('#packs').evaluate(el => { el.textContent = '2'; });
  console.log('Fixture two-pack', await expectLabel(/Check identity/));
  await page.locator('#packs').evaluate(el => { el.textContent = '1'; });
  await expectLabel(/193 kWh\/year/);
  await page.locator('#twister').evaluate(el => {
    for (const button of el.querySelectorAll('button')) button.setAttribute('aria-checked', String(button.dataset.asin === 'ZZCLEAN002'));
  });
  console.log('Fixture old details', await expectLabel(/Check identity/));
  await page.locator('table').evaluate(el => {
    for (const [id,value] of Object.entries({asin:'ZZCLEAN002',brand:'LEVOIT',model:'Core 400S',upc:'810043373685'})) {
      el.querySelector('#'+id).textContent = value;
    }
  });
  console.log('Fixture LEVOIT', await expectLabel(/237 kWh\/year/));
  await page.locator('#upc').evaluate(el => { el.textContent = ''; });
  console.log('Fixture missing UPC', await expectLabel(/Check identity/));
  await page.locator('#upc').evaluate(el => { el.textContent = '810043373685'; });
  await expectLabel(/237 kWh\/year/);
  await page.locator('table').evaluate(el => {
    for (const [id,value] of Object.entries({brand:'Midea',model:'KJ500G-L1',upc:'074000709430'})) {
      el.querySelector('#'+id).textContent = value;
    }
  });
  console.log('Fixture shared UPC', await expectLabel(/Check identity/));
  await page.locator('table').evaluate(el => {
    el.querySelector('#brand').textContent = 'LEVOIT';
    el.querySelector('#model').textContent = 'Core 400S';
    el.querySelector('#upc').textContent = '810043373685';
  });
  console.log('Fixture restored', await expectLabel(/237 kWh\/year/));
  fixture = '<h1 id="productTitle">White Copy Paper, 8.5 x 11, 20 lb, 92 Brightness, 5000 Sheets</h1>';
  activeURL = 'https://www.amazon.com/dp/B00154Z0L4';
  await page.goto(activeURL);
  await expectLabel(/^EcoPick · Copy paper$/);
  const {nodes} = await session.send('Accessibility.getFullAXTree');
  const leaf = nodes.find(n => n.role?.value === 'button' && n.name?.value === 'EcoPick · Copy paper');
  await session.send('DOM.focus',{backendNodeId:leaf.backendDOMNodeId});
  await page.keyboard.press('Enter');
  const until = Date.now() + 8000;
  while (true) {
    const result = await session.send('Accessibility.getFullAXTree');
    if (result.nodes.some(n => n.role?.value === 'StaticText' && n.name.value === 'C')) break;
    assert.ok(Date.now() < until, 'Expected Boise grade C inside the open card');
    await delay(80);
  }
  console.log('Fixture Boise grade C on click');
  assert.ok(local.some(([method, status]) => method === 'GET' && status === 200));
  assert.ok(local.some(([method, status]) => method === 'POST' && status === 200));
  if (process.argv.includes('--live')) {
    online = true;
    for (const asin of ['B0BN2LZ9JH','B08KPJCDN6','B08R794ZMX']) {
      activeURL = 'https://www.amazon.com/dp/' + asin;
      await page.goto(activeURL,{timeout:22000,waitUntil:'domcontentloaded'});
      if (blockReason) { console.log('Live',asin,blockReason,'stopped'); break; }
      if (!await page.locator('#productTitle').count()) { console.log('Live',asin,'no title, stopped'); break; }
      const match = await expectLabel(/EcoPick · /).catch(()=>'No result');
      console.log('Live',asin,match);
    }
  }
  console.log('Public GET count', publicReads, 'local service responses',local);
}

try {
  await run();
} finally {
  await context.close();
}
