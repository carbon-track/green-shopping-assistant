import { AI_MODEL, validGuidance, type AiResult } from '../../src/shared/ai';
import type { Product } from '../../src/shared/products';
import { base } from './cloud';

const disclosure = 'EcoPick receives product ID, category, brand, model, barcode and specs. Pinaic receives category, brand, model and specs. Suggestions are cached for seven days and visible to reviewers for matching submissions.';
const errors:Record<string,string> = {
  'ai-disabled':'AI analysis is unavailable on this server.',
  'budget':'Today’s AI limit has been reached. Try tomorrow.',
  'rate-limited':'Too many requests. Try again in a minute.',
  'busy':'Already analyzing this product. Try again shortly.',
  'not-eligible':'Product details have changed or conflict. Refresh to check again.',
};

function element<K extends keyof HTMLElementTagNameMap>(tag:K,text:string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function showResult(host:HTMLElement,{advice,generated}:AiResult) {
  host.replaceChildren(element('h3','Pico · AI suggestions'),element('small','Unverified · '+AI_MODEL+' · '+generated.slice(0,10)),
    element('p',advice.insight));
  for (const [name,line] of [['What to check',advice.check],['Compare options',advice.compare]]) {
    const group = document.createElement('details');
    group.append(element('summary',name),element('p',line));
    host.append(group);
  }
}

export function aiView(settings:HTMLElement,request:(auto:boolean,save:boolean)=>void) {
  const host = document.querySelector<HTMLElement>('#ai')!;
  const toggle = document.createElement('input');
  let timer:number|undefined;
  let controller:AbortController|undefined;
  let pending:boolean|undefined;
  let done = false;
  function reset() {
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    pending = undefined;
    done = false;
    host.hidden = true;
    host.replaceChildren();
  }
  function start(auto:boolean) {
    if (host.hidden || done || controller || pending!==undefined || (auto && !toggle.checked)) return;
    clearTimeout(timer);
    if (!auto && !confirm('Analyze this product with AI? '+disclosure)) return;
    pending = auto;
    host.replaceChildren(element('strong','Checking selected product…'));
    request(auto,false);
    timer = window.setTimeout(()=> {
      pending = undefined;
      offer('Refresh the Amazon tab and try again.');
    },3000);
  }
  function schedule() {
    if (__AIR_PREVIEW__ && toggle.checked && !host.hidden && !controller && !done && pending===undefined) {
      clearTimeout(timer);
      timer = window.setTimeout(()=>start(true),1500);
    }
  }
  if (__AIR_PREVIEW__) {
    const label = element('label','Auto-analyze and submit for review');
    toggle.type = 'checkbox';
    toggle.id = 'auto-ai';
    toggle.disabled = chrome.extension.inIncognitoContext;
    label.append(toggle);
    settings.querySelector('summary')!.after(label);
    toggle.onchange = () => {
      if (toggle.checked && !confirm('While this panel is open, analyze new unmatched products on active Amazon tabs and submit them to your local review queue? '+disclosure)) toggle.checked = false;
      if (!toggle.checked && pending===true) { reset(); offer(); }
      schedule();
    };
  }
  function offer(error?:string) {
    if (done) return;
    host.hidden = false;
    const button = element('button',error ? 'Retry AI analysis' : 'Analyze with AI');
    button.onclick = ()=>start(false);
    host.replaceChildren(button);
    if (error) host.prepend(element('p',error));
    else schedule();
  }
  async function run(product:Product,auto:boolean) {
    if (pending!==auto || controller || host.hidden || (auto && !toggle.checked)) return;
    clearTimeout(timer);
    const task = controller = new AbortController();
    host.replaceChildren(element('strong','Pico is analyzing the specs…'));
    const {asin,category,brand,model,barcode,specs} = product;
    try {
      const res = await fetch(base+'ai/analysis',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({asin,category,brand,model,barcode,specs}),
        credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([task.signal,AbortSignal.timeout(30000)]),
      });
      const data = await res.json();
      if (task.signal.aborted) return;
      if (!res.ok) {
        const code = data?.error?.code;
        if (Object.hasOwn(errors,code)) return offer(errors[code]);
        throw new Error();
      }
      if (!validGuidance(data.advice) || !Number.isFinite(Date.parse(data.generated))) throw new Error();
      showResult(host,data);
      done = true;
      if (__AIR_PREVIEW__ && auto && toggle.checked) request(true,true);
    } catch {
      if (!task.signal.aborted) offer('Couldn’t analyze this product. Try again later.');
    } finally {
      if (controller===task) { controller = undefined; pending = undefined; }
    }
  }
  return {reset,offer,run,canSubmit:()=>__AIR_PREVIEW__ && toggle.checked && done};
}
