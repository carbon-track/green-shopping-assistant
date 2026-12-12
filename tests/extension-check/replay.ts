import './replay.css';
import '../../extension/src/background';
import '../../extension/src/content';

const variants: Record<string, string[]> = {
  ZZCLEAN001: ['Blueair','3332111100','689122023021'],
  ZZCLEAN002: ['LEVOIT','Core 400S','810043373685'],
  ZZCLEAN003: ['Midea','KJ500G-L1','074000709430'],
};
const el = (id: string) => document.getElementById(id)!;
let hold = false;
let active = 'ZZCLEAN001';
function update() {
  const [brand, model, barcode] = variants[active];
  el('productTitle').textContent = brand + ' air purifier';
  if (hold) return;
  el('asin').textContent = active;
  el('brand').textContent = brand;
  el('model').textContent = model;
  el('upc').textContent = barcode;
  el('packs').textContent = '1';
  el('removeCode').textContent = 'Hide UPC';
  el('pack').textContent = 'Two-pack';
}
const buttons = document.querySelectorAll<HTMLButtonElement>('#twister button');
for (const button of buttons) button.onclick = () => {
  active = button.dataset.asin!;
  for (const b of buttons) {
    b.setAttribute('aria-pressed', String(b === button));
    b.setAttribute('aria-checked', String(b === button));
  }
  update();
};
el('pause').onclick = () => {
  hold = !hold;
  el('pause').textContent = hold ? 'Load details' : 'Hold details';
  if (!hold) update();
};
el('removeCode').onclick = () => {
  const hide = !!el('upc').textContent;
  el('upc').textContent = hide ? '' : variants[el('asin').textContent!][2];
  el('removeCode').textContent = hide ? 'Restore UPC' : 'Hide UPC';
};
el('pack').onclick = () => {
  const multi = el('packs').textContent === '1';
  el('packs').textContent = multi ? '2' : '1';
  el('pack').textContent = multi ? 'Single unit' : 'Two-pack';
};
