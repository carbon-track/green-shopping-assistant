import { deviceProfile } from '../../src/shared/device-profile';
import { launchChart, profileView, points } from './profile-view';
import { scoreBlock, scoreDetails } from './score-block';
import { electronicSummary, electronicsCss } from './electronic-view';
import { appleReport, type Preview } from './product-preview';
import type { Grade, Rating } from '../../src/shared/contracts';
import { fields, metrics, type Product } from '../../src/shared/products';
import { airEfficiency, estimateLedEfficacy, INDICATORS_V1, LED_EFFICACY_PREVIEW as profile, listingIndicator } from '../../src/worker/domain';
import { datasets, type Receipt } from '../../src/shared/submissions';

export function ledEstimate(p: Product) {
  return p.category === 'led-bulb' ? estimateLedEfficacy(p.specs.lumens, p.specs.watts) : null;
}

export function paperScore(rating: Rating, score: string) {
  const range = rating.upperGrade === rating.grade ? '' : 'Lower bound · Possible grades ' + rating.grade + '–' + rating.upperGrade + ' · ';
  return scoreBlock(rating.grade,score,rating.profileName,
    range + 'Rule ' + rating.profileVersion + (rating.provisional ? ' · Provisional' : ''),rating.provisional || rating.upperGrade !== rating.grade);
}

function indicatorDetails(grade:Grade,basis:string,source:string) {
  return scoreDetails({
    grade,bands:INDICATORS_V1.bands,source,version:INDICATORS_V1.version,
    basis:basis+' This grade covers a single indicator. It does not certify the product or rate its overall environmental impact.',
  });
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
    indicatorDetails(result.grade,'PM2.5 CADR ' + pm25 + ' cfm. The reference IEF for this size is ' + result.minimum
      + ' cfm/W. Score = 50 × IEF ÷ reference, capped at 100.', INDICATORS_V1.air.source));
  return wrap;
}

// Keep the most useful measured value prominent when no category rule exists.
export function listingSummary(product: Product, full = false,preview?:Preview) {
  const {category,specs} = product;
  const result = ledEstimate(product);
  const estimate = listingIndicator(product);
  const wrap = document.createElement('div');
  const facts: string[] = [];
  if (preview?.report === 'airpods-pro-3') wrap.append(appleReport(full));
  const available = fields[category].filter(key => specs[key] !== undefined);
  if (preview?.electronic) {
    const view = preview.electronic;
    if (full || !preview.report) facts.push(...view.facts);
    for (const key of available) {
      if (key==='standby' && view.indicators.some(i=>i.kind==='standby')) continue;
      const {label,unit} = metrics[key];
      facts.push(label+' '+specs[key]+' '+unit);
    }
    const profile = deviceProfile(category,view);
    const overall = profile?.overall;
    if (overall) {
      const {grade:low,upperGrade:high} = overall;
      const note = low===high ? 'Grade '+low : 'Lower bound · Grades '+low+'–'+high;
      wrap.append(scoreBlock(low,points(overall),'Five-factor estimate',note,low!==high));
    }
    const hasResult = !view.conflict && !!(view.indicators.length || view.reference || preview.report);
    if (full && !hasResult && !view.conflict && preview.launchReference) {
      const chart=launchChart(preview.launchReference);
      if (chart) {
        wrap.append(chart);
        return {wrap,facts,hasResult};
      }
    }
    const showProfile = full && hasResult && profile;
    if (showProfile && profile.count>=2) wrap.append(profileView(profile));
    if (overall && full) {
      const more = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = 'Device data & sources';
      more.append(title,electronicSummary(product,view,true));
      wrap.append(more);
    } else if (!overall) wrap.append(electronicSummary(product,view,full));
    if (showProfile && profile.count<2) wrap.append(profileView(profile));
    return {wrap,facts,hasResult,coverage:hasResult ? profile?.coverage : undefined};
  }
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
    if (full) wrap.append(indicatorDetails(estimate.grade,estimate.basis,estimate.source));
    return {wrap,facts,hasResult:true};
  }
  if (!result) {
    const note = document.createElement('p');
    note.className = 'unrated';
    note.textContent = estimate?.missing ? 'No estimate · ' + estimate.missing
      : category === 'air-cleaner' ? 'Rating requires a reviewed match with PM2.5 CADR and IEF.'
      : category === 'led-bulb'
      ? 'No estimate · Need lumens and actual watts.'
      : 'Not rated · No scoring rule for this category yet.';
    wrap.append(note);
    return {wrap,facts,hasResult:false};
  }
  wrap.append(scoreBlock(result.grade, String(result.score),profile.name,
    Number(result.efficacy.toFixed(1)) + ' lm/W · Unverified'));
  if (full) {
    const {lumens,watts} = product.specs;
    wrap.append(scoreDetails({
      grade:result.grade,bands:profile.thresholds,source:profile.source,version:profile.version,efficacy:true,
      basis:lumens+' lm ÷ '+watts+' W. The score is the rounded percentage of '+profile.reference
        +' lm/W, capped at 100. Based on listing values only. No certification or overall environmental rating.',
    }));
  }
  return {wrap,facts,hasResult:true};
}

export function ratingError(busy?: boolean, disabled?: boolean) {
  if (disabled) return 'Paper ratings are currently off in this extension.';
  return busy ? 'Too many lookups. Try again shortly.' : 'Rating service unavailable.';
}

export const scoreCss = electronicsCss + `
.device-profile + .electronics {margin-top:9px}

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
