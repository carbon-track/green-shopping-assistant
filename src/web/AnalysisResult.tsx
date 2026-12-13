import { compareFiber } from '../shared/comparison';
import { useEffect, useState, type Ref } from 'react';
import type { AirPreview } from '../../review/air-model';
import type {
  AnalysisResponse, EvidenceSummary, Interval, MetricResult, PaperSpecs, Price, Rating, Recommendation,
} from '../shared/contracts';

const outcomes = {
  rated: { title: 'Product analysis', text: '' },
  'insufficient-evidence': { title: 'Evidence is incomplete', text: 'A grade needs verified evidence for this product’s recycled fiber and any conflicting claims need review.' },
  unindexed: { title: 'Environmental data not yet listed', text: 'We found the product specifications but need more evidence to give it a rating.' },
  unrecognized: { title: 'Product not in the catalog', text: 'We couldn’t match this Amazon product ID. Check the link or try another product.' },
  'unsupported-category': { title: 'Outside the supported range', text: 'EcoPick currently rates white U.S. Letter multipurpose copy paper.' },
};

const evidenceLabels = {
  verified: 'Verified',
  partial: 'Partially verified',
  insufficient: 'Insufficient evidence',
  'under-review': 'Under review',
};

const metricLabels = {
  'post-consumer-fiber': 'Post-consumer recycled fiber',
  'plastic-free-packaging': 'Plastic-free sales packaging',
};

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

function range(interval: Interval, suffix = '') {
  const lower = number.format(interval.min);
  return interval.min === interval.max ? `${lower}${suffix}` : `${lower}–${number.format(interval.max)}${suffix}`;
}

function describeSpecs(specs: PaperSpecs) {
  const size = specs.size.toLowerCase() === 'letter' ? 'U.S. Letter' : specs.size;
  return `${size} · ${specs.weightLb} lb · ${specs.brightness} brightness · ${number.format(specs.sheetCount)} sheets`;
}

function Offer({ price }: { price: Price }) {
  return <div className="offer">
    <strong>{currency.format(price.per500Cents / 100)} <small>/ 500 sheets</small></strong>
    <span>{currency.format(price.totalCents / 100)} total · Checked <time dateTime={price.checkedAt}>{dateTime.format(new Date(price.checkedAt))} UTC</time></span>
  </div>;
}

function Grade({ rating }: { rating: Rating }) {
  const uncertain = rating.grade !== rating.upperGrade;
  return <div className="grade">
    <span className="grade-letter" data-grade={rating.grade} aria-label={`${uncertain ? 'Lower-bound grade' : 'Grade'} ${rating.grade}`}>{rating.grade}</span>
    <div>
      <strong>{range(rating.score)} <small>/ 100</small></strong>
      <div className="score-track" aria-hidden="true">
        <span style={{ width: `${rating.score.min}%` }} />
        <span style={{ width: `${rating.score.max - rating.score.min}%` }} />
      </div>
      <span>{uncertain ? `Lower-bound grade · possible grades ${rating.grade}–${rating.upperGrade}` : 'Materials & packaging'}</span>
    </div>
  </div>;
}

function describeMetric(metric: MetricResult): string {
  if (!metric.value) {
    return { missing: 'Not yet verified', expired: 'Evidence expired', withdrawn: 'Evidence withdrawn',
      conflicted: 'Evidence under review', verified: 'Verified' }[metric.status];
  }
  if (metric.metric === 'post-consumer-fiber') return range(metric.value, '%');
  return metric.value.min === 100 ? 'Plastic-free' : 'Contains plastic';
}

function Evidence({ evidence }: { evidence: EvidenceSummary }) {
  return <div className="evidence">
    <p><strong>{evidenceLabels[evidence.status]}</strong> · {percent.format(evidence.coverage)} weighted evidence coverage</p>
    <dl>
      {evidence.metrics.map((metric) => <div key={metric.metric}>
        <dt>{metricLabels[metric.metric]}</dt>
        <dd>
          <strong>{describeMetric(metric)}</strong>
          {metric.checkedAt && <span> · Reviewed <time dateTime={metric.checkedAt}>{date.format(new Date(metric.checkedAt))}</time></span>}
          {metric.sources.length > 0 && <ul className="sources">
            {metric.sources.map((source) => <li key={`${source.url}-${source.title}`}>
              <a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>
              {source.excerpt && <p>{source.excerpt}</p>}
            </li>)}
          </ul>}
        </dd>
      </div>)}
    </dl>
  </div>;
}

function comparisonText(item: Recommendation) {
  if (item.comparison === 'higher') return 'Higher rating across the verified score ranges.';
  if (item.comparison === 'overlap') return 'Higher lower-bound rating. The possible scores overlap.';
  return 'Verified high-grade reference for the same paper specification.';
}

function differences(item: Recommendation, current: AnalysisResponse): string[] {
  const changes: string[] = [];
  const fiber = compareFiber(current.evidence, item.evidence);
  if (fiber) changes.push(fiber);
  const currentWrap = current.evidence?.metrics.find((metric) => metric.metric === 'plastic-free-packaging');
  const alternativeWrap = item.evidence.metrics.find((metric) => metric.metric === 'plastic-free-packaging');
  if (currentWrap && alternativeWrap && describeMetric(currentWrap) !== describeMetric(alternativeWrap)) {
    changes.push(`Packaging: ${describeMetric(alternativeWrap).toLowerCase()} vs. ${describeMetric(currentWrap).toLowerCase()}`);
  }
  if (current.specs && item.product.specs && item.product.specs.brightness !== current.specs.brightness) {
    changes.push(`${item.product.specs.brightness} vs. ${current.specs.brightness} brightness`);
  }
  return changes;
}

function LocalAir({ asin }: { asin: string }) {
  const [record, setRecord] = useState<AirPreview | null>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    let active = true;
    fetch('http://127.0.0.1:8792/api/air-preview/' + asin, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
    }).then(async response => {
      const value: AirPreview | null = response.ok ? await response.json() : null;
      if (active) setRecord(value?.asin === asin ? value : null);
    }).catch(() => { if (active) setRecord(null); }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [asin]);
  const review = <a href={'http://127.0.0.1:8792/#air/' + asin} target="_blank" rel="noreferrer">Review air cleaner match ↗</a>;
  if (record === undefined) return <p role="status">Checking local air cleaner records…</p>;
  if (!record) return <p className="analysis-description">{outcomes.unrecognized.text} {review}</p>;
  return <article className="selected-product" aria-label="Air cleaner candidate">
    <div><h3>{record.brand} {record.model}</h3>
      <p>Local preview · Pending identity review · No grade</p>
      <p>{record.area} ft² · IEF {record.ief} cfm/W · {record.annual} kWh/year at 16 active hours per day</p>
      <p><a href={'https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=' + record.id}
        target="_blank" rel="noreferrer">ENERGY STAR {record.id} ↗</a> · Updated {record.updated}</p>
      <p>{review} · Observed {record.observed}</p>
    </div>
  </article>;
}

export function AnalysisResult({ data, headingRef, onStartOver, onRecommendationClick }: {
  data: AnalysisResponse;
  headingRef: Ref<HTMLHeadingElement>;
  onStartOver: () => void;
  onRecommendationClick: () => void;
}) {
  const outcome = outcomes[data.state];
  const preview = import.meta.env.MODE === 'review' && location.origin === 'http://127.0.0.1:8791'
    && data.state === 'unrecognized';
  const hasComparisons = data.recommendations.length > 0;
  const canCompare = Boolean(data.specs) && data.state !== 'unsupported-category' && data.state !== 'unrecognized';
  return <section className="analysis" aria-labelledby="analysis-title">
    <div className="page-width analysis-inner">
      <div className="analysis-heading">
        <h2 id="analysis-title" tabIndex={-1} ref={headingRef}>{preview ? 'Local product check' : outcome.title}</h2>
        <span className="id-label">ASIN {data.asin}</span>
        <button type="button" className="text-button" onClick={onStartOver}>Check another product</button>
      </div>
      {preview ? <LocalAir key={data.asin} asin={data.asin} /> :
        outcome.text && <p className="analysis-description">{outcome.text}</p>}
      {(data.product || data.specs || data.evidence) && (
        <article className="selected-product" aria-label="Selected product">
          <div>
            {data.product && <h3>{data.product.title}</h3>}
            {data.specs && <p>{describeSpecs(data.specs)}</p>}
            {data.evidence && <dl className="metric-summary">
              {data.evidence.metrics.map((metric) => <div key={metric.metric}>
                <dt>{metric.metric === 'post-consumer-fiber' ? 'Post-consumer recycled fiber' : 'Packaging'}</dt>
                <dd>{describeMetric(metric)}</dd>
              </div>)}
            </dl>}
            {data.product?.price && <Offer price={data.product.price} />}
          </div>
          {data.rating && <div>
            <Grade rating={data.rating} />
            <p className="muted">{data.rating.profileName} · {data.rating.profileVersion}{data.rating.provisional ? ' · Provisional' : ''}</p>
          </div>}
          {data.evidence && <details className="result-evidence">
            <summary>View rating evidence</summary>
            <Evidence evidence={data.evidence} />
          </details>}
        </article>
      )}
      {(hasComparisons || canCompare) && (
        <div className="recommendations">
          <h3>{data.rating ? 'Similar alternatives' : 'Verified high-grade references'}</h3>
          {hasComparisons ? <ol>
            {data.recommendations.map((candidate) => {
              const details = differences(candidate, data);
              const premium = candidate.premiumPer500Cents;
              return <li key={candidate.product.id} className="candidate">
                <div>
                  <h4>{candidate.product.title}</h4>
                  {candidate.product.specs && <p>{describeSpecs(candidate.product.specs)}</p>}
                  <p>{comparisonText(candidate)}</p>
                  {details.length > 0 && <ul className="differences">{details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
                  {candidate.product.productUrl && <a href={candidate.product.productUrl}
                    target="_blank" rel="noreferrer" onClick={onRecommendationClick}>View on Amazon <span aria-hidden="true">↗</span></a>}
                </div>
                <div>
                  <Grade rating={candidate.rating} />
                  {candidate.product.price && <Offer price={candidate.product.price} />}
                  {premium !== null && <p className={candidate.highPremium ? 'premium' : 'muted'}>
                    {premium === 0 ? 'Same price per 500 sheets'
                      : `${currency.format(Math.abs(premium) / 100)} ${premium > 0 ? 'more' : 'less'} per 500 sheets`}
                    {candidate.highPremium && ' · High premium'}
                  </p>}
                </div>
                <details className="result-evidence">
                  <summary>View alternative evidence</summary>
                  <Evidence evidence={candidate.evidence} />
                </details>
              </li>;
            })}
          </ol> : <p>No alternatives meet the comparison requirements right now.</p>}
        </div>
      )}
    </div>
  </section>;
}
