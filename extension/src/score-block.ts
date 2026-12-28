import type { Grade } from '../../src/shared/contracts';
import { gradePose } from './pico';

export function scoreBlock(grade: Grade, score: string, name: string, note: string, uncertain = false) {
  const wrap = document.createElement('div');
  wrap.className = 'score';
  wrap.dataset.grade = grade;
  wrap.dataset.expression = gradePose(grade,uncertain);
  const letter = document.createElement('strong');
  letter.className = 'letter';
  letter.textContent = grade;
  letter.setAttribute('aria-label', 'Grade ' + grade);
  const body = document.createElement('div');
  const title = document.createElement('span');
  title.textContent = name;
  const value = document.createElement('strong');
  value.textContent = score;
  const unit = document.createElement('span');
  unit.textContent = ' / 100';
  value.append(unit);
  const meta = document.createElement('small');
  meta.textContent = note;
  body.append(title,value,meta);
  wrap.append(letter,body);
  return wrap;
}

// Keep the thresholds and the selected grade tied to the same rule as the result.
export function scoreDetails(options: {
  grade: Grade;
  bands: Record<Exclude<Grade,'E'>,number>;
  basis: string;
  source: string;
  version: string;
  efficacy?: boolean;
}) {
  const {grade,bands,basis,source,version,efficacy} = options;
  const details = document.createElement('details');
  details.className = 'score-method';
  const title = document.createElement('summary');
  title.textContent = efficacy ? 'How this estimate works' : 'How this score works';
  const info = document.createElement('p');
  info.textContent = basis;
  const scale = document.createElement('dl');
  scale.className = 'grade-scale';
  const units = efficacy ? 'lm/W before rounding' : 'Score before rounding';
  const caption = document.createElement('p');
  caption.className = 'scale-label';
  caption.textContent = units;
  for (const key of ['A','B','C','D','E'] as const) {
    const cell = document.createElement('div');
    const letter = document.createElement('dt');
    letter.textContent = key;
    const cutoff = document.createElement('dd');
    cutoff.textContent = key === 'E' ? '<'+bands.D : '≥'+bands[key];
    if (key === grade) cell.setAttribute('aria-current','true');
    cell.append(letter,cutoff);
    scale.append(cell);
  }
  const footer = document.createElement('div');
  footer.className = 'rule-source';
  const link = document.createElement('a');
  link.href = source;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = efficacy ? 'Annex II' : 'Reference';
  footer.append('EcoPick '+version,link);
  details.append(title,info,caption,scale,footer);
  return details;
}
