import { useEffect, useState } from 'react';
import { parseAmazonLookup } from '../../src/shared/amazon';
import type { AirModel } from '../air-model';
import { matchAir, parseDetails, statusText, type Identity, type Listing } from '../matching';

async function request<T>(entry?: Listing): Promise<T> {
  const response = await fetch('/api/air-listings', {
    method: entry ? 'POST' : 'GET',
    headers: { 'X-EcoPick-Review': '1', 'Content-Type': 'application/json' },
    body: entry ? JSON.stringify(entry) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not load observations.');
  return result;
}

function Observation({ asin, saved, models, inspect, onSave }: {
  asin:string; saved?: Listing; models: AirModel[]; inspect:(id:string) => void; onSave:(entry: Listing) => void;
}) {
  const [values, setValues] = useState<Identity>({ brand:saved?.brand ?? '', model:saved?.model ?? '', barcode:saved?.barcode ?? '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { status, candidates } = matchAir(values, models);
  function edit(next: Identity) {
    setError('');
    setValues(next);
    setDirty(true);
  }
  async function save() {
    setBusy(true);
    try {
      onSave(await request<Listing>({ ...values, asin, version: saved?.version ?? 0, checked_at: '' }));
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={busy}>
    <div className="line observation">
      <a href={'https://www.amazon.com/dp/' + asin} target="_blank" rel="noreferrer">{asin} ↗</a>
      {dirty ? 'Unsaved' : saved ? <>
        {saved.source ? (saved.source.endsWith('/dp/' + asin) ? 'Amazon snapshot' :
          <a href={saved.source} target="_blank" rel="noreferrer">Research source ↗</a>) : 'Local observation · v' + saved.version}
        <time>{saved.checked_at.slice(0,10)}</time>
      </> : 'No observation saved'}
    </div>
    <label>Paste item details
      <textarea rows={2} value="" placeholder="Copy ASIN, Brand, Model Number and UPC rows for a single unit"
        onChange={e => {
          try { edit(parseDetails(e.target.value, asin)); }
          catch (err) { setError((err as Error).message); }
        }} />
    </label>
    <div className="identityInputs">{(['brand','model','barcode'] as const).map((field,i) =>
      <label key={field}>{['Brand','Model number','UPC / GTIN'][i]}
        <input value={values[field]} maxLength={120} onChange={e => edit({...values,[field]:e.target.value})} /></label>)}</div>
    {error ? <p role="alert">{error}</p> : <>
      <p role="status">{values.model || values.barcode ? statusText[status] : 'Enter a model or barcode to find candidates.'}</p>
      {candidates.map(m => <button className="matchResult" key={m.pd_id} onClick={() => inspect(m.pd_id)}>
        <strong>{m.brand_name} · {m.model_number}</strong> · ID {m.pd_id} · {m.annual_energy_use_kwh_yr} kWh/yr ↘
      </button>)}
    </>}
    <button className="primary" disabled={!dirty || !!error || status === 'invalid' || (!values.model.trim() && !values.barcode)}
      onClick={save}>{busy ? 'Saving…' : 'Save as pending'}</button>
  </fieldset>;
}

export default function Matcher({ models, inspect, initial }: {
  models: AirModel[]; inspect:(id:string) => void; initial:string;
}) {
  const [entries, setEntries] = useState<Listing[]>([]);
  const [input, setInput] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const parsed = parseAmazonLookup(input);
  const entry = parsed.ok ? entries.find(row => row.asin === parsed.asin) : undefined;
  useEffect(() => {
    request<Listing[]>().then(rows => { setEntries(rows); setLoaded(true); }).catch(e => setError(e.message));
  }, []);
  return <details className="card matcher" open={!!initial}>
    <summary>Match an Amazon product</summary>
    <input type="search" aria-label="Amazon link or ASIN" placeholder="Amazon.com link or ASIN"
      value={input} onChange={e => setInput(e.target.value)} />
    {error && <p role="alert">{error}</p>}
    {loaded && (!parsed.ok ? <>
      {input.trim() && <p>Enter an Amazon.com product URL or a 10-character ASIN.</p>}
      <div className="line examples">{entries.map(row => <button key={row.asin} onClick={() => setInput(row.asin)}>
        {row.brand} {row.model} · {row.asin}
      </button>)}</div>
    </> : <Observation key={parsed.asin + '-' + entry?.version} asin={parsed.asin} saved={entry} models={models}
      inspect={inspect} onSave={s => setEntries([s,...entries.filter(e => e.asin !== s.asin)])} />)}
  </details>;
}
