import { COPY_PAPER, type ProductHints } from '../../src/shared/contracts';

const ASIN = /^[A-Z0-9]{10}$/;
const PAPER_TITLE = /\b(?:copy|multipurpose|multi-purpose|printer|printing) paper\b/i;
const EXCLUDED_PAPER = /\b(?:photo paper|card ?stock|construction paper|colored paper|glossy)\b/i;
const MULTIPACK = /\b(?:[2-9]|\d{2,})[\s-]*(?:reams?|packs?|cases?|boxes)\b|\b(?:pack|case|box)\s+of\s+(?:[2-9]|\d{2,})\b/i;

const selectedVariant = [
  '[id*="twister" i] [aria-checked="true"][data-asin]',
  '[id*="twister" i] [aria-selected="true"][data-asin]',
  '[id*="twister" i] .swatchSelect[data-asin]',
  '[id*="twister" i] .swatchSelect [data-asin]',
].join(', ');

export interface VariantSignals {
  pathAsin: string;
  selectedAsin: string | null;
}

export interface ActiveVariant extends VariantSignals {
  asin: string;
}

export function resolveVariant(previous: ActiveVariant | null, signals: VariantSignals): ActiveVariant {
  const { pathAsin, selectedAsin } = signals;
  if (!previous) return { ...signals, asin: selectedAsin ?? pathAsin };
  const lastSelection = selectedAsin ?? previous.selectedAsin;
  if (pathAsin !== previous.pathAsin) return { pathAsin, selectedAsin: lastSelection, asin: pathAsin };
  if (selectedAsin && selectedAsin !== previous.selectedAsin) return { ...signals, asin: selectedAsin };
  return { pathAsin, selectedAsin: lastSelection, asin: previous.asin };
}

export function readSelectedVariant(root: Document): string | null {
  const identities = new Set(
    [...root.querySelectorAll(selectedVariant)]
      .map(element => element.getAttribute('data-asin')?.toUpperCase())
      .filter((asin): asin is string => asin !== undefined && ASIN.test(asin)),
  );
  return identities.size === 1 ? [...identities][0] : null;
}

export function readPaperHints(root: Document, asin: string): ProductHints | undefined {
  const preview = root.querySelector('[id*="twister" i] [data-asin]:hover');
  if (preview && preview.getAttribute('data-asin')?.toUpperCase() !== asin) return undefined;

  const rows = root.querySelectorAll([
    '#productOverview_feature_div tr',
    '#productDetails_techSpec_section_1 tr',
    '#productDetails_detailBullets_sections1 tr',
    '#detailBullets_feature_div li',
  ].join(', '));
  const attributes = new Map<string, string>();
  for (const row of rows) {
    const parts = row.querySelectorAll('th, td, .a-text-bold + span');
    const label = row.querySelector('th, .a-text-bold') ?? parts[0];
    const value = label?.nextElementSibling ?? parts[1];
    if (label?.textContent && value?.textContent) {
      const key = label.textContent.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
      attributes.set(key, value.textContent.trim());
    }
  }

  // The public product-details ASIN ties the details to the chosen listing.
  if (attributes.get('asin')?.toUpperCase() !== asin) return undefined;
  const title = root.querySelector('#productTitle')?.textContent ?? '';
  return parsePaperHints(title, attributes);
}

export function parsePaperHints(title: string, attributes: ReadonlyMap<string, string>): ProductHints | undefined {
  const type = attributes.get('paper type') ?? attributes.get('item type name') ?? '';
  if (EXCLUDED_PAPER.test(`${type} ${title}`)) return { category: 'other' };
  if (!PAPER_TITLE.test(`${type} ${title}`)) return undefined;

  const color = attributes.get('color');
  if (color && !/\bwhite\b/i.test(color)) return { category: 'other' };
  if (!color && !/\bwhite\b/i.test(title)) return undefined;

  const size = attributes.get('sheet size') ?? attributes.get('paper size') ?? attributes.get('size') ?? title;
  const letter = /\b(?:us\s+)?letter\b|\b8\.5\s*["″]?\s*[x×]\s*11(?:\.0)?\b/i.test(size);
  const differentSize = /\b(?:a3|a4|legal|tabloid)\b|\b8\.5\s*["″]?\s*[x×]\s*14(?:\.0)?\b/i.test(size);
  if (differentSize) return letter ? undefined : { category: 'other' };
  if (!letter) return undefined;

  const weightLb = Number((attributes.get('paper weight') ?? attributes.get('basis weight') ?? title)
    .match(/\b(\d{1,3}(?:\.\d+)?)\s*(?:lb|pound)s?\b/i)?.[1]);
  const brightnessValue = attributes.get('brightness rating') ?? attributes.get('brightness');
  const brightness = brightnessValue
    ? Number(brightnessValue.match(/^\s*(\d{1,3})(?:\s+bright(?:ness)?)?\s*$/i)?.[1])
    : Number(title.match(/\b(\d{1,3})\s+bright(?:ness)?\b/i)?.[1]);
  const countValue = attributes.get('sheet count') ?? attributes.get('number of sheets');
  const titleCounts = [...title.matchAll(/\b(\d{1,3}(?:,\d{3})+|\d+)\s+sheets?\b/gi)];
  const count = countValue?.match(/^\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\s+sheets?)?\s*$/i)?.[1]
    ?? (titleCounts.length === 1 && !MULTIPACK.test(title) ? titleCounts[0][1] : undefined);
  const sheetCount = Number(count?.replaceAll(',', ''));

  if (weightLb > 0 && brightness >= 92 && Number.isSafeInteger(sheetCount) && sheetCount > 0 && sheetCount % 500 === 0) {
    return { category: COPY_PAPER, specs: { size: 'letter', weightLb, brightness, sheetCount } };
  }
  return { category: COPY_PAPER };
}
