import test from 'node:test';
import assert from 'node:assert/strict';
import { electronicIndicator } from '../src/worker/domain';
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
