import { validSource, type ReviewedClaim } from '../shared/claims';
import { CLAIM_REVIEW_V1, currentClaimReview } from './domain';
import { reconcile, validProduct, type Product } from '../shared/products';
import type { Receipt, Submission, ReviewStats } from '../shared/submissions';
import { InvalidInput } from './validation';
import { findCandidate } from './candidates';
import { researchCandidate, researchKey } from './research';
import { findReport } from './reports';
import type { ReviewedReport } from '../shared/reports';
import { generalListing } from '../shared/ai';
import { reviewHint } from './ai';
import { energyMatch } from './energy';

type Row = Omit<Submission,'product'|'energy'> & {asin:string; payload:string; research_key:string|null; claim_evidence:string; reviewed_report:string|null};

function publishedReport(row:Pick<Row,'reviewed_report'>):ReviewedReport|undefined {
  if (!row.reviewed_report) return;
  const report:ReviewedReport = JSON.parse(row.reviewed_report);
  if (currentClaimReview(report.checkedAt,Date.now())) return report;
}

function parseProduct(raw: unknown): Product {
  if (!validProduct(raw) || Object.keys(raw).some(k => !['asin','brand','model','barcode','category','specs'].includes(k))
    || [raw.brand,raw.model].some(s => /[\x00-\x1f\x7f@<>]|:\/\/|www\./i.test(s))
    || (raw.category === 'copy-paper' && raw.specs.sheetCount && (raw.specs.sheetCount > 1000000
      || raw.specs.weightLb > 999 || raw.specs.brightness > 999))) throw new InvalidInput('Invalid observation.');
  return raw;
}

export async function analysisCandidate(db:D1Database, raw:unknown, auto:boolean) {
  const product = generalListing(raw) ? raw : parseProduct(raw);
  const row = await db.prepare('SELECT status,payload,updated FROM submission WHERE asin=?').bind(product.asin).first<Row>();
  if (row) {
    if (product.category==='unknown') return row.status==='pending' ? product : null;
    if (row.status==='rejected' || (auto && row.status==='verified')) return null;
    const current = {...JSON.parse(row.payload),source:'amazon-us',status:'pending',savedAt:row.updated};
    if (reconcile(current,product,new Date().toISOString()) === 'conflict') return null;
    if (row.status==='verified') {
      const {match}=await approvedMatch(db,{asin:product.asin});
      if (!match || !(match.energy || match.reviewedReport || match.evidence?.length)
        || !current.brand || !product.brand || !((current.model && product.model) || (current.barcode && product.barcode))) return null;
    }
  }
  return product;
}

export async function submit(db: D1Database, raw: unknown, allowResearch=false): Promise<Receipt> {
  if (generalListing(raw)) {
    // Only queue a model result from the current cache. The client cannot supply a label.
    const label = (await reviewHint(db,raw))?.suggestedCategory;
    if (!label) throw new InvalidInput('Analyze this listing before submitting a category.');
    await db.prepare(`INSERT INTO category_suggestion(asin,label,created) VALUES(?,?,?)
      ON CONFLICT(asin) DO NOTHING`).bind(raw.asin,label,new Date().toISOString()).run();
    const row=await db.prepare('SELECT label,status FROM category_suggestion WHERE asin=?')
      .bind(raw.asin).first<{label:string;status:string}>();
    return {state:row?.label===label && row.status==='pending' ? 'pending':'conflict',energy:null};
  }
  const product = parseProduct(raw);
  // Optimistic concurrency covers simultaneous first submissions, enrichments and reviewer decisions.
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await db.prepare('SELECT * FROM submission WHERE asin=?').bind(product.asin).first<Row>();
    const now = new Date().toISOString();
    const current = row && JSON.parse(row.payload) as Product;
    const merged = reconcile(current ? {...current, source:'amazon-us',status:'pending',savedAt:row!.updated} : undefined, product, now);
    if (merged === 'conflict') return {state:'conflict',energy:null};
    const consent=allowResearch ? researchKey(product) : null;
    if (row?.status==='pending' && merged==='unchanged' && consent && !row.research_key && consent===researchKey(current!)) {
      await db.prepare("UPDATE submission SET research_key=? WHERE asin=? AND revision=? AND status='pending'")
        .bind(consent,product.asin,row.revision).run();
    }
    if (row && (row.status !== 'pending' || merged === 'unchanged')) {
      return {state:row.status, energy:row.status === 'rejected' ? null : await energyMatch(db,product)};
    }
    if (typeof merged === 'string') continue;
    const {asin,category,brand,model,barcode,specs} = merged;
    const payload = JSON.stringify({asin,category,brand,model,barcode,specs});
    const identity=researchKey(merged);
    const research=identity && (consent===identity || row?.research_key===identity) ? identity : null;
    const result = row
      ? await db.prepare("UPDATE submission SET payload=?,updated=?,research_key=?,revision=revision+1 WHERE asin=? AND revision=? AND status='pending'")
        .bind(payload,now,research,asin,row.revision).run()
      : await db.prepare("INSERT INTO submission(asin,payload,status,revision,updated,research_key) VALUES(?,?,'pending',1,?,?) ON CONFLICT DO NOTHING")
        .bind(asin,payload,now,research).run();
    if (result.meta.changes) return {state:'pending',energy:await energyMatch(db,product)};
  }
  throw new Error('Concurrent updates');
}

export async function listSubmissions(db: D1Database, params: URLSearchParams) {
  const status = params.get('status') ?? 'pending';
  const after = params.get('after') ?? '';
  if (status==='categories' && (!after || /^[A-Z0-9]{10}$/.test(after))) {
    const {results}=await db.prepare("SELECT asin,label,created FROM category_suggestion WHERE status='pending' AND asin>? ORDER BY asin LIMIT 21")
      .bind(after).all<{asin:string;label:string;created:string}>();
    return {items:[],suggestions:results.slice(0,20),next:results.length>20 ? results[19].asin:null};
  }
  if (!['pending','verified','rejected','reports'].includes(status) || (after && !/^[A-Z0-9]{10}$/.test(after))) {
    throw new InvalidInput('Invalid queue filter.');
  }
  const {results} = await db.prepare(`SELECT s.*,CASE WHEN s.research_key IS NOT NULL
    THEN COALESCE(r.state,'waiting') END research FROM submission s
    LEFT JOIN report_research r ON s.research_key=r.model_key AND r.retry_at>?
    WHERE s.status=? AND s.asin>? AND (?=0 OR r.state='candidate') ORDER BY s.asin LIMIT 21`)
    .bind(Date.now(),status==='reports'?'pending':status,after,Number(status==='reports')).all<Row>();
  const items = await Promise.all(results.slice(0,20).map(async (row): Promise<Submission> => {
    const product = JSON.parse(row.payload) as Product;
    const candidate = row.status === 'pending' ? await findCandidate(db,product) : undefined;
    const ai = row.status === 'pending' ? await reviewHint(db,product) : undefined;
    const research = row.status==='pending' ? row.research??undefined : undefined;
    const report = row.status==='pending' ? await findReport(db,product)
      ?? (research==='candidate' ? await researchCandidate(db,product) : undefined) : undefined;
    return {product,candidate,ai,report,research,reviewedReport:publishedReport(row),status:row.status,revision:row.revision,updated:row.updated,note:row.note,evidence:JSON.parse(row.claim_evidence),energy:await energyMatch(db,product)};
  }));
  return {items, next:results.length > 20 ? results[19].asin : null};
}

export async function decide(db: D1Database, raw: unknown) {
  if ((raw as {kind?:unknown})?.kind==='category') {
    const {asin,status}=raw as {asin:string;status:string};
    if (typeof asin!=='string' || !/^[A-Z0-9]{10}$/.test(asin) || !['accepted','dismissed'].includes(status))
      throw new InvalidInput('Invalid category decision.');
    const result=await db.prepare("UPDATE category_suggestion SET status=? WHERE asin=? AND status='pending'").bind(status,asin).run();
    return !!result.meta.changes;
  }
  const {asin,revision,status,note} = (raw ?? {}) as Partial<Submission> & {asin?:string};
  if (typeof asin !== 'string' || !/^[A-Z0-9]{10}$/.test(asin) || !revision || !Number.isSafeInteger(revision)
    || !status || !['verified','rejected','pending'].includes(status) || typeof note !== 'string' || !note.trim()
    || note.length > 500) throw new InvalidInput('Invalid review decision.');
  const now = new Date().toISOString();
  const sources = (raw as {evidence?:unknown}).evidence;
  const evidence: ReviewedClaim[] = [];
  if (sources !== undefined) {
    if (status !== 'verified' || !Array.isArray(sources) || sources.length > CLAIM_REVIEW_V1.maxSources)
      throw new InvalidInput('Invalid claim sources.');
    for (const source of sources) {
      if (!validSource(source) || Object.keys(source).some(k => !['kind','percent','url','tier'].includes(k))
        || evidence.some(e => e.kind === source.kind)) throw new InvalidInput('Invalid claim source.');
      evidence.push({...source,checkedAt:now});
    }
  }
  // Only a separate, explicit review can publish the exact report the reviewer saw.
  const reportId = (raw as {reportId?:unknown}).reportId;
  let reviewed:ReviewedReport|null = null;
  if (reportId!==undefined) {
    if (status!=='verified' || typeof reportId!=='string' || !/^[a-f0-9]{64}$/.test(reportId))
      throw new InvalidInput('Invalid report selection.');
    const row = await db.prepare("SELECT payload,research_key FROM submission WHERE asin=? AND revision=? AND status='pending'")
      .bind(asin,revision).first<{payload:string;research_key:string|null}>();
    if (!row) return false;
    const product=JSON.parse(row.payload);
    const report = await findReport(db,product) ?? (row.research_key && row.research_key===researchKey(product)
      ? await researchCandidate(db,product) : undefined);
    if (!report || report.id!==reportId) return false;
    const {id,...data}=report;
    reviewed={...data,checkedAt:now};
  }
  const result = await db.prepare(`UPDATE submission SET status=?,note=?,revision=revision+1,updated=?,claim_evidence=?,reviewed_report=?
    WHERE asin=? AND revision=? AND status<>?`).bind(status,note.trim(),now,JSON.stringify(evidence),reviewed ? JSON.stringify(reviewed) : null,asin,revision,status).run();
  return !!result.meta.changes;
}

// Only approved identifiers and independently reviewed sources are reusable. Never expose pending/rejected rows, listing claims or reviewer notes.
export async function approvedMatch(db: D1Database, raw: unknown) {
  const asin = (raw as {asin?:unknown} | null)?.asin;
  if (typeof asin !== 'string' || !/^[A-Z0-9]{10}$/.test(asin) || Object.keys(raw as object).length !== 1) {
    throw new InvalidInput('Invalid ASIN.');
  }
  const row = await db.prepare("SELECT payload,claim_evidence,reviewed_report FROM submission WHERE asin=? AND status='verified'").bind(asin).first<Pick<Row,'payload'|'claim_evidence'|'reviewed_report'>>();
  if (!row) return {match:null};
  const p = JSON.parse(row.payload) as Product;
  const evidence = (JSON.parse(row.claim_evidence) as ReviewedClaim[])
    .filter(e => validSource(e) && currentClaimReview(e.checkedAt,Date.now()));
  return {match:{asin,reviewedReport:publishedReport(row),...(evidence.length ? {evidence} : {}),brand:p.brand,model:p.model,barcode:p.barcode,category:p.category,energy:await energyMatch(db,p)}};
}

export function reviewStats(db:D1Database) {
  return db.prepare(`SELECT
    COUNT(*) FILTER (WHERE status='pending') pending,
    COUNT(*) FILTER (WHERE status='verified') verified,
    COUNT(*) FILTER (WHERE status='rejected') rejected,
    COUNT(*) FILTER (WHERE status='verified' AND reviewed_report IS NOT NULL) published,
    (SELECT COUNT(*) FROM category_suggestion WHERE status='pending') categories,
    COALESCE((SELECT entries FROM report_sync WHERE id=1),0) AS "indexed",
    (SELECT fetched FROM report_sync WHERE id=1) fetched,
    COUNT(DISTINCT research_key) FILTER (WHERE status='pending' AND r.state IS NULL) waiting,
    COUNT(DISTINCT research_key) FILTER (WHERE status='pending' AND r.state='candidate') candidates,
    COUNT(DISTINCT research_key) FILTER (WHERE status='pending' AND r.state='failed') failed,
    COUNT(DISTINCT research_key) FILTER (WHERE status='pending' AND r.state='missing') missing
    FROM submission s LEFT JOIN report_research r ON s.research_key=r.model_key AND r.retry_at>?`)
    .bind(Date.now()).first<ReviewStats>();
}
