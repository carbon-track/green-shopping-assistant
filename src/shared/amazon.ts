import { AMAZON_US } from './contracts';

type ParseFailure = 'invalid-url' | 'unsupported-marketplace' | 'not-product';

export type AmazonProductUrl =
  | { ok: true; marketplace: typeof AMAZON_US; asin: string; canonicalUrl: string }
  | { ok: false; reason: ParseFailure };

const AMAZON_US_HOSTS = new Set(['amazon.com', 'www.amazon.com']);
const ASIN_PATH = /\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i;

export function normalizeAsin(input: string): string | null {
  const asin = input.trim();
  return /^[a-z0-9]{10}$/i.test(asin) ? asin.toUpperCase() : null;
}

export function parseAmazonProductUrl(input: string): AmazonProductUrl {
  const value = input.trim();
  if (!/^https:\/\//i.test(value)) return { ok: false, reason: 'invalid-url' };

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }

  if (url.protocol !== 'https:' || url.port || url.username || url.password) {
    return { ok: false, reason: 'invalid-url' };
  }
  if (!AMAZON_US_HOSTS.has(url.hostname)) {
    return { ok: false, reason: 'unsupported-marketplace' };
  }

  const asin = url.pathname.match(ASIN_PATH)?.[1]?.toUpperCase();
  if (!asin) {
    return { ok: false, reason: 'not-product' };
  }

  return { ok: true, marketplace: AMAZON_US, asin, canonicalUrl: `https://www.amazon.com/dp/${asin}` };
}

/** The website also accepts the shortened display format used by its example cards. */
export function parseAmazonLookup(input: string): AmazonProductUrl {
  const value = input.trim();
  const asin = normalizeAsin(value);
  if (asin) return parseAmazonProductUrl(`https://www.amazon.com/dp/${asin}`);
  return parseAmazonProductUrl(/^(?:www\.)?amazon\.com\//i.test(value) ? `https://${value}` : value);
}
