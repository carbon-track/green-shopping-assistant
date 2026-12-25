import { assessClaims, claimTitle, type Claim, type ClaimContext } from './claims';
import { CLAIM_REVIEW_V1 } from '../../src/worker/domain';

export function renderClaims(host: HTMLElement, claims: Claim[], context: ClaimContext, full = false) {
  host.replaceChildren();
  if (!claims.length) return;
  const title = document.createElement('h3');
  title.textContent = 'Environmental claims';
  host.append(title);
  const checks = assessClaims(claims,context);
  for (const {claim,status,reason,source} of full ? checks : checks.slice(0,3)) {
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
        const link = document.createElement('a');
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = source.label + ' ↗';
        row.append(link,' · ' + source.date);
      }
    }
    host.append(row);
  }
  if (!full && checks.length > 3) host.append('+' + (checks.length-3) + ' more in side panel');
  if (full) {
    const rule = document.createElement('small');
    rule.textContent = 'Claim check ' + CLAIM_REVIEW_V1.version + ' · Separate from the score';
    host.append(rule);
  }
}

export const claimCss = `
  .claims:empty {display:none}
  .claims {display:grid;gap:9px;font:400 12px/1.42 system-ui;color:#4a6255;overflow-wrap:anywhere}
  .dialog .claims {margin-top:13px;border-top:1px solid #dce7df;padding-top:10px}
  section.claims {padding:15px;background:white;border:1px solid #dfe8df;border-radius:16px}
  .claims h3 {font:650 14px/1.4 system-ui;color:#183d2d}
  .claims .claim-line {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 6px}
  .claims .claim-line span {color:#193d2e;font-weight:550;font-size:13px;flex:1 1 94px}
  .claims .claim-line strong {font-size:11px;line-height:1.6;padding:1px 7px;border-radius:6px;background:#ecf0f1;color:#405565}
  .claims strong[data-status="Verified"] {background:#def4e6;color:#125537}
  .claims strong[data-status="Insufficient evidence"] {background:#fff1d8;color:#784712}
  .claims p {margin:4px 0}
  .claims small {font-size:11px}
`;
