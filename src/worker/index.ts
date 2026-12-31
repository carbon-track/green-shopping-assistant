import { datasets, type EnergyCategory } from '../shared/submissions';
import { AI_CLIENT_HEADER, AI_DAILY_DEFAULT, validClient } from '../shared/ai';
import { analysisStatus, analyzeMiss } from './ai';
import { usageToday } from './budget';
import { researchNext } from './research';
import { reviewStats, analysisCandidate, approvedMatch, decide, listSubmissions, submit } from './submissions';
import { findReport, syncReports } from './reports';
import { findCandidate } from './candidates';
import { EnergySourceError, energyMatch, syncEnergy } from './energy';
import { AMAZON_US, type ApiErrorResponse, type Surface } from '../shared/contracts';
import { analyze, type ListingRecord } from './domain';
import { loadCatalog, loadExamples, publishCatalog, type Catalog, type CatalogImport } from './repository';
import { InvalidInput, parseAnalysisRequest, parseCatalogImport, parseTelemetry } from './validation';

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  APP_ENV?: string;
  ADMIN_API_KEY?: string;
  REVIEW_API_KEY?: string;
  ENERGY_STAR_APP_TOKEN?: string;
  ENABLE_SUBMISSIONS?: string | boolean;
  PINAIC_API_KEY?: string;
  AI_DAILY_LIMIT?: string;
  AI_GLOBAL_DAILY_LIMIT?: string;
  AI_RESEARCH_DAILY_LIMIT?: string;
  AI_RATE_LIMITER?: RateLimiter;
  API_RATE_LIMITER?: RateLimiter;
  ADMIN_RATE_LIMITER?: RateLimiter;
  ENABLE_EXTENSION_LOOKUP?: string | boolean;
  ENABLE_OFFICIAL_OFFERS?: string | boolean;
  ENABLE_RECOMMENDATIONS?: string | boolean;
}

const API_ROOT = '/api/v1';
const textEncoder = new TextEncoder();

class ClientError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly headers?: HeadersInit) {
    super(message);
  }
}

function json(value: unknown, status = 200, init?: HeadersInit): Response {
  const headers = new Headers(init);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return Response.json(value, { status, headers });
}

function error(status: number, code: string, message: string, headers?: HeadersInit): Response {
  const body: ApiErrorResponse = { error: { code, message } };
  return json(body, status, headers);
}

function isEnabled(value: string | boolean | undefined): boolean {
  return value === true || value === 'true';
}

function aiDailyLimit(env:Env) {
  const max = Number(env.AI_DAILY_LIMIT ?? AI_DAILY_DEFAULT);
  return env.PINAIC_API_KEY?.trim() && isEnabled(env.ENABLE_SUBMISSIONS)
    && Number.isSafeInteger(max) && max>0 && max<=1000 ? max : 0;
}

function limits(env:Env) {
  const daily=aiDailyLimit(env);
  const global=Number(env.AI_GLOBAL_DAILY_LIMIT??120);
  const research=Number(env.AI_RESEARCH_DAILY_LIMIT??0);
  const globalLimit=daily && Number.isSafeInteger(global) && global>0 ? global : 0;
  const researchLimit=Number.isSafeInteger(research) && research>0 ? Math.min(research,globalLimit) : 0;
  return {daily,globalLimit,researchLimit};
}

function isStaging(env: Env): boolean {
  return env.APP_ENV === 'staging';
}

function allowMethod(request: Request, method: 'GET' | 'POST'): void {
  if (request.method !== method) {
    throw new ClientError(405, 'method-not-allowed', 'This HTTP method is not supported here.', { Allow: method });
  }
}

function allowSurface(env: Env, surface: Surface): void {
  if (surface === 'extension' && !isEnabled(env.ENABLE_EXTENSION_LOOKUP)) {
    throw new ClientError(403, 'surface-disabled', 'The browser extension is currently unavailable.');
  }
}

async function limit(request: Request, binding: RateLimiter | undefined): Promise<void> {
  if (!binding) return;
  const key = request.headers.get('CF-Connecting-IP') ?? 'unknown-client';
  if (!(await binding.limit({ key })).success) {
    throw new ClientError(429, 'rate-limited', 'Too many requests. Try again shortly.', { 'Retry-After': '60' });
  }
}

async function requireAdmin(request: Request, env: Env, review = false): Promise<void> {
  const secret = review ? env.REVIEW_API_KEY : env.ADMIN_API_KEY;
  if (!secret) throw new ClientError(404, 'not-found', 'This endpoint is unavailable.');
  await limit(request, env.ADMIN_RATE_LIMITER);
  const token = request.headers.get('Authorization')?.match(/^Bearer ([^\s]{1,256})$/i)?.[1];
  if (token) {
    const algorithm = { name: 'HMAC', hash: 'SHA-256' };
    const context = textEncoder.encode('ecopick-catalog-import');
    const [actual, expected] = await Promise.all([
      crypto.subtle.importKey('raw', textEncoder.encode(token), algorithm, false, ['verify']),
      crypto.subtle.importKey('raw', textEncoder.encode(secret), algorithm, false, ['sign']),
    ]);
    const signature = await crypto.subtle.sign('HMAC', expected, context);
    if (await crypto.subtle.verify('HMAC', actual, signature, context)) return;
  }
  throw new ClientError(401, 'unauthorized', 'A valid access key is required.', { 'WWW-Authenticate': 'Bearer' });
}

async function readJson(request: Request, limitBytes: number): Promise<unknown> {
  const contentType = request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') throw new ClientError(415, 'unsupported-content-type', 'Send an application/json body.');
  const tooLarge = new ClientError(413, 'payload-too-large', 'The request body is too large.');
  if (Number(request.headers.get('Content-Length')) > limitBytes) throw tooLarge;
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidInput('A JSON body is required.');
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });
  let bytes = 0;
  let content = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limitBytes) {
        await reader.cancel();
        throw tooLarge;
      }
      content += decoder.decode(value, { stream: true });
    }
    return JSON.parse(content + decoder.decode()) as unknown;
  } catch (cause) {
    if (cause === tooLarge) throw cause;
    throw new InvalidInput('The request body must be valid JSON.');
  } finally {
    reader.releaseLock();
  }
}

async function activeCatalog(env: Env): Promise<Catalog | null> {
  const catalog = await loadCatalog(env.DB);
  if (!catalog || catalog.records.length === 0) return null;
  if (!isStaging(env) && (catalog.source !== 'approved' || catalog.profile.provisional)) return null;
  return catalog;
}

function hasQualifiedData(input: CatalogImport, now: number): boolean {
  return input.listings.some((item) => {
    const record: ListingRecord = { ...item, revisionId: 'pre-publication' };
    return analyze({
      request: { marketplace: AMAZON_US, asin: record.asin, surface: 'web' },
      now, profile: input.profile, records: [record],
    }).state === 'rated';
  });
}

async function importCatalog(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env);
  const now = Date.now();
  const input = parseCatalogImport(await readJson(request, 768 * 1024), now);
  if (input.source === 'synthetic' && !input.profile.provisional) {
    throw new ClientError(422, 'publication-gated', 'Synthetic catalogs require a provisional scoring profile.');
  }
  if (!isStaging(env) && (input.source !== 'approved' || input.profile.provisional || !hasQualifiedData(input, now))) {
    throw new ClientError(422, 'publication-gated', 'Publication requires an approved profile and qualified web catalog data.');
  }
  const result = await publishCatalog(env.DB, input, now);
  if (result.state === 'profile-conflict') {
    throw new ClientError(409, 'profile-conflict', 'This profile version already has different rules. Publish a new version.');
  }
  if (result.state === 'conflict') {
    throw new ClientError(409, 'generation-conflict', 'Refresh the active catalog generation before retrying this import.');
  }
  return json(result, result.state === 'published' ? 201 : 200);
}

async function runAnalysis(request: Request, env: Env): Promise<Response> {
  await limit(request, env.API_RATE_LIMITER);
  const input = parseAnalysisRequest(await readJson(request, 2048));
  allowSurface(env, input.surface);
  const catalog = await activeCatalog(env);
  if (!catalog) throw new ClientError(503, 'catalog-unavailable', 'The product catalog is not available yet.');

  const showOffers = (isStaging(env) && catalog.source === 'synthetic') || isEnabled(env.ENABLE_OFFICIAL_OFFERS);
  const records = showOffers ? catalog.records : catalog.records.map((record) => ({ ...record, offer: null }));
  const result = analyze({ request: input, now: Date.now(), profile: catalog.profile, records });
  if (env.ENABLE_RECOMMENDATIONS === false || env.ENABLE_RECOMMENDATIONS === 'false') result.recommendations = [];
  return json(result);
}

async function recordTelemetry(request: Request, env: Env): Promise<Response> {
  await limit(request, env.API_RATE_LIMITER);
  const { surface, event } = parseTelemetry(await readJson(request, 512));
  allowSurface(env, surface);
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(`
    INSERT INTO telemetry_daily (day, surface, event, count) VALUES (?, ?, ?, 1)
    ON CONFLICT(day, surface, event) DO UPDATE SET count = count + 1
  `).bind(day, surface, event).run();
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async scheduled(_event: ScheduledController, env: Env) {
    if (!isEnabled(env.ENABLE_SUBMISSIONS)) return;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM ai_guidance WHERE expires<=?').bind(Date.now()),
      env.DB.prepare('DELETE FROM ai_install_usage WHERE day<?').bind(new Date().toISOString().slice(0,10)),
      env.DB.prepare('DELETE FROM ai_budget WHERE day<?').bind(new Date().toISOString().slice(0,10)),
    ]);
    try { await syncReports(env.DB); }
    catch { console.warn('Report refresh failed. Previous snapshot retained.'); }
    const {researchLimit,globalLimit}=limits(env);
    if (researchLimit) {
      try { await researchNext(env.DB,env.PINAIC_API_KEY!.trim(),researchLimit,globalLimit); }
      catch { console.warn('Manufacturer search failed.'); }
    }
    for (const category of Object.keys(datasets) as EnergyCategory[]) {
      try { await syncEnergy(env.DB,category,fetch,env.ENERGY_STAR_APP_TOKEN); }
      catch (cause) { console.error('ENERGY STAR sync failed',category,cause instanceof EnergySourceError ? cause.message : 'Internal error'); }
    }
  },
  async fetch(request: Request, env: Env, ctx?:ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api' && !pathname.startsWith('/api/')) {
      return env.ASSETS?.fetch(request) ?? new Response('Not found.', { status: 404 });
    }
    try {
      switch (pathname) {
        case `${API_ROOT}/health`: {
          allowMethod(request, 'GET');
          const catalog = await activeCatalog(env);
          return json({
            status: 'ok', mode: isStaging(env) ? 'staging' : 'production',
            catalogReady: catalog !== null, generation: catalog?.generation ?? null, catalogSource: catalog?.source ?? null,
          });
        }
        case `${API_ROOT}/examples`: {
          allowMethod(request, 'GET');
          const catalog = await activeCatalog(env);
          return json({
            examples: catalog ? await loadExamples(env.DB, catalog.generation) : [],
            methodology: catalog ? {
              version: catalog.profile.version,
              fiberWeight: catalog.profile.fiberWeight,
              packagingWeight: catalog.profile.packagingWeight,
              thresholds: catalog.profile.thresholds,
            } : null,
          });
        }
        case `${API_ROOT}/analyses`:
          allowMethod(request, 'POST');
          return await runAnalysis(request, env);
        case `${API_ROOT}/ai/analysis/status`:
        case `${API_ROOT}/ai/analysis`: {
          allowMethod(request,'POST');
          const checking=pathname.endsWith('/status');
          const key = env.PINAIC_API_KEY?.trim();
          const {daily,globalLimit}=limits(env);
          if (!key || !daily) {
            return error(503,'ai-disabled','AI analysis is unavailable.');
          }
          if (!/^chrome-extension:\/\/[a-p]{32}$/.test(request.headers.get('Origin') ?? '')) {
            return error(403,'extension-only','Open the EcoPick side panel.');
          }
          await limit(request,checking ? env.API_RATE_LIMITER : env.AI_RATE_LIMITER ?? env.API_RATE_LIMITER);
          const token = request.headers.get(AI_CLIENT_HEADER);
          if (!validClient(token)) return error(400,'invalid-client','Reload the updated EcoPick extension.');
          const auto = request.headers.get('X-EcoPick-Auto')==='1';
          const product = await analysisCandidate(env.DB,await readJson(request,2048),auto);
          if (!product) return error(409,'not-eligible','Refresh the current product.');
          if (!checking && auto && product.category!=='unknown' && (await findReport(env.DB,product) || await findCandidate(env.DB,product) || await energyMatch(env.DB,product))) {
            return json({skipped:'source'});
          }
          const job = checking
            ? analysisStatus(env.DB,product,daily,token)
            : analyzeMiss(env.DB,product,key,daily,token,auto,globalLimit);
          // A panel refresh may disconnect the first caller while another panel waits for its result.
          if (!checking) ctx?.waitUntil(job);
          const result = await job;
          if (!result) return error(410,'analysis-ended','The previous analysis ended without a result.');
          if (result==='pending') return json({pending:true},202);
          if (result === 'global-budget') return error(429,'global-budget','Shared daily AI limit reached.');
          if (result === 'busy') return error(409,'busy','Analysis is already in progress.');
          if (result === 'budget') return error(429,'budget','Daily analysis limit reached.',{
            'X-EcoPick-Limit':String(daily),'X-EcoPick-Remaining':'0',
          });
          if (result === 'unavailable') return error(502,'ai-unavailable','Unable to analyze this product.');
          const headers:Record<string,string> = {'X-EcoPick-Limit':String(daily)};
          const {remaining,...advice} = result;
          headers['X-EcoPick-Remaining']=String(remaining);
          return json(advice,200,headers);
        }
        case `${API_ROOT}/submissions`:
        case `${API_ROOT}/matches`: {
          allowMethod(request, 'POST');
          if (!isEnabled(env.ENABLE_SUBMISSIONS)) return error(403,'submissions-disabled','Cloud review is unavailable.');
          await limit(request,env.API_RATE_LIMITER);
          const body = await readJson(request,2048);
          if (pathname.endsWith('/matches')) return json(await approvedMatch(env.DB,body));
          const receipt = await submit(env.DB,body,request.headers.get('X-EcoPick-Research')==='1');
          return json(receipt,receipt.state === 'conflict' ? 409 : 200);
        }
        case `${API_ROOT}/admin/submissions`: {
          await requireAdmin(request,env,true);
          if (request.method === 'GET') {
            const params=new URL(request.url).searchParams;
            const queue=await listSubmissions(env.DB,params);
            const {daily,globalLimit,researchLimit}=limits(env);
            const stats=params.get('dashboard')==='1' ? await reviewStats(env.DB) : undefined;
            const aiUsage=daily || stats ? await usageToday(env.DB,daily,globalLimit,researchLimit) : undefined;
            return json({...queue,stats,aiUsage});
          }
          allowMethod(request,'POST');
          return await decide(env.DB, await readJson(request,4096))
            ? json({saved:true}) : error(409,'review-conflict','Refresh the review queue.');
        }
        case `${API_ROOT}/admin/reports`: {
          allowMethod(request,'POST');
          await requireAdmin(request,env,true);
          try { return json(await syncReports(env.DB)); }
          catch { return error(503,'reports-unavailable','Report refresh failed. Previous snapshot retained.'); }
        }
        case `${API_ROOT}/admin/energy`: {
          allowMethod(request,'POST');
          await requireAdmin(request,env,true);
          const category = (await readJson(request,256) as {category?: EnergyCategory} | null)?.category;
          if (typeof category !== 'string' || !Object.hasOwn(datasets,category)) throw new InvalidInput('Invalid dataset.');
          return json(await syncEnergy(env.DB,category,fetch,env.ENERGY_STAR_APP_TOKEN));
        }
        case `${API_ROOT}/telemetry`:
          allowMethod(request, 'POST');
          return await recordTelemetry(request, env);
        case `${API_ROOT}/admin/catalog/import`:
          allowMethod(request, 'POST');
          return await importCatalog(request, env);
        default:
          return error(404, 'not-found', 'This endpoint is unavailable.');
      }
    } catch (cause) {
      if (cause instanceof EnergySourceError) return error(503, 'energy-source-unavailable', cause.message);
      if (cause instanceof ClientError) return error(cause.status, cause.code, cause.message, cause.headers);
      if (cause instanceof InvalidInput) return error(400, 'invalid-input', cause.message);
      console.error('EcoPick API operation failed.');
      return error(503, 'service-unavailable', 'EcoPick is temporarily unavailable. Try again shortly.');
    }
  },
} satisfies ExportedHandler<Env>;
