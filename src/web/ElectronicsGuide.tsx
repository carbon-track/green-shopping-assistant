import { useState } from 'react';
import { deviceProfile, type DeviceProfile } from '../shared/device-profile';
import { electronics } from '../shared/electronics';
import { DEVICE_PROFILE_V1 as rule, ELECTRONICS_V1, INDICATORS_V1 } from '../worker/domain';
import { picoSvg } from '../../extension/src/pico-art';
import { factors, labelCenters, radarGeometry, radarViewBox } from '../shared/radar';
import '../shared/radar.css';

type Translate = (en: string, cn: string) => string;

function example(name: string, model: string) {
  const phone = { category: 'smartphone', brand: 'Apple', model, asin: '', barcode: '', specs: {} } as const;
  const view = electronics(phone, name, []);
  const profile = view && deviceProfile(phone.category, view);
  const { footprintKg, recycled, chargingReductionMin } = view?.supporting ?? {};
  if (!profile?.values.carbon || footprintKg === undefined || !recycled || chargingReductionMin === undefined) {
    throw new Error('Incomplete guide example ' + name);
  }
  return { name, model, profile, carbon: footprintKg, carbonScore: profile.values.carbon.min, recycled, energy: chargingReductionMin };
}

const phones = [example('iPhone 16 128 GB', 'A3081'), example('iPhone 17 256 GB', 'A3258')];

function Radar({ profile, t }: { profile: DeviceProfile; t: Translate }) {
  const { paths, dots } = radarGeometry(profile);
  const names = factorNames(t);
  return <svg className="radar factor-plot" viewBox={radarViewBox} aria-hidden="true">
    {paths.map(({d,cls},i)=><path key={i} className={cls} d={d}/>)}
    {dots.map(({factor,cx,cy})=><circle key={factor} cx={cx} cy={cy} r="4.5"/>)}
    {factors.map((key,i)=>{
      const [x,y]=labelCenters[i];
      const value=profile.values[key];
      const points=!value ? '—' : value.min===value.max ? Math.round(value.min) : value.min+'–'+value.max;
      return <text key={key} x={x} y={y-2} textAnchor="middle" fill={value ? 'currentColor' : '#63776c'}>
        {names[key]}<tspan x={x} dy="16" fontSize="14">{points}</tspan>
      </text>;
    })}
  </svg>;
}

function factorNames(t: Translate) {
  return {
    carbon: t('Carbon', '碳足迹'), repair: t('Repair', '维修性'), life: t('Lifespan', '寿命'),
    materials: t('Materials', '材料'), energy: t('Energy', '能耗'),
  };
}

export function ElectronicsGuide({ t }: { t: Translate }) {
  const [index, setIndex] = useState(0);
  const { model, profile, carbon, carbonScore, recycled, energy } = phones[index];
  const ref = rule.referenceKg.smartphone;
  const { overall, coverage, values } = profile;
  const names = factorNames(t);
  const basis = {
    carbon: t(`Apple estimates that this phone produces ${carbon} kg of CO₂e over its lifetime, including packaging. We use the US 128 GB iPhone 16 (${ref} kg) as a benchmark. A smaller footprint earns a higher score.`,
      `据 Apple 估算，这款手机整个生命周期的碳排放量为 ${carbon} 千克 CO₂e，包含包装。我们以美版 128 GB iPhone 16 的 ${ref} 千克为基准。碳足迹越小，分数越高。`)
      + ` 100 × ${ref} ÷ (${ref} + ${carbon}) ${Number.isInteger(carbonScore) ? '=' : '≈'} ${Math.round(carbonScore)}`,
    repair: values.repair
      ? t(`iFixit’s preliminary repairability score was ${values.repair.min / 10} out of 10. We multiply that by 10 to get ${values.repair.min} out of 100.`,
        `iFixit 拆解这款手机后，给出的初步可维修性评分是 ${values.repair.min / 10} 分（满分 10 分），换算成百分制就是 ${values.repair.min} 分。`)
      : t('We don’t have an independent repairability score for this model. Battery replacement is only one part of a phone repair assessment.',
        '我们还没有这款手机的独立维修性评分。只知道电池是否容易更换，还不足以判断整机是否容易维修。'),
    life: t('This battery gets 100 points because it’s designed to retain 80% of its capacity after 1,000 full charge cycles under ideal conditions. If cycle data is missing, we use years of security updates instead. Seven years of updates is worth 100 points.',
      '按 Apple 的设计目标，在理想条件下，这款电池经过 1,000 次完整充电循环后仍能保留 80% 的初始容量，达到满分标准。如果没有循环寿命数据，就按安全更新支持年限评分，满 7 年得满分。'),
    materials: recycled.lowerBound
      ? t(`Apple says recycled materials make up more than ${recycled.percent}% of the phone’s weight, excluding packaging. We count one point per percentage point. Since Apple gives only a minimum, we show a range.`,
        `Apple 披露，按手机重量计算，再生材料占比超过 ${recycled.percent}%，不含包装。每个百分点计 1 分。由于只公布了下限，这一项显示为分数区间。`)
      : t(`Recycled materials account for ${recycled.percent}% of the phone’s weight, excluding packaging. Each percentage point earns one point.`,
        `按手机重量计算，再生材料占比为 ${recycled.percent}%，不含包装。每个百分点计 1 分。`),
    energy: t(`Apple reports that charging this phone uses at least ${energy}% less energy than the US battery charger standard allows. Each percentage point below the limit earns one point. This score covers charging only.`,
      `据 Apple 披露，这款手机的充电能耗比美国电池充电器标准规定的上限至少低 ${energy}%。每低一个百分点计 1 分。这项分数只反映充电能耗。`),
  };
  return <section id="method" className="wrap block scoring">
    <h2>{t('How we score ', '如何为')}<em>{t('electronics', '电子产品')}</em>{t('', '评分')}</h2>
    <div className="split">
      <div className="panel-sample">
        <div className="switch" role="group" aria-label={t('Example phone', '示例手机')}>
          {phones.map(({ name }, i) => <button key={name} aria-pressed={index === i} onClick={() => setIndex(i)}>{name}</button>)}
        </div>
        <div aria-live="polite">
          <div className="score-scene">
            <div>
              <strong>{t('Five-factor estimate', '五项综合估分')}</strong>
              {overall ? <>
                <div className="range"><b>{overall.grade}</b>{overall.min}–{overall.max}<small>/ 100</small></div>
                <small>{t('Possible grades', '可能等级')} {overall.grade}–{overall.upperGrade}</small>
              </> : <>
                <div className="absent">{t('No overall score', '暂无综合分')}</div>
                <small>{t('Missing repair data', '缺少维修性资料')}</small>
              </>}
            </div>
            <span className="mascot" aria-hidden="true" dangerouslySetInnerHTML={{ __html: picoSvg(overall ? 'thinking' : 'search') }} />
          </div>
          <div className="meter-label">{t('Evidence coverage', '证据覆盖率')}<b>{coverage}%</b></div>
          <div className="meter coverage-track" aria-hidden="true"><span style={{width:coverage+'%'}}/></div>
          <small>{t('US model', '美版型号')} · {model} · {t('Unverified listing', '商品页信息待核实')}</small>
        </div>
        <Radar profile={profile} t={t} />
      </div>
      <div className="copy">
        <h3>{t('What does coverage mean?', '证据覆盖率怎么看？')}</h3>
        <p>{t('We add up the weights of the factors we can score. A zero counts toward coverage. A dash means we don’t have enough evidence.',
          '把有数据的各项权重相加，就是证据覆盖率。某项得了零分，也算有数据。横线表示这一项还缺资料。')}</p>
        <p>{overall
          ? t('This iPhone 16 gets an overall score because we have data for all five factors. Switch to the iPhone 17 to see why a missing repair score matters.',
            '这款 iPhone 16 的五项资料齐全，可以计算综合分。切换到 iPhone 17，看看缺一项时会有什么不同。')
          : t(`In this iPhone 17 example, we’re missing a repairability score. Repair accounts for ${rule.weights.repair}%, so coverage is ${coverage}%. The chart shows the other four scores separately. We need all five to calculate an overall score.`,
            `这款 iPhone 17 缺少维修性评分，这一项占 ${rule.weights.repair}%，所以覆盖率是 ${coverage}%。图中分别显示其余四项的分数，五项齐全后才能计算综合分。`)}</p>
        {factors.map(key => {
          const value = values[key];
          const source = value?.source;
          const points = !value ? '—' : value.min === value.max ? Math.round(value.min) : value.min + '–' + value.max;
          return <details key={key}>
            <summary>{names[key]} <span className="weight">{rule.weights[key]}%</span>
              <span className="points">{points}</span></summary>
            <p>{basis[key]}</p>
            {source ? <small><a href={source.url} target="_blank" rel="noreferrer">{source.name} ↗</a>
              {' · '}{t('Checked', '核对日期')} {source.checked ?? ELECTRONICS_V1.checked}</small>
              : <small>{t('Missing evidence for this model', '该型号缺少对应证据')}</small>}
          </details>;
        })}
        <details>
          <summary>{t('Why do some scores show a range?', '为什么有的分数是一个区间？')}</summary>
          <p>{t('Sometimes a manufacturer gives only a minimum or maximum. The solid line on the chart shows the lowest score the data supports. The dashed line shows the highest possible score.',
            '厂商有时只公布上限或下限。图上的实线表示现有资料能支持的最低分，虚线表示可能达到的最高分。')}</p>
          <p>{t('We calculate a weighted average at each end of the range. The lower end determines the grade before rounding. We round the displayed range outward to include all possible scores.',
            '每项得分乘以对应权重，再相加就是综合分。遇到区间，上下限分别计算。等级按取整前的下限确定。显示分数时，下限向下取整，上限向上取整。')}</p>
          {overall && <p>{t(`For this iPhone 16, the range is ${overall.min}–${overall.max}. The lower score earns a ${overall.grade}. An ${overall.upperGrade} is possible because Apple reports only the minimum recycled content and energy savings during charging.`,
            `这款 iPhone 16 得分为 ${overall.min}–${overall.max}，按下限评为 ${overall.grade} 级。Apple 只公布了再生材料占比和充电节能幅度的下限，因此实际得分有可能达到 ${overall.upperGrade} 级。`)}</p>}
          <p>{t('Compare similar devices tested under the same conditions.', '只比较测试条件相同的同类设备。')}</p>
          <div className="bands">{Object.entries(INDICATORS_V1.bands).map(([grade, n]) =>
            <span key={grade}>{grade} ≥ {n}</span>)}<span>E &lt; {INDICATORS_V1.bands.D}</span></div>
          <small>{t('Electronics scoring method', '电子产品评分规则')} {rule.version}</small>
        </details>
      </div>
    </div>
  </section>;
}
