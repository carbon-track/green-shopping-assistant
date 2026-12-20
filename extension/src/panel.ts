import { categories, describeProduct, type Discovery } from './discovery';
import { canSave, type SaveResult } from './records';
import { compareFiber } from '../../src/shared/comparison';
import type {
  AnalysisResponse, EvidenceSummary, Interval, MetricResult, PaperSpecs, Price, Rating, Recommendation,
} from '../../src/shared/contracts';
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
  placeAfter(anchor: Element): void;
  isOpen(): boolean;
  setConsent(checked: boolean): void;
  loading(): void;
  showError(busy: boolean | undefined): void;
  showAnalysis(analysis: AnalysisResponse): void;
  showAir(result: AirDisplay): void;
  showDiscovery(found: Discovery, lookup: boolean): void;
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

export function mountPanel(anchor: Element, actions: PanelActions): Panel {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(panelCss);
  root.adoptedStyleSheets = [sheet];

  const trigger = element('button', 'trigger');
  const label = element('span', undefined, 'EcoPick');
  trigger.append(element('span', 'mark'), label, element('span', 'chevron'));
  trigger.type = 'button';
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
  const close = element('button', 'close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close EcoPick');
  header.append(heading);
  if ('getURL' in chrome.runtime) {
    const side = element('button','retry','Open side panel');
    side.type = 'button';
    side.addEventListener('click', async () => {
      const opened = await chrome.runtime.sendMessage('ecopick.openSide').catch(() => false);
      if (opened) closePanel(false);
      else side.textContent = 'Use toolbar icon';
    });
    header.append(side);
  }
  header.append(close);
  const content = element('div', 'content');
  const footer = element('footer', 'footer');
  const preference = element('label', 'preference');
  const consent = element('input');
  consent.type = 'checkbox';
  preference.append(consent, 'Share anonymous usage counts');
  consent.addEventListener('change', () => actions.onConsentChange(consent.checked));
  footer.append(preference);
  const privacy = externalLink('Privacy', 'https://ecopick.carbontrackapp.com/#privacy');
  if (privacy) footer.append(privacy);
  const listing = element('div', 'content listing');
  const save = element('button', 'retry', 'Save on this device');
  save.type = 'button';
  save.addEventListener('click', actions.onSave);
  const feedback = status('');
  popover.append(header, content, listing);
  if (!__AIR_PREVIEW__) popover.append(footer);
  root.append(trigger, popover);
  anchor.after(host);

  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const open = () => popover.matches(':popover-open');

  function position() {
    if (!open()) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(420, window.innerWidth - 16);
    const below = window.innerHeight - rect.bottom - 16;
    const above = rect.top - 16;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const placeBelow = below >= 240 || below >= above;
    popover.style.left = `${left}px`;
    popover.style.width = `${width}px`;
    popover.style.maxHeight = `${Math.min(520, Math.max(120, placeBelow ? below : above))}px`;
    popover.style.top = placeBelow ? `${Math.max(8, rect.bottom + 8)}px` : 'auto';
    popover.style.bottom = placeBelow ? 'auto' : `${Math.max(8, window.innerHeight - rect.top + 8)}px`;
  }

  function closePanel(returnFocus: boolean) {
    if (!open()) return;
    popover.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  }

  trigger.addEventListener('click', () => {
    if (open()) {
      closePanel(true);
      return;
    }
    popover.showPopover();
    trigger.setAttribute('aria-expanded', 'true');
    position();
    close.focus();
    actions.onOpen();
  });
  close.addEventListener('click', () => closePanel(true));
  popover.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePanel(true);
    }
    if (event.key === 'Tab') {
      const controls = [...popover.querySelectorAll<HTMLElement>('button, a[href], input, summary')]
        .filter(control => control.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && root.activeElement === first && last) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && root.activeElement === last && first) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  document.addEventListener('pointerdown', event => {
    if (open() && !event.composedPath().includes(host)) closePanel(false);
  }, { signal });
  window.addEventListener('scroll', position, { capture: true, passive: true, signal });
  window.addEventListener('resize', position, { signal });

  function update(...children: HTMLElement[]) {
    const focusWillBeRemoved = root.activeElement && content.contains(root.activeElement);
    content.replaceChildren(...children);
    if (focusWillBeRemoved && open()) close.focus();
  }

  return {
    isOpen: open,
    setConsent(checked) {
      consent.checked = checked;
    },
    placeAfter(target) {
      if (target.nextElementSibling !== host) {
        const wasOpen = open();
        target.after(host);
        if (wasOpen) {
          popover.showPopover();
          position();
          close.focus();
        }
      }
    },
    showDiscovery(found, lookup) {
      update();
      listing.replaceChildren();
      const category = categories[found.category];
      label.textContent = 'EcoPick · ' + category;
      if ('issue' in found) {
        if (!lookup) {
          label.textContent = 'EcoPick · Check identity';
          listing.append(status(found.issue));
        }
        return;
      }
      const p = found.product;
      const identity = [p.brand, p.model].filter(Boolean).join(' ');
      const specs = describeProduct(p);
      listing.append(element('h3', 'product-name', identity || category),
        element('p', 'specs', [identity && category, p.asin, p.barcode].filter(Boolean).join(' · ')));
      if (specs.length) listing.append(element('p', undefined, specs.join(' · ')));
      listing.append(element('p', 'specs', 'Amazon listing · Unverified'));
      if (!chrome.runtime.getURL) return; // In-page replay has no extension storage.
      if (canSave(p)) {
        save.disabled = false;
        feedback.textContent = '';
        listing.append(save, feedback);
      } else listing.append(status('Need a brand and model or barcode to save.'));
    },
    saved(result) {
      save.disabled = result !== 'failed';
      feedback.textContent = result === 'failed' ? 'Could not save. Try again.'
        : result === 'conflict' ? 'Details changed. Check the saved product in EcoPick.'
        : 'Saved on this device.';
    },
    loading() {
      update(status('Checking this product…'));
    },
    showError(busy) {
      const button = element('button', 'retry', 'Try again');
      button.type = 'button';
      button.addEventListener('click', actions.retry);
      update(status(busy ? 'Too many lookups. Try again shortly.' : 'Rating service unavailable.'), button);
    },
    showAir(result) {
      if (!__AIR_PREVIEW__) return;
      if ('issue' in result) {
        label.textContent = 'EcoPick · Check identity';
        const nodes: HTMLElement[] = [status(result.issue)];
        if (result.retry) {
          const retry = element('button', 'retry', 'Try again');
          retry.type = 'button';
          retry.addEventListener('click', actions.retry);
          nodes.push(retry);
        }
        update(...nodes);
        return;
      }
      const energy = number.format(Number(result.annual)) + ' kWh/year';
      label.textContent = 'EcoPick · Candidate · ' + energy;
      const link = externalLink('ENERGY STAR ' + result.id + ' ↗',
        'https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=' + encodeURIComponent(result.id));
      update(element('h3', 'product-name', result.name),
        status('Local preview · Pending identity review · No grade'),
        element('strong', 'grade', energy + ' at 16 active hours per day'),
        element('p', 'specs', result.area + ' ft² · IEF ' + result.ief + ' cfm/W · Smoke CADR ' + result.smoke + ' cfm'),
        ...(link ? [link] : []), element('p', 'specs', 'Source updated ' + result.updated));
    },
    showAnalysis(analysis) {
      const higher = analysis.recommendations.filter(item => item.comparison === 'higher').length;
      const { rating } = analysis;
      const grade = rating && rating.grade !== rating.upperGrade ? `${rating.grade} (lower bound)` : rating?.grade;
      label.textContent = grade ? `EcoPick · ${grade}${higher ? ` · ${higher} rated higher` : ''}` : 'EcoPick';
      update(...buildAnalysis(analysis, actions.onAlternativeClick));
    },
    dispose() {
      closePanel(false);
      lifecycle.abort();
      host.remove();
    },
  };
}

export function buildAnalysis(analysis: AnalysisResponse, onAlternativeClick: () => void): HTMLElement[] {
  if (analysis.state === 'unrecognized' || analysis.state === 'unsupported-category') {
    return [status(stateMessage[analysis.state])];
  }

  const view: HTMLElement[] = [];
  if (analysis.product) view.push(element('h3', 'product-name', analysis.product.title));
  if (analysis.specs) view.push(element('p', 'specs', describeSpecs(analysis.specs)));
  if (analysis.rating) view.push(buildRating(analysis.rating));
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
  const wrap = element('div', 'rating');
  const grade = rating.grade !== rating.upperGrade
    ? `Grade ${rating.grade} lower bound · ${formatInterval(rating.score)} out of 100`
    : `Grade ${rating.grade} · ${formatInterval(rating.score)} out of 100`;
  wrap.append(element('strong', 'grade', grade), element('span', 'specs', rating.profileName));
  if (rating.upperGrade !== rating.grade) {
    wrap.append(element('span', 'specs', `Possible grades ${rating.grade}–${rating.upperGrade}`));
  }
  wrap.append(element('span', 'specs', `Rule ${rating.profileVersion}${rating.provisional ? ' · Provisional' : ''}`));
  return wrap;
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

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
