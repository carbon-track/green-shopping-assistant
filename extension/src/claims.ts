import { recentSnapshot } from '../../src/shared/epa';
import { claimLabels, needsShare, publicSource, validSource, type Candidate, type ClaimKind } from '../../src/shared/claims';
import type { AnalysisResponse } from '../../src/shared/contracts';
import { datasets, energyUrl, type Receipt } from '../../src/shared/submissions';
import { currentClaimReview } from '../../src/worker/domain';
import type { Category, Product } from '../../src/shared/products';
import type { Row } from './discovery';

export type Claim = {
  kind: ClaimKind;
  location: 'Title' | 'Product details' | 'Feature bullets' | 'Reviewed record';
  percent?: number;
  ambiguous?: boolean;
};

const types: [ClaimKind,RegExp][] = [
  ['eco',/\b(?:eco[- ]?friendly|environmentally friendly)\b/],
  ['biodegradable',/\bbio[- ]?degradable\b/],
  ['compostable',/\bcompostable\b/],
  ['neutral',/\b(?:carbon|climate)[- ]neutral\b/],
  ['plastic-free',/\bplastic[- ]free\b/],
  ['organic-cotton',/\borganic cotton\b/],
  ['energy-star',/\benergy ?star\b/],
  ['safer-choice',/\b(?:epa )?safer choice\b/],
  ['watersense',/\bwater ?sense\b/],
  ['gots',/\bgots(?:[- ]certified)?\b/],
  ['grs',/\bgrs(?:[- ]certified)?\b/],
  ['pcr',/\bpost[- ]consumer(?: recycled)? (?:fiber|fibre|content|plastic|paper|material)\b/],
  ['recycled',/\brecycled\b/],
];
const qualifiers = /\b(?:not|never|without|no|non|isn't|isn’t|isnt|doesn't|doesn’t|less than|up to|at least|may contain|unlike|rather than|compared (?:to|with)|not yet|working toward|aim to|goal|pending)\b/;
const details = /^(?:material(?: composition| type)?|fabric (?:type|composition)|certifications?|special features?|sustainability features?|eco features?|environmental claims?|packaging(?: material)?|recycled content|(?:product )?post[- ]consumer .+)$/i;

// Analyze only product-specific fields. A normalized kind, origin and number are
// sufficient for the UI. Never use review text, page links or raw snippets as proof.
export function detectClaims(title: string, rows: Row[], bullets: string[] = [], specs: Product['specs'] = {}): Claim[] {
  const claims = new Map<ClaimKind,Claim>();
  const disputed = new Set<ClaimKind>();
  function scan(value: string, location: Claim['location']) {
    const normalized = value.slice(0,1200).toLowerCase().replace(/[‑–‐]/g,'-').replace(/\s+/g,' ');
    for (const phrase of normalized.split(/[,;|!?\n]|\.(?!\d)|\s+(?:and|but|&)\s+/)) {
      const qualified = qualifiers.test(phrase) || /\b(?:false|uncertified|unverified|proposed|aspiration|expired)\b/.test(phrase);
      const pack = /\b(?:packaging|package|wrapper|shipping box|carton)\b/.test(phrase);
      const component = /\b(?:lining|shell|zipper|handle|strap|cap|lid|label|bottle|sole|upper|trim|filling|buttons?|tags?)\b/.test(phrase);
      for (const [base,pattern] of types) {
        const match = pattern.exec(phrase);
        if (!match) continue;
        let kind = base;
        if (base === 'plastic-free' && pack) kind = 'plastic-free-packaging';
        if (base === 'recycled') {
          if (/post[- ]consumer/.test(phrase)) continue;
          if (pack) kind = 'recycled-packaging';
          else if (/\brecycled cotton\b/.test(phrase)) kind = 'recycled-cotton';
          else if (/\brecycled polyester\b/.test(phrase)) kind = 'recycled-polyester';
        }
        if (qualified || (needsShare(kind) && /(?:^|[^\d.])0(?:\.0+)?\s*%/.test(phrase))) {
          disputed.add(kind);
          continue;
        }
        const numbers = [...phrase.matchAll(/(\d+(?:\.\d+)?)\s*%/g)];
        const before = phrase.slice(0,match.index);
        const after = phrase.slice(match.index + match[0].length);
        const share = before.match(/(?:^|[^\d.\-])(\d+(?:\.\d+)?)\s*%\s*$/)?.[1]
          ?? after.match(/^\s*(?:content|fiber|plastic|material|cotton|polyester)?\s*:?\s*(\d+(?:\.\d+)?)\s*%/)?.[1];
        const percent = needsShare(kind) && share && Number(share) > 0 && Number(share) <= 100 ? Number(share) : undefined;
        const prior = claims.get(kind);
        const conflict = prior?.percent !== undefined && percent !== undefined && prior.percent !== percent;
        const material = kind === 'recycled-polyester' ? 'polyester'
          : kind === 'organic-cotton' || kind === 'recycled-cotton' ? 'cotton' : undefined;
        const incompatible = percent !== undefined && material && (specs[material] < percent
          || specs[material === 'cotton' ? 'polyester' : 'cotton'] + percent > 100);
        const ambiguous = conflict || prior?.ambiguous || incompatible || component || (pack && !kind.endsWith('-packaging'))
          || (needsShare(kind) && (numbers.length > 1 || (numbers.length === 1 && percent === undefined)));
        if (!prior || ambiguous || (percent !== undefined && prior.percent === undefined)) {
          claims.set(kind,{kind,location,...(percent === undefined ? {} : {percent}),...(ambiguous ? {ambiguous:true} : {})});
        }
      }
    }
  }
  scan(title,'Title');
  for (const [label,value] of rows) {
    if (details.test(label)) scan(label + ': ' + value,'Product details');
  }
  for (const bullet of bullets.slice(0,12)) scan(bullet,'Feature bullets');
  for (const kind of disputed) {
    const claim = claims.get(kind);
    if (claim) claim.ambiguous = true;
  }
  return [...claims.values()];
}

export interface ClaimContext {
  asin: string;
  category: Category | 'unknown';
  analysis?: AnalysisResponse;
  receipt?: Receipt | null;
  offline?: boolean;
  candidate?: Candidate;
}

export type Finding = {
  claim: Claim;
  status: 'Verified' | 'Listing only' | 'Insufficient evidence';
  reason: string;
  source?: {url:string; label:string; date:string};
};

function evaluate(claim: Claim, ctx: ClaimContext, now:number): Finding {
  const {kind,percent} = claim;
  const {receipt,category,analysis,asin} = ctx;
  const insufficient = (reason:string): Finding => ({claim,status:'Insufficient evidence',reason});
  const verified = (url:string,label:string,date:string): Finding => ({
    claim,status:'Verified',reason:'Matched to this variant.',source:{url,label,date:date.slice(0,10)},
  });
  if (claim.ambiguous) return insufficient('The scope or percentage is unclear or inconsistent.');
  if (kind === 'eco') return insufficient('No specific environmental benefit is stated.');
  if (kind === 'neutral') return insufficient('Needs a defined emissions boundary, period and independent verification.');
  if (kind === 'compostable' || kind === 'biodegradable') return insufficient('Needs a test standard, disposal conditions and time frame.');
  if (needsShare(kind) && percent === undefined) return insufficient('A precise material percentage is missing.');
  if (receipt?.state === 'conflict') return insufficient('The reviewed identity does not match this variant.');

  if (category === 'copy-paper' && analysis?.asin === asin && analysis.product?.asin === asin
    && (kind === 'plastic-free-packaging' || kind === 'pcr')) {
    const metric = analysis.evidence?.metrics.find(m =>
      m.metric === (kind === 'pcr' ? 'post-consumer-fiber' : 'plastic-free-packaging'));
    if (metric && metric.status !== 'missing') {
      const source = metric.sources.find(s => (s.tier === 'manufacturer' || s.tier === 'certification') && publicSource(s.url));
      if (analysis.rating?.provisional || analysis.evidence?.status === 'under-review' || metric.status !== 'verified' || !metric.checkedAt
        || !currentClaimReview(metric.checkedAt,now) || !source) return insufficient('No current, reviewed catalog source.');
      const expected = percent ?? 100;
      if (metric.value?.min !== expected || metric.value.max !== expected) return insufficient('The catalog does not confirm this exact claim.');
      return verified(source.url,source.title,metric.checkedAt);
    }
  }

  if (receipt?.state === 'verified') {
    const energy = receipt.energy;
    if (kind === 'energy-star' && energy && category !== 'unknown' && Object.hasOwn(datasets,category)
      && energy.dataset === datasets[category as keyof typeof datasets] && /^\d+$/.test(energy.id)) {
      return verified(energyUrl(energy),'ENERGY STAR record',energy.updated);
    }
    const sources = receipt.evidence?.filter(e=>e.kind === kind) ?? [];
    if (sources.length) {
      const e = sources[0];
      if (sources.length !== 1 || !validSource(e) || !currentClaimReview(e.checkedAt,now)
        || e.percent !== percent) return insufficient('The reviewed source does not confirm this exact claim.');
      return verified(e.url,e.tier === 'certification' ? 'Certification record' : 'Manufacturer document',e.checkedAt);
    }
  }
  return {claim,status:'Listing only',reason:ctx.offline ? 'Evidence lookup unavailable. Try refreshing.'
    : 'No matching reviewed source available here.'};
}

export function assessClaims(claims: Claim[], ctx: ClaimContext, now=Date.now()) {
  return claims.map(c => evaluate(c,ctx,now));
}

export function claimTitle(claim: Claim) {
  return (claim.percent === undefined || claim.ambiguous ? '' : claim.percent + '% ') + claimLabels[claim.kind];
}

// A directory hit is never a claim made by the listing. Only an independently
// reviewed source may replace a pending reference when the page has no such text.
export function claimDisplay(claims:Claim[],context:ClaimContext,now=Date.now()) {
  const {candidate,receipt} = context;
  const results = assessClaims(claims,context,now);
  if (!candidate || !recentSnapshot(candidate.snapshot,now) || receipt?.state === 'conflict'
      || receipt?.state === 'rejected') return {checks:results};
  const same = results.find(result=>result.claim.kind === candidate.kind);
  if (same && same.status !== 'Listing only') return {checks:results};
  if (!same && receipt?.state === 'verified' && receipt.evidence?.some(e=>e.kind===candidate.kind)) {
    const record = evaluate({kind:candidate.kind,location:'Reviewed record'},context,now);
    if (record.status === 'Verified') return {checks:[record,...results]};
  }
  return {candidate,checks:results.filter(result=>result!==same)};
}
