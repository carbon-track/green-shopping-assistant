export const panelCss = `
  :host {
    all: initial;
    display: contents !important;
    direction: ltr;
    color: #1c3026;
    font: 400 14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    color-scheme: light;
    --green: #145739;
    --line: #dce7df;
  }

  *, *::before, *::after { box-sizing: border-box; }
  button, a, summary { font: inherit; }
  a { color: #235b41; text-underline-offset: 3px; }
  a:hover { text-decoration-thickness: 2px; }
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
  .trigger .mark { width:24px; height:24px; border-radius:20px 2px 20px 2px; }
  .trigger .mark::after { width:20px; }
  .side-error { width:100%; color:#79461d; }
  .mark { display:inline-block; position:relative; width:19px; height:19px; background:#cef498;
    border-radius:16px 2px 16px 2px; transform:rotate(-6deg); }
  .mark::after { content:''; position:absolute; bottom:1px; left:0; width:16px; height:2px;
    background:var(--green); transform-origin:left; transform:rotate(-45deg); }
  .dialog { position:fixed; inset:auto 10px auto auto; margin:0; width:min(324px,100vw - 20px);
    padding:0 15px 12px; color:inherit; background:white; border:1px solid var(--line);
    border-radius:13px; box-shadow:0 10px 38px #102e262b,0 2px 6px #102e260c;
    overflow:auto; overscroll-behavior:contain; overflow-wrap:anywhere; }
  @media (prefers-reduced-motion:no-preference) {
    .grip { transition:width .14s ease-out; }
    .dock { animation:arrive .22s ease-out; }
    .trigger .mark { transition:transform .2s ease-out; }
    .trigger:hover .mark { transform:rotate(6deg) scale(1.08); }
    .dialog:popover-open { animation:unfold .22s ease-out; }
    @keyframes unfold { from { opacity:0; transform:scale(.96) } }
    @keyframes arrive { from { opacity:0; transform:translateX(20px) } }
  }
  .header { position:sticky; top:0; z-index:1; display:flex; align-items:center; gap:5px;
    margin:0 -15px; padding:8px 9px 8px 15px; background:white; border-bottom:1px solid var(--line); }
  .header .mark { background:var(--green); width:16px; height:16px; }
  .header .mark::after { background:white; width:13px; }
  h2 { flex:1; color:#174832; font-size:18px; letter-spacing:-.45px; }
  .close,.gear { display:grid; place-items:center; width:30px; height:30px; border:0; border-radius:8px;
    color:#476353; background:none; font:400 23px/1 system-ui; }
  .gear { font-size:18px; }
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
  .footer { display:flex; align-items:center; flex-wrap:wrap; gap:10px; margin-top:14px; font-size:13px; }
  .side { flex:1; color:white; background:var(--green); border:0; border-radius:10px;
    padding:11px 5px; font-weight:650; font-size:13px; }
  .side::before { content:''; display:inline-block; width:16px; height:13px; margin-right:8px;
    border:1.5px solid currentColor; border-radius:3px; vertical-align:-1px; box-shadow:inset -4px 0 currentColor; }
  .side:hover { background:#103e2c; }
  .save { padding:10px 13px; background:white; color:var(--green); border:1px solid #bbd4c4; border-radius:10px; font-weight:600; }
  .save:hover { background:#edf6eb }
  .footer .message { flex-basis:100% }
  @media (max-height:760px) {
    .dialog .scenery:has(.hills) {max-height:70px}
    .dialog .scenery img {max-width:58px;max-height:58px}
    .dialog .scenery .pico {width:74px}
    .dialog .listing,.dialog .content,.dialog .footer {margin-top:9px}
  }
  summary { color:var(--green); cursor:pointer; font-weight:600; }
  .settings { padding:0 0 10px; border-bottom:1px solid var(--line); font-size:13px; }
  .preference { display:flex; align-items:center; gap:7px; margin:10px 0; }
  .preference input { margin:0; width:15px; height:15px; accent-color:#235b41; }
  .breakdown > summary { padding:4px 0; }
  .evidence { padding: 7px 0; }
  .evidence summary { cursor: pointer; color: #235b41; }
  .metrics { margin: 7px 0 0; padding-left: 18px; }
  .metrics li + li { margin-top: 8px; }
  .metrics a { display: block; font-size: 13px; overflow-wrap: anywhere; }
  .excerpt { color: #455f50; font-size: 12px; overflow-wrap: anywhere; }

  .alternatives { display: grid; gap: 10px; border-top: 1px solid #d9e4d9; padding-top: 12px; }
  .alternatives h3 { font-size: 15px; }
  .candidate { display: grid; gap: 5px; padding-bottom: 10px; }
  .candidate + .candidate { border-top: 1px solid #e0e7de; padding-top: 10px; }
  .high-premium { color: #7b451f; font-weight: 600; }
  .retry { justify-self: start; padding: 5px 12px; color: #fff; background: #235b41; border: 0; border-radius: 4px; }
  .retry:hover { background: #174832; }
`;
