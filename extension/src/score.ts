import { gradePose } from './pico';
import { appleReport, type Preview } from './product-preview';
import type { Grade, Rating } from '../../src/shared/contracts';
import { fields, metrics, type Product } from '../../src/shared/products';
import { airEfficiency, estimateLedEfficacy, INDICATORS_V1, LED_EFFICACY_PREVIEW as profile, listingIndicator } from '../../src/worker/domain';
import { datasets, type Receipt } from '../../src/shared/submissions';

export function ledEstimate(p: Product) {
  return p.category === 'led-bulb' ? estimateLedEfficacy(p.specs.lumens, p.specs.watts) : null;
}

function scoreBlock(grade: Grade, score: string, name: string, note: string, uncertain = false) {
  const wrap = document.createElement('div');
  wrap.className = 'score';
  wrap.dataset.grade = grade;
  wrap.dataset.expression = gradePose(grade,uncertain);
  const letter = document.createElement('strong');
  letter.className = 'letter';
  letter.textContent = grade;
  letter.setAttribute('aria-label', 'Grade ' + grade);
  const body = document.createElement('div');
  const title = document.createElement('span');
  title.textContent = name;
  const value = document.createElement('strong');
  value.textContent = score;
  const unit = document.createElement('span');
  unit.textContent = ' / 100';
  value.append(unit);
  const meta = document.createElement('small');
  meta.textContent = note;
  body.append(title,value,meta);
  wrap.append(letter,body);
  return wrap;
}

export function paperScore(rating: Rating, score: string) {
  const range = rating.upperGrade === rating.grade ? '' : 'Lower bound · Possible grades ' + rating.grade + '–' + rating.upperGrade + ' · ';
  return scoreBlock(rating.grade,score,rating.profileName,
    range + 'Rule ' + rating.profileVersion + (rating.provisional ? ' · Provisional' : ''),rating.provisional || rating.upperGrade !== rating.grade);
}

function indicatorDetails(basis: string, source: string) {
  const details = document.createElement('details');
  const title = document.createElement('summary');
  title.textContent = 'How this score works';
  const info = document.createElement('p');
  const bands = Object.entries(INDICATORS_V1.bands).map(([grade,min]) => grade + ' ≥ ' + min).join(' · ');
  info.textContent = 'EcoPick ' + INDICATORS_V1.version + ' · ' + basis + ' ' + bands
    + ' · E below 20, before rounding. Single indicator only. No certification or overall environmental rating.';
  const link = document.createElement('a');
  link.href = source;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Reference for this indicator ↗';
  details.append(title,info,link);
  return details;
}

export function reviewedAirScore(p: Product, receipt: Receipt) {
  const energy = receipt.energy;
  if (p.category !== 'air-cleaner' || receipt.state !== 'verified'
    || energy?.dataset !== datasets['air-cleaner'] || !energy.air) return null;
  const {pm25,ief} = energy.air;
  const result = airEfficiency(pm25,ief);
  if (!result) return null;
  const wrap = document.createElement('div');
  wrap.append(scoreBlock(result.grade, String(result.score), 'EcoPick · Air cleaning efficiency',
    'IEF ' + ief + ' cfm/W · ENERGY STAR data · ' + energy.updated),
    indicatorDetails('PM2.5 CADR ' + pm25 + ' cfm. The reference IEF for this size is ' + result.minimum
      + ' cfm/W. Score = 50 × IEF ÷ reference, capped at 100.', INDICATORS_V1.air.source));
  return wrap;
}

// Keep the most useful measured value prominent when no category rule exists.
export function listingSummary(product: Product, full = false,report?:Preview['report']) {
  const {category,specs} = product;
  const result = ledEstimate(product);
  const estimate = listingIndicator(product);
  const wrap = document.createElement('div');
  const facts: string[] = [];
  if (report === 'airpods-pro-3') wrap.append(appleReport(full));
  const available = fields[category].filter(key => specs[key] !== undefined);
  const fibers = available.filter(k=>k==='cotton' || k==='polyester').sort((a,b)=>specs[b]-specs[a]);
  if (fibers.length) {
    const fabric = document.createElement('div');
    fabric.className = 'metric fabric';
    const composition = document.createElement('strong');
    composition.textContent = fibers.map(k=>specs[k]+'% '+metrics[k].label.toLowerCase()).join(' · ');
    fabric.append('Fabric composition',composition);
    wrap.append(fabric);
  }
  const main = category === 'led-bulb' || estimate || fibers.length ? undefined
    : available.find(key => key === 'annual') ?? available.find(key => key === 'watts') ?? available[0];
  for (const key of available) {
    if (key === 'cotton' || key === 'polyester') continue;
    if (estimate && 'metric' in estimate && key === estimate.metric) continue;
    const {label,unit} = metrics[key];
    const value = (specs[key] + ' ' + unit).trim();
    if (key === main) {
      const hero = document.createElement('div');
      hero.className = 'metric';
      const strong = document.createElement('strong');
      strong.textContent = value;
      hero.append(label,strong);
      wrap.append(hero);
    } else facts.push(label + ' ' + value);
  }
  if (estimate && 'grade' in estimate) {
    wrap.append(scoreBlock(estimate.grade, String(estimate.score), estimate.name, estimate.value + ' · Unverified'));
    if (full) wrap.append(indicatorDetails(estimate.basis,estimate.source));
    return {wrap,facts};
  }
  if (!result) {
    const note = document.createElement('p');
    note.className = 'unrated';
    note.textContent = estimate?.missing ? 'No estimate · ' + estimate.missing
      : category === 'headphones' ? 'EcoPick doesn’t rate headphones yet.'
      : category === 'air-cleaner' ? 'Rating requires a reviewed match with PM2.5 CADR and IEF.'
      : category === 'led-bulb'
      ? 'No estimate · Need lumens and actual watts.'
      : 'Not rated · No scoring rule for this category yet.';
    wrap.append(note);
    return {wrap,facts};
  }
  wrap.append(scoreBlock(result.grade, String(result.score),profile.name,
    Number(result.efficacy.toFixed(1)) + ' lm/W · Unverified'));
  if (full) {
    const details = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = 'How this estimate works';
    const info = document.createElement('p');
    const {lumens,watts} = product.specs;
    const bands = Object.entries(profile.thresholds).map(([grade,min]) => grade + ' ≥ ' + min).join(' · ');
    info.textContent = 'Rule ' + profile.version + ' · ' + lumens + ' lm ÷ ' + watts + ' W. The score is the rounded percentage of '
      + profile.reference + ' lm/W, capped at 100. Grades use unrounded lm/W. ' + bands
      + ' · E below ' + profile.thresholds.D + '. Based on listing values only. No certification or overall environmental rating.';
    const link = document.createElement('a');
    link.href = profile.source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Reference thresholds · Annex II ↗';
    details.append(title,info,link);
    wrap.append(details);
  }
  return {wrap,facts};
}

export function ratingError(busy?: boolean, disabled?: boolean) {
  if (disabled) return 'Paper ratings are currently off in this extension.';
  return busy ? 'Too many lookups. Try again shortly.' : 'Rating service unavailable.';
}

export const scoreCss = `
.score { --tone:#12623e; display:flex; align-items:center; gap:14px; border-radius:14px;
  color:#143d2d; padding:14px; background:#eef6ed; }
.score[data-grade="B"] { --tone:#467332 }
.score[data-grade="C"] { --tone:#886014; background:#fcf6e5; color:#604613 }
.score[data-grade="D"] { --tone:#9c4d17; background:#fff2e6; color:#743a11 }
.score[data-grade="E"] { --tone:#993d37; background:#fbefec; color:#702e29 }
.score .letter { display:grid; place-items:center; flex:0 0 54px; height:58px; background:var(--tone);
  color:white; border-radius:16px 16px 16px 4px; font:700 35px/1 system-ui; }
.score div { display:grid; gap:3px; font:600 13px/1.3 system-ui; }
.score div strong { font:700 24px/1.18 system-ui; letter-spacing:-.6px; }
.score strong span,.score small { font:500 12px/1.35 system-ui; color:inherit; letter-spacing:0; }
.metric { display:grid; gap:1px; background:#eef6ed; color:#16482e; padding:13px 16px; border-radius:14px;
  font:500 13px/1.4 system-ui; margin-bottom:9px; }
.metric strong { font:650 26px/1.25 system-ui; letter-spacing:-.7px; }
.metric.fabric strong {font-size:16px;letter-spacing:-.25px}
.unrated { color:#526359; font-size:13px; }
`;
