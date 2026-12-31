import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

// Isolated Chrome profile and synthetic HTML only. API calls intercepted by chromium.mjs.
export async function checkDiscovery({context, page, session, worker, expectLabel, calls, visit}) {
  const leafY = 257; // 720px viewport, 230px top + half of the 54px leaf.
  async function capturePopup(name) {
    if (!process.env.ECOPICK_CAPTURE) return;
    const {width,height} = page.viewportSize();
    const top = Math.floor(Math.min(height * .32,252)) - 12;
    await page.screenshot({path:process.env.ECOPICK_CAPTURE+'-'+name+'.png',animations:'disabled',
      clip:{x:width-378,y:top,width:378,height:Math.min(height-top,610)}});
  }
  // Verify both the visible dot and the equivalent screen-reader hint.
  async function expectNotice(expected) {
    const until = Date.now()+3000;
    do {
      const {nodes} = await session.send('Accessibility.getFullAXTree');
      const trigger = nodes.find(n=>n.role?.value==='button' && /^EcoPick · /.test(n.name?.value));
      if (trigger && (trigger.description?.value==='New analysis available')===expected) {
        const {node} = await session.send('DOM.describeNode',{backendNodeId:trigger.backendDOMNodeId});
        assert.equal(node.attributes.includes('data-unread'),expected,trigger.name.value);
        return;
      }
      await delay(60);
    } while (Date.now()<until);
    assert.fail('Expected unread notice '+expected+' at '+page.url());
  }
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
  await page.bringToFront();
  await visit('ZZOTHER001',rows('ZZOTHER001','LED light bulb','Wattage','8 W'));
  await expectLabel(/LED bulb/);
  await expectNotice(false); // Wattage alone cannot establish efficacy.
  const other = page.getByRole('button',{name:'Other tips'});
  await other.click({timeout:4000});
  await page.locator('iframe[title="Other shopping preview"]').waitFor({timeout:3000});
  await delay(300);
  const target = await page.evaluate(y => document.elementFromPoint(innerWidth - 30,y)?.tagName,leafY);
  await page.mouse.click(1250,leafY);
  await delay(300);
  const previewOpen = async () => (await session.send('Accessibility.getFullAXTree')).nodes
    .some(n => n.role?.value === 'dialog' && n.name?.value === 'EcoPick');
  assert.ok(await previewOpen(), 'First click after other shopping preview must open EcoPick. Hit target: ' + target);
  // Click the visible strip of the other frame above the EcoPick card.
  await page.mouse.click(1080,150);
  await delay(100);
  assert.equal(await previewOpen(),false);
  await page.mouse.click(1250,leafY);
  assert.ok(await previewOpen());
  await other.click();
  assert.equal(await previewOpen(),false);
  await page.mouse.click(1250,leafY);
  assert.ok(await previewOpen());
  await page.keyboard.press('Escape');
  assert.equal(await previewOpen(),false);
  console.log('Other shopping widget → EcoPick → other widget → EcoPick passed.');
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
  await page.bringToFront();
  await press(/^EcoPick/);
  await delay(300);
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
  const light = rows('ZZLIGHT003','Soft white LED light bulb','Wattage','9 W')
    .replace('</table>', '<tr><th>Brightness</th><td id="lumens">800 lm</td></tr></table><input id="search">');
  await visit('ZZLIGHT003',light);
  await page.locator('#search').focus();
  const leaf = /^EcoPick · LED bulb$/;
  await expectLabel(leaf);
  const text = async () => (await session.send('Accessibility.getFullAXTree')).nodes
    .filter(n => n.role?.value === 'StaticText').map(n => n.name.value).join(' ');
  await delay(1100);
  assert.doesNotMatch(await text(),/LED efficacy estimate|~D/);
  assert.equal(await page.evaluate(() => document.activeElement.id),'search');
  async function assertLeafTop(expected) {
    const {nodes} = await session.send('Accessibility.getFullAXTree');
    const trigger = nodes.find(n => n.role?.value === 'button' && leaf.test(n.name.value));
    const {model} = await session.send('DOM.getBoxModel',{backendNodeId:trigger.backendDOMNodeId});
    assert.ok(Math.abs(model.border[1] - expected) < 1, 'Leaf top ' + model.border[1] + ', expected ' + expected);
  }
  for (const [height,expected] of [[600,192],[900,252],[720,230.4]]) {
    await page.setViewportSize({width:1280,height});
    await delay(120);
    await assertLeafTop(expected);
  }
  if (process.env.ECOPICK_CAPTURE) await page.screenshot({path:process.env.ECOPICK_CAPTURE + '-leaf.png',clip:{x:1130,y:leafY - 70,width:150,height:140}});
  await expectNotice(true);
  await page.mouse.move(1258,leafY);
  await delay(380);
  if (process.env.ECOPICK_CAPTURE) await page.screenshot({path:process.env.ECOPICK_CAPTURE + '-hover.png',clip:{x:1130,y:leafY - 70,width:150,height:140}});
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  await expectNotice(true); // Hover keeps the notice.
  await page.mouse.click(1230,leafY);
  await delay(300);
  assert.match(await text(),/LED efficacy estimate.*42.*88.9 lm\/W/);
  await capturePopup('card');
  assert.doesNotMatch(await text(),/Could not open|Side panel not connected/);
  assert.equal(await worker.evaluate(async () => (await chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']})).length),0);
  await press(/^Settings$/);
  assert.match(await text(),/Privacy/);
  await capturePopup('settings-popup');
  await press(/^Settings$/);
  await page.mouse.click(1230,leafY);
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  await expectNotice(false); // Reading the popup dismisses it.
  await page.locator('#lumens').evaluate(el => { el.textContent = '1440 lm'; });
  await delay(180);
  await expectLabel(leaf);
  await expectNotice(false);
  assert.doesNotMatch(await text(),/LED efficacy estimate|~A/);
  await press(leaf);
  await delay(220);
  assert.match(await text(),/LED efficacy estimate.*76.*160 lm\/W/);
  await page.locator('#twister button').evaluate(el => { el.dataset.asin = 'ZZLIGHT004'; });
  await expectLabel(/Check identity/);
  await expectNotice(false);
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  await page.locator('#id').evaluate(el => { el.textContent = 'ZZLIGHT004'; });
  await expectLabel(leaf);
  await expectNotice(true); // New ASIN with matching specs.
  await delay(1100);
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  await page.mouse.move(1258,leafY);
  await delay(250);
  await page.mouse.move(1269,leafY);
  await page.mouse.down();
  await page.mouse.move(1269,380);
  await page.mouse.up();
  await delay(300);
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  await page.setViewportSize({width:1280,height:900});
  await delay(120);
  await assertLeafTop(353.4);
  await page.setViewportSize({width:1280,height:720});
  await delay(120);
  await page.mouse.click(1230,380);
  await delay(220);
  assert.match(await text(),/LED efficacy estimate/);
  await page.keyboard.press('Escape');
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  await page.mouse.move(400,200);
  await visit('ZZLIGHT003',light);
  await expectLabel(leaf);
  const faucet = rows('ZZEPA00001','Moen bathroom faucet','Maximum Flow Rate','1.2 gpm')
    .replace('Example','Moen').replace('M-ZZEPA00001','84216');
  const detergent = rows('ZZEPA00002','Laundry detergent sheets, EPA Safer Choice','UPC','749174095367')
    .replace('Example','ECOS').replace('M-ZZEPA00002','Magnolia Lily');
  const productImage = 'https://m.media-amazon.com/images/I/TEST-Earbuds._AC_SX480_.jpg';
  const airpods = rows('ZZPODS0001','Apple AirPods Pro 3 Wireless Earbuds with Active Noise Cancellation, Live Translation, Heart Rate Sensing, Hearing Aid Feature, Bluetooth Headphones, Spatial Audio, USB-C Charging','Color','White')
    .replace('Example','Apple').replace('M-ZZPODS0001','MFHP4LL/A')
    + '<img id="landingImage" src="'+productImage+'">';
  const beatsImage = 'https://m.media-amazon.com/images/I/TEST-Sand._AC_SX679_.jpg';
  const thumb = beatsImage.replace('SX679','SX48');
  const restricted = beatsImage.replace('SX679','SX580');
  const black = beatsImage.replace('Sand','Black');
  const beats = rows('B0DT2H17F6','Beats Powerbeats Pro 2 Earbuds, HR Monitor, 45H Battery - Quick Sand','Color','Quick Sand')
    .replace('Example','Beats')
    + `<aside><img src="${productImage}"></aside>
       <div id="main-image-container">
         <div style="display:none"><img src="${black}"></div>
         <div class="image item selected"><img id="hero" aria-hidden="true" src="${beatsImage}?tracking=123"></div>
       </div>
       <div id="altImages"><span class="a-button-selected"><img src="${thumb}"></span></div>`;
  // This is a synthetic illustration, served only to the local browser fixture.
  await context.route(url=>[productImage,beatsImage,thumb,black].includes(url.origin+url.pathname) || url.href===restricted+'?tracking=123',route=>route.fulfill({contentType:'image/svg+xml',body:`
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <defs><linearGradient id="g" x2=".45" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#ebeef1"/><stop offset="1" stop-color="#bac1c9"/></linearGradient>
      <g id="bud" stroke="#a7afb7" stroke-width="2" fill="url(#g)">
      <rect x="27" y="33" width="16" height="58" rx="8"/><ellipse cx="44" cy="34" rx="15" ry="13"/>
      <ellipse cx="26" cy="35" rx="18" ry="20"/><rect x="14" y="26" width="12" height="7" rx="3" fill="#20272d"/></g></defs>
      <rect x="10" y="46" width="108" height="70" rx="28" fill="url(#g)" stroke="#bfc5cd" stroke-width="2"/>
      <use href="#bud"/><use href="#bud" transform="translate(128) scale(-1 1)"/>
      <path d="M10 68h108v23q0 25-28 25H38Q10 116 10 91Z" fill="url(#g)" stroke="#b3bbc5" stroke-width="2"/>
      <circle cx="64" cy="86" r="3" fill="#2f7851"/>
    </svg>`}));
  const side = await context.newPage();
  await side.goto(new URL('side.html',worker.url()).href);
  await page.bringToFront();
  await side.setViewportSize({width:340,height:760});
  await side.getByText('LED efficacy estimate').waitFor({timeout:4000});
  assert.match(await side.locator('#analysis').innerText(),/42.*100/);
  await side.locator('.score-method summary').click();
  assert.equal(await side.locator('.grade-scale [aria-current] dt').innerText(),'D');
  assert.deepEqual(await side.locator('.grade-scale dd').allTextContents(),['≥160','≥135','≥110','≥85','<85']);
  await side.locator('.score-method summary').click();
  const appearance = side.locator('.appearance select');
  assert.equal(await appearance.inputValue(),'pico');
  assert.equal(await side.locator('.score .pico').getAttribute('data-pose'),'worry');
  await side.locator('#settings').evaluate(el=>el.open=true);
  await appearance.selectOption('balanced');
  assert.equal(await side.locator('.scenery .pico').getAttribute('data-pose'),'worry');
  await appearance.selectOption('nature');
  assert.equal(await side.locator('.pico').count(),0);
  assert.ok(await side.locator('.hills').isVisible());
  await appearance.selectOption('pico');
  for (const [lumens,pose] of [[1440,'joy'],[1300,'smile'],[1000,'wilt'],[500,'ash'],[800,'worry']]) {
    await page.locator('#lumens').evaluate((node,n)=>node.textContent=n+' lm',lumens);
    await side.locator('.score .pico[data-pose="'+pose+'"]').waitFor({timeout:3000});
  }
  await appearance.selectOption('balanced');
  await side.locator('#settings').evaluate(el=>el.open=false);
  assert.doesNotMatch(await text(),/LED efficacy estimate/);
  assert.equal((await session.send('Accessibility.getFullAXTree')).nodes.some(n => n.role?.value === 'button' && /^EcoPick/.test(n.name?.value)),false);
  if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE + '-side.png',fullPage:true,animations:'disabled'});
  await visit('ZZPODS0001',airpods);
  const photo = side.locator('#item img');
  const coverage = side.locator('.coverage-head b');
  const phone16 = rows('ZZPHONE016','Apple iPhone 16','Storage Capacity','128 GB')
    .replace('Example','Apple').replace('M-ZZPHONE016','A3081');
  await side.getByText('Apple AirPods Pro 3',{exact:true}).waitFor({timeout:4000});
  await side.waitForFunction(()=>document.querySelector('#item img')?.naturalWidth===128,null,{timeout:4000});
  assert.equal(await photo.getAttribute('src'),productImage);
  assert.equal(await photo.getAttribute('referrerpolicy'),'no-referrer');
  assert.match(await side.locator('#item').innerText(),/MFHP4LL\/A/);
  assert.match(await side.locator('#analysis').innerText(),/40%[\s\S]*13 kg CO₂e/);
  assert.equal(await side.locator('.score').count(),0);
  assert.equal(await side.locator('.repair-scale figcaption b').innerText(),'0/10');
  assert.equal(await side.locator('.repair-scale div i').count(),10);
  assert.equal(await coverage.innerText(),'65%');
  const meter = side.getByRole('meter',{name:'Evidence coverage'});
  assert.equal(await meter.getAttribute('aria-valuenow'),'65');
  assert.equal(await meter.locator('span').count(),1);
  assert.equal(await meter.evaluate(el=>Math.round(100*el.firstElementChild.getBoundingClientRect().width/el.getBoundingClientRect().width)),65);
  assert.match(await side.locator('.profile-method').textContent(),/Carbon 25% \+ Repair 25% \+ Materials 15% = 65%/);
  assert.equal(await side.locator('.radar circle').count(),3);
  assert.equal(await side.locator('.radar .measured.sector-fill').count(),2);
  assert.equal(await side.locator('.radar circle[data-factor=repair]').getAttribute('cx'),'0');
  assert.equal(await side.locator('.radar circle[data-factor=repair]').getAttribute('cy'),'0');
  assert.equal(await side.locator('.radar circle:is([data-factor=life],[data-factor=energy])').count(),0);
  assert.equal(await side.locator('.radar .confirmed-range').count(),0);
  await side.locator('.axis-button[data-factor=repair]').click();
  assert.equal(await side.locator('.radar circle.selected').getAttribute('data-factor'),'repair');
  assert.match(await side.locator('.factor-info').innerText(),/0.10/);
  await side.locator('.axis-button[data-factor=life]').focus();
  await side.keyboard.press('Enter');
  assert.match(await side.locator('.factor-info').innerText(),/Missing evidence/);
  await side.locator('.axis-button[data-factor=carbon]').click();
  assert.match(await side.locator('.manufacturer-report a').getAttribute('href'),/^https:\/\/www\.apple\.com\/environment\//);
  await side.getByText('No reviewed identity yet.').waitFor({timeout:4000});
  if (process.env.ECOPICK_CAPTURE) await side.locator('.device-profile').screenshot({path:process.env.ECOPICK_CAPTURE+'-coverage.png',animations:'disabled'});
  if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-pods-side.png',fullPage:true,animations:'disabled'});
  await side.locator('#settings').evaluate(el=>el.open=true);
  await appearance.selectOption('pico');
  assert.equal(await side.locator('.manufacturer-report .pico').getAttribute('data-pose'),'report');
  assert.match(await side.locator('.manufacturer-report > div').evaluate(el=>getComputedStyle(el).backgroundImage),/data:image\/webp/);
  await side.getByRole('button',{name:'Footprint'}).click();
  assert.match(await side.locator('.manufacturer-report strong:visible').innerText(),/13 kg CO₂e/);
  await side.setViewportSize({width:280,height:640});
  assert.ok(await side.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await side.setViewportSize({width:340,height:760});
  await side.getByRole('button',{name:'Materials',exact:true}).click();
  assert.equal(await side.locator('.manufacturer-report strong:visible').innerText(),'40%');
  await appearance.selectOption('balanced');
  await side.locator('#settings').evaluate(el=>el.open=false);
  await page.locator('#landingImage').evaluate(img=>img.src='https://example.org/unrelated.jpg');
  await photo.waitFor({state:'detached',timeout:3000});
  await page.locator('#landingImage').evaluate((img,src)=>img.src=src,productImage);
  await photo.waitFor({timeout:3000});
  await page.locator('#twister button').evaluate(el=>el.dataset.asin='ZZPODS0002');
  await side.getByText(/Waiting for details/).waitFor({timeout:4000});
  assert.equal(await photo.count(),0);
  assert.equal(await side.locator('.manufacturer-report').count(),0);
  await page.locator('#id').evaluate(el=>{
    el.textContent='ZZPODS0002';
    document.querySelector('#productTitle').textContent='Apple AirPods Pro 2';
    document.querySelector('#model').textContent='Other model';
  });
  await side.getByText('Apple AirPods Pro 2',{exact:true}).waitFor({timeout:4000});
  assert.equal(await photo.count(),0);
  assert.equal(await side.locator('.manufacturer-report').count(),0);
  assert.equal(await side.locator('.device-source').count(),0);
  const wired = rows('B0D9ML2N4G','Apple EarPods Headphones with 3.5mm Plug','Color','White')
    .replace('Example','Apple').replace('M-B0D9ML2N4G','MWU53AM/A');
  const captureSide = async name=>{
    if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-'+name+'.png',fullPage:true,animations:'disabled'});
  };
  const expectImage = url=>side.waitForFunction(url=>{
    const img = document.querySelector('#item img');
    return img?.naturalWidth > 0 && img.src === url;
  },url,{timeout:4000});
  await visit('B0DT2H17F6',beats);
  await side.locator('#item').getByText(/Headphones/).waitFor({timeout:4000});
  await expectImage(beatsImage);
  await captureSide('beats');
  // The original request with query parameters works, but replaying the clean URL fails.
  await page.locator('#hero').evaluate(img=>img.style.display='none');
  await expectImage(thumb);
  await page.locator('#hero').evaluate(img=>img.style.display='');
  await expectImage(beatsImage);
  await page.locator('#hero').evaluate((img,url)=>img.src=url+'?tracking=123',restricted);
  await expectImage(thumb);
  assert.ok(await page.locator('#hero').evaluate(img=>img.naturalWidth>0));
  await page.locator('#hero').evaluate((img,url)=>img.src=url,beatsImage);
  await expectImage(beatsImage);
  await page.locator('#productDetails_detailBullets_sections1').evaluate(table=>{
    table.insertRow().innerHTML='<th>Brand</th><td>Conflict</td>';
  });
  await side.getByText(/Check the brand/).waitFor({timeout:4000});
  await expectImage(beatsImage);
  assert.equal(await side.locator('#actions').isVisible(),false);
  await page.locator('#productDetails_detailBullets_sections1').evaluate(table=>table.deleteRow(-1));
  await side.locator('#item').getByText(/Headphones/).waitFor({timeout:4000});
  await page.locator('#hero').evaluate(img=>img.removeAttribute('src'));
  await expectImage(thumb);
  await page.locator('#hero').evaluate((img,url)=>img.dataset.aDynamicImage=JSON.stringify({[url]:[679,679]}),beatsImage);
  await expectImage(beatsImage);
  await page.locator('#hero').evaluate((img,url)=>{
    img.dataset.aDynamicImage = '{';
    img.dataset.src = url.replace('SX679','SX999');
    img.dataset.oldHires = url.replace('SX679','SX48');
  },beatsImage);
  await expectImage(thumb);
  await page.evaluate(()=>{
    document.querySelector('#twister button').dataset.asin='ZZBEATS002';
    document.querySelector('#id').textContent='ZZBEATS002';
  });
  await side.getByText(/ZZBEATS002/).first().waitFor({timeout:4000});
  assert.equal(await photo.count(),0);
  await page.locator('#hero').evaluate((img,url)=>img.dataset.src=url,black);
  await expectImage(black);
  console.log('Selected gallery, thumbnail, lazy sources, failed image and color change passed.');
  await visit('B0D9ML2N4G',wired);
  await side.getByText('Battery upkeep estimate').waitFor({timeout:4000});
  assert.equal(await side.locator('.score .letter').innerText(),'A');
  assert.match(await side.locator('.device-source').innerText(),/3.5 mm wired/);
  const bars = side.locator('.comparison');
  assert.deepEqual(await bars.locator('b').allTextContents(),['100','75','50','10']);
  assert.match(await bars.locator('[aria-current]').innerText(),/No charging/);
  assert.deepEqual(await bars.locator('i').evaluateAll(els=>els.map(el=>el.style.width)),['100%','75%','50%','10%']);
  assert.equal(await coverage.innerText(),'0%');
  await captureSide('upkeep');
  await side.setViewportSize({width:280,height:760});
  assert.ok(await bars.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await side.setViewportSize({width:340,height:760});
  await side.locator('.score-method summary').click();
  await captureSide('wired-side');
  await page.locator('#productTitle').evaluate(el=>el.textContent='Apple EarPods Headphones with USB-C Plug');
  await side.getByText(/Check this variant/).waitFor({timeout:4000});
  assert.equal(await coverage.count(),0);
  assert.equal(await side.locator('.score,.device-source,.device-chart').count(),0);
  await page.locator('#model').evaluate(el=>el.textContent='MYQY3AM/A');
  await side.getByText(/USB-C wired/).waitFor({timeout:4000});
  await visit('ZZPHONE001',rows('ZZPHONE001','Google Pixel 9 Pro','Battery Cell Capacity','4800 mAh')
    .replace('Example','Google').replace('M-ZZPHONE001','Pixel 9 Pro'));
  await side.getByText(/1000 cycles/).waitFor({timeout:4000});
  assert.equal(await side.locator('.device-source').count(),2);
  assert.deepEqual(await bars.locator('b').allTextContents(),['1,000','1,000']);
  await captureSide('phone');
  await visit('ZZPHONE003',rows('ZZPHONE003','Apple iPhone 14','Storage Capacity','128 GB')
    .replace('Example','Apple').replace('M-ZZPHONE003','iPhone 14'));
  await side.getByText(/500 cycles/).waitFor({timeout:4000});
  assert.deepEqual(await bars.locator('i').evaluateAll(els=>els.map(el=>el.style.width)),['50%','100%']);
  await captureSide('cycles');
  await visit('ZZPHONE002',rows('ZZPHONE002','Apple iPhone 17','Storage Capacity','256 GB')
    .replace('Example','Apple').replace('M-ZZPHONE002','A3258'));
  await side.getByText(/55 kg CO₂e/).waitFor({timeout:4000});
  assert.equal(await coverage.innerText(),'75%');
  await captureSide('iphone');
  await page.locator('tr:nth-child(4) td').evaluate(node=>node.textContent='512 GB');
  await side.getByText(/55 kg CO₂e/).waitFor({state:'detached',timeout:4000});
  assert.equal(await side.locator('.device-source').count(),1);
  assert.equal(await coverage.innerText(),'20%');
  await visit('ZZPHONE016',phone16);
  await side.getByText('Five-factor estimate').waitFor({timeout:4000});
  assert.equal(await coverage.innerText(),'100%');
  assert.equal(await meter.getAttribute('aria-valuenow'),'100');
  assert.equal(await side.locator('.radar .measured.sector-fill').count(),0);
  assert.match(await side.locator('.score').first().innerText(),/63–80/);
  assert.equal(await side.locator('.confirmed-range,.possible').count(),2);
  await side.locator('.axis-button[data-factor=energy]').click();
  assert.match(await side.locator('.factor-info').innerText(),/at least 60%/);
  await appearance.selectOption('pico',{force:true});
  await captureSide('complete');
  if (process.env.ECOPICK_CAPTURE) await side.locator('#analysis').screenshot({
    path:process.env.ECOPICK_CAPTURE+'-radar.png',animations:'disabled',
  });
  await side.locator('.profile-method summary').click();
  assert.match(await side.locator('.profile-method').innerText(),/Carbon 25%.*Energy 15%/);
  await side.locator('.profile-method summary').click();
  await side.getByText('Device data & sources').click();
  assert.match(await side.locator('.repair-scale').innerText(),/7.10/);
  await side.getByText('Device data & sources').click();
  await side.setViewportSize({width:280,height:690});
  assert.ok(await side.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await captureSide('complete-narrow');
  await side.setViewportSize({width:340,height:760});
  await appearance.selectOption('balanced',{force:true});
  await page.locator('tr:nth-child(4) td').evaluate(node=>node.textContent='64 GB');
  await side.getByText('Five-factor estimate').waitFor({state:'detached',timeout:4000});
  assert.equal(await coverage.innerText(),'20%');
  assert.equal(await side.locator('.confirmed-range,.possible').count(),0);
  assert.ok(await side.locator('.device-profile .radar').isVisible());
  const renewed=rows('B0DHJ2ZNKR','Apple iPhone 16, 256GB, Ultramarine - Unlocked (Renewed)','UPC','724129023718')
    .replace('Example','Apple').replace('Item model number','Screen Size').replace('M-B0DHJ2ZNKR','6.1 in');
  await visit('B0DHJ2ZNKR',renewed);
  const reference=side.locator('#analysis .reference-chart');
  await reference.getByText(/61 kg CO₂e/).waitFor({timeout:4000});
  assert.match(await reference.innerText(),/pre-owned unit is unrated/);
  assert.equal(await reference.locator('.radar circle').count(),5);
  assert.equal(await side.locator('#analysis .score,.coverage-head').count(),0);
  await side.evaluate(()=>window.scrollTo(0,0));
  await captureSide('renewed');
  if (process.env.ECOPICK_CAPTURE) await side.locator('#analysis').screenshot({
    path:process.env.ECOPICK_CAPTURE+'-reference.png',animations:'disabled',
  });
  await side.setViewportSize({width:280,height:690});
  assert.ok(await side.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await reference.locator('.axis-button').evaluateAll(buttons=>buttons.length===5 && buttons.every(b=>b.offsetHeight<42)));
  assert.equal(await reference.locator('.confirmed-range,.possible').count(),2);
  if (process.env.ECOPICK_CAPTURE) await side.locator('#analysis').screenshot({
    path:process.env.ECOPICK_CAPTURE+'-reference-narrow.png',animations:'disabled',
  });
  await side.setViewportSize({width:340,height:760});
  await reference.locator('[data-factor=repair].axis-button').click();
  assert.match(await reference.locator('.factor-info').innerText(),/iFixit/);
  await page.locator('#productTitle').evaluate(el=>el.textContent=el.textContent.replace('256GB','512GB'));
  await reference.getByText(/74 kg CO₂e/).waitFor({timeout:4000});
  await page.locator('#productTitle').evaluate(el=>el.textContent=el.textContent.replace('512GB','64GB'));
  await reference.waitFor({state:'detached',timeout:4000});
  assert.equal(await side.locator('#analysis .radar').count(),0);
  await visit('ZZPOWER001',rows('ZZPOWER001','4K Smart TV','Standby Power','500 mW'));
  await side.getByText(/2.92 kWh\/year/).waitFor({timeout:4000});
  await appearance.selectOption('pico',{force:true});
  await side.locator('.score .pico[data-pose=wilt]').waitFor({timeout:3000});
  assert.match(await side.locator('.score').evaluate(el=>getComputedStyle(el).backgroundImage),/data:image\/webp/);
  await captureSide('power');
  const method = side.locator('.score-method summary');
  const preferences = side.locator('#settings summary');
  for (const summary of [method,preferences]) {
    assert.equal(await summary.evaluate(el=>getComputedStyle(el).listStyleType),'none');
    await summary.focus();
    await side.keyboard.press('Enter');
    assert.ok(await summary.evaluate(el=>el.parentElement.open));
  }
  assert.equal(await side.locator('.grade-scale [aria-current] dt').innerText(),'C');
  await side.waitForFunction(()=>document.querySelector('#settings').getBoundingClientRect().bottom<=innerHeight+1);
  assert.deepEqual(await side.locator('.grade-scale dd').allTextContents(),['≥80','≥60','≥40','≥20','<20']);
  assert.equal(await side.locator('.device-tip a').evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
  assert.equal(await side.locator('header #refresh').getAttribute('aria-label'),'Refresh');
  const automatic = side.locator('#automatic');
  assert.equal(await automatic.isChecked(),false);
  side.once('dialog',dialog=>dialog.dismiss());
  await automatic.click();
  assert.equal(await automatic.isChecked(),false);
  await side.setViewportSize({width:280,height:660});
  assert.ok(await side.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await captureSide('controls-narrow');
  await side.setViewportSize({width:340,height:760});
  await captureSide('controls');
  await preferences.click();
  await method.click();
  assert.equal(await side.locator('#settings[open],.score-method[open]').count(),0);
  const plot = side.locator('.power-plot');
  await side.locator('.idle-usage input').focus();
  await side.keyboard.press('Home');
  await side.getByText(/0 h.*0 kWh/).waitFor({timeout:4000});
  assert.equal(await plot.evaluate(el=>el.style.getPropertyValue('--x')),'0%');
  await side.keyboard.press('End');
  await side.getByText(/4.38 kWh\/year/).waitFor({timeout:4000});
  assert.equal(await plot.evaluate(el=>el.style.getPropertyValue('--x')),'100%');
  assert.equal(await side.locator('.idle-usage input').evaluate(el=>el.style.getPropertyValue('--progress')),'100%');
  await captureSide('energy');
  await appearance.selectOption('balanced',{force:true});
  await page.locator('tr:nth-child(4) td').evaluate(node=>node.textContent='0.1–0.5 W');
  await side.getByText(/Check this variant/).waitFor({timeout:4000});
  assert.equal(await side.locator('.idle-usage,.score').count(),0);
  await visit('ZZPOWER002',rows('ZZPOWER002','USB-C wall charger','No-load power','0 W'));
  await side.locator('.power-plot.zero').waitFor({timeout:4000});
  assert.equal(await plot.evaluate(el=>el.style.getPropertyValue('--y')),'0%');
  assert.match(await side.locator('.idle-usage output').innerText(),/No load .* 0 kWh/);
  await visit('ZZPOWER003',rows('ZZPOWER003','Power bank','Battery cycles at 80% capacity','1200'));
  await side.getByText(/1200 cycles/).waitFor({timeout:4000});
  assert.deepEqual(await bars.locator('b').allTextContents(),['1,200','1,000']);
  assert.deepEqual(await bars.locator('i').evaluateAll(els=>els.map(el=>Math.round(parseFloat(el.style.width)))),[100,83]);
  const tee = rows('ZZCLAIM001','Eco-friendly T-shirt, 80% recycled polyester','Fabric Type','80% Recycled Polyester, 20% Cotton')
    .replace('M-ZZCLAIM001','Trail Tee') +
    '<ul id="feature-bullets"><li>Plastic-free packaging</li><li hidden>GOTS certified</li></ul><aside>Carbon neutral</aside>';
  await visit('ZZCLAIM001',tee);
  const claims = side.locator('#claims');
  await claims.getByText('Verified',{exact:true}).waitFor({timeout:4000});
  assert.equal(await claims.locator('.claim-line').count(),3);
  assert.match(await claims.innerText(),/Insufficient evidence/);
  assert.match(await claims.innerText(),/Listing only/);
  assert.equal(await claims.locator('a').getAttribute('href'),'https://brand.example/trail-tee');
  assert.equal(await side.locator('.score').count(),0);
  if (process.env.ECOPICK_CAPTURE) await side.screenshot({path:process.env.ECOPICK_CAPTURE+'-evidence.png',fullPage:true});
  if (process.env.ECOPICK_CAPTURE) await claims.screenshot({path:process.env.ECOPICK_CAPTURE+'-detail.png'});
  await page.locator('#productTitle').evaluate(el=>{el.textContent='T-shirt, 60% recycled polyester';});
  await claims.getByText(/unclear or inconsistent/).waitFor({timeout:4000});
  assert.equal(await claims.locator('a').count(),0);
  await page.locator('#twister button').evaluate(el=>{el.dataset.asin='ZZCLAIM002';});
  await side.getByText(/Waiting for details/).waitFor({timeout:4000});
  assert.equal(await claims.innerText(),'');
  await visit('ZZEPA00001',faucet);
  await claims.getByText('Pending verification').waitFor({timeout:4000});
  await side.getByText('No reviewed identity yet.').waitFor({timeout:4000});
  assert.match(await claims.innerText(),/Moen 84216 · 1.2 gpm/);
  assert.match(await claims.locator('a').getAttribute('href'),/BathroomSinkAccessories/);
  assert.equal(await side.locator('.score').count(),1);
  if (process.env.ECOPICK_CAPTURE) await claims.screenshot({path:process.env.ECOPICK_CAPTURE+'-water.png'});
  await page.getByRole('cell',{name:'1.2 gpm',exact:true}).evaluate(el=>{el.textContent='1.5 gpm';});
  await claims.locator('.epa-reference').waitFor({state:'detached',timeout:3000});
  assert.equal(await side.locator('.score').count(),1);
  await side.getByText('No reviewed identity yet.').waitFor({timeout:4000});
  assert.equal(await claims.innerText(),'');
  await visit('ZZEPA00002',detergent);
  await claims.getByText('Pending verification').waitFor({timeout:4000});
  await side.getByText('No reviewed identity yet.').waitFor({timeout:4000});
  assert.match(await claims.innerText(),/ECOS Laundry Detergent Sheets/);
  assert.doesNotMatch(await claims.innerText(),/Verified|Listing only/);
  assert.equal(await side.locator('.score').count(),0);
  assert.match(await claims.locator('a').getAttribute('href'),/^https:\/\/www\.epa\.gov\/saferchoice\/products#search=/);
  if (process.env.ECOPICK_CAPTURE) await claims.screenshot({path:process.env.ECOPICK_CAPTURE+'-soap.png'});
  await page.locator('#twister button').evaluate(el=>{el.dataset.asin='ZZEPA00003';});
  await side.getByText(/Waiting for details/).waitFor({timeout:4000});
  assert.equal(await claims.innerText(),'');
  await visit('ZZEPA00004',faucet.replaceAll('ZZEPA00001','ZZEPA00004'));
  await claims.getByText('Verified',{exact:true}).waitFor({timeout:4000});
  assert.equal(await claims.locator('a').getAttribute('href'),'https://certificate.example/faucet');
  assert.doesNotMatch(await claims.innerText(),/Pending verification/);
  await visit('ZZAIR00001',rows('ZZAIR00001','ENERGY STAR room air purifier','Smoke CADR','200 cfm'));
  await side.getByText('EcoPick · Air cleaning efficiency').waitFor({timeout:4000});
  await claims.getByText('Verified',{exact:true}).waitFor({timeout:4000});
  assert.match(await side.locator('#analysis').innerText(),/75.*100/);
  await visit('ZZBATH0001',rows('ZZBATH0001','Showerhead','Maximum Flow Rate','1.5 gpm'));
  await side.getByText('Flow reduction estimate').waitFor({timeout:4000});
  assert.equal(await claims.innerText(),'');
  assert.equal(await side.locator('.score').count(),1);
  await side.getByText('How this score works').click();
  assert.match(await side.locator('#analysis').innerText(),/2\.5 gpm.*[\s\S]*EcoPick 1\.0\.0/);
  await visit('ZZBATH0002',rows('ZZBATH0002','Showerhead','Flow Rate','Unknown'));
  await side.getByText(/Need a single comparable/).waitFor({timeout:4000});
  assert.equal(await side.locator('.score').count(),0);
  const before = calls.length;
  await visit('ZZBOOK0001','<h1 id="productTitle">Notebook cover</h1>','/gp/product/');
  await side.getByText(/needs a matching ASIN/).waitFor({timeout:4000});
  assert.match(await side.locator('#item').innerText(),/ZZBOOK0001/);
  assert.equal(await side.locator('#actions').isVisible(),false);
  assert.equal(await side.locator('.score').count(),0);
  await visit('ZZBOOK0002','<main>Still loading</main>','/gp/aw/d/');
  await side.getByText(/details not detected/).waitFor({timeout:4000});
  await page.locator('main').evaluate(el=>{ el.innerHTML='<h1 id="productTitle">Book cover</h1>'; });
  await side.getByText(/needs a matching ASIN/).waitFor({timeout:4000});
  assert.equal(calls.length,before);
  await side.close();
  await expectLabel(/Amazon product/);
  await expectNotice(false);
  await press(/^EcoPick/);
  await delay(300);
  assert.match(await text(),/needs a matching ASIN/);
  assert.doesNotMatch(await text(),/Could not open the side panel/);
  await capturePopup('unsupported');
  await worker.evaluate(() => {
    globalThis.nativeOpen = chrome.sidePanel.open;
    chrome.sidePanel.open = async () => { throw new Error('Simulated panel failure'); };
  });
  await press(/View details in side panel/);
  await delay(250);
  assert.match(await text(),/Could not open the side panel/);
  await capturePopup('fallback');
  await worker.evaluate(() => { chrome.sidePanel.open = async () => {}; });
  await page.emulateMedia({reducedMotion:'no-preference'});
  await press(/View details in side panel/);
  const details = (await session.send('Accessibility.getFullAXTree')).nodes
    .find(n=>n.role?.value==='button' && n.name?.value==='View details in side panel');
  const {object} = await session.send('DOM.resolveNode',{backendNodeId:details.backendDOMNodeId});
  const arrowMotion = async () => (await session.send('Runtime.callFunctionOn',{
    objectId:object.objectId,
    functionDeclaration:'function(){return getComputedStyle(this.lastElementChild).animationName}',
    returnByValue:true,
  })).result.value;
  assert.equal(await arrowMotion(),'open-details');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await arrowMotion(),'none');
  await page.emulateMedia({reducedMotion:null});
  await delay(2050);
  assert.match(await text(),/Side panel not connected/);
  await worker.evaluate(() => { chrome.sidePanel.open = globalThis.nativeOpen; });
  await page.mouse.click(400,200);
  assert.doesNotMatch(await text(),/needs a matching ASIN|Side panel not connected/);
  await press(/^EcoPick/);
  assert.match(await text(),/needs a matching ASIN/);
  assert.doesNotMatch(await text(),/Side panel not connected/);
  await press(/Close EcoPick/);
  await visit('ZZBOOK0003','<main>Missing title</main>','/sample/dp/');
  await expectLabel(/Amazon product/);
  await expectNotice(false);
  await press(/^EcoPick/);
  await delay(300);
  assert.match(await text(),/details not detected/);
  await page.evaluate(()=>history.pushState({},'', '/s?k=sample'));
  await delay(300);
  assert.doesNotMatch(await text(),/details not detected/);
  assert.equal((await session.send('Accessibility.getFullAXTree')).nodes.some(n=>n.role?.value==='button' && /^EcoPick/.test(n.name?.value)),false);
  await visit('ZZLIGHT003',light + '<button id="add-to-cart-button" style="position:fixed;right:10px;top:248px">Add to cart</button>');
  await expectLabel(leaf);
  await delay(350);
  assert.equal(await page.evaluate(y => document.elementFromPoint(1258,y)?.id,leafY),'add-to-cart-button');
  await visit('ZZPAPER001',rows('ZZPAPER001','White copy paper, Letter, 20 lb, 92 Bright, 500 Sheets','Sheet Count','500'));
  await expectLabel(/^EcoPick · Copy paper$/);
  await delay(1100);
  await expectNotice(true);
  assert.doesNotMatch(await text(),/36–46|C min|Possible grades/);
  await press(/^EcoPick/);
  await delay(300);
  assert.match(await text(),/36–46.*100.*Possible grades C–B/);
  console.log('Leaf-only trigger, click, focus, drag, Escape, variant, LED estimate, paper range and side panel passed.');
  await capturePopup('paper');
  const samples = JSON.parse(await readFile(new URL('../category-cases.json',import.meta.url),'utf8'));
  const names = await queue.locator('select option').evaluateAll(options => Object.fromEntries(options.map(o=>[o.value,o.textContent])));
  for (const [i,[category,name,field,value,key,n]] of samples.entries()) {
    const asin = 'ZZCASE' + String(i).padStart(4,'0');
    assert.ok(names[category],category);
    await visit(asin,rows(asin,name,field,value));
    assert.equal(await expectLabel(/^EcoPick · /),'EcoPick · ' + names[category],name);
    await press(/^EcoPick/);
    await delay(90);
    const content = await text();
    assert.ok(content.includes(asin),name);
    if (key === 'pcr') assert.match(content,/Post-consumer share estimate.*100.*Unverified/);
    if (key === 'flow') assert.match(content,/Flow reduction estimate.*100.*Unverified/);
    if (category !== 'copy-paper') assert.ok(content.includes(String(n)),name + ' — ' + content);
  }
  console.log(samples.length,'product cards, reviewed air efficiency, water scoring, missing data and saved category options passed.');
  await visit('B0DT2H17F6',beats);
  await expectLabel(/EcoPick · Headphones/);
  await press(/^EcoPick/);
  await delay(450);
  assert.match(await text(),/Powerbeats Pro 2/);
  assert.doesNotMatch(await text(),/needs a matching ASIN/);
  await capturePopup('beats-popup');
  await visit('ZZPHONE016',phone16);
  await expectLabel(/EcoPick · Smartphone/);
  await expectNotice(true);
  await press(/^EcoPick/);
  await delay(420);
  assert.match(await text(),/63–80/);
  assert.match(await text(),/100% coverage/);
  await capturePopup('total');
  assert.doesNotMatch(JSON.stringify(await queue.evaluate(()=>chrome.storage.local.get(null))),/ZZPHONE016|A3081|footprintKg|chargingReductionMin/);
  const beforePods = calls.length;
  await visit('B0D9ML2N4G',wired);
  await expectLabel(/EcoPick · Headphones/);
  await expectNotice(true);
  await page.mouse.click(1250,leafY);
  await delay(520);
  assert.match(await text(),/Battery upkeep estimate/);
  assert.doesNotMatch(await text(),/doesn’t rate headphones/);
  await capturePopup('wired');
  console.log('Electronics: EarPods, connector change, Pixel, standby simulator, conflicts and popup passed.');
  await visit('ZZPODS0001',airpods);
  await expectLabel(/EcoPick · Headphones/);
  await expectNotice(true);
  await press(/^EcoPick/);
  await delay(450);
  // Chrome returns accessibility nodes by tree depth, not visual reading order.
  const reportText = await text();
  for (const field of ['Apple AirPods Pro 3','MFHP4LL/A','40%','13 kg CO₂e','Apple environmental report','iFixit']) {
    assert.ok(reportText.includes(field),field);
  }
  assert.equal(calls.length,beforePods);
  assert.doesNotMatch(JSON.stringify(await queue.evaluate(()=>chrome.storage.local.get(null))),/ZZPODS|TEST-Earbuds|AirPods Pro 3/);
  assert.match(reportText,/65% coverage/);
  await capturePopup('pods');
  async function chooseStyle(key) {
    await press(/^Settings$/);
    const {nodes} = await session.send('Accessibility.getFullAXTree');
    const picker = nodes.find(n=>n.role?.value==='combobox' && n.name?.value==='Appearance');
    assert.ok(picker);
    await session.send('DOM.focus',{backendNodeId:picker.backendDOMNodeId});
    await page.keyboard.press(key);
    await delay(150);
    await press(/^Settings$/);
    await delay(250);
  }
  await chooseStyle('n');
  await capturePopup('nature');
  await chooseStyle('p');
  await capturePopup('cartoon');
  await press(/^Footprint$/);
  assert.match(await text(),/13 kg CO₂e/);
  await page.setViewportSize({width:1280,height:900});
  await delay(300);
  await capturePopup('footprint');
  // Click the visible segment using a pointer as well as exercising keyboard activation.
  const {nodes:buttons} = await session.send('Accessibility.getFullAXTree');
  const materials = buttons.find(n=>n.role?.value==='button' && n.name?.value==='Materials');
  const {model} = await session.send('DOM.getBoxModel',{backendNodeId:materials.backendDOMNodeId});
  await page.mouse.click((model.border[0]+model.border[4])/2,(model.border[1]+model.border[5])/2);
  await delay(300);
  assert.match(await text(),/40%/);
  assert.doesNotMatch(await text(),/13 kg CO₂e/);
  await capturePopup('materials');
  await page.setViewportSize({width:1280,height:720});
  await page.reload();
  await expectLabel(/EcoPick · Headphones/);
  await expectNotice(true);
  await press(/^EcoPick/);
  await delay(300);
  await press(/^Materials$/);
  await chooseStyle('b');
  console.log('Pico grades, side panel, popup, appearance persistence and Apple metric switch passed.');
  console.log('Listing title, thumbnail refresh, variant reset, Apple report and no persistence passed.');
  const priorCalls = calls.length;
  await visit('ZZEPA00002',detergent);
  await expectLabel(/EcoPick · Laundry detergent/);
  await expectNotice(true); // Asynchronous local EPA match.
  await press(/^EcoPick/);
  await delay(400);
  assert.match(await text(),/Pending verification.*ECOS Laundry Detergent Sheets.*EPA record/);
  assert.doesNotMatch(await text(),/Listing only|\bVerified\b/);
  assert.equal(calls.length,priorCalls);
  assert.doesNotMatch(JSON.stringify(await queue.evaluate(()=>chrome.storage.local.get(null))),/ZZEPA0000|749174095367/);
  await capturePopup('epa');
  console.log('Local EPA records, no submission, score separation, conflicting flow and variant reset passed.');
  await visit('ZZCLAIM001',tee);
  await expectLabel(/EcoPick · T-shirt/);
  await expectNotice(false); // Merchant claims alone do not trigger a notice.
  await press(/^EcoPick/);
  await delay(300);
  const {nodes} = await session.send('Accessibility.getFullAXTree');
  const dialog = nodes.find(n => n.role?.value === 'dialog' && n.name?.value === 'EcoPick');
  assert.ok(dialog);
  const byId = new Map(nodes.map(n=>[n.nodeId,n]));
  function dialogText(node) {
    if (node.role?.value === 'StaticText') return node.name.value;
    return (node.childIds ?? []).map(id=>dialogText(byId.get(id))).join(' ');
  }
  const cardText = dialogText(dialog);
  assert.match(cardText,/Environmental claims.*Insufficient evidence.*80% Recycled polyester.*Listing only/);
  assert.doesNotMatch(cardText,/GOTS|Carbon neutral|PRIVATE/);
  await capturePopup('popup');
  const revisit = await context.newPage();
  await revisit.goto(new URL('side.html',worker.url()).href);
  await page.bringToFront();
  await revisit.locator('#claims').getByText('Verified',{exact:true}).waitFor({timeout:4000});
  await delay(150);
  await revisit.close();
  await expectLabel(/EcoPick · T-shirt/);
  await press(/^EcoPick/);
  await delay(300);
  assert.match(await text(),/\bVerified\b/);
  await capturePopup('checked');
  assert.doesNotMatch(JSON.stringify(await queue.evaluate(()=>chrome.storage.local.get(null))),/Trail Tee|ZZCLAIM001|claims|claim_evidence/);
  console.log('Claim source, scope, conflicting percentage, variant reset, privacy and popup passed.');
  await visit('ZZBOOK0004','<h1 id="productTitle">Notebook cover</h1>');
  await expectLabel(/Amazon product/);
  await page.mouse.move(1252,leafY);
  await delay(350);
  await page.mouse.click(1230,leafY);
  await delay(350);
  assert.match(await text(),/needs a matching ASIN/);
  assert.equal(await worker.evaluate(async () => (await chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']})).length),0);
  await press(/View details in side panel/);
  await delay(1000);
  const contexts = await worker.evaluate(async()=> (await chrome.runtime.getContexts({})).map(c=>c.contextType));
  console.log('Extension contexts after native open',contexts);
  assert.ok(contexts.includes('SIDE_PANEL'));
  console.log('Manual and automatic save, variant delay, conflict, offline paper, filters, export, removal, privacy passed.');
}

// --cloud only. Use an isolated local Wrangler instance with the documented test-only review key.
export async function checkCloud({context,page,worker,calls,visit}) {
  const side = await context.newPage();
  side.setDefaultTimeout(7000);
  side.on('pageerror',error => console.error(error));
  await side.goto(new URL('side.html',worker.url()).href);
  const asin = 'ZZ' + String(Date.now()).slice(-8);
  await page.bringToFront();
  await visit(asin,`<h1 id="productTitle">Portable Monitor, plastic-free packaging</h1>
    <table id="productDetails_detailBullets_sections1">
    <tr><th>ASIN</th><td>${asin}</td></tr><tr><th>Brand</th><td>Eco Test</td></tr>
    <tr><th>Model Number</th><td>M-123</td></tr><tr><th>Screen Size</th><td>27 Inches</td></tr></table>`);
  // A connected side panel suppresses the page badge.
  await side.getByText('No reviewed identity yet.').waitFor();
  assert.equal(calls.length,0);
  assert.match(await side.locator('#analysis').innerText(), /Screen\s*27 in/);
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
  await side.getByText(/No product detected/).waitFor();
  await admin.locator('input[name=token]').fill('local-review-only-change-me');
  await admin.getByText('Open queue').click();
  const card = admin.locator('article').filter({hasText:asin});
  await card.locator('input[name=reason]').fill('Fixture only');
  await card.getByText(/Public claim evidence/).click();
  await card.getByText('Add source').click();
  await card.getByLabel('Claim',{exact:true}).selectOption('plastic-free-packaging');
  await card.getByLabel('Public source URL').fill('https://manufacturer.example/product/monitor');
  await card.getByText('Verify identity').click();
  await card.waitFor({state:'detached'});
  await page.bringToFront();
  await side.getByText('Identity verified').waitFor();
  await side.locator('#claims').getByText('Verified',{exact:true}).waitFor();
  assert.equal(await side.locator('#claims a').getAttribute('href'),'https://manufacturer.example/product/monitor');
  assert.doesNotMatch(await side.locator('main').innerText(),/Fixture only/);
  assert.equal(calls.length,1);
  side.once('dialog',d=>d.accept());
  await side.locator('#automatic').check();
  const second = 'ZY' + asin.slice(2);
  await page.locator('h1').evaluate(el=>{el.textContent='Kitchen trash bags';});
  await page.locator('table').evaluate((el,id) => {
    el.querySelector('td').textContent = id;
    el.querySelector('tr:last-child').innerHTML='<th>Post-Consumer Recycled Plastic</th><td>60%</td>';
    history.pushState({},'', '/dp/' + id);
  },second);
  await side.getByText(/Submitted · Pending review/).waitFor();
  assert.equal(calls.length,2);
  assert.equal(calls[1].asin,second);
  assert.equal(calls[1].category,'trash-bag');
  assert.deepEqual(calls[1].specs,{pcr:60});
  assert.match(await side.locator('#analysis').innerText(),/Post-consumer share estimate/);
  await side.locator('#automatic').uncheck();
  await page.locator('h1').evaluate(el=>{el.textContent='Unrelated item';});
  await side.locator('#ai').getByText(/share the short title/).waitFor();
  await side.locator('.ai-off').evaluate(el=>el.click());
  await side.getByText('Analyze with AI',{exact:true}).waitFor();
  assert.equal(calls.length,2);
  console.log('Toolbar behavior, side document, opt-in, D1 queue, review UI, reuse, tab and product changes passed.');
}
