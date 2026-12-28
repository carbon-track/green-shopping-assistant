import { claimDisplay, claimTitle, type Claim, type ClaimContext } from './claims';
import { reviewable, type Candidate } from '../../src/shared/claims';
import { CLAIM_REVIEW_V1 } from '../../src/worker/domain';

function sourceLink(url:string,label:string) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  return link;
}

function reference(record:Candidate, full:boolean) {
  const water = record.kind === 'watersense';
  const card = document.createElement('div');
  card.className = 'epa-reference';
  const line = document.createElement('div');
  line.className = 'claim-line';
  const program = document.createElement('span');
  program.textContent = reviewable[record.kind];
  const status = document.createElement('strong');
  status.textContent = 'Pending verification';
  line.append(program,status);
  const name = document.createElement('p');
  name.textContent = record.name + (water ? ' · ' + record.detail : '');
  card.append(line,name);
  if (full) {
    const reason = document.createElement('p');
    reason.textContent = water ? 'Brand and model match. Check the exact variant in the EPA directory.'
      : record.detail + ' matches. Check the formula and pack size.';
    card.append(reason);
  }
  card.append(sourceLink(record.url,water ? 'EPA directory' : 'EPA record'),' · ' + record.snapshot);
  return card;
}

export function renderClaims(host: HTMLElement, claims: Claim[], context: ClaimContext, full = false) {
  host.replaceChildren();
  const {candidate,checks} = claimDisplay(claims,context);
  if (candidate) host.append(reference(candidate,full));
  if (!checks.length) return !!candidate;
  const title = document.createElement('h3');
  title.textContent = 'Environmental claims';
  host.append(title);
  const limit = candidate ? 2 : 3;
  for (const {claim,status,reason,source} of full ? checks : checks.slice(0,limit)) {
    const row = document.createElement('div');
    const line = document.createElement('div');
    line.className = 'claim-line';
    const label = document.createElement('span');
    label.textContent = claimTitle(claim);
    const tag = document.createElement('strong');
    tag.textContent = status;
    tag.dataset.status = status;
    line.append(label,tag);
    row.append(line);
    if (full) {
      const detail = document.createElement('p');
      detail.textContent = claim.location + ' · ' + reason;
      row.append(detail);
      if (source) {
        row.append(sourceLink(source.url,source.label),' · ' + source.date);
      }
    }
    host.append(row);
  }
  if (!full && checks.length > limit) host.append('+' + (checks.length-limit) + ' more in side panel');
  if (full) {
    const rule = document.createElement('small');
    rule.textContent = 'Claim check ' + CLAIM_REVIEW_V1.version + ' · Separate from the score';
    host.append(rule);
  }
  return !!candidate || checks.some(check=>check.status==='Verified');
}

export const claimCss = `
  .claims:empty {display:none}
  .claims {display:grid;gap:9px;font:400 13px/1.5 var(--rounded,system-ui);color:#4a6255;overflow-wrap:anywhere}
  .dialog .claims {margin-top:13px;border-top:1px solid #dce7df;padding-top:10px}
  section.claims {padding:15px;background:white;border:1px solid #dfe8df;border-radius:16px}
  section.claims > div + div {border-top:1px solid #e0ebdf;padding-top:10px}
  .claims h3 {font:650 14px/1.4 system-ui;color:#183d2d}
  .claims .claim-line {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 6px}
  .claims .claim-line span {color:#193d2e;font-weight:550;font-size:13px;flex:1 1 94px}
  .claims .claim-line strong {font-size:12px;line-height:1.6;padding:1px 7px;border-radius:10px;background:#ecf0f1;color:#405565}
  .claims strong[data-status="Verified"] {background:#def4e6;color:#125537}
  .claims strong[data-status="Insufficient evidence"] {background:#fff1d8;color:#784712}
  .claims p {margin:4px 0}
  .claims small {font-size:12px}
  .claims .epa-reference {font-size:13px;line-height:1.5}
  .claims .epa-reference .claim-line span {font-weight:680;flex-basis:110px}
  .claims .epa-reference .claim-line strong {background:#fff1d4;color:#79460c}
  .claims .epa-reference p {margin:5px 0}
  .claims .epa-reference a {font-weight:600}
  .claims .epa-reference + h3 {border-top:1px solid #dce7df;padding-top:9px}
`;
