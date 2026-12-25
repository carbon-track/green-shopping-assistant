// Run only with the dedicated local EPA test database and the example review key.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,chromiumSandbox:true});
  try {
    const page = await browser.newPage({viewport:{width:1160,height:800}});
    page.setDefaultTimeout(6000);
    await page.goto(pathToFileURL('dist/EcoPick-EPA.html').href);
    const query = page.getByRole('searchbox');
    await query.fill('Moen 84216');
    assert.match(await page.locator('section').innerText(),/Moen 84216.*\s+.*1\.2 gpm/s);
    await query.fill('');
    await page.locator('#category').selectOption('laundry-detergent');
    const code = await page.locator('article small').first().innerText();
    assert.match(code,/^\d{14}$/);
    await page.locator('#category').selectOption('');
    await page.locator('#program').selectOption('safer-choice');
    await query.fill(code);
    assert.equal(await page.locator('article').count(),1);
    await query.fill('');
    await page.locator('#program').selectOption('');
    await page.screenshot({path:'dist/EcoPick-EPA.png'});
    await page.setViewportSize({width:375,height:800});
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.setViewportSize({width:1060,height:900});
    const base = 'http://127.0.0.1:8791';
    const post = async(path,data)=>{
      const r = await page.request.post(base+'/api/v1/'+path,{data,maxRedirects:0});
      assert.equal(r.status(),200);
      return r.json();
    };
    const suffix = String(Date.now()).slice(-7);
    const asin = 'ZZW'+suffix;
    await post('submissions',{asin,brand:'Moen',model:'84216',barcode:'026508295632',category:'bath-faucet',specs:{flow:1.2}});
    await post('submissions',{asin:'ZZS'+suffix,brand:'Fixture',model:'TEST',barcode:code,category:'laundry-detergent',specs:{loads:30}});
    assert.equal((await post('matches',{asin})).match,null);
    await page.goto(base+'/review');
    await page.getByLabel('Review key').fill('local-review-only-change-me');
    await page.getByText('Open queue').click();
    const card = page.locator('article').filter({hasText:asin});
    await page.locator('article').filter({hasText:'ZZS'+suffix}).getByText('EPA Safer Choice candidate').waitFor();
    await card.getByText('WaterSense candidate').waitFor();
    assert.equal(await card.locator('input[name=evidence]').inputValue(),'[]');
    await card.getByText('Add checked source').click();
    assert.equal(await card.getByLabel('Claim',{exact:true}).inputValue(),'watersense');
    assert.equal(await card.getByLabel('Source type').inputValue(),'certification');
    await card.locator('input[name=reason]').fill('Synthetic ASIN for local tests only');
    await card.getByText('Verify identity').click();
    await card.waitFor({state:'detached'});
    const {match} = await post('matches',{asin});
    assert.equal(match.evidence[0].kind,'watersense');
    assert.equal(match.candidate,undefined);
    assert.match(match.evidence[0].url,/BathroomSinkAccessories/);
    console.log('Offline catalog, GTIN search, narrow layout, two EPA candidates, explicit approval and public link passed.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
