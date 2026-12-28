import './queue.css';
import { controlsCss } from './controls';
import { disclosure, displayReceipt, upload } from './cloud';
import { categories, describeProduct } from './discovery';
import { AUTO_SAVE, PREFIX, validProduct, type Pending } from './records';

const controls = new CSSStyleSheet();
controls.replaceSync(controlsCss);
document.adoptedStyleSheets = [...document.adoptedStyleSheets,controls];

const auto = document.querySelector<HTMLInputElement>('#auto')!;
const filter = document.querySelector<HTMLSelectElement>('#category')!;
const search = document.querySelector<HTMLInputElement>('#search')!;
const download = document.querySelector<HTMLButtonElement>('#export')!;
const list = document.querySelector('#items')!;
const status = document.querySelector('#status')!;
for (const [key, label] of Object.entries(categories)) filter.add(new Option(label, key));
let products: Pending[] = [];

function visible() {
  const query = search.value.trim().toLowerCase();
  return products.filter(p => (!filter.value || filter.value === p.category)
    && [p.brand, p.model, p.asin, p.barcode].some(s => s.toLowerCase().includes(query)));
}

function render() {
  const rows = visible();
  download.disabled = !rows.length;
  status.textContent = !products.length ? 'Open EcoPick on a supported Amazon.com product to save it here.'
    : rows.length + (rows.length === 1 ? ' product' : ' products');
  list.replaceChildren();
  for (const product of rows) {
    const {asin, category, brand, model, barcode, savedAt} = product;
    const card = document.createElement('article');
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + asin);
    remove.onclick = () => {
      if (confirm('Remove ' + asin + ' from this device?')) void chrome.storage.local.remove(PREFIX + asin).catch(failed);
    };
    const meta = document.createElement('small');
    meta.textContent = categories[category] + ' · ' + new Date(savedAt).toLocaleDateString();
    const title = document.createElement('h2');
    const link = document.createElement('a');
    link.textContent = [brand,model].filter(Boolean).join(' ') || categories[category];
    link.href = 'https://www.amazon.com/dp/' + asin;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    title.append(link);
    const ids = document.createElement('p');
    ids.textContent = [asin, barcode].filter(Boolean).join(' · ');
    card.append(remove,meta,title,ids,describeProduct(product).join(' · '));
    if (!chrome.extension.inIncognitoContext) {
      const submit = document.createElement('button');
      submit.textContent = 'Submit for cloud review';
      const receipt = document.createElement('p');
      receipt.setAttribute('role','status');
      submit.onclick = async () => {
        if (!confirm(disclosure)) return;
        submit.disabled = true;
        try { displayReceipt(receipt,await upload(product)); }
        catch { receipt.textContent = 'Upload not confirmed. Retry when connected.'; submit.disabled = false; }
      };
      card.append(receipt,submit);
    }
    list.append(card);
  }
}

function failed() { status.textContent = 'Could not access local storage. Reload to retry.'; }

async function refresh() {
  const data = await chrome.storage.local.get(null);
  auto.checked = data[AUTO_SAVE] === true;
  auto.disabled = false;
  products = Object.entries(data).filter(([key,p]) => validProduct(p) && key === PREFIX + p.asin)
    .map(([,p]) => p as Pending).sort((a,b) => b.savedAt.localeCompare(a.savedAt));
  render();
}

filter.onchange = search.oninput = render;
auto.onchange = () => {
  void chrome.storage.local.set({[AUTO_SAVE]: auto.checked}).catch(() => {
    auto.checked = !auto.checked;
    failed();
  });
};
download.onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(visible(), null, 2)], {type:'application/json'}));
  link.download = 'ecopick-pending.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some(k => k === AUTO_SAVE || k.startsWith(PREFIX))) void refresh().catch(failed);
});
void refresh().catch(failed);
