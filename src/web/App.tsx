import './style.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseAmazonLookup } from '../shared/amazon';
import type { AnalysisResponse, ApiErrorResponse, ExamplesResponse } from '../shared/contracts';
import { AnalysisResult } from './AnalysisResult';
import { Method } from './Method';

type TelemetryEvent = 'pilot-session' | 'rated-pilot-session' | 'recommendations-shown' | 'recommendation-click';
const consentKey = 'ecopick-usage-consent';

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
  const [pasteHint, setPasteHint] = useState('');
  const [readingClipboard, setReadingClipboard] = useState(false);
  const pasteRequest = useRef(0);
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
      pasteRequest.current++;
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

  function resetLookup() {
    pasteRequest.current++;
    setReadingClipboard(false);
    setPasteHint('');
    activeRequest.current?.abort();
    activeRequest.current = null;
    setSubmitting(false);
    setResult(null);
    setCanRetry(false);
    setError('');
    countedClick.current = false;
  }

  function editQuery(value: string) {
    resetLookup();
    setQuery(value);
  }

  function startOver() {
    editQuery('');
    input.current?.focus({ preventScroll: true });
    input.current?.scrollIntoView({ block: 'center' });
  }

  async function pasteAndCheck() {
    const request = ++pasteRequest.current;
    setReadingClipboard(true);
    setPasteHint('');
    setError('');
    let value = '';
    try {
      value = (await navigator.clipboard.readText()).trim();
    } catch {
      // The user can still paste manually when clipboard access is unavailable.
    }
    if (request !== pasteRequest.current) return;
    setReadingClipboard(false);
    const parsed = parseAmazonLookup(value);
    if (!parsed.ok) {
      setPasteHint(value ? 'Copy an Amazon.com product link or ASIN. Open short links first.'
        : 'Paste the product link or ASIN in the field, then press Enter.');
      input.current?.focus();
      return;
    }
    setQuery(parsed.canonicalUrl);
    void analyze(parsed.canonicalUrl);
  }

  async function analyze(value: string) {
    resetLookup();
    const parsed = parseAmazonLookup(value);
    if (!parsed.ok) {
      setError(parsed.reason === 'not-product'
        ? 'This link does not point to a product. Copy the link from its Amazon.com product page.'
        : 'Enter an Amazon.com product link or a 10-character ASIN. Open short links first.');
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
    if (!submitting && !readingClipboard) void analyze(query);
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
          <nav aria-label="Main navigation"><a href="/extension">Extension</a><a href="#method">How we rate</a></nav>
        </div>
      </header>
      {import.meta.env.MODE === 'staging' && (
        <div className="stage-notice"><p className="page-width">Staging preview · example products, evidence and prices are synthetic.</p></div>
      )}
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="page-width hero-inner">
            <div className="hero-copy">
              <h1 id="hero-title">Compare <em>products.</em></h1>
              <p className="hero-description">Check environmental ratings, see the evidence, and find alternatives.</p>
            </div>
            <form id="check" className="lookup" onSubmit={submit} noValidate>
              <label className="sr-only" htmlFor="product-url">Amazon product link or ASIN</label>
              <div className="form-row">
                <input id="product-url" ref={input} value={query} onChange={(event) => editQuery(event.target.value)}
                  placeholder="Amazon.com link or ASIN" inputMode="url" enterKeyHint="go" autoComplete="off"
                  spellCheck={false} maxLength={2048}
                  aria-describedby={error || pasteHint ? 'lookup-hint lookup-error' : 'lookup-hint'}
                  aria-invalid={Boolean(error && !canRetry)} />
                {query && <button type="button" className="clear" onClick={startOver} aria-label="Clear product">Clear</button>}
                {!query && typeof navigator.clipboard?.readText === 'function'
                  ? <button key="paste" className="action" type="button" disabled={readingClipboard} onClick={pasteAndCheck}>
                    {readingClipboard ? 'Pasting…' : 'Paste & check'}
                  </button>
                  : <button key="check" className="action" type="submit" disabled={submitting}>
                    {submitting ? 'Checking…' : 'Check product'}
                  </button>}
              </div>
              <p className="lookup-hint" id="lookup-hint">{import.meta.env.MODE === 'review' && location.origin === 'http://127.0.0.1:8791'
                ? 'Local preview · Copy paper ratings and air cleaner candidates'
                : 'Currently rating white U.S. Letter multipurpose copy paper.'}</p>
              {(error || pasteHint) && <p className={error ? 'form-error' : 'paste-hint'} id="lookup-error" role="alert">{error || pasteHint}{canRetry && (
                <> <button type="button" className="text-button" onClick={() => void analyze(query)}>Retry</button></>
              )}</p>}
              <p className="sr-only" role="status">{submitting ? 'Checking the EcoPick catalog.' : ''}</p>
            </form>
            {catalog.examples.length > 0 && (
              <div className="examples">
                <span id="examples-label">Try an example</span>
                <ul aria-labelledby="examples-label">
                  {catalog.examples.map(({ asin, title }) => <li key={asin}>
                    <button className="example" type="button" disabled={submitting} onClick={() => chooseExample(asin)}>
                      {title}<span>amazon.com/dp/{asin}</span>
                    </button>
                  </li>)}
                </ul>
              </div>
            )}
          </div>
        </section>
        {result && <AnalysisResult data={result} headingRef={resultsHeading} onStartOver={startOver} onRecommendationClick={onRecommendationClick} />}
        <Method methodology={catalog.methodology} />
      </main>
      <footer className="site-footer">
        <div className="page-width footer-inner">
          <span className="footer-brand"><span className="brand-mark" aria-hidden="true" />EcoPick</span>
          <details id="privacy" ref={privacy}>
            <summary>Privacy &amp; usage statistics</summary>
            <p>Website checks send the Amazon product ID. The extension checks the selected product on Amazon.com and may also send paper size, weight, brightness and sheet count.</p>
            <p>EcoPick does not receive the full product link, Amazon account details or order history.</p>
            <p>Local saves and the listing text used to detect claims stay in this browser. Thumbnails load from Amazon without a referrer. EcoPick does not receive the listing title or image URL. The side panel checks reviewed products by ID. With permission, EcoPick receives the product ID, category, brand, model, barcode and specs for review. Approved identifiers and public evidence links can be shared. Automatic submissions start off.</p>
            <p>AI analysis starts automatically for eligible unmatched products while the side panel is open. Turn it off in Settings. EcoPick receives the product ID, category, brand, model, barcode and specs, plus a daily random identifier to count requests per installation. Pinaic receives only category, brand, model and normalized specs. EcoPick caches the suggestions for seven days and can show them to reviewers for matching submissions. They do not affect ratings.</p>
            <p>The website and extension store their usage-statistics preferences locally and separately. Each starts off.</p>
            <label className="consent"><input type="checkbox" checked={optedIn} onChange={(event) => {
              consent.current = event.target.checked;
              setOptedIn(event.target.checked);
              updateConsent(event.target.checked);
            }} /> Share anonymous usage counts</label>
            <p>Opting in counts lookups for supported products, recommendation displays and clicks, without product or user identifiers.</p>
          </details>
          <a href="#check">Check a product ↑</a>
        </div>
      </footer>
    </>
  );
}
