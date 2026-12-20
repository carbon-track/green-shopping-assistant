/// <reference types="chrome" />

import { parseAmazonProductUrl } from '../../src/shared/amazon';
import type { AnalysisResponse, ProductHints } from '../../src/shared/contracts';
import { parsePaperHints, readSelectedVariant, resolveVariant, type ActiveVariant } from './amazon-page';
import type { PageState } from './side-state';
import type { LookupReply } from './background';
import { mountPanel, type Panel } from './panel';
import { discover, readRows, type Product } from './discovery';
import { AUTO_SAVE, canSave, type SaveResult } from './records';
import { airInput, type AirInput, type AirDisplay } from './air';
import { displayedUsageEvents, USAGE_CONSENT_KEY, type UsageEvent } from './usage';

let variant: ActiveVariant | null = null;
let panel: Panel | null = null;
let requestId = 0;
let pageKey = '';
let current: Product | null = null;
let autoSave = false;
let saveTimer: number | undefined;
let pendingSync = false;
let optedIn = false;
let consentRevision = 0;
let pendingConsent: boolean | null = null;
let usageSession: { analysis: AnalysisResponse; displayed: boolean; clicked: boolean } | null = null;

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
  port.onDisconnect.addListener(() => subscribers.delete(port));
  port.onMessage.addListener(message => {
    syncPage();
    if (!state || message?.key !== pageKey) return;
    if (message.type === 'confirm-product' && current && document.visibilityState === 'visible') {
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
  const title = document.querySelector('#productTitle');
  const anchor = title?.closest('h1') ?? title;
  if (!parsed.ok || !anchor) {
    variant = null;
    clearPanel();
    return;
  }

  const selectedAsin = readSelectedVariant(document);
  if (selectedAsin === undefined) {
    clearPanel();
    return;
  }
  variant = resolveVariant(variant, { pathAsin: parsed.asin, selectedAsin });
  const { asin } = variant;
  const name = title?.textContent ?? '';
  const rows = readRows(document);
  const hovered = document.querySelector('[id*="twister" i] [data-asin]:hover');
  const hover = !!hovered && hovered.getAttribute('data-asin')?.toUpperCase() !== asin;
  const found = discover(name, rows, asin, hover);
  if (!found) {
    clearPanel();
    return;
  }
  let air: AirInput | null = null;
  if (__AIR_PREVIEW__ && found.category === 'air-cleaner') {
    air = 'issue' in found ? { issue: found.issue } : airInput(name, rows, asin);
  }
  const paper = found.category === 'copy-paper';
  const hints = paper && 'product' in found ? parsePaperHints(name, new Map(rows)) : undefined;
  const nextKey = JSON.stringify([asin, found, air, hints]);
  if (!panel) {
    panel = mountPanel(anchor, {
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
  }
  panel.placeAfter(anchor);
  if (pageKey === nextKey) return;
  pageKey = nextKey;
  requestId++;
  usageSession = null;
  current = 'product' in found ? found.product : null;
  broadcast({key:pageKey,asin,found,loading:paper || !!air});
  panel.showDiscovery(found, paper || !!air);
  scheduleSave();
  if (air || paper) void loadVariant(asin, air, hints);
}

function clearPanel() {
  if (panel) requestId++;
  pageKey = '';
  current = null;
  if (state) broadcast(null);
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
    usageSession = { analysis: reply.analysis, displayed: false, clicked: false };
    if (state) broadcast({...state,loading:false,analysis:reply.analysis});
    panel.showAnalysis(reply.analysis);
    recordDisplay();
  } else {
    if (state) broadcast({...state,loading:false,error:true});
    panel.showError(reply?.ok === false && reply.busy);
  }
}

function recordDisplay() {
  if (!optedIn || !panel?.isOpen() || !usageSession || usageSession.displayed) return;
  usageSession.displayed = true;
  for (const event of displayedUsageEvents(usageSession.analysis)) sendUsage(event);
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

const observer = new MutationObserver(scheduleSync);
observer.observe(document.body, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['aria-checked', 'aria-selected', 'class', 'data-asin'],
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
