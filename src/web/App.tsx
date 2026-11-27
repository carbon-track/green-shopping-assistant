import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseAmazonProductUrl } from '../shared/amazon';
import type { AnalysisResponse, ApiErrorResponse, ExamplesResponse } from '../shared/contracts';
import { AnalysisResult } from './AnalysisResult';

type TelemetryEvent = 'pilot-session' | 'rated-pilot-session' | 'recommendations-shown' | 'recommendation-click';
const consentKey = 'ecopick-usage-consent';
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });

function readConsent(): boolean {
  try {
    return localStorage.getItem(consentKey) === 'yes';
  } catch {
    return false;
  }
}

function updateConsent(checked: boolean) {
  try {
    if (checked) localStorage.setItem(consentKey, 'yes');
    else localStorage.removeItem(consentKey);
  } catch {
    // The preference can still apply for the current page.
  }
}

function recordUsage(event: TelemetryEvent) {
  void fetch('/api/v1/telemetry', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ surface: 'web', event }),
    keepalive: true,
  }).catch(() => {});
}

export default function App() {
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState<ExamplesResponse>({ examples: [], methodology: null });
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [optedIn, setOptedIn] = useState(readConsent);
  const consent = useRef(optedIn);
  const activeRequest = useRef<AbortController | null>(null);
  const countedClick = useRef(false);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const privacy = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/v1/examples', { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<ExamplesResponse> : null)
      .then((data) => { if (data && !controller.signal.aborted) setCatalog(data); })
      .catch(() => {});
    return () => {
      controller.abort();
      activeRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (result && resultsHeading.current) {
      resultsHeading.current.scrollIntoView({ block: 'start' });
      resultsHeading.current.focus({ preventScroll: true });
    }
  }, [result]);

  useEffect(() => {
    function revealPrivacy() {
      if (window.location.hash === '#privacy' && privacy.current) privacy.current.open = true;
    }
    revealPrivacy();
    window.addEventListener('hashchange', revealPrivacy);
    return () => window.removeEventListener('hashchange', revealPrivacy);
  }, []);

  async function analyze(value: string) {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setSubmitting(false);
    setResult(null);
    setCanRetry(false);
    setError('');
    countedClick.current = false;

    const parsed = parseAmazonProductUrl(value);
    if (!parsed.ok) {
      setError(parsed.reason === 'not-product'
        ? 'This link does not point to a product. Copy the link from its Amazon.com product page.'
        : 'Paste a full HTTPS product link from Amazon.com. Open short links first.');
      input.current?.focus();
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    setSubmitting(true);
    try {
      const response = await fetch('/api/v1/analyses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ marketplace: parsed.marketplace, asin: parsed.asin, surface: 'web' }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null) as ApiErrorResponse | null;
        if (activeRequest.current !== controller) return;
        setCanRetry(true);
        if (response.status === 429) setError('Too many checks. Try again in a minute.');
        else if (failure?.error.code === 'catalog-unavailable') {
          setError('The reviewed catalog is temporarily unavailable. Try again shortly.');
        } else setError('EcoPick is temporarily unavailable. Try again shortly.');
        return;
      }
      const data = await response.json() as AnalysisResponse;
      if (activeRequest.current !== controller) return;
      setResult(data);
      if (consent.current) {
        if (data.state === 'rated' || data.state === 'insufficient-evidence' || data.state === 'unindexed') {
          recordUsage('pilot-session');
        }
        if (data.state === 'rated') recordUsage('rated-pilot-session');
        if (data.recommendations.length > 0) recordUsage('recommendations-shown');
      }
    } catch {
      if (activeRequest.current !== controller) return;
      setCanRetry(true);
      setError(controller.signal.aborted ? 'The check timed out. Try again.'
        : 'EcoPick is temporarily unavailable. Try again shortly.');
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setSubmitting(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void analyze(query);
  }

  function chooseExample(asin: string) {
    const url = `https://www.amazon.com/dp/${asin}`;
    setQuery(url);
    void analyze(url);
  }

  function onRecommendationClick() {
    if (!consent.current || countedClick.current) return;
    countedClick.current = true;
    recordUsage('recommendation-click');
  }

  return (
    <>
      <a href="#check" className="skip-link">Skip to product checker</a>
      <header className="site-header">
        <div className="page-width header-inner">
          <a href="/" className="brand" aria-label="EcoPick home">
            <span className="brand-mark" aria-hidden="true" />EcoPick
          </a>
          <nav aria-label="Main navigation"><a href="#method">How we rate</a></nav>
        </div>
      </header>
      {import.meta.env.MODE === 'staging' && (
        <div className="stage-notice"><p className="page-width">Staging preview · example products, evidence and prices are synthetic.</p></div>
      )}
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="page-width hero-inner">
            <div className="hero-copy">
              <p className="eyebrow"><span aria-hidden="true" /> Amazon.com · U.S. copy paper</p>
              <h1 id="hero-title">A closer look<br className="desktop-break" /> at copy paper.</h1>
              <p className="hero-description">Check the recycled fiber and packaging behind an Amazon listing. Compare similar paper and see what it costs.</p>
              <form id="check" className="lookup" onSubmit={submit} noValidate>
                <label htmlFor="product-url">Amazon product link</label>
                <div className="form-row">
                  <input id="product-url" ref={input} value={query} onChange={(event) => setQuery(event.target.value)}
                    placeholder="amazon.com/dp/…" inputMode="url" autoComplete="off"
                    spellCheck={false} maxLength={2048}
                    aria-describedby={error && !canRetry ? 'lookup-hint lookup-error' : 'lookup-hint'}
                    aria-invalid={Boolean(error && !canRetry)} />
                  <button className="action" type="submit" disabled={submitting}>
                    {submitting ? 'Checking…' : 'Check product'} <span aria-hidden="true">↗</span>
                  </button>
                </div>
                <p className="lookup-hint" id="lookup-hint">Supports white U.S. Letter multipurpose copy paper.</p>
              </form>
              {error && <p className="form-error" id="lookup-error" role="alert">{error}{canRetry && (
                <> <button className="text-button" onClick={() => void analyze(query)}>Retry</button></>
              )}</p>}
              {catalog.examples.length > 0 && (
                <div className="examples">
                  <span>Try an example</span>
                  {catalog.examples.map(({ asin, title }) => <button className="text-button" type="button" key={asin}
                    onClick={() => chooseExample(asin)}>{title} <span aria-hidden="true">↗</span></button>)}
                </div>
              )}
              <p className="sr-only" role="status">{submitting ? 'Checking the EcoPick catalog.' : ''}</p>
            </div>
            <figure className="hero-photo">
              <img src="/paper-study.jpg" alt="A loose sheet curling over two stacks of white copy paper" width="1300" height="867" fetchPriority="high" />
              <figcaption><span aria-hidden="true" /> Materials &amp; packaging</figcaption>
            </figure>
          </div>
        </section>
        {result && <AnalysisResult data={result} headingRef={resultsHeading} onRecommendationClick={onRecommendationClick} />}
        <section className="method" id="method" aria-labelledby="method-title">
          <div className="page-width method-inner">
            <div>
              <h2 id="method-title">How we rate copy paper</h2>
              <p>The grade covers two attributes we can verify at the product level. Open a result to see its sources, evidence gaps and any possible score range.</p>
            </div>
            <ul className="weights">
              <li>
                {catalog.methodology && <span className="weight">{percent.format(catalog.methodology.fiberWeight)}</span>}
                <div><strong>Post-consumer recycled fiber</strong><p>What share of the paper came from material people already used?</p></div>
              </li>
              <li>
                {catalog.methodology && <span className="weight">{percent.format(catalog.methodology.packagingWeight)}</span>}
                <div><strong>Sales packaging</strong><p>Are both the ream wrap and outer packaging plastic-free?</p></div>
              </li>
            </ul>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="page-width footer-inner">
          <span className="footer-brand"><span className="brand-mark" aria-hidden="true" />EcoPick</span>
          <details id="privacy" ref={privacy}>
            <summary>Privacy &amp; usage statistics</summary>
            <p>Website checks send the Amazon product ID. The extension checks the selected product on Amazon.com and may also send paper size, weight, brightness and sheet count.</p>
            <p>EcoPick does not receive the full product link, Amazon account details or order history.</p>
            <p>The website and extension store their usage-statistics preferences locally and separately. Each starts off.</p>
            <label className="consent"><input type="checkbox" checked={optedIn} onChange={(event) => {
              consent.current = event.target.checked;
              setOptedIn(event.target.checked);
              updateConsent(event.target.checked);
            }} /> Share anonymous usage counts</label>
            <p>Opting in counts lookups for supported copy paper, recommendation displays and clicks, without product or user identifiers.</p>
          </details>
          <a href="#check">Check a product ↑</a>
        </div>
      </footer>
    </>
  );
}
