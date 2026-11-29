import type { Grade, Methodology } from '../shared/contracts';
import { PAPER_PROFILE_V1 } from '../worker/domain';

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const GRADES = ['A', 'B', 'C', 'D'] as const;
/** EPA CPG and Green Seal GS-7 both set 30% post-consumer fiber as the minimum for copy paper. */
const PROCUREMENT_MINIMUM = 30;
const EXAMPLE_FIBER = 30;

/** Shown before a catalog is published, so the page always explains the formal rule. */
const FORMAL_RULE: Methodology = {
  version: PAPER_PROFILE_V1.version,
  fiberWeight: PAPER_PROFILE_V1.fiberWeight,
  packagingWeight: PAPER_PROFILE_V1.packagingWeight,
  thresholds: PAPER_PROFILE_V1.thresholds,
};

function gradeFor(score: number, thresholds: Methodology['thresholds']): Grade {
  return GRADES.find((grade) => score >= thresholds[grade]) ?? 'E';
}

export function Method({ methodology }: { methodology: Methodology | null }) {
  const rule = methodology ?? FORMAL_RULE;
  const { fiberWeight, packagingWeight, thresholds } = rule;
  const packagingPoints = packagingWeight * 100;
  // Recycled fiber that reaches each grade on its own, with packaging unverified or plastic.
  const fiberFor = (grade: typeof GRADES[number]) => Math.min(100, Math.ceil(thresholds[grade] / fiberWeight - 1e-9));
  const example = { min: fiberWeight * EXAMPLE_FIBER, max: fiberWeight * EXAMPLE_FIBER + packagingPoints };
  const exampleGrade = gradeFor(example.min, thresholds);
  const exampleUpper = gradeFor(example.max, thresholds);

  return (
    <section className="method" id="method" aria-labelledby="method-title">
      <div className="page-width method-inner">
        <div className="method-head">
          <div>
            <h2 id="method-title">How we rate copy paper</h2>
            <p>Each product gets a score out of 100 from two attributes we can verify for that exact product. Open a result to see its sources, evidence gaps and any possible score range.</p>
          </div>
          <div className="formula-block">
            <p className="formula" aria-label={`Score equals ${percent.format(fiberWeight)} of recycled fiber plus ${percent.format(packagingWeight)} of packaging`}>
              <span>Score</span> = {percent.format(fiberWeight)} × <span>recycled fiber</span> + {percent.format(packagingWeight)} × <span>packaging</span>
            </p>
            <p className="rule-version">Rule {rule.version}</p>
          </div>
        </div>

        <div className="method-body">
          <ul className="weights">
            <li>
              <span className="weight">{percent.format(fiberWeight)}</span>
              <div>
                <strong>Post-consumer recycled fiber</strong>
                <p>The verified share of fiber recovered from paper people already used, from 0 to 100. Fiber source drives most of the environmental difference between copy papers. Without a verified figure there is no grade.</p>
              </div>
            </li>
            <li>
              <span className="weight">{percent.format(packagingWeight)}</span>
              <div>
                <strong>Sales packaging</strong>
                <p>Ream wrap and outer packaging both plastic-free score 100. Any plastic, including poly-coated paper wrap, scores 0. Plastic wrap is not accepted with office paper recycling.</p>
              </div>
            </li>
          </ul>
          <div>
            <table className="grade-scale">
              <caption className="sr-only">Grades</caption>
              <thead>
                <tr><th scope="col">Grade</th><th scope="col">Score</th><th scope="col">Recycled fiber alone</th></tr>
              </thead>
              <tbody>
                {GRADES.map((grade) => {
                  const fiber = fiberFor(grade);
                  return (
                    <tr key={grade}>
                      <th scope="row"><span className="grade-letter">{grade}</span></th>
                      <td>{number.format(thresholds[grade])}+</td>
                      <td>
                        {fiber >= 100 ? '100%' : `${fiber}%+`}
                        {fiber === PROCUREMENT_MINIMUM && <small>
                          <a href="https://19january2025snapshot.epa.gov/smm/comprehensive-procurement-guidelines-paper-and-paper-products" rel="noreferrer">EPA</a>
                          {' and '}
                          <a href="https://greenseal.org/wp-content/uploads/GS-7-Standard-Ed-6.1-10.2024.pdf" rel="noreferrer">Green Seal</a>
                          {' minimum for copy paper'}
                        </small>}
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <th scope="row"><span className="grade-letter">E</span></th>
                  <td>Below {number.format(thresholds.D)}</td>
                  <td>Virgin fiber or very little recycled</td>
                </tr>
              </tbody>
            </table>
            <p className="method-note">Verified plastic-free packaging adds {number.format(packagingPoints)} points on top.</p>
          </div>
        </div>

        <div className="method-facts">
          <div>
            <h3>Score ranges</h3>
            <p>
              Unverified packaging could score anywhere from 0 to 100, so the product gets a range and is graded by its lower end.
              For example, {EXAMPLE_FIBER}% recycled fiber with unknown packaging scores {number.format(example.min)}–{number.format(example.max)}: grade {exampleGrade}{exampleUpper !== exampleGrade && `, possibly ${exampleUpper}`}.
            </p>
          </div>
          <div>
            <h3>Evidence</h3>
            <p>
              Every claim lists its source and check date. Claims expire after 90 days, and expired or conflicting claims stop a grade until they are reviewed again.
            </p>
          </div>
          <div>
            <h3>Not covered</h3>
            <p>
              The grade is not a carbon footprint. It does not cover bleaching, forest certification, mill energy or shipping.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
