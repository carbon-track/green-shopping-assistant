/// <reference types="chrome" />

import { parseAmazonProductUrl } from '../../src/shared/amazon';
import type { AnalysisResponse } from '../../src/shared/contracts';
import { readPaperHints, readSelectedVariant, resolveVariant, type ActiveVariant } from './amazon-page';
import type { LookupReply } from './background';
import { mountPanel, type Panel } from './panel';
import { displayedUsageEvents, USAGE_CONSENT_KEY, type UsageEvent } from './usage';

let variant: ActiveVariant | null = null;
let panel: Panel | null = null;
let requestId = 0;
let pendingSync = false;
let optedIn = false;
let consentRevision = 0;
let pendingConsent: boolean | null = null;
let usageSession: { analysis: AnalysisResponse; displayed: boolean; clicked: boolean } | null = null;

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
  if (!parsed.ok) {
    if (variant || panel) requestId++;
    variant = null;
    panel?.dispose();
    panel = null;
    usageSession = null;
    return;
  }
  if (!anchor) return;

  const previousAsin = variant?.asin;
  variant = resolveVariant(variant, { pathAsin: parsed.asin, selectedAsin: readSelectedVariant(document) });
  if (!panel) {
    panel = mountPanel(anchor, {
      retry() {
        const retryAsin = variant?.asin;
        syncPage();
        if (retryAsin && variant?.asin === retryAsin) void loadVariant(retryAsin);
      },
      onOpen: recordDisplay,
      onAlternativeClick: recordClick,
      onConsentChange: saveConsent,
    });
    panel.setConsent(optedIn);
  }
  panel.placeAfter(anchor);
  if (previousAsin !== variant.asin) void loadVariant(variant.asin);
}

async function loadVariant(asin: string) {
  const currentRequest = ++requestId;
  usageSession = null;
  panel?.loading();

  let reply: LookupReply | undefined;
  try {
    reply = await chrome.runtime.sendMessage({ type: 'ecopick.lookup', asin, hints: readPaperHints(document, asin) });
  } catch {
    // A reloaded extension and an unreachable service share the same retry UI.
  }

  syncPage();
  if (requestId !== currentRequest || variant?.asin !== asin || !panel) return;
  if (reply?.ok && reply.analysis.asin === asin) {
    usageSession = { analysis: reply.analysis, displayed: false, clicked: false };
    panel.showAnalysis(reply.analysis);
    recordDisplay();
  } else panel.showError(reply?.ok === false && reply.busy);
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

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !(USAGE_CONSENT_KEY in changes)) return;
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
  attributes: true,
  attributeFilter: ['aria-checked', 'aria-selected', 'class', 'data-asin'],
});

window.addEventListener('popstate', scheduleSync);
window.addEventListener('pageshow', scheduleSync);
(window as Window & { navigation?: EventTarget }).navigation?.addEventListener('currententrychange', scheduleSync);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleSync();
});

syncPage();
