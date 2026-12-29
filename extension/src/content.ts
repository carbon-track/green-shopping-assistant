/// <reference types="chrome" />

import { candidateKey } from '../../src/shared/epa';
import { metrics } from '../../src/shared/products';
import type { Candidate } from '../../src/shared/claims';
import { imageReader, listingPreview, mainImages, previewChanged } from './product-preview';
import { detectClaims } from './claims';
import { parseAmazonProductUrl } from '../../src/shared/amazon';
import type { AnalysisResponse, ProductHints } from '../../src/shared/contracts';
import { parsePaperHints, readSelectedVariant, resolveVariant, type ActiveVariant } from './amazon-page';
import type { PageDiscovery, PageState } from './side-state';
import type { LookupReply } from './background';
import { mountPanel, type Panel } from './panel';
import { generalListing, safeListingText } from '../../src/shared/ai';
import { discover, amazonCategory, readRows, type Product } from './discovery';
import { AUTO_SAVE, canSave, type SaveResult } from './records';
import { airInput, type AirInput, type AirDisplay } from './air';
import { displayedUsageEvents, USAGE_CONSENT_KEY, type UsageEvent } from './usage';

const selectedImage = imageReader();
let variant: ActiveVariant | null = null;
let panel: Panel | null = null;
let requestId = 0;
let pageKey = '';
let claimTimer: number | undefined;
let current: Product | null = null;
let autoSave = false;
let saveTimer: number | undefined;
let pendingSync = false;
let optedIn = false;
let consentRevision = 0;
let pendingConsent: boolean | null = null;
let usageSession: { analysis: AnalysisResponse; displayed: boolean; alternatives: boolean; clicked: boolean } | null = null;

// Each panel subscribes to the active tab in its own window. No page state is persisted.
const subscribers = new Set<chrome.runtime.Port>();
let state: PageState | null = null;
function broadcast(next: PageState | null) {
  state = next;
  for (const port of subscribers) port.postMessage(state);
}
chrome.runtime.onConnect?.addListener(port => {
  if (port.name !== 'ecopick.side' || port.sender?.id !== chrome.runtime.id) return;
  syncPage();
  subscribers.add(port);
  panel?.setSideOpen(true);
  port.onDisconnect.addListener(() => {
    subscribers.delete(port);
    panel?.setSideOpen(subscribers.size > 0);
  });
  port.onMessage.addListener(message => {
    syncPage();
    if (!state || message?.key !== pageKey) return;
    if (message.type === 'claim-review') {
      const {asin,found,claims,analysis,candidate} = state;
      panel?.showClaims(claims,{asin,category:found.category,analysis,candidate,receipt:message.receipt,offline:message.offline});
      // Reuse a side-panel check briefly on this exact page only, without any
      // background lookups, persistent storage or sending claim text.
      window.clearTimeout(claimTimer);
      claimTimer = window.setTimeout(() => {
        if (state?.key === message.key) panel?.showClaims(claims,{asin,category:found.category,analysis,candidate});
      },60000);
      return;
    }
    if (message.type === 'confirm-ai' && (current || state.general) && document.visibilityState === 'visible') {
      port.postMessage({type:'ai-confirmed',key:pageKey,auto:message.auto === true});
    }
    if (message.type === 'confirm-product' && (current || state.general) && document.visibilityState === 'visible') {
      port.postMessage({type:'confirmed',key:pageKey,auto:message.auto === true});
    }
    if (message.type === 'save') void saveCurrent(false);
    if (message.type === 'retry') {
      pageKey = '';
      syncPage();
    }
  });
  port.postMessage(state);
});

function scheduleSync() {
  if (pendingSync) return;
  pendingSync = true;
  window.setTimeout(() => {
    pendingSync = false;
    syncPage();
  }, 40);
}

function syncPage() {
  const parsed = parseAmazonProductUrl(location.href);
  if (!parsed.ok) {
    variant = null;
    clearPanel();
    return;
  }

  // A product URL is enough for the launcher, even while the title or variant is changing.
  const selectedAsin = readSelectedVariant(document);
  if (selectedAsin !== undefined) {
    variant = resolveVariant(variant, { pathAsin: parsed.asin, selectedAsin });
  } else if (variant?.pathAsin !== parsed.asin) variant = null;
  const asin = variant?.asin ?? parsed.asin;
  const name = document.querySelector('#productTitle, #ebooksProductTitle, #title > h1')?.textContent?.trim() ?? '';
  const rows = name ? readRows(document) : [];
  // Some listings expose the selected ASIN only on the main product form.
  if (name && !rows.some(([k])=>k==='asin')) {
    const field=document.querySelector<HTMLInputElement>('input#ASIN[name="ASIN"]');
    if (field?.value) rows.push(['asin',field.value.trim()]);
  }
  const hovered = document.querySelector('[id*="twister" i] [data-asin]:hover');
  const hover = !!hovered && hovered.getAttribute('data-asin')?.toUpperCase() !== asin;
  const breadcrumb = amazonCategory(document);
  const found: PageDiscovery = selectedAsin === undefined
    ? {category:'unknown', issue:'Could not identify the selected variant. Choose a size or model and try again.'}
    : !name
      ? {category:'unknown', issue:'Product details not detected. Refresh the Amazon page and try again.'}
      : discover(name, rows, asin, hover, breadcrumb) ?? {category:'unknown', issue:'To analyze this listing, EcoPick needs a matching ASIN in product details.'};
  let air: AirInput | null = null;
  if (__AIR_PREVIEW__ && found.category === 'air-cleaner') {
    air = 'issue' in found ? { issue: found.issue } : airInput(name, rows, asin);
  }
  const paper = found.category === 'copy-paper' && !hover
    && !rows.some(([label,value]) => label === 'asin' && value.toUpperCase() !== asin);
  const hints = paper && 'product' in found ? parsePaperHints(name, new Map(rows)) : undefined;
  const stable = !hover && selectedAsin !== undefined && name && rows.some(([k]) => k === 'asin')
    && rows.every(([k,v]) => k !== 'asin' || v.toUpperCase() === asin);
  const candidate = {asin,category:'unknown',title:name.replace(/\s+/g,' ').slice(0,140).trim(),
    breadcrumb:safeListingText(breadcrumb) ? breadcrumb.slice(0,64).trim() : ''};
  const needsGeneral = found.category==='unknown' || ('product' in found && !canSave(found.product));
  const general = stable && needsGeneral && safeListingText(name) && generalListing(candidate) ? candidate : undefined;
  if (stable && found.category==='unknown') found.issue = general
    ? 'No category rating yet. Open details for general AI guidance.'
    : 'AI analysis needs a clear product title without contact details or links.';
  // A model or barcode conflict blocks analysis, but the selected listing can still show its photo.
  const preview = stable
    ? listingPreview(name,'product' in found ? found.product : undefined,selectedImage(document,asin),rows) : undefined;
  const claims = stable && ('product' in found || found.category === 'unknown')
    ? detectClaims(name, rows, [...document.querySelectorAll('#feature-bullets li')]
      .filter(node => !node.closest('[hidden], [aria-hidden="true"], .aok-hidden'))
      .slice(0,12).map(node => node.textContent ?? ''), 'product' in found ? found.product.specs : undefined) : [];
  // Conflicting or unreadable rows must not be treated like absent specifications.
  const checkingEPA = !!(stable && 'product' in found && canSave(found.product) && candidateKey(found.product)
    && !(['flow','zones'] as const).some(key=>found.product.specs[key] === undefined
      && rows.some(([label])=>metrics[key].field.test(label))));
  const nextKey = JSON.stringify([asin, found, general, air, hints, paper, claims, checkingEPA, !!preview, preview?.report,preview?.electronic]);
  if (!panel) {
    panel = mountPanel({
      retry() {
        pageKey = '';
        syncPage();
      },
      onSave() { void saveCurrent(false); },
      onOpen: recordDisplay,
      onAlternativeClick: recordClick,
      onConsentChange: saveConsent,
    });
    panel.setConsent(optedIn);
    panel.setSideOpen(subscribers.size > 0);
  }
  panel.attach();
  if (pageKey === nextKey) {
    // Gallery and title updates are display-only. Do not restart a lookup or save.
    if (state && previewChanged(state.preview,preview)) {
      broadcast({...state,preview});
      panel.showPreview(preview,asin,current);
    }
    return;
  }
  window.clearTimeout(claimTimer);
  pageKey = nextKey;
  requestId++;
  usageSession = null;
  current = 'product' in found ? found.product : null;
  broadcast({key:pageKey,asin,found,general,claims,preview,checkingEPA,loading:paper || !!air});
  panel.showDiscovery(asin, found, paper || !!air,preview);
  panel.showClaims(claims,{asin,category:found.category});
  scheduleSave();
  if (checkingEPA && current) void checkLocalSource(current);
  if (air || paper) void loadVariant(asin, air, hints);
}

async function checkLocalSource(product:Product) {
  const id = requestId;
  let candidate: Candidate|undefined;
  try {
    candidate = await chrome.runtime.sendMessage({type:'ecopick.epa',product}) ?? undefined;
  } catch { /* A missing local index must not block the product card or reviewed lookup. */ }
  syncPage();
  if (requestId !== id || !state || product !== current) return;
  panel?.showClaims(state.claims,{asin:product.asin,category:product.category,candidate});
  broadcast({...state,checkingEPA:false,candidate});
}

function clearPanel() {
  if (panel) requestId++;
  pageKey = '';
  current = null;
  if (state) broadcast(null);
  window.clearTimeout(claimTimer);
  window.clearTimeout(saveTimer);
  panel?.dispose();
  panel = null;
  usageSession = null;
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  if (autoSave && current && canSave(current) && !chrome.extension?.inIncognitoContext) {
    saveTimer = window.setTimeout(() => void saveCurrent(true), 1000);
  }
}

async function saveCurrent(auto: boolean) {
  const product = current;
  syncPage();
  if (!product || product !== current || !canSave(product) || (auto && !autoSave)) return;
  window.clearTimeout(saveTimer);
  let result: SaveResult;
  try {
    result = await chrome.runtime.sendMessage({ type:'ecopick.save', product, auto }) ?? 'failed';
  } catch { result = 'failed'; }
  if (current === product && result !== 'disabled' && state) {
    panel?.saved(result);
    broadcast({...state,saved:result});
  }
}

async function loadVariant(asin: string, air: AirInput | null, hints?: ProductHints) {
  const currentRequest = requestId;
  usageSession = null;
  panel?.loading();
  if (__AIR_PREVIEW__ && air) {
    if ('issue' in air) {
      if (state) broadcast({...state,loading:false,air});
      panel?.showAir(air);
      return;
    }
    let result: AirDisplay | undefined;
    try {
      result = await chrome.runtime.sendMessage({ type: 'ecopick.air', identity: air.identity });
    } catch { /* A reloaded extension can lose the service worker connection. */ }
    syncPage();
    if (requestId !== currentRequest || variant?.asin !== asin || !panel) return;
    if (state) broadcast({...state,loading:false,air:result,error:!result});
    if (result) panel.showAir(result);
    else panel.showError(false);
    return;
  }

  let reply: LookupReply | undefined;
  try {
    reply = await chrome.runtime.sendMessage({ type: 'ecopick.lookup', asin, hints });
  } catch {
    // A reloaded extension and an unreachable service share the same retry UI.
  }

  syncPage();
  if (requestId !== currentRequest || variant?.asin !== asin || !panel) return;
  if (reply?.ok && reply.analysis.asin === asin) {
    usageSession = { analysis: reply.analysis, displayed: false, alternatives: false, clicked: false };
    if (state) broadcast({...state,loading:false,analysis:reply.analysis});
    panel.showAnalysis(reply.analysis);
    if (state) panel.showClaims(state.claims,{asin,category:state.found.category,analysis:reply.analysis});
    recordDisplay();
  } else {
    const {busy, disabled} = reply?.ok === false ? reply : {};
    if (state) broadcast({...state,loading:false,error:true,busy,disabled});
    panel.showError(busy,disabled);
  }
}

function recordDisplay() {
  if (!optedIn || !panel?.isOpen() || !usageSession) return;
  for (const event of displayedUsageEvents(usageSession.analysis)) {
    if (event === 'recommendations-shown') {
      if (usageSession.alternatives || !panel.showsAlternatives()) continue;
      usageSession.alternatives = true;
    } else if (usageSession.displayed) continue;
    sendUsage(event);
  }
  usageSession.displayed = true;
}

function recordClick() {
  if (!optedIn || !panel?.isOpen() || !usageSession || usageSession.clicked) return;
  usageSession.clicked = true;
  sendUsage('recommendation-click');
}

function sendUsage(event: UsageEvent) {
  void chrome.runtime.sendMessage({ type: 'ecopick.usage', event }).catch(() => {});
}

function setConsent(checked: boolean) {
  optedIn = checked;
  panel?.setConsent(checked);
  if (checked) recordDisplay();
}

function saveConsent(checked: boolean) {
  const revision = ++consentRevision;
  pendingConsent = checked;
  if (!checked) setConsent(false);
  void chrome.storage.local.set({ [USAGE_CONSENT_KEY]: checked }).then(() => {
    if (consentRevision !== revision) return;
    pendingConsent = null;
    setConsent(checked);
  }).catch(() => {
    if (consentRevision !== revision) return;
    pendingConsent = null;
    setConsent(false);
  });
}

let autoChanged = false;
void chrome.storage.local.get(AUTO_SAVE).then(settings => {
  if (!autoChanged) {
    autoSave = settings[AUTO_SAVE] === true;
    scheduleSave();
  }
}).catch(() => {});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (AUTO_SAVE in changes) {
    autoChanged = true;
    autoSave = changes[AUTO_SAVE].newValue === true;
    scheduleSave();
  }
  if (!(USAGE_CONSENT_KEY in changes)) return;
  const next = changes[USAGE_CONSENT_KEY].newValue === true;
  if (pendingConsent !== null && pendingConsent !== next) return;
  pendingConsent = null;
  consentRevision++;
  setConsent(next);
});

void chrome.storage.local.get(USAGE_CONSENT_KEY).then((preference) => {
  if (consentRevision === 0) setConsent(preference[USAGE_CONSENT_KEY] === true);
}).catch(() => {});

function onImageChange(event:Event) {
  if (event.target instanceof HTMLImageElement && event.target.matches(mainImages)) scheduleSync();
}
document.addEventListener('load',onImageChange,true);
document.addEventListener('error',onImageChange,true);
const observer = new MutationObserver(records=>{
  if (records.some(record=>record.attributeName !== 'style' || (record.target instanceof Element &&
      record.target.closest('#main-image-container, #imageBlock, #altImages, #imgTagWrapperId, #landingImage')))) scheduleSync();
});
observer.observe(document.body, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['aria-checked', 'aria-selected', 'class', 'data-asin', 'src', 'srcset', 'data-src', 'data-a-dynamic-image', 'data-old-hires', 'aria-hidden', 'hidden', 'style'],
});
{
  const checkHover = (event: PointerEvent) => {
    if (event.target instanceof Element && event.target.closest('[id*="twister" i] [data-asin]')) scheduleSync();
  };
  document.addEventListener('pointerover', checkHover);
  document.addEventListener('pointerout', checkHover);
}

window.addEventListener('popstate', scheduleSync);
window.addEventListener('pageshow', scheduleSync);
(window as Window & { navigation?: EventTarget }).navigation?.addEventListener('currententrychange', scheduleSync);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleSync();
});

syncPage();
