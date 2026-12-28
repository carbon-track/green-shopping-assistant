// Shared by the closed shadow root, side panel and saved products page.
const symbol = (path:string) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#145739" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

const external = symbol('M14 4h6v6m0-6-9 9m-1-8H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4');
const picker = symbol('m7 10 5-5 5 5M7 14l5 5 5-5');
const note = symbol('M9 17h6M10 21h4M9 14c0-2-3-3-3-6a6 6 0 1 1 12 0c0 3-3 4-3 6');
const cloud = symbol('M7 18a5 5 0 0 1-.6-10 6 6 0 0 1 11.4 2A4 4 0 0 1 18 18H7Z');
const settings = symbol('M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0');

export const controlsCss = `
  :is(button,a,input,select,summary):focus-visible {outline:2px solid #207549;outline-offset:3px}
  a[href] {text-decoration:none;color:#125738;font-weight:650;line-height:1.5;
    border-radius:6px;overflow-wrap:anywhere}
  a[href]:hover {background:#e3f3de;color:#073e28;box-shadow:0 0 0 3px #e3f3de}
  a[target="_blank"]::after {content:"";display:inline-block;vertical-align:-.16em;width:1.1em;height:1.1em;
    margin-left:4px;background:${external} center/contain no-repeat}
  details {min-width:0;color:#375344;font:400 14px/1.5 var(--rounded,system-ui)}
  details > summary {display:flex;align-items:center;gap:10px;list-style:none;min-height:46px;padding:7px 0;
    font:700 15px/1.35 var(--rounded,system-ui);color:#163e2d;cursor:pointer;border-radius:12px}
  summary::-webkit-details-marker {display:none}
  details > summary::after {content:"";flex:0 0 28px;height:28px;margin-left:auto;border-radius:50%;
    background:linear-gradient(currentColor 0 0) center/12px 2px no-repeat,
      linear-gradient(currentColor 0 0) center/2px 12px no-repeat #e0f1dc;color:#145739}
  details > summary:hover::after {background-color:#c9eab9}
  details[open] > summary::after {color:white;background-color:#145739;background-size:12px 2px,2px 0}
  details[open] > summary {color:#145739}
  #settings summary::before,.device-tip::before,#cloud:not(:empty)::before {
    content:"";width:20px;height:20px;flex:none;background:center/contain no-repeat}
  #settings summary::before {background-image:${settings}}
  #cloud:not(:empty)::before {background-image:${cloud};float:left;margin-right:8px}
  .device-tip::before {background-image:${note}}
  label:has(input[type=checkbox]) {display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer;
    color:#234734;font:550 14px/1.4 var(--rounded,system-ui)}
  input[type=checkbox] {appearance:none;flex:0 0 42px;width:42px;height:24px;box-sizing:border-box;margin:0;
    border:1px solid #849c8b;border-radius:999px;background:#bdcdc0;padding:2px;cursor:pointer}
  input[type=checkbox]::before {content:"";display:block;width:18px;height:18px;background:white;
    box-shadow:0 1px 3px #103d2944;border-radius:50%}
  input[type=checkbox]:checked {background:#14623f;border-color:#14623f}
  input[type=checkbox]:checked::before {transform:translateX(18px)}
  input[type=checkbox]:disabled {opacity:.5;cursor:default}
  label:has(input[type=checkbox]) input {order:1;margin-left:auto}
  .appearance {display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
    color:#234734;font:600 14px/1.4 var(--rounded,system-ui)}
  .appearance + small:empty {display:none}
  select {appearance:none;min-width:0;max-width:100%;border:1px solid #bdd5c2;border-radius:999px;
    background:white ${picker} right 11px center/16px no-repeat;color:#145739;
    font:650 14px/1.4 var(--rounded,system-ui);padding:8px 36px 8px 14px;cursor:pointer}
  select:hover {border-color:#57906c}
  @media(prefers-reduced-motion:no-preference) {
    input[type=checkbox],details > summary::after {transition:background-color .18s,background-size .18s}
    input[type=checkbox]::before {transition:transform .18s ease-out}
    details[open] > :not(summary) {animation:reveal-content .18s ease-out}
    @keyframes reveal-content {from {opacity:0;transform:translateY(-3px)}}
  }
  @media(forced-colors:active) {
    input[type=checkbox],select {appearance:auto;background-image:none}
    input[type=checkbox]::before {display:none}
    details > summary::after {forced-color-adjust:none}
    a[href] {text-decoration:underline}
  }
`;
