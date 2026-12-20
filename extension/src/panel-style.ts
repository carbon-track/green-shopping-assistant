export const panelCss = `
  :host {
    all: initial;
    display: block;
    direction: ltr;
    color: #1c3026;
    font: 400 14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    margin-block: 6px 8px;
  }

  *, *::before, *::after { box-sizing: border-box; }
  button, a, summary { font: inherit; }
  a { color: #235b41; text-underline-offset: 3px; }
  a:hover { text-decoration-thickness: 2px; }
  button { cursor: pointer; }
  h2, h3, h4, p { margin: 0; }
  h2, h3, h4, strong { font-weight: 650; }
  a:focus-visible, button:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid #237b50; outline-offset: 3px; }

  .trigger {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
    padding: 4px 10px;
    color: #174832;
    background: #f3f8f3;
    border: 1px solid #ccdcd0;
    border-radius: 4px;
    font-weight: 650;
  }
  .trigger:hover { background: #e5efe7; }
  .mark { width: 13px; height: 13px; border-radius: 10px 0 10px 0; background: #377654; }
  .chevron { width: 6px; height: 6px; margin: 0 2px 3px 3px; border: solid #377654; border-width: 0 1px 1px 0; transform: rotate(45deg); }
  .trigger[aria-expanded="true"] .chevron { margin-top: 4px; transform: rotate(225deg); }

  .dialog {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 0;
    color: inherit;
    background: #fcfdf9;
    border: 1px solid #ccdcd0;
    border-radius: 8px;
    box-shadow: 0 12px 35px #18342726;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 15px 10px 18px;
    background: #edf4eb;
    border-bottom: 1px solid #d9e4d9;
  }
  h2 { color: #174832; font-size: 17px; }
  .close { width: 30px; height: 30px; padding: 0; border: 0; border-radius: 4px; background: transparent; color: #234635; font-size: 23px; line-height: 1; }
  .close:hover { background: #dbe9dc; }
  .content { display: grid; gap: 9px; padding: 14px 18px; }
  .listing { overflow-wrap: anywhere; }
  .content:empty, .message:empty { display: none; }
  .content:not(:empty) + .listing { border-top: 1px solid #e0e7de; }
  .retry:disabled { display: none; }
  .product-name { font-size: 16px; }
  .rating { display: grid; gap: 2px; }
  .grade { color: #174832; font-size: 15px; }
  .specs, .message, .comparison { color: #455f50; }
  .specs, .comparison, .high-premium, .footer { font-size: 13px; }
  .price { display: grid; gap: 2px; }
  .footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 18px; border-top: 1px solid #e0e7de; }
  .preference { display: inline-flex; align-items: center; gap: 7px; }
  .preference input { margin: 0; width: 15px; height: 15px; accent-color: #235b41; }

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
