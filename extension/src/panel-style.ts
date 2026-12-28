import { forest, sprout } from '../../src/shared/brand';
import leafMask from '../../public/leaf.png';

export const panelCss = `
  :host {
    all: initial;
    display: contents !important;
    direction: ltr;
    color: #1c3026;
    font: 400 14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    color-scheme: light;
    --green: ${forest};
    --line: #dce7df;
  }

  *, *::before, *::after { box-sizing: border-box; }
  button, a, summary { font: inherit; }
  button { cursor: pointer; }
  h2, h3, h4, p { margin: 0; }
  h2, h3, h4, strong { font-weight: 650; }
  a:focus-visible, button:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid #237b50; outline-offset: 3px; }

  :host([hidden]), [hidden], .message:empty, .content:empty, .listing:empty, .save:disabled { display:none!important; }
  .dock:popover-open { display:flex; position:fixed; inset:auto 0 auto auto;
    margin:0; padding:0; border:0; width:max-content; height:max-content; border-radius:16px 0 0 16px; overflow:hidden; background:var(--green);
    box-shadow:0 4px 16px #102e2633; user-select:none; }
  .trigger,.grip { display:grid; place-items:center; padding:0; border:0; height:54px; }
  .trigger { position:relative; width:56px; background:var(--green); }
  .trigger[data-unread]::after { content:''; position:absolute; top:6px; right:6px;
    width:11px; height:11px; border-radius:50%; background:#f43f46; border:1.5px solid white;
    box-shadow:0 1px 3px #092f2566; pointer-events:none; }
  .trigger:hover { background:#0d472e; }
  .side[aria-busy=true] { cursor:progress; opacity:.72; }
  .trigger:focus-visible,.grip:focus-visible { outline:2px solid #d5fdbf; outline-offset:-4px; }
  .grip { width:0; overflow:hidden; background:#0b402b; touch-action:none; cursor:grab; }
  .grip:active { cursor:grabbing; }
  .grip::before { content:''; width:14px; height:21px;
    background:radial-gradient(circle,#d8f7c4 1.45px,transparent 1.7px) 0 0/7px 7px; }
  .dock:is(:hover,:focus-within) .grip,.grip:active { width:23px; }
  @media (hover:none) { .grip { width:26px; } }
  .trigger .mark { width:28px; height:28px; background:${sprout}; }
  .trigger[data-unread] .mark { position:relative; right:1px; top:1px; }
  .side-error { width:100%; color:#79461d; }
  .mark { display:block; flex:none; pointer-events:none; mask:url("${leafMask}") center / contain no-repeat; }
  .dialog { position:fixed; inset:auto 10px auto auto; margin:0; width:min(352px,100vw - 20px);
    padding:0 15px 12px; color:#113f2c; background:#fbfef8; border:1px solid var(--line);
    border-radius:24px; box-shadow:0 10px 38px #102e262b,0 2px 6px #102e260c;
    overflow:auto; overscroll-behavior:contain; overflow-wrap:anywhere; }
  @media (prefers-reduced-motion:no-preference) {
    .grip { transition:width .14s ease-out; }
    .dock { animation:arrive .22s ease-out; }
    .trigger .mark { transition:transform .2s ease-out; }
    .trigger:hover .mark { transform:rotate(10deg) scale(1.07); }
    .dialog:popover-open { animation:unfold .22s ease-out; }
    .side svg { transition:translate .16s ease-out; }
    .side:is(:hover,:focus-visible) svg { translate:3px 0; }
    .side[aria-busy=true] svg { animation:open-details .25s ease-out both; }
    @keyframes open-details {
      0% { transform:translateX(0) }
      50% { transform:translateX(8px); opacity:.3 }
      51% { transform:translateX(-5px); opacity:0 }
      100% { transform:translateX(0); opacity:1 }
    }
    @keyframes unfold { from { opacity:0; transform:scale(.96) } }
    @keyframes arrive { from { opacity:0; transform:translateX(20px) } }
  }
  .header { position:sticky; top:0; z-index:2; display:flex; align-items:center; gap:6px;
    margin:0 -15px; padding:8px 10px 8px 18px; color:#0b402c; background:#f2faef; border-bottom:1px solid #e4efdf; }
  .profile-glance {font:650 12px/1.2 var(--rounded,system-ui);color:#155739;background:#e0f0df;
    padding:5px 9px;border-radius:16px;text-align:center}
  .profile-glance:empty {display:none}
  @media(max-width:325px) { .header .profile-glance {font-size:11px;padding:3px 4px} }
  .header .mark { background:var(--green); width:22px; height:22px; }
  h2 { flex:1; font-size:21px; font-weight:800; letter-spacing:-.75px; }
  .close,.gear { display:grid; place-items:center; width:34px; height:34px; border:0; border-radius:50%;
    color:inherit; background:none; }
  button svg {width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}
  .close:hover,.gear:hover,.gear[aria-expanded=true] { background:#e6f2e7; color:var(--green); }
  .content,.listing,.breakdown[open] { display:grid; gap:8px; }
  .listing { gap:3px; margin-top:12px; }
  .listing:empty {display:none}
  .listing:not(:empty) + .listing {margin-top:6px}
  .listing .product-name { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .content { margin-top:12px; }
  .product-name { font-size:15px; }
  .specs,.message,.comparison,.facts { color:#4a6255; font-size:13px; }
  .price { display:grid; gap:2px; }
  .footer { display:flex; align-items:center; flex-wrap:wrap; gap:10px; margin:14px -15px 0; padding:0 15px; font-size:13px;
    position:sticky;bottom:0;z-index:1;background:#fbfef8;box-shadow:0 0 0 8px #fbfef8,0 12px #fbfef8; }
  .dialog {scroll-padding:58px 0 70px}
  .dialog:has(.footer .message:not(:empty)) .footer {position:static}
  @media(max-height:480px) { .footer {position:static} }
  .side,.save {display:flex;align-items:center;justify-content:center;gap:9px;border-radius:999px;min-height:44px}
  .side {flex:1;color:white;background:var(--green);border:0;padding:9px 8px;font-weight:700;font-size:16px}
  .side:hover { background:#103e2c; }
  .save {width:44px;background:transparent;color:var(--green);border:1.5px solid currentColor}
  .save:hover { background:#edf6eb }
  .save:hover svg {fill:#d7efc0}
  .footer .message { flex-basis:100% }
  @media (max-height:760px) {
    .header {padding-block:5px}
    .dialog .scenery:has(.hills) {max-height:70px}
    .dialog .scenery img {max-width:58px;max-height:58px}
    .dialog .scenery .pico {width:74px}
    .dialog .listing,.dialog .content,.dialog .footer {margin-top:9px}
  }
  .settings { display:grid;gap:6px;padding:12px 0;border-bottom:1px solid var(--line);font-size:14px }
  .settings a {justify-self:start}
  .breakdown,.evidence {border-top:1px solid var(--line)}
  .metrics { margin: 7px 0 0; padding-left: 18px; }
  .metrics li + li { margin-top: 8px; }
  .metrics a { display: block; font-size: 13px; overflow-wrap: anywhere; }
  .excerpt { color: #455f50; font-size: 12px; overflow-wrap: anywhere; }

  .alternatives { display: grid; gap: 10px; border-top: 1px solid #d9e4d9; padding-top: 12px; }
  .alternatives h3 { font-size: 15px; }
  .candidate { display: grid; gap: 5px; padding-bottom: 10px; }
  .candidate + .candidate { border-top: 1px solid #e0e7de; padding-top: 10px; }
  .high-premium { color: #7b451f; font-weight: 600; }
  .retry { justify-self: start; padding: 9px 17px; color: #fff; background: #235b41; border: 0; border-radius: 999px; }
  .retry:hover { background: #174832; }
`;
