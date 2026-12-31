import type { Grade } from '../../src/shared/contracts';
import { picoSvg, type Pose } from './pico-art';

const key = 'ecopick.appearance';
const styles = { balanced:'Balanced', nature:'Nature', pico:'Pico' };
export function appearance(value:unknown) {
  return value === 'nature' || value === 'balanced' ? value : 'pico';
}

const expressions:Record<Grade, Pose> = {A:'joy',B:'smile',C:'wilt',D:'worry',E:'ash'};
export function gradePose(grade:Grade, uncertain = false):Pose {
  return uncertain ? 'thinking' : expressions[grade] ?? 'thinking';
}

// Assets are local, with no image requests or references to the host page's SVG IDs.
function vector(source:string) {
  const svg = new DOMParser().parseFromString(source,'image/svg+xml').documentElement;
  svg.setAttribute('aria-hidden','true');
  return document.importNode(svg,true);
}

export function scenery() {
  const stage = document.createElement('div');
  stage.className = 'scenery';
  stage.append(vector(`<svg xmlns="http://www.w3.org/2000/svg" class="hills" viewBox="0 0 324 84" preserveAspectRatio="xMidYMax slice">
    <circle cx="48" cy="28" r="16" fill="#ffda88"/>
    <path d="M255 22q5-1 8 4 2-6 7-7M275 12q3-1 5 3 2-4 5-4" stroke="#508075" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <path fill="#b9d5ae" d="M0 44Q28 23 68 42T154 55Q194 42 225 49Q247 48 277 35T324 29V84H0Z"/>
    <path fill="#86b99c" d="M0 47Q41 33 97 62Q183 75 225 56Q268 38 324 46V84H0Z"/>
    <path fill="#4d9479" d="M0 43Q60 50 107 73L180 83Q246 55 279 58L324 44V84H0Z"/>
    <path fill="#27674f" d="M0 60Q44 52 95 70Q159 86 226 75T324 59V84H0Z"/>
    <path fill="#194d3c" d="M0 67Q52 61 94 84H0ZM225 84Q274 69 324 62V84Z
      M12 34l-5 14h3L3 61h4L0 72h24L17 61h4L14 48h3ZM29 48l-4 10h2l-5 11h14l-5-11h2ZM49 58l-6 14h12Z
      M311 27l-6 17h3l-7 13h4l-7 14h26l-7-14h4l-7-13h3ZM291 44l-5 13h2l-6 14h18l-6-14h2ZM273 55l-7 18h14Z"/>
  </svg>`));
  return stage;
}

export function picoView(scope:HTMLElement, settings:HTMLElement) {
  const label = document.createElement('label');
  label.className = 'appearance';
  const select = document.createElement('select');
  for (const [value,name] of Object.entries(styles)) select.add(new Option(name,value));
  const error = document.createElement('small');
  error.setAttribute('role','status');
  label.append('Appearance',select);
  settings.append(label,error);

  let base:Pose = 'wave';
  let timer:number|undefined;
  let revision = 0;
  let current = appearance(null);
  function render() {
    scope.dataset.appearance = current;
    select.value = current;
    const stage = scope.querySelector('.scenery');
    const working = scope.querySelector('#ai .ai-working');
    const old = scope.querySelector('.pico');
    if ((!stage && !working) || current === 'nature') {
      old?.remove();
      return;
    }
    // Never borrow a recommendation's grade for the current product.
    const score = scope.querySelector<HTMLElement>('.score[data-expression]:not(.candidate *)');
    const report = scope.querySelector('.manufacturer-report');
    const pose = working ? 'loading' : timer !== undefined ? 'saved' : (score?.dataset.expression as Pose | undefined)
      ?? (report || scope.querySelector('.epa-reference,.device-source') ? 'report' : base);
    const parent = working ?? (current === 'pico' ? score ?? report ?? scope.querySelector('.unrated') : null) ?? stage!;
    if (old?.parentElement === parent && old.getAttribute('data-pose') === pose) return;
    old?.remove();
    parent.append(vector(picoSvg(pose)));
  }
  function changed(changes:Record<string,chrome.storage.StorageChange>,area:string) {
    if (area !== 'local' || !(key in changes)) return;
    revision++;
    current = appearance(changes[key].newValue);
    render();
  }
  chrome.storage.onChanged.addListener(changed);
  void chrome.storage.local.get(key).then(data=>{
    if (!revision) { current = appearance(data[key]); render(); }
  }).catch(()=>{});
  select.onchange = async () => {
    const previous = current;
    const id = ++revision;
    current = appearance(select.value);
    error.textContent = '';
    render();
    try { await chrome.storage.local.set({[key]:current}); }
    catch {
      if (id !== revision) return;
      current = previous;
      render();
      error.textContent = 'Could not save appearance. Try again.';
    }
  };
  render();
  return {
    refresh:render,
    show(pose:Pose) {
      clearTimeout(timer);
      timer = undefined;
      base = pose;
      render();
    },
    saved() {
      clearTimeout(timer);
      timer = window.setTimeout(()=>{timer=undefined;render();},1400);
      render();
    },
    dispose() {
      clearTimeout(timer);
      chrome.storage.onChanged.removeListener?.(changed);
    },
  };
}
