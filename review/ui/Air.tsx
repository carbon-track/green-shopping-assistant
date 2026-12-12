import { useEffect, useState } from 'react';
import { dataset, recordsUrl, type AirModel, type AirSnapshot } from '../air-model';
import { gtin } from '../model';
import Matcher from './Matcher';

const filters = ['All', 'UPC conflict', 'Wildcard', 'No valid UPC'] as const;
const flags = (m: AirModel) => [true, m.conflicts.length > 0, m.model_number.includes('*'), !m.codes.length];
const fields = [
  ['room_size_sq_ft', 'Room size', 'ft²'],
  ['integrated_energy_factor_cfm_w', 'Efficiency (IEF)', 'cfm/W'],
  ['annual_energy_use_kwh_yr', 'Annual energy', 'kWh/yr'],
  ['pm25_cadr', 'PM2.5 CADR', 'cfm'],
  ['smoke_free_clean_air_delivery', 'Smoke CADR', 'cfm'],
] as const;

async function load(sync: boolean): Promise<AirSnapshot | null> {
  const response = await fetch('/api/air', { method: sync ? 'POST' : 'GET', headers: { 'X-EcoPick-Review': '1' } });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || 'Could not load ENERGY STAR.');
  return value;
}

function RecordLink({ model }: { model: AirModel }) {
  return <a href={recordsUrl + '?pd_id=' + model.pd_id} target="_blank" rel="noreferrer">ID {model.pd_id} ↗</a>;
}

function Details({ models }: { models: AirModel[] }) {
  const [a,b] = models;
  const similar = b && Number(a.room_size_sq_ft) === Number(b.room_size_sq_ft)
    && Number(a.smoke_free_clean_air_delivery) === Number(b.smoke_free_clean_air_delivery);
  const delta = b ? Number(a.annual_energy_use_kwh_yr) - Number(b.annual_energy_use_kwh_yr) : 0;
  const lower = delta > 0 ? b : a;
  return <section className="card comparison" aria-label="Model details">
    {similar && delta !== 0 && <p className="difference">
      <strong>{lower.brand_name} {lower.model_number}</strong> · {Number(Math.abs(delta).toFixed(2))} kWh/yr less
      at the same rated room size and smoke CADR
    </p>}
    <table>
      <thead><tr><th>ENERGY STAR v3.0</th>{models.map(m => <th key={m.pd_id}>{m.brand_name} · {m.model_number}</th>)}</tr></thead>
      <tbody>
        {fields.map(([key,label,unit]) => <tr key={key}><th>{label}</th>
          {models.map(m => <td key={m.pd_id}>{m[key]} {unit}</td>)}</tr>)}
        <tr><th>Certified</th>{models.map(m => <td key={m.pd_id}>{m.date_certified.slice(0,10)} · <RecordLink model={m} /></td>)}</tr>
        <tr><th>Reported UPC</th>{models.map(m => <td key={m.pd_id}>
          {m.upc || '—'}{m.conflicts.length > 0 && <p className="error">Shared GTIN · {m.conflicts.join(', ')}</p>}
          {m.model_number.includes('*') && <p>Wildcard model · Check the exact variant</p>}
        </td>)}</tr>
      </tbody>
    </table>
    <aside>Compare similar room sizes and clean air delivery rates. Higher IEF means more clean air per watt.
      Annual use assumes 16 active hours per day. UPCs alone cannot confirm the exact model.</aside>
  </section>;
}

export default function Air({ initial }: { initial: string }) {
  const [snapshot, setSnapshot] = useState<AirSnapshot | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(0);
  const [area, setArea] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const next = await load(true);
      setSnapshot(next);
      setSelected(ids => ids.filter(id => next?.models.some(m => m.pd_id === id)));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    let active = true;
    load(false).then(cached => {
      if (!active) return;
      setSnapshot(cached);
      if (!cached || Date.now() - Date.parse(cached.fetchedAt) >= 86400000) void refresh();
      else setBusy(false);
    }).catch(e => { if (active) { setError(e.message); setBusy(false); } });
    return () => { active = false; };
  }, []);

  const models = snapshot?.models ?? [];
  const term = query.trim().toLowerCase();
  const code = gtin(term);
  const matched = models.filter(m => (!area || Number(m.room_size_sq_ft) === Number(area)) &&
    ((code && m.codes.includes(code)) ||
    [m.brand_name, m.model_number, m.model_name, m.pd_id, m.upc].join(' ').toLowerCase().includes(term)));
  const rows = matched.filter(m => flags(m)[filter]);
  const chosen = selected.flatMap(id => models.filter(m => m.pd_id === id));
  function toggle(id: string) {
    setSelected(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id].slice(0,2));
  }
  return <main className="wrap air">
    <div className="heading line"><h1>Air cleaners</h1>
      <button className="primary" onClick={refresh} disabled={busy}>{busy ? 'Syncing…' : 'Sync ENERGY STAR'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="sourceLine">
      <a href={dataset} target="_blank" rel="noreferrer">ENERGY STAR v3.0 ↗</a>
      {snapshot && <>
        <span>{models.length} US records of {snapshot.total}</span>
        <span>Source updated {snapshot.updatedAt.slice(0,10)}</span>
        <span title={'SHA-256 · ' + snapshot.sha256}>Synced {new Date(snapshot.fetchedAt).toLocaleString()}</span>
      </>}
    </div>
    {snapshot && <>
      <Matcher key={initial} initial={initial} models={models} inspect={id => {
        setSelected([id]); setArea(''); setFilter(0); setQuery(id);
        requestAnimationFrame(() => document.querySelector('.comparison')?.scrollIntoView({block:'center'}));
      }} />
      <section className="card airControls">
        <div className="line">
          <input type="search" aria-label="Search air cleaners" placeholder="Brand, model, ID or barcode"
            value={query} onChange={e => setQuery(e.target.value)} />
          <input type="number" min="1" aria-label="Exact room size (ft²)" placeholder="Size (ft²)"
            value={area} onChange={e => setArea(e.target.value)} />
        </div>
        <nav>{filters.map((label,i) => <button key={label} aria-pressed={filter===i} onClick={() => setFilter(i)}>
          {label} <span>{matched.filter(m => flags(m)[i]).length}</span></button>)}</nav>
      </section>
      <div className="line picked"><strong>Compare {chosen.length}/2</strong>
        {chosen.map(m => <button key={m.pd_id} onClick={() => toggle(m.pd_id)}>{m.brand_name} {m.model_number} ×</button>)}
      </div>
      {chosen.length > 0 && <Details models={chosen} />}
      <section className="card dataGrid" aria-label="US air cleaners">
        <table>
          <thead><tr><th>Brand / model</th><th>Identity</th>{fields.map(([key,label,unit]) =>
            <th key={key}>{label}<small>{unit}</small></th>)}<th>Certified</th></tr></thead>
          <tbody>{rows.map(m => {
            const checked = selected.includes(m.pd_id);
            const issues = filters.slice(1).filter((_,i) => flags(m)[i+1]);
            return <tr key={m.pd_id} className={checked ? 'pickedRow' : ''}>
              <td><label className="line"><input type="checkbox" checked={checked} disabled={!checked && selected.length === 2}
                onChange={() => toggle(m.pd_id)} /><span>{m.brand_name}<small>{m.model_number}</small></span></label></td>
              <td>{issues.length ? issues.map(label => <span className="badge" key={label}>{label}</span>) : 'UPC on file'}</td>
              {fields.map(([key,label,unit]) => <td key={key} data-label={label} data-unit={unit}>{m[key]}</td>)}
              <td>{m.date_certified.slice(0,10)}<RecordLink model={m} /></td>
            </tr>;
          })}</tbody>
        </table>
        {!rows.length && <p className="empty">No matching air cleaners</p>}
      </section>
    </>}
  </main>;
}
