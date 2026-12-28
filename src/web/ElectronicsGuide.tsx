import { useState } from 'react';
import { deviceProfile, type DeviceProfile } from '../shared/device-profile';
import { electronics } from '../shared/electronics';
import { DEVICE_PROFILE_V1 as rule, ELECTRONICS_V1, INDICATORS_V1, type DeviceFactor } from '../worker/domain';
import { picoSvg } from '../../extension/src/pico-art';

type Translate = (en: string, cn: string) => string;
const factors = Object.keys(rule.weights) as DeviceFactor[];

function example(name: string, model: string) {
  const phone = { category: 'smartphone', brand: 'Apple', model, asin: '', barcode: '', specs: {} } as const;
  const view = electronics(phone, name, []);
  const profile = view && deviceProfile(phone.category, view);
  if (!profile || !view?.supporting) throw new Error('Invalid guide example ' + name);
  return { name, model, profile, report: view.supporting };
}

const phones = [example('iPhone 16 128 GB', 'A3081'), example('iPhone 17 256 GB', 'A3258')];

function radarPoints(profile: DeviceProfile, boundary: 'min' | 'max' | number) {
  return factors.map((key, i) => {
    const radius = typeof boundary === 'number' ? boundary : profile.values[key]![boundary];
    const angle = i * 2 * Math.PI / factors.length;
    return [radius * Math.sin(angle), -radius * Math.cos(angle)];
  });
}

function Radar({ profile, t }: { profile: DeviceProfile; t: Translate }) {
  const { overall, values } = profile;
  const axes = radarPoints(profile, 100);
  const names = factorNames(t);
  return <svg className="radar" viewBox="-195 -147 390 294" aria-hidden="true">
    {[100, 75, 50, 25].map(level => <polygon key={level} points={radarPoints(profile, level).join(' ')}
      fill={level === 100 ? '#f4f9f6' : 'none'} stroke="#cadfd0" />)}
    {axes.map(([x, y], i) => <line key={i} x2={x} y2={y} stroke="#b6cec1" strokeDasharray={values[factors[i]] ? undefined : '4 4'} />)}
    {overall && <>
      <polygon points={radarPoints(profile, 'max').join(' ')} fill="#ccedcd" stroke="#47845d" strokeDasharray="5 4" strokeWidth="2"/>
      <polygon points={radarPoints(profile, 'min').join(' ')} fill="#8dd1a6" stroke="#16734e" strokeWidth="2"/>
    </>}
    {axes.map(([x, y], i) => {
      const key = factors[i];
      const value = values[key];
      const min = (value?.min ?? 0) / 100;
      const max = (value?.max ?? 0) / 100;
      return <g key={key}>
        {value && <>
          {!overall && <line x2={x * max} y2={y * max} stroke="#237e51" strokeWidth="4" />}
          <circle cx={x * min} cy={y * min} r="5" fill="#156544" stroke="white" strokeWidth="2" />
        </>}
        <text x={x * 1.48} y={y * 1.23 + 5} textAnchor="middle">{names[key]}</text>
      </g>;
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
  const { model, profile, report } = phones[index];
  const ref = rule.referenceKg.smartphone;
  const { overall, coverage, values } = profile;
  const names = factorNames(t);
  const basis = {
    carbon: t(`Apple reports ${report.footprintKg} kg CO₂e over this model’s life cycle. The US 128 GB iPhone 16 sets the ${ref} kg reference.`,
      `Apple 披露的这款手机生命周期排放量为 ${report.footprintKg} kg CO₂e。以美版 128 GB iPhone 16 的 ${ref} kg 为基准。`)
      + ` 100 × ${ref} ÷ (${ref} + ${report.footprintKg})`,
    repair: t('Multiply the provisional iFixit teardown score by ten. Battery maintenance alone can’t tell us how easy the whole device is to repair.',
      '将 iFixit 拆解时的暂定维修分乘以 10。仅有电池维护信息，无法判断整机是否容易维修。'),
    life: t('A battery designed to retain 80% capacity after 1,000 full cycles earns 100 points. If cycle data is missing, seven years of security updates earns 100. Both scales are proportional and capped at 100.',
      '电池完整循环 1,000 次后仍能保持 80% 容量得 100 分。缺少循环数据时，按安全更新年限计算，7 年得 100 分。两者均按比例计分，上限 100 分。'),
    materials: t('Each percentage point of recycled material by device weight earns one point. Packaging is excluded. A minimum disclosure leaves a range.',
      '按设备重量计算，再生材料每占 1% 得 1 分，包装不计入。只披露下限时显示区间。'),
    energy: t('For these phones, each percentage point below the US charger energy limit earns one point. This measures charging only.',
      '这两款手机以美国充电器能耗标准为基准，低于限值的每个百分点得 1 分。仅衡量充电能耗。'),
  };
  return <section id="method" className="wrap block scoring">
    <h2>{t('How we score ', '怎样给')}<em>{t('electronics', '电子产品')}</em>{t('', '评分')}</h2>
    <div className="split">
      <div className="panel-sample">
        <div className="switch" role="group" aria-label={t('Example phone', '示例手机')}>
          {phones.map(({ name }, i) => <button key={name} aria-pressed={index === i} onClick={() => setIndex(i)}>{name}</button>)}
        </div>
        <div aria-live="polite">
          <div className="score-scene">
            <div>
              <strong>{t('Five-factor estimate', '五维综合估算')}</strong>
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
          <div className="meter" aria-hidden="true">{factors.map(key =>
            <span key={key} className={values[key] && 'covered'} style={{ flex: rule.weights[key] }}/>)}</div>
          <small>{t('US example', '美版示例')} · {model} · {t('Listing unverified', '商品页待核实')}</small>
        </div>
        <Radar profile={profile} t={t} />
      </div>
      <div className="copy">
        <h3>{t('Coverage comes first', '先看覆盖率')}</h3>
        <p>{t('Coverage adds up the weights of factors with data. The iPhone 17 example lacks a repair score, leaving 75% coverage. EcoPick shows an overall score only when all five factors have data. A dash means missing evidence, never zero.',
          '把有数据的维度权重相加，就是覆盖率。iPhone 17 示例缺少维修性资料，覆盖率只有 75%。横线表示缺少证据，缺项不记零分。五项齐全才计算综合分。')}</p>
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
          <summary>{t('How do ranges and grades work?', '区间和等级怎么算？')}</summary>
          <p>{t('Multiply each score by its weight and add the results. For ranges, sum the lower and upper ends separately. The solid shape shows the lower estimate and the dashed edge shows the upper limit.',
            '各项分数乘以权重后相加。遇到区间，分别计算上下限。雷达图实线区域表示估算下限，虚线轮廓表示可能上限。')}</p>
          {overall && <p>{t('For the iPhone 16, the minimum scores give a B. The limits on materials and charging efficiency leave room for an A.',
            '以 iPhone 16 为例，按各项下限计算得 B 级。再生材料和充电能效只披露了下限，实际等级可能达到 A。')}</p>}
          <p>{t('The grade uses the lower end before rounding. Displayed scores round outward. Compare similar devices measured on the same basis.',
            '按未取整的下限分档，显示时向外取整。只比较衡量标准相同的同类设备。')}</p>
          <div className="bands">{Object.entries(INDICATORS_V1.bands).map(([grade, n]) =>
            <span key={grade}>{grade} ≥ {n}</span>)}<span>E &lt; {INDICATORS_V1.bands.D}</span></div>
          <small>{t('Electronics rule', '电子产品规则')} {rule.version}</small>
        </details>
      </div>
    </div>
  </section>;
}
