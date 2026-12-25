export const picoCss = `
.appearance {display:flex;align-items:center;justify-content:space-between;gap:6px;margin:10px 0}
.appearance select {border:1px solid #bfd6c5;border-radius:8px;color:#15452f;background:white;font:600 13px system-ui;padding:6px;cursor:pointer}
.appearance + small:empty {display:none}
.scenery {position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;gap:12px;
  overflow:hidden;width:100%;height:84px;border-radius:12px;background:linear-gradient(#e2f4ee,#f8f5cf)}
.hills {position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.product-header:has(.hills) {display:grid;gap:9px}
.product-header .scenery img {width:68px;height:68px;border:0;border-radius:15px;box-shadow:0 3px 10px #1238251f;padding:4px}
.pico {width:86px;height:auto;flex:none;overflow:visible;pointer-events:none;transform-origin:50% 90%}

[data-appearance=nature] .scenery:not(:has(img)) {height:50px}
[data-appearance=pico] .product-header {display:flex}
[data-appearance=pico] .hills {display:none}
[data-appearance=pico] .scenery {width:auto;height:auto;background:none;flex:none;gap:0}
[data-appearance=pico] .scenery:not(:has(.pico,img)) {display:none}
[data-appearance=pico] .scenery:has(.pico) {flex-direction:column}
[data-appearance=pico] .scenery img {width:59px;height:59px;border:1px solid #e4ebe5;box-shadow:none}
[data-appearance=pico] .unrated:has(.pico) {display:flex;align-items:center;justify-content:space-between;gap:5px;
  background:#eff7e9;padding:8px 10px 8px 14px;border-radius:14px;color:#23452d;line-height:1.45}
[data-appearance=pico] .score:has(.pico) {display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 12px}
.score:has(.pico) .letter {grid-row:1;grid-column:1;height:40px;width:42px;justify-self:center;font-size:25px;border-radius:12px 12px 12px 4px}
.score .pico {grid-row:2;grid-column:1;width:68px}
.score:has(.pico) div {grid-column:2;grid-row:1 / 3}
.score[data-grade=D] {--tone:#b34031;background:#fff0e9;color:#823629}
.score[data-grade=E] {--tone:#323944;background:#eff0f3;color:#323944}
.score[data-expression=thinking] {--tone:#46605a;background:#eef4f1;color:#314e45}
.manufacturer-report:has(.pico) {display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}
.manufacturer-report:has(.pico)>div {grid-template-columns:1fr}
.manufacturer-report:has(.pico)>div>div+div {padding:0;border:0}
.manufacturer-report .pico {grid-area:1/2;width:90px}
.report-tabs {display:none}
.manufacturer-report:has(.pico) strong {font-size:22px}
.manufacturer-report:has(.pico) .report-tabs {grid-column:1/-1;display:flex;gap:4px;padding:3px;background:#fff;
  border-radius:10px;margin:5px 0 9px}
.manufacturer-report .report-tabs button {background:white;border:0;flex:1;border-radius:8px;padding:8px 4px;
  color:#476353;font:500 12px system-ui;cursor:pointer}
.manufacturer-report .report-tabs button[aria-pressed=true] {background:#dfefd9;color:#174832;font-weight:680}
.manufacturer-report[data-active=Materials]:has(.pico) [data-metric=Footprint],
.manufacturer-report[data-active=Footprint]:has(.pico) [data-metric=Materials] {display:none}
.manufacturer-report :is(.report-source,p) {grid-column:1 / -1}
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
