import { AI_CLIENT_HEADER, AI_DAILY_DEFAULT, AI_MODEL, validClient, validGuidance, type AiResult } from '../../src/shared/ai';
import type { Product } from '../../src/shared/products';
import { base } from './cloud';

const preference = 'ecopick-auto-ai';
const clientKey = 'ecopick-ai-daily-client';
const disclosure = 'EcoPick receives product ID, category, brand, model, barcode and specs. Pinaic receives category, brand, model and specs. Suggestions are cached for seven days and visible to reviewers for matching submissions.';
const errors:Record<string,string> = {
  'ai-disabled':'AI analysis is unavailable on this server.',
  'invalid-client':'Reload the EcoPick extension and try again.',
  'budget':'Daily AI limit reached. Resets at 00:00 UTC.',
  'rate-limited':'Too many requests. Try again in a minute.',
  'busy':'Already analyzing this product. Try again shortly.',
  'not-eligible':'Product details have changed or conflict. Refresh to check again.',
};

// One random token per UTC day across all side panels in the same Chrome profile.
// Never derive it from hardware, browsing data or an account.
async function dailyClient() {
  return navigator.locks.request(clientKey,async()=>{
    const day = new Date().toISOString().slice(0,10);
    const current = (await chrome.storage.local.get(clientKey))[clientKey] as {day?:unknown;token?:unknown}|undefined;
    if (current?.day===day && validClient(current.token)) return current.token;
    const token = crypto.randomUUID();
    await chrome.storage.local.set({[clientKey]:{day,token}});
    return token;
  });
}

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

export function aiView(settings:HTMLElement,request:(auto:boolean)=>void) {
  const host = document.querySelector<HTMLElement>('#ai')!;
  const toggle = settings.querySelector<HTMLInputElement>('#auto-ai')!;
  const quota = settings.querySelector<HTMLElement>('#ai-quota')!;
  quota.textContent = AI_DAILY_DEFAULT+' per day · Resets at 00:00 UTC';
  let timer:number|undefined;
  let controller:AbortController|undefined;
  let pending:boolean|undefined;
  let done = false;
  let ready = false;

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
    request(auto);
    timer = window.setTimeout(()=> {
      pending = undefined;
      offer('Refresh the Amazon tab and try again.');
    },3000);
  }

  function offer(error?:string) {
    if (done) return;
    clearTimeout(timer);
    host.hidden = false;
    const button = element('button',error ? 'Retry AI analysis' : 'Analyze with AI');
    button.onclick = ()=>start(false);
    host.replaceChildren(button);
    if (error) host.prepend(element('p',error));
    else if (ready && toggle.checked) {
      const off = element('button','Turn off auto-analysis');
      off.className='ai-off';
      off.onclick=()=>toggle.click();
      host.replaceChildren(element('strong','Pico will check these specs with Pinaic'),off);
      timer = window.setTimeout(()=>start(true),2000);
    }
  }

  function apply(enabled:boolean) {
    ready=true;
    toggle.disabled=false;
    toggle.checked=enabled;
    if (pending===true && !enabled) reset();
    else if (host.hidden || done || pending!==undefined) return;
    offer();
  }

  if (!chrome.extension.inIncognitoContext) {
    chrome.storage.onChanged.addListener((changes,area)=>{
      if (area==='local' && preference in changes) apply(changes[preference].newValue!==false);
    });
    void chrome.storage.local.get(preference).then(values=>{
      if (!ready) apply(values[preference]!==false);
    }).catch(()=>apply(false));
    toggle.onchange=async()=>{
      const enabled=toggle.checked;
      apply(enabled);
      try { await chrome.storage.local.set({[preference]:enabled}); }
      catch {
        apply(false);
        quota.textContent='Could not save. Auto-analysis paused for this panel.';
      }
    };
  }

  async function run(product:Product,auto:boolean) {
    if (pending!==auto || controller || host.hidden || (auto && !toggle.checked)) return;
    clearTimeout(timer);
    const task = controller = new AbortController();
    host.replaceChildren(element('strong','Pico is analyzing the specs…'));
    const {asin,category,brand,model,barcode,specs} = product;
    try {
      const token=await dailyClient();
      if (task.signal.aborted || (auto && !toggle.checked)) return;
      const res = await fetch(base+'ai/analysis',{
        method:'POST',headers:{'Content-Type':'application/json',[AI_CLIENT_HEADER]:token,...(auto ? {'X-EcoPick-Auto':'1'} : {})},
        body:JSON.stringify({asin,category,brand,model,barcode,specs}),
        credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([task.signal,AbortSignal.timeout(30000)]),
      });
      const data = await res.json();
      if (task.signal.aborted) return;
      const remaining=res.headers.get('X-EcoPick-Remaining');
      const limit=res.headers.get('X-EcoPick-Limit');
      if (remaining!==null && limit) quota.textContent=remaining+' of '+limit+' left · Resets at 00:00 UTC';
      if (res.ok && auto && data.skipped==='source') {
        host.replaceChildren(element('strong','Matching source found · Unverified'));
        done=true;
        return;
      }
      if (!res.ok) {
        const code = data?.error?.code;
        if (code==='budget') {
          host.replaceChildren(element('strong',errors.budget));
          return;
        }
        if (Object.hasOwn(errors,code)) return offer(errors[code]);
        throw new Error();
      }
      if (!validGuidance(data.advice) || !Number.isFinite(Date.parse(data.generated))) throw new Error();
      showResult(host,data);
      done = true;
    } catch {
      if (!task.signal.aborted) offer('Couldn’t analyze this product. Try again later.');
    } finally {
      if (controller===task) { controller = undefined; pending = undefined; }
    }
  }
  return {reset,offer,run};
}
