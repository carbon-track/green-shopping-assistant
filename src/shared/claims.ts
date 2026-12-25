// Public, normalized claims. The original listing text and the reviewer's private
// notes are deliberately absent from this contract.
export const reviewable = {
  recycled: 'Recycled content',
  'recycled-cotton': 'Recycled cotton',
  'recycled-polyester': 'Recycled polyester',
  'recycled-packaging': 'Recycled packaging',
  pcr: 'Post-consumer content',
  'organic-cotton': 'Organic cotton',
  'plastic-free': 'Plastic-free product',
  'plastic-free-packaging': 'Plastic-free packaging',
  'safer-choice': 'EPA Safer Choice',
  watersense: 'WaterSense',
  gots: 'GOTS certified',
  grs: 'GRS certified',
};
export const claimLabels = {
  ...reviewable, 'energy-star':'ENERGY STAR', eco:'Eco-friendly',
  biodegradable:'Biodegradable', neutral:'Carbon neutral', compostable:'Compostable',
};
export type ClaimKind = keyof typeof claimLabels;
export type ClaimSource = {
  kind: keyof typeof reviewable;
  percent?: number;
  url: string;
  tier: 'manufacturer' | 'certification';
};
export type ReviewedClaim = ClaimSource & {checkedAt: string};
export const needsShare = (kind: ClaimKind) => ['recycled','recycled-cotton','recycled-polyester','recycled-packaging','pcr','organic-cotton'].includes(kind);
export const needsCertificate = (kind: ClaimKind) => ['safer-choice','watersense','gots','grs'].includes(kind);

export function publicSource(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > 500 || /[\s\\]/.test(url)) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') && !u.hostname.endsWith('.')
      && !/(^|\.)(amazon\.com|amzn\.to|localhost|local)$|^[\d.]+$/.test(u.hostname);
  } catch { return false; }
}

export function validSource(value: unknown): value is ClaimSource {
  if (!value || typeof value !== 'object') return false;
  const {kind,percent,tier,url} = value as ClaimSource;
  return typeof kind === 'string' && Object.hasOwn(reviewable,kind) && publicSource(url)
    && (tier === 'certification' || (tier === 'manufacturer' && !needsCertificate(kind)))
    && (needsShare(kind) ? typeof percent === 'number' && percent > 0 && percent <= 100 : percent === undefined);
}

// Matching a public record never grants verified status to an ASIN.
export type Candidate = {
  kind: 'watersense' | 'safer-choice';
  name: string;
  url: string;
  snapshot: string;
  detail: string;
};
