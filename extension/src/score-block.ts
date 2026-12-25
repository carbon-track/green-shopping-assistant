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
