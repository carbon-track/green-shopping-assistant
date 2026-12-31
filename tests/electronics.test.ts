import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceProfile } from '../src/shared/device-profile';
import { deviceEstimate, electronicIndicator } from '../src/worker/domain';
import { electronicTips } from '../src/shared/electronics';
import { discover, type Row } from '../extension/src/discovery';
import { listingPreview } from '../extension/src/product-preview';

const asin = 'B0D9ML2N4G';
function inspect(name:string,brand='Example',model='X-1',extras:Row[]=[]) {
  const rows:Row[] = [['ASIN',asin],['Brand',brand],['Item model number',model],...extras];
  const found = discover(name,rows,asin);
  assert.ok(found && 'product' in found,name);
  const preview = listingPreview(name,found.product,undefined,rows);
  const view = preview.electronic;
  assert.ok(view,name);
  const input = view.indicators[0];
  const score = input && electronicIndicator(input);
  return {view,score,product:found.product,preview};
}

test('renewed iPhone comparison is presentation only and requires an unambiguous configuration',()=>{
  const name='Apple iPhone 16, 256GB, Ultramarine - Unlocked (Renewed)';
  const {view,product,preview}=inspect(name,'Apple','',[['UPC','724129023718'],['Screen Size','6.1 in']]);
  assert.ok(preview.launchReference);
  const {view:launchView,...configuration}=preview.launchReference;
  assert.deepEqual(configuration,{name:'iPhone 16 · 256 GB',model:'A3081',used:true});
  assert.equal(launchView.supporting?.footprintKg,61);
  assert.deepEqual(launchView,inspect('Apple iPhone 16 256GB','Apple','A3081').view);
  assert.equal(product.model,'');
  assert.equal(product.barcode,'724129023718');
  assert.equal(view.reference,undefined);
  assert.equal(view.supporting,undefined);
  assert.deepEqual(deviceProfile(product.category,view),{values:{},coverage:0,count:0,overall:undefined});
  assert.equal(inspect('Apple iPhone 16 Plus 256 GB','Apple','').preview.launchReference?.model,'A3082');
  const max=inspect('Apple iPhone 16 Pro Max','Apple','A3084',[['Condition','Used'],['Storage Capacity','1 TB']]).preview.launchReference;
  assert.equal(max?.name,'iPhone 16 Pro Max · 1 TB');
  assert.equal(max?.view.supporting?.footprintKg,97);
  for (const alt of [
    inspect(name,'Other',''),inspect(name,'Apple','A3083'),
    inspect(name+' A3084','Apple',''),
    inspect(name,'Apple','',[['Storage Capacity','128 GB']]),
    inspect(name,'Apple','',[['Model Name','iPhone 16 Plus']]),
    inspect('Apple iPhone 16 (Renewed)','Apple',''),
    inspect('Apple iPhone 16 64GB (Renewed)','Apple',''),
    inspect('Apple iPhone 16 256GB','Apple','A3081'),
  ]) assert.equal(alt.preview.launchReference,undefined);
});

test('EarPods wired model and connector must agree, never apply the AirPods reference',()=>{
  for (const [model,plug] of [['MWU53AM/A','3.5mm'],['MWTY3AM/A','Lightning'],['MYQY3AM/A','USB-C']]) {
    const title='Apple EarPods Headphones with '+plug+' Plug';
    const {view,score,product,preview}=inspect(title,'Apple',model);
    assert.equal(product.category,'headphones');
    assert.equal(score?.grade,'A');
    assert.equal(view.reference?.url,'https://support.apple.com/en-us/108042');
    assert.equal(preview.report,undefined);
    assert.doesNotMatch(JSON.stringify(product),/wired|reference|independent|score|apple.com/i);
    for (const [brand,code,other] of [['Apple','',title],['Other',model,title],['Apple',model,title+' (Renewed)'],
      ['Apple',model,title+' Bluetooth'],['Apple',model,title+' and '+(plug==='USB-C'?'Lightning':'USB-C')]]) {
      const alt=inspect(other,brand,code);
      assert.ok(!alt.score && !alt.view.reference);
    }
  }
  for (const [name,model] of [['Apple EarPods USB-C','MWU53AM/A'],['Apple AirPods Pro 3','MWU53AM/A']]) {
    assert.equal(inspect(name,'Apple',model).view.conflict,true);
  }
  assert.equal(inspect('Apple EarPods 3.5 mm','Apple','MWU53AM/A',[['Batteries Required','Yes']]).view.conflict,true);
});

test('model-specific wireless audio references retain external scales and operating limits',()=>{
  for (const n of [4,5,6]) {
    const model='WH-1000XM'+n;
    const result=inspect('Sony '+model+' Wireless Headphones','Sony',model);
    assert.match(result.view.reference!.detail,/cable.*Noise cancellation/);
    assert.equal(result.score?.score,100);
    const powered=inspect('Sony '+model+' Wireless Headphones','Sony',model,[['Battery replacement','Professional only']]);
    assert.equal(powered.score?.score,100);
  }
  for (const [name,model,value] of [['Apple AirPods 4','MXP63LL/A',0],['Apple AirPods Pro 3','MFHP4LL/A',0],
    ['Samsung Galaxy Buds Pro','SM-R190',3]] as const) {
    const {view,score}=inspect(name,name.split(' ')[0],model);
    assert.ok(!score);
    assert.ok(view.reference?.detail.includes(value+'/10'));
    assert.match(view.reference!.url,/^https:\/\/www.ifixit.com\//);
  }
  assert.equal(inspect('Apple AirPods 4 with ANC','Apple','MXP63LL/A').view.reference,undefined);
  assert.equal(inspect('Sony WH-1000XM5','Sony','WH-1000XM4').view.reference,undefined);
  assert.ok(!inspect('Bluetooth headphones','Sony','Other',[['Battery Life','30 hours'],['Battery Capacity','300 mAh']]).score);
});

test('battery family design targets exclude renewed devices and conflicting generations',()=>{
  for (const [name,brand,target] of [['Apple iPhone 14 Pro','Apple',500],['Apple iPhone 16e','Apple',1000],
    ['Apple Watch Series 10','Apple',1000],['Apple iPad Air','Apple',1000],['Apple 2024 MacBook Pro M4','Apple',1000],
    ['Google Pixel 8 Pro','Google',800],['Google Pixel 8a','Google',1000],['Google Pixel 9','Google',1000]] as const) {
    const {score,view}=inspect(name,brand,name);
    assert.equal(view.reference?.scope,'Family',name);
    assert.equal(score?.score,target/10,name);
    for (const variant of [inspect(name+' Renewed',brand),inspect(name,'Other'),inspect(name,brand,'')]) assert.ok(!variant.score);
  }
  assert.equal(inspect('Google Pixel 8','Google','Pixel 8a').view.conflict,true);
  assert.equal(inspect('Apple iPhone 14','Apple','iPhone 15').view.conflict,true);
  assert.equal(inspect('Apple iPhone 15','Apple','iPhone 15',[['Cycle life at 80% capacity','450 cycles']]).view.conflict,true);
  assert.match(inspect('Samsung Galaxy S25','Samsung','SM-S931U').view.supporting!.detail,/48 kg/);
  assert.match(inspect('Samsung Galaxy S24','Samsung','SM-S921U').view.supporting!.detail,/recycled paper/);
  assert.ok(!inspect('Samsung Galaxy S25 Ultra','Samsung','SM-S931U').view.reference);
});

test('each supported electronics category can show an explicit, scoped indicator',()=>{
  const cases=[
    ['Monitor','Standby power','500 mW',50],['4K smart TV','Standby Power','2 W',20],
    ['Wireless printer','Standby power consumption','0.125 W',80],['Bluetooth speaker','Battery access','Non-replaceable',10],
    ['Wired headphones','Batteries Required','No',100],['Wireless mouse','Batteries','1 AA batteries required. (included)',75],
    ['Mechanical keyboard','Battery replacement','Professional only',50],
    ['USB-C wall charger for Google Pixel 9','No-load power','100 mW',50],
    ['Smartwatch','Battery access','Professional only',50],['Kindle Paperwhite','Battery access','User-replaceable',75],
    ['Mirrorless digital camera','User replaceable battery','Yes',75],
    ...['Desktop computer','Xbox Series X Console','Home theater projector','Soundbar']
      .map(title=>[title,'Standby Power','0.5 W',50] as const),
    ...['Laptop','Android tablet','Smartphone','Power Bank','AA rechargeable batteries']
      .map(title=>[title,'Battery cycle life at 80% capacity','1,200 cycles',100] as const),
  ] as const;
  const covered = new Set<string>();
  for (const [name,key,value,target] of cases) {
    const {score,product} = inspect(name,'Example','X-1',[[key,value]]);
    covered.add(product.category);
    assert.equal(score?.score,target,name);
    assert.ok(!inspect(name).score);
  }
  assert.deepEqual(covered,new Set(Object.keys(electronicTips)));
});

test('realistic watch configurations and explicitly qualified battery specifications',()=>{
  const watch = 'Apple Watch Series 10 GPS 42mm Smartwatch with Jet Black Aluminum Case with Black Sport Band';
  assert.equal(inspect(watch,'Apple','Series 10').score?.score,100);
  assert.ok(!inspect(watch,'Apple','iPhone 14').score);
  assert.equal(inspect('Portable charger','Example','X',[['Battery cycle life','800 cycles at 80% capacity']]).score?.score,80);
  assert.ok(!inspect('Portable charger','Example','X',[['Battery cycle life','800 cycles at 70% capacity']]).score);
  assert.equal(inspect('Portable charger','Example','X',[['Battery cycle life','800 cycles at 80% capacity'],
    ['Charge cycles to 80% capacity','900']]).view.conflict,true);
});

test('no scoring from charge speed, unsupported units, ranges, or contradictory rows',()=>{
  for (const rows of [[['No-load power','under 0.1 W']],[['No-load power','0.2 W'],['No-load Power','0.1 W']],
    [['Wattage','65 W']],[['No-load power','-1 W']],[['No-load power','3 kWh']]] as Row[][])
    assert.ok(!inspect('USB-C wall charger','Example','X-1',rows).score);
  assert.ok(!inspect('Portable charger','Example','X-1',[['Battery capacity','20000 mAh'],['Cycle life','800']]).score);
  assert.ok(!inspect('Monitor','Example','X-1',[['Network standby power','0.35W']]).score);
  assert.ok(!inspect('Wired mouse','Example','X-1',[['Batteries Required','No'],['Batteries Required','Yes']]).score);
  assert.ok(!inspect('Wireless mouse','Example','X-1',[['User replaceable battery','No']]).score);
  const multi=inspect('Bluetooth speaker','Example','A',[['Battery access','User-replaceable'],['Standby Power','0.1 W']]);
  assert.deepEqual(multi.view.indicators.map(i=>i.kind),['access','standby']);
  for (const value of [NaN,Infinity,0,-1,1.5,20001]) assert.equal(electronicIndicator({kind:'cycles',value}),null);
  assert.deepEqual(electronicIndicator({kind:'cycles',value:799}),{grade:'B',score:80});
  assert.deepEqual(electronicIndicator({kind:'standby',value:0}),{grade:'A',score:100});
});

test('common accessories and mixed listings do not inherit host electronics data',()=>{
  assert.equal(inspect('Bluetooth Soundbar for TV').product.category,'soundbar');
  for (const name of ['Soundbar for TV wall mount','Remote for soundbar','Nintendo Switch Console Controller','Apple EarPods ear tips','USB cable for Google Pixel 9','Sony WH-1000XM5 replacement pads',
    'Apple iPhone 16 Pro Max glass screen protector','Samsung Galaxy S25 silicone case','Apple EarPods replacement ear hooks',
    'Apple Watch band','Apple Watch Series 10 Protective Case','Apple Watch Series 10 screen protector','Projector screen','Soundbar wall mount',
    'Tripod for digital camera','PS5 game controller','Case for Kindle Paperwhite','Stand for Mac mini',
    'Apple AirPods 4 Protective Case','Laptop with Wireless Mouse','Galaxy Buds Pro charging case']) {
    assert.equal(discover(name,[['ASIN',asin]],asin),null,name);
  }
});

test('phone material and carbon figures require the exact reported US capacity and model',()=>{
  for (const [name,model,capacity,carbon] of [['16','A3081',128,56],['16 Plus','A3082',128,60],['17','A3258',256,55]] as const) {
    const title='Apple iPhone '+name;
    const full=title+' '+capacity+'GB';
    const match=inspect(full,'Apple',model);
    assert.ok(match.view.supporting?.detail.includes(carbon+' kg CO₂e'));
    for (const other of [inspect(title,'Apple',model),inspect(full,'Apple','Other'),
      inspect(full,'Apple',model,[['Storage Capacity','512 GB']]),inspect(full+' Renewed','Apple',model)]) {
      assert.equal(other.view.supporting,undefined);
    }
  }
  assert.equal(inspect('Apple iPhone 16 Pro 128GB','Apple','A3081').view.conflict,true);
});

test('published Logitech battery access is not extended to a different variant',()=>{
  for (const [title,model] of [['Logitech POP Icon Keys Bluetooth Keyboard','Y-R0101'],['Logitech POP Mouse Wireless Mouse','MR0092']]) {
    assert.equal(inspect(title,'Logitech',model).score?.score,75);
    assert.equal(inspect(title,'Logitech',model,[['User replaceable battery','No']]).view.conflict,true);
    assert.ok(!inspect(title,'Logitech','Other').score);
  }
});

function profileOf(...args:Parameters<typeof inspect>) {
  const {product,view} = inspect(...args);
  return deviceProfile(product.category,view);
}

test('weighted coverage includes measured zero but never substitutes missing evidence',()=>{
  const pods = profileOf('Apple AirPods Pro 3','Apple','MFHP4LL/A')!;
  assert.deepEqual([pods.coverage,pods.count,pods.overall],[65,3,undefined]);
  assert.equal(pods.values.repair?.min,0);
  assert.equal(pods.values.life,undefined);
  assert.equal(pods.values.energy,undefined);
  assert.equal(pods.values.carbon?.min,50);
  assert.equal(pods.values.materials?.min,40);
  const wired = profileOf('Apple EarPods 3.5mm','Apple','MWU53AM/A')!;
  assert.deepEqual([wired.count,wired.coverage,wired.overall],[0,0,undefined]);
  assert.equal(profileOf('Apple EarPods USB-C','Apple','MWU53AM/A'),undefined);
  for (const [min,max] of [[0,101],[NaN,0],[32,31],[-1,10],[0,Infinity]]) {
    assert.equal(deviceEstimate({repair:{min,max}}).coverage,0);
  }
  const pixel = profileOf('Google Pixel 8 Pro','Google','Pixel 8 Pro')!;
  assert.equal(pixel.values.life?.min,80);
  assert.equal(pixel.coverage,20);
  const galaxy = profileOf('Samsung Galaxy S24','Samsung','SM-S921U')!;
  assert.equal(galaxy.values.materials,undefined); // box paper only
  assert.equal(galaxy.values.life?.min,100);
  const tv = profileOf('OLED TV','Example','TV1',[['Standby power','500 mW']])!;
  assert.equal(tv.values.energy?.min,50);
  assert.equal(tv.coverage,15);
});

test('iPhone intervals preserve minimum disclosures and grade prior to outward rounding',()=>{
  const base = profileOf('Apple iPhone 16 128 GB','Apple','A3081')!;
  assert.deepEqual(base.overall,{min:63,max:80,grade:'B',upperGrade:'A'});
  assert.equal(base.values.energy?.min,60);
  assert.equal(base.values.repair?.min,70);
  assert.equal(base.values.materials?.max,100);
  assert.equal(base.values.materials?.min,30);
  const plus = profileOf('Apple iPhone 16 Plus 128 GB','Apple','A3082')!;
  assert.equal(plus.overall?.max,80);
  assert.equal(plus.overall?.upperGrade,'B');
  const pro = profileOf('Apple iPhone 16 Pro Max','Apple','A3084',[['Storage Capacity','1 TB']])!;
  assert.equal(pro.values.energy?.min,54);
  assert.equal(pro.values.materials?.min,25);
  assert.equal(pro.values.carbon?.min,100*56/(56+97));
  const next = profileOf('Apple iPhone 17 256GB','Apple','A3258')!;
  assert.deepEqual([next.values.materials?.max,next.values.energy?.min,next.count,next.coverage,next.overall],[30,55,4,75,undefined]);
});

test('no composite estimate when storage, condition, generation or model disagree',()=>{
  for (const [title,model,extras] of [
    ['Apple iPhone 16 128GB','A3081',[['Storage Capacity','256 GB']]],
    ['Apple iPhone 16 128GB','A3081',[['Item Condition','Used']]],
    ['Apple iPhone 16 Pro 128GB','A3081',[]],
    ['Apple iPhone 16 Pro Max 128GB','A3084',[]],
    ['Apple iPhone 16 128GB Renewed','A3081',[]],
    ['Apple iPhone 16 128GB','A3286',[]],
    ['Apple iPhone 16 128GB','A3081',[['Cycle life at 80% capacity','800']]],
  ] as [string,string,Row[]][]) {
    assert.equal(profileOf(title,'Apple',model,extras)?.overall,undefined);
  }
  const used = inspect('Apple AirPods Pro 3','Apple','MFHP4LL/A',[['Condition','Refurbished']]);
  assert.equal(used.preview.report,undefined);
  assert.equal(deviceProfile(used.product.category,used.view)?.coverage,0);
});

test('scoped replay of 33 electronic configurations, including all 13 iPhone 16 configurations',()=>{
  const cases:[string,string,string,number][] = [
    ['Apple AirPods Pro 3','Apple','MFHP4LL/A',65],['Apple AirPods 4','Apple','MXP63LL/A',25],
    ['Samsung Galaxy Buds Pro','Samsung','SM-R190',25],['Apple EarPods 3.5mm','Apple','MWU53AM/A',0],
    ['Apple EarPods USB-C','Apple','MYQY3AM/A',0],['Apple EarPods Lightning','Apple','MWTY3AM/A',0],
    ['Sony WH-1000XM4','Sony','WH-1000XM4',0],['Sony WH-1000XM5','Sony','WH-1000XM5',0],
    ['Sony WH-1000XM6','Sony','WH-1000XM6',0],['Logitech POP Mouse','Logitech','MR0092',0],
    ['Logitech POP Icon Keys','Logitech','Y-R0101',0],['Apple iPhone 17 256 GB','Apple','A3258',75],
    ['Google Pixel 9 Pro','Google','Pixel 9 Pro',20],['Google Pixel 8a','Google','Pixel 8a',20],
    ['Google Pixel 7','Google','Pixel 7',20],['Samsung Galaxy S25','Samsung','SM-S931U',20],
    ['Samsung Galaxy S24','Samsung','SM-S921U',20],['Apple Watch Series 10','Apple','Series 10',20],
    ['Apple iPad Air','Apple','iPad Air',20],['Apple MacBook Air M2','Apple','MacBook Air M2',20],
  ];
  for (const [version,model,footprints] of [
    ['16','A3081',[56,61,74]],['16 Plus','A3082',[60,64,77]],
    ['16 Pro','A3083',[66,72,84,95]],['16 Pro Max','A3084',[null,74,86,97]],
  ] as const) {
    footprints.forEach((kg,index)=>{
      if (!kg) return;
      const title = 'Apple iPhone '+version+' '+['128GB','256GB','512GB','1TB'][index];
      cases.push([title,'Apple',model,100]);
      assert.equal(inspect(title,'Apple',model).view.supporting?.footprintKg,kg);
      const renewed=inspect(title+' (Renewed)','Apple','');
      assert.equal(renewed.preview.launchReference?.model,model,title);
      assert.equal(renewed.preview.launchReference?.view.supporting?.footprintKg,kg,title);
      assert.equal(deviceProfile('smartphone',renewed.view)?.coverage,0,title);
    });
  }
  assert.equal(cases.length,33);
  for (const [title,brand,model,expected] of cases) {
    const {view,product} = inspect(title,brand,model);
    const profile = deviceProfile(product.category,view);
    assert.equal(profile?.coverage,expected,title);
    assert.equal(!!profile?.overall,expected===100,title);
    assert.doesNotMatch(JSON.stringify(product),/footprintKg|coverage|teardown|\.pdf|repairScore/);
  }
});
