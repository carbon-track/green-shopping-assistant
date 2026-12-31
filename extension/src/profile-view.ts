import {INDICATORS_V1, ELECTRONICS_V1, DEVICE_PROFILE_V1 as rule, type FactorRange} from '../../src/worker/domain';
import {deviceProfile,type DeviceProfile} from '../../src/shared/device-profile';
import type {Preview} from './product-preview';
import {factors,labelCenters,radarBox,radarGeometry,radarViewBox} from '../../src/shared/radar';

const names = {carbon:'Carbon',repair:'Repair',life:'Lifespan',materials:'Materials',energy:'Energy'};
const needs = {
  carbon:'A life-cycle footprint with matching configuration, boundaries and reference.',
  repair:'An independent device repair score. Battery upkeep alone cannot establish repairability.',
  life:'Battery cycles at 80% capacity or a documented security support period.',
  materials:'Recycled content by device weight. Packaging alone is excluded.',
  energy:'A comparable charging efficiency, standby or no-load measurement.',
};

function html<T extends keyof HTMLElementTagNameMap>(tag:T,cls:string,text?:string) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  return el;
}

export function points(range:FactorRange) {
  return range.min===range.max ? String(Math.round(range.min)) : range.min+'–'+range.max;
}

function svg(tag:string,attrs:Record<string,string|number>) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,String(value));
  return el;
}

// A missing observation has no radius. A measured zero belongs at the origin.
function radar(profile:DeviceProfile,launchReference=false) {
  const plot = html('div','radar');
  plot.setAttribute('role','group');
  plot.setAttribute('aria-label','Factor scores and evidence');
  const chart = svg('svg',{viewBox:radarViewBox,class:'factor-plot','aria-hidden':'true'});
  const {paths,dots}=radarGeometry(profile);
  for (const {d,cls,factor} of paths) {
    const path=svg('path',{d,class:cls});
    if (factor) path.setAttribute('data-factor',factor);
    chart.append(path);
  }
  for (const {factor,cx,cy} of dots) chart.append(svg('circle',{cx,cy,r:4.5,'data-factor':factor}));
  const info = html('div','factor-info');
  info.setAttribute('aria-live','polite');
  plot.append(chart);
  const buttons:HTMLButtonElement[] = [];
  const initial = Math.max(0,factors.findIndex(key=>profile.values[key]));
  function show(i:number) {
    const key = factors[i];
    const result = profile.values[key];
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
    for (const mark of chart.querySelectorAll('[data-factor]')) {
      mark.classList.toggle('selected',mark.getAttribute('data-factor')===key);
    }
    const title = html('strong','',names[key]+' · '+rule.weights[key]+'% weight');
    const basis=launchReference && key==='carbon' && result?.source?.footprintKg
      ? result.source.footprintKg+' kg CO₂e over the model’s life cycle, including packaging. The comparison baseline is '+rule.referenceKg.smartphone+' kg CO₂e (US iPhone 16, 128 GB).'
      : result?.basis;
    info.replaceChildren(title,html('p','',basis??needs[key]));
    if (result?.source) {
      const source = result.source;
      const link = html('a','',source.name);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      info.append(link,html('small','',source.scope+' · Checked '+(source.checked??ELECTRONICS_V1.checked)));
    } else info.append(html('small','',result?'Listing · Unverified':'Missing evidence'));
  }
  for (const [i,key] of factors.entries()) {
    const result = profile.values[key];
    const [left,top] = labelCenters[i];
    const button = html('button','axis-button',names[key]);
    button.type = 'button';
    button.style.left = 50+left/radarBox.width*100+'%';
    button.style.top = (radarBox.centerY+top)/radarBox.height*100+'%';
    button.append(html('b','',result?points(result):'—'));
    button.setAttribute('aria-label',names[key]+(result?' '+points(result)+' out of 100':', missing evidence'));
    button.dataset.factor = key;
    button.classList.toggle('missing',!result);
    button.onclick = ()=>show(i);
    buttons.push(button);
    plot.append(button);
  }
  show(initial);
  const wrap = html('div','factor-body');
  wrap.append(plot,info);
  if (launchReference) return wrap;
  const method = html('details','profile-method');
  const weights=(present:boolean)=>factors.filter(key=>!!profile.values[key]===present)
    .map(key=>names[key]+' '+rule.weights[key]+'%');
  method.append(html('summary','','How coverage works'),
    html('p','',weights(true).join(' + ')+' = '+profile.coverage+'%'));
  if (!profile.overall) method.append(html('p','','Missing · '+weights(false).join(' · ')));
  method.append(
    html('p','','Coverage adds the weights of factors with data. A measured zero counts toward coverage. A dash means missing evidence. Scores run from 0 at the center to 100 at the edge.'),
    html('p','','Separate sectors show available scores. With all five factors, EcoPick connects the points and calculates a weighted score. A dashed boundary marks the upper limit. Compare only similar devices tested on the same basis.'),
    html('p','',Object.entries(INDICATORS_V1.bands).map(([grade,n])=>grade+' ≥ '+n).join(' · ')+' · E below 20. Grade before rounding. The displayed range rounds outward.'),
    html('small','','EcoPick electronics profile '+rule.version+' · Listing unverified'));
  wrap.append(method);
  return wrap;
}

export function profileView(profile:DeviceProfile) {
  const {count,coverage,overall} = profile;
  const status = count+' of 5 factors';
  const panel = html('div','device-profile');
  const head = html('div','coverage-head','Evidence coverage');
  head.append(html('b','',coverage+'%'));
  const meter = html('div','factor-meter coverage-track');
  meter.setAttribute('role','meter');
  meter.setAttribute('aria-label','Evidence coverage');
  meter.setAttribute('aria-valuemin','0');
  meter.setAttribute('aria-valuemax','100');
  meter.setAttribute('aria-valuenow',String(coverage));
  meter.setAttribute('aria-valuetext',coverage+'% by weight, '+status);
  const fill=html('span','covered');
  fill.style.width=coverage+'%';
  meter.append(fill);
  panel.append(head,meter,html('p','factor-count',status+(overall?' · Weighted estimate':' · No overall score')));
  if (count>=1) panel.append(radar(profile));
  else {
    const more = html('details','profile-more');
    more.append(html('summary','','View five factors'),radar(profile));
    panel.append(more);
  }
  return panel;
}

// This chart uses only a known US launch configuration. Keep it out of listing
// coverage, estimates, reminder badges, review submissions and AI eligibility.
export function launchChart({name,model,used,view}:NonNullable<Preview['launchReference']>) {
  const profile=deviceProfile('smartphone',view);
  if (!profile?.overall) return;
  const card=html('div','reference-chart');
  card.append(html('small','reference-label','US launch model · '+model),html('h3','',name),
    html('p','reference-note',used
      ? 'New phone reference only. This pre-owned unit is unrated.'
      : 'New phone reference only. The listing’s model number is unconfirmed.'),
    radar(profile,true));
  return card;
}
