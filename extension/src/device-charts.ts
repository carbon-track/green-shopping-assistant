import { ELECTRONICS_V1 as rule, type ElectronicInput } from '../../src/worker/domain';

type Bar = {label:string; value:number; selected:boolean};
const accessLabels:Record<keyof typeof rule.access,string> = {
  independent:'No charging', user:'User replaceable', technician:'Service only', sealed:'Non-replaceable',
};

function node<T extends keyof HTMLElementTagNameMap>(tag:T,text?:string) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}

export function comparison(input:ElectronicInput) {
  const access = input.kind==='access';
  const bars:Bar[] = access
    ? (Object.keys(rule.access) as (keyof typeof rule.access)[]).map(key=>({
      label:accessLabels[key],value:rule.access[key],selected:key===input.value,
    }))
    : [
      {label:'This item',value:Number(input.value),selected:true},
      {label:'EcoPick reference',value:rule.cycleReference,selected:false},
    ];
  const max = Math.max(...bars.map(b=>b.value));
  const figure = node('figure');
  figure.className = 'device-chart comparison';
  const caption = node('figcaption',access?'Upkeep scale':'Cycles at 80% capacity');
  if (access) caption.append(node('span','This item'));
  figure.append(caption);
  for (const bar of bars) {
    const row = node('div');
    const track = node('span');
    const fill = node('i');
    fill.style.width = 100*bar.value/max+'%';
    track.append(fill);
    const amount = bar.value.toLocaleString('en-US');
    row.append(node('span',bar.label),track,node('b',amount));
    if (bar.selected) row.setAttribute('aria-current','true');
    figure.append(row);
  }
  return figure;
}

export function repairScale(score:number) {
  const figure = node('figure');
  figure.className = 'device-chart repair-scale';
  const caption = node('figcaption','iFixit repairability');
  caption.append(node('b',score+'/10'));
  const track = node('div');
  track.setAttribute('aria-hidden','true');
  for (let i=0;i<10;i++) track.append(node(i<score?'b':'i'));
  figure.append(caption,track);
  return figure;
}

// Hold both axes fixed as the user varies the hours. The pale projection
// represents alternative usage scenarios at the same power, not past readings.
export function energyExample(input:ElectronicInput) {
  const figure = node('figure');
  figure.className = 'device-chart idle-usage';
  const hours = node('input');
  hours.type = 'range';
  hours.min = '0';
  hours.max = '24';
  hours.value = '16';
  const mode = input.kind==='idle'?'No load':'Standby';
  hours.setAttribute('aria-label',mode+' hours per day');
  const caption = node('figcaption');
  const output = node('output');
  const duration = node('span');
  const total = node('strong');
  output.append(mode+' per day ',duration,' ',total);
  caption.append(output);
  const watts = Number(input.value);
  const annual = (h:number)=>Number((watts*h*365/1000).toPrecision(3));
  const plot = node('div');
  plot.className = 'power-plot';
  plot.classList.toggle('zero',watts===0);
  const shade = node('div');
  const line = node('div');
  const point = node('i');
  plot.append(shade,line,point,node('span',watts ? annual(24)+' kWh/yr' : ''));
  plot.setAttribute('aria-hidden','true');
  const axis = node('div');
  axis.className = 'hours-axis';
  axis.setAttribute('aria-hidden','true');
  for (const tick of ['0','6','12','18','24 h']) axis.append(node('span',tick));
  function refresh() {
    const h = hours.valueAsNumber;
    const x = h/24*100+'%';
    const y = watts ? x : '0%';
    plot.style.setProperty('--x',x);
    plot.style.setProperty('--y',y);
    hours.style.setProperty('--progress',x);
    hours.setAttribute('aria-valuetext',h+' hours per day');
    duration.textContent = h+' h';
    total.textContent = annual(h)+' kWh/year';
  }
  hours.oninput = refresh;
  refresh();
  figure.append(caption,plot,hours,axis);
  return figure;
}
