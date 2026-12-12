import type { EvidenceSummary, Interval } from './contracts';

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

function percent(value: Interval): string {
  return value.min === value.max
    ? `${number.format(value.min)}%`
    : `${number.format(value.min)}–${number.format(value.max)}%`;
}

export function compareFiber(current: EvidenceSummary | null, alternative: EvidenceSummary): string | null {
  const before = current?.metrics.find(item => item.metric === 'post-consumer-fiber')?.value;
  const after = alternative.metrics.find(item => item.metric === 'post-consumer-fiber')?.value;
  if (!after) return null;
  if (!before) return `${percent(after)} post-consumer recycled fiber`;
  if (before.min === after.min && before.max === after.max) return null;

  const values = `${percent(after)} vs. ${percent(before)}`;
  if (before.min !== before.max || after.min !== after.max) return `Post-consumer recycled fiber (${values})`;
  const delta = after.min - before.min;
  const points = Math.abs(delta);
  return `${number.format(points)} percentage ${points === 1 ? 'point' : 'points'} ${delta > 0 ? 'more' : 'less'} post-consumer recycled fiber (${values})`;
}
