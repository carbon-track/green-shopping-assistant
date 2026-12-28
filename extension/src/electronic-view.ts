import { ELECTRONICS_V1 as rule, electronicIndicator, INDICATORS_V1, type ElectronicInput } from '../../src/worker/domain';
import type { Product } from '../../src/shared/products';
import type { ElectronicView } from '../../src/shared/electronics';
import { comparison, energyExample, repairScale } from './device-charts';
import { scoreBlock, scoreDetails } from './score-block';

const accessText = {
  independent:'No charging needed for basic use',
  user:'User-replaceable battery',
  technician:'Professional replacement only',
  sealed:'Non-replaceable battery',
};
const energyDirectories:Partial<Record<Product['category'],string>> = {
  monitor:'qbg3-d468', tv:'pd96-rr3d', laptop:'rxdj-2c88', desktop:'rxdj-2c88', printer:'t2v6-g4nf',
};

function indicatorCopy(input:ElectronicInput,category:Product['category']) {
  const {sources,access} = rule;
  if (input.kind==='access') return {
    title:'Battery upkeep',value:input.value==='independent' && category==='headphones' ? 'Wired playback without charging' : accessText[input.value],url:sources.access,
    basis:`EcoPick assigns ${access.independent} for basic use without an onboard charge, ${access.user} for user replacement, ${access.technician} for professional replacement and ${access.sealed} for a non-replaceable battery. Optional powered features are excluded. The EU battery regulation informs the distinction. EcoPick sets the points.`,
  };
  if (input.kind==='cycles') return {
    title:'Battery cycle life',value:input.value+' cycles at 80% capacity',url:sources.cycles,
    basis:`100 × cycles ÷ ${rule.cycleReference}, capped at 100. EcoPick uses a common cycle benchmark. Conditions vary by manufacturer. This does not measure current battery health.`,
  };
  const idle = input.kind==='idle';
  const ref = idle ? rule.idleReference : rule.standbyReference;
  return {
    title:idle?'No-load power':'Standby power',value:input.value+' W',url:idle?sources.idle:
      category==='tv'||category==='monitor'?sources.display:sources.standby,
    basis:`100 × ${ref} ÷ (${ref} + measured watts). EcoPick uses ${ref} W as a comparison point inspired by EU power limits. Compare only the same mode and device type. This does not test legal compliance or active use.`,
  };
}

function link(label:string,href:string) {
  const el = document.createElement('a');
  el.href = href;
  el.textContent = label;
  el.target = '_blank';
  el.rel = 'noopener noreferrer';
  return el;
}

function result(input:ElectronicInput, product:Product, full:boolean, origin:string) {
  const score = electronicIndicator(input)!;
  const display = indicatorCopy(input,product.category);
  const card = scoreBlock(score.grade,String(score.score),display.title+' estimate',display.value+' · '+origin);
  const nodes:HTMLElement[] = [card];
  if (!full) return nodes;
  const more = scoreDetails({
    grade:score.grade,bands:INDICATORS_V1.bands,version:rule.version,
    basis:display.basis+' This grade covers one indicator only.',source:display.url,
  });
  nodes.push(input.kind==='standby'||input.kind==='idle' ? energyExample(input) : comparison(input));
  nodes.push(more);
  return nodes;
}

export function electronicSummary(product:Product,view:ElectronicView,full:boolean) {
  const box = document.createElement('div');
  box.className = 'electronics';
  const {reference,indicators} = view;
  const primary = indicators[0];
  if (primary) box.append(...result(primary,product,full,view.referenceIndicator && reference ? reference.scope+' match · Unverified' : 'Unverified'));
  for (const ref of [reference,full ? view.supporting : undefined,full ? view.teardown : undefined]) {
    if (!ref) continue;
    const source = document.createElement('div');
    source.className = 'device-source';
    const info = document.createElement('p');
    info.textContent = ref.detail;
    const date = document.createElement('small');
    date.textContent = 'Checked '+(ref.checked??rule.checked);
    if (ref.repairScore!==undefined) {
      if (full) source.append(repairScale(ref.repairScore));
      else {
        const value = document.createElement('strong');
        value.textContent = ref.repairScore+'/10';
        info.className = 'repair-summary';
        info.replaceChildren('Repairability',value);
        source.append(info);
      }
    } else if (full || !view.referenceIndicator) source.append(info);
    source.append(link(ref.name,ref.url),date);
    box.append(source);
  }
  if (view.missing) {
    const note = document.createElement('p');
    note.className = 'unrated';
    note.textContent = view.missing;
    box.append(note);
  }
  if (full) {
    for (const input of indicators.slice(1)) box.append(...result(input,product,true,'Unverified'));
    const tip = document.createElement('div');
    tip.className = 'device-tip';
    tip.textContent = product.category==='headphones' && primary?.kind==='access' && primary.value==='independent'
      ? 'Check whether the cable can be replaced if it wears out.' : view.tip;
    box.append(tip);
    const directory = energyDirectories[product.category];
    if (directory) tip.append(link('ENERGY STAR directory','https://data.energystar.gov/d/'+directory));
  }
  return box;
}

export const electronicsCss = `
.electronics {display:grid;gap:10px;font:14px/1.45 var(--rounded,system-ui);color:#334f41;grid-template-columns:minmax(0,1fr)}
.electronics .score div {min-width:0}
.electronics .score {padding:12px;gap:12px}
.device-source {font-size:13px;overflow-wrap:anywhere}
.device-source p {margin-bottom:3px}
.device-source .repair-summary {display:flex;align-items:center;justify-content:space-between;
  color:#113f2c;font:650 14px/1.2 var(--rounded,system-ui)}
.repair-summary strong {font-size:18px}
.device-source small {display:inline-block;font-size:12px;margin-left:7px;color:#526359}
.dialog:not([data-appearance=pico]):has(.electronics) .product-header .product-name {font-size:14px}
.dialog .electronics .score small {font-size:11.5px}
.device-tip {display:grid;grid-template-columns:20px minmax(0,1fr);gap:8px;
  padding:13px 14px;background:#edf6e7;border-radius:16px}
.device-tip a {grid-column:2;justify-self:start}
#analysis .electronics:has(.score) {padding:0}
#analysis .electronics > :not(.score,.device-tip) {margin-inline:6px}
`;
