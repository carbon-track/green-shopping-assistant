import { controlsCss } from './controls';
import meadow from './meadow.webp';
import sunset from './sunset.webp';

export const picoCss = controlsCss + `
.scenery {position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;gap:12px;
  overflow:hidden;width:100%;height:84px;border-radius:12px;background:linear-gradient(#e2f4ee,#f8f5cf)}
.hills {position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.product-header:has(.hills) {display:grid;gap:9px}
.product-header .scenery img {width:68px;height:68px;border:0;border-radius:15px;box-shadow:0 3px 10px #1238251f;padding:4px}
.pico {width:86px;height:auto;flex:none;overflow:visible;pointer-events:none;transform-origin:50% 90%}

[data-appearance=nature] .scenery:not(:has(img)) {height:50px}
[data-appearance=pico] {
  --field:url("${meadow}");
  --evening:url("${sunset}");
  --gutter:15px;
  --ink:#083d28;
  --rounded:ui-rounded,"SF Pro Rounded",system-ui,sans-serif;
  font-family:var(--rounded);
  color:var(--ink);
}
[data-appearance=pico] .product-header {display:flex;gap:12px}
[data-appearance=pico] .product-header .product-name {font:750 17px/1.2 var(--rounded);letter-spacing:-.35px;color:var(--ink)}
[data-appearance=pico] .hills {display:none}
[data-appearance=pico] .scenery {width:auto;height:auto;background:none;flex:none;gap:0}
[data-appearance=pico] .scenery:not(:has(.pico,img)) {display:none}
[data-appearance=pico] .scenery img {width:64px;height:64px;border:0;box-shadow:none;mix-blend-mode:multiply;padding:0}
[data-appearance=pico] .scenery:has(img) + div {padding-left:12px;border-left:1px solid #c9e1cd}
[data-appearance=pico] .scenery:has(.pico) {flex-direction:column;max-height:none}
[data-appearance=pico] .unrated:has(.pico) {display:flex;align-items:center;justify-content:space-between;gap:5px;
  background:#eff7e9;padding:8px 10px 8px 14px;border-radius:14px;color:#23452d;line-height:1.45}

.score[data-grade=D] {--tone:#b34031;background:#fff0e9;color:#823629}
.score[data-grade=E] {--tone:#323944;background:#eff0f3;color:#323944}
.score[data-expression=thinking] {--tone:#46605a;background:#eef4f1;color:#314e45}

/* Only the current result has Pico. Secondary indicators and recommendations stay compact. */
.score:has(.pico),.manufacturer-report:has(.pico)>div {
  --scene:var(--field);
  margin-inline:calc(-1 * var(--gutter));background:#edf9ee var(--scene) center bottom/100% 100% no-repeat;
  border-radius:48% 52% 39% 61% / 7px 9px 9px 7px;min-height:152px;color:var(--ink);
}
.score:is([data-grade=C],[data-grade=D],[data-grade=E]):has(.pico):not([data-expression=thinking]) {
  --scene:var(--evening);background-color:#fff2dd;
}
[data-appearance=pico] .score:has(.pico) {
  display:grid;grid-template-columns:auto minmax(0,1fr) 38%;grid-template-rows:1fr auto 1fr;
  align-items:center;gap:5px 9px;padding:18px 8px 24px 19px;
}
.score:has(.pico)>div {display:contents}
.score:has(.pico)>div>span {grid-area:1/1/2/3;align-self:end;font:750 15px/1.15 var(--rounded);letter-spacing:-.25px}
.score:has(.pico) .letter {grid-area:2/1;width:46px;height:46px;font:800 31px/1 var(--rounded);border-radius:13px}
.score:has(.pico)>div>strong {grid-area:2/2;font:800 34px/1.1 var(--rounded);letter-spacing:-1px}
.score:has(.pico)>div>strong span {font:600 15px var(--rounded);white-space:nowrap;margin-left:4px}
.score:has(.pico)>div>small {grid-area:3/1/4/3;align-self:start;font:550 12px/1.3 var(--rounded)}
.score .pico {grid-area:1/3/4/4;align-self:end;margin-bottom:-17px;width:100%;max-width:150px;justify-self:center}
.score:has(.pico)[data-expression=thinking]>div>strong {font-size:23px}
.manufacturer-report:has(.pico) {display:grid;grid-template-columns:minmax(0,1fr);padding:0;background:none;
  font:13px/1.45 var(--rounded);color:var(--ink)}
.manufacturer-report:has(.pico)>div {grid-area:1/1;grid-template-columns:56% 1fr;align-items:center;
  padding:14px 0 27px 22px;margin-bottom:0}
.manufacturer-report:has(.pico)>div>div {font:700 15px/1.3 var(--rounded);padding:0;border:0}
.manufacturer-report .pico {grid-area:1/1;justify-self:end;align-self:end;width:44%;max-width:150px;margin:0 -6px 8px 0}
.manufacturer-report:has(.pico) strong {font:850 48px/1.1 var(--rounded);letter-spacing:-2px}
.manufacturer-report:has(.pico) [data-metric=Footprint] strong {font-size:29px;letter-spacing:-1px}
.manufacturer-report:has(.pico) .recycled-bar {display:none}
.report-tabs {display:none}
.manufacturer-report:has(.pico) .report-tabs {display:flex;background:#e5f3dd;border-radius:999px;margin:10px 0}
.manufacturer-report .report-tabs button {background:none;border:0;flex:1;border-radius:999px;padding:8px 4px;
  color:#174832;font:700 14px var(--rounded);cursor:pointer}
.manufacturer-report .report-tabs button:hover {background:#d5ebcb}
.manufacturer-report .report-tabs button[aria-pressed=true] {background:#125638;color:white}
.manufacturer-report[data-active=Materials]:has(.pico) [data-metric=Footprint],
.manufacturer-report[data-active=Footprint]:has(.pico) [data-metric=Materials] {display:none}
.manufacturer-report:has(.pico) + .electronics .device-source {padding-top:9px;border-top:1px solid #cbe0ce}
@media(max-height:760px) {
  .dialog .manufacturer-report:has(.pico) {margin-bottom:5px;font-size:12px}
  .dialog .manufacturer-report:has(.pico)>div {min-height:112px;padding-block:10px 21px}
  .dialog .manufacturer-report:has(.pico) strong {font-size:42px}
  .dialog .manufacturer-report:has(.pico) + .electronics .device-source {padding-top:5px}
  .dialog .manufacturer-report .pico {max-width:115px;margin-bottom:4px}
  .dialog .score:has(.pico) {min-height:120px}
  .dialog .score .pico {max-width:113px}
  .dialog .manufacturer-report:has(.pico) .report-tabs {margin:6px 0}
}
@media(max-width:310px) {
  [data-appearance=pico] .score:has(.pico) {grid-template-columns:auto minmax(0,1fr) 29%;padding-left:12px}
  .score:has(.pico)>div>strong {font-size:23px}
  .score:has(.pico) .letter {width:34px;height:36px;font-size:24px}
  .manufacturer-report:has(.pico) [data-metric=Footprint] strong {font-size:21px}
}
.recycled-bar {display:block;height:5px;border-radius:4px;margin-top:6px;background:#d5e6d2;overflow:hidden}
.recycled-bar i {display:block;height:100%;background:#438456;border-radius:4px;transform-origin:left}
@media(prefers-reduced-motion:no-preference) {
  .pico {animation:pico-enter .42s ease-out}
  .pico-leaf {transform-origin:54px 33px;animation:pico-wave .65s ease-out}
  .pico[data-pose=saved],.pico[data-pose=joy] {animation:pico-jump .56s ease}
  .pico[data-pose=loading] .pico-dots {animation:pico-dots .7s ease-in-out 3 alternate}
  .manufacturer-report:has(.pico) [data-metric] {animation:pico-enter .24s ease-out}
  .manufacturer-report[data-active=Footprint] .pico-leaf {animation-name:pico-turn}
  @keyframes pico-turn {45% {transform:rotate(-16deg)}}
  .recycled-bar i {animation:pico-grow .45s ease-out}
  .scenery img {animation:pico-enter .32s ease-out}
  .score .letter {animation:pico-enter .3s ease-out}
  @keyframes pico-enter {from {opacity:0;transform:translateY(5px) scale(.95)}}
  @keyframes pico-wave {30% {transform:rotate(-10deg)} 65% {transform:rotate(6deg)}}
  @keyframes pico-jump {25% {transform:scale(1.04,.94)} 55% {transform:translateY(-5px) rotate(-6deg)}}
  @keyframes pico-dots {to {opacity:.35;transform:translateY(-3px)}}
  @keyframes pico-grow {from {transform:scaleX(0)}}
}
`;
