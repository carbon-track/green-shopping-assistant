import { DEVICE_PROFILE_V1 as rule, ELECTRONICS_V1,
  deviceEstimate, electronicIndicator, type DeviceFactor, type FactorRange } from '../worker/domain';
import type { ElectronicView, Reference } from './electronics';
import type { Category } from './products';

type Evidence = FactorRange & {basis:string; source?:Reference};
const exact = (score:number,basis:string,source?:Reference):Evidence=>({min:score,max:score,basis,source});

// Use structured values from the selected variant, never parse display copy or
// infer a measurement from certification, price, battery capacity or brand.
export function deviceProfile(category:Category,view:ElectronicView) {
  if (view.conflict) return;
  const values:Partial<Record<DeviceFactor,Evidence>> = {};
  const {reference,supporting,indicators} = view;
  const disclosure = view.airPodsReport ?? supporting;
  if (disclosure && disclosure.footprintKg!==undefined && (category==='smartphone'||category==='headphones')) {
    const kg = disclosure.footprintKg;
    const base = rule.referenceKg[category];
    const model = category==='smartphone' ? 'iPhone 16 (128 GB)' : 'AirPods Pro 3';
    values.carbon = exact(100*base/(base+kg),
      `Life cycle, box included. 100 × ${base} ÷ (${base} + ${kg}). The ${base} kg CO₂e reference is the US ${model}, not a market average.`,disclosure);
  }
  if (disclosure?.recycled) {
    const {percent,lowerBound} = disclosure.recycled;
    values.materials = {min:percent,max:lowerBound?100:percent,source:disclosure,
      basis:(lowerBound?'Over ':'')+percent+'% recycled by device weight. Packaging is excluded. One point per percentage point.'};
  }
  const teardown = view.teardown ?? reference;
  if (teardown?.repairScore!==undefined) {
    const n = teardown.repairScore;
    values.repair = exact(n*10,`iFixit teardown rating × 10 (${n}/10).`+
      (view.teardown?' Provisional at teardown.':''),teardown);
  }
  const support = supporting?.supportYears ? supporting : reference;
  if (support?.supportYears!==undefined) {
    const years = support.supportYears;
    values.life = exact(Math.min(100,100*years/rule.updateYears),
      `${years} years of security updates from launch. 100 × years ÷ ${rule.updateYears}, capped at 100. Remaining support varies.`,support);
  }
  for (const [index,input] of indicators.entries()) {
    const score = electronicIndicator(input);
    if (!score) return;
    const source = index===0 && view.referenceIndicator ? reference : undefined;
    // Do not count update support twice, or treat wired playback as a repair test.
    if (input.kind==='cycles') values.life = exact(score.score,
      `${input.value.toLocaleString('en-US')} full cycles at 80% capacity. 100 × cycles ÷ ${ELECTRONICS_V1.cycleReference}, capped at 100. Cycle data takes priority over update years.`,source);
    if (input.kind==='standby'||input.kind==='idle') {
      const idle = input.kind==='idle';
      const ref = idle ? ELECTRONICS_V1.idleReference : ELECTRONICS_V1.standbyReference;
      values.energy = exact(score.score,`${input.value} W ${idle?'at no load':'on standby'}. 100 × ${ref} ÷ (${ref} + watts). Active use excluded.`,source);
    }
  }
  if (disclosure?.chargingReductionMin!==undefined) {
    const n = disclosure.chargingReductionMin;
    values.energy = {min:n,max:100,source:disclosure,
      basis:`Apple reports at least ${n}% less energy than the US DOE battery charger standard. One point per percentage point below the limit. Charging only.`};
  }
  const result = deviceEstimate(values);
  return {values,...result};
}

export type DeviceProfile = NonNullable<ReturnType<typeof deviceProfile>>;
