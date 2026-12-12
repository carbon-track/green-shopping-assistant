import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { parseAmazonLookup } from '../../src/shared/amazon';
import { blank, decisions, gtin, validate, type Draft, type Product, type Revision } from '../model';
import './style.css';
import Air from './Air';

const icons = {
  leaf: 'M5 19C1 7 12 6 20 3c1 9-1 19-13 16M3 22l12-12',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  plus: 'M12 5v14M5 12h14',
  right: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M6 18L18 6',
  link: 'M6 18L18 6M7 6h11v11',
  check: 'M4 12l5 5L20 6',
  db: 'M4 6a8 3 0 1 1 16 0 8 3 0 1 1-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
};
function Icon({ name }: {name: keyof typeof icons}) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-EcoPick-Review': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function Badge({ draft }: {draft: Draft}) {
  return <span className={'badge ' + draft.decision}>{decisions[draft.decision]}</span>;
}
function Source({ url, title }: {url: string; title?: string}) {
  return <a href={url} target="_blank" rel="noreferrer">{title || new URL(url).hostname.replace(/^www\./, '')}<Icon name="link" /></a>;
}
function History({ asin }: {asin: string}) {
  const [rows, setRows] = useState<Revision[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<Revision[]>('history/' + asin).then(items => { if (active) setRows(items); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [asin]);
  if (error) return <p role="alert">{error}</p>;
  if (!rows?.length) return <p>{rows ? 'No reviews saved yet.' : 'Loading…'}</p>;
  return <>{rows.map(({ version, draft, savedAt }) =>
    <details key={version}><summary>#{version} · {draft.reviewer} · {decisions[draft.decision]}</summary>
      <p>{new Date(savedAt!).toLocaleString()}</p>
      <dl>{Object.entries(draft).map(([key,value]) => <div key={key}><dt>{key}</dt><dd>{typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value || '—'}</dd></div>)}</dl>
    </details>)}</>;
}

const tabs = ['Identity', 'Evidence', 'Permissions', 'History'] as const;
function Editor({ product, onSave, onDirty, close, busy, setBusy }: {
  product: Product; onSave: (value: Product) => void; onDirty: () => void; close: () => void;
  busy: boolean; setBusy: (value: boolean) => void;
}) {
  const [d, setDraft] = useState(product.draft);
  const [tab, setTab] = useState<typeof tabs[number]>('Identity');
  const [message, setMessage] = useState('');
  const isNew = product.version === -1;
  const dirty = d !== product.draft;
  const research = product.research;
  function update(change: Partial<Draft>) {
    const next = { ...d, ...change };
    if (d.decision === 'verified' && ['name','mpn','brand','barcode','sheets','source'].some(key => key in change)) {
      next.decision = 'pending';
    }
    if (next.decision !== 'verified') next.web = next.extension = false;
    setDraft(next);
    onDirty();
    setMessage('');
  }
  function field(key: keyof Draft, label: string, placeholder = '', disabled = false) {
    return <label>{label}<input value={String(d[key])} disabled={disabled} placeholder={placeholder}
      maxLength={['source','fiberUrl','packagingUrl','permission'].includes(key) ? 2048 : 200}
      onChange={e => {
        const value = e.target.value;
        const parsed = key === 'asin' && parseAmazonLookup(value);
        update({ [key]: parsed && parsed.ok ? parsed.asin : value });
      }} /></label>;
  }
  async function save() {
    const normalized = { ...d, asin: d.asin.trim().toUpperCase() };
    const issue = validate(normalized);
    if (issue) { setMessage(issue); return; }
    setBusy(true);
    try {
      const saved = await api<Revision>('products', { draft: normalized, version: product.version });
      onSave({ ...product, ...saved });
    } catch (err) {
      setMessage((err as Error).message);
    } finally { setBusy(false); }
  }
  return <section className="editor card" aria-label="Review details">
    <header>
      <div className="line"><span className="code">{isNew ? 'NEW PRODUCT' : d.asin}</span>
        <Badge draft={d} /><button className={'icon close' + (isNew ? ' always' : '')} onClick={close} disabled={busy} aria-label="Close review"><Icon name="close" /></button>
      </div>
      <h2>{isNew ? 'Add product' : product.draft.name}</h2>
    </header>
    <nav>{tabs.map(name => <button key={name} aria-pressed={name === tab} disabled={name === 'History' && isNew}
      onClick={() => setTab(name)}>{name}</button>)}</nav>
    <fieldset key={tab} disabled={busy}>
      {tab === 'Identity' && <>
        {isNew && field('asin', 'Amazon US link or ASIN')}
        {field('name', 'Product name')}
        <div className="pair">{field('brand','Brand')}{field('mpn','Model / MPN')}</div>
        <div className="pair">{field('barcode', 'UPC / GTIN', '8, 12, 13 or 14 digits')}{field('sheets','Sheets per pack')}</div>
        {d.barcode && <small className={gtin(d.barcode) ? '' : 'error'}>{gtin(d.barcode) ? 'GTIN-14 · ' + gtin(d.barcode) : 'Invalid barcode or check digit'}</small>}
        {field('source', 'Identity source', 'https://…')}
        {research && <aside><strong>Research note</strong><p>{research.note}</p>
          <div className="links">{research.matches.map(url => <Source key={url} url={url} />)}</div></aside>}
      </>}
      {tab === 'Evidence' && <>
        {field('pcr','Post-consumer recycled fiber (%)','Unknown')}
        {field('fiberUrl','Fiber source','https://…')}
        <label>Sales packaging<select value={d.packaging} onChange={e => update({ packaging: e.target.value as Draft['packaging'] })}>
          <option value="unknown">Unknown</option><option value="plastic">Contains plastic</option><option value="plastic-free">Plastic-free</option>
        </select></label>
        {field('packagingUrl','Packaging source','https://…')}
        {research && research.evidence.length > 0 && <aside><strong>Original evidence · {research.checkedAt.slice(0,10)}</strong>
          {research.evidence.map(item => <div key={item.url}><Source url={item.url} title={item.title} /><p>{item.excerpt}</p></div>)}</aside>}
      </>}
      {tab === 'Permissions' && <>
        <strong>Product display</strong>
        {(['web','extension'] as const).map(channel => <label className="permission" key={channel}>
          <input type="checkbox" checked={d[channel]} disabled={d.decision !== 'verified'} onChange={e => update({ [channel]: e.target.checked })} />
          {channel === 'web' ? 'Website' : 'Chrome extension'}</label>)}
        {field('permission','Permission record','https://…')}
        <aside>Verify the identity before recording channel permissions. Saving a review never publishes a product, price or link.</aside>
      </>}
      {tab === 'History' && <History asin={d.asin} />}
      {tab !== 'History' && <div className="decision">
        <div className="pair">
          <label>Identity decision<select value={d.decision} onChange={e => update({decision:e.target.value as Draft['decision']})}>
            {Object.entries(decisions).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {field('reviewer','Reviewer','Your name')}
        </div>
        <label>Review note<textarea rows={2} maxLength={2048} value={d.note} onChange={e => update({ note: e.target.value })} /></label>
      </div>}
    </fieldset>
    {message && <div role="alert">{message}</div>}
    <footer>
      <span>{dirty ? 'Unsaved changes' : product.savedAt ? 'Revision ' + product.version : 'Local draft'}</span>
      <button className="primary" disabled={busy || !dirty} onClick={save}><Icon name="check" />{busy ? 'Saving…' : 'Save review'}</button>
    </footer>
  </section>;
}

function App() {
  const [routeHash, setRouteHash] = useState(location.hash);
  const air = /^#air(?:\/[A-Z0-9]{10})?$/.test(routeHash);
  const [items, setItems] = useState<Product[]>([]);
  const [current, setCurrent] = useState<Product>();
  const [filter, setFilter] = useState<'all' | Draft['decision']>('all');
  const [query,setQuery] = useState('');
  const [error,setError] = useState('');
  const [mobile,setMobile] = useState(false);
  const [notice,setNotice] = useState('');
  const dirty = useRef(false);
  const [editorId, setEditorId] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Product[]>('products').then(rows => {setItems(rows); setCurrent(rows[0]);}).catch(err => setError(err.message));
    function warn(e: BeforeUnloadEvent) { if (dirty.current) { e.preventDefault(); e.returnValue = true; } }
    window.addEventListener('beforeunload',warn);
    const route = () => setRouteHash(location.hash);
    window.addEventListener('hashchange', route);
    return () => {
      window.removeEventListener('beforeunload',warn);
      window.removeEventListener('hashchange', route);
    };
  },[]);
  const parsed = parseAmazonLookup(query);
  const term = (parsed.ok ? parsed.asin : query.trim()).toLowerCase();
  const matches = items.filter(({ draft: d }) => [d.name,d.brand,d.mpn,d.asin,d.barcode,gtin(d.barcode) ?? '']
    .some(value => value.toLowerCase().includes(term)));
  const visible = matches.filter(p => filter === 'all' || p.draft.decision === filter);
  const shown = current && (dirty.current || current.version === -1 || visible.includes(current)) ? current : visible[0];
  function select(p: Product | undefined, show = true) {
    if (busy) return false;
    if (dirty.current && !confirm('Discard unsaved changes?')) return false;
    dirty.current = false;
    setNotice('');
    setCurrent(p);
    setMobile(show);
    setEditorId(id => id + 1);
    return true;
  }
  function saved(p: Product) {
    setItems([p, ...items.filter(row => row.draft.asin !== p.draft.asin)]);
    dirty.current = false;
    setCurrent(p);
    setFilter('all');
    setQuery('');
    setNotice('Saved · ' + p.draft.asin);
  }
  return <>
    <div className="top"><div className="wrap line">
      <div className="brand"><Icon name="leaf" />EcoPick</div><span className="divider" />
      <nav aria-label="Catalog">
        <button aria-pressed={!air} onClick={() => { location.hash = 'paper'; }}>Paper review</button>
        <button aria-pressed={air} onClick={() => { location.hash = 'air'; }}>Air cleaners</button>
      </nav>
      <span className="local"><Icon name="db" />Local only</span>
    </div></div>
    {air && <Air initial={routeHash.slice(5)} />}
    <main className="wrap" hidden={air}>
      <div className="heading line"><h1>Product review</h1><button className="primary" disabled={!items.length}
        onClick={() => select({draft:blank(), savedAt:null, version:-1, research:null})}><Icon name="plus" />Add product</button></div>
      {error ? <p role="alert">{error}</p> : !items.length ? <p>Loading catalog…</p> :
        <div className="workspace">
          <section className="card catalog" aria-label="Product catalog">
            <div className="search"><Icon name="search" /><input type="search" placeholder="Search product, Amazon link, model or barcode" aria-label="Search catalog"
              value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => {
                if (e.key === 'Enter' && visible.length) select(visible[0]);
              }} /></div>
            <nav>{(['all','pending','verified','rejected'] as const).map(key =>
              <button key={key} aria-pressed={filter===key} onClick={() => setFilter(key)}>
                {key === 'all' ? 'All' : decisions[key]} <span>{key === 'all' ? matches.length : matches.filter(p => p.draft.decision === key).length}</span>
              </button>)}</nav>
            <div className="colheads row"><span>Product</span><span>Sheets</span><span>Identity</span><span /></div>
            <div className="rows">
              {!visible.length && <p className="empty">No matching products</p>}
              {visible.map(p => <button className="row" key={p.draft.asin} aria-pressed={shown===p}
                onClick={() => select(p)}>
                <span className="title"><strong>{p.draft.name}</strong><span className="code">{p.draft.asin}{p.draft.mpn && '  ·  '+p.draft.mpn}</span></span>
                <span className="quantity">{p.draft.sheets ? Number(p.draft.sheets).toLocaleString('en-US') : '—'}</span>
                <Badge draft={p.draft}/><Icon name="right" />
              </button>)}
            </div>
          </section>
          <div className={'detail'+(mobile ? ' opened' : '')}>
            {shown && <Editor key={[shown.draft.asin,shown.version,editorId].join(':')} product={shown} onSave={saved}
              busy={busy} setBusy={setBusy}
              onDirty={() => {dirty.current = true;setCurrent(shown);setNotice('');}} close={() => select(visible[0],false)} />}
          </div>
        </div>}
      {notice && <div className="toast" role="status">{notice}<button className="icon" aria-label="Dismiss" onClick={() => setNotice('')}><Icon name="close"/></button></div>}
    </main>
  </>;
}
createRoot(document.getElementById('root')!).render(<App />);
