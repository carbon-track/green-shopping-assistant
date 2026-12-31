import './style.css';
import { useRef, useState, type FormEvent } from 'react';
import { categories, describeProduct } from '../shared/products';
import { datasets, energyUrl, type EnergyCategory, type Submission, type ReviewStats, type AiUsage } from '../shared/submissions';
import { needsCertificate, needsShare, reviewable, validSource, type Candidate, type ClaimSource } from '../shared/claims';
import { CLAIM_REVIEW_V1 } from '../worker/domain';
import { reportDataset, reportLicense, reportSummary, type Report } from '../shared/reports';
import './review.css';

function ReportSource({report:r}:{report:Report}) {
  return <div className="report-source">
    <a href={r.url} target="_blank" rel="noreferrer">{r.name} ↗</a> · {r.date}
    <p>{reportSummary(r)}</p>
    {r.repair && r.repair.url!==r.url && <a href={r.repair.url} target="_blank" rel="noreferrer">{r.origin==='Manufacturer'?'Manufacturer':'iFixit teardown'} ↗</a>}
    {r.origin==='Boavizta' && <small>Via <a href={reportDataset} target="_blank" rel="noreferrer">Boavizta</a> · <a href={reportLicense} target="_blank" rel="noreferrer">ODbL 1.0</a></small>}
  </div>;
}

type Queue = {items:Submission[]; suggestions?:{asin:string;label:string;created:string}[]; next:string|null;
  stats?:ReviewStats; aiUsage?:AiUsage};
const filters={pending:'Pending',reports:'AI reports',categories:'Category suggestions',verified:'Verified',rejected:'Rejected'};
type Status = keyof typeof filters;

function Dashboard({stats:s,usage:u,status,busy,onSelect}:{
  stats:ReviewStats;usage:AiUsage;status:Status;busy:boolean;onSelect:(status:Status)=>void;
}) {
  const spent=u.calls+u.research;
  return <section className="review-metrics" aria-label="Review dashboard">
    <div className="queue-counts">{(['pending','verified','rejected','categories'] as const).map(k=>
      <button key={k} type="button" disabled={busy} aria-pressed={status===k} onClick={()=>onSelect(k)}>
        {filters[k]}<strong>{s[k].toLocaleString()}</strong>
      </button>)}</div>
    <div className="review-overview">
      <div>
        <h2>AI calls <small>{u.day} UTC</small></h2>
        <strong>{spent} <span>{u.globalLimit ? '/ '+u.globalLimit : '· AI off'}</span></strong>
        {u.globalLimit>0 && <progress aria-label="Shared AI calls" value={spent} max={u.globalLimit}/>}
        <p>{u.automatic} automatic · {u.calls-u.automatic} manual · {u.research} searches</p>
        {u.globalLimit>0 && <small>{u.daily} per installation · {u.researchLimit ? u.researchLimit+' searches per day':'Search off'}</small>}
      </div>
      <div>
        <h2>Manufacturer reports</h2>
        <strong>{s.indexed.toLocaleString()} <span>indexed</span></strong>
        <p>{s.published} attached to verified listings</p>
        <small>{s.fetched ? 'Index updated '+new Date(s.fetched).toLocaleDateString():'No index synced yet'}</small>
      </div>
    </div>
    <div className="review-discovery">
      <button disabled={busy} aria-pressed={status==='reports'} onClick={()=>onSelect('reports')}>
        AI reports · {s.candidates} {s.candidates===1?'model':'models'} ↗
      </button>
      <small>{s.waiting} queued · {s.missing} no match · {s.failed} failed</small>
    </div>
  </section>;
}

function EvidenceEditor({candidate}:{candidate?:Candidate}) {
  const [rows,setRows] = useState<ClaimSource[]>([]);
  return <details className="source-editor" open={candidate ? true : undefined}>
    <summary>Public claim evidence ({rows.length})</summary>
    <p>Check the exact variant, material, percentage and packaging scope against a public source.
      Add only links cleared for sharing. Leave empty for identity review alone.</p>
    {candidate && <aside>
      <a href={candidate.url} target="_blank" rel="noreferrer">{reviewable[candidate.kind]} candidate ↗</a>
      {' · '}{candidate.snapshot}
      <p>{candidate.name} · {candidate.detail}</p>
      <button type="button" disabled={rows.length >= CLAIM_REVIEW_V1.maxSources || rows.some(r=>r.kind===candidate.kind)}
        onClick={()=>setRows([...rows,{kind:candidate.kind,tier:'certification',url:candidate.url}])}>
        Add checked source
      </button>
    </aside>}
    {rows.map((row,i) => <fieldset key={i}>
      <legend>Source {i+1}</legend>
      <select aria-label="Claim" value={row.kind} onChange={e=>{
        const kind = e.target.value as ClaimSource['kind'];
        setRows(rows.map((r,j)=>j===i ? {kind,url:'',tier:needsCertificate(kind)?'certification':'manufacturer'} : r));
      }}>
        {Object.entries(reviewable).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
      {needsShare(row.kind) && <input aria-label="Exact percentage" type="number" min="0.01" max="100" step="any"
        placeholder="Exact %" required value={row.percent ?? ''} onChange={e=>setRows(rows.map((r,j)=>
          j===i ? {...r,percent:e.target.value ? Number(e.target.value) : undefined} : r))}/>}
      <select aria-label="Source type" value={row.tier} disabled={needsCertificate(row.kind)}
        onChange={e=>setRows(rows.map((r,j)=>j===i ? {...r,tier:e.target.value as ClaimSource['tier']} : r))}>
        <option value="manufacturer">Manufacturer</option><option value="certification">Certification</option>
      </select>
      <input type="url" placeholder="https://…" aria-label="Public source URL" required maxLength={500}
        value={row.url} onChange={e=>setRows(rows.map((r,j)=>j===i ? {...r,url:e.target.value} : r))}/>
      <button type="button" onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>Remove source</button>
    </fieldset>)}
    <input type="hidden" name="evidence" value={JSON.stringify(rows)}/>
    {rows.length < CLAIM_REVIEW_V1.maxSources && <button type="button"
      onClick={()=>setRows([...rows,{kind:'recycled',tier:'manufacturer',url:''}])}>Add source</button>}
  </details>;
}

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
    const data = await api('submissions?dashboard=1&status=' + next + '&after=' + after);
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
    <a className="brand" href="/"><span className="brand-mark" aria-hidden="true"/>EcoPick</a>
    <h1>Product review</h1>
    {!queue ? <form onSubmit={signIn}>
      <input type="password" name="token" autoComplete="off" required placeholder="Review key" aria-label="Review key"/>
      <button disabled={busy}>Open queue</button>
    </form> : <>
      {queue.stats && queue.aiUsage && <Dashboard stats={queue.stats} usage={queue.aiUsage}
        status={status} busy={busy} onSelect={next=>void run(()=>load(next))}/>}
      <div className="controls">
        <select disabled={busy} aria-label="Status" value={status} onChange={e => void run(() => load(e.target.value as Status))}>
          {Object.entries(filters).map(([name,label])=><option key={name} value={name}>{label}</option>)}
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
        <button disabled={busy} onClick={()=>void run(async()=>{
          const result = await api('reports',{});
          await load();
          setMessage(result.entries ? result.entries+' indexed models · '+new Date(result.fetched).toLocaleDateString()
            +(result.cached ? ' · Cached' : '') : 'Refresh pending. Try again tomorrow.');
        })}>Sync product reports</button>
      </div>
      <p>{status==='categories' ? 'Accepted categories stay private for planning. Products remain unrated.' : 'Verification shares identifiers and any public sources you add. Notes stay private.'}</p>
    </>}
    <p role="status">{busy ? 'Working…' : message}</p>
    {queue?.suggestions?.map(s=><article key={s.asin}>
      <small>AI category · Unverified · {s.created.slice(0,10)}</small>
      <h2>{s.label}</h2>
      <a href={'https://www.amazon.com/dp/'+s.asin} target="_blank" rel="noreferrer">{s.asin} ↗</a>
      <div className="controls">{['accepted','dismissed'].map(decision=>
        <button key={decision} disabled={busy} onClick={()=>void run(async()=>{
          await api('submissions',{kind:'category',asin:s.asin,status:decision});
          await load();
        })}>{decision==='accepted'?'Accept category':'Dismiss'}</button>)}</div>
    </article>)}
    {queue && !queue.items.length && !queue.suggestions?.length && <p>No products in this queue.</p>}
    {queue?.items.map(({product:p,energy,updated,note,revision,evidence,candidate,ai,report,research,reviewedReport}) => <article key={p.asin+'-'+revision}>
      <small>{categories[p.category]} · {new Date(updated).toLocaleString()} · Revision {revision}</small>
      <h2>{[p.brand,p.model].filter(Boolean).join(' ') || categories[p.category]}</h2>
      <a href={'https://www.amazon.com/dp/'+p.asin} target="_blank" rel="noreferrer">{p.asin} ↗</a> {p.barcode}
      <p>{describeProduct(p).join(' · ')}</p>
      {ai && <details>
        <summary>AI suggestions · Unverified · {ai.generated.slice(0,10)}</summary>
        <p>{ai.advice.insight}</p><p>{ai.advice.check}</p><p>{ai.advice.compare}</p>
      </details>}
      {energy ? <p><a href={energyUrl(energy)} target="_blank" rel="noreferrer">ENERGY STAR candidate {energy.id} ↗</a>
        {' · '}{energy.updated} · {energy.metrics.join(' · ')}</p> : Object.hasOwn(datasets,p.category) && <p>No current official match.</p>}
      {research && !report && <small>Manufacturer search · {research}</small>}
      {reviewedReport && <><small>Report reviewed · {reviewedReport.checkedAt.slice(0,10)}</small>
        <ReportSource report={reviewedReport}/></>}
      {note && <p>{note}</p>}
      {evidence?.map(e => <p key={e.kind}>
        <a href={e.url} target="_blank" rel="noreferrer">{reviewable[e.kind]} {e.percent ? e.percent+'%' : ''} ↗</a>
        {' · '}{e.tier} · {e.checkedAt.slice(0,10)}
      </p>)}
      <form onSubmit={e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const reason = String(data.get('reason'));
        const decision = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value;
        void run(async()=>{
          const sources: ClaimSource[] = JSON.parse(String(data.get('evidence') ?? '[]'));
          if (decision === 'verified' && (!sources.every(validSource) || new Set(sources.map(s=>s.kind)).size !== sources.length))
            throw new Error('Use one public HTTPS source per claim. Check the percentage and source type.');
          await api('submissions',{asin:p.asin,revision,status:decision,note:reason,
            ...(decision==='verified' && data.has('reportId') ? {reportId:data.get('reportId')} : {}),
            ...(decision === 'verified' && sources.length ? {evidence:sources} : {})});
          await load();
        });
      }}>
        <input name="reason" required maxLength={500} placeholder="Evidence or reason" aria-label={'Review note for '+p.asin}/>
        {report && <aside className="report-review" key={report.id}>
          <strong>{report.origin==='Manufacturer'?'AI report candidate':'Report candidate'} · Unverified</strong>
          <ReportSource report={report}/>
          <label><input type="checkbox" name="reportId" value={report.id}/> I checked this configuration and the figures. Publish with verification.</label>
        </aside>}
        {(status === 'pending' || status === 'reports') && <EvidenceEditor candidate={candidate}/>}
        {status === 'pending' || status === 'reports' ? <><button disabled={busy} value="verified">Verify identity</button>
          <button disabled={busy} value="rejected">Reject</button></> : <button disabled={busy} value="pending">Reopen</button>}
      </form>
    </article>)}
    {queue?.next && <button disabled={busy} onClick={()=>void run(()=>load(status,queue.next!))}>Next page</button>}
  </main>;
}
