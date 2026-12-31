import '../../src/shared/radar.css';
import './side.css';
import type { AnalysisInput } from '../../src/shared/ai';
import { aiView } from './ai-view';
import { deviceProfile } from '../../src/shared/device-profile';
import { picoView, scenery } from './pico';
import { picoCss } from './pico-style';
import { launchReferenceChanged, productHeader, previewCss, previewChanged } from './product-preview';
import { renderClaims, claimCss } from './claim-view';
import type { Receipt } from '../../src/shared/submissions';
import { categories, canSave, describeProduct } from '../../src/shared/products';
import { disclosure, displayReceipt, energyDetails, lookup, upload } from './cloud';
import { listingSummary, ratingError, reviewedAirScore, scoreCss } from './score';
import { USAGE_CONSENT_KEY } from './usage';
import { buildAnalysis } from './panel';
import type { PageState } from './side-state';

const sheet = new CSSStyleSheet();
sheet.replaceSync(scoreCss + claimCss + previewCss + picoCss);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

const item = document.querySelector('#item')!;
const claims = document.querySelector<HTMLElement>('#claims')!;
const analysis = document.querySelector('#analysis')!;
const actions = document.querySelector<HTMLElement>('#actions')!;
const local = document.querySelector<HTMLButtonElement>('#local')!;
const submit = document.querySelector<HTMLButtonElement>('#submit')!;
const notice = document.querySelector('#notice')!;
const cloud = document.querySelector<HTMLElement>('#cloud')!;
const automatic = document.querySelector<HTMLInputElement>('#automatic')!;
const usage = document.querySelector<HTMLInputElement>('#usage')!;
const settings = document.querySelector<HTMLDetailsElement>('#settings')!;
settings.hidden = false;
const pico = picoView(document.body,settings);
settings.append(usage.closest('label')!,settings.querySelector('a')!);
settings.ontoggle = () => {
  if (settings.open) settings.scrollIntoView({block:'nearest'});
};
if (__AIR_PREVIEW__) usage.closest('label')!.hidden = true;
else {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && USAGE_CONSENT_KEY in changes) {
      usage.checked = changes[USAGE_CONSENT_KEY].newValue === true;
    }
  });
  void chrome.storage.local.get(USAGE_CONSENT_KEY).then(values => {
    usage.checked = values[USAGE_CONSENT_KEY] === true;
    usage.disabled = false;
  }).catch(() => {});
  usage.onchange = async () => {
    usage.disabled = true;
    try { await chrome.storage.local.set({[USAGE_CONSENT_KEY]:usage.checked}); }
    catch { usage.checked = !usage.checked; }
    finally { usage.disabled = false; }
  };
}
let port: chrome.runtime.Port | undefined;
let tabId: number | undefined;
let privateTab = false;
let connection = 0;
let page: PageState | null = null;
let selected: AnalysisInput | undefined;
let timer: number | undefined;
let epoch = 0;
const ai = aiView(settings,auto=>{
  if (selected && page) port?.postMessage({type:'confirm-ai',key:page.key,auto});
},()=>{
  if (selected?.category!=='unknown') return;
  actions.hidden=false;
  submit.disabled=false;
  scheduleUpload();
},pico.refresh);

function clear() {
  epoch++;
  ai.reset();
  window.clearTimeout(timer);
  selected = undefined;
  page = null;
  item.textContent = 'No product detected. Open an Amazon.com product page or reload the current tab.';
  analysis.replaceChildren();
  pico.show('search');
  claims.replaceChildren();
  actions.hidden = true;
  cloud.replaceChildren();
  notice.replaceChildren();
  local.disabled = false;
  local.hidden = false;
  submit.textContent = 'Submit for cloud review';
  submit.hidden = false;
  submit.disabled = true;
}

function scheduleUpload() {
  window.clearTimeout(timer);
  if (automatic.checked && selected && !submit.hidden && !submit.disabled && !page?.loading) {
    timer = window.setTimeout(() => requestUpload(true),1000);
  }
}

function showClaims(current: PageState, receipt?: Receipt | null, offline = false) {
  renderClaims(claims,current.claims,{asin:current.asin,category:current.found.category,
    analysis:current.analysis,candidate:current.candidate,receipt,offline:offline || current.error},true);
  pico.refresh();
  if ((current.claims.length || current.candidate) && (receipt !== undefined || offline)) {
    port?.postMessage({type:'claim-review',key:current.key,receipt,offline});
  }
}

async function check(product: AnalysisInput) {
  const id = epoch;
  cloud.textContent = 'Checking reviewed products…';
  try {
    const receipt = await lookup(product);
    if (epoch !== id) return;
    if (page) showClaims(page,receipt);
    if (receipt) {
      displayReceipt(cloud,receipt);
      if (!page?.error && !page?.preview?.electronic?.conflict && (receipt.energy || receipt.reviewedReport || receipt.evidence?.length)) {
        ai.offer('Reviewed source available · Manual analysis only.');
      } else ai.unavailable(receipt.state==='verified'
        ? 'AI analysis skipped · Product already reviewed.'
        : 'AI analysis paused · Product details conflict.');
      const airScore = product.category!=='unknown' && reviewedAirScore(product,receipt);
      if (airScore) {
        analysis.querySelector('.unrated')?.remove();
        analysis.prepend(airScore);
        pico.refresh();
      }
      submit.hidden = true;
      return;
    }
    if (page) {
      const view = page.preview?.electronic;
      if (view?.conflict) ai.unavailable('AI analysis paused · Product details conflict.');
      else if (page.error || (page.air && 'issue' in page.air && !page.air.unmatched)) {
        ai.unavailable('AI analysis paused · Refresh after resolving the product lookup.');
      } else if (product.category==='unknown') {
        cloud.replaceChildren();
        const hasSource = page.candidate || page.preview?.report || (page.air && !('issue' in page.air));
        ai.offer(hasSource || page.analysis?.rating ? 'Source or estimate available · Manual analysis only.' : undefined,true);
        return;
      } else if (page.candidate || page.preview?.report || (page.air && !('issue' in page.air))) {
        ai.offer('Source found · Automatic analysis skipped.');
      } else if (page.analysis?.rating || (view && deviceProfile(product.category,view)?.overall)) {
        ai.offer('Estimate available · Automatic analysis skipped.');
      } else ai.offer();
    }
    if (product.category==='unknown') return;
    cloud.textContent = 'No reviewed identity yet.';
    submit.disabled = false;
    scheduleUpload();
  } catch {
    if (epoch !== id) return;
    if (page) showClaims(page,null,true);
    cloud.textContent = 'Cloud lookup unavailable.';
    ai.unavailable(__AIR_PREVIEW__
      ? 'AI analysis paused · Check the local Worker on port 8791, then refresh.'
      : 'AI analysis paused · Product lookup unavailable. Refresh to retry.');
    submit.disabled = product.category==='unknown';
  }
}

function requestUpload(auto: boolean) {
  if (!page || !selected || submit.hidden || submit.disabled || (auto && !automatic.checked)) return;
  if (!auto && !confirm(selected.category==='unknown'
    ? 'Submit this product ID and AI category for private review? EcoPick rechecks the short title and Amazon category against its cache.'
    : disclosure)) return;
  // Re-read the selected variant after the consent dialog or auto-save delay.
  port?.postMessage({type:'confirm-product',key:page.key,auto});
}

async function send(product: AnalysisInput, auto: boolean) {
  const allowed = () => !auto || automatic.checked;
  if (submit.disabled || submit.hidden || !allowed()) return;
  const id = epoch;
  const [active] = await chrome.tabs.query({active:true,currentWindow:true});
  if (epoch !== id || active?.id !== tabId || submit.disabled || submit.hidden || !allowed()) return;
  submit.disabled = true;
  cloud.textContent = 'Sending…';
  try {
    const receipt = await upload(product);
    if (id !== epoch) return;
    displayReceipt(cloud,receipt);
    submit.hidden = true;
  } catch {
    if (id !== epoch) return;
    cloud.textContent = 'Upload not confirmed. Retry when connected.';
    submit.disabled = false;
  }
}

function render(next: PageState | null) {
  if (!next) return clear();
  const {found,asin} = next;
  const changed = page?.key !== next.key;
  const refreshSummary = changed || launchReferenceChanged(next.preview,page?.preview);
  const summary = refreshSummary && 'product' in found && found.category !== 'copy-paper' && !next.loading && !next.air && !next.error
    ? listingSummary(found.product,true,next.preview) : null;
  if (!changed && next.preview && previewChanged(next.preview,page?.preview)) {
    item.querySelector('.product-header')?.replaceWith(productHeader(next.preview,asin,'product' in found ? found.product : undefined));
    // Refresh a display-only comparison without restarting lookup, saving or AI.
    if (summary && !next.analysis) analysis.replaceChildren(summary.wrap);
    pico.refresh();
  }
  if (changed) {
    clear();
    page = next;
    const category = found.category === 'unknown' ? 'Amazon product' : categories[found.category];
    const heading = document.createElement('h2');
    heading.textContent = category;
    const meta = document.createElement('small');
    meta.textContent = 'Amazon.com · ' + asin;
    if (next.preview) item.replaceChildren(productHeader(next.preview,asin,'product' in found ? found.product : undefined));
    else item.replaceChildren(scenery(),heading,meta);
    if ('issue' in found) {
      if (!next.general) item.append(found.issue);
    }
    else {
      const p = found.product;
      const identity = [p.brand,p.model].filter(Boolean).join(' ');
      if (identity) {
        heading.textContent = identity;
        meta.textContent = category + ' · ' + asin;
      }
      if (p.barcode) item.append('UPC / GTIN ' + p.barcode);
      const list = document.createElement('ul');
      const details = summary?.facts ?? describeProduct(p);
      for (const spec of details) {
        const li = document.createElement('li');
        li.textContent = spec;
        list.append(li);
      }
      if (list.childElementCount) item.append(list);
      const source = document.createElement('small');
      source.textContent = 'Amazon listing · Unverified';
      if (!next.preview) item.append(source);
      if (canSave(p)) {
        selected = p;
        actions.hidden = false;
        if (privateTab) {
          cloud.textContent = 'AI and cloud review are off in incognito.';
          submit.hidden = true;
        }
      } else {
        const missing = [!p.brand && 'brand', !p.model && !p.barcode && 'model or barcode'].filter(Boolean);
        item.append('Missing for saving · '+(missing.join(' and ') || 'paper specifications'));
        if (!next.general) item.append(' AI analysis needs a clear product title without contact details or links.');
      }
    }
    if (next.general) {
      if (privateTab) item.append('AI and cloud review are off in incognito.');
      else {
        selected=next.general;
        local.hidden=true;
        submit.textContent='Submit category for review';
      }
    }
  }
  const finishedEPA = !changed && page?.checkingEPA && !next.checkingEPA;
  const completed = (changed || page?.loading || finishedEPA) && !next.loading && !next.checkingEPA;
  if (next.saved === 'saved' && !page?.saved && !changed) pico.saved();
  page = next;
  if (completed || changed) showClaims(next);
  if (completed && selected && !privateTab) {
    if (next.analysis?.rating && !next.analysis.rating.provisional) {
      submit.hidden = true;
      cloud.textContent = 'Already rated.';
      ai.offer('Official rating available · Manual analysis only.',selected.category==='unknown');
    } else void check(selected);
  }
  if (next.saved) {
    local.disabled = next.saved !== 'failed';
    notice.textContent = next.saved === 'conflict' ? 'Different details already saved.'
      : next.saved === 'failed' ? 'Could not save. Try again.' : 'Saved on this device.';
  }
  if (!changed && !completed) return;
  if (next.candidate || (next.claims.length && (summary?.wrap ?? analysis).querySelector('.unrated'))) analysis.before(claims);
  else analysis.after(claims);
  if (finishedEPA) return; // Keep the listing score and any expanded details in place.
  analysis.replaceChildren();
  if (next.loading) analysis.textContent = 'Checking this product…';
  else if (next.error) analysis.textContent = ratingError(next.busy,next.disabled);
  else if (next.analysis) analysis.append(...buildAnalysis(next.analysis, () => {}));
  else if (next.air) {
    const air = next.air;
    if ('issue' in air) analysis.textContent = air.issue;
    else analysis.append(energyDetails({id:air.id,dataset:'gaa3-swy6',updated:air.updated,
      metrics:[air.annual + ' kWh/year',air.area + ' ft²',air.smoke + ' cfm smoke CADR']}));
  } else if (summary) analysis.append(summary.wrap);
  pico.show(next.loading ? 'loading' : next.error || 'issue' in found ? 'search' : next.analysis || next.air ? 'thinking' : 'wave');
}

function reset() {
  connection++;
  port?.disconnect();
  port = undefined;
  clear();
}

async function connect() {
  reset();
  const id = connection;
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (id !== connection || tab?.id === undefined) return;
  tabId = tab.id;
  privateTab = chrome.extension.inIncognitoContext || tab.incognito;
  automatic.disabled = privateTab;
  const channel = chrome.tabs.connect(tabId,{name:'ecopick.side',frameId:0});
  port = channel;
  channel.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    if (channel === port) { port = undefined; clear(); }
  });
  channel.onMessage.addListener(message => {
    if (channel !== port) return;
    if (message?.type === 'ai-confirmed') {
      if (!selected || message.key !== page?.key) return;
      void ai.run(selected,message.auto);
    } else if (message?.type === 'confirmed') {
      if (selected && message.key === page?.key) void send(selected,message.auto);
    } else render(message);
  });
}

automatic.onchange = () => {
  if (automatic.checked && !confirm('While this side panel is open, send new products from active Amazon.com tabs to EcoPick for review? This includes ASIN, category, brand, model, barcode and specs. EcoPick may search manufacturer reports via Pinaic using category, brand and model. For general analyses EcoPick checks the short title and Amazon category, then stores only the ID and AI category for review. Approved identifiers can be reused.')) automatic.checked = false;
  scheduleUpload();
};
local.onclick = () => port?.postMessage({type:'save',key:page?.key});
submit.onclick = () => requestUpload(false);
document.querySelector('#saved')!.addEventListener('click', () => void chrome.runtime.openOptionsPage());
document.querySelector('#refresh')!.addEventListener('click', () => {
  if (port && page) port.postMessage({type:'retry',key:page.key});
  else void connect();
});
chrome.tabs.onActivated.addListener(async info => {
  if ((await chrome.windows.getCurrent()).id === info.windowId) void connect();
});
chrome.tabs.onUpdated.addListener((id,info) => {
  if (id !== tabId) return;
  if (info.status === 'loading') reset();
  if (info.status === 'complete') void connect();
});
void connect();
