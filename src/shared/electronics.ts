import type { Category, Product } from './products';
import { MANUFACTURER_REPORTS_V1, ELECTRONICS_V1 as rule, electronicIndicator, type ElectronicInput } from '../worker/domain';

// Ephemeral display data. Do not add these inferences to Product, exports or submissions.
export const electronicTips = {
  headphones:'Check whether the earbuds and case can be serviced separately. For wired models, check the plug and cable.',
  mouse:'Check whether you can replace the battery or use the mouse over a cable.',
  keyboard:'Look for a replaceable battery, keycaps and a detachable cable.',
  speaker:'Check for battery replacement and whether wired playback works without charging.',
  smartphone:'Compare battery service options, promised updates and charge cycles at 80% capacity.',
  tablet:'Check the support period, battery service and whether your existing charger works.',
  laptop:'Compare battery replacement, memory and storage upgrades on the exact configuration.',
  'power-bank':'Compare usable output energy at the same voltage. Cell capacity alone does not show charging losses.',
  battery:'Compare the same chemistry and size. Check cycle life at the same remaining capacity.',
  'usb-charger':'Check no-load power and supported charging protocols. Rated output is not idle consumption.',
  monitor:'Compare the same screen size and resolution using annual energy or on-mode watts.',
  tv:'Compare annual use at the same size and brightness. Network standby can use more power.',
  printer:'Compare sleep power and cartridge yield at the same print coverage. Check automatic duplex printing.',
  smartwatch:'Check battery service, support lifetime and compatibility with your existing bands and charger.',
  'e-reader':'Check battery and screen repair options and how long software updates will continue.',
  camera:'Check for replaceable batteries and compatibility with lenses you already own.',
  desktop:'Check memory, storage and graphics upgrades before comparing idle power.',
  'game-console':'Compare the same standby settings. Background downloads and controller charging change power use.',
  projector:'Compare power at the same brightness and check whether the light source can be replaced.',
  soundbar:'Check standby draw with wireless wake disabled and whether the subwoofer is included.',
} satisfies Partial<Record<Category,string>>;

type ElectronicsCategory = keyof typeof electronicTips;
type Access = keyof typeof rule.access;
type Row = [string,string];
export type Reference = {
  name:string; url:string; detail:string; scope:'Model'|'Family';
  repairScore?:number;
  checked?:string;
  supportYears?:number;
  footprintKg?:number;
  recycled?:{percent:number;lowerBound:boolean};
  chargingReductionMin?:number;
};
export type ElectronicView = {
  tip:string;
  missing?:string;
  reference?:Reference;
  referenceIndicator?:boolean;
  supporting?:Reference;
  teardown?:Reference;
  airPodsReport?:Reference;
  indicators:ElectronicInput[];
  facts:string[];
  conflict?:boolean;
};
const source = (name:string,url:string,detail:string,scope:Reference['scope']='Model'):Reference =>
  ({name,url,detail,scope});

const earPods = {
  'MWU53AM/A':'3.5 mm', 'MWTY3AM/A':'Lightning', 'MYQY3AM/A':'USB-C',
} as const;
const sony = {
  'WH-1000XM4':'wh1000xm4/v1/en/contents/TP0002752734',
  'WH-1000XM5':'wh1000xm5/v1/en/contents/TP1000534744',
  'WH-1000XM6':'2984/v1/en/contents/TP1001856898',
} as const;
const apple = 'https://support.apple.com/en-us/';
const repair = 'https://www.ifixit.com/';
function teardown(name:string,path:string,score:number):Reference {
  return {...source('iFixit · '+name,repair+path,'Repairability · '+score+'/10 in iFixit’s teardown.'),repairScore:score};
}
export const airPodsRepair = ()=>teardown('AirPods Pro 3','News/113507/airpods-pro-3-teardown-still-a-tragedy',0);
// US launch configurations. The report tables give distinct footprints by capacity.
const base16 = {pdf:'iPhone_16_and_iPhone_16_Plus_PER_Sept2024',recycled:30,energy:60};
const pro16 = {pdf:'iPhone_16_Pro_and_iPhone_16_Pro_Max_PER_Sept2024',recycled:25,energy:54};
const phoneReports:Record<string,{name:string;pdf:string;recycled:number;energy:number;kg:Record<number,number>}> = {
  A3081:{...base16,name:'16',kg:{128:56,256:61,512:74}},
  A3082:{...base16,name:'16 Plus',kg:{128:60,256:64,512:77}},
  A3083:{...pro16,name:'16 Pro',kg:{128:66,256:72,512:84,1024:95}},
  A3084:{...pro16,name:'16 Pro Max',kg:{256:74,512:86,1024:97}},
  A3258:{name:'17',pdf:'iPhone_17_PER_Sept2025',recycled:30,energy:55,kg:{256:55}},
};
const excluded = /\b(?:refurbished|renewed|used|remanufactured|open[- ]box|pre[- ]owned|bundles?|multipack|replacement|compatible with|replica|aftermarket|pack of \d+|\d+[- ]pack)\b/i;

function phoneCapacity(title:string,data:Row[]) {
  const size = (n:string,unit:string)=>Number(n)*(unit.toLowerCase()==='tb'?1024:1);
  const storage = [...title.matchAll(/\b(\d+)\s*(gb|tb)\b/gi)].map(m=>size(m[1],m[2]));
  for (const [k,v] of data) {
    if (/^(?:memory storage capacity|storage capacity|internal storage)$/.test(k)) {
      const parsed = v.match(/^(\d+)\s*(gb|tb)$/i);
      storage.push(parsed ? size(parsed[1],parsed[2]) : NaN);
    }
  }
  return storage.every(n=>n===storage[0]) ? storage[0] : undefined;
}

// Keep US launch evidence separate from the listing, including its model identifier.
export function phoneLaunchReference(p:Product,title:string,rows:Row[]) {
  if (p.category!=='smartphone' || p.brand.toLowerCase()!=='apple') return;
  const version=title.match(/^(?:apple )?iphone (16(?: pro max| pro| plus)?)(?=[ ,(-]|$)/i);
  if (!version || /\+|\b(?:iphone|pro|max|plus|mini|air|se|galaxy|pixel|bundles?|replacement|replica|case|protector|pack|multipack|compatible|aftermarket|international|global)\b/i.test(title.slice(version[0].length))) return;
  const data:Row[]=rows.map(([label,value])=>[label.trim().toLowerCase(),value.trim()]);
  const capacity=phoneCapacity(title,data);
  const entry=Object.entries(phoneReports).find(([,r])=>r.name.toLowerCase()===version[1].toLowerCase());
  if (!entry || !capacity || !entry[1].kg[capacity]) return;
  const [model,report]=entry;
  if (title.match(/\bA\d{4}\b/gi)?.some(code=>code.toUpperCase()!==model)) return;
  const family='iPhone '+report.name;
  const matches=(value:string)=>!value || value.toUpperCase()===model || value.replace(/^apple /i,'').toLowerCase()===family.toLowerCase();
  if (!matches(p.model) || data.some(([k,v])=>k==='model name' && !matches(v))) return;
  const used=/\b(?:renewed|refurbished|used|remanufactured|open[- ]box|pre[- ]owned)\b/i.test(title)
    || data.some(([k,v])=>/^(?:condition|item condition)$/.test(k) && !/^new$/i.test(v));
  if (!used && p.model) return;
  const name=family+' · '+(capacity===1024?'1 TB':capacity+' GB');
  const view=electronics({category:p.category,brand:p.brand,model,specs:{}},name,[]);
  if (!view?.supporting || !view.teardown || !view.reference) return;
  return {name,model,used,view};
}

type Lookup = Pick<ElectronicView,'airPodsReport'|'reference'|'supporting'|'teardown'|'conflict'> & {input?:ElectronicInput};
function modelReference(p:Pick<Product,'category'|'brand'|'model'>, title:string, report:boolean, data:Row[]):Lookup {
  const brand = p.brand.toLowerCase();
  const model = p.model.toUpperCase();
  if (!model || !brand || excluded.test(title) || excluded.test(model)) return {};
  if (data.some(([k,v])=>/^(?:condition|item condition)$/.test(k) && !/^new$/i.test(v))) return {};
  if (brand==='logitech' && !/\b(?:combo|set|bundle)\b/i.test(title)) {
    const logi = 'https://support.logi.com/hc/';
    if (p.category==='keyboard' && /\bpop icon keys\b/i.test(title) && /^(?:Y-R0101|920-013049|920-013051|920-012935)$/.test(model))
      return {input:{kind:'access',value:'user'},reference:source('Logitech · POP Icon Keys',
        logi+'en-us/articles/24839020168087-Specification-POP-Icon-Keys','Two user-replaceable AAA batteries.')};
    if (p.category==='mouse' && /\bpop mouse\b/i.test(title) && /^(?:MR0092|910-006624)$/.test(model))
      return {input:{kind:'access',value:'user'},reference:source('Logitech · POP Mouse',
        logi+'en-150/articles/4404835601431-Specification-POP-Mouse','One user-replaceable AA battery.')};
  }
  if (p.category==='headphones') {
    if (brand==='apple' && ((Object.hasOwn(earPods,model) && /\bairpods\b/i.test(title))
      || (/\bearpods\b/i.test(title) && ['MFHP4LL/A','MXP63LL/A','MXP93LL/A'].includes(model)))) return {conflict:true};
    if (brand==='apple' && /^(?:apple )?earpods\b/i.test(title) && Object.hasOwn(earPods,model)) {
      const plug = earPods[model as keyof typeof earPods];
      const connectors = [/\b3\.5\s*mm\b/i,/\blightning\b/i,/\busb[- ]?c\b/i];
      const found = connectors.flatMap((r,i)=>r.test(title)?[Object.values(earPods)[i]]:[]);
      if (found.length!==1 || found[0]!==plug || /\b(?:wireless|bluetooth|airpods|charging case)\b/i.test(title)) return {conflict:true};
      return {input:{kind:'access',value:'independent'},
        reference:source('Apple · EarPods',apple+'108042',plug+' wired playback. No separate headset charge is needed. Check your device’s port.')};
    }
    if (brand==='sony' && Object.hasOwn(sony,model) && title.toUpperCase().match(/\bWH-1000XM\d+\b/g)?.join()===model
      && /^(?:sony )?wh-1000xm[456]\b/i.test(title)) {
      return {input:{kind:'access',value:'independent'},
        reference:source('Sony · '+model,'https://helpguide.sony.net/mdr/'+sony[model as keyof typeof sony]+'.html',
          'Basic audio works with the supplied cable and power off. Noise cancellation and Bluetooth need power.')};
    }
    if (brand==='apple' && report && model==='MFHP4LL/A') {
      const pods = MANUFACTURER_REPORTS_V1.airpods;
      return {
        reference:airPodsRepair(),
        airPodsReport:{...source('Apple · AirPods Pro 3',pods.url,'US launch model'),
          footprintKg:pods.carbon,recycled:{percent:pods.recycled,lowerBound:false},checked:'2026-12-28'},
      };
    }
    if (brand==='apple' && /^(?:apple )?airpods 4\b/i.test(title) && model==='MXP63LL/A'
      && !/\b(?:anc|noise cancel\w*|pro|max)\b/i.test(title)) {
      return {reference:teardown('AirPods 4','Device/AirPods_4',0)};
    }
    if (brand==='samsung' && /^SM-R190(?:[A-Z0-9]{6})?$/.test(model) && /^(?:samsung )?galaxy buds pro\b(?! \d)/i.test(title)) {
      return {reference:teardown('Galaxy Buds Pro','Teardown/Samsung+Galaxy+Buds+Pro+Teardown/140125',3)};
    }
  }
  // Published design targets apply to a family, not the health of an individual battery.
  function cycles(n:number, name:string,url:string,detail:string):Lookup {
    return {reference:source(name,url,detail,'Family'),input:{kind:'cycles',value:n}};
  }
  if (p.category==='smartphone') {
    if (/\b(?:charger|screen|lens|wallet|camera|phone) (?:cover|protector|mount|case|replacement)\b/i.test(title)
      || /\b(?:for|fits) (?:an? )?(?:apple |google |samsung )?(?:iphone|pixel|galaxy)\b/i.test(title)) return {};
    const iphone = title.match(/^(?:apple )?iphone (1[1-7])(?:e)?\b/i);
    if (iphone && brand==='apple' && (title.match(/\biphone\b/gi)?.length===1) && !/\b(?:se|air)\b/i.test(title)) {
      if (/\b(?:galaxy|pixel|ipad|airpods|earpods|macbook)\b/i.test(model) || Object.hasOwn(earPods,model) ||
        (/iphone\s*\d/i.test(model) && model.match(/IPHONE\s*(\d+)/)?.[1]!==iphone[1])) return {conflict:true};
      const result = cycles(Number(iphone[1])>=15?1000:500,'Apple · iPhone',apple+'106348','Original battery design target under ideal conditions.');
      if (Object.hasOwn(phoneReports,model)) {
        const report = phoneReports[model];
        const version = title.match(/^(?:apple )?iphone (1[67]e?(?: (?:pro max|pro|plus))?)\b/i);
        if (!version || version[1].toLowerCase()!==report.name.toLowerCase()
          || /^\s*\+|\b(?:pro|max|plus|mini)\b/i.test(title.slice(version[0].length))) return {conflict:true};
        const capacity = phoneCapacity(title,data);
        if (capacity && report.kg[capacity]) {
          const kg = report.kg[capacity];
          const latest = model==='A3258';
          const unit = capacity===1024 ? '1 TB' : capacity+' GB';
          result.supporting = source('Apple · Environmental report','https://www.apple.com/environment/pdf/products/iphone/'+report.pdf+'.pdf',
            'US iPhone '+report.name+' · '+unit+' at launch. '+kg+' kg CO₂e over its life cycle. '+
            (latest?'30% recycled content. Fiber-based packaging.':'Over '+report.recycled+'% recycled content.'));
          result.supporting.footprintKg = kg;
          result.supporting.checked = '2026-12-28';
          result.supporting.recycled = {percent:report.recycled,lowerBound:!latest};
          result.supporting.chargingReductionMin = report.energy;
          if (!latest) {
            const path = model==='A3081' ? 'News/100352/we-hot-wired-the-iphone-16'
              : 'News/100693/more-modular-than-ever-before-iphone-16-pro-and-pro-max-teardown';
            result.teardown = teardown('iPhone '+report.name,path,7);
            result.teardown.checked = '2026-12-28';
          }
        }
      }
      return result;
    }
    const pixel = title.match(/^(?:google )?pixel (6a?|7a?|8a?|9a?|10a?)\b/i);
    if (pixel && brand==='google' && title.match(/\bpixel\b/gi)?.length===1) {
      if (/\b(?:iphone|galaxy|ipad|buds)\b/i.test(model) ||
        (/pixel\s*\d/i.test(model) && model.match(/PIXEL\s*(\d+A?)/)?.[1]!==pixel[1].toUpperCase())) return {conflict:true};
      const result = cycles(/^(?:8a|9|10)/i.test(pixel[1])?1000:800,'Google · Pixel',
        'https://support.google.com/pixelphone/answer/15738128?hl=en','Approximate design life with recommended charging.');
      if (/^(?:8|9|10)/.test(pixel[1])) result.supporting = source('Google · Updates',
        'https://support.google.com/pixelphone/answer/4457705?hl=en','7 years of OS and security updates from first US store availability.','Family');
      if (result.supporting) result.supporting.supportYears = 7;
      return result;
    }
    const galaxy = title.match(/^(?:samsung )?galaxy s(24|25)\b/i);
    if (brand==='samsung' && galaxy && !/\b(?:fe|edge|fan edition)\b/i.test(title)) {
      const family = galaxy[1];
      const variant = /\bultra\b/i.test(title) ? '8' : /s2[45]\+|\bplus\b/i.test(title) ? '6' : '1';
      const expected = family==='25' ? 'SM-S93' : 'SM-S92';
      if (!model.startsWith(expected+variant) || !/^SM-S9\d\d[A-Z0-9]{0,7}$/.test(model)) return {};
      const announcement = family==='25' ? 'samsung-galaxy-s25-series-sets-standard-of-ai-phone-true-ai-companion-unpacked2025'
        : 'enter-new-era-of-mobile-ai-samsung-galaxy-s24-series';
      const reference = source('Samsung · Galaxy S'+family,'https://news.samsung.com/us/'+announcement+'/',
        '7 generations of OS upgrades and 7 years of security updates from launch.','Family');
      reference.supportYears = 7;
      const result:Lookup = {reference};
      if (family==='25' && /^SM-S931U1?$/.test(model)) result.supporting = source('Samsung · Life cycle',
        'https://pages.samsung.com/us/epeat/PCF_Galaxy_S25.pdf#page=4',
        '48 kg CO₂e for the US destination scenario. Vietnam plant, SM-S931, 2025 study.','Family');
      if (family==='24' && variant==='1') result.supporting = source('Samsung · Packaging',
        'https://www.samsung.com/global/sustainability/landing_hub-file/AY_wBhhKBSUALYNu/Galaxy_S24_Environmental_Report_EN.pdf#page=5',
        'Samsung reports 100% recycled paper for the box. This applies to the paper only.','Family');
      return result;
    }
  }
  if (brand==='apple' && p.category==='tablet' && /^(?:apple )?ipad\b/i.test(title) && !/\b(?:iphone|macbook)\b/i.test(model))
    return cycles(1000,'Apple · iPad',apple+'118418','Original battery design target. Actual retention depends on use.');
  if (brand==='apple' && p.category==='smartwatch' && !/\b(?:iphone|ipad|macbook|airpods|earpods)\b/i.test(model) && /^apple watch (?:series \d+|ultra|se)\b/i.test(title))
    return cycles(1000,'Apple · Watch','https://www.apple.com/batteries/service-and-recycling/',
      'Apple describes up to 80% capacity after 1,000 full charge cycles. Actual results vary.');
  if (brand==='apple' && p.category==='laptop' && /^(?:apple )?(?:20\d\d )?macbook (air|pro)\b/i.test(title)
    && /\bm[1-5]\b/i.test(title) && !/\b(?:iphone|ipad)\b/i.test(model))
    return cycles(1000,'Apple · MacBook',apple+'102888','Maximum cycle count for this Mac family. Check the exact model and battery condition.');
  return {};
}

const needs = {
  headphones:'battery access or a repair assessment', mouse:'battery access', keyboard:'battery access',
  speaker:'battery access or standby watts', smartphone:'battery cycles at 80% capacity',
  tablet:'battery cycles at 80% capacity', laptop:'battery cycles at 80% capacity',
  'power-bank':'battery cycles at 80% capacity', battery:'battery cycles at 80% capacity',
  'usb-charger':'no-load power in watts', tv:'standby power in watts', monitor:'standby power in watts',
  printer:'standby power in watts',
  smartwatch:'battery cycles or replacement details', 'e-reader':'battery cycles or replacement details',
  camera:'battery access or cycle life', desktop:'standby power in watts', 'game-console':'standby power in watts',
  projector:'standby power in watts', soundbar:'standby power in watts',
} satisfies Record<ElectronicsCategory,string>;

// A qualified range, mixed units or two differing readings cannot be used as a point estimate.
function reading(rows:Row[],label:RegExp,pattern:RegExp) {
  const values = rows.filter(([k])=>label.test(k)).map(([,v])=>{
    const m = v.match(pattern);
    if (!m) return NaN;
    const n = Number(m[1].replaceAll(',',''));
    return m[2]?.toLowerCase()==='mw' ? n/1000 : n;
  });
  if (!values.length) return undefined;
  return values.every(n=>n===values[0]) ? values[0] : NaN;
}

export function electronics(p:Pick<Product,'category'|'brand'|'model'|'specs'>,title:string,rows:Row[],report=false):ElectronicView|undefined {
  if (!Object.hasOwn(electronicTips,p.category)) return;
  const category = p.category as ElectronicsCategory;
  const view:ElectronicView = {tip:electronicTips[category],indicators:[],facts:[]};
  const data:Row[] = rows.map(([key,value])=>{
    const label = key.trim().toLowerCase();
    const text = value.trim();
    // The capacity condition can appear on either side of a specification row.
    if (/^(?:battery )?(?:charge cycles|cycle life|endurance in cycles|cycles)$/.test(label)) {
      const qualified = text.match(/^(.+?) (?:at|to) 80% (?:remaining )?capacity$/i);
      if (qualified) return [label+' at 80% capacity',qualified[1]];
    }
    return [label,text];
  });
  const match = modelReference(p,title.replace(/[‐‑]/g,'-'),report,data);
  const fail = ():ElectronicView=>({tip:view.tip,conflict:true,indicators:[],facts:[],
    missing:'Check this variant. Its model or specifications are unclear or inconsistent.'});
  if (match.conflict) return fail();
  if (match.reference) view.reference = match.reference;
  if (match.airPodsReport) view.airPodsReport = match.airPodsReport;
  if (match.supporting) view.supporting = match.supporting;
  if (match.teardown) view.teardown = match.teardown;
  if (match.input) { view.referenceIndicator = true; view.indicators.push(match.input); }
  const values = (label:RegExp)=>data.filter(([k])=>label.test(k)).map(([,v])=>v.toLowerCase());
  const isPeripheral = ['headphones','keyboard','mouse','speaker','smartwatch','e-reader','camera'].includes(category);
  if (isPeripheral) {
    const connection = [title,...values(/^(?:connectivity technology|connectivity|connection type)$/)].join(' ');
    const wireless = /\b(?:wireless|bluetooth|cordless)\b/i.test(connection);
    const wired = /\b(?:wired|corded|passive)\b/i.test(connection);
    const required = values(/^batter(?:y|ies) required\??$/);
    const batteries = values(/^(?:batteries|battery type|battery description)$/);
    const battery = !!(p.specs.mah || p.specs.wh || p.specs.hours || required.includes('yes') ||
      batteries.some(v=>/\b(?:lithium|li-ion|rechargeable|aaa?)\b/.test(v)));
    if (wired || wireless) view.facts.push(wireless ? (wired?'Wired + wireless':'Wireless'):'Wired');
    const access = new Set<Access>();
    if (match.input?.kind==='access') access.add(match.input.value);
    if (match.input?.kind==='access' && p.brand.toLowerCase()==='apple' && (battery || wireless)) return fail();
    if (required.includes('no') && (battery || required.some(v=>v!=='no'))) return fail();
    if (['headphones','mouse','keyboard','speaker'].includes(category) && wired && !wireless && !battery &&
      required.includes('no') && !/\b(?:rechargeable|charging|battery powered)\b/i.test(title)) access.add('independent');
    if (batteries.some(v=>/^(?:\d+\s*(?:x\s*)?)?aaa?\s+(?:batter(?:y|ies)\s+)?required\.?(?:\s*\((?:not )?included\))?$/i.test(v))) access.add('user');
    for (const v of values(/^(?:battery replaceability|battery replacement|battery access)$/)) {
      if (/^(?:user[- ]replaceable|end user|by user)$/.test(v)) access.add('user');
      else if (/^(?:professional only|technician only|service center only)$/.test(v)) access.add('technician');
      else if (/^non[- ]replaceable$/.test(v)) access.add('sealed');
      else return fail();
    }
    const user = values(/^user[- ]replaceable battery\??$/);
    if (user.includes('yes')) access.add('user');
    if (user.some(v=>v!=='yes') && access.has('user')) return fail();
    if (access.has('independent') && match.input?.kind==='access' && access.size>1 && p.brand.toLowerCase()==='sony') {
      // A wired fallback says nothing about who can replace the Bluetooth battery.
      access.delete('independent');
    }
    if (access.size>1 || (required.includes('no') && access.size && !access.has('independent'))) return fail();
    if (access.size && match.input?.kind!=='access') view.indicators.push({kind:'access',value:[...access][0]});
  }
  if (isPeripheral || ['laptop','smartphone','tablet','battery','power-bank'].includes(category)) {
    const n = reading(data,/^(?:battery )?(?:charge cycles|cycle life|endurance in cycles|cycles) (?:at|to) 80% (?:remaining )?capacity$/,
      /^((?:\d{1,3}(?:,\d{3})+|\d+))\s*(?:charge )?(?:cycles?)?$/i);
    if (n!==undefined) {
      if ((view.indicators.some(i=>i.kind==='access' && i.value==='independent') && p.brand.toLowerCase()!=='sony')
        || (match.input?.kind==='cycles' && match.input.value!==n)) return fail();
      if (match.input?.kind!=='cycles') view.indicators.push({kind:'cycles',value:n});
    }
  }
  const watts = /^(\d+(?:\.\d+)?)\s*(mW|W|watts?)$/i;
  if (['tv','monitor','printer','speaker','desktop','game-console','projector','soundbar'].includes(category)) {
    const n = reading(data,/^(?:standby (?:power|power consumption|wattage)|power consumption \(standby\))$/,watts);
    if (n!==undefined) view.indicators.push({kind:'standby',value:n});
  }
  if (category==='usb-charger') {
    const n = reading(data,/^(?:no[- ]load (?:power|power consumption)|power consumption \(no[- ]load\))$/,watts);
    if (n!==undefined) view.indicators.push({kind:'idle',value:n});
  }
  if (view.indicators.some(input=>!electronicIndicator(input))) return fail();
  if (view.indicators.length>1) {
    for (const i of view.indicators.slice(1)) {
      if (i.kind==='cycles') view.facts.push(i.value+' cycles at 80%');
      if (i.kind==='standby') view.facts.push(i.value+' W standby');
    }
  }
  if (!view.indicators.length && !view.reference) view.missing = 'Not rated · Need '+needs[category]+'.';
  return view;
}
