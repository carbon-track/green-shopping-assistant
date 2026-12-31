import { electronics, phoneLaunchReference, type ElectronicView } from '../../src/shared/electronics';
import { scenery } from './pico';
import { categories, type Product } from '../../src/shared/products';
import { MANUFACTURER_REPORTS_V1 } from '../../src/worker/domain';

// Presentation stays in the current tab and its extension panel, separate from Product.
export interface Preview {
  title: string;
  image?: string;
  imageFallback?: string;
  report?: 'airpods-pro-3';
  electronic?:ElectronicView;
  launchReference?:ReturnType<typeof phoneLaunchReference>;
}

const selected = '#main-image-container :is(.selected, [aria-selected="true"]) img';
const primary = 'img#landingImage, img#imgBlkFront, img#ebooksImgBlkFront, img#main-image, #imgTagWrapperId img, #imageBlock img.a-dynamic-image';
const thumbnail = '#altImages :is(.a-button-selected, [aria-checked="true"], [aria-selected="true"]) img';
const otherMain = '#main-image-container img';
const gallery = [selected, primary, otherMain];
export const mainImages = [...gallery, thumbnail].join(', ');

export function imageURL(value:string) {
  // Reuse a product asset only. Do not forward query strings, user info or arbitrary URLs.
  if (!/^https:\/\/(?:m\.media-amazon\.com|images(?:-na)?\.ssl-images-amazon\.com|images\.amazon\.com)\/images\/I\/[a-z0-9_+.,%-]+\.(?:jpe?g|webp|png|avif)$/i.test(value)
      || value.length > 500 || /%(?!2b)/i.test(value)) return;
  return value;
}

function sources(img:HTMLImageElement) {
  const urls = new Set<string>();
  function add(value?:string) {
    const url = value && imageURL(value.split(/[?#]/,1)[0]);
    if (url) urls.add(url);
  }
  // Amazon may leave a placeholder in src until the selected slide loads.
  if (!img.complete || (img.naturalWidth >= 24 && img.naturalHeight >= 24)) {
    add(img.currentSrc);
    add(img.src);
  }
  add(img.dataset.src);
  const dynamic = img.dataset.aDynamicImage;
  if (dynamic && dynamic.length <= 16384) {
    try {
      for (const url of Object.keys(JSON.parse(dynamic))) add(url);
    } catch { /* A partially populated gallery can still have a high-res URL. */ }
  }
  add(img.dataset.oldHires);
  return [...urls];
}

// Amazon uses the same asset at different sizes in the main view and thumbnail rail.
function asset(url:string) {
  return url.split('/').pop()!.replace(/\.[^.]+$/,'').split('._')[0].replace(/%2b/gi,'+');
}

function visible(img:HTMLImageElement) {
  // aria-hidden is also used on visible decorative photos. Check actual visibility.
  return !img.closest('[hidden],.aok-hidden,.videoThumbnail,[aria-selected="false"]')
    && img.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
}

export function imageReader() {
  let last: {asin:string;id:string}|undefined;
  return (root:Document,asin:string)=>{
    const seen = new Set<HTMLImageElement>();
    const rail = [...root.querySelectorAll<HTMLImageElement>(thumbnail)].filter(visible).flatMap(sources);
    for (const selector of gallery) {
      for (const img of root.querySelectorAll<HTMLImageElement>(selector)) {
        if (seen.has(img)) continue;
        seen.add(img);
        if (!visible(img) || (selector === otherMain && img.parentElement?.closest('[aria-hidden="true"]'))) continue;
        const [image,...alternates] = sources(img);
        if (!image) continue;
        const id = asset(image);
        if (last && last.asin !== asin && last.id === id) continue;
        last = {asin,id};
        const imageFallback = [...alternates,...rail].find(url=>url !== image && asset(url) === id);
        return {image,imageFallback};
      }
    }
    const image = rail[0];
    if (!image || (last && last.asin !== asin && last.id === asset(image))) return;
    last = {asin,id:asset(image)};
    return {image};
  };
}

export function launchReferenceChanged(a?:Preview,b?:Preview) {
  return a?.launchReference?.name!==b?.launchReference?.name || a?.launchReference?.model!==b?.launchReference?.model || a?.launchReference?.used!==b?.launchReference?.used;
}

export function previewChanged(a?:Preview,b?:Preview) {
  return a?.title !== b?.title || a?.image !== b?.image || a?.imageFallback !== b?.imageFallback || launchReferenceChanged(a,b);
}

export function listingPreview(raw:string, product?:Product, photo?:Pick<Preview,'image'|'imageFallback'>, rows:[string,string][]=[]): Preview {
  const title = raw.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim();
  const report = product?.category === 'headphones' && product.brand.toLowerCase() === 'apple'
    && product.model.toUpperCase() === MANUFACTURER_REPORTS_V1.airpods.model
    && /^(?:apple )?airpods pro 3\b/i.test(title)
    && !/\b(?:refurbished|renewed|replacement|bundle|used|pre-owned|multipack|pack of|pro [124]|max)\b/i.test(title);
  const electronic = product && electronics(product,title,rows,report);
  const launchReference = product && electronic?.missing && !electronic.conflict ? phoneLaunchReference(product,title,rows) : undefined;
  return electronic?.airPodsReport ? {title:'Apple AirPods Pro 3',...photo,report:'airpods-pro-3',electronic} : {title:title.slice(0,220),...photo,electronic,launchReference};
}

export function productHeader(preview:Preview,asin:string,p?:Product) {
  const header = document.createElement('div');
  header.className = 'product-header';
  const stage = scenery();
  header.append(stage);
  const url = preview.image && imageURL(preview.image);
  if (url) {
    const img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    const fallback = preview.imageFallback && imageURL(preview.imageFallback);
    img.onerror = () => {
      if (fallback && img.src !== fallback) img.src = fallback;
      else img.remove();
    };
    img.src = url;
    stage.append(img);
  }
  const body = document.createElement('div');
  const title = document.createElement('h3');
  title.className = 'product-name';
  title.textContent = preview.title;
  title.title = preview.title;
  const model = document.createElement('small');
  const brand = p && !preview.title.toLowerCase().includes(p.brand.toLowerCase()) ? p.brand : '';
  model.textContent = p ? [categories[p.category],brand,p.model].filter(Boolean).join(' · ') : 'Amazon.com';
  const id = document.createElement('small');
  id.textContent = asin + ' · Unverified listing';
  body.append(title,model,id);
  header.append(body);
  return header;
}

export function appleReport(full:boolean) {
  const report = MANUFACTURER_REPORTS_V1.airpods;
  const card = document.createElement('div');
  card.className = 'manufacturer-report';
  const facts = document.createElement('div');
  facts.setAttribute('aria-live','polite');
  const tabs = document.createElement('span');
  tabs.className = 'report-tabs';
  const values = [
    ['Materials',report.recycled+'%','Recycled content'],
    ['Footprint',report.carbon+' kg CO₂e','Carbon footprint'],
  ];
  for (const [tab,value,label] of values) {
    const column = document.createElement('div');
    const amount = document.createElement('strong');
    amount.textContent = value;
    column.append(amount,label);
    if (tab === 'Materials') {
      const bar = document.createElement('span');
      bar.className = 'recycled-bar';
      const fill = document.createElement('i');
      fill.style.width = report.recycled + '%';
      bar.append(fill);
      column.append(bar);
    }
    column.dataset.metric = tab;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tab;
    button.setAttribute('aria-pressed',String(tab==='Materials'));
    button.onclick = () => {
      card.dataset.active = tab;
      for (const other of tabs.children) other.setAttribute('aria-pressed',String(other===button));
    };
    tabs.append(button);
    facts.append(column);
  }
  const link = document.createElement('a');
  link.href = report.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Apple environmental report';
  const source = document.createElement('span');
  source.className = 'report-source';
  source.append(link,' · '+report.date);
  card.dataset.active = 'Materials';
  card.append(facts,tabs,source);
  if (full) {
    const info = document.createElement('p');
    info.textContent = 'US model at launch. Recycled content is by device weight. Apple’s estimated life-cycle footprint includes the box and accessories.';
    card.append(info);
  }
  return card;
}

export const previewCss = `
  .product-header {display:flex;gap:11px;align-items:center;min-width:0;overflow-wrap:anywhere}
  .product-header img {width:58px;height:58px;object-fit:contain;flex:none;border-radius:9px;background:white;border:1px solid #e6ece6;padding:3px}
  .product-header div {min-width:0}
  .product-header .product-name {font-size:15px;line-height:1.32;margin:0 0 4px;color:#142f23}
  .product-header small {display:block;color:#53685c;font:12px/1.45 system-ui}
  .manufacturer-report {background:#eef6ed;color:#174832;padding:12px;border-radius:12px;font:11px/1.45 system-ui;margin-bottom:8px}
  .manufacturer-report > div {display:grid;grid-template-columns:1fr 1.08fr;margin-bottom:9px;gap:8px}
  .manufacturer-report > div > div + div {border-left:1px solid #ccdece;padding-left:10px}
  .manufacturer-report strong {display:block;font:680 18px/1.4 system-ui;letter-spacing:-.4px}
  .manufacturer-report a {font-weight:600}
  .manufacturer-report p {margin-top:8px;font-size:12px}
  #item:has(.product-header) {order:-1}
  #item .product-name {display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
`;
