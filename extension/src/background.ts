/// <reference types="chrome" />

import { AUTO_SAVE, PREFIX, reconcile, validProduct, type Pending, type SaveResult } from './records';
import { localCandidate, type PublicIndex } from '../../src/shared/epa';
import type { Candidate } from '../../src/shared/claims';
import type { Product } from './discovery';
import { parseAmazonProductUrl } from '../../src/shared/amazon';
import { AMAZON_US, type AnalysisRequest, type AnalysisResponse, type ProductHints } from '../../src/shared/contracts';
import { isUsageEvent, USAGE_CONSENT_KEY, type UsageEvent } from './usage';
import { lookupAir, validIdentity, type AirDisplay } from './air';

const apiBase = __AIR_PREVIEW__ ? 'http://127.0.0.1:8791/api/v1/' : 'https://ecopick.carbontrackapp.com/api/v1/';

export type LookupReply = { ok: true; analysis: AnalysisResponse } | { ok: false; busy?: boolean; disabled?: boolean };

let index: Promise<PublicIndex> | undefined;
async function candidate(product:Product) {
  try {
    index ??= fetch(chrome.runtime.getURL('epa.json')).then(response=>{
      if (!response.ok) throw new Error('No local EPA data');
      return response.json();
    });
    return localCandidate(await index,product) ?? null;
  } catch {
    index = undefined;
    return null;
  }
}

chrome.runtime.onMessage.addListener((message: unknown, sender, reply: (response: LookupReply | AirDisplay | Candidate | SaveResult | boolean | null) => void) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !parseAmazonProductUrl(sender.url ?? '').ok) return;
  if (message && typeof message === 'object' && 'type' in message && message.type === 'ecopick.epa') {
    if (!('product' in message) || !validProduct(message.product)) return;
    void candidate(message.product).then(reply);
    return true;
  }
  if (message === 'ecopick.openSide' && sender.tab?.windowId !== undefined) {
    if (!chrome.sidePanel?.open) {
      reply(false);
      return;
    }
    // Keep open() in the original click's call stack.
    void chrome.sidePanel.open({windowId:sender.tab.windowId}).then(() => reply(true),() => reply(false));
    return true;
  }
  if (message && typeof message === 'object' && 'type' in message && message.type === 'ecopick.save') {
    if (!('product' in message) || !validProduct(message.product) || !('auto' in message) || typeof message.auto !== 'boolean') return;
    const { product, auto } = message;
    if (auto && sender.tab?.incognito) {
      reply('disabled');
      return;
    }
    // Serialize read/merge/write across shopping tabs.
    writes = writes.then(() => saveProduct(product, auto)).catch(() => 'failed' as const);
    void writes.then(reply);
    return true;
  }
  if (__AIR_PREVIEW__ && message && typeof message === 'object' && 'type' in message && message.type === 'ecopick.air') {
    if (!('identity' in message) || !validIdentity(message.identity)) return;
    void lookupAir(message.identity).then(reply);
    return true;
  }
  if (message && typeof message === 'object' && 'type' in message && message.type === 'ecopick.usage') {
    if (__AIR_PREVIEW__) return;
    if (!('event' in message) || !isUsageEvent(message.event)) return;
    void publishUsage(message.event).then(() => reply(null));
    return true;
  }
  const request = parseLookup(message);
  if (!request) return;
  void lookup(request).then(reply);
  return true;
});

function parseLookup(message: unknown): AnalysisRequest | null {
  if (!message || typeof message !== 'object') return null;
  const { type, asin, hints } = message as { type?: unknown; asin?: unknown; hints?: ProductHints };
  if (type !== 'ecopick.lookup' || typeof asin !== 'string' || !/^[A-Z0-9]{10}$/.test(asin)) return null;

  const result: AnalysisRequest = { marketplace: AMAZON_US, asin, surface: 'extension' };
  if (hints?.category === 'other') result.hints = { category: 'other' };
  if (hints?.category === 'copy-paper') {
    const { specs } = hints;
    result.hints = { category: 'copy-paper' };
    if (specs?.size === 'letter' && Number.isFinite(specs.weightLb) && Number.isFinite(specs.brightness)
      && Number.isSafeInteger(specs.sheetCount)) {
      result.hints.specs = {
        size: 'letter',
        weightLb: specs.weightLb,
        brightness: specs.brightness,
        sheetCount: specs.sheetCount,
      };
    }
  }
  return result;
}

async function lookup(request: AnalysisRequest): Promise<LookupReply> {
  try {
    const response = await post('analyses', request);
    if (response.status === 403) {
      const body = await response.json() as {error?: {code?:string}};
      return {ok:false, disabled:body.error?.code === 'surface-disabled'};
    }
    if (response.status === 429) return { ok: false, busy: true };
    if (!response.ok) return { ok: false };
    const analysis = await response.json() as AnalysisResponse;
    if (analysis.asin !== request.asin || analysis.marketplace !== request.marketplace) return { ok: false };
    return { ok: true, analysis };
  } catch {
    return { ok: false };
  }
}

async function publishUsage(event: UsageEvent): Promise<void> {
  try {
    const preference = await chrome.storage.local.get(USAGE_CONSENT_KEY);
    if (preference[USAGE_CONSENT_KEY] === true) await post('telemetry', { surface: 'extension', event });
  } catch {
    // Optional counts may be dropped when storage or networking is unavailable.
  }
}

function post(endpoint: 'analyses' | 'telemetry', data: AnalysisRequest | { surface: 'extension'; event: UsageEvent }) {
  return fetch(apiBase + endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(7000),
  });
}

let writes: Promise<SaveResult> = Promise.resolve('unchanged');

async function saveProduct(product: Product, auto: boolean): Promise<SaveResult> {
  const key = PREFIX + product.asin;
  const stored = await chrome.storage.local.get([AUTO_SAVE, key]);
  if (auto && stored[AUTO_SAVE] !== true) return 'disabled';
  const next = reconcile(stored[key] as Pending | undefined, product, new Date().toISOString());
  if (typeof next === 'string') return next;
  await chrome.storage.local.set({ [key]: next });
  return 'saved';
}

void chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true });
