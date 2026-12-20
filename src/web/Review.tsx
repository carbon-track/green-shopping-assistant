import { useRef, useState, type FormEvent } from 'react';
import { categories, describeProduct } from '../shared/products';
import { datasets, energyUrl, type EnergyCategory, type Submission } from '../shared/submissions';
import './review.css';

type Queue = {items:Submission[]; next:string|null};
type Status = Submission['status'];

export default function Review() {
  const token = useRef('');
  const [queue,setQueue] = useState<Queue|null>(null);
  const [status,setStatus] = useState<Status>('pending');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [category,setCategory] = useState<EnergyCategory>('air-cleaner');

  async function api(path:string, body?:unknown) {
    const response = await fetch('/api/v1/admin/' + path, {
      method:body ? 'POST' : 'GET', headers:{Authorization:'Bearer ' + token.current,'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined, redirect:'error', cache:'no-store', credentials:'omit',
    });
    if (response.status === 401) throw new Error('Check your review key.');
    if (response.status === 409) throw new Error('Another update arrived. Refresh before reviewing.');
    if (path === 'energy' && response.status === 503) {
      const data = await response.json();
      if (data.error?.code === 'energy-source-unavailable') throw new Error(data.error.message + ' Previous data kept.');
    }
    if (!response.ok) throw new Error('Request failed. Check the review service and try again.');
    return response.json();
  }

  async function run(action:()=>Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed.'); }
    finally { setBusy(false); }
  }

  async function load(next = status, after = '') {
    const data = await api('submissions?status=' + next + '&after=' + after);
    setQueue(data);
    setStatus(next);
  }

  function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    token.current = String(new FormData(e.currentTarget).get('token')).trim();
    e.currentTarget.reset();
    void run(() => load());
  }

  return <main className="cloud-review">
    <a href="/">EcoPick</a>
    <h1>Product review</h1>
    {!queue ? <form onSubmit={signIn}>
      <input type="password" name="token" autoComplete="off" required placeholder="Review key" aria-label="Review key"/>
      <button disabled={busy}>Open queue</button>
    </form> : <>
      <div className="controls">
        <select disabled={busy} aria-label="Status" value={status} onChange={e => void run(() => load(e.target.value as Status))}>
          <option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option>
        </select>
        <button disabled={busy} onClick={() => void run(() => load())}>Refresh</button>
        <button disabled={busy} onClick={() => { token.current=''; setQueue(null); setMessage(''); }}>Sign out</button>
      </div>
      <div className="controls">
        <select aria-label="Dataset" disabled={busy} value={category} onChange={e=>setCategory(e.target.value as EnergyCategory)}>
          {(Object.keys(datasets) as EnergyCategory[]).map(k=><option value={k} key={k}>{categories[k]}</option>)}
        </select>
        <button disabled={busy} onClick={()=>void run(async()=>{
          const result = await api('energy',{category});
          await load();
          setMessage(result.matchedCodes + ' eligible ENERGY STAR barcodes.');
        })}>Sync ENERGY STAR</button>
      </div>
      <p>Verification shares product identifiers. It does not publish listing specs or grades.</p>
    </>}
    <p role="status">{busy ? 'Working…' : message}</p>
    {queue && !queue.items.length && <p>No products in this queue.</p>}
    {queue?.items.map(({product:p,energy,updated,note,revision}) => <article key={p.asin+'-'+revision}>
      <small>{categories[p.category]} · {new Date(updated).toLocaleString()} · Revision {revision}</small>
      <h2>{[p.brand,p.model].filter(Boolean).join(' ') || categories[p.category]}</h2>
      <a href={'https://www.amazon.com/dp/'+p.asin} target="_blank" rel="noreferrer">{p.asin} ↗</a> {p.barcode}
      <p>{describeProduct(p).join(' · ')}</p>
      {energy ? <p><a href={energyUrl(energy)} target="_blank" rel="noreferrer">ENERGY STAR candidate {energy.id} ↗</a>
        {' · '}{energy.updated} · {energy.metrics.join(' · ')}</p> : <p>No current official match.</p>}
      {note && <p>{note}</p>}
      <form onSubmit={e=>{
        e.preventDefault();
        const reason = String(new FormData(e.currentTarget).get('reason'));
        const decision = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value;
        void run(async()=>{
          await api('submissions',{asin:p.asin,revision,status:decision,note:reason});
          await load();
        });
      }}>
        <input name="reason" required maxLength={500} placeholder="Evidence or reason" aria-label={'Review note for '+p.asin}/>
        {status === 'pending' ? <><button disabled={busy} value="verified">Verify identity</button>
          <button disabled={busy} value="rejected">Reject</button></> : <button disabled={busy} value="pending">Reopen</button>}
      </form>
    </article>)}
    {queue?.next && <button disabled={busy} onClick={()=>void run(()=>load(status,queue.next!))}>Next page</button>}
  </main>;
}
