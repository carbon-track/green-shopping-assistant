import { AI_CLIENT_HEADER, AI_DAILY_DEFAULT, AI_MODEL, validClient, validGuidance, validCategoryLabel, type AiResult, type AnalysisInput } from '../../src/shared/ai';
import { base } from './cloud';

const preference = 'ecopick-auto-ai';
const clientKey = 'ecopick-ai-daily-client';
const disclosure = 'EcoPick receives product ID, category, brand, model, barcode and specs. Pinaic receives category, brand, model and specs. Suggestions are cached for seven days and visible to reviewers for matching submissions.';
const errors:Record<string,string> = {
  'ai-disabled':'AI analysis is unavailable on this server.',
  'ai-unavailable':'The AI provider couldn’t return a usable answer. Try again later.',
  'invalid-client':'Reload the EcoPick extension and try again.',
  'global-budget':'EcoPick’s shared daily AI limit is reached. Resets at 00:00 UTC.',
  'budget':'Daily AI limit reached. Resets at 00:00 UTC.',
  'rate-limited':'Too many requests. Try again in a minute.',
  'analysis-ended':'The analysis ended without a result. Please try again.',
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

function showResult(host:HTMLElement,{advice,generated,suggestedCategory}:AiResult) {
  host.replaceChildren(element('h3','Pico · AI analysis'),element('small','Unverified · '+AI_MODEL+' · '+generated.slice(0,10)));
  if (suggestedCategory) host.append(element('b','Suggested category · '+suggestedCategory));
  host.append(element('p',advice.insight));
  for (const [name,line] of [['What to check',advice.check],['Compare options',advice.compare]]) {
    const group = document.createElement('details');
    group.append(element('summary',name),element('p',line));
    host.append(group);
  }
}

function pause(ms:number,signal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    signal.throwIfAborted();
    const id=window.setTimeout(()=>{
      signal.removeEventListener('abort',cancel);
      resolve();
    },ms);
    function cancel() {
      clearTimeout(id);
      reject(signal.reason);
    }
    signal.addEventListener('abort',cancel,{once:true});
  });
}

export function aiView(settings:HTMLElement,request:(auto:boolean)=>void, onCategory:()=>void,refreshPico:()=>void) {
  const host = document.querySelector<HTMLElement>('#ai')!;
  const toggle = settings.querySelector<HTMLInputElement>('#auto-ai')!;
  const quota = settings.querySelector<HTMLElement>('#ai-quota')!;
  const server = __AIR_PREVIEW__ ? 'Local preview · ' : '';
  quota.textContent = server+AI_DAILY_DEFAULT+' per day · Resets at 00:00 UTC';
  let timer:number|undefined;
  let controller:AbortController|undefined;
  let pending:boolean|undefined;
  let manualReason:string|undefined;
  let general = false;
  let done = false;
  let ready = false;

  function reset() {
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    pending = undefined;
    manualReason = undefined;
    general = false;
    done = false;
    host.hidden = true;
    host.replaceChildren();
    refreshPico();
  }

  function unavailable(reason:string) {
    reset();
    done = true;
    host.hidden = false;
    host.replaceChildren(element('small',reason));
  }

  function start(auto:boolean) {
    if (host.hidden || done || controller || pending!==undefined || (auto && (!toggle.checked || manualReason))) return;
    clearTimeout(timer);
    if (!auto && !confirm(general
      ? 'Share the short product title and Amazon category with EcoPick and Pinaic for general guidance? EcoPick also receives the product ID and caches suggestions for seven days.'
      : 'Analyze this product with AI? '+disclosure)) return;
    pending = auto;
    host.replaceChildren(element('strong','Checking selected product…'));
    request(auto);
    timer = window.setTimeout(()=> {
      pending = undefined;
      renderOffer('Refresh the Amazon tab and try again.');
    },3000);
  }

  function offer(reason?:string,isGeneral=false) {
    general = isGeneral;
    manualReason = reason;
    renderOffer();
  }

  function renderOffer(error?:string) {
    if (done) return;
    clearTimeout(timer);
    host.hidden = false;
    const button = element('button',error ? 'Retry AI analysis' : 'Analyze with AI');
    button.onclick = ()=>start(false);
    host.replaceChildren(button);
    if (error) host.prepend(element('p',error));
    else if (manualReason) host.prepend(element('small',manualReason));
    else if (ready && toggle.checked) {
      const off = element('button','Turn off auto-analysis');
      off.className='ai-off';
      off.onclick=()=>toggle.click();
      host.replaceChildren(element('strong',general ? 'Pico will share the short title and category with Pinaic in 2 seconds' : 'AI analysis with Pinaic starts in 2 seconds'),off);
      timer = window.setTimeout(()=>start(true),2000);
    }
  }

  function apply(enabled:boolean) {
    ready=true;
    toggle.disabled=false;
    toggle.checked=enabled;
    if (pending===true && !enabled) {
      const wasGeneral=general;
      reset();
      general=wasGeneral;
    }
    else if (host.hidden || done || pending!==undefined) return;
    renderOffer();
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

  async function run(product:AnalysisInput,auto:boolean) {
    if (pending!==auto || controller || host.hidden || (auto && !toggle.checked)) return;
    clearTimeout(timer);
    const task = controller = new AbortController();
    const progress=element('div','');
    progress.className='ai-working';
    const copy=element('div','');
    const status=element('strong',general ? 'Pico is analyzing the listing…' : 'Pico is analyzing the specs…');
    const track=element('div','');
    track.className='ai-track';
    track.setAttribute('aria-hidden','true');
    copy.append(status,track);
    progress.append(copy);
    host.replaceChildren(progress);
    refreshPico();
    try {
      const token=await dailyClient();
      if (task.signal.aborted || (auto && !toggle.checked)) return;
      const init:RequestInit={
        method:'POST',headers:{'Content-Type':'application/json',[AI_CLIENT_HEADER]:token,...(auto ? {'X-EcoPick-Auto':'1'} : {})},
        body:JSON.stringify(product),
        credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
      };
      let res=await fetch(base+'ai/analysis',{...init,signal:AbortSignal.any([task.signal,AbortSignal.timeout(30000)])});
      let data=await res.json();
      if (task.signal.aborted) return;
      if (res.status===409 && data?.error?.code==='busy') {
        status.textContent='Waiting for Pico’s analysis…';
        // Poll only the read-only endpoint. Even if the original job fails, never start another one.
        const signal=AbortSignal.any([task.signal,AbortSignal.timeout(46000)]);
        for (let delay=1000;;delay=Math.min(4000,delay+1000)) {
          await pause(delay,signal);
          res=await fetch(base+'ai/analysis/status',{...init,signal});
          data=await res.json();
          if (res.status!==202 || data?.pending!==true) break;
        }
      }
      if (task.signal.aborted) return;
      const remaining=res.headers.get('X-EcoPick-Remaining');
      const limit=res.headers.get('X-EcoPick-Limit');
      if (remaining!==null && limit) quota.textContent=server+remaining+' of '+limit+' left · Resets at 00:00 UTC';
      if (res.ok && auto && data.skipped==='source') {
        offer('Matching source found · Unverified. Automatic analysis skipped.');
        return;
      }
      if (!res.ok) {
        const code = data?.error?.code;
        if (code==='budget' || code==='global-budget') {
          unavailable(errors[code]);
          return;
        }
        if (Object.hasOwn(errors,code)) return renderOffer(errors[code]);
        throw new Error();
      }
      if (!validGuidance(data.advice) || !Number.isFinite(Date.parse(data.generated))) throw new Error();
      if (data.suggestedCategory!==undefined && (product.category!=='unknown' || !validCategoryLabel(data.suggestedCategory))) throw new Error();
      showResult(host,data);
      done = true;
      if (data.suggestedCategory) onCategory();
    } catch (err) {
      if (!task.signal.aborted) renderOffer(err instanceof DOMException && err.name==='TimeoutError'
        ? 'The analysis timed out. Please try again.' : 'Couldn’t analyze this product. Try again later.');
    } finally {
      if (controller===task) { controller = undefined; pending = undefined; refreshPico(); }
    }
  }
  return {reset,offer,unavailable,run};
}
