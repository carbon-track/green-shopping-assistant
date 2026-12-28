import {INDICATORS_V1, ELECTRONICS_V1, DEVICE_PROFILE_V1 as rule, type DeviceFactor, type FactorRange} from '../../src/worker/domain';
import type {DeviceProfile} from '../../src/shared/device-profile';

const factors = Object.keys(rule.weights) as DeviceFactor[];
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
function radar(profile:DeviceProfile) {
  const plot = html('div','radar');
  plot.setAttribute('role','group');
  plot.setAttribute('aria-label','Factor scores and evidence');
  const chart = svg('svg',{viewBox:'0 0 300 226','aria-hidden':'true'});
  const [cx,cy] = [150,113];
  const xy = (i:number,n:number)=>{
    const a = i*2*Math.PI/5;
    return [cx+.76*n*Math.sin(a),cy-.76*n*Math.cos(a)];
  };
  function polygon(level:(key:DeviceFactor)=>number,cls:string) {
    const coords = factors.map((key,i)=>xy(i,level(key)).join(',')).join(' ');
    chart.append(svg('polygon',{points:coords,class:cls}));
  }
  for (const level of [100,75,50,25]) polygon(()=>level,'grid-ring');
  for (const [i,key] of factors.entries()) {
    const [x,y] = xy(i,100);
    chart.append(svg('line',{x1:cx,y1:cy,x2:x,y2:y,class:profile.values[key]?'axis':'axis missing'}));
  }
  if (profile.overall) {
    polygon(key=>profile.values[key]!.max,'possible');
    polygon(key=>profile.values[key]!.min,'confirmed-range');
  }
  const info = html('div','factor-info');
  info.setAttribute('aria-live','polite');
  const labels = [[150,16],[263,78],[224,201],[76,201],[37,78]];
  plot.append(chart);
  const buttons:HTMLButtonElement[] = [];
  const initial = Math.max(0,factors.findIndex(key=>profile.values[key]));
  function show(i:number) {
    const key = factors[i];
    const result = profile.values[key];
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
    for (const dot of chart.querySelectorAll('circle')) {
      dot.classList.toggle('selected',dot.getAttribute('data-factor')===key);
    }
    const title = html('strong','',names[key]+' · '+rule.weights[key]+'% weight');
    info.replaceChildren(title,html('p','',result?.basis??needs[key]));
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
    const [left,top] = labels[i];
    const button = html('button','axis-button',names[key]);
    button.type = 'button';
    button.style.left = left/3+'%';
    button.style.top = top/226*100+'%';
    button.append(html('b','',result?points(result):'—'));
    button.setAttribute('aria-label',names[key]+(result?' '+points(result)+' out of 100':', missing evidence'));
    button.dataset.factor = key;
    if (result) {
      const [x,y] = xy(i,result.min);
      if (!profile.overall) chart.append(svg('line',{x1:cx,y1:cy,x2:x,y2:y,class:'measured'}));
      if (result.max>result.min) {
        const [x2,y2] = xy(i,result.max);
        chart.append(svg('line',{x1:x,y1:y,x2,y2,class:'bound'}));
      }
      chart.append(svg('circle',{cx:x,cy:y,r:5,'data-factor':key}));
    }
    button.onclick = ()=>show(i);
    buttons.push(button);
    plot.append(button);
  }
  show(initial);
  const wrap = html('div','factor-body');
  wrap.append(plot,info);
  const method = html('details','profile-method');
  method.append(html('summary','','How coverage works'),
    html('p','',factors.map(key=>names[key]+' '+rule.weights[key]+'%').join(' · ')),
    html('p','','Coverage adds the weights with data. It does not verify the listing. A dash means missing evidence. It never counts as zero. Scores run from 0 at the center to 100 at the edge.'),
    html('p','','With all five factors, EcoPick adds weighted scores. Published limits give a range, shown with a dashed upper edge. Compare only similar devices tested on the same basis.'),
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
  const meter = html('div','factor-meter');
  meter.setAttribute('aria-hidden','true');
  for (const key of factors) {
    const part = html('span',profile.values[key]?'covered':'');
    part.style.flex = String(rule.weights[key]);
    meter.append(part);
  }
  panel.append(head,meter,html('p','factor-count',status+(overall?' · Weighted estimate':' · No overall score')));
  if (count>=2) panel.append(radar(profile));
  else {
    const more = html('details','profile-more');
    more.append(html('summary','','View five factors'),radar(profile));
    panel.append(more);
  }
  return panel;
}
