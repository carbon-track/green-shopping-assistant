import type { Claim, ClaimContext } from './claims';
import { claimCss, renderClaims } from './claim-view';
import type { PageDiscovery } from './side-state';
import { categories, describeProduct, type Product } from './discovery';
import { picoView, scenery } from './pico';
import { picoCss } from './pico-style';
import { productHeader, previewCss, type Preview } from './product-preview';
import { canSave, type SaveResult } from './records';
import { compareFiber } from '../../src/shared/comparison';
import type {
  AnalysisResponse, EvidenceSummary, Interval, MetricResult, PaperSpecs, Price, Rating, Recommendation,
} from '../../src/shared/contracts';
import { floatingCard } from './floating';
import { listingSummary, paperScore, ratingError, scoreCss } from './score';
import { panelCss } from './panel-style';
import type { AirDisplay } from './air';

const stateMessage = {
  rated: '',
  'insufficient-evidence': 'There is not enough verified evidence to rate this product yet.',
  unindexed: 'EcoPick has not cataloged environmental evidence for this product yet.',
  unrecognized: 'EcoPick has not cataloged this product and could not verify its specifications.',
  'unsupported-category': 'Paper ratings cover white US Letter copy paper.',
};

const evidenceStatus = {
  verified: 'Verified', partial: 'Partially verified', insufficient: 'Insufficient evidence', 'under-review': 'Under review',
};

const metricStatus = {
  verified: 'Verified', missing: 'Unverified', expired: 'Verification expired', withdrawn: 'Evidence withdrawn',
  conflicted: 'Conflicting evidence under review',
};

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const timestamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });

export interface Panel {
  attach(): void;
  setSideOpen(active: boolean): void;
  isOpen(): boolean;
  showsAlternatives(): boolean;
  setConsent(checked: boolean): void;
  loading(): void;
  showError(busy?: boolean, disabled?: boolean): void;
  showAnalysis(analysis: AnalysisResponse): void;
  showClaims(claims: Claim[], context: ClaimContext): void;
  showAir(result: AirDisplay): void;
  showDiscovery(asin: string, found: PageDiscovery, lookup: boolean,preview?:Preview): void;
  showPreview(preview:Preview|undefined,asin:string,product:Product|null):void;
  saved(result: SaveResult): void;
  dispose(): void;
}

interface PanelActions {
  retry(): void;
  onSave(): void;
  onOpen(): void;
  onAlternativeClick(): void;
  onConsentChange(checked: boolean): void;
}

export function mountPanel(actions: PanelActions): Panel {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(panelCss + scoreCss + claimCss + previewCss + picoCss);
  root.adoptedStyleSheets = [sheet];

  const trigger = element('button', 'trigger');
  trigger.append(element('span','mark'));
  trigger.type = 'button';
  const dock = element('div','dock');
  // Keep only the small controls in the top layer, never a viewport-sized hit target.
  dock.setAttribute('popover','manual');
  const grip = element('button','grip');
  grip.type = 'button';
  grip.setAttribute('aria-label','Move EcoPick up or down');
  grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown');
  dock.append(trigger,grip);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'ecopick-panel');

  const popover = element('section', 'dialog');
  popover.id = 'ecopick-panel';
  popover.setAttribute('popover', 'manual');
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-labelledby', 'ecopick-heading');
  const header = element('header', 'header');
  const heading = element('h2', undefined, 'EcoPick');
  heading.id = 'ecopick-heading';
  const close = element('button', 'close');
  close.append(icon('M5 5l14 14M19 5 5 19'));
  close.setAttribute('aria-label', 'Close EcoPick');
  const gear = element('button','gear');
  gear.append(icon('M10 2h4l.6 2.4 1.1.5 2.1-1.2 2.6 2.6-1.2 2.1.5 1.1L22 10v4l-2.3.5-.5 1.1 1.2 2.1-2.6 2.6-2.1-1.2-1.1.5L14 22h-4l-.6-2.4-1.1-.5-2.1 1.2-2.6-2.6 1.2-2.1-.5-1.1L2 14v-4l2.3-.5.5-1.1-1.2-2.1 2.6-2.6 2.1 1.2 1.1-.5Z M15.4 12a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 1 0 6.8 0'));
  gear.setAttribute('aria-label','Settings');
  gear.setAttribute('aria-expanded','false');
  gear.setAttribute('aria-controls','ecopick-settings');
  const coverage = element('span','profile-glance');
  header.append(element('span','mark'),heading,coverage,gear,close);
  const content = element('div','content');
  const identity = element('div','listing');
  const listing = element('div','listing');
  const claims = element('div','claims');
  const footer = element('footer','footer');
  const save = element('button','save');
  save.append(icon('M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5Z'));
  save.setAttribute('aria-label','Save on this device');
  save.title = 'Save on this device';
  save.addEventListener('click', actions.onSave);
  const feedback = status('');
  const side = element('button','side','View details');
  side.setAttribute('aria-label','View details in side panel');
  side.prepend(icon('M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M14 4v16'));
  side.hidden = !chrome.runtime.getURL;
  const sideError = status('');
  sideError.classList.add('side-error');
  const settings = element('div','settings');
  settings.id = 'ecopick-settings';
  settings.hidden = true;
  function setSettings(visible: boolean) {
    settings.hidden = !visible;
    if (visible) popover.scrollTop = 0;
    gear.setAttribute('aria-expanded',String(visible));
  }
  gear.onclick = () => setSettings(settings.hidden);
  popover.ontoggle = () => {
    if (!popover.matches(':popover-open')) setSettings(false);
  };
  const pico = picoView(popover,settings);
  const usage = element('label','preference');
  const consent = element('input');
  consent.type = 'checkbox';
  usage.append(consent, 'Share anonymous usage counts');
  consent.onchange = () => actions.onConsentChange(consent.checked);
  if (!__AIR_PREVIEW__) settings.append(usage);
  const privacy = externalLink('Privacy', 'https://ecopick.carbontrackapp.com/#privacy');
  if (privacy) settings.append(privacy);
  footer.append(sideError,side,save,feedback);
  popover.append(header,settings,identity,listing,content,claims,footer);
  root.append(dock,popover);
  document.body.append(host);
  // Only remember viewed results in this document. A transient hover or a
  // gallery refresh must not re-arm the notice for the same selected ASIN.
  const viewed = new Set<string>();
  let selected = '';
  let hasResult = false;
  let hasEvidence = false;
  const floating = floatingCard(host,root,dock,trigger,grip,popover,close,side,sideError,()=>{
    refreshNotice();
    actions.onOpen();
  });
  function refreshNotice() {
    const ready = !!selected && (hasResult || hasEvidence);
    if (ready && (floating.open() || host.hidden)) viewed.add(selected);
    const unread = ready && !viewed.has(selected);
    trigger.toggleAttribute('data-unread',unread);
    if (unread) trigger.setAttribute('aria-description','New analysis available');
    else trigger.removeAttribute('aria-description');
  }
  function badge(description: string) {
    trigger.setAttribute('aria-label', 'EcoPick · ' + description);
  }
  function update(available:boolean, ...children: HTMLElement[]) {
    hasResult = available;
    refreshNotice();
    const restore = root.activeElement && content.contains(root.activeElement);
    content.replaceChildren(...children);
    pico.refresh();
    if (restore && floating.open()) close.focus({preventScroll:true});
  }

  return {
    attach: floating.attach,
    isOpen: floating.open,
    showsAlternatives: () => !!content.querySelector('.alternatives')?.getClientRects().length,
    setSideOpen(active) {
      floating.setSideOpen(active);
      refreshNotice();
    },
    setConsent(checked) {
      consent.checked = checked;
    },
    showClaims(items, context) {
      hasEvidence = renderClaims(claims,items,context);
      refreshNotice();
      pico.refresh();
    },
    showPreview(preview,asin,product) {
      identity.replaceChildren(preview ? productHeader(preview,asin,product ?? undefined) : scenery());
      pico.refresh();
    },
    showDiscovery(asin, found, lookup,preview) {
      this.showPreview(preview,asin,'product' in found ? found.product : null);
      floating.refresh(asin);
      selected = 'product' in found && !preview?.electronic?.conflict ? asin : '';
      hasEvidence = false;
      coverage.textContent = '';
      update(false);
      pico.show('issue' in found ? 'search' : 'wave');
      listing.replaceChildren();
      feedback.textContent = '';
      save.hidden = true;
      if (found.category === 'unknown') {
        badge('Amazon product');
        if (!preview) listing.append(element('h3','product-name','Amazon.com · ' + asin));
        listing.append(status(found.issue));
        return;
      }
      const category = categories[found.category];
      badge(category);
      if ('issue' in found) {
        badge('Check identity');
        listing.append(element('h3','product-name',category),status(found.issue));
        return;
      }
      const p = found.product;
      const fallback = [p.brand, p.model].filter(Boolean).join(' ');
      const summary = lookup ? null : listingSummary(p,false,preview);
      if (summary) {
        if (summary.coverage!==undefined) coverage.textContent = summary.coverage
          ? summary.coverage+'% coverage' : 'Single indicator';
        update(summary.hasResult,summary.wrap);
      }
      if (!preview) listing.append(element('h3','product-name',fallback || category));
      const facts = summary?.facts ?? describeProduct(p);
      if (facts.length) listing.append(element('p','facts',facts.join(' · ')));
      if (!preview) listing.append(element('p','specs',[category,p.asin,'Unverified listing'].join(' · ')));
      if ('getURL' in chrome.runtime && canSave(p)) {
        save.disabled = false;
        save.hidden = false;
      }
    },
    saved(result) {
      if (result === 'saved' && floating.open()) pico.saved();
      save.disabled = result !== 'failed';
      feedback.textContent = result === 'failed' ? 'Could not save. Try again.'
        : result === 'conflict' ? 'Details changed. Check the saved product in EcoPick.'
        : 'Saved on this device.';
    },
    loading() {
      pico.show('loading');
      update(false,status('Checking this product…'));
    },
    showError(busy,disabled) {
      pico.show('search');
      if (disabled) return update(false,status(ratingError(busy,disabled)));
      const button = element('button', 'retry', 'Try again');
      button.type = 'button';
      button.addEventListener('click', actions.retry);
      update(false,status(ratingError(busy)), button);
    },
    showAir(result) {
      if (!__AIR_PREVIEW__) return;
      pico.show('thinking');
      if ('issue' in result) {
        badge('Check identity');
        const nodes: HTMLElement[] = [status(result.issue)];
        if (result.retry) {
          const retry = element('button', 'retry', 'Try again');
          retry.type = 'button';
          retry.addEventListener('click', actions.retry);
          nodes.push(retry);
        }
        update(false,...nodes);
        return;
      }
      const energy = number.format(Number(result.annual)) + ' kWh/year';
      badge('Candidate · ' + energy);
      const link = externalLink('ENERGY STAR ' + result.id,
        'https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=' + encodeURIComponent(result.id));
      update(true,element('h3', 'product-name', result.name),
        status('Local preview · Pending identity review · No grade'),
        element('strong', 'grade', energy + ' at 16 active hours per day'),
        element('p', 'specs', result.area + ' ft² · IEF ' + result.ief + ' cfm/W · Smoke CADR ' + result.smoke + ' cfm'),
        ...(link ? [link] : []), element('p', 'specs', 'Source updated ' + result.updated));
    },
    showAnalysis(analysis) {
      pico.show('thinking');
      const higher = analysis.recommendations.filter(item => item.comparison === 'higher').length;
      const { rating } = analysis;
      const nodes = buildAnalysis(analysis, actions.onAlternativeClick, true);
      if (rating) {
        const summary = buildRating(rating);
        const details = element('details','breakdown');
        details.append(element('summary',undefined, higher ? higher + ' rated higher' : 'Rating details'),
          ...nodes);
        details.ontoggle = actions.onOpen;
        update(true,summary,details);
        if (!identity.querySelector('.product-header')) listing.replaceChildren(element('h3','product-name',analysis.product?.title || 'Copy paper'),
          element('p','specs','Amazon.com · ' + analysis.asin));
      } else update(analysis.recommendations.length>0 || !!analysis.evidence?.coverage,...nodes);
    },
    dispose() {
      floating.dispose();
      pico.dispose();
    },
  };
}

export function buildAnalysis(analysis: AnalysisResponse, onAlternativeClick: () => void, separateScore = false): HTMLElement[] {
  if (analysis.state === 'unrecognized' || analysis.state === 'unsupported-category') {
    return [status(stateMessage[analysis.state])];
  }

  const view: HTMLElement[] = [];
  if (analysis.product && !(separateScore && analysis.rating)) view.push(element('h3', 'product-name', analysis.product.title));
  if (analysis.specs) view.push(element('p', 'specs', describeSpecs(analysis.specs)));
  if (analysis.rating && !separateScore) view.unshift(buildRating(analysis.rating));
  if (analysis.state !== 'rated') view.push(status(stateMessage[analysis.state]));
  if (analysis.product?.price) view.push(buildPrice(analysis.product.price));
  if (analysis.evidence) view.push(buildEvidence(analysis.evidence));

  if (analysis.recommendations.length) {
    const alternatives = element('section', 'alternatives');
    alternatives.append(element('h3', undefined, analysis.rating ? 'Alternatives' : 'Verified high-rated references'));
    for (const candidate of analysis.recommendations.slice(0, 3)) {
      alternatives.append(buildCandidate(candidate, analysis.specs, analysis.evidence, onAlternativeClick));
    }
    view.push(alternatives);
  } else {
    view.push(status('No eligible alternatives are available.'));
  }
  return view;
}

function buildRating(rating: Rating): HTMLElement {
  return paperScore(rating,formatInterval(rating.score));
}

function buildEvidence(evidence: EvidenceSummary): HTMLElement {
  const details = element('details', 'evidence');
  details.append(element('summary', undefined, `Evidence · ${evidenceStatus[evidence.status]} · ${percent.format(evidence.coverage)} coverage`));
  const list = element('ul', 'metrics');
  for (const metric of evidence.metrics) {
    const entry = element('li');
    const name = metric.metric === 'post-consumer-fiber' ? 'Post-consumer recycled fiber' : 'Plastic-free sales packaging';
    entry.append(element('strong', undefined, name), element('p', 'specs', describeMetric(metric)));
    if (metric.checkedAt) entry.append(element('p', 'specs', `Checked ${formatTime(metric.checkedAt)}`));
    for (const source of metric.sources) {
      const link = externalLink(source.title, source.url);
      if (link) entry.append(link);
      if (source.excerpt) entry.append(element('p', 'excerpt', source.excerpt));
    }
    list.append(entry);
  }
  details.append(list);
  return details;
}

function buildCandidate(
  candidate: Recommendation,
  current: PaperSpecs | null,
  evidence: EvidenceSummary | null,
  onAlternativeClick: () => void,
): HTMLElement {
  const card = element('article', 'candidate');
  const title = element('h4', undefined, candidate.product.title);
  card.append(title, buildRating(candidate.rating));
  const specs = candidate.product.specs;
  if (specs) {
    card.append(element('p', 'specs', describeSpecs(specs)));
    if (candidate.product.price && specs.sheetCount > 500) {
      card.append(element('p', 'specs', `Price is for the full ${number.format(specs.sheetCount)}-sheet pack.`));
    }
  }
  if (candidate.product.price) card.append(buildPrice(candidate.product.price));
  if (candidate.comparison === 'higher') card.append(element('p', 'comparison', 'Higher within this rating’s scope.'));
  if (candidate.comparison === 'overlap') card.append(element('p', 'comparison', 'Higher verified lower bound. The score ranges overlap.'));

  const fiber = compareFiber(evidence, candidate.evidence);
  if (fiber) card.append(element('p', 'comparison', fiber));
  const oldPackaging = evidence?.metrics.find(metric => metric.metric === 'plastic-free-packaging');
  const newPackaging = candidate.evidence.metrics.find(metric => metric.metric === 'plastic-free-packaging');
  if (oldPackaging?.value && newPackaging?.value && oldPackaging.value.min > newPackaging.value.max) {
    card.append(element('p', 'comparison', 'This alternative uses plastic in its sales packaging.'));
  }
  if (specs && current && specs.brightness !== current.brightness) {
    card.append(element('p', 'comparison', `Brightness: ${specs.brightness} vs ${current.brightness} current.`));
  }
  if (candidate.premiumPer500Cents !== null) {
    const diff = candidate.premiumPer500Cents;
    const difference = diff === 0 ? 'Same price per 500 sheets' : `${usd.format(Math.abs(diff) / 100)} ${diff > 0 ? 'more' : 'less'} per 500 sheets`;
    card.append(element('p', candidate.highPremium ? 'high-premium' : 'comparison', `${difference}${candidate.highPremium ? ' · High premium' : ''}`));
  }
  card.append(buildEvidence(candidate.evidence));
  const link = candidate.product.productUrl && externalLink('View product', candidate.product.productUrl);
  if (link) {
    link.addEventListener('click', onAlternativeClick);
    card.append(link);
  }
  return card;
}

function describeMetric(metric: MetricResult): string {
  if (!metric.value || metric.status !== 'verified') return metricStatus[metric.status];
  if (metric.metric === 'post-consumer-fiber') return `${formatInterval(metric.value)}% · Verified`;
  return metric.value.min === 100 ? 'Plastic-free · Verified' : 'Contains plastic · Verified';
}

function buildPrice(price: Price): HTMLElement {
  const wrap = element('p', 'price');
  wrap.append(
    element('strong', undefined, `${usd.format(price.totalCents / 100)} total · ${usd.format(price.per500Cents / 100)} per 500 sheets`),
    element('span', 'specs', `Quote checked ${formatTime(price.checkedAt)}`),
  );
  return wrap;
}

function formatTime(date: string): string {
  const time = new Date(date);
  return Number.isFinite(time.valueOf()) ? `${timestamp.format(time)} UTC` : 'date unavailable';
}

function isRange(interval: Interval): boolean {
  return interval.min !== interval.max;
}

function formatInterval(interval: Interval): string {
  const low = number.format(interval.min);
  return isRange(interval) ? `${low}–${number.format(interval.max)}` : low;
}

function describeSpecs(specs: PaperSpecs): string {
  return `US Letter · ${specs.weightLb} lb · ${specs.brightness} bright · ${number.format(specs.sheetCount)} sheets`;
}

function status(text: string): HTMLParagraphElement {
  const message = element('p', 'message', text);
  message.setAttribute('role', 'status');
  return message;
}

function externalLink(label: string, url: string): HTMLAnchorElement | null {
  try {
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password) return null;
    const link = element('a', undefined, label);
    link.href = target.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch {
    return null;
  }
}

function icon(d: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  const path = document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',d);
  svg.append(path);
  return svg;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
